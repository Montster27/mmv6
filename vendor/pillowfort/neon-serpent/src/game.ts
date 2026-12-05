import { SynthAudio } from './audio';
import {
  loadHighScore,
  loadMutedPref,
  registerAutoSave,
  saveHighScore,
  saveMutedPref,
  setTouchGamepad,
} from './platform';
import {
  Dir,
  EnergyNode,
  FloatingCallout,
  GameHandle,
  GameStateSnapshot,
  GridPos,
  MovingBarrier,
  ScreenState,
  Shockwave,
  TunnelPulse,
  VectorParticle,
} from './types';

const GRID_COLS = 24;
const GRID_ROWS = 18;

const COLOR_BG = '#050510';
const COLOR_CYAN = '#00f5ff';
const COLOR_MAGENTA = '#ff2bd6';
const COLOR_VIOLET = '#9d4edd';
const COLOR_AMBER = '#ffbe0b';
const COLOR_CRIMSON = '#ff2a6d';
const COLOR_WHITE = '#f4fbff';

interface LayoutRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface ButtonHitBox extends LayoutRect {
  id: 'start' | 'restart' | 'mute' | 'pause';
}

function oppositeDir(a: Dir, b: Dir): boolean {
  return (
    (a === 'UP' && b === 'DOWN') ||
    (a === 'DOWN' && b === 'UP') ||
    (a === 'LEFT' && b === 'RIGHT') ||
    (a === 'RIGHT' && b === 'LEFT')
  );
}

function dirDelta(dir: Dir): GridPos {
  switch (dir) {
    case 'UP':
      return { x: 0, y: -1 };
    case 'DOWN':
      return { x: 0, y: 1 };
    case 'LEFT':
      return { x: -1, y: 0 };
    case 'RIGHT':
      return { x: 1, y: 0 };
  }
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export class NeonSerpentGame {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private audio = new SynthAudio();

  private viewW = 1280;
  private viewH = 720;
  private dpr = 1;
  private cellSize = 32;
  private boardRect: LayoutRect = { x: 0, y: 0, w: 768, h: 576 };
  private topHudH = 64;
  private isCompact = false;

  private buttons: ButtonHitBox[] = [];
  private hoverButtonId: string | null = null;

  private screen: ScreenState = 'title';
  private paused = false;
  private score = 0;
  private highScore = 0;
  private isNewHighScore = false;
  private level = 1;
  private nodesCollected = 0;
  private combo = 1;
  private comboTimer = 0;
  private bestLength = 4;

  // Serpent state
  private snake: GridPos[] = [];
  private prevSnake: GridPos[] = [];
  private dir: Dir = 'RIGHT';
  private inputQueue: Dir[] = [];
  private pendingGrowth = 0;
  private stepAccumulator = 0;
  private stepInterval = 0.135;
  private eatWaves: number[] = [];

  // Title attract mode serpent
  private demoSnake: GridPos[] = [];
  private demoPrevSnake: GridPos[] = [];
  private demoDir: Dir = 'RIGHT';
  private demoStepTimer = 0;
  private demoTarget: GridPos = { x: 18, y: 9 };

  // World items & hazards
  private nodes: EnergyNode[] = [];
  private barriers: MovingBarrier[] = [];
  private nextBarrierId = 1;
  private nearMissCooldowns = new Map<number, number>();

  // Visual FX
  private time = 0;
  private hitStopTimer = 0;
  private shakeTimer = 0;
  private shakeIntensity = 0;
  private borderFlash = 0;
  private borderFlashColor = COLOR_CYAN;
  private gameOverRevealTimer = 0;
  private levelBannerTimer = 0;
  private levelBannerText = '';

  private particles: VectorParticle[] = [];
  private shockwaves: Shockwave[] = [];
  private callouts: FloatingCallout[] = [];
  private tunnelPulses: TunnelPulse[] = [];

  // Input & loop tracking
  private rafId = 0;
  private lastFrameTime = 0;
  private touchStart: { x: number; y: number } | null = null;
  private gamepadPrevDir: Dir | null = null;
  private gamepadPrevAction = false;
  private unsubAutoSave: () => void = () => {};
  private fontsReady = false;

  private resizeHandler = () => this.updateLayout();
  private keyDownHandler = (e: KeyboardEvent) => this.onKeyDown(e);
  private pointerDownHandler = (e: PointerEvent) => this.onPointerDown(e);
  private pointerMoveHandler = (e: PointerEvent) => this.onPointerMove(e);
  private pointerUpHandler = (e: PointerEvent) => this.onPointerUp(e);
  private contextLostHandler = (e: Event) => {
    e.preventDefault();
  };

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) {
      throw new Error('Could not initialize 2D canvas context');
    }
    this.ctx = context;

    this.initDemoSnake();
    this.resetRunState();
    this.screen = 'title';
    this.updateLayout();
    this.attachEvents();
    this.registerDebugHandle();
    void this.hydratePersistentState();
  }

  private async hydratePersistentState(): Promise<void> {
    if (document.fonts && document.fonts.ready) {
      void document.fonts.ready.then(() => {
        this.fontsReady = true;
      });
    } else {
      this.fontsReady = true;
    }

    const [savedHigh, savedMuted] = await Promise.all([loadHighScore(), loadMutedPref()]);
    this.highScore = Math.max(this.highScore, savedHigh);
    this.audio.setMuted(savedMuted);
    this.unsubAutoSave = registerAutoSave(() => this.highScore);
  }

  public startLoop(): void {
    this.lastFrameTime = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - this.lastFrameTime) / 1000));
      this.lastFrameTime = now;
      this.tick(dt);
      this.render();
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  public destroy(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.resizeHandler);
    window.removeEventListener('keydown', this.keyDownHandler);
    this.canvas.removeEventListener('pointerdown', this.pointerDownHandler);
    this.canvas.removeEventListener('pointermove', this.pointerMoveHandler);
    this.canvas.removeEventListener('pointerup', this.pointerUpHandler);
    this.canvas.removeEventListener('webglcontextlost', this.contextLostHandler);
    this.unsubAutoSave();
    setTouchGamepad(false);
  }

  private attachEvents(): void {
    window.addEventListener('resize', this.resizeHandler);
    window.addEventListener('keydown', this.keyDownHandler);
    this.canvas.addEventListener('pointerdown', this.pointerDownHandler);
    this.canvas.addEventListener('pointermove', this.pointerMoveHandler);
    this.canvas.addEventListener('pointerup', this.pointerUpHandler);
    this.canvas.addEventListener('webglcontextlost', this.contextLostHandler);
  }

  private registerDebugHandle(): void {
    const self = this;
    const handle: GameHandle = {
      get state(): GameStateSnapshot {
        const head = self.snake[0] ?? { x: 0, y: 0 };
        return {
          screen: self.screen,
          score: self.score,
          highScore: self.highScore,
          lives: self.screen === 'gameover' ? 0 : 1,
          level: self.level,
          length: self.snake.length,
          combo: self.combo,
          paused: self.paused,
          muted: self.audio.isMuted(),
          speedMs: Math.round(self.stepInterval * 1000),
          player: { x: head.x, y: head.y, dir: self.dir },
          barriersCount: self.barriers.length,
        };
      },
      sim(seconds: number) {
        const fixedDt = 1 / 60;
        const steps = Math.max(1, Math.round(seconds / fixedDt));
        for (let i = 0; i < steps; i++) {
          self.tick(fixedDt);
        }
        self.render();
      },
      pause() {
        if (self.screen === 'playing') {
          self.paused = true;
          self.audio.setMusicActive(false);
        }
      },
      resume() {
        if (self.screen === 'playing') {
          self.paused = false;
          self.audio.setMusicActive(true);
        }
      },
      start() {
        self.startGame();
      },
      restart() {
        self.startGame();
      },
    };
    window.game = handle;
  }

  private updateLayout(): void {
    const rect = this.canvas.getBoundingClientRect();
    this.viewW = Math.max(320, Math.floor(rect.width || window.innerWidth));
    this.viewH = Math.max(240, Math.floor(rect.height || window.innerHeight));
    this.dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));

    this.canvas.width = Math.floor(this.viewW * this.dpr);
    this.canvas.height = Math.floor(this.viewH * this.dpr);

    this.isCompact = this.viewW < 620 || this.viewH < 480;
    this.topHudH = this.isCompact ? 76 : 68;

    const sideMargin = Math.max(18, Math.floor(this.viewW * 0.055));
    const bottomMargin = Math.max(20, Math.floor(this.viewH * 0.055));
    const availW = Math.max(180, this.viewW - sideMargin * 2);
    const availH = Math.max(150, this.viewH - this.topHudH - bottomMargin);

    this.cellSize = Math.max(10, Math.floor(Math.min(availW / GRID_COLS, availH / GRID_ROWS)));
    const boardW = this.cellSize * GRID_COLS;
    const boardH = this.cellSize * GRID_ROWS;
    const boardX = Math.floor((this.viewW - boardW) / 2);
    const boardY = Math.floor(this.topHudH + (availH - boardH) / 2);

    this.boardRect = { x: boardX, y: boardY, w: boardW, h: boardH };
  }

  private initDemoSnake(): void {
    this.demoSnake = [
      { x: 8, y: 9 },
      { x: 7, y: 9 },
      { x: 6, y: 9 },
      { x: 5, y: 9 },
      { x: 4, y: 9 },
      { x: 3, y: 9 },
    ];
    this.demoPrevSnake = this.demoSnake.map((p) => ({ ...p }));
    this.demoDir = 'RIGHT';
    this.demoTarget = { x: 18, y: 5 };
    this.demoStepTimer = 0;
  }

  private resetRunState(): void {
    this.score = 0;
    this.isNewHighScore = false;
    this.level = 1;
    this.nodesCollected = 0;
    this.combo = 1;
    this.comboTimer = 0;
    this.paused = false;

    this.snake = [
      { x: 6, y: 9 },
      { x: 5, y: 9 },
      { x: 4, y: 9 },
      { x: 3, y: 9 },
    ];
    this.prevSnake = this.snake.map((p) => ({ ...p }));
    this.bestLength = this.snake.length;
    this.dir = 'RIGHT';
    this.inputQueue = [];
    this.pendingGrowth = 0;
    this.stepAccumulator = 0;
    this.stepInterval = this.computeStepInterval(1);
    this.eatWaves = [];

    this.nodes = [];
    this.barriers = [];
    this.nextBarrierId = 1;
    this.nearMissCooldowns.clear();

    this.particles = [];
    this.shockwaves = [];
    this.callouts = [];
    this.tunnelPulses = [];
    this.hitStopTimer = 0;
    this.shakeTimer = 0;
    this.borderFlash = 0;
    this.gameOverRevealTimer = 0;
    this.levelBannerTimer = 0;

    // Spawn 1 readable initial patrolling barrier away from starting lane
    this.spawnBarrier(false);
    this.spawnNode('core');
    this.audio.setIntensity(1);
  }

  private computeStepInterval(level: number): number {
    return Math.max(0.068, 0.135 - (level - 1) * 0.0085);
  }

  public startGame(): void {
    this.audio.unlock();
    this.audio.playClick();
    this.resetRunState();
    this.screen = 'playing';
    this.audio.setMusicActive(true);
    setTouchGamepad(true);
    this.triggerTunnelPulse(COLOR_CYAN, 1.0);
  }

  private queueDirection(next: Dir): void {
    if (this.screen !== 'playing' || this.paused) return;
    const referenceDir = this.inputQueue.length > 0 ? this.inputQueue[this.inputQueue.length - 1] : this.dir;
    if (next === referenceDir || oppositeDir(next, referenceDir)) {
      return;
    }
    if (this.inputQueue.length < 2) {
      this.inputQueue.push(next);
    }
  }

  private onKeyDown(e: KeyboardEvent): void {
    this.audio.unlock();

    const code = e.code;
    const key = e.key;

    if (code === 'KeyM' || key === 'm' || key === 'M') {
      const muted = this.audio.toggleMute();
      void saveMutedPref(muted);
      return;
    }

    if (this.screen === 'title') {
      if (code === 'Space' || code === 'Enter' || code.startsWith('Arrow') || ['KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(code)) {
        e.preventDefault();
        this.startGame();
      }
      return;
    }

    if (this.screen === 'gameover') {
      if ((code === 'Space' || code === 'Enter') && this.gameOverRevealTimer >= 0.45) {
        e.preventDefault();
        this.startGame();
      }
      return;
    }

    if (code === 'KeyP' || code === 'Escape') {
      e.preventDefault();
      this.togglePause();
      return;
    }

    if (this.paused) {
      if (code === 'Space' || code === 'Enter') {
        e.preventDefault();
        this.togglePause();
      }
      return;
    }

    let nextDir: Dir | null = null;
    if (code === 'ArrowUp' || code === 'KeyW') nextDir = 'UP';
    else if (code === 'ArrowDown' || code === 'KeyS') nextDir = 'DOWN';
    else if (code === 'ArrowLeft' || code === 'KeyA') nextDir = 'LEFT';
    else if (code === 'ArrowRight' || code === 'KeyD') nextDir = 'RIGHT';

    if (nextDir) {
      e.preventDefault();
      this.queueDirection(nextDir);
    }
  }

  private togglePause(): void {
    if (this.screen !== 'playing') return;
    this.paused = !this.paused;
    this.audio.playClick();
    this.audio.setMusicActive(!this.paused);
  }

  private getCanvasCoords(e: PointerEvent): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  }

  private hitTestButton(x: number, y: number): ButtonHitBox | null {
    for (let i = this.buttons.length - 1; i >= 0; i--) {
      const b = this.buttons[i];
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
        return b;
      }
    }
    return null;
  }

  private onPointerMove(e: PointerEvent): void {
    const pt = this.getCanvasCoords(e);
    const hit = this.hitTestButton(pt.x, pt.y);
    this.hoverButtonId = hit ? hit.id : null;
  }

  private onPointerDown(e: PointerEvent): void {
    this.audio.unlock();
    const pt = this.getCanvasCoords(e);
    const hit = this.hitTestButton(pt.x, pt.y);

    if (hit) {
      if (hit.id === 'mute') {
        const muted = this.audio.toggleMute();
        void saveMutedPref(muted);
        this.audio.playClick();
        return;
      }
      if (hit.id === 'pause') {
        this.togglePause();
        return;
      }
      if (hit.id === 'start' && this.screen === 'title') {
        this.startGame();
        return;
      }
      if (hit.id === 'restart' && this.screen === 'gameover') {
        this.startGame();
        return;
      }
    }

    if (this.screen === 'title') {
      this.startGame();
      return;
    }

    if (this.screen === 'gameover' && this.gameOverRevealTimer >= 0.45) {
      this.startGame();
      return;
    }

    if (this.screen === 'playing') {
      if (this.paused) {
        this.togglePause();
        return;
      }
      this.touchStart = { x: pt.x, y: pt.y };
    }
  }

  private onPointerUp(e: PointerEvent): void {
    if (!this.touchStart || this.screen !== 'playing' || this.paused) {
      this.touchStart = null;
      return;
    }
    const pt = this.getCanvasCoords(e);
    const dx = pt.x - this.touchStart.x;
    const dy = pt.y - this.touchStart.y;
    this.touchStart = null;

    if (Math.hypot(dx, dy) < 22) {
      return;
    }

    if (Math.abs(dx) > Math.abs(dy)) {
      this.queueDirection(dx > 0 ? 'RIGHT' : 'LEFT');
    } else {
      this.queueDirection(dy > 0 ? 'DOWN' : 'UP');
    }
  }

  private pollGamepad(): void {
    if (!navigator.getGamepads) return;
    const pads = navigator.getGamepads();
    let activePad: Gamepad | null = null;
    for (let i = 0; i < pads.length; i++) {
      if (pads[i] && pads[i]!.connected) {
        activePad = pads[i];
        break;
      }
    }
    if (!activePad) return;

    const actionPressed = Boolean(activePad.buttons[0]?.pressed || activePad.buttons[9]?.pressed);
    if (actionPressed && !this.gamepadPrevAction) {
      this.audio.unlock();
      if (this.screen === 'title') {
        this.startGame();
      } else if (this.screen === 'gameover' && this.gameOverRevealTimer >= 0.45) {
        this.startGame();
      } else if (this.screen === 'playing' && activePad.buttons[9]?.pressed) {
        this.togglePause();
      }
    }
    this.gamepadPrevAction = actionPressed;

    let gpDir: Dir | null = null;
    if (activePad.buttons[12]?.pressed) gpDir = 'UP';
    else if (activePad.buttons[13]?.pressed) gpDir = 'DOWN';
    else if (activePad.buttons[14]?.pressed) gpDir = 'LEFT';
    else if (activePad.buttons[15]?.pressed) gpDir = 'RIGHT';
    else if (activePad.axes.length >= 2) {
      const ax = activePad.axes[0];
      const ay = activePad.axes[1];
      if (Math.abs(ax) > 0.5 || Math.abs(ay) > 0.5) {
        if (Math.abs(ax) > Math.abs(ay)) {
          gpDir = ax > 0 ? 'RIGHT' : 'LEFT';
        } else {
          gpDir = ay > 0 ? 'DOWN' : 'UP';
        }
      }
    }

    if (gpDir && gpDir !== this.gamepadPrevDir) {
      this.queueDirection(gpDir);
    }
    this.gamepadPrevDir = gpDir;
  }

  private tick(dt: number): void {
    this.time += dt;
    this.audio.update();
    this.pollGamepad();

    // Always animate FX particles, shockwaves, callouts, and tunnel pulses
    this.updateFX(dt);

    if (this.screen === 'title') {
      this.updateDemoAttract(dt);
      return;
    }

    if (this.screen === 'gameover') {
      this.gameOverRevealTimer += dt;
      return;
    }

    if (this.paused) {
      return;
    }

    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - dt);
      return;
    }

    if (this.levelBannerTimer > 0) {
      this.levelBannerTimer = Math.max(0, this.levelBannerTimer - dt);
    }

    // Combo decay
    if (this.combo > 1) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.combo = 1;
        this.comboTimer = 0;
      }
    }

    // Near-miss cooldowns
    for (const [id, cd] of this.nearMissCooldowns.entries()) {
      if (cd <= dt) this.nearMissCooldowns.delete(id);
      else this.nearMissCooldowns.set(id, cd - dt);
    }

    // Update timed bonus nodes
    for (let i = this.nodes.length - 1; i >= 0; i--) {
      const n = this.nodes[i];
      n.phase += dt * 3.2;
      if (n.ttl > 0) {
        n.ttl -= dt;
        if (n.ttl <= 0) {
          this.nodes.splice(i, 1);
        }
      }
    }

    // Eat pulse wave traveling head -> tail
    for (let i = this.eatWaves.length - 1; i >= 0; i--) {
      this.eatWaves[i] += dt * 1.9;
      if (this.eatWaves[i] > 1.2) {
        this.eatWaves.splice(i, 1);
      }
    }

    // Update moving barriers
    this.updateBarriers(dt);
    if (this.screen !== 'playing') return;

    // Advance serpent step accumulator
    this.stepAccumulator += dt;
    while (this.stepAccumulator >= this.stepInterval) {
      this.stepAccumulator -= this.stepInterval;
      this.stepSerpent();
      if (this.screen !== 'playing') break;
    }
  }

  private updateDemoAttract(dt: number): void {
    const demoInterval = 0.12;
    this.demoStepTimer += dt;
    while (this.demoStepTimer >= demoInterval) {
      this.demoStepTimer -= demoInterval;
      this.demoPrevSnake = this.demoSnake.map((p) => ({ ...p }));

      const head = this.demoSnake[0];
      const candidates: Dir[] = ['UP', 'DOWN', 'LEFT', 'RIGHT'].filter(
        (d) => !oppositeDir(d as Dir, this.demoDir)
      ) as Dir[];

      let bestDir = this.demoDir;
      let bestScore = Infinity;

      for (const cand of candidates) {
        const d = dirDelta(cand);
        const nx = head.x + d.x;
        const ny = head.y + d.y;
        if (nx < 1 || nx >= GRID_COLS - 1 || ny < 1 || ny >= GRID_ROWS - 1) continue;
        if (this.demoSnake.some((seg, idx) => idx < this.demoSnake.length - 1 && seg.x === nx && seg.y === ny)) {
          continue;
        }
        const dist = Math.abs(nx - this.demoTarget.x) + Math.abs(ny - this.demoTarget.y);
        if (dist < bestScore) {
          bestScore = dist;
          bestDir = cand;
        }
      }

      this.demoDir = bestDir;
      const delta = dirDelta(this.demoDir);
      const nextHead = { x: head.x + delta.x, y: head.y + delta.y };

      this.demoSnake.unshift(nextHead);
      if (nextHead.x === this.demoTarget.x && nextHead.y === this.demoTarget.y) {
        this.triggerTunnelPulse(COLOR_CYAN, 0.5);
        this.demoTarget = {
          x: 2 + Math.floor(Math.random() * (GRID_COLS - 4)),
          y: 2 + Math.floor(Math.random() * (GRID_ROWS - 4)),
        };
        if (this.demoSnake.length > 10) {
          this.demoSnake.pop();
        }
      } else {
        this.demoSnake.pop();
      }
    }
  }

  private updateFX(dt: number): void {
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    }
    if (this.borderFlash > 0) {
      this.borderFlash = Math.max(0, this.borderFlash - dt * 2.4);
    }

    for (let i = this.tunnelPulses.length - 1; i >= 0; i--) {
      const p = this.tunnelPulses[i];
      p.progress += dt * p.speed;
      if (p.progress >= 1.15) {
        this.tunnelPulses.splice(i, 1);
      }
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life += dt;
      if (sw.life >= sw.maxLife) {
        this.shockwaves.splice(i, 1);
      } else {
        const t = sw.life / sw.maxLife;
        sw.radius = sw.maxRadius * (1 - Math.pow(1 - t, 2.4));
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life += dt;
      if (pt.life >= pt.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= Math.pow(0.18, dt);
      pt.vy *= Math.pow(0.18, dt);
      pt.angle += pt.vAngle * dt;
    }

    for (let i = this.callouts.length - 1; i >= 0; i--) {
      const c = this.callouts[i];
      c.life += dt;
      c.y += c.vy * dt;
      if (c.life >= c.maxLife) {
        this.callouts.splice(i, 1);
      }
    }
  }

  private stepSerpent(): void {
    this.prevSnake = this.snake.map((p) => ({ ...p }));

    if (this.inputQueue.length > 0) {
      const next = this.inputQueue.shift()!;
      if (!oppositeDir(next, this.dir)) {
        if (next !== this.dir) {
          this.audio.playTurn();
        }
        this.dir = next;
      }
    }

    const delta = dirDelta(this.dir);
    const nextHead: GridPos = {
      x: this.snake[0].x + delta.x,
      y: this.snake[0].y + delta.y,
    };

    // 1. Check wall collision
    if (nextHead.x < 0 || nextHead.x >= GRID_COLS || nextHead.y < 0 || nextHead.y >= GRID_ROWS) {
      this.triggerCrash(nextHead);
      return;
    }

    // 2. Check active moving barrier collision
    for (const b of this.barriers) {
      if (b.warmupTimer > 0) continue;
      if (b.cells.some((c) => c.x === nextHead.x && c.y === nextHead.y)) {
        this.triggerCrash(nextHead);
        return;
      }
    }

    // 3. Check self collision (tail tip vacates unless growing)
    const checkCount = this.pendingGrowth > 0 ? this.snake.length : this.snake.length - 1;
    for (let i = 0; i < checkCount; i++) {
      if (this.snake[i].x === nextHead.x && this.snake[i].y === nextHead.y) {
        this.triggerCrash(nextHead);
        return;
      }
    }

    // Advance serpent
    this.snake.unshift(nextHead);
    if (this.pendingGrowth > 0) {
      this.pendingGrowth--;
    } else {
      this.snake.pop();
    }
    this.bestLength = Math.max(this.bestLength, this.snake.length);

    // Check node collection
    const hitNodeIdx = this.nodes.findIndex((n) => n.x === nextHead.x && n.y === nextHead.y);
    if (hitNodeIdx !== -1) {
      const collected = this.nodes[hitNodeIdx];
      this.nodes.splice(hitNodeIdx, 1);
      this.handleNodeCollected(collected);
    }

    // Check near-miss against active barriers
    this.checkNearMiss(nextHead);
  }

  private handleNodeCollected(node: EnergyNode): void {
    const isBonus = node.kind === 'overdrive';
    if (this.comboTimer > 0) {
      this.combo = Math.min(5, this.combo + 1);
    } else {
      this.combo = 1;
    }
    this.comboTimer = 4.6;

    const basePts = isBonus ? 300 : 100;
    const pts = basePts * this.combo + (this.level - 1) * 25;
    this.score += pts;

    if (this.score > this.highScore) {
      this.highScore = this.score;
      this.isNewHighScore = true;
      void saveHighScore(this.highScore);
    }

    this.pendingGrowth += isBonus ? 2 : 1;
    this.eatWaves.push(0);

    const center = this.gridToScreen(node.x, node.y);
    const fxColor = isBonus ? COLOR_CYAN : COLOR_AMBER;
    this.audio.playPickup(this.combo, isBonus);
    this.triggerTunnelPulse(isBonus ? COLOR_CYAN : COLOR_MAGENTA, isBonus ? 1.25 : 0.95);
    this.borderFlash = isBonus ? 1.0 : 0.78;
    this.borderFlashColor = isBonus ? COLOR_CYAN : COLOR_MAGENTA;

    this.shockwaves.push({
      x: center.x,
      y: center.y,
      radius: this.cellSize * 0.3,
      maxRadius: this.cellSize * (isBonus ? 5.5 : 3.8),
      life: 0,
      maxLife: 0.48,
      color: fxColor,
      lineWidth: isBonus ? 3 : 2.2,
    });

    this.spawnBurst(center.x, center.y, fxColor, isBonus ? 20 : 12, 180);
    const label = this.combo > 1 ? `+${pts}  x${this.combo}` : `+${pts}`;
    this.callouts.push({
      x: center.x,
      y: center.y - this.cellSize * 0.4,
      vy: -36,
      text: label,
      color: fxColor,
      life: 0,
      maxLife: 0.85,
    });

    if (!isBonus) {
      this.nodesCollected++;
      const newLevel = 1 + Math.floor(this.nodesCollected / 5);
      if (newLevel > this.level) {
        this.level = newLevel;
        this.stepInterval = this.computeStepInterval(this.level);
        this.audio.setIntensity(this.level);
        this.audio.playLevelUp();
        this.levelBannerText = `SECTOR 0${this.level}  •  SPEED UP`;
        this.levelBannerTimer = 2.1;
        this.triggerTunnelPulse(COLOR_AMBER, 1.3);

        // Increase barrier speed slightly on all existing barriers
        for (const b of this.barriers) {
          b.stepInterval = Math.max(0.14, this.stepInterval * 2.05);
        }

        // Spawn additional moving barrier up to 5
        const targetBarriers = Math.min(5, this.level);
        if (this.barriers.length < targetBarriers) {
          this.spawnBarrier(true);
        }
      }

      // Always keep a core node active
      this.spawnNode('core');

      // Spawn periodic bonus overdrive prism every 5th core node
      if (this.nodesCollected % 5 === 0 && !this.nodes.some((n) => n.kind === 'overdrive')) {
        this.spawnNode('overdrive');
      }
    }
  }

  private checkNearMiss(head: GridPos): void {
    for (const b of this.barriers) {
      if (b.warmupTimer > 0) continue;
      if (this.nearMissCooldowns.has(b.id)) continue;

      const adjacent = b.cells.some(
        (c) => Math.abs(c.x - head.x) + Math.abs(c.y - head.y) === 1
      );
      if (adjacent) {
        this.nearMissCooldowns.set(b.id, 1.6);
        this.score += 50;
        if (this.score > this.highScore) {
          this.highScore = this.score;
          this.isNewHighScore = true;
          void saveHighScore(this.highScore);
        }
        const pos = this.gridToScreen(head.x, head.y);
        this.audio.playNearMiss();
        this.spawnBurst(pos.x, pos.y, COLOR_CYAN, 6, 110);
        this.callouts.push({
          x: pos.x,
          y: pos.y - this.cellSize * 0.5,
          vy: -30,
          text: 'CLOSE +50',
          color: COLOR_CYAN,
          life: 0,
          maxLife: 0.7,
        });
      }
    }
  }

  private updateBarriers(dt: number): void {
    for (const b of this.barriers) {
      b.pulse += dt * 4;
      if (b.warmupTimer > 0) {
        b.warmupTimer = Math.max(0, b.warmupTimer - dt);
        continue;
      }

      b.stepTimer += dt;
      if (b.stepTimer >= b.stepInterval) {
        b.stepTimer -= b.stepInterval;
        this.stepSingleBarrier(b);
        if (this.screen !== 'playing') return;
      }
    }
  }

  private getNextBarrierCells(b: MovingBarrier): GridPos[] {
    const headVal = b.axis === 'x' ? b.cells[0].x : b.cells[0].y;
    let nextDir = b.dir;
    if (nextDir === 1 && headVal + b.length - 1 >= b.maxCoord) {
      nextDir = -1;
    } else if (nextDir === -1 && headVal <= b.minCoord) {
      nextDir = 1;
    }

    return b.cells.map((c) => ({
      x: b.axis === 'x' ? c.x + nextDir : c.x,
      y: b.axis === 'y' ? c.y + nextDir : c.y,
    }));
  }

  private stepSingleBarrier(b: MovingBarrier): void {
    const firstCoord = b.axis === 'x' ? b.cells[0].x : b.cells[0].y;
    if (b.dir === 1 && firstCoord + b.length - 1 >= b.maxCoord) {
      b.dir = -1;
    } else if (b.dir === -1 && firstCoord <= b.minCoord) {
      b.dir = 1;
    }

    const candidateCells = b.cells.map((c) => ({
      x: b.axis === 'x' ? c.x + b.dir : c.x,
      y: b.axis === 'y' ? c.y + b.dir : c.y,
    }));

    // If stepping directly into the serpent's head -> crash
    const snakeHead = this.snake[0];
    if (candidateCells.some((c) => c.x === snakeHead.x && c.y === snakeHead.y)) {
      b.cells = candidateCells;
      this.triggerCrash(snakeHead);
      return;
    }

    // Bounce cleanly off serpent body/tail, nodes, or other barriers for fair readability
    const blockedByTail = candidateCells.some((c) =>
      this.snake.some((s, idx) => idx > 0 && s.x === c.x && s.y === c.y)
    );
    const blockedByNode = candidateCells.some((c) =>
      this.nodes.some((n) => n.x === c.x && n.y === c.y)
    );
    const blockedByBarrier = candidateCells.some((c) =>
      this.barriers.some((other) => other.id !== b.id && other.cells.some((oc) => oc.x === c.x && oc.y === c.y))
    );

    if (blockedByTail || blockedByNode || blockedByBarrier) {
      b.dir = b.dir === 1 ? -1 : 1;
      return;
    }

    b.cells = candidateCells;
  }

  private spawnBarrier(withWarmup: boolean): void {
    const head = this.snake[0];
    const isHorizontal = this.barriers.length % 2 === 0;
    const length = this.level >= 3 && this.barriers.length % 2 === 0 ? 3 : 2;

    for (let attempt = 0; attempt < 40; attempt++) {
      const axis: 'x' | 'y' = isHorizontal ? 'x' : 'y';
      const fixedCoord =
        axis === 'x'
          ? 2 + Math.floor(Math.random() * (GRID_ROWS - 4))
          : 2 + Math.floor(Math.random() * (GRID_COLS - 4));

      const maxSpan = axis === 'x' ? GRID_COLS - 2 : GRID_ROWS - 2;
      const trackLen = 6 + Math.floor(Math.random() * 5);
      const minCoord = 1 + Math.floor(Math.random() * Math.max(1, maxSpan - trackLen));
      const maxCoord = Math.min(maxSpan, minCoord + trackLen);

      const startCoord = minCoord + Math.floor(Math.random() * Math.max(1, maxCoord - minCoord - length + 1));
      const cells: GridPos[] = [];
      for (let i = 0; i < length; i++) {
        cells.push(axis === 'x' ? { x: startCoord + i, y: fixedCoord } : { x: fixedCoord, y: startCoord + i });
      }

      // Ensure safe distance from serpent head & not overlapping snake, nodes, or existing barriers
      const tooCloseToHead = cells.some(
        (c) => Math.abs(c.x - head.x) + Math.abs(c.y - head.y) < 5
      );
      if (tooCloseToHead) continue;

      const overlapsSnake = cells.some((c) => this.snake.some((s) => s.x === c.x && s.y === c.y));
      const overlapsNode = cells.some((c) => this.nodes.some((n) => n.x === c.x && n.y === c.y));
      const overlapsBarrier = cells.some((c) =>
        this.barriers.some((ob) => ob.cells.some((oc) => oc.x === c.x && oc.y === c.y))
      );
      if (overlapsSnake || overlapsNode || overlapsBarrier) continue;

      const b: MovingBarrier = {
        id: this.nextBarrierId++,
        cells,
        axis,
        dir: Math.random() < 0.5 ? 1 : -1,
        minCoord,
        maxCoord,
        fixedCoord,
        length,
        stepTimer: 0,
        stepInterval: Math.max(0.15, this.stepInterval * 2.1),
        warmupTimer: withWarmup ? 2.1 : 0,
        hue: this.barriers.length % 2 === 0 ? COLOR_CRIMSON : COLOR_MAGENTA,
        pulse: Math.random() * Math.PI * 2,
      };
      this.barriers.push(b);
      if (withWarmup) {
        this.audio.playBarrierSpawn();
      }
      return;
    }
  }

  private spawnNode(kind: 'core' | 'overdrive'): void {
    const candidates: GridPos[] = [];
    for (let y = 0; y < GRID_ROWS; y++) {
      for (let x = 0; x < GRID_COLS; x++) {
        const onSnake = this.snake.some((s) => s.x === x && s.y === y);
        const onNode = this.nodes.some((n) => n.x === x && n.y === y);
        const onBarrier = this.barriers.some((b) => b.cells.some((c) => c.x === x && c.y === y));
        if (!onSnake && !onNode && !onBarrier) {
          candidates.push({ x, y });
        }
      }
    }

    if (candidates.length === 0) return;

    // Prefer cells not directly on an active barrier's next step
    const safeCandidates = candidates.filter((pos) => {
      return !this.barriers.some((b) =>
        this.getNextBarrierCells(b).some((nc) => nc.x === pos.x && nc.y === pos.y)
      );
    });

    const pool = safeCandidates.length > 0 ? safeCandidates : candidates;
    const chosen = pool[Math.floor(Math.random() * pool.length)];

    this.nodes.push({
      x: chosen.x,
      y: chosen.y,
      kind,
      spawnTime: this.time,
      ttl: kind === 'overdrive' ? 9.5 : 0,
      phase: 0,
    });
  }

  private triggerCrash(crashGridPos: GridPos): void {
    this.screen = 'gameover';
    this.gameOverRevealTimer = 0;
    this.hitStopTimer = 0.08;
    this.shakeTimer = 0.45;
    this.shakeIntensity = 12;
    this.borderFlash = 1.2;
    this.borderFlashColor = COLOR_CRIMSON;

    this.audio.setMusicActive(false);
    this.audio.playExplosion();
    setTouchGamepad(false);

    if (this.score > this.highScore) {
      this.highScore = this.score;
      this.isNewHighScore = true;
    }
    void saveHighScore(this.highScore);

    // Explode serpent segments into glowing vector fragments
    const clampedPos = {
      x: Math.max(0, Math.min(GRID_COLS - 1, crashGridPos.x)),
      y: Math.max(0, Math.min(GRID_ROWS - 1, crashGridPos.y)),
    };
    const origin = this.gridToScreen(clampedPos.x, clampedPos.y);

    this.shockwaves.push({
      x: origin.x,
      y: origin.y,
      radius: 6,
      maxRadius: this.cellSize * 7.5,
      life: 0,
      maxLife: 0.72,
      color: COLOR_CRIMSON,
      lineWidth: 3.5,
    });
    this.shockwaves.push({
      x: origin.x,
      y: origin.y,
      radius: 4,
      maxRadius: this.cellSize * 5,
      life: 0,
      maxLife: 0.55,
      color: COLOR_AMBER,
      lineWidth: 2.5,
    });

    this.spawnBurst(origin.x, origin.y, COLOR_CRIMSON, 28, 340);
    this.spawnBurst(origin.x, origin.y, COLOR_CYAN, 18, 280);

    for (let i = 0; i < this.snake.length; i++) {
      const segPt = this.gridToScreen(this.snake[i].x, this.snake[i].y);
      const t = i / Math.max(1, this.snake.length - 1);
      const col = t < 0.45 ? COLOR_CYAN : t < 0.75 ? COLOR_VIOLET : COLOR_MAGENTA;
      this.spawnBurst(segPt.x, segPt.y, col, i === 0 ? 12 : 4, 210);
    }

    this.triggerTunnelPulse(COLOR_CRIMSON, 1.4);
  }

  private spawnBurst(x: number, y: number, color: string, count: number, maxSpeed: number): void {
    const shapes: VectorParticle['shape'][] = ['line', 'tri', 'diamond'];
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = maxSpeed * (0.25 + Math.random() * 0.75);
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        angle: Math.random() * Math.PI * 2,
        vAngle: (Math.random() - 0.5) * 14,
        size: 3 + Math.random() * (this.cellSize * 0.34),
        life: 0,
        maxLife: 0.45 + Math.random() * 0.65,
        color,
        shape: shapes[i % shapes.length],
      });
    }
  }

  private triggerTunnelPulse(color: string, intensity: number): void {
    this.tunnelPulses.push({
      progress: 0,
      speed: 2.3,
      color,
      intensity,
    });
  }

  private gridToScreen(gx: number, gy: number): { x: number; y: number } {
    return {
      x: this.boardRect.x + (gx + 0.5) * this.cellSize,
      y: this.boardRect.y + (gy + 0.5) * this.cellSize,
    };
  }

  // ==================== RENDERING ====================

  private render(): void {
    const ctx = this.ctx;
    this.buttons = [];

    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    // Apply screen shake during crash
    if (this.shakeTimer > 0) {
      const mag = this.shakeIntensity * (this.shakeTimer / 0.45);
      const sx = (Math.random() - 0.5) * 2 * mag;
      const sy = (Math.random() - 0.5) * 2 * mag;
      ctx.translate(sx, sy);
    }

    // 1. Deep synthwave dark background
    const bgGrad = ctx.createRadialGradient(
      this.boardRect.x + this.boardRect.w * 0.5,
      this.boardRect.y + this.boardRect.h * 0.5,
      this.boardRect.w * 0.1,
      this.boardRect.x + this.boardRect.w * 0.5,
      this.boardRect.y + this.boardRect.h * 0.5,
      Math.max(this.viewW, this.viewH) * 0.78
    );
    bgGrad.addColorStop(0, '#0a051d');
    bgGrad.addColorStop(0.55, '#070416');
    bgGrad.addColorStop(1, COLOR_BG);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(-20, -20, this.viewW + 40, this.viewH + 40);

    // 2. Perspective wireframe tunnel around the playfield
    this.renderPerspectiveTunnel(ctx);

    // 3. Playfield grid & glowing arena border
    this.renderArenaGrid(ctx);

    // 4. World entities
    if (this.screen === 'title') {
      this.renderDemoEntities(ctx);
    } else {
      this.renderBarriers(ctx);
      this.renderNodes(ctx);
      if (this.screen === 'playing' || this.gameOverRevealTimer < 0.08) {
        this.renderSerpent(ctx);
      }
    }

    // 5. Shockwaves, vector shatter particles, floating callouts
    this.renderFX(ctx);

    // 6. Subtle CRT scanline sheen
    this.renderScanlines(ctx);

    // 7. Crisp HUD
    this.renderHUD(ctx);

    // 8. Overlays (Title, Pause, Game Over)
    if (this.screen === 'title') {
      this.renderTitleOverlay(ctx);
    } else if (this.screen === 'playing' && this.paused) {
      this.renderPauseOverlay(ctx);
    } else if (this.screen === 'gameover' && this.gameOverRevealTimer >= 0.45) {
      this.renderGameOverOverlay(ctx);
    }

    ctx.restore();

    // Update cursor feedback
    this.canvas.style.cursor = this.hoverButtonId ? 'pointer' : this.screen === 'playing' ? 'default' : 'pointer';
  }

  private renderPerspectiveTunnel(ctx: CanvasRenderingContext2D): void {
    const bx = this.boardRect.x;
    const by = this.boardRect.y;
    const bw = this.boardRect.w;
    const bh = this.boardRect.h;
    const cx = bx + bw * 0.5;
    const cy = by + bh * 0.5;

    const beat = this.audio.getBeatPulse();
    const idleWave = 0.5 + 0.5 * Math.sin(this.time * 2.4);
    const pulseBase = Math.max(beat, idleWave * 0.45);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // Radial perspective tunnel spokes from board perimeter outward
    const spokeFractions = [0, 0.25, 0.5, 0.75, 1];
    const perimeterPts: { x: number; y: number }[] = [];

    for (const f of spokeFractions) perimeterPts.push({ x: bx + bw * f, y: by }); // top
    for (let i = 1; i < spokeFractions.length; i++) perimeterPts.push({ x: bx + bw, y: by + bh * spokeFractions[i] }); // right
    for (let i = 1; i < spokeFractions.length; i++) perimeterPts.push({ x: bx + bw * (1 - spokeFractions[i]), y: by + bh }); // bottom
    for (let i = 1; i < spokeFractions.length - 1; i++) perimeterPts.push({ x: bx, y: by + bh * (1 - spokeFractions[i]) }); // left

    const outerScale = 2.6;
    for (let i = 0; i < perimeterPts.length; i++) {
      const p = perimeterPts[i];
      const ox = cx + (p.x - cx) * outerScale;
      const oy = cy + (p.y - cy) * outerScale;

      const grad = ctx.createLinearGradient(p.x, p.y, ox, oy);
      const isCorner = i % 4 === 0;
      const alpha = (isCorner ? 0.52 : 0.28) + pulseBase * 0.22;
      grad.addColorStop(0, `rgba(0, 245, 255, ${alpha * 0.85})`);
      grad.addColorStop(0.35, `rgba(157, 78, 221, ${alpha})`);
      grad.addColorStop(0.75, `rgba(255, 43, 214, ${alpha * 0.65})`);
      grad.addColorStop(1, 'rgba(0, 245, 255, 0.08)');

      ctx.strokeStyle = grad;
      ctx.lineWidth = isCorner ? 2.0 : 1.25;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(ox, oy);
      ctx.stroke();
    }

    // Concentric receding depth rings
    const ringCount = 6;
    for (let r = 1; r <= ringCount; r++) {
      const depth = r / ringCount;
      const scale = 1 + Math.pow(depth, 1.38) * 1.15;
      const rx = cx - (bw * scale) * 0.5;
      const ry = cy - (bh * scale) * 0.5;
      const rw = bw * scale;
      const rh = bh * scale;

      let ringColor = r % 2 === 0 ? COLOR_MAGENTA : COLOR_VIOLET;
      let ringAlpha = 0.22 + pulseBase * 0.18;
      let lineW = 1.4;

      // Check active tunnel pulses sweeping outward
      for (const tp of this.tunnelPulses) {
        const dist = Math.abs(tp.progress - depth);
        if (dist < 0.26) {
          const boost = (1 - dist / 0.26) * tp.intensity;
          ringAlpha = Math.min(0.98, ringAlpha + boost * 0.72);
          lineW += boost * 2.6;
          ringColor = tp.color;
        }
      }

      ctx.strokeStyle = ringColor;
      ctx.globalAlpha = ringAlpha;
      ctx.lineWidth = lineW;
      ctx.strokeRect(rx, ry, rw, rh);
    }

    ctx.restore();
  }

  private renderArenaGrid(ctx: CanvasRenderingContext2D): void {
    const { x, y, w, h } = this.boardRect;
    const cs = this.cellSize;

    // Dark interior plate so game elements pop cleanly
    ctx.fillStyle = 'rgba(5, 5, 16, 0.92)';
    ctx.fillRect(x, y, w, h);

    // Subtle pulsing interior grid lines
    const gridPulse = 0.16 + 0.05 * Math.sin(this.time * 2.5);
    ctx.strokeStyle = `rgba(120, 62, 225, ${gridPulse})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let c = 1; c < GRID_COLS; c++) {
      const gx = Math.floor(x + c * cs) + 0.5;
      ctx.moveTo(gx, y);
      ctx.lineTo(gx, y + h);
    }
    for (let r = 1; r < GRID_ROWS; r++) {
      const gy = Math.floor(y + r * cs) + 0.5;
      ctx.moveTo(x, gy);
      ctx.lineTo(x + w, gy);
    }
    ctx.stroke();

    // Crisp vertex crosses every 2 cells
    ctx.fillStyle = `rgba(0, 245, 255, ${0.18 + this.borderFlash * 0.25})`;
    for (let c = 2; c < GRID_COLS; c += 2) {
      for (let r = 2; r < GRID_ROWS; r += 2) {
        const vx = x + c * cs;
        const vy = y + r * cs;
        ctx.fillRect(vx - 1, vy - 1, 2, 2);
      }
    }

    // Arena border with neon glow + flash on node pickup
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const flash = Math.min(1, this.borderFlash);
    const borderColor = flash > 0.15 ? this.borderFlashColor : COLOR_CYAN;

    ctx.strokeStyle = borderColor;
    ctx.globalAlpha = 0.35 + flash * 0.5;
    ctx.lineWidth = 6 + flash * 6;
    ctx.strokeRect(x, y, w, h);

    ctx.strokeStyle = COLOR_WHITE;
    ctx.globalAlpha = 0.8 + flash * 0.2;
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, h);
    ctx.restore();
  }

  private renderDemoEntities(ctx: CanvasRenderingContext2D): void {
    // Draw demo target node
    const targetPt = this.gridToScreen(this.demoTarget.x, this.demoTarget.y);
    this.drawDiamondNode(ctx, targetPt.x, targetPt.y, this.cellSize * 0.38, COLOR_AMBER, this.time * 2.5);

    // Draw smoothly interpolated demo serpent
    const t = Math.min(1, this.demoStepTimer / 0.12);
    this.drawVectorSerpent(ctx, this.demoSnake, this.demoPrevSnake, this.demoDir, t, []);
  }

  private renderNodes(ctx: CanvasRenderingContext2D): void {
    for (const node of this.nodes) {
      const pt = this.gridToScreen(node.x, node.y);
      const isBonus = node.kind === 'overdrive';
      const baseR = this.cellSize * (isBonus ? 0.44 : 0.36);
      const color = isBonus ? COLOR_CYAN : COLOR_AMBER;

      this.drawDiamondNode(ctx, pt.x, pt.y, baseR, color, node.phase);

      if (isBonus) {
        // Orbiting outer prism + countdown ring
        const frac = Math.max(0, node.ttl / 9.5);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = COLOR_MAGENTA;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, baseR * 1.45, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  private drawDiamondNode(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    radius: number,
    color: string,
    phase: number
  ): void {
    const pulse = 1 + 0.14 * Math.sin(phase * 1.7);
    const r = radius * pulse;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.globalCompositeOperation = 'lighter';

    // Outer rotating ring diamond
    ctx.save();
    ctx.rotate(phase * 0.8);
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.25);
    ctx.lineTo(r * 1.25, 0);
    ctx.lineTo(0, r * 1.25);
    ctx.lineTo(-r * 1.25, 0);
    ctx.closePath();
    ctx.stroke();

    ctx.strokeStyle = COLOR_WHITE;
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();

    // Inner counter-rotating bright core
    ctx.save();
    ctx.rotate(-phase * 1.2);
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.35;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.78);
    ctx.lineTo(r * 0.78, 0);
    ctx.lineTo(0, r * 0.78);
    ctx.lineTo(-r * 0.78, 0);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = COLOR_WHITE;
    ctx.globalAlpha = 0.95;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  private renderBarriers(ctx: CanvasRenderingContext2D): void {
    const cs = this.cellSize;

    for (const b of this.barriers) {
      // 1. Patrol corridor track rail
      const startTrack =
        b.axis === 'x'
          ? this.gridToScreen(b.minCoord, b.fixedCoord)
          : this.gridToScreen(b.fixedCoord, b.minCoord);
      const endTrack =
        b.axis === 'x'
          ? this.gridToScreen(b.maxCoord, b.fixedCoord)
          : this.gridToScreen(b.fixedCoord, b.maxCoord);

      ctx.save();
      ctx.strokeStyle = 'rgba(255, 42, 109, 0.25)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 6]);
      ctx.beginPath();
      ctx.moveTo(startTrack.x, startTrack.y);
      ctx.lineTo(endTrack.x, endTrack.y);
      ctx.stroke();
      ctx.setLineDash([]);

      // Track endpoint diamonds
      for (const ep of [startTrack, endTrack]) {
        ctx.fillStyle = 'rgba(255, 42, 109, 0.45)';
        ctx.beginPath();
        ctx.moveTo(ep.x, ep.y - 3.5);
        ctx.lineTo(ep.x + 3.5, ep.y);
        ctx.lineTo(ep.x, ep.y + 3.5);
        ctx.lineTo(ep.x - 3.5, ep.y);
        ctx.closePath();
        ctx.fill();
      }

      // 2. Next-step telegraph ghost outline (during second half of step interval)
      const charge = b.warmupTimer > 0 ? 0 : b.stepTimer / b.stepInterval;
      if (b.warmupTimer <= 0 && charge >= 0.45) {
        const nextCells = this.getNextBarrierCells(b);
        const telegraphAlpha = 0.25 + ((charge - 0.45) / 0.55) * 0.55;
        ctx.strokeStyle = `rgba(255, 190, 11, ${telegraphAlpha})`;
        ctx.lineWidth = 1.6;
        ctx.setLineDash([3, 3]);
        for (const nc of nextCells) {
          const isOccupiedNow = b.cells.some((c) => c.x === nc.x && c.y === nc.y);
          if (isOccupiedNow) continue;
          const x0 = this.boardRect.x + nc.x * cs + cs * 0.14;
          const y0 = this.boardRect.y + nc.y * cs + cs * 0.14;
          const sz = cs * 0.72;
          ctx.strokeRect(x0, y0, sz, sz);
        }
        ctx.setLineDash([]);
      }

      // 3. Barrier body wireframe
      ctx.globalCompositeOperation = 'lighter';
      const isWarming = b.warmupTimer > 0;
      const flicker = isWarming ? (Math.sin(this.time * 24) > 0 ? 0.55 : 0.2) : 1;

      const minCell = b.cells[0];
      const maxCell = b.cells[b.cells.length - 1];
      const pad = cs * 0.12;
      const rx = this.boardRect.x + minCell.x * cs + pad;
      const ry = this.boardRect.y + minCell.y * cs + pad;
      const rw = (maxCell.x - minCell.x + 1) * cs - pad * 2;
      const rh = (maxCell.y - minCell.y + 1) * cs - pad * 2;

      // Outer neon glow
      ctx.strokeStyle = b.hue;
      ctx.globalAlpha = 0.42 * flicker;
      ctx.lineWidth = 6;
      ctx.strokeRect(rx, ry, rw, rh);

      // Fill tint
      ctx.fillStyle = b.hue;
      ctx.globalAlpha = (isWarming ? 0.08 : 0.18) * flicker;
      ctx.fillRect(rx, ry, rw, rh);

      // Sharp wireframe outline & X-bracing per cell
      ctx.strokeStyle = isWarming ? COLOR_AMBER : COLOR_WHITE;
      ctx.globalAlpha = 0.9 * flicker;
      ctx.lineWidth = 1.8;
      ctx.strokeRect(rx, ry, rw, rh);

      ctx.strokeStyle = b.hue;
      ctx.globalAlpha = 0.75 * flicker;
      ctx.lineWidth = 1.4;
      for (const c of b.cells) {
        const cx0 = this.boardRect.x + c.x * cs + pad;
        const cy0 = this.boardRect.y + c.y * cs + pad;
        const cw = cs - pad * 2;
        ctx.beginPath();
        ctx.moveTo(cx0, cy0);
        ctx.lineTo(cx0 + cw, cy0 + cw);
        ctx.moveTo(cx0 + cw, cy0);
        ctx.lineTo(cx0, cy0 + cw);
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  private renderSerpent(ctx: CanvasRenderingContext2D): void {
    const t = Math.min(1, this.stepAccumulator / this.stepInterval);
    this.drawVectorSerpent(ctx, this.snake, this.prevSnake, this.dir, t, this.eatWaves);
  }

  private drawVectorSerpent(
    ctx: CanvasRenderingContext2D,
    snake: GridPos[],
    prevSnake: GridPos[],
    headDir: Dir,
    t: number,
    eatWaves: number[]
  ): void {
    if (snake.length === 0) return;

    const pts: { x: number; y: number }[] = [];
    for (let i = 0; i < snake.length; i++) {
      const curr = snake[i];
      const prev = prevSnake[Math.min(i, prevSnake.length - 1)] ?? curr;
      const gx = lerp(prev.x, curr.x, t);
      const gy = lerp(prev.y, curr.y, t);
      pts.push(this.gridToScreen(gx, gy));
    }

    // Build corner-hugging spine path through shared corner snake[i+1] (= prevSnake[i])
    const spine: { x: number; y: number }[] = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      if (Math.abs(a.x - b.x) > 0.5 && Math.abs(a.y - b.y) > 0.5) {
        spine.push(this.gridToScreen(snake[i + 1].x, snake[i + 1].y));
      }
      spine.push(b);
    }

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // 1. Glowing vector spine beam (outer glow + bright core)
    const headPt = pts[0];
    const tailPt = pts[pts.length - 1];
    const spineGrad = ctx.createLinearGradient(headPt.x, headPt.y, tailPt.x, tailPt.y);
    spineGrad.addColorStop(0, COLOR_CYAN);
    spineGrad.addColorStop(0.5, COLOR_VIOLET);
    spineGrad.addColorStop(1, COLOR_MAGENTA);

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = spineGrad;
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = this.cellSize * 0.42;
    ctx.beginPath();
    ctx.moveTo(spine[0].x, spine[0].y);
    for (let i = 1; i < spine.length; i++) ctx.lineTo(spine[i].x, spine[i].y);
    ctx.stroke();

    ctx.strokeStyle = COLOR_WHITE;
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = Math.max(1.8, this.cellSize * 0.11);
    ctx.stroke();

    // 2. Individual geometric diamond/chevron tail segments (back to front)
    for (let i = pts.length - 1; i >= 1; i--) {
      const frac = i / Math.max(1, pts.length - 1);
      const pt = pts[i];
      const prevPt = pts[i - 1];
      const angle = Math.atan2(prevPt.y - pt.y, prevPt.x - pt.x);

      // Check if an eat energy wave is passing this segment
      let waveBoost = 0;
      for (const w of eatWaves) {
        const d = Math.abs(w - frac);
        if (d < 0.18) {
          waveBoost = Math.max(waveBoost, 1 - d / 0.18);
        }
      }

      const segColor = frac < 0.4 ? COLOR_CYAN : frac < 0.72 ? COLOR_VIOLET : COLOR_MAGENTA;
      const taper = 1 - frac * 0.42;
      const r = this.cellSize * 0.34 * taper * (1 + waveBoost * 0.45);

      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.rotate(angle);

      // Sharp chevron/diamond shell
      ctx.beginPath();
      ctx.moveTo(r * 1.1, 0);
      ctx.lineTo(-r * 0.2, -r * 0.85);
      ctx.lineTo(-r * 0.95, 0);
      ctx.lineTo(-r * 0.2, r * 0.85);
      ctx.closePath();

      ctx.fillStyle = segColor;
      ctx.globalAlpha = 0.24 + waveBoost * 0.38;
      ctx.fill();

      ctx.strokeStyle = segColor;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 3.2;
      ctx.stroke();

      ctx.strokeStyle = waveBoost > 0.35 ? COLOR_WHITE : segColor;
      ctx.globalAlpha = 0.95;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.restore();
    }

    // 3. Sharp geometric vector Serpent Head
    const d = dirDelta(headDir);
    const headAngle = Math.atan2(d.y, d.x);
    const hr = this.cellSize * 0.46;

    ctx.save();
    ctx.translate(headPt.x, headPt.y);
    ctx.rotate(headAngle);

    // Outer glow
    ctx.beginPath();
    ctx.moveTo(hr * 1.15, 0);
    ctx.lineTo(-hr * 0.45, -hr * 0.92);
    ctx.lineTo(-hr * 0.88, -hr * 0.42);
    ctx.lineTo(-hr * 0.52, 0);
    ctx.lineTo(-hr * 0.88, hr * 0.42);
    ctx.lineTo(-hr * 0.45, hr * 0.92);
    ctx.closePath();

    ctx.fillStyle = COLOR_CYAN;
    ctx.globalAlpha = 0.32;
    ctx.fill();

    ctx.strokeStyle = COLOR_CYAN;
    ctx.globalAlpha = 0.65;
    ctx.lineWidth = 5;
    ctx.stroke();

    ctx.strokeStyle = COLOR_WHITE;
    ctx.globalAlpha = 1;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Glowing twin vector eyes / forward sensor prongs
    ctx.fillStyle = COLOR_AMBER;
    ctx.globalAlpha = 0.95;
    ctx.fillRect(hr * 0.1, -hr * 0.38, hr * 0.26, hr * 0.16);
    ctx.fillRect(hr * 0.1, hr * 0.22, hr * 0.26, hr * 0.16);

    ctx.restore();
    ctx.restore();
  }

  private renderFX(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    for (const sw of this.shockwaves) {
      const alpha = Math.max(0, 1 - sw.life / sw.maxLife);
      ctx.strokeStyle = sw.color;
      ctx.globalAlpha = alpha * 0.85;
      ctx.lineWidth = sw.lineWidth * alpha;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
      ctx.stroke();
    }

    for (const p of this.particles) {
      const alpha = Math.max(0, 1 - p.life / p.maxLife);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.strokeStyle = p.color;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 1.8;

      ctx.beginPath();
      if (p.shape === 'line') {
        ctx.moveTo(-p.size, 0);
        ctx.lineTo(p.size, 0);
      } else if (p.shape === 'tri') {
        ctx.moveTo(p.size, 0);
        ctx.lineTo(-p.size * 0.7, -p.size * 0.65);
        ctx.lineTo(-p.size * 0.7, p.size * 0.65);
        ctx.closePath();
      } else {
        ctx.moveTo(0, -p.size * 0.8);
        ctx.lineTo(p.size * 0.8, 0);
        ctx.lineTo(0, p.size * 0.8);
        ctx.lineTo(-p.size * 0.8, 0);
        ctx.closePath();
      }
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();

    // Floating score / near-miss callouts
    for (const c of this.callouts) {
      const alpha = Math.max(0, 1 - c.life / c.maxLife);
      ctx.save();
      ctx.font = `700 ${Math.max(13, Math.round(this.cellSize * 0.5))}px ChakraPetch, monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(5, 5, 16, 0.75)';
      ctx.globalAlpha = alpha;
      ctx.fillText(c.text, c.x + 1, c.y + 1);
      ctx.fillStyle = c.color;
      ctx.fillText(c.text, c.x, c.y);
      ctx.restore();
    }

    // Brief sector level-up banner (non-blocking, above top-center of playfield)
    if (this.levelBannerTimer > 0) {
      const alpha = Math.min(1, this.levelBannerTimer * 1.8);
      const bx = this.boardRect.x + this.boardRect.w * 0.5;
      const by = this.boardRect.y + 28;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `700 ${this.isCompact ? 14 : 18}px Audiowide, ChakraPetch, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const tw = ctx.measureText(this.levelBannerText).width + 32;
      ctx.fillStyle = 'rgba(10, 5, 28, 0.85)';
      ctx.fillRect(bx - tw * 0.5, by - 16, tw, 32);
      ctx.strokeStyle = COLOR_AMBER;
      ctx.lineWidth = 1.6;
      ctx.strokeRect(bx - tw * 0.5, by - 16, tw, 32);
      ctx.fillStyle = COLOR_AMBER;
      ctx.fillText(this.levelBannerText, bx, by);
      ctx.restore();
    }
  }

  private renderScanlines(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
    for (let y = 0; y < this.viewH; y += 4) {
      ctx.fillRect(0, y, this.viewW, 1);
    }
    ctx.restore();
  }

  private renderHUD(ctx: CanvasRenderingContext2D): void {
    const padX = this.isCompact ? 12 : 22;
    const topY = this.isCompact ? 10 : 14;
    const barH = this.isCompact ? 54 : 44;

    // Backing strip for ultra-clean contrast
    ctx.save();
    ctx.fillStyle = 'rgba(5, 5, 16, 0.82)';
    ctx.fillRect(0, 0, this.viewW, this.topHudH - 6);
    ctx.strokeStyle = 'rgba(0, 245, 255, 0.28)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, this.topHudH - 6);
    ctx.lineTo(this.viewW, this.topHudH - 6);
    ctx.stroke();

    const labelSize = this.isCompact ? 11 : 12;
    const valSize = this.isCompact ? 17 : 20;

    // Top-left: SCORE & BEST
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.font = `700 ${labelSize}px ChakraPetch, monospace`;
    ctx.fillStyle = 'rgba(0, 245, 255, 0.8)';
    ctx.fillText('SCORE', padX, topY);

    ctx.font = `700 ${valSize}px Audiowide, ChakraPetch, monospace`;
    ctx.fillStyle = COLOR_WHITE;
    ctx.fillText(String(this.score).padStart(5, '0'), padX, topY + labelSize + 2);

    const bestOffset = this.isCompact ? 88 : 118;
    ctx.font = `700 ${labelSize}px ChakraPetch, monospace`;
    ctx.fillStyle = 'rgba(255, 190, 11, 0.85)';
    ctx.fillText('BEST', padX + bestOffset, topY);

    ctx.font = `700 ${valSize}px Audiowide, ChakraPetch, monospace`;
    ctx.fillStyle = COLOR_AMBER;
    ctx.fillText(String(this.highScore).padStart(5, '0'), padX + bestOffset, topY + labelSize + 2);

    // Top-right: Mute & Pause vector buttons
    const btnH = 34;
    const muteW = this.isCompact ? 52 : 76;
    const pauseW = this.screen === 'playing' ? (this.isCompact ? 38 : 44) : 0;
    const gap = 8;

    const muteX = this.viewW - padX - muteW;
    const btnY = topY + Math.floor((barH - btnH) * 0.25);
    const muteLabel = this.audio.isMuted() ? 'MUTE' : 'SFX';
    this.drawHudButton(ctx, muteX, btnY, muteW, btnH, muteLabel, this.audio.isMuted() ? COLOR_CRIMSON : COLOR_CYAN, 'mute');

    if (this.screen === 'playing') {
      const pauseX = muteX - gap - pauseW;
      this.drawHudButton(ctx, pauseX, btnY, pauseW, btnH, this.paused ? '▶' : 'II', COLOR_MAGENTA, 'pause');
    }

    // Top-center: LVL & LEN (only centered between left & right safe bounds)
    const centerX = this.viewW * 0.5;
    if (!this.isCompact) {
      const comboSuffix = this.combo > 1 ? `   •   x${this.combo}` : '';
      const centerText = `LVL ${String(this.level).padStart(2, '0')}   •   LEN ${String(this.snake.length).padStart(2, '0')}${comboSuffix}`;
      ctx.font = `700 15px ChakraPetch, monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = this.combo > 1 ? COLOR_AMBER : COLOR_MAGENTA;
      ctx.fillText(centerText, centerX, topY + 20);
    } else {
      // Compact placement inside remaining space
      const rightEdgeOfLeft = padX + bestOffset + 74;
      const leftEdgeOfRight = muteX - gap - (pauseW > 0 ? pauseW + gap : 0);
      const midSpace = leftEdgeOfRight - rightEdgeOfLeft;
      if (midSpace > 72) {
        ctx.font = `700 12px ChakraPetch, monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillStyle = COLOR_MAGENTA;
        ctx.fillText(`L${this.level} • ${this.snake.length}`, rightEdgeOfLeft + midSpace * 0.5, topY + 14);
      }
    }

    ctx.restore();
  }

  private drawHudButton(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    label: string,
    color: string,
    id: ButtonHitBox['id']
  ): void {
    const hovered = this.hoverButtonId === id;
    this.buttons.push({ id, x, y, w, h });

    ctx.save();
    ctx.fillStyle = hovered ? 'rgba(0, 245, 255, 0.16)' : 'rgba(12, 8, 30, 0.9)';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = color;
    ctx.lineWidth = hovered ? 2 : 1.4;
    ctx.strokeRect(x, y, w, h);

    ctx.font = `700 12px ChakraPetch, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = hovered ? COLOR_WHITE : color;
    ctx.fillText(label, x + w * 0.5, y + h * 0.5 + 1);
    ctx.restore();
  }

  private drawChamferPanel(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    borderColor: string,
    accentColor: string
  ): void {
    const cut = 18;
    const drawPath = () => {
      ctx.beginPath();
      ctx.moveTo(x + cut, y);
      ctx.lineTo(x + w - cut, y);
      ctx.lineTo(x + w, y + cut);
      ctx.lineTo(x + w, y + h - cut);
      ctx.lineTo(x + w - cut, y + h);
      ctx.lineTo(x + cut, y + h);
      ctx.lineTo(x, y + h - cut);
      ctx.lineTo(x, y + cut);
      ctx.closePath();
    };

    ctx.save();
    drawPath();
    ctx.fillStyle = 'rgba(7, 5, 22, 0.88)';
    ctx.fill();

    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = accentColor;
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = 6;
    ctx.stroke();

    ctx.strokeStyle = borderColor;
    ctx.globalAlpha = 0.95;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Inner hairline accent
    ctx.strokeStyle = accentColor;
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 8, y + 8, w - 16, h - 16);
    ctx.restore();
  }

  private drawPrimaryCta(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    w: number,
    h: number,
    label: string,
    id: 'start' | 'restart'
  ): void {
    const x = Math.floor(cx - w * 0.5);
    const y = Math.floor(cy - h * 0.5);
    const hovered = this.hoverButtonId === id;
    this.buttons.push({ id, x, y, w, h });

    const pulse = 0.8 + 0.2 * Math.sin(this.time * 5);
    const cut = 10;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x + cut, y);
    ctx.lineTo(x + w - cut, y);
    ctx.lineTo(x + w, y + cut);
    ctx.lineTo(x + w, y + h - cut);
    ctx.lineTo(x + w - cut, y + h);
    ctx.lineTo(x + cut, y + h);
    ctx.lineTo(x, y + h - cut);
    ctx.lineTo(x, y + cut);
    ctx.closePath();

    ctx.fillStyle = hovered ? 'rgba(0, 245, 255, 0.28)' : 'rgba(0, 245, 255, 0.14)';
    ctx.fill();

    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = COLOR_CYAN;
    ctx.globalAlpha = 0.45 * pulse;
    ctx.lineWidth = 6;
    ctx.stroke();

    ctx.strokeStyle = hovered ? COLOR_WHITE : COLOR_CYAN;
    ctx.globalAlpha = 1;
    ctx.lineWidth = 2.2;
    ctx.stroke();

    ctx.font = `700 ${this.isCompact ? 16 : 18}px Audiowide, ChakraPetch, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = COLOR_WHITE;
    ctx.fillText(label, cx, cy + 1);
    ctx.restore();
  }

  private renderTitleOverlay(ctx: CanvasRenderingContext2D): void {
    const panelW = Math.min(this.viewW - 32, 540);
    const panelH = this.isCompact ? 270 : 300;
    const px = Math.floor((this.viewW - panelW) * 0.5);
    const py = Math.floor(this.topHudH + (this.viewH - this.topHudH - panelH) * 0.5);
    const cx = px + panelW * 0.5;

    this.drawChamferPanel(ctx, px, py, panelW, panelH, COLOR_CYAN, COLOR_MAGENTA);

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Subtitle tag
    ctx.font = `700 ${this.isCompact ? 11 : 13}px ChakraPetch, monospace`;
    ctx.fillStyle = COLOR_MAGENTA;
    ctx.fillText('RETRO VECTOR ARCADE CIRCUIT', cx, py + 42);

    // Main title with synthwave offset neon shadow
    const titleSize = this.isCompact ? 24 : 36;
    ctx.font = `400 ${titleSize}px Audiowide, ChakraPetch, sans-serif`;
    const titleY = py + (this.isCompact ? 84 : 96);

    ctx.fillStyle = COLOR_MAGENTA;
    ctx.fillText('NEON SERPENT GRID', cx + 2, titleY + 2);
    ctx.fillStyle = COLOR_CYAN;
    ctx.fillText('NEON SERPENT GRID', cx - 1, titleY - 1);
    ctx.fillStyle = COLOR_WHITE;
    ctx.fillText('NEON SERPENT GRID', cx, titleY);

    // Concise mechanics summary
    ctx.font = `400 ${this.isCompact ? 13 : 15}px ChakraPetch, sans-serif`;
    ctx.fillStyle = 'rgba(244, 251, 255, 0.88)';
    ctx.fillText('Collect glowing nodes. Dodge shifting wireframe barriers.', cx, titleY + 46);

    // Primary Start CTA
    const ctaY = py + panelH - (this.isCompact ? 82 : 90);
    this.drawPrimaryCta(ctx, cx, ctaY, Math.min(240, panelW - 60), 48, 'START GAME', 'start');

    // Controls hint
    ctx.font = `400 ${this.isCompact ? 11 : 13}px ChakraPetch, monospace`;
    ctx.fillStyle = 'rgba(0, 245, 255, 0.8)';
    const hint = this.isCompact
      ? 'SWIPE OR D-PAD TO STEER • TAP START'
      : 'ARROWS / WASD TO STEER  •  M: AUDIO  •  SPACE TO START';
    ctx.fillText(hint, cx, py + panelH - 30);

    ctx.restore();
  }

  private renderPauseOverlay(ctx: CanvasRenderingContext2D): void {
    const panelW = Math.min(this.viewW - 40, 360);
    const panelH = 160;
    const px = Math.floor((this.viewW - panelW) * 0.5);
    const py = Math.floor((this.viewH - panelH) * 0.5);
    const cx = px + panelW * 0.5;

    this.drawChamferPanel(ctx, px, py, panelW, panelH, COLOR_MAGENTA, COLOR_CYAN);

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `400 26px Audiowide, ChakraPetch, sans-serif`;
    ctx.fillStyle = COLOR_WHITE;
    ctx.fillText('PAUSED', cx, py + 58);

    ctx.font = `400 14px ChakraPetch, monospace`;
    ctx.fillStyle = COLOR_CYAN;
    ctx.fillText('PRESS SPACE, P OR TAP TO RESUME', cx, py + 112);
    ctx.restore();
  }

  private renderGameOverOverlay(ctx: CanvasRenderingContext2D): void {
    const panelW = Math.min(this.viewW - 32, 480);
    const panelH = this.isCompact ? 290 : 310;
    const px = Math.floor((this.viewW - panelW) * 0.5);
    const py = Math.floor(this.topHudH + (this.viewH - this.topHudH - panelH) * 0.5);
    const cx = px + panelW * 0.5;

    this.drawChamferPanel(ctx, px, py, panelW, panelH, COLOR_CRIMSON, COLOR_MAGENTA);

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.font = `400 ${this.isCompact ? 24 : 32}px Audiowide, ChakraPetch, sans-serif`;
    ctx.fillStyle = COLOR_CRIMSON;
    ctx.fillText('CIRCUIT SHATTERED', cx + 2, py + 48);
    ctx.fillStyle = COLOR_WHITE;
    ctx.fillText('CIRCUIT SHATTERED', cx, py + 46);

    if (this.isNewHighScore) {
      ctx.font = `700 14px ChakraPetch, monospace`;
      ctx.fillStyle = COLOR_AMBER;
      ctx.fillText('★ NEW HIGH SCORE ★', cx, py + 84);
    }

    // Stats block
    const statY = py + (this.isNewHighScore ? 122 : 112);
    const colOffset = panelW * 0.25;

    ctx.font = `700 12px ChakraPetch, monospace`;
    ctx.fillStyle = 'rgba(0, 245, 255, 0.8)';
    ctx.fillText('FINAL SCORE', cx - colOffset, statY - 14);
    ctx.fillStyle = 'rgba(255, 190, 11, 0.85)';
    ctx.fillText('HIGH SCORE', cx + colOffset, statY - 14);

    ctx.font = `700 ${this.isCompact ? 22 : 26}px Audiowide, ChakraPetch, monospace`;
    ctx.fillStyle = COLOR_WHITE;
    ctx.fillText(String(this.score), cx - colOffset, statY + 12);
    ctx.fillStyle = COLOR_AMBER;
    ctx.fillText(String(this.highScore), cx + colOffset, statY + 12);

    ctx.font = `700 14px ChakraPetch, monospace`;
    ctx.fillStyle = COLOR_MAGENTA;
    ctx.fillText(`SECTOR ${String(this.level).padStart(2, '0')}   •   MAX LENGTH ${this.bestLength}`, cx, statY + 52);

    const ctaY = py + panelH - 76;
    this.drawPrimaryCta(ctx, cx, ctaY, Math.min(230, panelW - 60), 46, 'PLAY AGAIN', 'restart');

    ctx.font = `400 12px ChakraPetch, monospace`;
    ctx.fillStyle = 'rgba(244, 251, 255, 0.78)';
    ctx.fillText('SPACE / ENTER OR TAP TO RESTART', cx, py + panelH - 26);

    ctx.restore();
  }
}
