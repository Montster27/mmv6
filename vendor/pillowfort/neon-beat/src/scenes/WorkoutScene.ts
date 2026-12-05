import Phaser from 'phaser';
import { AudioEngine } from '../audio/AudioEngine';
import { loadBestRecord, registerAutoSave, saveBestRecord, setTouchControls } from '../platform';
import { DIFFICULTIES, generateRoutine, GeneratedRoutine } from '../rhythm/ChartGenerator';
import {
  ChartNote,
  DifficultyId,
  GameScreen,
  GameStateSnapshot,
  JudgmentKind,
  LaneIndex,
  SaveRecord,
} from '../types';

interface LaneMeta {
  index: LaneIndex;
  name: string;
  keyHint: string;
  angleDeg: number;
  color: number;
  hex: string;
}

const LANES: LaneMeta[] = [
  { index: 0, name: 'LEFT', keyHint: '← / A', angleDeg: -90, color: 0xff5ebc, hex: '#ff5ebc' },
  { index: 1, name: 'DOWN', keyHint: '↓ / S', angleDeg: 180, color: 0x38e8ff, hex: '#38e8ff' },
  { index: 2, name: 'UP', keyHint: '↑ / W', angleDeg: 0, color: 0x5cffb0, hex: '#5cffb0' },
  { index: 3, name: 'RIGHT', keyHint: '→ / D', angleDeg: 90, color: 0xffe64d, hex: '#ffe64d' },
];

const HYPE_WORDS_PERFECT = ['FABULOUS!', 'ON FIRE!', 'TOTALLY RAD!', 'ELECTRIC!', 'MAX POWER!'];
const HYPE_WORDS_GREAT = ['FEEL THE BURN!', 'KEEP PUSHING!', 'GROOVY!', 'WORK IT!'];
const HYPE_WORDS_GOOD = ['NICE STEP!', 'STAY ON BEAT!', 'GO GO GO!'];

const PEP_COMBO_LINES = [
  'FEEL THE BURN! YOUR LEG WARMERS ARE SMOKING!',
  'PURE 80s MAGIC! THE CAMERAS LOVE YOU!',
  'UNSTOPPABLE! PUMP THAT NEON ENERGY!',
  'LOOK AT THAT FORM! PRIME-TIME PERFECTION!',
];

const PEP_LOW_STAR_LINES = [
  'WAKE UP, SPANDEX SQUAD! HIT THOSE ARROWS!',
  'DON\'T QUIT ON ME NOW! EYES ON THE BEAT!',
  'PUSH THROUGH THE BURN! PICK UP THAT TEMPO!',
];

interface ActiveNoteSprite {
  note: ChartNote;
  sprite: Phaser.GameObjects.Image;
  halo?: Phaser.GameObjects.Arc;
}

interface FloatingPopup {
  text: Phaser.GameObjects.Text;
  vy: number;
  life: number;
  maxLife: number;
}

export class WorkoutScene extends Phaser.Scene {
  private audio = new AudioEngine();
  private screen: GameScreen = 'title';
  private difficulty: DifficultyId = 'pro';
  private routine!: GeneratedRoutine;
  private bestRecord: SaveRecord = { bestScore: 0, bestStars: 0, bestCombo: 0, routinesCleared: 0 };
  private unsubscribeAutoSave: (() => void) | null = null;

  // Gameplay stats
  private score = 0;
  private combo = 0;
  private maxCombo = 0;
  private hits = 0;
  private misses = 0;
  private perfects = 0;
  private stars = 3.0;
  private restarts = 0;
  private songTimeSec = 0;
  private leadInSec = 1.6;
  private paused = false;
  private rewindingTimer = 0;
  private currentSectionIdx = -1;

  // Rival challenge state
  private rivalActive = false;
  private rivalChallengeHits = 0;
  private rivalChallengeMisses = 0;
  private rivalChallengesWon = 0;
  private rivalAuraPhase = 0;

  // Lead pose state
  private currentPose = 'idle';
  private lastLane = -1;
  private poseHoldTimer = 0;
  private beatPhase = 0;
  private lastBeatInt = -1;

  // Layout metrics
  private viewW = 1280;
  private viewH = 720;
  private stageCenterX = 360;
  private stageCenterY = 390;
  private leadBaseScale = 0.5;
  private highwayX = 760;
  private highwayW = 400;
  private highwayTop = 90;
  private highwayBottom = 670;
  private receptorY = 175;
  private laneCentersX: number[] = [810, 910, 1010, 1110];
  private noteTravelSec = 1.55;

  // Background & Stage objects
  private bgImage!: Phaser.GameObjects.Image;
  private spotlightLeft!: Phaser.GameObjects.Arc;
  private spotlightRight!: Phaser.GameObjects.Arc;
  private spotlightCenter!: Phaser.GameObjects.Arc;
  private boomboxLeft!: Phaser.GameObjects.Image;
  private boomboxRight!: Phaser.GameObjects.Image;
  private leadSprite!: Phaser.GameObjects.Sprite;
  private backupLeft!: Phaser.GameObjects.Sprite;
  private backupRight!: Phaser.GameObjects.Sprite;
  private rivalSprite!: Phaser.GameObjects.Sprite;
  private rivalAura!: Phaser.GameObjects.Arc;
  private rivalTag!: Phaser.GameObjects.Text;

  // Rhythm Highway objects
  private highwayContainer!: Phaser.GameObjects.Container;
  private highwayBg!: Phaser.GameObjects.Graphics;
  private receptorSprites: Phaser.GameObjects.Image[] = [];
  private receptorRings: Phaser.GameObjects.Arc[] = [];
  private receptorLabels: Phaser.GameObjects.Text[] = [];
  private activeNotes = new Map<number, ActiveNoteSprite>();
  private judgmentText!: Phaser.GameObjects.Text;
  private judgmentTimer = 0;
  private popups: FloatingPopup[] = [];

  // Retro TV Broadcast HUD
  private hudContainer!: Phaser.GameObjects.Container;
  private tvFrameGfx!: Phaser.GameObjects.Graphics;
  private scanlinesGfx!: Phaser.GameObjects.Graphics;
  private liveDot!: Phaser.GameObjects.Arc;
  private liveText!: Phaser.GameObjects.Text;
  private showBadgeText!: Phaser.GameObjects.Text;
  private sectionBadgeText!: Phaser.GameObjects.Text;
  private scoreText!: Phaser.GameObjects.Text;
  private comboText!: Phaser.GameObjects.Text;
  private starIcons: Phaser.GameObjects.Image[] = [];
  private starBarBg!: Phaser.GameObjects.Rectangle;
  private starBarFill!: Phaser.GameObjects.Rectangle;
  private progressBarBg!: Phaser.GameObjects.Rectangle;
  private progressBarFill!: Phaser.GameObjects.Rectangle;
  private muteBtn!: Phaser.GameObjects.Container;
  private muteBtnText!: Phaser.GameObjects.Text;
  private pauseBtn!: Phaser.GameObjects.Container;
  private pauseBtnText!: Phaser.GameObjects.Text;

  // Drill Sergeant Sarge Flex Pep Talk Banner
  private pepContainer!: Phaser.GameObjects.Container;
  private pepBg!: Phaser.GameObjects.Graphics;
  private pepPortrait!: Phaser.GameObjects.Image;
  private pepSpeakerText!: Phaser.GameObjects.Text;
  private pepSpeechText!: Phaser.GameObjects.Text;
  private pepTimer = 0;
  private pepCooldown = 0;

  // Rewind & Pause Overlays
  private rewindBanner!: Phaser.GameObjects.Container;
  private rewindText!: Phaser.GameObjects.Text;
  private pauseOverlay!: Phaser.GameObjects.Container;

  // Title & GameOver Overlays
  private titleOverlay!: Phaser.GameObjects.Container;
  private titleBestText!: Phaser.GameObjects.Text;
  private diffButtons: { id: DifficultyId; bg: Phaser.GameObjects.Graphics; label: Phaser.GameObjects.Text }[] = [];
  private gameOverOverlay!: Phaser.GameObjects.Container;
  private goTitleText!: Phaser.GameObjects.Text;
  private goStatsText!: Phaser.GameObjects.Text;
  private goStars: Phaser.GameObjects.Image[] = [];

  // Input state
  private prevGamepadButtons: boolean[] = [];
  private resizeHandler: (() => void) | null = null;
  private keydownHandler: ((e: KeyboardEvent) => void) | null = null;

  constructor() {
    super('WorkoutScene');
  }

  public init(): void {
    this.screen = 'title';
    this.paused = false;
    this.rewindingTimer = 0;
    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.hits = 0;
    this.misses = 0;
    this.perfects = 0;
    this.stars = 3.0;
    this.restarts = 0;
    this.songTimeSec = 0;
    this.currentSectionIdx = -1;
    this.rivalActive = false;
    this.rivalChallengeHits = 0;
    this.rivalChallengeMisses = 0;
    this.rivalChallengesWon = 0;
    this.rivalAuraPhase = 0;
    this.currentPose = 'idle';
    this.lastLane = -1;
    this.poseHoldTimer = 0;
    this.beatPhase = 0;
    this.lastBeatInt = -1;
    this.pepTimer = 0;
    this.pepCooldown = 0;
    this.judgmentTimer = 0;
    this.activeNotes.clear();
    this.popups = [];
    this.starIcons = [];
    this.goStars = [];
    this.diffButtons = [];
    this.receptorSprites = [];
    this.receptorRings = [];
    this.receptorLabels = [];
    this.prevGamepadButtons = [];
  }

  public preload(): void {
    const w = this.scale.width;
    const h = this.scale.height;
    const loadGfx = this.add.graphics();
    loadGfx.fillStyle(0x2a124d, 1);
    loadGfx.fillRect(0, 0, w, h);
    loadGfx.fillStyle(0xff5ebc, 0.85);
    loadGfx.fillRoundedRect(w / 2 - 170, h / 2 - 22, 340, 44, 12);
    const loadTxt = this.add
      .text(w / 2, h / 2, 'TUNING STUDIO 84...', {
        fontFamily: 'ChakraPetch',
        fontSize: '20px',
        color: '#ffe64d',
      })
      .setOrigin(0.5);
    this.load.once('complete', () => {
      loadGfx.destroy();
      loadTxt.destroy();
    });

    this.load.image('studio_floor', 'assets/backgrounds/studio_floor.png');
    this.load.image('instructor_lead', 'assets/sprites/instructor_lead.png');
    this.load.image('pose_left', 'assets/sprites/instructor_pose_left.png');
    this.load.image('pose_down', 'assets/sprites/instructor_pose_down.png');
    this.load.image('pose_up', 'assets/sprites/instructor_pose_up.png');
    this.load.image('pose_right', 'assets/sprites/instructor_pose_right.png');
    this.load.image('coach_sarge', 'assets/sprites/coach_sarge.png');
    this.load.image('boombox', 'assets/sprites/boombox.png');
    this.load.image('arrow_cue', 'assets/sprites/arrow_cue.png');
    this.load.image('star_badge', 'assets/sprites/star_badge.png');

    this.load.spritesheet('lead_dance', 'assets/sprites/instructor_lead_dance_8x4.png', {
      frameWidth: 512,
      frameHeight: 512,
    });
    this.load.spritesheet('backup_dance', 'assets/sprites/instructor_backup_dance_8x4.png', {
      frameWidth: 512,
      frameHeight: 512,
    });
    this.load.spritesheet('rival_dance', 'assets/sprites/rival_icon_dance_8x4.png', {
      frameWidth: 512,
      frameHeight: 512,
    });
  }

  public create(): void {
    this.createAnimations();
    this.routine = generateRoutine(this.difficulty);

    // Hydrate best records asynchronously without blocking boot
    void loadBestRecord().then((rec) => {
      this.bestRecord = rec;
      this.refreshTitleBest();
    });
    this.unsubscribeAutoSave = registerAutoSave(() => this.bestRecord);

    this.buildStage();
    this.buildHighway();
    this.buildBroadcastHud();
    this.buildPepBanner();
    this.buildOverlays();
    this.bindInputs();

    this.layoutScene();
    this.setScreen('title');

    this.resizeHandler = () => this.layoutScene();
    this.scale.on('resize', this.resizeHandler);

    this.events.once('shutdown', () => this.cleanupScene());
    this.events.once('destroy', () => this.cleanupScene());
  }

  private cleanupScene(): void {
    this.audio.stopSequencer();
    this.audio.stopTitleLoop();
    setTouchControls(false);
    if (this.unsubscribeAutoSave) {
      this.unsubscribeAutoSave();
      this.unsubscribeAutoSave = null;
    }
    if (this.resizeHandler) {
      this.scale.off('resize', this.resizeHandler);
      this.resizeHandler = null;
    }
    if (this.keydownHandler) {
      window.removeEventListener('keydown', this.keydownHandler);
      this.keydownHandler = null;
    }
  }

  private createAnimations(): void {
    if (!this.anims.exists('lead_dance_loop')) {
      this.anims.create({
        key: 'lead_dance_loop',
        frames: this.anims.generateFrameNumbers('lead_dance', { start: 0, end: 23 }),
        frameRate: 10,
        repeat: -1,
      });
    }
    if (!this.anims.exists('backup_dance_loop')) {
      this.anims.create({
        key: 'backup_dance_loop',
        frames: this.anims.generateFrameNumbers('backup_dance', { start: 0, end: 25 }),
        frameRate: 10,
        repeat: -1,
      });
    }
    if (!this.anims.exists('rival_dance_loop')) {
      this.anims.create({
        key: 'rival_dance_loop',
        frames: this.anims.generateFrameNumbers('rival_dance', { start: 0, end: 25 }),
        frameRate: 11,
        repeat: -1,
      });
    }
  }

  private buildStage(): void {
    this.bgImage = this.add.image(0, 0, 'studio_floor').setOrigin(0.5).setDepth(0);

    // Subtle pulsing studio spotlights
    this.spotlightLeft = this.add.circle(0, 0, 150, 0xff66cc, 0.14).setDepth(1);
    this.spotlightRight = this.add.circle(0, 0, 150, 0x38e8ff, 0.14).setDepth(1);
    this.spotlightCenter = this.add.circle(0, 0, 175, 0xffe64d, 0.15).setDepth(1);

    // Studio boomboxes
    this.boomboxLeft = this.add.image(0, 0, 'boombox').setDepth(4);
    this.boomboxRight = this.add.image(0, 0, 'boombox').setDepth(4);

    // Backup dancers
    this.backupLeft = this.add.sprite(0, 0, 'backup_dance').setDepth(5);
    this.backupLeft.play('backup_dance_loop');

    this.backupRight = this.add.sprite(0, 0, 'backup_dance').setDepth(5).setFlipX(true);
    this.backupRight.play({ key: 'backup_dance_loop', startFrame: 12 });

    // Lead Instructor Coach Sunny
    this.leadSprite = this.add.sprite(0, 0, 'lead_dance').setDepth(7);
    this.leadSprite.play('lead_dance_loop');

    // Rival Fitness Icon Roxy Chrome (enters during rival challenge)
    this.rivalAura = this.add.circle(0, 0, 110, 0xb84dff, 0.25).setDepth(6).setVisible(false);
    this.rivalAura.setStrokeStyle(5, 0xffe64d, 0.9);
    this.rivalSprite = this.add.sprite(0, 0, 'rival_dance').setDepth(8).setVisible(false);
    this.rivalSprite.play('rival_dance_loop');
    this.rivalTag = this.add
      .text(0, 0, 'RIVAL: ROXY CHROME!', {
        fontFamily: 'Bangers',
        fontSize: '26px',
        color: '#ffe64d',
        stroke: '#2d0b4f',
        strokeThickness: 6,
      })
      .setOrigin(0.5)
      .setDepth(9)
      .setVisible(false);
  }

  private buildHighway(): void {
    this.highwayContainer = this.add.container(0, 0).setDepth(12);
    this.highwayBg = this.add.graphics();
    this.highwayContainer.add(this.highwayBg);

    for (let i = 0; i < 4; i++) {
      const meta = LANES[i];
      const ring = this.add.circle(0, 0, 34, 0x1a0b33, 0.85);
      ring.setStrokeStyle(4, meta.color, 0.95);
      const receptor = this.add
        .image(0, 0, 'arrow_cue')
        .setAngle(meta.angleDeg)
        .setTint(meta.color)
        .setAlpha(0.45);
      const label = this.add
        .text(0, 0, meta.keyHint, {
          fontFamily: 'ChakraPetch',
          fontSize: '15px',
          color: '#ffffff',
          stroke: '#1a0b33',
          strokeThickness: 4,
        })
        .setOrigin(0.5);

      // Direct touch/click hit on receptor ring
      ring.setInteractive({ useHandCursor: true });
      ring.on('pointerdown', () => {
        if (this.screen === 'playing' && !this.paused && this.rewindingTimer <= 0) {
          this.audio.unlock();
          this.handleLaneInput(meta.index);
        }
      });

      this.receptorRings.push(ring);
      this.receptorSprites.push(receptor);
      this.receptorLabels.push(label);
      this.highwayContainer.add([ring, receptor, label]);
    }

    this.judgmentText = this.add
      .text(0, 0, '', {
        fontFamily: 'Bangers',
        fontSize: '42px',
        color: '#ffe64d',
        stroke: '#260845',
        strokeThickness: 8,
      })
      .setOrigin(0.5)
      .setDepth(24)
      .setAlpha(0);
  }

  private buildBroadcastHud(): void {
    this.tvFrameGfx = this.add.graphics().setDepth(30);
    this.scanlinesGfx = this.add.graphics().setDepth(29);

    this.hudContainer = this.add.container(0, 0).setDepth(32);

    // LIVE badge
    this.liveDot = this.add.circle(0, 0, 7, 0xff2b55);
    this.liveText = this.add
      .text(0, 0, 'LIVE • CH 84', {
        fontFamily: 'ChakraPetch',
        fontSize: '16px',
        color: '#ffffff',
        stroke: '#1d0b36',
        strokeThickness: 4,
      })
      .setOrigin(0, 0.5);

    this.showBadgeText = this.add
      .text(0, 0, 'NEON BEAT AEROBICS', {
        fontFamily: 'Bangers',
        fontSize: '26px',
        color: '#ffe64d',
        stroke: '#2a0948',
        strokeThickness: 6,
      })
      .setOrigin(0, 0.5);

    this.sectionBadgeText = this.add
      .text(0, 0, 'WARM-UP BOUNCE', {
        fontFamily: 'ChakraPetch',
        fontSize: '15px',
        color: '#5cffb0',
        stroke: '#1d0b36',
        strokeThickness: 4,
      })
      .setOrigin(0, 0.5);

    this.scoreText = this.add
      .text(0, 0, 'SCORE 000000', {
        fontFamily: 'ChakraPetch',
        fontSize: '22px',
        color: '#ffffff',
        stroke: '#1d0b36',
        strokeThickness: 5,
      })
      .setOrigin(1, 0.5);

    this.comboText = this.add
      .text(0, 0, 'COMBO x0', {
        fontFamily: 'Bangers',
        fontSize: '28px',
        color: '#38e8ff',
        stroke: '#1d0b36',
        strokeThickness: 6,
      })
      .setOrigin(1, 0.5);

    // Star Rating meter (5 stars + bar)
    this.starBarBg = this.add.rectangle(0, 0, 170, 14, 0x190930, 0.85).setStrokeStyle(2, 0xff5ebc);
    this.starBarFill = this.add.rectangle(0, 0, 102, 10, 0xffe64d, 1).setOrigin(0, 0.5);
    for (let i = 0; i < 5; i++) {
      const s = this.add.image(0, 0, 'star_badge').setDisplaySize(26, 26);
      this.starIcons.push(s);
    }

    // Song progress bar
    this.progressBarBg = this.add.rectangle(0, 0, 400, 8, 0x190930, 0.85).setStrokeStyle(1.5, 0x38e8ff);
    this.progressBarFill = this.add.rectangle(0, 0, 0, 6, 0xff5ebc, 1).setOrigin(0, 0.5);

    // Mute button
    this.muteBtn = this.makeHudPill('SOUND: ON', 0x38e8ff, () => {
      this.audio.unlock();
      const muted = this.audio.toggleMute();
      this.muteBtnText.setText(muted ? 'SOUND: OFF' : 'SOUND: ON');
      if (!muted) this.audio.playSfx('ui_click', 0.6);
    });
    this.muteBtnText = this.muteBtn.getData('label') as Phaser.GameObjects.Text;

    // Pause button
    this.pauseBtn = this.makeHudPill('PAUSE', 0xff5ebc, () => {
      if (this.screen === 'playing') {
        this.audio.playSfx('ui_click', 0.6);
        if (this.paused) this.resumeGame();
        else this.pauseGame();
      }
    });
    this.pauseBtnText = this.pauseBtn.getData('label') as Phaser.GameObjects.Text;

    this.hudContainer.add([
      this.liveDot,
      this.liveText,
      this.showBadgeText,
      this.sectionBadgeText,
      this.scoreText,
      this.comboText,
      this.starBarBg,
      this.starBarFill,
      ...this.starIcons,
      this.progressBarBg,
      this.progressBarFill,
      this.muteBtn,
      this.pauseBtn,
    ]);
  }

  private makeHudPill(labelStr: string, strokeColor: number, onClick: () => void): Phaser.GameObjects.Container {
    const c = this.add.container(0, 0);
    const bg = this.add.rectangle(0, 0, 108, 32, 0x220d42, 0.92).setStrokeStyle(2.5, strokeColor);
    const label = this.add
      .text(0, 0, labelStr, {
        fontFamily: 'ChakraPetch',
        fontSize: '14px',
        color: '#ffffff',
      })
      .setOrigin(0.5);
    bg.setInteractive({ useHandCursor: true });
    bg.on('pointerdown', onClick);
    bg.on('pointerover', () => bg.setFillStyle(0x3a186b, 0.96));
    bg.on('pointerout', () => bg.setFillStyle(0x220d42, 0.92));
    c.add([bg, label]);
    c.setData('label', label);
    return c;
  }

  private buildPepBanner(): void {
    this.pepContainer = this.add.container(0, 0).setDepth(26).setAlpha(0);
    this.pepBg = this.add.graphics();
    this.pepPortrait = this.add.image(-130, 0, 'coach_sarge').setDisplaySize(76, 76);
    this.pepSpeakerText = this.add
      .text(-80, -24, 'SARGE FLEX SAYS:', {
        fontFamily: 'ChakraPetch',
        fontSize: '13px',
        color: '#ffe64d',
      })
      .setOrigin(0, 0.5);
    this.pepSpeechText = this.add
      .text(-80, 6, 'LET\'S GO, SQUAD!', {
        fontFamily: 'ChakraPetch',
        fontSize: '16px',
        color: '#ffffff',
        wordWrap: { width: 250 },
      })
      .setOrigin(0, 0.5);

    this.pepContainer.add([this.pepBg, this.pepPortrait, this.pepSpeakerText, this.pepSpeechText]);
  }

  private drawPepBg(borderColor: number): void {
    this.pepBg.clear();
    this.pepBg.fillStyle(0x1f0a3d, 0.93);
    this.pepBg.fillRoundedRect(-178, -46, 356, 92, 14);
    this.pepBg.lineStyle(3.5, borderColor, 1);
    this.pepBg.strokeRoundedRect(-178, -46, 356, 92, 14);
  }

  private buildOverlays(): void {
    // 1. Rewind "TAKE IT FROM THE TOP!" banner
    this.rewindBanner = this.add.container(0, 0).setDepth(45).setVisible(false);
    const rwBg = this.add.rectangle(0, 0, 560, 140, 0x260845, 0.95).setStrokeStyle(5, 0xffe64d);
    const rwSarge = this.add.image(-210, 0, 'coach_sarge').setDisplaySize(104, 104);
    this.rewindText = this.add
      .text(45, -16, 'CUT! TAKE IT FROM THE TOP!', {
        fontFamily: 'Bangers',
        fontSize: '40px',
        color: '#ffe64d',
        stroke: '#ff2b85',
        strokeThickness: 6,
      })
      .setOrigin(0.5);
    const rwSub = this.add
      .text(45, 32, 'STAR RATING DROPPED — REWINDING TAPE...', {
        fontFamily: 'ChakraPetch',
        fontSize: '16px',
        color: '#38e8ff',
      })
      .setOrigin(0.5);
    this.rewindBanner.add([rwBg, rwSarge, this.rewindText, rwSub]);

    // 2. Pause overlay
    this.pauseOverlay = this.add.container(0, 0).setDepth(48).setVisible(false);
    const pDim = this.add.rectangle(0, 0, 2000, 2000, 0x120524, 0.72).setInteractive();
    const pBox = this.add.rectangle(0, 0, 420, 260, 0x230a45, 0.96).setStrokeStyle(4, 0x38e8ff);
    const pTitle = this.add
      .text(0, -78, 'TAPE PAUSED', {
        fontFamily: 'Bangers',
        fontSize: '48px',
        color: '#ffe64d',
        stroke: '#1d0b36',
        strokeThickness: 6,
      })
      .setOrigin(0.5);
    const resumeBtn = this.makeActionButton(0, -6, 230, 50, 'RESUME WORKOUT', 0x5cffb0, 0x1a0836, () => {
      this.audio.playSfx('ui_click', 0.6);
      this.resumeGame();
    });
    const restartBtn = this.makeActionButton(0, 62, 230, 46, 'RESTART ROUTINE', 0xff5ebc, 0xffffff, () => {
      this.audio.playSfx('ui_click', 0.6);
      this.startWorkout();
    });
    this.pauseOverlay.add([pDim, pBox, pTitle, resumeBtn, restartBtn]);

    // 3. Title Overlay (compact card so dancing studio shines behind it)
    this.titleOverlay = this.add.container(0, 0).setDepth(50);
    const tBackdrop = this.add.rectangle(0, 0, 2600, 2600, 0x16072b, 0.36);
    const tPanel = this.add.graphics();
    tPanel.fillStyle(0x1f0a3d, 0.9);
    tPanel.fillRoundedRect(-270, -210, 540, 420, 22);
    tPanel.lineStyle(5, 0xff5ebc, 1);
    tPanel.strokeRoundedRect(-270, -210, 540, 420, 22);
    tPanel.lineStyle(2.5, 0x38e8ff, 0.9);
    tPanel.strokeRoundedRect(-261, -201, 522, 402, 18);

    const tLive = this.add
      .text(0, -172, 'CHANNEL 84 • LIVE STUDIO AEROBICS', {
        fontFamily: 'ChakraPetch',
        fontSize: '15px',
        color: '#38e8ff',
      })
      .setOrigin(0.5);

    const tTitle = this.add
      .text(0, -112, 'NEON BEAT\nAEROBICS', {
        fontFamily: 'Bangers',
        fontSize: '58px',
        color: '#ffe64d',
        align: 'center',
        lineSpacing: -4,
        stroke: '#ff2b85',
        strokeThickness: 9,
      })
      .setOrigin(0.5);

    const tSub = this.add
      .text(0, -26, 'Follow Coach Sunny, out-dance rival Roxy Chrome,\nand keep your Star Rating high!', {
        fontFamily: 'ChakraPetch',
        fontSize: '15px',
        color: '#f2e6ff',
        align: 'center',
      })
      .setOrigin(0.5);

    // Difficulty buttons
    const diffIds: DifficultyId[] = ['warmup', 'pro', 'turbo'];
    diffIds.forEach((id, idx) => {
      const bx = (idx - 1) * 164;
      const by = 32;
      const g = this.add.graphics();
      const lbl = this.add
        .text(bx, by, DIFFICULTIES[id].label, {
          fontFamily: 'ChakraPetch',
          fontSize: '14px',
          color: '#ffffff',
        })
        .setOrigin(0.5);
      const hit = this.add.rectangle(bx, by, 148, 38, 0xffffff, 0).setInteractive({ useHandCursor: true });
      hit.on('pointerdown', () => {
        this.audio.unlock();
        this.audio.playSfx('ui_click', 0.6);
        this.difficulty = id;
        this.refreshDifficultyButtons();
      });
      this.diffButtons.push({ id, bg: g, label: lbl });
      this.titleOverlay.add([g, lbl, hit]);
    });

    const startBtn = this.makeActionButton(0, 102, 290, 58, 'START WORKOUT!', 0x5cffb0, 0x1a0836, () => {
      this.audio.unlock();
      this.audio.playSfx('whistle', 0.7);
      this.startWorkout();
    });

    const controlsTxt = this.add
      .text(0, 154, 'CONTROLS: Arrow Keys / WASD (or tap arrows) to hit the beat', {
        fontFamily: 'ChakraPetch',
        fontSize: '13px',
        color: '#c9b3ff',
      })
      .setOrigin(0.5);

    this.titleBestText = this.add
      .text(0, 182, 'BEST BROADCAST: 0 PTS • 0.0 STARS', {
        fontFamily: 'ChakraPetch',
        fontSize: '14px',
        color: '#ffe64d',
      })
      .setOrigin(0.5);

    this.titleOverlay.add([tBackdrop, tPanel, tLive, tTitle, tSub, startBtn, controlsTxt, this.titleBestText]);
    this.titleOverlay.bringToTop(startBtn);
    this.titleOverlay.bringToTop(controlsTxt);
    this.titleOverlay.bringToTop(this.titleBestText);
    // Keep diff buttons above panel
    for (const d of this.diffButtons) {
      this.titleOverlay.bringToTop(d.bg);
      this.titleOverlay.bringToTop(d.label);
    }
    this.refreshDifficultyButtons();

    // 4. Game Over / Broadcast Complete Overlay
    this.gameOverOverlay = this.add.container(0, 0).setDepth(52).setVisible(false);
    const goDim = this.add.rectangle(0, 0, 2600, 2600, 0x140628, 0.72).setInteractive();
    const goPanel = this.add.graphics();
    goPanel.fillStyle(0x1f0a3d, 0.95);
    goPanel.fillRoundedRect(-250, -195, 500, 390, 22);
    goPanel.lineStyle(5, 0x38e8ff, 1);
    goPanel.strokeRoundedRect(-250, -195, 500, 390, 22);

    this.goTitleText = this.add
      .text(0, -144, 'BROADCAST COMPLETE!', {
        fontFamily: 'Bangers',
        fontSize: '46px',
        color: '#ffe64d',
        stroke: '#ff2b85',
        strokeThickness: 7,
      })
      .setOrigin(0.5);

    for (let i = 0; i < 5; i++) {
      const star = this.add.image((i - 2) * 52, -82, 'star_badge').setDisplaySize(44, 44);
      this.goStars.push(star);
    }

    this.goStatsText = this.add
      .text(0, 12, '', {
        fontFamily: 'ChakraPetch',
        fontSize: '18px',
        color: '#ffffff',
        align: 'center',
        lineSpacing: 8,
      })
      .setOrigin(0.5);

    const replayBtn = this.makeActionButton(-95, 132, 175, 50, 'DANCE AGAIN!', 0x5cffb0, 0x1a0836, () => {
      this.audio.playSfx('whistle', 0.7);
      this.startWorkout();
    });
    const menuBtn = this.makeActionButton(95, 132, 175, 50, 'MAIN MENU', 0xff5ebc, 0xffffff, () => {
      this.audio.playSfx('ui_click', 0.6);
      this.setScreen('title');
    });

    this.gameOverOverlay.add([goDim, goPanel, this.goTitleText, ...this.goStars, this.goStatsText, replayBtn, menuBtn]);
  }

  private makeActionButton(
    x: number,
    y: number,
    w: number,
    h: number,
    text: string,
    fillColor: number,
    textColor: number,
    onClick: () => void
  ): Phaser.GameObjects.Container {
    const c = this.add.container(x, y);
    const rect = this.add.rectangle(0, 0, w, h, fillColor, 1).setStrokeStyle(3.5, 0x1a0836);
    const hex = '#' + textColor.toString(16).padStart(6, '0');
    const lbl = this.add
      .text(0, 0, text, {
        fontFamily: 'Bangers',
        fontSize: h >= 54 ? '28px' : '22px',
        color: hex,
        letterSpacing: 1,
      })
      .setOrigin(0.5);
    rect.setInteractive({ useHandCursor: true });
    rect.on('pointerdown', onClick);
    rect.on('pointerover', () => {
      c.setScale(1.05);
    });
    rect.on('pointerout', () => {
      c.setScale(1.0);
    });
    c.add([rect, lbl]);
    return c;
  }

  private refreshDifficultyButtons(): void {
    for (const d of this.diffButtons) {
      const selected = d.id === this.difficulty;
      const bx = d.label.x;
      const by = d.label.y;
      d.bg.clear();
      d.bg.fillStyle(selected ? 0xff5ebc : 0x2a104f, 0.95);
      d.bg.fillRoundedRect(bx - 74, by - 19, 148, 38, 10);
      d.bg.lineStyle(2.5, selected ? 0xffe64d : 0x6b45a8, 1);
      d.bg.strokeRoundedRect(bx - 74, by - 19, 148, 38, 10);
      d.label.setColor(selected ? '#ffe64d' : '#dfd4ff');
    }
  }

  private refreshTitleBest(): void {
    if (this.titleBestText) {
      this.titleBestText.setText(
        `BEST BROADCAST: ${this.bestRecord.bestScore.toLocaleString()} PTS • ${this.bestRecord.bestStars.toFixed(1)} STARS`
      );
    }
  }

  private bindInputs(): void {
    this.keydownHandler = (e: KeyboardEvent) => {
      const code = e.code;
      const key = e.key;

      // Unlock audio on first key gesture
      this.audio.unlock();

      if (this.screen === 'title') {
        if (code === 'Enter' || code === 'Space') {
          e.preventDefault();
          this.audio.playSfx('whistle', 0.7);
          this.startWorkout();
        }
        return;
      }

      if (this.screen === 'gameover') {
        if (code === 'Enter' || code === 'Space') {
          e.preventDefault();
          this.audio.playSfx('whistle', 0.7);
          this.startWorkout();
        }
        return;
      }

      // Playing screen shortcuts
      if (code === 'Escape' || code === 'KeyP') {
        e.preventDefault();
        if (this.paused) this.resumeGame();
        else this.pauseGame();
        return;
      }
      if (code === 'KeyM') {
        const muted = this.audio.toggleMute();
        this.muteBtnText.setText(muted ? 'SOUND: OFF' : 'SOUND: ON');
        return;
      }

      if (this.paused || this.rewindingTimer > 0) return;

      let lane: LaneIndex | null = null;
      if (code === 'ArrowLeft' || code === 'KeyA' || key === 'ArrowLeft') lane = 0;
      else if (code === 'ArrowDown' || code === 'KeyS' || key === 'ArrowDown') lane = 1;
      else if (code === 'ArrowUp' || code === 'KeyW' || key === 'ArrowUp') lane = 2;
      else if (code === 'ArrowRight' || code === 'KeyD' || key === 'ArrowRight') lane = 3;

      if (lane !== null) {
        e.preventDefault();
        if (!e.repeat) {
          this.handleLaneInput(lane);
        }
      }
    };
    window.addEventListener('keydown', this.keydownHandler);
  }

  private setScreen(next: GameScreen): void {
    this.screen = next;
    this.titleOverlay.setVisible(next === 'title');
    this.gameOverOverlay.setVisible(next === 'gameover');
    this.highwayContainer.setVisible(next === 'playing');
    this.pauseBtn.setVisible(next === 'playing');
    this.progressBarBg.setVisible(next === 'playing');
    this.progressBarFill.setVisible(next === 'playing');

    const showGameplayHud = next === 'playing';
    this.sectionBadgeText.setVisible(showGameplayHud);
    this.scoreText.setVisible(showGameplayHud);
    this.comboText.setVisible(showGameplayHud);
    this.starBarBg.setVisible(showGameplayHud);
    this.starBarFill.setVisible(showGameplayHud);
    for (const s of this.starIcons) {
      s.setVisible(showGameplayHud);
    }

    if (next === 'title') {
      this.audio.stopSequencer();
      setTouchControls(false);
      this.rivalActive = false;
      this.rivalSprite.setVisible(false);
      this.rivalAura.setVisible(false);
      this.rivalTag.setVisible(false);
      this.pepContainer.setAlpha(0);
      this.rewindBanner.setVisible(false);
      this.pauseOverlay.setVisible(false);
    } else if (next === 'playing') {
      setTouchControls(true);
      this.pauseOverlay.setVisible(false);
    } else if (next === 'gameover') {
      this.audio.stopSequencer();
      setTouchControls(false);
      this.rivalActive = false;
      this.rivalSprite.setVisible(false);
      this.rivalAura.setVisible(false);
      this.rivalTag.setVisible(false);
      this.pauseOverlay.setVisible(false);
    }
  }

  public startWorkout(): void {
    this.clearActiveNoteSprites();
    this.routine = generateRoutine(this.difficulty);
    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.hits = 0;
    this.misses = 0;
    this.perfects = 0;
    this.stars = 3.0;
    this.restarts = 0;
    this.songTimeSec = -this.leadInSec;
    this.paused = false;
    this.rewindingTimer = 0;
    this.currentSectionIdx = -1;
    this.rivalActive = false;
    this.rivalChallengeHits = 0;
    this.rivalChallengeMisses = 0;
    this.rivalChallengesWon = 0;
    this.currentPose = 'idle';
    this.poseHoldTimer = 0;
    this.lastBeatInt = -1;
    this.judgmentText.setAlpha(0);
    this.rewindBanner.setVisible(false);

    this.setScreen('playing');
    this.audio.startSequencer(this.routine.baseBpm);
    this.updateHud();
    this.showPepTalk('LET\'S GO, SQUAD! KNEES HIGH, HIT THOSE ARROWS!', 0x5cffb0, 3.6);
  }

  private triggerEarlyRestart(): void {
    this.restarts++;
    this.rewindingTimer = 1.55;
    this.combo = 0;
    this.rivalActive = false;
    this.rivalSprite.setVisible(false);
    this.rivalAura.setVisible(false);
    this.rivalTag.setVisible(false);
    this.audio.setPaused(true);
    this.audio.playSfx('whistle', 0.85);
    this.rewindBanner.setVisible(true);
    this.rewindBanner.setScale(0.85);
    this.tweens.add({
      targets: this.rewindBanner,
      scaleX: 1,
      scaleY: 1,
      duration: 220,
      ease: 'Back.easeOut',
    });
    this.showPepTalk('CUT! REWIND THE TAPE! TAKE IT FROM THE TOP!', 0xffe64d, 2.8);
  }

  private completeEarlyRestart(): void {
    this.rewindBanner.setVisible(false);
    this.clearActiveNoteSprites();
    for (const n of this.routine.notes) {
      n.hit = false;
      n.missed = false;
    }
    this.stars = 3.0;
    this.songTimeSec = -this.leadInSec;
    this.currentSectionIdx = -1;
    this.lastBeatInt = -1;
    this.audio.startSequencer(this.routine.baseBpm);
    this.updateHud();
  }

  public pauseGame(): void {
    if (this.screen !== 'playing' || this.paused) return;
    this.paused = true;
    this.audio.setPaused(true);
    this.pauseOverlay.setVisible(true);
    this.pauseBtnText.setText('RESUME');
  }

  public resumeGame(): void {
    if (this.screen !== 'playing' || !this.paused) return;
    this.paused = false;
    this.audio.setPaused(false);
    this.pauseOverlay.setVisible(false);
    this.pauseBtnText.setText('PAUSE');
  }

  private clearActiveNoteSprites(): void {
    for (const item of this.activeNotes.values()) {
      item.sprite.destroy();
      if (item.halo) item.halo.destroy();
    }
    this.activeNotes.clear();
  }

  private handleLaneInput(lane: LaneIndex): void {
    this.lastLane = lane;

    // Pulse receptor ring immediately for crisp tactile feedback
    const ring = this.receptorRings[lane];
    const rec = this.receptorSprites[lane];
    ring.setScale(1.25);
    rec.setAlpha(1.0);
    this.tweens.add({
      targets: ring,
      scaleX: 1,
      scaleY: 1,
      duration: 130,
      ease: 'Quad.easeOut',
    });
    this.tweens.add({
      targets: rec,
      alpha: 0.45,
      duration: 160,
    });

    // Snap Coach Sunny into corresponding aerobics pose!
    this.applyInstructorPose(lane);

    // Find closest unhit note in this lane within timing window
    const maxWindow = 0.19;
    let bestNote: ChartNote | null = null;
    let bestAbsDt = Infinity;

    for (const note of this.routine.notes) {
      if (note.hit || note.missed || note.lane !== lane) continue;
      const dt = note.timeSec - this.songTimeSec;
      const absDt = Math.abs(dt);
      if (absDt <= maxWindow && absDt < bestAbsDt) {
        bestAbsDt = absDt;
        bestNote = note;
      }
    }

    if (!bestNote) return;

    bestNote.hit = true;
    const active = this.activeNotes.get(bestNote.id);
    if (active) {
      active.sprite.destroy();
      if (active.halo) active.halo.destroy();
      this.activeNotes.delete(bestNote.id);
    }

    let judgment: JudgmentKind = 'GOOD';
    let basePts = 100;
    let starGain = 0.05;
    if (bestAbsDt <= 0.07) {
      judgment = 'PERFECT';
      basePts = 300;
      starGain = 0.16;
      this.perfects++;
      this.audio.playSfx('perfect', 0.65);
    } else if (bestAbsDt <= 0.125) {
      judgment = 'GREAT';
      basePts = 200;
      starGain = 0.1;
      this.audio.playSfx('great', 0.6);
    } else {
      judgment = 'GOOD';
      basePts = 100;
      starGain = 0.04;
      this.audio.playSfx('great', 0.45);
    }

    this.hits++;
    this.combo++;
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;
    if (this.rivalActive) this.rivalChallengeHits++;

    const multiplier = 1 + Math.min(3, Math.floor(this.combo / 10)) * 0.5 + (this.rivalActive ? 0.5 : 0);
    this.score += Math.round(basePts * multiplier);
    this.stars = Math.min(5.0, this.stars + starGain);

    this.spawnHitBurst(this.laneCentersX[lane], this.receptorY, LANES[lane].color);
    this.showJudgment(judgment);

    // Trigger hype typography words on stage
    if (judgment === 'PERFECT' || this.combo % 8 === 0) {
      const pool = judgment === 'PERFECT' ? HYPE_WORDS_PERFECT : HYPE_WORDS_GREAT;
      const word = pool[(this.hits + this.combo) % pool.length];
      this.spawnHypePopup(word, LANES[lane].hex);
    } else if (this.combo > 0 && this.combo % 5 === 0) {
      const word = HYPE_WORDS_GOOD[this.hits % HYPE_WORDS_GOOD.length];
      this.spawnHypePopup(word, '#5cffb0');
    }

    // Sarge Flex pep talks at combo milestones
    if (this.combo > 0 && this.combo % 15 === 0 && this.pepCooldown <= 0) {
      const line = PEP_COMBO_LINES[(this.combo / 15) % PEP_COMBO_LINES.length | 0];
      this.showPepTalk(line, 0x38e8ff, 3.0);
    }

    this.updateHud();
  }

  private applyInstructorPose(lane: LaneIndex): void {
    const poseMap: Record<LaneIndex, { key: string; name: string }> = {
      0: { key: 'pose_left', name: 'left' },
      1: { key: 'pose_down', name: 'down' },
      2: { key: 'pose_up', name: 'up' },
      3: { key: 'pose_right', name: 'right' },
    };
    const info = poseMap[lane];
    this.currentPose = info.name;
    this.poseHoldTimer = 0.28;
    this.leadSprite.stop();
    this.leadSprite.setTexture(info.key);
    this.leadSprite.setScale(this.leadBaseScale * 1.12);
    this.tweens.add({
      targets: this.leadSprite,
      scaleX: this.leadBaseScale,
      scaleY: this.leadBaseScale,
      duration: 140,
      ease: 'Back.easeOut',
    });
  }

  private spawnHitBurst(x: number, y: number, color: number): void {
    for (let i = 0; i < 8; i++) {
      const angle = (Math.PI * 2 * i) / 8;
      const dot = this.add.circle(x, y, 7, color, 0.95).setDepth(22);
      this.tweens.add({
        targets: dot,
        x: x + Math.cos(angle) * 48,
        y: y + Math.sin(angle) * 48,
        scale: 0.2,
        alpha: 0,
        duration: 280,
        ease: 'Quad.easeOut',
        onComplete: () => dot.destroy(),
      });
    }
  }

  private showJudgment(kind: JudgmentKind): void {
    const colorMap: Record<JudgmentKind, string> = {
      PERFECT: '#ffe64d',
      GREAT: '#38e8ff',
      GOOD: '#5cffb0',
      MISS: '#ff4d6d',
    };
    this.judgmentText.setText(kind === 'MISS' ? 'MISS!' : `${kind}!`);
    this.judgmentText.setColor(colorMap[kind]);
    this.judgmentText.setAlpha(1);
    this.judgmentText.setScale(1.25);
    this.judgmentTimer = 0.55;
    this.tweens.add({
      targets: this.judgmentText,
      scaleX: 1.0,
      scaleY: 1.0,
      duration: 130,
      ease: 'Back.easeOut',
    });
  }

  private spawnHypePopup(word: string, colorHex: string): void {
    const x = this.stageCenterX + Phaser.Math.Between(-90, 90);
    const y = this.stageCenterY - 85 + Phaser.Math.Between(-30, 20);
    const txt = this.add
      .text(x, y, word, {
        fontFamily: 'Bangers',
        fontSize: '40px',
        color: colorHex,
        stroke: '#260845',
        strokeThickness: 8,
      })
      .setOrigin(0.5)
      .setDepth(25)
      .setAngle(Phaser.Math.Between(-8, 8))
      .setScale(0.4);

    this.tweens.add({
      targets: txt,
      scaleX: 1.15,
      scaleY: 1.15,
      duration: 140,
      ease: 'Back.easeOut',
    });

    this.popups.push({ text: txt, vy: -58, life: 0.85, maxLife: 0.85 });
  }

  private showPepTalk(message: string, borderColor: number, duration = 3.2): void {
    this.drawPepBg(borderColor);
    this.pepSpeechText.setText(message);
    this.pepContainer.setAlpha(1);
    this.pepTimer = duration;
    this.pepCooldown = 2.0;
    this.pepContainer.setScale(0.92);
    this.tweens.add({
      targets: this.pepContainer,
      scaleX: 1,
      scaleY: 1,
      duration: 180,
      ease: 'Back.easeOut',
    });
  }

  public update(_time: number, deltaMs: number): void {
    const dt = Math.min(0.05, deltaMs / 1000);
    this.pollHardwareGamepad();
    this.stepSimulation(dt);
  }

  private pollHardwareGamepad(): void {
    if (this.screen !== 'playing' || this.paused || this.rewindingTimer > 0) return;
    if (typeof navigator === 'undefined' || !navigator.getGamepads) return;
    const pads = navigator.getGamepads();
    const pad = pads?.[0];
    if (!pad) return;

    // Standard mapping: 14=Left, 13=Down, 12=Up, 15=Right; face buttons 2=X(Left), 0=A(Down), 3=Y(Up), 1=B(Right)
    const checks: [number, LaneIndex][] = [
      [14, 0],
      [2, 0],
      [13, 1],
      [0, 1],
      [12, 2],
      [3, 2],
      [15, 3],
      [1, 3],
    ];
    for (const [btnIdx, lane] of checks) {
      const pressed = Boolean(pad.buttons[btnIdx]?.pressed);
      const was = Boolean(this.prevGamepadButtons[btnIdx]);
      if (pressed && !was) {
        this.audio.unlock();
        this.handleLaneInput(lane);
      }
      this.prevGamepadButtons[btnIdx] = pressed;
    }
  }

  public stepSimulation(dt: number): void {
    // Animate floating popups even on title/transitions
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const p = this.popups[i];
      p.life -= dt;
      p.text.y += p.vy * dt;
      p.text.setAlpha(Math.max(0, p.life / p.maxLife));
      if (p.life <= 0) {
        p.text.destroy();
        this.popups.splice(i, 1);
      }
    }

    // Pulse LIVE indicator
    this.liveDot.setAlpha(0.45 + 0.55 * Math.abs(Math.sin(this.time.now * 0.004)));

    // Beat pulse on lights & boomboxes even on title screen
    const secPerBeat = 60 / (this.routine?.baseBpm || 124);
    this.beatPhase = (this.beatPhase + dt / secPerBeat) % 1;
    const beatBump = Math.pow(1 - this.beatPhase, 2);
    this.spotlightCenter.setAlpha(0.1 + beatBump * 0.14);
    this.spotlightLeft.setAlpha(0.08 + beatBump * 0.12);
    this.spotlightRight.setAlpha(0.08 + beatBump * 0.12);
    const boomScale = this.leadBaseScale * 0.65 * (1 + beatBump * 0.08);
    this.boomboxLeft.setScale(boomScale);
    this.boomboxRight.setScale(boomScale);

    if (this.screen !== 'playing' || this.paused) return;

    if (this.rewindingTimer > 0) {
      this.rewindingTimer -= dt;
      if (this.rewindingTimer <= 0) {
        this.completeEarlyRestart();
      }
      return;
    }

    if (this.pepCooldown > 0) this.pepCooldown -= dt;
    if (this.pepTimer > 0) {
      this.pepTimer -= dt;
      if (this.pepTimer <= 0) {
        this.tweens.add({ targets: this.pepContainer, alpha: 0, duration: 250 });
      }
    }

    if (this.judgmentTimer > 0) {
      this.judgmentTimer -= dt;
      if (this.judgmentTimer <= 0) {
        this.judgmentText.setAlpha(0);
      }
    }

    // Restore lead instructor to idle dance after directional pose hold
    if (this.poseHoldTimer > 0) {
      this.poseHoldTimer -= dt;
      if (this.poseHoldTimer <= 0) {
        this.currentPose = 'idle';
        this.leadSprite.setTexture('lead_dance');
        this.leadSprite.setScale(this.leadBaseScale);
        this.leadSprite.play('lead_dance_loop', true);
      }
    }

    this.songTimeSec += dt;
    const currentBeat = this.songTimeSec / secPerBeat;

    // Beat flash on floor
    const beatInt = Math.floor(currentBeat);
    if (beatInt !== this.lastBeatInt && beatInt >= 0) {
      this.lastBeatInt = beatInt;
      if (this.currentPose === 'idle') {
        this.leadSprite.setScale(this.leadBaseScale * 1.05);
        this.tweens.add({
          targets: this.leadSprite,
          scaleX: this.leadBaseScale,
          scaleY: this.leadBaseScale,
          duration: 120,
        });
      }
    }

    // Check routine section transitions & Rival Challenge
    this.updateRoutineSections(currentBeat);

    // Spawn & scroll visible notes
    this.updateNotes();

    // Update rival aura shimmer
    if (this.rivalActive) {
      this.rivalAuraPhase += dt * 6;
      this.rivalAura.setScale(1 + Math.sin(this.rivalAuraPhase) * 0.08);
    }

    this.updateHud();

    // Routine complete check
    if (this.songTimeSec >= this.routine.totalDurationSec + 1.0) {
      this.finishRoutine();
    }
  }

  private updateRoutineSections(currentBeat: number): void {
    const sections = this.routine.sections;
    let foundIdx = -1;
    for (let i = 0; i < sections.length; i++) {
      if (currentBeat >= sections[i].startBeat && currentBeat < sections[i].endBeat) {
        foundIdx = i;
        break;
      }
    }
    if (foundIdx === -1 || foundIdx === this.currentSectionIdx) return;

    const prevSection = this.currentSectionIdx >= 0 ? sections[this.currentSectionIdx] : null;
    if (prevSection?.isRivalChallenge && this.rivalActive) {
      this.endRivalChallenge();
    }

    this.currentSectionIdx = foundIdx;
    const sec = sections[foundIdx];
    this.sectionBadgeText.setText(sec.name);
    this.sectionBadgeText.setColor(sec.isRivalChallenge ? '#ffe64d' : '#5cffb0');

    if (sec.isRivalChallenge) {
      this.startRivalChallenge(sec.pepTalk);
    } else {
      this.audio.setIntensity(1);
      this.audio.setBpm(this.routine.baseBpm);
      this.showPepTalk(sec.pepTalk, 0x38e8ff, 3.2);
    }
  }

  private startRivalChallenge(pepTalk: string): void {
    this.rivalActive = true;
    this.rivalChallengeHits = 0;
    this.rivalChallengeMisses = 0;
    this.audio.setIntensity(2);
    this.audio.setBpm(Math.round(this.routine.baseBpm * 1.04));
    this.audio.playSfx('rival_horn', 0.7);

    this.rivalAura.setVisible(true);
    this.rivalSprite.setVisible(true);
    this.rivalTag.setVisible(true);
    this.rivalSprite.setScale(0.1);
    const rivalScale = this.leadBaseScale * (312 / 269);
    this.tweens.add({
      targets: this.rivalSprite,
      scaleX: rivalScale,
      scaleY: rivalScale,
      duration: 320,
      ease: 'Back.easeOut',
    });

    this.spawnHypePopup('RIVAL CHALLENGE!', '#ffe64d');
    this.showPepTalk(pepTalk, 0xffe64d, 3.8);
  }

  private endRivalChallenge(): void {
    this.rivalActive = false;
    this.audio.setIntensity(1);
    this.audio.setBpm(this.routine.baseBpm);
    this.rivalAura.setVisible(false);
    this.rivalSprite.setVisible(false);
    this.rivalTag.setVisible(false);

    if (this.rivalChallengeHits >= 8 && this.rivalChallengeMisses <= 3) {
      this.rivalChallengesWon++;
      this.score += 2500;
      this.stars = Math.min(5.0, this.stars + 0.5);
      this.audio.playSfx('cheer', 0.75);
      this.spawnHypePopup('RIVAL DEFEATED! +2500', '#5cffb0');
      this.showPepTalk('YOU SMOKED ROXY CHROME! THAT\'S STUDIO GOLD!', 0x5cffb0, 3.2);
    } else {
      this.spawnHypePopup('KEEP PUSHING!', '#ff5ebc');
      this.showPepTalk('ROXY SLIPPED AWAY! LOCK IN THAT RHYTHM!', 0xff5ebc, 3.0);
    }
  }

  private updateNotes(): void {
    const highwaySpan = this.highwayBottom - this.receptorY;
    const speedPxPerSec = highwaySpan / this.noteTravelSec;
    const spawnAheadSec = this.noteTravelSec + 0.15;
    const missThresholdSec = -0.19;

    for (const note of this.routine.notes) {
      if (note.hit || note.missed) continue;
      const dt = note.timeSec - this.songTimeSec;

      if (dt < missThresholdSec) {
        note.missed = true;
        this.onNoteMissed(note);
        continue;
      }

      if (dt <= spawnAheadSec) {
        let entry = this.activeNotes.get(note.id);
        if (!entry) {
          const meta = LANES[note.lane];
          const sprite = this.add
            .image(this.laneCentersX[note.lane], this.highwayBottom, 'arrow_cue')
            .setAngle(meta.angleDeg)
            .setTint(note.isRivalNote ? 0xffe64d : meta.color)
            .setDisplaySize(58, 58)
            .setDepth(16);
          let halo: Phaser.GameObjects.Arc | undefined;
          if (note.isRivalNote) {
            halo = this.add.circle(this.laneCentersX[note.lane], this.highwayBottom, 34, 0xb84dff, 0.22).setDepth(15);
            halo.setStrokeStyle(2.5, 0xffe64d, 0.9);
            this.highwayContainer.add(halo);
          }
          this.highwayContainer.add(sprite);
          entry = { note, sprite, halo };
          this.activeNotes.set(note.id, entry);
        }
        const y = this.receptorY + dt * speedPxPerSec;
        entry.sprite.setPosition(this.laneCentersX[note.lane], y);
        if (entry.halo) entry.halo.setPosition(this.laneCentersX[note.lane], y);
      }
    }
  }

  private onNoteMissed(note: ChartNote): void {
    const active = this.activeNotes.get(note.id);
    if (active) {
      active.sprite.destroy();
      if (active.halo) active.halo.destroy();
      this.activeNotes.delete(note.id);
    }

    this.misses++;
    this.combo = 0;
    if (this.rivalActive) this.rivalChallengeMisses++;

    const drain = DIFFICULTIES[this.difficulty].starDrainPerMiss;
    this.stars = Math.max(0, this.stars - drain);
    this.audio.playSfx('miss', 0.55);
    this.showJudgment('MISS');

    if (this.stars <= 1.4 && this.pepCooldown <= 0) {
      const line = PEP_LOW_STAR_LINES[this.misses % PEP_LOW_STAR_LINES.length];
      this.showPepTalk(line, 0xff4d6d, 2.8);
    }

    if (this.stars <= 0.5) {
      this.triggerEarlyRestart();
    }
  }

  private finishRoutine(): void {
    if (this.rivalActive) {
      this.endRivalChallenge();
    }
    this.audio.playSfx('cheer', 0.85);
    this.setScreen('gameover');

    const totalNotes = this.hits + this.misses;
    const accuracy = totalNotes > 0 ? Math.round((this.hits / totalNotes) * 100) : 100;
    const roundedStars = Math.max(1, Math.min(5, Math.round(this.stars)));

    // Persist lifetime record
    this.bestRecord = {
      bestScore: Math.max(this.bestRecord.bestScore, this.score),
      bestStars: Math.max(this.bestRecord.bestStars, Number(this.stars.toFixed(1))),
      bestCombo: Math.max(this.bestRecord.bestCombo, this.maxCombo),
      routinesCleared: this.bestRecord.routinesCleared + 1,
    };
    void saveBestRecord(this.bestRecord);
    this.refreshTitleBest();

    this.goTitleText.setText(roundedStars >= 4 ? 'TUBULAR ROUTINE!' : 'BROADCAST COMPLETE!');
    for (let i = 0; i < 5; i++) {
      const lit = i < roundedStars;
      this.goStars[i].setAlpha(lit ? 1 : 0.25);
      this.goStars[i].setTint(lit ? 0xffffff : 0x553b7a);
    }
    this.goStatsText.setText(
      `SCORE: ${this.score.toLocaleString()}   (BEST: ${this.bestRecord.bestScore.toLocaleString()})\n` +
        `MAX STREAK: x${this.maxCombo}   •   ACCURACY: ${accuracy}%\n` +
        `PERFECTS: ${this.perfects}   •   RIVAL WINS: ${this.rivalChallengesWon}`
    );
  }

  private updateHud(): void {
    this.scoreText.setText(`SCORE ${String(this.score).padStart(6, '0')}`);
    this.comboText.setText(`COMBO x${this.combo}`);
    this.comboText.setColor(this.combo >= 15 ? '#ffe64d' : this.combo >= 5 ? '#5cffb0' : '#38e8ff');

    // Star rating meter & icons
    const frac = Math.max(0, Math.min(1, this.stars / 5.0));
    this.starBarFill.width = Math.max(2, 166 * frac);
    this.starBarFill.setFillStyle(this.stars <= 1.2 ? 0xff4d6d : this.stars >= 4.0 ? 0x5cffb0 : 0xffe64d);

    for (let i = 0; i < 5; i++) {
      const filled = this.stars >= i + 0.75;
      this.starIcons[i].setAlpha(filled ? 1 : 0.26);
      this.starIcons[i].setTint(filled ? 0xffffff : 0x62448c);
    }

    // Progress bar
    const prog = Math.max(0, Math.min(1, this.songTimeSec / this.routine.totalDurationSec));
    this.progressBarFill.width = this.progressBarBg.width * prog;
  }

  private layoutScene(): void {
    const w = this.scale.width;
    const h = this.scale.height;
    this.viewW = w;
    this.viewH = h;
    const portrait = h > w * 1.05;

    // Cover background cleanly
    const bgScale = Math.max(w / 2048, h / 1024);
    this.bgImage.setPosition(w / 2, h / 2).setScale(bgScale);

    // Retro TV Broadcast corner brackets & scanlines
    this.tvFrameGfx.clear();
    this.tvFrameGfx.lineStyle(4, 0x38e8ff, 0.75);
    const pad = 10;
    const corner = 26;
    // TL
    this.tvFrameGfx.beginPath();
    this.tvFrameGfx.moveTo(pad, pad + corner);
    this.tvFrameGfx.lineTo(pad, pad);
    this.tvFrameGfx.lineTo(pad + corner, pad);
    this.tvFrameGfx.strokePath();
    // TR
    this.tvFrameGfx.beginPath();
    this.tvFrameGfx.moveTo(w - pad - corner, pad);
    this.tvFrameGfx.lineTo(w - pad, pad);
    this.tvFrameGfx.lineTo(w - pad, pad + corner);
    this.tvFrameGfx.strokePath();
    // BL
    this.tvFrameGfx.beginPath();
    this.tvFrameGfx.moveTo(pad, h - pad - corner);
    this.tvFrameGfx.lineTo(pad, h - pad);
    this.tvFrameGfx.lineTo(pad + corner, h - pad);
    this.tvFrameGfx.strokePath();
    // BR
    this.tvFrameGfx.beginPath();
    this.tvFrameGfx.moveTo(w - pad - corner, h - pad);
    this.tvFrameGfx.lineTo(w - pad, h - pad);
    this.tvFrameGfx.lineTo(w - pad, h - pad - corner);
    this.tvFrameGfx.strokePath();

    // Subtle VHS scanlines
    this.scanlinesGfx.clear();
    this.scanlinesGfx.fillStyle(0x000000, 0.05);
    for (let sy = 0; sy < h; sy += 6) {
      this.scanlinesGfx.fillRect(0, sy, w, 2);
    }

    // Top HUD positioning with safe margins inside TV corner brackets
    const topY = 34;
    const leftSafe = 30;
    const rightSafe = w - 30;

    this.liveDot.setPosition(leftSafe + 6, topY);
    this.liveText.setPosition(leftSafe + 20, topY);
    this.showBadgeText.setPosition(leftSafe, topY + 28);
    this.sectionBadgeText.setPosition(leftSafe, topY + 56);

    // Top-right Mute & Pause buttons
    this.muteBtn.setPosition(rightSafe - 56, topY);
    this.pauseBtn.setPosition(rightSafe - 174, topY);

    // Score, Combo & Star Meter
    const compact = w < 900;
    this.scoreText.setFontSize(compact ? '18px' : '22px');
    this.comboText.setFontSize(compact ? '22px' : '28px');

    this.scoreText.setPosition(rightSafe, topY + 34);
    this.comboText.setPosition(rightSafe, topY + 62);

    const starCenterX = portrait ? w * 0.5 : Math.min(w * 0.52, rightSafe - 340);
    const starY = portrait ? topY + 86 : topY + 4;
    for (let i = 0; i < 5; i++) {
      this.starIcons[i].setPosition(starCenterX - 60 + i * 30, starY);
    }
    this.starBarBg.setPosition(starCenterX, starY + 22);
    this.starBarFill.setPosition(starCenterX - 83, starY + 22);

    const progW = Math.min(340, w * 0.32);
    this.progressBarBg.setPosition(starCenterX, starY + 42).setSize(progW, 8);
    this.progressBarFill.setPosition(starCenterX - progW / 2, starY + 42);

    // Stage & Highway split layout
    if (portrait) {
      this.stageCenterX = w * 0.5;
      this.stageCenterY = h * 0.34;
      this.leadBaseScale = Math.min(w, h) / 1400;

      this.highwayW = Math.min(w - 40, 380);
      this.highwayX = (w - this.highwayW) / 2;
      this.highwayTop = h * 0.5;
      this.highwayBottom = h - 32;
      this.receptorY = this.highwayTop + 56;
    } else {
      const shortLandscape = h < 500;
      this.stageCenterX = w * 0.28;
      this.stageCenterY = shortLandscape ? h * 0.68 : h * 0.59;
      this.leadBaseScale = Math.min(w / 1850, h / 1100);
      this.leadBaseScale = Math.max(0.32, Math.min(0.66, this.leadBaseScale));

      this.highwayW = Math.min(420, w * 0.37);
      this.highwayX = w - this.highwayW - Math.max(28, w * 0.04);
      this.highwayTop = shortLandscape ? 110 : 122;
      this.highwayBottom = h - (shortLandscape ? 20 : 36);
      this.receptorY = this.highwayTop + (shortLandscape ? 54 : 62);
    }

    // Position Stage characters & lights
    const spreadX = 165 * this.leadBaseScale * 2;
    const backupScale = this.leadBaseScale * 0.88;
    const rivalScale = this.leadBaseScale * (312 / 269);

    this.spotlightCenter.setPosition(this.stageCenterX, this.stageCenterY).setRadius(165 * this.leadBaseScale * 2);
    this.spotlightLeft.setPosition(this.stageCenterX - spreadX, this.stageCenterY - 40).setRadius(115 * this.leadBaseScale * 2);
    this.spotlightRight.setPosition(this.stageCenterX + spreadX, this.stageCenterY - 40).setRadius(115 * this.leadBaseScale * 2);

    this.leadSprite.setPosition(this.stageCenterX, this.stageCenterY).setScale(this.leadBaseScale);
    this.backupLeft.setPosition(this.stageCenterX - spreadX, this.stageCenterY - 56).setScale(backupScale);
    this.backupRight.setPosition(this.stageCenterX + spreadX, this.stageCenterY - 56).setScale(backupScale);

    const rivalX = this.stageCenterX + spreadX * 0.92;
    const rivalY = this.stageCenterY + 56;
    this.rivalAura.setPosition(rivalX, rivalY).setRadius(98 * rivalScale * 1.8);
    this.rivalSprite.setPosition(rivalX, rivalY).setScale(rivalScale);
    this.rivalTag.setPosition(rivalX, rivalY - 115 * rivalScale * 1.4);

    this.boomboxLeft.setPosition(this.stageCenterX - spreadX * 1.15, this.stageCenterY - 140 * this.leadBaseScale * 1.8);
    this.boomboxRight.setPosition(this.stageCenterX + spreadX * 1.15, this.stageCenterY - 140 * this.leadBaseScale * 1.8);

    // Draw Rhythm Highway
    this.highwayBg.clear();
    this.highwayBg.fillStyle(0x1b0838, 0.82);
    this.highwayBg.fillRoundedRect(this.highwayX, this.highwayTop, this.highwayW, this.highwayBottom - this.highwayTop, 18);
    this.highwayBg.lineStyle(4, 0xff5ebc, 0.95);
    this.highwayBg.strokeRoundedRect(this.highwayX, this.highwayTop, this.highwayW, this.highwayBottom - this.highwayTop, 18);

    // Subtle vertical lane dividers + hit line
    const colW = this.highwayW / 4;
    this.highwayBg.lineStyle(2, 0x4b2482, 0.7);
    for (let i = 1; i < 4; i++) {
      const lx = this.highwayX + colW * i;
      this.highwayBg.lineBetween(lx, this.highwayTop + 12, lx, this.highwayBottom - 12);
    }
    this.highwayBg.lineStyle(3, 0x38e8ff, 0.4);
    this.highwayBg.lineBetween(this.highwayX + 10, this.receptorY, this.highwayX + this.highwayW - 10, this.receptorY);

    for (let i = 0; i < 4; i++) {
      const cx = this.highwayX + colW * (i + 0.5);
      this.laneCentersX[i] = cx;
      this.receptorRings[i].setPosition(cx, this.receptorY);
      this.receptorSprites[i].setPosition(cx, this.receptorY).setDisplaySize(54, 54);
      this.receptorLabels[i].setPosition(cx, this.receptorY - 44);
    }
    this.judgmentText.setPosition(this.highwayX + this.highwayW / 2, this.receptorY + 62);

    // Pep Talk banner (safe mid-left, away from bottom-left mobile gamepad)
    const shortLandscape = !portrait && h < 500;
    const pepScale = shortLandscape ? 0.72 : compact ? 0.84 : 1.0;
    const pepX = portrait ? w * 0.5 : Math.max(leftSafe + 178 * pepScale, w * 0.16);
    const pepY = portrait ? topY + 150 : shortLandscape ? topY + 104 : Math.max(158, h * 0.22);
    this.pepContainer.setPosition(pepX, pepY).setScale(pepScale);

    // Overlays
    const overlayScale = Math.min(1, (w - 32) / 560, (h - 90) / 460);
    const titleX = portrait || w < 760 ? w / 2 : w * 0.72;
    const titleY = portrait || w < 760 ? h / 2 : h * 0.53;
    this.titleOverlay.setPosition(titleX, titleY).setScale(overlayScale);
    this.gameOverOverlay.setPosition(w / 2, h / 2).setScale(overlayScale);
    this.pauseOverlay.setPosition(w / 2, h / 2).setScale(overlayScale);
    this.rewindBanner.setPosition(w / 2, h / 2).setScale(overlayScale);
  }

  public getStateSnapshot(): GameStateSnapshot {
    const progress =
      this.routine && this.routine.totalDurationSec > 0
        ? Math.max(0, Math.min(1, this.songTimeSec / this.routine.totalDurationSec))
        : 0;
    return {
      screen: this.screen,
      score: this.score,
      bestScore: this.bestRecord.bestScore,
      lives: Math.max(0, Math.round(this.stars * 2)),
      stars: Number(this.stars.toFixed(2)),
      combo: this.combo,
      maxCombo: this.maxCombo,
      hits: this.hits,
      misses: this.misses,
      difficulty: this.difficulty,
      rivalActive: this.rivalActive,
      restarts: this.restarts,
      progress: Number(progress.toFixed(3)),
      songTimeSec: Number(this.songTimeSec.toFixed(3)),
      player: {
        pose: this.currentPose,
        lastLane: this.lastLane,
        x: Math.round(this.leadSprite?.x || 0),
        y: Math.round(this.leadSprite?.y || 0),
      },
    };
  }
}
