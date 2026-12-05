(() => {
  // src/audio.ts
  var BPM = 124;
  var STEP_SEC = 60 / BPM / 4;
  var BAR_ROOTS = [36, 32, 34, 31];
  var ARP_OFFSETS = [
    [0, 7, 12, 15, 19, 15, 12, 7],
    // Cm9 flavor
    [0, 7, 12, 16, 19, 16, 12, 7],
    // Abmaj7
    [0, 7, 12, 14, 19, 14, 12, 7],
    // Bb6/9
    [0, 7, 12, 15, 19, 15, 12, 7]
    // Gm
  ];
  function midiToHz(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }
  var SynthAudio = class {
    ctx = null;
    masterGain = null;
    musicGain = null;
    sfxGain = null;
    noiseBuffer = null;
    muted = false;
    unlocked = false;
    musicActive = false;
    intensity = 1;
    // Scales with game level (1..8)
    nextNoteTime = 0;
    currentStep = 0;
    lastBeatTime = 0;
    isMuted() {
      return this.muted;
    }
    setMuted(muted) {
      this.muted = muted;
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.72, this.ctx.currentTime, 0.02);
      }
    }
    toggleMute() {
      this.setMuted(!this.muted);
      return this.muted;
    }
    setIntensity(level) {
      this.intensity = Math.max(1, Math.min(8, level));
    }
    setMusicActive(active) {
      this.musicActive = active;
      if (active && this.ctx && this.ctx.state === "running") {
        if (this.nextNoteTime < this.ctx.currentTime) {
          this.nextNoteTime = this.ctx.currentTime + 0.04;
        }
      }
    }
    unlock() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : 0.72;
        this.masterGain.connect(this.ctx.destination);
        this.musicGain = this.ctx.createGain();
        this.musicGain.gain.value = 0.42;
        this.musicGain.connect(this.masterGain);
        this.sfxGain = this.ctx.createGain();
        this.sfxGain.gain.value = 0.68;
        this.sfxGain.connect(this.masterGain);
        this.noiseBuffer = this.createNoiseBuffer(this.ctx);
        this.nextNoteTime = this.ctx.currentTime + 0.05;
        this.lastBeatTime = this.ctx.currentTime;
      }
      if (this.ctx.state === "suspended") {
        void this.ctx.resume();
      }
      this.unlocked = true;
    }
    createNoiseBuffer(ctx) {
      const length = Math.floor(ctx.sampleRate * 1.2);
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      return buffer;
    }
    update() {
      if (!this.unlocked || !this.ctx || this.ctx.state !== "running") return;
      if (!this.musicActive) {
        this.nextNoteTime = this.ctx.currentTime + 0.05;
        return;
      }
      const scheduleAhead = 0.14;
      if (this.ctx.currentTime - this.nextNoteTime > 0.4) {
        this.nextNoteTime = this.ctx.currentTime + 0.03;
      }
      while (this.nextNoteTime < this.ctx.currentTime + scheduleAhead) {
        this.scheduleStep(this.currentStep, this.nextNoteTime);
        this.nextNoteTime += STEP_SEC;
        this.currentStep = (this.currentStep + 1) % 64;
      }
    }
    getBeatPulse() {
      if (!this.ctx || !this.musicActive || this.muted) {
        return 0;
      }
      const elapsed = this.ctx.currentTime - this.lastBeatTime;
      const beatDur = STEP_SEC * 4;
      if (elapsed < 0 || elapsed > beatDur) return 0;
      const norm = elapsed / beatDur;
      return Math.max(0, Math.pow(1 - norm, 2.2));
    }
    scheduleStep(step, time) {
      if (!this.ctx || !this.musicGain) return;
      const bar = Math.floor(step / 16);
      const stepInBar = step % 16;
      const rootMidi = BAR_ROOTS[bar];
      if (stepInBar % 4 === 0) {
        this.triggerKick(time);
        this.lastBeatTime = time;
      }
      if (stepInBar === 4 || stepInBar === 12) {
        this.triggerSnare(time);
      }
      if (stepInBar % 2 === 1 || this.intensity >= 3 && stepInBar % 4 === 2) {
        const open = stepInBar === 10 || stepInBar === 14;
        this.triggerHat(time, open ? 0.08 : 0.035, open ? 0.09 : 0.05);
      }
      const octaveShift = stepInBar % 4 === 2 || stepInBar % 4 === 3 ? 12 : 0;
      const bassFreq = midiToHz(rootMidi + octaveShift);
      this.triggerBass(time, bassFreq, STEP_SEC * 0.88);
      if (stepInBar % 2 === 0) {
        const arpPattern = ARP_OFFSETS[bar];
        const arpNote = rootMidi + 24 + arpPattern[stepInBar / 2 % arpPattern.length];
        this.triggerArp(time, midiToHz(arpNote), STEP_SEC * 1.6);
      }
      if (stepInBar === 0) {
        this.triggerPad(time, midiToHz(rootMidi + 12), STEP_SEC * 14);
        this.triggerPad(time, midiToHz(rootMidi + 19), STEP_SEC * 14);
      }
    }
    triggerKick(time) {
      if (!this.ctx || !this.musicGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(145, time);
      osc.frequency.exponentialRampToValueAtTime(42, time + 0.09);
      osc.frequency.exponentialRampToValueAtTime(28, time + 0.22);
      gain.gain.setValueAtTime(1e-3, time);
      gain.gain.linearRampToValueAtTime(0.75, time + 6e-3);
      gain.gain.exponentialRampToValueAtTime(1e-3, time + 0.24);
      osc.connect(gain);
      gain.connect(this.musicGain);
      osc.start(time);
      osc.stop(time + 0.25);
    }
    triggerSnare(time) {
      if (!this.ctx || !this.musicGain || !this.noiseBuffer) return;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(1900, time);
      filter.Q.value = 0.8;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(1e-3, time);
      gain.gain.linearRampToValueAtTime(0.38, time + 4e-3);
      gain.gain.exponentialRampToValueAtTime(1e-3, time + 0.16);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicGain);
      src.start(time);
      src.stop(time + 0.18);
      const osc = this.ctx.createOscillator();
      const oGain = this.ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(190, time);
      osc.frequency.exponentialRampToValueAtTime(95, time + 0.08);
      oGain.gain.setValueAtTime(0.24, time);
      oGain.gain.exponentialRampToValueAtTime(1e-3, time + 0.09);
      osc.connect(oGain);
      oGain.connect(this.musicGain);
      osc.start(time);
      osc.stop(time + 0.1);
    }
    triggerHat(time, dur, vol) {
      if (!this.ctx || !this.musicGain || !this.noiseBuffer) return;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = "highpass";
      filter.frequency.setValueAtTime(7500, time);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(vol, time);
      gain.gain.exponentialRampToValueAtTime(1e-3, time + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicGain);
      src.start(time);
      src.stop(time + dur + 0.02);
    }
    triggerBass(time, freq, dur) {
      if (!this.ctx || !this.musicGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(freq, time);
      const filter = this.ctx.createBiquadFilter();
      filter.type = "lowpass";
      const cutoffPeak = 680 + this.intensity * 130;
      filter.frequency.setValueAtTime(cutoffPeak, time);
      filter.frequency.exponentialRampToValueAtTime(190, time + dur);
      filter.Q.value = 3.2;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(1e-3, time);
      gain.gain.linearRampToValueAtTime(0.28, time + 8e-3);
      gain.gain.exponentialRampToValueAtTime(1e-3, time + dur);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicGain);
      osc.start(time);
      osc.stop(time + dur + 0.02);
    }
    triggerArp(time, freq, dur) {
      if (!this.ctx || !this.musicGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = "square";
      osc.frequency.setValueAtTime(freq, time);
      const filter = this.ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(2200 + this.intensity * 260, time);
      filter.frequency.exponentialRampToValueAtTime(700, time + dur);
      const gain = this.ctx.createGain();
      const vol = 0.065 + Math.min(0.04, this.intensity * 5e-3);
      gain.gain.setValueAtTime(1e-3, time);
      gain.gain.linearRampToValueAtTime(vol, time + 6e-3);
      gain.gain.exponentialRampToValueAtTime(1e-3, time + dur);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicGain);
      osc.start(time);
      osc.stop(time + dur + 0.02);
    }
    triggerPad(time, freq, dur) {
      if (!this.ctx || !this.musicGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(freq, time);
      osc.detune.value = 6;
      const filter = this.ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(950, time);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(1e-3, time);
      gain.gain.linearRampToValueAtTime(0.055, time + 0.28);
      gain.gain.exponentialRampToValueAtTime(1e-3, time + dur);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicGain);
      osc.start(time);
      osc.stop(time + dur + 0.05);
    }
    // --- Retro Vector Sound Effects ---
    playTurn() {
      if (!this.ctx || !this.sfxGain || this.muted) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(780, now + 0.032);
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(1e-3, now + 0.038);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.045);
    }
    playPickup(combo, isBonus) {
      if (!this.ctx || !this.sfxGain || this.muted) return;
      const now = this.ctx.currentTime;
      const baseMidi = 64 + Math.min(12, (combo - 1) * 2);
      const notes = isBonus ? [0, 4, 7, 12, 16] : [0, 7, 12];
      notes.forEach((interval, idx) => {
        if (!this.ctx || !this.sfxGain) return;
        const t = now + idx * 0.042;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = isBonus ? "sawtooth" : "square";
        osc.frequency.setValueAtTime(midiToHz(baseMidi + interval), t);
        gain.gain.setValueAtTime(1e-3, t);
        gain.gain.linearRampToValueAtTime(isBonus ? 0.16 : 0.14, t + 6e-3);
        gain.gain.exponentialRampToValueAtTime(1e-3, t + 0.14);
        osc.connect(gain);
        gain.connect(this.sfxGain);
        osc.start(t);
        osc.stop(t + 0.16);
      });
    }
    playNearMiss() {
      if (!this.ctx || !this.sfxGain || this.muted) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(1180, now);
      osc.frequency.exponentialRampToValueAtTime(340, now + 0.09);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(1e-3, now + 0.1);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.11);
    }
    playBarrierSpawn() {
      if (!this.ctx || !this.sfxGain || this.muted) return;
      const now = this.ctx.currentTime;
      for (let i = 0; i < 2; i++) {
        const t = now + i * 0.085;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = "square";
        osc.frequency.setValueAtTime(320 - i * 40, t);
        gain.gain.setValueAtTime(0.09, t);
        gain.gain.exponentialRampToValueAtTime(1e-3, t + 0.06);
        osc.connect(gain);
        gain.connect(this.sfxGain);
        osc.start(t);
        osc.stop(t + 0.07);
      }
    }
    playLevelUp() {
      if (!this.ctx || !this.sfxGain || this.muted) return;
      const now = this.ctx.currentTime;
      const notes = [60, 63, 67, 72, 75];
      notes.forEach((m, i) => {
        if (!this.ctx || !this.sfxGain) return;
        const t = now + i * 0.05;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(midiToHz(m), t);
        gain.gain.setValueAtTime(0.18, t);
        gain.gain.exponentialRampToValueAtTime(1e-3, t + 0.22);
        osc.connect(gain);
        gain.connect(this.sfxGain);
        osc.start(t);
        osc.stop(t + 0.24);
      });
    }
    playClick() {
      if (!this.ctx || !this.sfxGain || this.muted) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(880, now);
      osc.frequency.exponentialRampToValueAtTime(1320, now + 0.04);
      gain.gain.setValueAtTime(0.15, now);
      gain.gain.exponentialRampToValueAtTime(1e-3, now + 0.055);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.06);
    }
    playExplosion() {
      if (!this.ctx || !this.sfxGain || this.muted) return;
      const now = this.ctx.currentTime;
      const sub = this.ctx.createOscillator();
      const subGain = this.ctx.createGain();
      sub.type = "sawtooth";
      sub.frequency.setValueAtTime(220, now);
      sub.frequency.exponentialRampToValueAtTime(34, now + 0.55);
      subGain.gain.setValueAtTime(0.36, now);
      subGain.gain.exponentialRampToValueAtTime(1e-3, now + 0.6);
      sub.connect(subGain);
      subGain.connect(this.sfxGain);
      sub.start(now);
      sub.stop(now + 0.62);
      if (this.noiseBuffer) {
        const noise = this.ctx.createBufferSource();
        noise.buffer = this.noiseBuffer;
        const filter = this.ctx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.setValueAtTime(4200, now);
        filter.frequency.exponentialRampToValueAtTime(180, now + 0.58);
        const nGain = this.ctx.createGain();
        nGain.gain.setValueAtTime(0.42, now);
        nGain.gain.exponentialRampToValueAtTime(1e-3, now + 0.6);
        noise.connect(filter);
        filter.connect(nGain);
        nGain.connect(this.sfxGain);
        noise.start(now);
        noise.stop(now + 0.62);
      }
      const down = this.ctx.createOscillator();
      const dGain = this.ctx.createGain();
      down.type = "square";
      down.frequency.setValueAtTime(640, now + 0.08);
      down.frequency.exponentialRampToValueAtTime(80, now + 0.52);
      dGain.gain.setValueAtTime(0.14, now + 0.08);
      dGain.gain.exponentialRampToValueAtTime(1e-3, now + 0.55);
      down.connect(dGain);
      dGain.connect(this.sfxGain);
      down.start(now + 0.08);
      down.stop(now + 0.58);
    }
  };

  // src/platform.ts
  var HIGH_SCORE_KEY = "neon_serpent_high_score";
  var MUTE_KEY = "neon_serpent_muted";
  var memoryFallback = /* @__PURE__ */ new Map();
  function readFallback(key, defaultValue) {
    if (memoryFallback.has(key)) {
      return memoryFallback.get(key);
    }
    try {
      const raw = window.localStorage.getItem(key);
      if (raw !== null) {
        return JSON.parse(raw);
      }
    } catch {
    }
    return defaultValue;
  }
  function writeFallback(key, value) {
    memoryFallback.set(key, value);
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch {
    }
  }
  async function loadHighScore() {
    const storage = window.pillowfort?.storage;
    if (storage) {
      try {
        const val = await Promise.race([
          storage.get(HIGH_SCORE_KEY, 0),
          new Promise((resolve) => setTimeout(() => resolve(0), 600))
        ]);
        return typeof val === "number" && Number.isFinite(val) && val >= 0 ? Math.floor(val) : 0;
      } catch {
        return readFallback(HIGH_SCORE_KEY, 0);
      }
    }
    const local = readFallback(HIGH_SCORE_KEY, 0);
    return typeof local === "number" && Number.isFinite(local) && local >= 0 ? Math.floor(local) : 0;
  }
  async function saveHighScore(score) {
    const clean = Math.max(0, Math.floor(score));
    writeFallback(HIGH_SCORE_KEY, clean);
    const storage = window.pillowfort?.storage;
    if (storage) {
      try {
        await storage.set(HIGH_SCORE_KEY, clean);
      } catch {
      }
    }
  }
  async function loadMutedPref() {
    const storage = window.pillowfort?.storage;
    if (storage) {
      try {
        const val = await Promise.race([
          storage.get(MUTE_KEY, false),
          new Promise((resolve) => setTimeout(() => resolve(false), 400))
        ]);
        return Boolean(val);
      } catch {
        return Boolean(readFallback(MUTE_KEY, false));
      }
    }
    return Boolean(readFallback(MUTE_KEY, false));
  }
  async function saveMutedPref(muted) {
    writeFallback(MUTE_KEY, Boolean(muted));
    const storage = window.pillowfort?.storage;
    if (storage) {
      try {
        await storage.set(MUTE_KEY, Boolean(muted));
      } catch {
      }
    }
  }
  function registerAutoSave(getHighScore) {
    const storage = window.pillowfort?.storage;
    if (!storage?.onAutoSave) {
      return () => {
      };
    }
    return storage.onAutoSave(
      () => ({
        [HIGH_SCORE_KEY]: Math.max(0, Math.floor(getHighScore()))
      }),
      { intervalMs: 1e4 }
    );
  }
  function setTouchGamepad(active) {
    try {
      if (active) {
        window.pillowfort?.gamepad?.setControls({ dpad: "arrows" });
      } else {
        window.pillowfort?.gamepad?.setControls(null);
      }
    } catch {
    }
  }

  // src/game.ts
  var GRID_COLS = 24;
  var GRID_ROWS = 18;
  var COLOR_BG = "#050510";
  var COLOR_CYAN = "#00f5ff";
  var COLOR_MAGENTA = "#ff2bd6";
  var COLOR_VIOLET = "#9d4edd";
  var COLOR_AMBER = "#ffbe0b";
  var COLOR_CRIMSON = "#ff2a6d";
  var COLOR_WHITE = "#f4fbff";
  function oppositeDir(a, b) {
    return a === "UP" && b === "DOWN" || a === "DOWN" && b === "UP" || a === "LEFT" && b === "RIGHT" || a === "RIGHT" && b === "LEFT";
  }
  function dirDelta(dir) {
    switch (dir) {
      case "UP":
        return { x: 0, y: -1 };
      case "DOWN":
        return { x: 0, y: 1 };
      case "LEFT":
        return { x: -1, y: 0 };
      case "RIGHT":
        return { x: 1, y: 0 };
    }
  }
  function lerp(a, b, t) {
    return a + (b - a) * t;
  }
  var NeonSerpentGame = class {
    canvas;
    ctx;
    audio = new SynthAudio();
    viewW = 1280;
    viewH = 720;
    dpr = 1;
    cellSize = 32;
    boardRect = { x: 0, y: 0, w: 768, h: 576 };
    topHudH = 64;
    isCompact = false;
    buttons = [];
    hoverButtonId = null;
    screen = "title";
    paused = false;
    score = 0;
    highScore = 0;
    isNewHighScore = false;
    level = 1;
    nodesCollected = 0;
    combo = 1;
    comboTimer = 0;
    bestLength = 4;
    // Serpent state
    snake = [];
    prevSnake = [];
    dir = "RIGHT";
    inputQueue = [];
    pendingGrowth = 0;
    stepAccumulator = 0;
    stepInterval = 0.135;
    eatWaves = [];
    // Title attract mode serpent
    demoSnake = [];
    demoPrevSnake = [];
    demoDir = "RIGHT";
    demoStepTimer = 0;
    demoTarget = { x: 18, y: 9 };
    // World items & hazards
    nodes = [];
    barriers = [];
    nextBarrierId = 1;
    nearMissCooldowns = /* @__PURE__ */ new Map();
    // Visual FX
    time = 0;
    hitStopTimer = 0;
    shakeTimer = 0;
    shakeIntensity = 0;
    borderFlash = 0;
    borderFlashColor = COLOR_CYAN;
    gameOverRevealTimer = 0;
    levelBannerTimer = 0;
    levelBannerText = "";
    particles = [];
    shockwaves = [];
    callouts = [];
    tunnelPulses = [];
    // Input & loop tracking
    rafId = 0;
    lastFrameTime = 0;
    touchStart = null;
    gamepadPrevDir = null;
    gamepadPrevAction = false;
    unsubAutoSave = () => {
    };
    fontsReady = false;
    resizeHandler = () => this.updateLayout();
    keyDownHandler = (e) => this.onKeyDown(e);
    pointerDownHandler = (e) => this.onPointerDown(e);
    pointerMoveHandler = (e) => this.onPointerMove(e);
    pointerUpHandler = (e) => this.onPointerUp(e);
    contextLostHandler = (e) => {
      e.preventDefault();
    };
    constructor(canvas) {
      this.canvas = canvas;
      const context = canvas.getContext("2d", { alpha: false });
      if (!context) {
        throw new Error("Could not initialize 2D canvas context");
      }
      this.ctx = context;
      this.initDemoSnake();
      this.resetRunState();
      this.screen = "title";
      this.updateLayout();
      this.attachEvents();
      this.registerDebugHandle();
      void this.hydratePersistentState();
    }
    async hydratePersistentState() {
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
    startLoop() {
      this.lastFrameTime = performance.now();
      const loop = (now) => {
        const dt = Math.min(0.05, Math.max(0, (now - this.lastFrameTime) / 1e3));
        this.lastFrameTime = now;
        this.tick(dt);
        this.render();
        this.rafId = requestAnimationFrame(loop);
      };
      this.rafId = requestAnimationFrame(loop);
    }
    destroy() {
      cancelAnimationFrame(this.rafId);
      window.removeEventListener("resize", this.resizeHandler);
      window.removeEventListener("keydown", this.keyDownHandler);
      this.canvas.removeEventListener("pointerdown", this.pointerDownHandler);
      this.canvas.removeEventListener("pointermove", this.pointerMoveHandler);
      this.canvas.removeEventListener("pointerup", this.pointerUpHandler);
      this.canvas.removeEventListener("webglcontextlost", this.contextLostHandler);
      this.unsubAutoSave();
      setTouchGamepad(false);
    }
    attachEvents() {
      window.addEventListener("resize", this.resizeHandler);
      window.addEventListener("keydown", this.keyDownHandler);
      this.canvas.addEventListener("pointerdown", this.pointerDownHandler);
      this.canvas.addEventListener("pointermove", this.pointerMoveHandler);
      this.canvas.addEventListener("pointerup", this.pointerUpHandler);
      this.canvas.addEventListener("webglcontextlost", this.contextLostHandler);
    }
    registerDebugHandle() {
      const self = this;
      const handle = {
        get state() {
          const head = self.snake[0] ?? { x: 0, y: 0 };
          return {
            screen: self.screen,
            score: self.score,
            highScore: self.highScore,
            lives: self.screen === "gameover" ? 0 : 1,
            level: self.level,
            length: self.snake.length,
            combo: self.combo,
            paused: self.paused,
            muted: self.audio.isMuted(),
            speedMs: Math.round(self.stepInterval * 1e3),
            player: { x: head.x, y: head.y, dir: self.dir },
            barriersCount: self.barriers.length
          };
        },
        sim(seconds) {
          const fixedDt = 1 / 60;
          const steps = Math.max(1, Math.round(seconds / fixedDt));
          for (let i = 0; i < steps; i++) {
            self.tick(fixedDt);
          }
          self.render();
        },
        pause() {
          if (self.screen === "playing") {
            self.paused = true;
            self.audio.setMusicActive(false);
          }
        },
        resume() {
          if (self.screen === "playing") {
            self.paused = false;
            self.audio.setMusicActive(true);
          }
        },
        start() {
          self.startGame();
        },
        restart() {
          self.startGame();
        }
      };
      window.game = handle;
    }
    updateLayout() {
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
    initDemoSnake() {
      this.demoSnake = [
        { x: 8, y: 9 },
        { x: 7, y: 9 },
        { x: 6, y: 9 },
        { x: 5, y: 9 },
        { x: 4, y: 9 },
        { x: 3, y: 9 }
      ];
      this.demoPrevSnake = this.demoSnake.map((p) => ({ ...p }));
      this.demoDir = "RIGHT";
      this.demoTarget = { x: 18, y: 5 };
      this.demoStepTimer = 0;
    }
    resetRunState() {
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
        { x: 3, y: 9 }
      ];
      this.prevSnake = this.snake.map((p) => ({ ...p }));
      this.bestLength = this.snake.length;
      this.dir = "RIGHT";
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
      this.spawnBarrier(false);
      this.spawnNode("core");
      this.audio.setIntensity(1);
    }
    computeStepInterval(level) {
      return Math.max(0.068, 0.135 - (level - 1) * 85e-4);
    }
    startGame() {
      this.audio.unlock();
      this.audio.playClick();
      this.resetRunState();
      this.screen = "playing";
      this.audio.setMusicActive(true);
      setTouchGamepad(true);
      this.triggerTunnelPulse(COLOR_CYAN, 1);
    }
    queueDirection(next) {
      if (this.screen !== "playing" || this.paused) return;
      const referenceDir = this.inputQueue.length > 0 ? this.inputQueue[this.inputQueue.length - 1] : this.dir;
      if (next === referenceDir || oppositeDir(next, referenceDir)) {
        return;
      }
      if (this.inputQueue.length < 2) {
        this.inputQueue.push(next);
      }
    }
    onKeyDown(e) {
      this.audio.unlock();
      const code = e.code;
      const key = e.key;
      if (code === "KeyM" || key === "m" || key === "M") {
        const muted = this.audio.toggleMute();
        void saveMutedPref(muted);
        return;
      }
      if (this.screen === "title") {
        if (code === "Space" || code === "Enter" || code.startsWith("Arrow") || ["KeyW", "KeyA", "KeyS", "KeyD"].includes(code)) {
          e.preventDefault();
          this.startGame();
        }
        return;
      }
      if (this.screen === "gameover") {
        if ((code === "Space" || code === "Enter") && this.gameOverRevealTimer >= 0.45) {
          e.preventDefault();
          this.startGame();
        }
        return;
      }
      if (code === "KeyP" || code === "Escape") {
        e.preventDefault();
        this.togglePause();
        return;
      }
      if (this.paused) {
        if (code === "Space" || code === "Enter") {
          e.preventDefault();
          this.togglePause();
        }
        return;
      }
      let nextDir = null;
      if (code === "ArrowUp" || code === "KeyW") nextDir = "UP";
      else if (code === "ArrowDown" || code === "KeyS") nextDir = "DOWN";
      else if (code === "ArrowLeft" || code === "KeyA") nextDir = "LEFT";
      else if (code === "ArrowRight" || code === "KeyD") nextDir = "RIGHT";
      if (nextDir) {
        e.preventDefault();
        this.queueDirection(nextDir);
      }
    }
    togglePause() {
      if (this.screen !== "playing") return;
      this.paused = !this.paused;
      this.audio.playClick();
      this.audio.setMusicActive(!this.paused);
    }
    getCanvasCoords(e) {
      const rect = this.canvas.getBoundingClientRect();
      return {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top
      };
    }
    hitTestButton(x, y) {
      for (let i = this.buttons.length - 1; i >= 0; i--) {
        const b = this.buttons[i];
        if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
          return b;
        }
      }
      return null;
    }
    onPointerMove(e) {
      const pt = this.getCanvasCoords(e);
      const hit = this.hitTestButton(pt.x, pt.y);
      this.hoverButtonId = hit ? hit.id : null;
    }
    onPointerDown(e) {
      this.audio.unlock();
      const pt = this.getCanvasCoords(e);
      const hit = this.hitTestButton(pt.x, pt.y);
      if (hit) {
        if (hit.id === "mute") {
          const muted = this.audio.toggleMute();
          void saveMutedPref(muted);
          this.audio.playClick();
          return;
        }
        if (hit.id === "pause") {
          this.togglePause();
          return;
        }
        if (hit.id === "start" && this.screen === "title") {
          this.startGame();
          return;
        }
        if (hit.id === "restart" && this.screen === "gameover") {
          this.startGame();
          return;
        }
      }
      if (this.screen === "title") {
        this.startGame();
        return;
      }
      if (this.screen === "gameover" && this.gameOverRevealTimer >= 0.45) {
        this.startGame();
        return;
      }
      if (this.screen === "playing") {
        if (this.paused) {
          this.togglePause();
          return;
        }
        this.touchStart = { x: pt.x, y: pt.y };
      }
    }
    onPointerUp(e) {
      if (!this.touchStart || this.screen !== "playing" || this.paused) {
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
        this.queueDirection(dx > 0 ? "RIGHT" : "LEFT");
      } else {
        this.queueDirection(dy > 0 ? "DOWN" : "UP");
      }
    }
    pollGamepad() {
      if (!navigator.getGamepads) return;
      const pads = navigator.getGamepads();
      let activePad = null;
      for (let i = 0; i < pads.length; i++) {
        if (pads[i] && pads[i].connected) {
          activePad = pads[i];
          break;
        }
      }
      if (!activePad) return;
      const actionPressed = Boolean(activePad.buttons[0]?.pressed || activePad.buttons[9]?.pressed);
      if (actionPressed && !this.gamepadPrevAction) {
        this.audio.unlock();
        if (this.screen === "title") {
          this.startGame();
        } else if (this.screen === "gameover" && this.gameOverRevealTimer >= 0.45) {
          this.startGame();
        } else if (this.screen === "playing" && activePad.buttons[9]?.pressed) {
          this.togglePause();
        }
      }
      this.gamepadPrevAction = actionPressed;
      let gpDir = null;
      if (activePad.buttons[12]?.pressed) gpDir = "UP";
      else if (activePad.buttons[13]?.pressed) gpDir = "DOWN";
      else if (activePad.buttons[14]?.pressed) gpDir = "LEFT";
      else if (activePad.buttons[15]?.pressed) gpDir = "RIGHT";
      else if (activePad.axes.length >= 2) {
        const ax = activePad.axes[0];
        const ay = activePad.axes[1];
        if (Math.abs(ax) > 0.5 || Math.abs(ay) > 0.5) {
          if (Math.abs(ax) > Math.abs(ay)) {
            gpDir = ax > 0 ? "RIGHT" : "LEFT";
          } else {
            gpDir = ay > 0 ? "DOWN" : "UP";
          }
        }
      }
      if (gpDir && gpDir !== this.gamepadPrevDir) {
        this.queueDirection(gpDir);
      }
      this.gamepadPrevDir = gpDir;
    }
    tick(dt) {
      this.time += dt;
      this.audio.update();
      this.pollGamepad();
      this.updateFX(dt);
      if (this.screen === "title") {
        this.updateDemoAttract(dt);
        return;
      }
      if (this.screen === "gameover") {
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
      if (this.combo > 1) {
        this.comboTimer -= dt;
        if (this.comboTimer <= 0) {
          this.combo = 1;
          this.comboTimer = 0;
        }
      }
      for (const [id, cd] of this.nearMissCooldowns.entries()) {
        if (cd <= dt) this.nearMissCooldowns.delete(id);
        else this.nearMissCooldowns.set(id, cd - dt);
      }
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
      for (let i = this.eatWaves.length - 1; i >= 0; i--) {
        this.eatWaves[i] += dt * 1.9;
        if (this.eatWaves[i] > 1.2) {
          this.eatWaves.splice(i, 1);
        }
      }
      this.updateBarriers(dt);
      if (this.screen !== "playing") return;
      this.stepAccumulator += dt;
      while (this.stepAccumulator >= this.stepInterval) {
        this.stepAccumulator -= this.stepInterval;
        this.stepSerpent();
        if (this.screen !== "playing") break;
      }
    }
    updateDemoAttract(dt) {
      const demoInterval = 0.12;
      this.demoStepTimer += dt;
      while (this.demoStepTimer >= demoInterval) {
        this.demoStepTimer -= demoInterval;
        this.demoPrevSnake = this.demoSnake.map((p) => ({ ...p }));
        const head = this.demoSnake[0];
        const candidates = ["UP", "DOWN", "LEFT", "RIGHT"].filter(
          (d) => !oppositeDir(d, this.demoDir)
        );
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
            y: 2 + Math.floor(Math.random() * (GRID_ROWS - 4))
          };
          if (this.demoSnake.length > 10) {
            this.demoSnake.pop();
          }
        } else {
          this.demoSnake.pop();
        }
      }
    }
    updateFX(dt) {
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
    stepSerpent() {
      this.prevSnake = this.snake.map((p) => ({ ...p }));
      if (this.inputQueue.length > 0) {
        const next = this.inputQueue.shift();
        if (!oppositeDir(next, this.dir)) {
          if (next !== this.dir) {
            this.audio.playTurn();
          }
          this.dir = next;
        }
      }
      const delta = dirDelta(this.dir);
      const nextHead = {
        x: this.snake[0].x + delta.x,
        y: this.snake[0].y + delta.y
      };
      if (nextHead.x < 0 || nextHead.x >= GRID_COLS || nextHead.y < 0 || nextHead.y >= GRID_ROWS) {
        this.triggerCrash(nextHead);
        return;
      }
      for (const b of this.barriers) {
        if (b.warmupTimer > 0) continue;
        if (b.cells.some((c) => c.x === nextHead.x && c.y === nextHead.y)) {
          this.triggerCrash(nextHead);
          return;
        }
      }
      const checkCount = this.pendingGrowth > 0 ? this.snake.length : this.snake.length - 1;
      for (let i = 0; i < checkCount; i++) {
        if (this.snake[i].x === nextHead.x && this.snake[i].y === nextHead.y) {
          this.triggerCrash(nextHead);
          return;
        }
      }
      this.snake.unshift(nextHead);
      if (this.pendingGrowth > 0) {
        this.pendingGrowth--;
      } else {
        this.snake.pop();
      }
      this.bestLength = Math.max(this.bestLength, this.snake.length);
      const hitNodeIdx = this.nodes.findIndex((n) => n.x === nextHead.x && n.y === nextHead.y);
      if (hitNodeIdx !== -1) {
        const collected = this.nodes[hitNodeIdx];
        this.nodes.splice(hitNodeIdx, 1);
        this.handleNodeCollected(collected);
      }
      this.checkNearMiss(nextHead);
    }
    handleNodeCollected(node) {
      const isBonus = node.kind === "overdrive";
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
      this.borderFlash = isBonus ? 1 : 0.78;
      this.borderFlashColor = isBonus ? COLOR_CYAN : COLOR_MAGENTA;
      this.shockwaves.push({
        x: center.x,
        y: center.y,
        radius: this.cellSize * 0.3,
        maxRadius: this.cellSize * (isBonus ? 5.5 : 3.8),
        life: 0,
        maxLife: 0.48,
        color: fxColor,
        lineWidth: isBonus ? 3 : 2.2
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
        maxLife: 0.85
      });
      if (!isBonus) {
        this.nodesCollected++;
        const newLevel = 1 + Math.floor(this.nodesCollected / 5);
        if (newLevel > this.level) {
          this.level = newLevel;
          this.stepInterval = this.computeStepInterval(this.level);
          this.audio.setIntensity(this.level);
          this.audio.playLevelUp();
          this.levelBannerText = `SECTOR 0${this.level}  \u2022  SPEED UP`;
          this.levelBannerTimer = 2.1;
          this.triggerTunnelPulse(COLOR_AMBER, 1.3);
          for (const b of this.barriers) {
            b.stepInterval = Math.max(0.14, this.stepInterval * 2.05);
          }
          const targetBarriers = Math.min(5, this.level);
          if (this.barriers.length < targetBarriers) {
            this.spawnBarrier(true);
          }
        }
        this.spawnNode("core");
        if (this.nodesCollected % 5 === 0 && !this.nodes.some((n) => n.kind === "overdrive")) {
          this.spawnNode("overdrive");
        }
      }
    }
    checkNearMiss(head) {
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
            text: "CLOSE +50",
            color: COLOR_CYAN,
            life: 0,
            maxLife: 0.7
          });
        }
      }
    }
    updateBarriers(dt) {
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
          if (this.screen !== "playing") return;
        }
      }
    }
    getNextBarrierCells(b) {
      const headVal = b.axis === "x" ? b.cells[0].x : b.cells[0].y;
      let nextDir = b.dir;
      if (nextDir === 1 && headVal + b.length - 1 >= b.maxCoord) {
        nextDir = -1;
      } else if (nextDir === -1 && headVal <= b.minCoord) {
        nextDir = 1;
      }
      return b.cells.map((c) => ({
        x: b.axis === "x" ? c.x + nextDir : c.x,
        y: b.axis === "y" ? c.y + nextDir : c.y
      }));
    }
    stepSingleBarrier(b) {
      const firstCoord = b.axis === "x" ? b.cells[0].x : b.cells[0].y;
      if (b.dir === 1 && firstCoord + b.length - 1 >= b.maxCoord) {
        b.dir = -1;
      } else if (b.dir === -1 && firstCoord <= b.minCoord) {
        b.dir = 1;
      }
      const candidateCells = b.cells.map((c) => ({
        x: b.axis === "x" ? c.x + b.dir : c.x,
        y: b.axis === "y" ? c.y + b.dir : c.y
      }));
      const snakeHead = this.snake[0];
      if (candidateCells.some((c) => c.x === snakeHead.x && c.y === snakeHead.y)) {
        b.cells = candidateCells;
        this.triggerCrash(snakeHead);
        return;
      }
      const blockedByTail = candidateCells.some(
        (c) => this.snake.some((s, idx) => idx > 0 && s.x === c.x && s.y === c.y)
      );
      const blockedByNode = candidateCells.some(
        (c) => this.nodes.some((n) => n.x === c.x && n.y === c.y)
      );
      const blockedByBarrier = candidateCells.some(
        (c) => this.barriers.some((other) => other.id !== b.id && other.cells.some((oc) => oc.x === c.x && oc.y === c.y))
      );
      if (blockedByTail || blockedByNode || blockedByBarrier) {
        b.dir = b.dir === 1 ? -1 : 1;
        return;
      }
      b.cells = candidateCells;
    }
    spawnBarrier(withWarmup) {
      const head = this.snake[0];
      const isHorizontal = this.barriers.length % 2 === 0;
      const length = this.level >= 3 && this.barriers.length % 2 === 0 ? 3 : 2;
      for (let attempt = 0; attempt < 40; attempt++) {
        const axis = isHorizontal ? "x" : "y";
        const fixedCoord = axis === "x" ? 2 + Math.floor(Math.random() * (GRID_ROWS - 4)) : 2 + Math.floor(Math.random() * (GRID_COLS - 4));
        const maxSpan = axis === "x" ? GRID_COLS - 2 : GRID_ROWS - 2;
        const trackLen = 6 + Math.floor(Math.random() * 5);
        const minCoord = 1 + Math.floor(Math.random() * Math.max(1, maxSpan - trackLen));
        const maxCoord = Math.min(maxSpan, minCoord + trackLen);
        const startCoord = minCoord + Math.floor(Math.random() * Math.max(1, maxCoord - minCoord - length + 1));
        const cells = [];
        for (let i = 0; i < length; i++) {
          cells.push(axis === "x" ? { x: startCoord + i, y: fixedCoord } : { x: fixedCoord, y: startCoord + i });
        }
        const tooCloseToHead = cells.some(
          (c) => Math.abs(c.x - head.x) + Math.abs(c.y - head.y) < 5
        );
        if (tooCloseToHead) continue;
        const overlapsSnake = cells.some((c) => this.snake.some((s) => s.x === c.x && s.y === c.y));
        const overlapsNode = cells.some((c) => this.nodes.some((n) => n.x === c.x && n.y === c.y));
        const overlapsBarrier = cells.some(
          (c) => this.barriers.some((ob) => ob.cells.some((oc) => oc.x === c.x && oc.y === c.y))
        );
        if (overlapsSnake || overlapsNode || overlapsBarrier) continue;
        const b = {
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
          pulse: Math.random() * Math.PI * 2
        };
        this.barriers.push(b);
        if (withWarmup) {
          this.audio.playBarrierSpawn();
        }
        return;
      }
    }
    spawnNode(kind) {
      const candidates = [];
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
      const safeCandidates = candidates.filter((pos) => {
        return !this.barriers.some(
          (b) => this.getNextBarrierCells(b).some((nc) => nc.x === pos.x && nc.y === pos.y)
        );
      });
      const pool = safeCandidates.length > 0 ? safeCandidates : candidates;
      const chosen = pool[Math.floor(Math.random() * pool.length)];
      this.nodes.push({
        x: chosen.x,
        y: chosen.y,
        kind,
        spawnTime: this.time,
        ttl: kind === "overdrive" ? 9.5 : 0,
        phase: 0
      });
    }
    triggerCrash(crashGridPos) {
      this.screen = "gameover";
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
      const clampedPos = {
        x: Math.max(0, Math.min(GRID_COLS - 1, crashGridPos.x)),
        y: Math.max(0, Math.min(GRID_ROWS - 1, crashGridPos.y))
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
        lineWidth: 3.5
      });
      this.shockwaves.push({
        x: origin.x,
        y: origin.y,
        radius: 4,
        maxRadius: this.cellSize * 5,
        life: 0,
        maxLife: 0.55,
        color: COLOR_AMBER,
        lineWidth: 2.5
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
    spawnBurst(x, y, color, count, maxSpeed) {
      const shapes = ["line", "tri", "diamond"];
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
          shape: shapes[i % shapes.length]
        });
      }
    }
    triggerTunnelPulse(color, intensity) {
      this.tunnelPulses.push({
        progress: 0,
        speed: 2.3,
        color,
        intensity
      });
    }
    gridToScreen(gx, gy) {
      return {
        x: this.boardRect.x + (gx + 0.5) * this.cellSize,
        y: this.boardRect.y + (gy + 0.5) * this.cellSize
      };
    }
    // ==================== RENDERING ====================
    render() {
      const ctx = this.ctx;
      this.buttons = [];
      ctx.save();
      ctx.scale(this.dpr, this.dpr);
      if (this.shakeTimer > 0) {
        const mag = this.shakeIntensity * (this.shakeTimer / 0.45);
        const sx = (Math.random() - 0.5) * 2 * mag;
        const sy = (Math.random() - 0.5) * 2 * mag;
        ctx.translate(sx, sy);
      }
      const bgGrad = ctx.createRadialGradient(
        this.boardRect.x + this.boardRect.w * 0.5,
        this.boardRect.y + this.boardRect.h * 0.5,
        this.boardRect.w * 0.1,
        this.boardRect.x + this.boardRect.w * 0.5,
        this.boardRect.y + this.boardRect.h * 0.5,
        Math.max(this.viewW, this.viewH) * 0.78
      );
      bgGrad.addColorStop(0, "#0a051d");
      bgGrad.addColorStop(0.55, "#070416");
      bgGrad.addColorStop(1, COLOR_BG);
      ctx.fillStyle = bgGrad;
      ctx.fillRect(-20, -20, this.viewW + 40, this.viewH + 40);
      this.renderPerspectiveTunnel(ctx);
      this.renderArenaGrid(ctx);
      if (this.screen === "title") {
        this.renderDemoEntities(ctx);
      } else {
        this.renderBarriers(ctx);
        this.renderNodes(ctx);
        if (this.screen === "playing" || this.gameOverRevealTimer < 0.08) {
          this.renderSerpent(ctx);
        }
      }
      this.renderFX(ctx);
      this.renderScanlines(ctx);
      this.renderHUD(ctx);
      if (this.screen === "title") {
        this.renderTitleOverlay(ctx);
      } else if (this.screen === "playing" && this.paused) {
        this.renderPauseOverlay(ctx);
      } else if (this.screen === "gameover" && this.gameOverRevealTimer >= 0.45) {
        this.renderGameOverOverlay(ctx);
      }
      ctx.restore();
      this.canvas.style.cursor = this.hoverButtonId ? "pointer" : this.screen === "playing" ? "default" : "pointer";
    }
    renderPerspectiveTunnel(ctx) {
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
      ctx.globalCompositeOperation = "lighter";
      const spokeFractions = [0, 0.25, 0.5, 0.75, 1];
      const perimeterPts = [];
      for (const f of spokeFractions) perimeterPts.push({ x: bx + bw * f, y: by });
      for (let i = 1; i < spokeFractions.length; i++) perimeterPts.push({ x: bx + bw, y: by + bh * spokeFractions[i] });
      for (let i = 1; i < spokeFractions.length; i++) perimeterPts.push({ x: bx + bw * (1 - spokeFractions[i]), y: by + bh });
      for (let i = 1; i < spokeFractions.length - 1; i++) perimeterPts.push({ x: bx, y: by + bh * (1 - spokeFractions[i]) });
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
        grad.addColorStop(1, "rgba(0, 245, 255, 0.08)");
        ctx.strokeStyle = grad;
        ctx.lineWidth = isCorner ? 2 : 1.25;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(ox, oy);
        ctx.stroke();
      }
      const ringCount = 6;
      for (let r = 1; r <= ringCount; r++) {
        const depth = r / ringCount;
        const scale = 1 + Math.pow(depth, 1.38) * 1.15;
        const rx = cx - bw * scale * 0.5;
        const ry = cy - bh * scale * 0.5;
        const rw = bw * scale;
        const rh = bh * scale;
        let ringColor = r % 2 === 0 ? COLOR_MAGENTA : COLOR_VIOLET;
        let ringAlpha = 0.22 + pulseBase * 0.18;
        let lineW = 1.4;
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
    renderArenaGrid(ctx) {
      const { x, y, w, h } = this.boardRect;
      const cs = this.cellSize;
      ctx.fillStyle = "rgba(5, 5, 16, 0.92)";
      ctx.fillRect(x, y, w, h);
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
      ctx.fillStyle = `rgba(0, 245, 255, ${0.18 + this.borderFlash * 0.25})`;
      for (let c = 2; c < GRID_COLS; c += 2) {
        for (let r = 2; r < GRID_ROWS; r += 2) {
          const vx = x + c * cs;
          const vy = y + r * cs;
          ctx.fillRect(vx - 1, vy - 1, 2, 2);
        }
      }
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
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
    renderDemoEntities(ctx) {
      const targetPt = this.gridToScreen(this.demoTarget.x, this.demoTarget.y);
      this.drawDiamondNode(ctx, targetPt.x, targetPt.y, this.cellSize * 0.38, COLOR_AMBER, this.time * 2.5);
      const t = Math.min(1, this.demoStepTimer / 0.12);
      this.drawVectorSerpent(ctx, this.demoSnake, this.demoPrevSnake, this.demoDir, t, []);
    }
    renderNodes(ctx) {
      for (const node of this.nodes) {
        const pt = this.gridToScreen(node.x, node.y);
        const isBonus = node.kind === "overdrive";
        const baseR = this.cellSize * (isBonus ? 0.44 : 0.36);
        const color = isBonus ? COLOR_CYAN : COLOR_AMBER;
        this.drawDiamondNode(ctx, pt.x, pt.y, baseR, color, node.phase);
        if (isBonus) {
          const frac = Math.max(0, node.ttl / 9.5);
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          ctx.strokeStyle = COLOR_MAGENTA;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, baseR * 1.45, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
          ctx.stroke();
          ctx.restore();
        }
      }
    }
    drawDiamondNode(ctx, cx, cy, radius, color, phase) {
      const pulse = 1 + 0.14 * Math.sin(phase * 1.7);
      const r = radius * pulse;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.globalCompositeOperation = "lighter";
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
    renderBarriers(ctx) {
      const cs = this.cellSize;
      for (const b of this.barriers) {
        const startTrack = b.axis === "x" ? this.gridToScreen(b.minCoord, b.fixedCoord) : this.gridToScreen(b.fixedCoord, b.minCoord);
        const endTrack = b.axis === "x" ? this.gridToScreen(b.maxCoord, b.fixedCoord) : this.gridToScreen(b.fixedCoord, b.maxCoord);
        ctx.save();
        ctx.strokeStyle = "rgba(255, 42, 109, 0.25)";
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 6]);
        ctx.beginPath();
        ctx.moveTo(startTrack.x, startTrack.y);
        ctx.lineTo(endTrack.x, endTrack.y);
        ctx.stroke();
        ctx.setLineDash([]);
        for (const ep of [startTrack, endTrack]) {
          ctx.fillStyle = "rgba(255, 42, 109, 0.45)";
          ctx.beginPath();
          ctx.moveTo(ep.x, ep.y - 3.5);
          ctx.lineTo(ep.x + 3.5, ep.y);
          ctx.lineTo(ep.x, ep.y + 3.5);
          ctx.lineTo(ep.x - 3.5, ep.y);
          ctx.closePath();
          ctx.fill();
        }
        const charge = b.warmupTimer > 0 ? 0 : b.stepTimer / b.stepInterval;
        if (b.warmupTimer <= 0 && charge >= 0.45) {
          const nextCells = this.getNextBarrierCells(b);
          const telegraphAlpha = 0.25 + (charge - 0.45) / 0.55 * 0.55;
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
        ctx.globalCompositeOperation = "lighter";
        const isWarming = b.warmupTimer > 0;
        const flicker = isWarming ? Math.sin(this.time * 24) > 0 ? 0.55 : 0.2 : 1;
        const minCell = b.cells[0];
        const maxCell = b.cells[b.cells.length - 1];
        const pad = cs * 0.12;
        const rx = this.boardRect.x + minCell.x * cs + pad;
        const ry = this.boardRect.y + minCell.y * cs + pad;
        const rw = (maxCell.x - minCell.x + 1) * cs - pad * 2;
        const rh = (maxCell.y - minCell.y + 1) * cs - pad * 2;
        ctx.strokeStyle = b.hue;
        ctx.globalAlpha = 0.42 * flicker;
        ctx.lineWidth = 6;
        ctx.strokeRect(rx, ry, rw, rh);
        ctx.fillStyle = b.hue;
        ctx.globalAlpha = (isWarming ? 0.08 : 0.18) * flicker;
        ctx.fillRect(rx, ry, rw, rh);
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
    renderSerpent(ctx) {
      const t = Math.min(1, this.stepAccumulator / this.stepInterval);
      this.drawVectorSerpent(ctx, this.snake, this.prevSnake, this.dir, t, this.eatWaves);
    }
    drawVectorSerpent(ctx, snake, prevSnake, headDir, t, eatWaves) {
      if (snake.length === 0) return;
      const pts = [];
      for (let i = 0; i < snake.length; i++) {
        const curr = snake[i];
        const prev = prevSnake[Math.min(i, prevSnake.length - 1)] ?? curr;
        const gx = lerp(prev.x, curr.x, t);
        const gy = lerp(prev.y, curr.y, t);
        pts.push(this.gridToScreen(gx, gy));
      }
      const spine = [pts[0]];
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        if (Math.abs(a.x - b.x) > 0.5 && Math.abs(a.y - b.y) > 0.5) {
          spine.push(this.gridToScreen(snake[i + 1].x, snake[i + 1].y));
        }
        spine.push(b);
      }
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const headPt = pts[0];
      const tailPt = pts[pts.length - 1];
      const spineGrad = ctx.createLinearGradient(headPt.x, headPt.y, tailPt.x, tailPt.y);
      spineGrad.addColorStop(0, COLOR_CYAN);
      spineGrad.addColorStop(0.5, COLOR_VIOLET);
      spineGrad.addColorStop(1, COLOR_MAGENTA);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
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
      for (let i = pts.length - 1; i >= 1; i--) {
        const frac = i / Math.max(1, pts.length - 1);
        const pt = pts[i];
        const prevPt = pts[i - 1];
        const angle = Math.atan2(prevPt.y - pt.y, prevPt.x - pt.x);
        let waveBoost = 0;
        for (const w of eatWaves) {
          const d2 = Math.abs(w - frac);
          if (d2 < 0.18) {
            waveBoost = Math.max(waveBoost, 1 - d2 / 0.18);
          }
        }
        const segColor = frac < 0.4 ? COLOR_CYAN : frac < 0.72 ? COLOR_VIOLET : COLOR_MAGENTA;
        const taper = 1 - frac * 0.42;
        const r = this.cellSize * 0.34 * taper * (1 + waveBoost * 0.45);
        ctx.save();
        ctx.translate(pt.x, pt.y);
        ctx.rotate(angle);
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
      const d = dirDelta(headDir);
      const headAngle = Math.atan2(d.y, d.x);
      const hr = this.cellSize * 0.46;
      ctx.save();
      ctx.translate(headPt.x, headPt.y);
      ctx.rotate(headAngle);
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
      ctx.fillStyle = COLOR_AMBER;
      ctx.globalAlpha = 0.95;
      ctx.fillRect(hr * 0.1, -hr * 0.38, hr * 0.26, hr * 0.16);
      ctx.fillRect(hr * 0.1, hr * 0.22, hr * 0.26, hr * 0.16);
      ctx.restore();
      ctx.restore();
    }
    renderFX(ctx) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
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
        if (p.shape === "line") {
          ctx.moveTo(-p.size, 0);
          ctx.lineTo(p.size, 0);
        } else if (p.shape === "tri") {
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
      for (const c of this.callouts) {
        const alpha = Math.max(0, 1 - c.life / c.maxLife);
        ctx.save();
        ctx.font = `700 ${Math.max(13, Math.round(this.cellSize * 0.5))}px ChakraPetch, monospace`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = "rgba(5, 5, 16, 0.75)";
        ctx.globalAlpha = alpha;
        ctx.fillText(c.text, c.x + 1, c.y + 1);
        ctx.fillStyle = c.color;
        ctx.fillText(c.text, c.x, c.y);
        ctx.restore();
      }
      if (this.levelBannerTimer > 0) {
        const alpha = Math.min(1, this.levelBannerTimer * 1.8);
        const bx = this.boardRect.x + this.boardRect.w * 0.5;
        const by = this.boardRect.y + 28;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.font = `700 ${this.isCompact ? 14 : 18}px Audiowide, ChakraPetch, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const tw = ctx.measureText(this.levelBannerText).width + 32;
        ctx.fillStyle = "rgba(10, 5, 28, 0.85)";
        ctx.fillRect(bx - tw * 0.5, by - 16, tw, 32);
        ctx.strokeStyle = COLOR_AMBER;
        ctx.lineWidth = 1.6;
        ctx.strokeRect(bx - tw * 0.5, by - 16, tw, 32);
        ctx.fillStyle = COLOR_AMBER;
        ctx.fillText(this.levelBannerText, bx, by);
        ctx.restore();
      }
    }
    renderScanlines(ctx) {
      ctx.save();
      ctx.fillStyle = "rgba(0, 0, 0, 0.14)";
      for (let y = 0; y < this.viewH; y += 4) {
        ctx.fillRect(0, y, this.viewW, 1);
      }
      ctx.restore();
    }
    renderHUD(ctx) {
      const padX = this.isCompact ? 12 : 22;
      const topY = this.isCompact ? 10 : 14;
      const barH = this.isCompact ? 54 : 44;
      ctx.save();
      ctx.fillStyle = "rgba(5, 5, 16, 0.82)";
      ctx.fillRect(0, 0, this.viewW, this.topHudH - 6);
      ctx.strokeStyle = "rgba(0, 245, 255, 0.28)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, this.topHudH - 6);
      ctx.lineTo(this.viewW, this.topHudH - 6);
      ctx.stroke();
      const labelSize = this.isCompact ? 11 : 12;
      const valSize = this.isCompact ? 17 : 20;
      ctx.textBaseline = "top";
      ctx.textAlign = "left";
      ctx.font = `700 ${labelSize}px ChakraPetch, monospace`;
      ctx.fillStyle = "rgba(0, 245, 255, 0.8)";
      ctx.fillText("SCORE", padX, topY);
      ctx.font = `700 ${valSize}px Audiowide, ChakraPetch, monospace`;
      ctx.fillStyle = COLOR_WHITE;
      ctx.fillText(String(this.score).padStart(5, "0"), padX, topY + labelSize + 2);
      const bestOffset = this.isCompact ? 88 : 118;
      ctx.font = `700 ${labelSize}px ChakraPetch, monospace`;
      ctx.fillStyle = "rgba(255, 190, 11, 0.85)";
      ctx.fillText("BEST", padX + bestOffset, topY);
      ctx.font = `700 ${valSize}px Audiowide, ChakraPetch, monospace`;
      ctx.fillStyle = COLOR_AMBER;
      ctx.fillText(String(this.highScore).padStart(5, "0"), padX + bestOffset, topY + labelSize + 2);
      const btnH = 34;
      const muteW = this.isCompact ? 52 : 76;
      const pauseW = this.screen === "playing" ? this.isCompact ? 38 : 44 : 0;
      const gap = 8;
      const muteX = this.viewW - padX - muteW;
      const btnY = topY + Math.floor((barH - btnH) * 0.25);
      const muteLabel = this.audio.isMuted() ? "MUTE" : "SFX";
      this.drawHudButton(ctx, muteX, btnY, muteW, btnH, muteLabel, this.audio.isMuted() ? COLOR_CRIMSON : COLOR_CYAN, "mute");
      if (this.screen === "playing") {
        const pauseX = muteX - gap - pauseW;
        this.drawHudButton(ctx, pauseX, btnY, pauseW, btnH, this.paused ? "\u25B6" : "II", COLOR_MAGENTA, "pause");
      }
      const centerX = this.viewW * 0.5;
      if (!this.isCompact) {
        const comboSuffix = this.combo > 1 ? `   \u2022   x${this.combo}` : "";
        const centerText = `LVL ${String(this.level).padStart(2, "0")}   \u2022   LEN ${String(this.snake.length).padStart(2, "0")}${comboSuffix}`;
        ctx.font = `700 15px ChakraPetch, monospace`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = this.combo > 1 ? COLOR_AMBER : COLOR_MAGENTA;
        ctx.fillText(centerText, centerX, topY + 20);
      } else {
        const rightEdgeOfLeft = padX + bestOffset + 74;
        const leftEdgeOfRight = muteX - gap - (pauseW > 0 ? pauseW + gap : 0);
        const midSpace = leftEdgeOfRight - rightEdgeOfLeft;
        if (midSpace > 72) {
          ctx.font = `700 12px ChakraPetch, monospace`;
          ctx.textAlign = "center";
          ctx.textBaseline = "top";
          ctx.fillStyle = COLOR_MAGENTA;
          ctx.fillText(`L${this.level} \u2022 ${this.snake.length}`, rightEdgeOfLeft + midSpace * 0.5, topY + 14);
        }
      }
      ctx.restore();
    }
    drawHudButton(ctx, x, y, w, h, label, color, id) {
      const hovered = this.hoverButtonId === id;
      this.buttons.push({ id, x, y, w, h });
      ctx.save();
      ctx.fillStyle = hovered ? "rgba(0, 245, 255, 0.16)" : "rgba(12, 8, 30, 0.9)";
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = color;
      ctx.lineWidth = hovered ? 2 : 1.4;
      ctx.strokeRect(x, y, w, h);
      ctx.font = `700 12px ChakraPetch, monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = hovered ? COLOR_WHITE : color;
      ctx.fillText(label, x + w * 0.5, y + h * 0.5 + 1);
      ctx.restore();
    }
    drawChamferPanel(ctx, x, y, w, h, borderColor, accentColor) {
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
      ctx.fillStyle = "rgba(7, 5, 22, 0.88)";
      ctx.fill();
      ctx.globalCompositeOperation = "lighter";
      ctx.strokeStyle = accentColor;
      ctx.globalAlpha = 0.35;
      ctx.lineWidth = 6;
      ctx.stroke();
      ctx.strokeStyle = borderColor;
      ctx.globalAlpha = 0.95;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.strokeStyle = accentColor;
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 8, y + 8, w - 16, h - 16);
      ctx.restore();
    }
    drawPrimaryCta(ctx, cx, cy, w, h, label, id) {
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
      ctx.fillStyle = hovered ? "rgba(0, 245, 255, 0.28)" : "rgba(0, 245, 255, 0.14)";
      ctx.fill();
      ctx.globalCompositeOperation = "lighter";
      ctx.strokeStyle = COLOR_CYAN;
      ctx.globalAlpha = 0.45 * pulse;
      ctx.lineWidth = 6;
      ctx.stroke();
      ctx.strokeStyle = hovered ? COLOR_WHITE : COLOR_CYAN;
      ctx.globalAlpha = 1;
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.font = `700 ${this.isCompact ? 16 : 18}px Audiowide, ChakraPetch, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = COLOR_WHITE;
      ctx.fillText(label, cx, cy + 1);
      ctx.restore();
    }
    renderTitleOverlay(ctx) {
      const panelW = Math.min(this.viewW - 32, 540);
      const panelH = this.isCompact ? 270 : 300;
      const px = Math.floor((this.viewW - panelW) * 0.5);
      const py = Math.floor(this.topHudH + (this.viewH - this.topHudH - panelH) * 0.5);
      const cx = px + panelW * 0.5;
      this.drawChamferPanel(ctx, px, py, panelW, panelH, COLOR_CYAN, COLOR_MAGENTA);
      ctx.save();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = `700 ${this.isCompact ? 11 : 13}px ChakraPetch, monospace`;
      ctx.fillStyle = COLOR_MAGENTA;
      ctx.fillText("RETRO VECTOR ARCADE CIRCUIT", cx, py + 42);
      const titleSize = this.isCompact ? 24 : 36;
      ctx.font = `400 ${titleSize}px Audiowide, ChakraPetch, sans-serif`;
      const titleY = py + (this.isCompact ? 84 : 96);
      ctx.fillStyle = COLOR_MAGENTA;
      ctx.fillText("NEON SERPENT GRID", cx + 2, titleY + 2);
      ctx.fillStyle = COLOR_CYAN;
      ctx.fillText("NEON SERPENT GRID", cx - 1, titleY - 1);
      ctx.fillStyle = COLOR_WHITE;
      ctx.fillText("NEON SERPENT GRID", cx, titleY);
      ctx.font = `400 ${this.isCompact ? 13 : 15}px ChakraPetch, sans-serif`;
      ctx.fillStyle = "rgba(244, 251, 255, 0.88)";
      ctx.fillText("Collect glowing nodes. Dodge shifting wireframe barriers.", cx, titleY + 46);
      const ctaY = py + panelH - (this.isCompact ? 82 : 90);
      this.drawPrimaryCta(ctx, cx, ctaY, Math.min(240, panelW - 60), 48, "START GAME", "start");
      ctx.font = `400 ${this.isCompact ? 11 : 13}px ChakraPetch, monospace`;
      ctx.fillStyle = "rgba(0, 245, 255, 0.8)";
      const hint = this.isCompact ? "SWIPE OR D-PAD TO STEER \u2022 TAP START" : "ARROWS / WASD TO STEER  \u2022  M: AUDIO  \u2022  SPACE TO START";
      ctx.fillText(hint, cx, py + panelH - 30);
      ctx.restore();
    }
    renderPauseOverlay(ctx) {
      const panelW = Math.min(this.viewW - 40, 360);
      const panelH = 160;
      const px = Math.floor((this.viewW - panelW) * 0.5);
      const py = Math.floor((this.viewH - panelH) * 0.5);
      const cx = px + panelW * 0.5;
      this.drawChamferPanel(ctx, px, py, panelW, panelH, COLOR_MAGENTA, COLOR_CYAN);
      ctx.save();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = `400 26px Audiowide, ChakraPetch, sans-serif`;
      ctx.fillStyle = COLOR_WHITE;
      ctx.fillText("PAUSED", cx, py + 58);
      ctx.font = `400 14px ChakraPetch, monospace`;
      ctx.fillStyle = COLOR_CYAN;
      ctx.fillText("PRESS SPACE, P OR TAP TO RESUME", cx, py + 112);
      ctx.restore();
    }
    renderGameOverOverlay(ctx) {
      const panelW = Math.min(this.viewW - 32, 480);
      const panelH = this.isCompact ? 290 : 310;
      const px = Math.floor((this.viewW - panelW) * 0.5);
      const py = Math.floor(this.topHudH + (this.viewH - this.topHudH - panelH) * 0.5);
      const cx = px + panelW * 0.5;
      this.drawChamferPanel(ctx, px, py, panelW, panelH, COLOR_CRIMSON, COLOR_MAGENTA);
      ctx.save();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = `400 ${this.isCompact ? 24 : 32}px Audiowide, ChakraPetch, sans-serif`;
      ctx.fillStyle = COLOR_CRIMSON;
      ctx.fillText("CIRCUIT SHATTERED", cx + 2, py + 48);
      ctx.fillStyle = COLOR_WHITE;
      ctx.fillText("CIRCUIT SHATTERED", cx, py + 46);
      if (this.isNewHighScore) {
        ctx.font = `700 14px ChakraPetch, monospace`;
        ctx.fillStyle = COLOR_AMBER;
        ctx.fillText("\u2605 NEW HIGH SCORE \u2605", cx, py + 84);
      }
      const statY = py + (this.isNewHighScore ? 122 : 112);
      const colOffset = panelW * 0.25;
      ctx.font = `700 12px ChakraPetch, monospace`;
      ctx.fillStyle = "rgba(0, 245, 255, 0.8)";
      ctx.fillText("FINAL SCORE", cx - colOffset, statY - 14);
      ctx.fillStyle = "rgba(255, 190, 11, 0.85)";
      ctx.fillText("HIGH SCORE", cx + colOffset, statY - 14);
      ctx.font = `700 ${this.isCompact ? 22 : 26}px Audiowide, ChakraPetch, monospace`;
      ctx.fillStyle = COLOR_WHITE;
      ctx.fillText(String(this.score), cx - colOffset, statY + 12);
      ctx.fillStyle = COLOR_AMBER;
      ctx.fillText(String(this.highScore), cx + colOffset, statY + 12);
      ctx.font = `700 14px ChakraPetch, monospace`;
      ctx.fillStyle = COLOR_MAGENTA;
      ctx.fillText(`SECTOR ${String(this.level).padStart(2, "0")}   \u2022   MAX LENGTH ${this.bestLength}`, cx, statY + 52);
      const ctaY = py + panelH - 76;
      this.drawPrimaryCta(ctx, cx, ctaY, Math.min(230, panelW - 60), 46, "PLAY AGAIN", "restart");
      ctx.font = `400 12px ChakraPetch, monospace`;
      ctx.fillStyle = "rgba(244, 251, 255, 0.78)";
      ctx.fillText("SPACE / ENTER OR TAP TO RESTART", cx, py + panelH - 26);
      ctx.restore();
    }
  };

  // src/main.ts
  function bootstrap() {
    const canvas = document.getElementById("game-canvas");
    if (!canvas) {
      throw new Error("Missing #game-canvas element");
    }
    const game = new NeonSerpentGame(canvas);
    game.startLoop();
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootstrap, { once: true });
  } else {
    bootstrap();
  }
})();
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vc3JjL2F1ZGlvLnRzIiwgIi4uL3NyYy9wbGF0Zm9ybS50cyIsICIuLi9zcmMvZ2FtZS50cyIsICIuLi9zcmMvbWFpbi50cyJdLAogICJzb3VyY2VzQ29udGVudCI6IFsiLy8gUHJvY2VkdXJhbCBXZWIgQXVkaW8gc3ludGh3YXZlIHNvdW5kdHJhY2sgJiByZXRybyB2ZWN0b3Igc291bmQgZWZmZWN0c1xuXG5jb25zdCBCUE0gPSAxMjQ7XG5jb25zdCBTVEVQX1NFQyA9IDYwIC8gQlBNIC8gNDsgLy8gMTZ0aCBub3RlIGR1cmF0aW9uICh+MC4xMjFzKVxuXG4vLyBDbGFzc2ljIGRyaXZpbmcgQyBtaW5vciBzeW50aHdhdmUgcHJvZ3Jlc3Npb24gKDQgYmFycyBvZiAxNiBzdGVwcyA9IDY0IHN0ZXBzKVxuLy8gQmFzcyBNSURJIHJvb3RzIHBlciBiYXI6IEMyICgzNiksIEcjMSAoMzIpLCBBIzEgKDM0KSwgRzEgKDMxKVxuY29uc3QgQkFSX1JPT1RTID0gWzM2LCAzMiwgMzQsIDMxXTtcbmNvbnN0IEFSUF9PRkZTRVRTID0gW1xuICBbMCwgNywgMTIsIDE1LCAxOSwgMTUsIDEyLCA3XSwgLy8gQ205IGZsYXZvclxuICBbMCwgNywgMTIsIDE2LCAxOSwgMTYsIDEyLCA3XSwgLy8gQWJtYWo3XG4gIFswLCA3LCAxMiwgMTQsIDE5LCAxNCwgMTIsIDddLCAvLyBCYjYvOVxuICBbMCwgNywgMTIsIDE1LCAxOSwgMTUsIDEyLCA3XSwgLy8gR21cbl07XG5cbmZ1bmN0aW9uIG1pZGlUb0h6KG1pZGk6IG51bWJlcik6IG51bWJlciB7XG4gIHJldHVybiA0NDAgKiBNYXRoLnBvdygyLCAobWlkaSAtIDY5KSAvIDEyKTtcbn1cblxuZXhwb3J0IGNsYXNzIFN5bnRoQXVkaW8ge1xuICBwcml2YXRlIGN0eDogQXVkaW9Db250ZXh0IHwgbnVsbCA9IG51bGw7XG4gIHByaXZhdGUgbWFzdGVyR2FpbjogR2Fpbk5vZGUgfCBudWxsID0gbnVsbDtcbiAgcHJpdmF0ZSBtdXNpY0dhaW46IEdhaW5Ob2RlIHwgbnVsbCA9IG51bGw7XG4gIHByaXZhdGUgc2Z4R2FpbjogR2Fpbk5vZGUgfCBudWxsID0gbnVsbDtcbiAgcHJpdmF0ZSBub2lzZUJ1ZmZlcjogQXVkaW9CdWZmZXIgfCBudWxsID0gbnVsbDtcblxuICBwcml2YXRlIG11dGVkID0gZmFsc2U7XG4gIHByaXZhdGUgdW5sb2NrZWQgPSBmYWxzZTtcbiAgcHJpdmF0ZSBtdXNpY0FjdGl2ZSA9IGZhbHNlO1xuICBwcml2YXRlIGludGVuc2l0eSA9IDE7IC8vIFNjYWxlcyB3aXRoIGdhbWUgbGV2ZWwgKDEuLjgpXG5cbiAgcHJpdmF0ZSBuZXh0Tm90ZVRpbWUgPSAwO1xuICBwcml2YXRlIGN1cnJlbnRTdGVwID0gMDtcbiAgcHJpdmF0ZSBsYXN0QmVhdFRpbWUgPSAwO1xuXG4gIHB1YmxpYyBpc011dGVkKCk6IGJvb2xlYW4ge1xuICAgIHJldHVybiB0aGlzLm11dGVkO1xuICB9XG5cbiAgcHVibGljIHNldE11dGVkKG11dGVkOiBib29sZWFuKTogdm9pZCB7XG4gICAgdGhpcy5tdXRlZCA9IG11dGVkO1xuICAgIGlmICh0aGlzLm1hc3RlckdhaW4gJiYgdGhpcy5jdHgpIHtcbiAgICAgIHRoaXMubWFzdGVyR2Fpbi5nYWluLnNldFRhcmdldEF0VGltZShtdXRlZCA/IDAgOiAwLjcyLCB0aGlzLmN0eC5jdXJyZW50VGltZSwgMC4wMik7XG4gICAgfVxuICB9XG5cbiAgcHVibGljIHRvZ2dsZU11dGUoKTogYm9vbGVhbiB7XG4gICAgdGhpcy5zZXRNdXRlZCghdGhpcy5tdXRlZCk7XG4gICAgcmV0dXJuIHRoaXMubXV0ZWQ7XG4gIH1cblxuICBwdWJsaWMgc2V0SW50ZW5zaXR5KGxldmVsOiBudW1iZXIpOiB2b2lkIHtcbiAgICB0aGlzLmludGVuc2l0eSA9IE1hdGgubWF4KDEsIE1hdGgubWluKDgsIGxldmVsKSk7XG4gIH1cblxuICBwdWJsaWMgc2V0TXVzaWNBY3RpdmUoYWN0aXZlOiBib29sZWFuKTogdm9pZCB7XG4gICAgdGhpcy5tdXNpY0FjdGl2ZSA9IGFjdGl2ZTtcbiAgICBpZiAoYWN0aXZlICYmIHRoaXMuY3R4ICYmIHRoaXMuY3R4LnN0YXRlID09PSAncnVubmluZycpIHtcbiAgICAgIGlmICh0aGlzLm5leHROb3RlVGltZSA8IHRoaXMuY3R4LmN1cnJlbnRUaW1lKSB7XG4gICAgICAgIHRoaXMubmV4dE5vdGVUaW1lID0gdGhpcy5jdHguY3VycmVudFRpbWUgKyAwLjA0O1xuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gIHB1YmxpYyB1bmxvY2soKTogdm9pZCB7XG4gICAgaWYgKCF0aGlzLmN0eCkge1xuICAgICAgY29uc3QgQXVkaW9DdHggPSB3aW5kb3cuQXVkaW9Db250ZXh0IHx8ICh3aW5kb3cgYXMgdW5rbm93biBhcyB7IHdlYmtpdEF1ZGlvQ29udGV4dDogdHlwZW9mIEF1ZGlvQ29udGV4dCB9KS53ZWJraXRBdWRpb0NvbnRleHQ7XG4gICAgICBpZiAoIUF1ZGlvQ3R4KSByZXR1cm47XG4gICAgICB0aGlzLmN0eCA9IG5ldyBBdWRpb0N0eCgpO1xuXG4gICAgICB0aGlzLm1hc3RlckdhaW4gPSB0aGlzLmN0eC5jcmVhdGVHYWluKCk7XG4gICAgICB0aGlzLm1hc3RlckdhaW4uZ2Fpbi52YWx1ZSA9IHRoaXMubXV0ZWQgPyAwIDogMC43MjtcbiAgICAgIHRoaXMubWFzdGVyR2Fpbi5jb25uZWN0KHRoaXMuY3R4LmRlc3RpbmF0aW9uKTtcblxuICAgICAgdGhpcy5tdXNpY0dhaW4gPSB0aGlzLmN0eC5jcmVhdGVHYWluKCk7XG4gICAgICB0aGlzLm11c2ljR2Fpbi5nYWluLnZhbHVlID0gMC40MjtcbiAgICAgIHRoaXMubXVzaWNHYWluLmNvbm5lY3QodGhpcy5tYXN0ZXJHYWluKTtcblxuICAgICAgdGhpcy5zZnhHYWluID0gdGhpcy5jdHguY3JlYXRlR2FpbigpO1xuICAgICAgdGhpcy5zZnhHYWluLmdhaW4udmFsdWUgPSAwLjY4O1xuICAgICAgdGhpcy5zZnhHYWluLmNvbm5lY3QodGhpcy5tYXN0ZXJHYWluKTtcblxuICAgICAgdGhpcy5ub2lzZUJ1ZmZlciA9IHRoaXMuY3JlYXRlTm9pc2VCdWZmZXIodGhpcy5jdHgpO1xuICAgICAgdGhpcy5uZXh0Tm90ZVRpbWUgPSB0aGlzLmN0eC5jdXJyZW50VGltZSArIDAuMDU7XG4gICAgICB0aGlzLmxhc3RCZWF0VGltZSA9IHRoaXMuY3R4LmN1cnJlbnRUaW1lO1xuICAgIH1cblxuICAgIGlmICh0aGlzLmN0eC5zdGF0ZSA9PT0gJ3N1c3BlbmRlZCcpIHtcbiAgICAgIHZvaWQgdGhpcy5jdHgucmVzdW1lKCk7XG4gICAgfVxuICAgIHRoaXMudW5sb2NrZWQgPSB0cnVlO1xuICB9XG5cbiAgcHJpdmF0ZSBjcmVhdGVOb2lzZUJ1ZmZlcihjdHg6IEF1ZGlvQ29udGV4dCk6IEF1ZGlvQnVmZmVyIHtcbiAgICBjb25zdCBsZW5ndGggPSBNYXRoLmZsb29yKGN0eC5zYW1wbGVSYXRlICogMS4yKTtcbiAgICBjb25zdCBidWZmZXIgPSBjdHguY3JlYXRlQnVmZmVyKDEsIGxlbmd0aCwgY3R4LnNhbXBsZVJhdGUpO1xuICAgIGNvbnN0IGRhdGEgPSBidWZmZXIuZ2V0Q2hhbm5lbERhdGEoMCk7XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBsZW5ndGg7IGkrKykge1xuICAgICAgZGF0YVtpXSA9IE1hdGgucmFuZG9tKCkgKiAyIC0gMTtcbiAgICB9XG4gICAgcmV0dXJuIGJ1ZmZlcjtcbiAgfVxuXG4gIHB1YmxpYyB1cGRhdGUoKTogdm9pZCB7XG4gICAgaWYgKCF0aGlzLnVubG9ja2VkIHx8ICF0aGlzLmN0eCB8fCB0aGlzLmN0eC5zdGF0ZSAhPT0gJ3J1bm5pbmcnKSByZXR1cm47XG4gICAgaWYgKCF0aGlzLm11c2ljQWN0aXZlKSB7XG4gICAgICB0aGlzLm5leHROb3RlVGltZSA9IHRoaXMuY3R4LmN1cnJlbnRUaW1lICsgMC4wNTtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICBjb25zdCBzY2hlZHVsZUFoZWFkID0gMC4xNDtcbiAgICAvLyBDbGFtcCBjYXRjaC11cCBpZiB0YWIgd2FzIGJhY2tncm91bmRlZFxuICAgIGlmICh0aGlzLmN0eC5jdXJyZW50VGltZSAtIHRoaXMubmV4dE5vdGVUaW1lID4gMC40KSB7XG4gICAgICB0aGlzLm5leHROb3RlVGltZSA9IHRoaXMuY3R4LmN1cnJlbnRUaW1lICsgMC4wMztcbiAgICB9XG5cbiAgICB3aGlsZSAodGhpcy5uZXh0Tm90ZVRpbWUgPCB0aGlzLmN0eC5jdXJyZW50VGltZSArIHNjaGVkdWxlQWhlYWQpIHtcbiAgICAgIHRoaXMuc2NoZWR1bGVTdGVwKHRoaXMuY3VycmVudFN0ZXAsIHRoaXMubmV4dE5vdGVUaW1lKTtcbiAgICAgIHRoaXMubmV4dE5vdGVUaW1lICs9IFNURVBfU0VDO1xuICAgICAgdGhpcy5jdXJyZW50U3RlcCA9ICh0aGlzLmN1cnJlbnRTdGVwICsgMSkgJSA2NDtcbiAgICB9XG4gIH1cblxuICBwdWJsaWMgZ2V0QmVhdFB1bHNlKCk6IG51bWJlciB7XG4gICAgaWYgKCF0aGlzLmN0eCB8fCAhdGhpcy5tdXNpY0FjdGl2ZSB8fCB0aGlzLm11dGVkKSB7XG4gICAgICByZXR1cm4gMDtcbiAgICB9XG4gICAgY29uc3QgZWxhcHNlZCA9IHRoaXMuY3R4LmN1cnJlbnRUaW1lIC0gdGhpcy5sYXN0QmVhdFRpbWU7XG4gICAgY29uc3QgYmVhdER1ciA9IFNURVBfU0VDICogNDtcbiAgICBpZiAoZWxhcHNlZCA8IDAgfHwgZWxhcHNlZCA+IGJlYXREdXIpIHJldHVybiAwO1xuICAgIGNvbnN0IG5vcm0gPSBlbGFwc2VkIC8gYmVhdER1cjtcbiAgICByZXR1cm4gTWF0aC5tYXgoMCwgTWF0aC5wb3coMSAtIG5vcm0sIDIuMikpO1xuICB9XG5cbiAgcHJpdmF0ZSBzY2hlZHVsZVN0ZXAoc3RlcDogbnVtYmVyLCB0aW1lOiBudW1iZXIpOiB2b2lkIHtcbiAgICBpZiAoIXRoaXMuY3R4IHx8ICF0aGlzLm11c2ljR2FpbikgcmV0dXJuO1xuXG4gICAgY29uc3QgYmFyID0gTWF0aC5mbG9vcihzdGVwIC8gMTYpO1xuICAgIGNvbnN0IHN0ZXBJbkJhciA9IHN0ZXAgJSAxNjtcbiAgICBjb25zdCByb290TWlkaSA9IEJBUl9ST09UU1tiYXJdO1xuXG4gICAgLy8gMS4gS2ljayBkcnVtIG9uIHF1YXJ0ZXIgbm90ZXMgKDAsIDQsIDgsIDEyKVxuICAgIGlmIChzdGVwSW5CYXIgJSA0ID09PSAwKSB7XG4gICAgICB0aGlzLnRyaWdnZXJLaWNrKHRpbWUpO1xuICAgICAgdGhpcy5sYXN0QmVhdFRpbWUgPSB0aW1lO1xuICAgIH1cblxuICAgIC8vIDIuIEdhdGVkIGVsZWN0cm9uaWMgc25hcmUgb24gYmVhdHMgMiAmIDQgKDQsIDEyKVxuICAgIGlmIChzdGVwSW5CYXIgPT09IDQgfHwgc3RlcEluQmFyID09PSAxMikge1xuICAgICAgdGhpcy50cmlnZ2VyU25hcmUodGltZSk7XG4gICAgfVxuXG4gICAgLy8gMy4gQ3Jpc3AgaGktaGF0IG9uIG9mZmJlYXRzIGFuZCAxNnRocyBhdCBoaWdoZXIgaW50ZW5zaXR5XG4gICAgaWYgKHN0ZXBJbkJhciAlIDIgPT09IDEgfHwgKHRoaXMuaW50ZW5zaXR5ID49IDMgJiYgc3RlcEluQmFyICUgNCA9PT0gMikpIHtcbiAgICAgIGNvbnN0IG9wZW4gPSBzdGVwSW5CYXIgPT09IDEwIHx8IHN0ZXBJbkJhciA9PT0gMTQ7XG4gICAgICB0aGlzLnRyaWdnZXJIYXQodGltZSwgb3BlbiA/IDAuMDggOiAwLjAzNSwgb3BlbiA/IDAuMDkgOiAwLjA1KTtcbiAgICB9XG5cbiAgICAvLyA0LiBEcml2aW5nIDE2dGgtbm90ZSBvY3RhdmUgc3ludGh3YXZlIGJhc3NsaW5lXG4gICAgY29uc3Qgb2N0YXZlU2hpZnQgPSBzdGVwSW5CYXIgJSA0ID09PSAyIHx8IHN0ZXBJbkJhciAlIDQgPT09IDMgPyAxMiA6IDA7XG4gICAgY29uc3QgYmFzc0ZyZXEgPSBtaWRpVG9Ieihyb290TWlkaSArIG9jdGF2ZVNoaWZ0KTtcbiAgICB0aGlzLnRyaWdnZXJCYXNzKHRpbWUsIGJhc3NGcmVxLCBTVEVQX1NFQyAqIDAuODgpO1xuXG4gICAgLy8gNS4gQXJwZWdnaWF0ZWQgbmVvbiBzeW50aCBsZWFkIChhbHdheXMgYWN0aXZlIG9uIDh0aCBub3RlcywgcmljaGVyIGF0IGhpZ2hlciBsZXZlbHMpXG4gICAgaWYgKHN0ZXBJbkJhciAlIDIgPT09IDApIHtcbiAgICAgIGNvbnN0IGFycFBhdHRlcm4gPSBBUlBfT0ZGU0VUU1tiYXJdO1xuICAgICAgY29uc3QgYXJwTm90ZSA9IHJvb3RNaWRpICsgMjQgKyBhcnBQYXR0ZXJuWyhzdGVwSW5CYXIgLyAyKSAlIGFycFBhdHRlcm4ubGVuZ3RoXTtcbiAgICAgIHRoaXMudHJpZ2dlckFycCh0aW1lLCBtaWRpVG9IeihhcnBOb3RlKSwgU1RFUF9TRUMgKiAxLjYpO1xuICAgIH1cblxuICAgIC8vIDYuIFBhZCBzdGFiIG9uIGRvd25iZWF0IG9mIGVhY2ggYmFyXG4gICAgaWYgKHN0ZXBJbkJhciA9PT0gMCkge1xuICAgICAgdGhpcy50cmlnZ2VyUGFkKHRpbWUsIG1pZGlUb0h6KHJvb3RNaWRpICsgMTIpLCBTVEVQX1NFQyAqIDE0KTtcbiAgICAgIHRoaXMudHJpZ2dlclBhZCh0aW1lLCBtaWRpVG9Ieihyb290TWlkaSArIDE5KSwgU1RFUF9TRUMgKiAxNCk7XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSB0cmlnZ2VyS2ljayh0aW1lOiBudW1iZXIpOiB2b2lkIHtcbiAgICBpZiAoIXRoaXMuY3R4IHx8ICF0aGlzLm11c2ljR2FpbikgcmV0dXJuO1xuICAgIGNvbnN0IG9zYyA9IHRoaXMuY3R4LmNyZWF0ZU9zY2lsbGF0b3IoKTtcbiAgICBjb25zdCBnYWluID0gdGhpcy5jdHguY3JlYXRlR2FpbigpO1xuICAgIG9zYy50eXBlID0gJ3NpbmUnO1xuICAgIG9zYy5mcmVxdWVuY3kuc2V0VmFsdWVBdFRpbWUoMTQ1LCB0aW1lKTtcbiAgICBvc2MuZnJlcXVlbmN5LmV4cG9uZW50aWFsUmFtcFRvVmFsdWVBdFRpbWUoNDIsIHRpbWUgKyAwLjA5KTtcbiAgICBvc2MuZnJlcXVlbmN5LmV4cG9uZW50aWFsUmFtcFRvVmFsdWVBdFRpbWUoMjgsIHRpbWUgKyAwLjIyKTtcblxuICAgIGdhaW4uZ2Fpbi5zZXRWYWx1ZUF0VGltZSgwLjAwMSwgdGltZSk7XG4gICAgZ2Fpbi5nYWluLmxpbmVhclJhbXBUb1ZhbHVlQXRUaW1lKDAuNzUsIHRpbWUgKyAwLjAwNik7XG4gICAgZ2Fpbi5nYWluLmV4cG9uZW50aWFsUmFtcFRvVmFsdWVBdFRpbWUoMC4wMDEsIHRpbWUgKyAwLjI0KTtcblxuICAgIG9zYy5jb25uZWN0KGdhaW4pO1xuICAgIGdhaW4uY29ubmVjdCh0aGlzLm11c2ljR2Fpbik7XG4gICAgb3NjLnN0YXJ0KHRpbWUpO1xuICAgIG9zYy5zdG9wKHRpbWUgKyAwLjI1KTtcbiAgfVxuXG4gIHByaXZhdGUgdHJpZ2dlclNuYXJlKHRpbWU6IG51bWJlcik6IHZvaWQge1xuICAgIGlmICghdGhpcy5jdHggfHwgIXRoaXMubXVzaWNHYWluIHx8ICF0aGlzLm5vaXNlQnVmZmVyKSByZXR1cm47XG4gICAgY29uc3Qgc3JjID0gdGhpcy5jdHguY3JlYXRlQnVmZmVyU291cmNlKCk7XG4gICAgc3JjLmJ1ZmZlciA9IHRoaXMubm9pc2VCdWZmZXI7XG5cbiAgICBjb25zdCBmaWx0ZXIgPSB0aGlzLmN0eC5jcmVhdGVCaXF1YWRGaWx0ZXIoKTtcbiAgICBmaWx0ZXIudHlwZSA9ICdiYW5kcGFzcyc7XG4gICAgZmlsdGVyLmZyZXF1ZW5jeS5zZXRWYWx1ZUF0VGltZSgxOTAwLCB0aW1lKTtcbiAgICBmaWx0ZXIuUS52YWx1ZSA9IDAuODtcblxuICAgIGNvbnN0IGdhaW4gPSB0aGlzLmN0eC5jcmVhdGVHYWluKCk7XG4gICAgZ2Fpbi5nYWluLnNldFZhbHVlQXRUaW1lKDAuMDAxLCB0aW1lKTtcbiAgICBnYWluLmdhaW4ubGluZWFyUmFtcFRvVmFsdWVBdFRpbWUoMC4zOCwgdGltZSArIDAuMDA0KTtcbiAgICBnYWluLmdhaW4uZXhwb25lbnRpYWxSYW1wVG9WYWx1ZUF0VGltZSgwLjAwMSwgdGltZSArIDAuMTYpO1xuXG4gICAgc3JjLmNvbm5lY3QoZmlsdGVyKTtcbiAgICBmaWx0ZXIuY29ubmVjdChnYWluKTtcbiAgICBnYWluLmNvbm5lY3QodGhpcy5tdXNpY0dhaW4pO1xuICAgIHNyYy5zdGFydCh0aW1lKTtcbiAgICBzcmMuc3RvcCh0aW1lICsgMC4xOCk7XG5cbiAgICAvLyBCb2R5IHRvbmVcbiAgICBjb25zdCBvc2MgPSB0aGlzLmN0eC5jcmVhdGVPc2NpbGxhdG9yKCk7XG4gICAgY29uc3Qgb0dhaW4gPSB0aGlzLmN0eC5jcmVhdGVHYWluKCk7XG4gICAgb3NjLnR5cGUgPSAndHJpYW5nbGUnO1xuICAgIG9zYy5mcmVxdWVuY3kuc2V0VmFsdWVBdFRpbWUoMTkwLCB0aW1lKTtcbiAgICBvc2MuZnJlcXVlbmN5LmV4cG9uZW50aWFsUmFtcFRvVmFsdWVBdFRpbWUoOTUsIHRpbWUgKyAwLjA4KTtcbiAgICBvR2Fpbi5nYWluLnNldFZhbHVlQXRUaW1lKDAuMjQsIHRpbWUpO1xuICAgIG9HYWluLmdhaW4uZXhwb25lbnRpYWxSYW1wVG9WYWx1ZUF0VGltZSgwLjAwMSwgdGltZSArIDAuMDkpO1xuICAgIG9zYy5jb25uZWN0KG9HYWluKTtcbiAgICBvR2Fpbi5jb25uZWN0KHRoaXMubXVzaWNHYWluKTtcbiAgICBvc2Muc3RhcnQodGltZSk7XG4gICAgb3NjLnN0b3AodGltZSArIDAuMSk7XG4gIH1cblxuICBwcml2YXRlIHRyaWdnZXJIYXQodGltZTogbnVtYmVyLCBkdXI6IG51bWJlciwgdm9sOiBudW1iZXIpOiB2b2lkIHtcbiAgICBpZiAoIXRoaXMuY3R4IHx8ICF0aGlzLm11c2ljR2FpbiB8fCAhdGhpcy5ub2lzZUJ1ZmZlcikgcmV0dXJuO1xuICAgIGNvbnN0IHNyYyA9IHRoaXMuY3R4LmNyZWF0ZUJ1ZmZlclNvdXJjZSgpO1xuICAgIHNyYy5idWZmZXIgPSB0aGlzLm5vaXNlQnVmZmVyO1xuXG4gICAgY29uc3QgZmlsdGVyID0gdGhpcy5jdHguY3JlYXRlQmlxdWFkRmlsdGVyKCk7XG4gICAgZmlsdGVyLnR5cGUgPSAnaGlnaHBhc3MnO1xuICAgIGZpbHRlci5mcmVxdWVuY3kuc2V0VmFsdWVBdFRpbWUoNzUwMCwgdGltZSk7XG5cbiAgICBjb25zdCBnYWluID0gdGhpcy5jdHguY3JlYXRlR2FpbigpO1xuICAgIGdhaW4uZ2Fpbi5zZXRWYWx1ZUF0VGltZSh2b2wsIHRpbWUpO1xuICAgIGdhaW4uZ2Fpbi5leHBvbmVudGlhbFJhbXBUb1ZhbHVlQXRUaW1lKDAuMDAxLCB0aW1lICsgZHVyKTtcblxuICAgIHNyYy5jb25uZWN0KGZpbHRlcik7XG4gICAgZmlsdGVyLmNvbm5lY3QoZ2Fpbik7XG4gICAgZ2Fpbi5jb25uZWN0KHRoaXMubXVzaWNHYWluKTtcbiAgICBzcmMuc3RhcnQodGltZSk7XG4gICAgc3JjLnN0b3AodGltZSArIGR1ciArIDAuMDIpO1xuICB9XG5cbiAgcHJpdmF0ZSB0cmlnZ2VyQmFzcyh0aW1lOiBudW1iZXIsIGZyZXE6IG51bWJlciwgZHVyOiBudW1iZXIpOiB2b2lkIHtcbiAgICBpZiAoIXRoaXMuY3R4IHx8ICF0aGlzLm11c2ljR2FpbikgcmV0dXJuO1xuICAgIGNvbnN0IG9zYyA9IHRoaXMuY3R4LmNyZWF0ZU9zY2lsbGF0b3IoKTtcbiAgICBvc2MudHlwZSA9ICdzYXd0b290aCc7XG4gICAgb3NjLmZyZXF1ZW5jeS5zZXRWYWx1ZUF0VGltZShmcmVxLCB0aW1lKTtcblxuICAgIGNvbnN0IGZpbHRlciA9IHRoaXMuY3R4LmNyZWF0ZUJpcXVhZEZpbHRlcigpO1xuICAgIGZpbHRlci50eXBlID0gJ2xvd3Bhc3MnO1xuICAgIGNvbnN0IGN1dG9mZlBlYWsgPSA2ODAgKyB0aGlzLmludGVuc2l0eSAqIDEzMDtcbiAgICBmaWx0ZXIuZnJlcXVlbmN5LnNldFZhbHVlQXRUaW1lKGN1dG9mZlBlYWssIHRpbWUpO1xuICAgIGZpbHRlci5mcmVxdWVuY3kuZXhwb25lbnRpYWxSYW1wVG9WYWx1ZUF0VGltZSgxOTAsIHRpbWUgKyBkdXIpO1xuICAgIGZpbHRlci5RLnZhbHVlID0gMy4yO1xuXG4gICAgY29uc3QgZ2FpbiA9IHRoaXMuY3R4LmNyZWF0ZUdhaW4oKTtcbiAgICBnYWluLmdhaW4uc2V0VmFsdWVBdFRpbWUoMC4wMDEsIHRpbWUpO1xuICAgIGdhaW4uZ2Fpbi5saW5lYXJSYW1wVG9WYWx1ZUF0VGltZSgwLjI4LCB0aW1lICsgMC4wMDgpO1xuICAgIGdhaW4uZ2Fpbi5leHBvbmVudGlhbFJhbXBUb1ZhbHVlQXRUaW1lKDAuMDAxLCB0aW1lICsgZHVyKTtcblxuICAgIG9zYy5jb25uZWN0KGZpbHRlcik7XG4gICAgZmlsdGVyLmNvbm5lY3QoZ2Fpbik7XG4gICAgZ2Fpbi5jb25uZWN0KHRoaXMubXVzaWNHYWluKTtcbiAgICBvc2Muc3RhcnQodGltZSk7XG4gICAgb3NjLnN0b3AodGltZSArIGR1ciArIDAuMDIpO1xuICB9XG5cbiAgcHJpdmF0ZSB0cmlnZ2VyQXJwKHRpbWU6IG51bWJlciwgZnJlcTogbnVtYmVyLCBkdXI6IG51bWJlcik6IHZvaWQge1xuICAgIGlmICghdGhpcy5jdHggfHwgIXRoaXMubXVzaWNHYWluKSByZXR1cm47XG4gICAgY29uc3Qgb3NjID0gdGhpcy5jdHguY3JlYXRlT3NjaWxsYXRvcigpO1xuICAgIG9zYy50eXBlID0gJ3NxdWFyZSc7XG4gICAgb3NjLmZyZXF1ZW5jeS5zZXRWYWx1ZUF0VGltZShmcmVxLCB0aW1lKTtcblxuICAgIGNvbnN0IGZpbHRlciA9IHRoaXMuY3R4LmNyZWF0ZUJpcXVhZEZpbHRlcigpO1xuICAgIGZpbHRlci50eXBlID0gJ2xvd3Bhc3MnO1xuICAgIGZpbHRlci5mcmVxdWVuY3kuc2V0VmFsdWVBdFRpbWUoMjIwMCArIHRoaXMuaW50ZW5zaXR5ICogMjYwLCB0aW1lKTtcbiAgICBmaWx0ZXIuZnJlcXVlbmN5LmV4cG9uZW50aWFsUmFtcFRvVmFsdWVBdFRpbWUoNzAwLCB0aW1lICsgZHVyKTtcblxuICAgIGNvbnN0IGdhaW4gPSB0aGlzLmN0eC5jcmVhdGVHYWluKCk7XG4gICAgY29uc3Qgdm9sID0gMC4wNjUgKyBNYXRoLm1pbigwLjA0LCB0aGlzLmludGVuc2l0eSAqIDAuMDA1KTtcbiAgICBnYWluLmdhaW4uc2V0VmFsdWVBdFRpbWUoMC4wMDEsIHRpbWUpO1xuICAgIGdhaW4uZ2Fpbi5saW5lYXJSYW1wVG9WYWx1ZUF0VGltZSh2b2wsIHRpbWUgKyAwLjAwNik7XG4gICAgZ2Fpbi5nYWluLmV4cG9uZW50aWFsUmFtcFRvVmFsdWVBdFRpbWUoMC4wMDEsIHRpbWUgKyBkdXIpO1xuXG4gICAgb3NjLmNvbm5lY3QoZmlsdGVyKTtcbiAgICBmaWx0ZXIuY29ubmVjdChnYWluKTtcbiAgICBnYWluLmNvbm5lY3QodGhpcy5tdXNpY0dhaW4pO1xuICAgIG9zYy5zdGFydCh0aW1lKTtcbiAgICBvc2Muc3RvcCh0aW1lICsgZHVyICsgMC4wMik7XG4gIH1cblxuICBwcml2YXRlIHRyaWdnZXJQYWQodGltZTogbnVtYmVyLCBmcmVxOiBudW1iZXIsIGR1cjogbnVtYmVyKTogdm9pZCB7XG4gICAgaWYgKCF0aGlzLmN0eCB8fCAhdGhpcy5tdXNpY0dhaW4pIHJldHVybjtcbiAgICBjb25zdCBvc2MgPSB0aGlzLmN0eC5jcmVhdGVPc2NpbGxhdG9yKCk7XG4gICAgb3NjLnR5cGUgPSAnc2F3dG9vdGgnO1xuICAgIG9zYy5mcmVxdWVuY3kuc2V0VmFsdWVBdFRpbWUoZnJlcSwgdGltZSk7XG4gICAgb3NjLmRldHVuZS52YWx1ZSA9IDY7XG5cbiAgICBjb25zdCBmaWx0ZXIgPSB0aGlzLmN0eC5jcmVhdGVCaXF1YWRGaWx0ZXIoKTtcbiAgICBmaWx0ZXIudHlwZSA9ICdsb3dwYXNzJztcbiAgICBmaWx0ZXIuZnJlcXVlbmN5LnNldFZhbHVlQXRUaW1lKDk1MCwgdGltZSk7XG5cbiAgICBjb25zdCBnYWluID0gdGhpcy5jdHguY3JlYXRlR2FpbigpO1xuICAgIGdhaW4uZ2Fpbi5zZXRWYWx1ZUF0VGltZSgwLjAwMSwgdGltZSk7XG4gICAgZ2Fpbi5nYWluLmxpbmVhclJhbXBUb1ZhbHVlQXRUaW1lKDAuMDU1LCB0aW1lICsgMC4yOCk7XG4gICAgZ2Fpbi5nYWluLmV4cG9uZW50aWFsUmFtcFRvVmFsdWVBdFRpbWUoMC4wMDEsIHRpbWUgKyBkdXIpO1xuXG4gICAgb3NjLmNvbm5lY3QoZmlsdGVyKTtcbiAgICBmaWx0ZXIuY29ubmVjdChnYWluKTtcbiAgICBnYWluLmNvbm5lY3QodGhpcy5tdXNpY0dhaW4pO1xuICAgIG9zYy5zdGFydCh0aW1lKTtcbiAgICBvc2Muc3RvcCh0aW1lICsgZHVyICsgMC4wNSk7XG4gIH1cblxuICAvLyAtLS0gUmV0cm8gVmVjdG9yIFNvdW5kIEVmZmVjdHMgLS0tXG5cbiAgcHVibGljIHBsYXlUdXJuKCk6IHZvaWQge1xuICAgIGlmICghdGhpcy5jdHggfHwgIXRoaXMuc2Z4R2FpbiB8fCB0aGlzLm11dGVkKSByZXR1cm47XG4gICAgY29uc3Qgbm93ID0gdGhpcy5jdHguY3VycmVudFRpbWU7XG4gICAgY29uc3Qgb3NjID0gdGhpcy5jdHguY3JlYXRlT3NjaWxsYXRvcigpO1xuICAgIGNvbnN0IGdhaW4gPSB0aGlzLmN0eC5jcmVhdGVHYWluKCk7XG4gICAgb3NjLnR5cGUgPSAndHJpYW5nbGUnO1xuICAgIG9zYy5mcmVxdWVuY3kuc2V0VmFsdWVBdFRpbWUoNTIwLCBub3cpO1xuICAgIG9zYy5mcmVxdWVuY3kuZXhwb25lbnRpYWxSYW1wVG9WYWx1ZUF0VGltZSg3ODAsIG5vdyArIDAuMDMyKTtcbiAgICBnYWluLmdhaW4uc2V0VmFsdWVBdFRpbWUoMC4xMSwgbm93KTtcbiAgICBnYWluLmdhaW4uZXhwb25lbnRpYWxSYW1wVG9WYWx1ZUF0VGltZSgwLjAwMSwgbm93ICsgMC4wMzgpO1xuICAgIG9zYy5jb25uZWN0KGdhaW4pO1xuICAgIGdhaW4uY29ubmVjdCh0aGlzLnNmeEdhaW4pO1xuICAgIG9zYy5zdGFydChub3cpO1xuICAgIG9zYy5zdG9wKG5vdyArIDAuMDQ1KTtcbiAgfVxuXG4gIHB1YmxpYyBwbGF5UGlja3VwKGNvbWJvOiBudW1iZXIsIGlzQm9udXM6IGJvb2xlYW4pOiB2b2lkIHtcbiAgICBpZiAoIXRoaXMuY3R4IHx8ICF0aGlzLnNmeEdhaW4gfHwgdGhpcy5tdXRlZCkgcmV0dXJuO1xuICAgIGNvbnN0IG5vdyA9IHRoaXMuY3R4LmN1cnJlbnRUaW1lO1xuICAgIGNvbnN0IGJhc2VNaWRpID0gNjQgKyBNYXRoLm1pbigxMiwgKGNvbWJvIC0gMSkgKiAyKTtcbiAgICBjb25zdCBub3RlcyA9IGlzQm9udXMgPyBbMCwgNCwgNywgMTIsIDE2XSA6IFswLCA3LCAxMl07XG5cbiAgICBub3Rlcy5mb3JFYWNoKChpbnRlcnZhbCwgaWR4KSA9PiB7XG4gICAgICBpZiAoIXRoaXMuY3R4IHx8ICF0aGlzLnNmeEdhaW4pIHJldHVybjtcbiAgICAgIGNvbnN0IHQgPSBub3cgKyBpZHggKiAwLjA0MjtcbiAgICAgIGNvbnN0IG9zYyA9IHRoaXMuY3R4LmNyZWF0ZU9zY2lsbGF0b3IoKTtcbiAgICAgIGNvbnN0IGdhaW4gPSB0aGlzLmN0eC5jcmVhdGVHYWluKCk7XG4gICAgICBvc2MudHlwZSA9IGlzQm9udXMgPyAnc2F3dG9vdGgnIDogJ3NxdWFyZSc7XG4gICAgICBvc2MuZnJlcXVlbmN5LnNldFZhbHVlQXRUaW1lKG1pZGlUb0h6KGJhc2VNaWRpICsgaW50ZXJ2YWwpLCB0KTtcblxuICAgICAgZ2Fpbi5nYWluLnNldFZhbHVlQXRUaW1lKDAuMDAxLCB0KTtcbiAgICAgIGdhaW4uZ2Fpbi5saW5lYXJSYW1wVG9WYWx1ZUF0VGltZShpc0JvbnVzID8gMC4xNiA6IDAuMTQsIHQgKyAwLjAwNik7XG4gICAgICBnYWluLmdhaW4uZXhwb25lbnRpYWxSYW1wVG9WYWx1ZUF0VGltZSgwLjAwMSwgdCArIDAuMTQpO1xuXG4gICAgICBvc2MuY29ubmVjdChnYWluKTtcbiAgICAgIGdhaW4uY29ubmVjdCh0aGlzLnNmeEdhaW4pO1xuICAgICAgb3NjLnN0YXJ0KHQpO1xuICAgICAgb3NjLnN0b3AodCArIDAuMTYpO1xuICAgIH0pO1xuICB9XG5cbiAgcHVibGljIHBsYXlOZWFyTWlzcygpOiB2b2lkIHtcbiAgICBpZiAoIXRoaXMuY3R4IHx8ICF0aGlzLnNmeEdhaW4gfHwgdGhpcy5tdXRlZCkgcmV0dXJuO1xuICAgIGNvbnN0IG5vdyA9IHRoaXMuY3R4LmN1cnJlbnRUaW1lO1xuICAgIGNvbnN0IG9zYyA9IHRoaXMuY3R4LmNyZWF0ZU9zY2lsbGF0b3IoKTtcbiAgICBjb25zdCBnYWluID0gdGhpcy5jdHguY3JlYXRlR2FpbigpO1xuICAgIG9zYy50eXBlID0gJ3Nhd3Rvb3RoJztcbiAgICBvc2MuZnJlcXVlbmN5LnNldFZhbHVlQXRUaW1lKDExODAsIG5vdyk7XG4gICAgb3NjLmZyZXF1ZW5jeS5leHBvbmVudGlhbFJhbXBUb1ZhbHVlQXRUaW1lKDM0MCwgbm93ICsgMC4wOSk7XG4gICAgZ2Fpbi5nYWluLnNldFZhbHVlQXRUaW1lKDAuMTIsIG5vdyk7XG4gICAgZ2Fpbi5nYWluLmV4cG9uZW50aWFsUmFtcFRvVmFsdWVBdFRpbWUoMC4wMDEsIG5vdyArIDAuMSk7XG4gICAgb3NjLmNvbm5lY3QoZ2Fpbik7XG4gICAgZ2Fpbi5jb25uZWN0KHRoaXMuc2Z4R2Fpbik7XG4gICAgb3NjLnN0YXJ0KG5vdyk7XG4gICAgb3NjLnN0b3Aobm93ICsgMC4xMSk7XG4gIH1cblxuICBwdWJsaWMgcGxheUJhcnJpZXJTcGF3bigpOiB2b2lkIHtcbiAgICBpZiAoIXRoaXMuY3R4IHx8ICF0aGlzLnNmeEdhaW4gfHwgdGhpcy5tdXRlZCkgcmV0dXJuO1xuICAgIGNvbnN0IG5vdyA9IHRoaXMuY3R4LmN1cnJlbnRUaW1lO1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgMjsgaSsrKSB7XG4gICAgICBjb25zdCB0ID0gbm93ICsgaSAqIDAuMDg1O1xuICAgICAgY29uc3Qgb3NjID0gdGhpcy5jdHguY3JlYXRlT3NjaWxsYXRvcigpO1xuICAgICAgY29uc3QgZ2FpbiA9IHRoaXMuY3R4LmNyZWF0ZUdhaW4oKTtcbiAgICAgIG9zYy50eXBlID0gJ3NxdWFyZSc7XG4gICAgICBvc2MuZnJlcXVlbmN5LnNldFZhbHVlQXRUaW1lKDMyMCAtIGkgKiA0MCwgdCk7XG4gICAgICBnYWluLmdhaW4uc2V0VmFsdWVBdFRpbWUoMC4wOSwgdCk7XG4gICAgICBnYWluLmdhaW4uZXhwb25lbnRpYWxSYW1wVG9WYWx1ZUF0VGltZSgwLjAwMSwgdCArIDAuMDYpO1xuICAgICAgb3NjLmNvbm5lY3QoZ2Fpbik7XG4gICAgICBnYWluLmNvbm5lY3QodGhpcy5zZnhHYWluKTtcbiAgICAgIG9zYy5zdGFydCh0KTtcbiAgICAgIG9zYy5zdG9wKHQgKyAwLjA3KTtcbiAgICB9XG4gIH1cblxuICBwdWJsaWMgcGxheUxldmVsVXAoKTogdm9pZCB7XG4gICAgaWYgKCF0aGlzLmN0eCB8fCAhdGhpcy5zZnhHYWluIHx8IHRoaXMubXV0ZWQpIHJldHVybjtcbiAgICBjb25zdCBub3cgPSB0aGlzLmN0eC5jdXJyZW50VGltZTtcbiAgICBjb25zdCBub3RlcyA9IFs2MCwgNjMsIDY3LCA3MiwgNzVdO1xuICAgIG5vdGVzLmZvckVhY2goKG0sIGkpID0+IHtcbiAgICAgIGlmICghdGhpcy5jdHggfHwgIXRoaXMuc2Z4R2FpbikgcmV0dXJuO1xuICAgICAgY29uc3QgdCA9IG5vdyArIGkgKiAwLjA1O1xuICAgICAgY29uc3Qgb3NjID0gdGhpcy5jdHguY3JlYXRlT3NjaWxsYXRvcigpO1xuICAgICAgY29uc3QgZ2FpbiA9IHRoaXMuY3R4LmNyZWF0ZUdhaW4oKTtcbiAgICAgIG9zYy50eXBlID0gJ3RyaWFuZ2xlJztcbiAgICAgIG9zYy5mcmVxdWVuY3kuc2V0VmFsdWVBdFRpbWUobWlkaVRvSHoobSksIHQpO1xuICAgICAgZ2Fpbi5nYWluLnNldFZhbHVlQXRUaW1lKDAuMTgsIHQpO1xuICAgICAgZ2Fpbi5nYWluLmV4cG9uZW50aWFsUmFtcFRvVmFsdWVBdFRpbWUoMC4wMDEsIHQgKyAwLjIyKTtcbiAgICAgIG9zYy5jb25uZWN0KGdhaW4pO1xuICAgICAgZ2Fpbi5jb25uZWN0KHRoaXMuc2Z4R2Fpbik7XG4gICAgICBvc2Muc3RhcnQodCk7XG4gICAgICBvc2Muc3RvcCh0ICsgMC4yNCk7XG4gICAgfSk7XG4gIH1cblxuICBwdWJsaWMgcGxheUNsaWNrKCk6IHZvaWQge1xuICAgIGlmICghdGhpcy5jdHggfHwgIXRoaXMuc2Z4R2FpbiB8fCB0aGlzLm11dGVkKSByZXR1cm47XG4gICAgY29uc3Qgbm93ID0gdGhpcy5jdHguY3VycmVudFRpbWU7XG4gICAgY29uc3Qgb3NjID0gdGhpcy5jdHguY3JlYXRlT3NjaWxsYXRvcigpO1xuICAgIGNvbnN0IGdhaW4gPSB0aGlzLmN0eC5jcmVhdGVHYWluKCk7XG4gICAgb3NjLnR5cGUgPSAnc2luZSc7XG4gICAgb3NjLmZyZXF1ZW5jeS5zZXRWYWx1ZUF0VGltZSg4ODAsIG5vdyk7XG4gICAgb3NjLmZyZXF1ZW5jeS5leHBvbmVudGlhbFJhbXBUb1ZhbHVlQXRUaW1lKDEzMjAsIG5vdyArIDAuMDQpO1xuICAgIGdhaW4uZ2Fpbi5zZXRWYWx1ZUF0VGltZSgwLjE1LCBub3cpO1xuICAgIGdhaW4uZ2Fpbi5leHBvbmVudGlhbFJhbXBUb1ZhbHVlQXRUaW1lKDAuMDAxLCBub3cgKyAwLjA1NSk7XG4gICAgb3NjLmNvbm5lY3QoZ2Fpbik7XG4gICAgZ2Fpbi5jb25uZWN0KHRoaXMuc2Z4R2Fpbik7XG4gICAgb3NjLnN0YXJ0KG5vdyk7XG4gICAgb3NjLnN0b3Aobm93ICsgMC4wNik7XG4gIH1cblxuICBwdWJsaWMgcGxheUV4cGxvc2lvbigpOiB2b2lkIHtcbiAgICBpZiAoIXRoaXMuY3R4IHx8ICF0aGlzLnNmeEdhaW4gfHwgdGhpcy5tdXRlZCkgcmV0dXJuO1xuICAgIGNvbnN0IG5vdyA9IHRoaXMuY3R4LmN1cnJlbnRUaW1lO1xuXG4gICAgLy8gMS4gU3ViIGRyb3BcbiAgICBjb25zdCBzdWIgPSB0aGlzLmN0eC5jcmVhdGVPc2NpbGxhdG9yKCk7XG4gICAgY29uc3Qgc3ViR2FpbiA9IHRoaXMuY3R4LmNyZWF0ZUdhaW4oKTtcbiAgICBzdWIudHlwZSA9ICdzYXd0b290aCc7XG4gICAgc3ViLmZyZXF1ZW5jeS5zZXRWYWx1ZUF0VGltZSgyMjAsIG5vdyk7XG4gICAgc3ViLmZyZXF1ZW5jeS5leHBvbmVudGlhbFJhbXBUb1ZhbHVlQXRUaW1lKDM0LCBub3cgKyAwLjU1KTtcbiAgICBzdWJHYWluLmdhaW4uc2V0VmFsdWVBdFRpbWUoMC4zNiwgbm93KTtcbiAgICBzdWJHYWluLmdhaW4uZXhwb25lbnRpYWxSYW1wVG9WYWx1ZUF0VGltZSgwLjAwMSwgbm93ICsgMC42KTtcbiAgICBzdWIuY29ubmVjdChzdWJHYWluKTtcbiAgICBzdWJHYWluLmNvbm5lY3QodGhpcy5zZnhHYWluKTtcbiAgICBzdWIuc3RhcnQobm93KTtcbiAgICBzdWIuc3RvcChub3cgKyAwLjYyKTtcblxuICAgIC8vIDIuIFZlY3RvciBzaGF0dGVyIG5vaXNlIGJ1cnN0XG4gICAgaWYgKHRoaXMubm9pc2VCdWZmZXIpIHtcbiAgICAgIGNvbnN0IG5vaXNlID0gdGhpcy5jdHguY3JlYXRlQnVmZmVyU291cmNlKCk7XG4gICAgICBub2lzZS5idWZmZXIgPSB0aGlzLm5vaXNlQnVmZmVyO1xuICAgICAgY29uc3QgZmlsdGVyID0gdGhpcy5jdHguY3JlYXRlQmlxdWFkRmlsdGVyKCk7XG4gICAgICBmaWx0ZXIudHlwZSA9ICdsb3dwYXNzJztcbiAgICAgIGZpbHRlci5mcmVxdWVuY3kuc2V0VmFsdWVBdFRpbWUoNDIwMCwgbm93KTtcbiAgICAgIGZpbHRlci5mcmVxdWVuY3kuZXhwb25lbnRpYWxSYW1wVG9WYWx1ZUF0VGltZSgxODAsIG5vdyArIDAuNTgpO1xuXG4gICAgICBjb25zdCBuR2FpbiA9IHRoaXMuY3R4LmNyZWF0ZUdhaW4oKTtcbiAgICAgIG5HYWluLmdhaW4uc2V0VmFsdWVBdFRpbWUoMC40Miwgbm93KTtcbiAgICAgIG5HYWluLmdhaW4uZXhwb25lbnRpYWxSYW1wVG9WYWx1ZUF0VGltZSgwLjAwMSwgbm93ICsgMC42KTtcblxuICAgICAgbm9pc2UuY29ubmVjdChmaWx0ZXIpO1xuICAgICAgZmlsdGVyLmNvbm5lY3QobkdhaW4pO1xuICAgICAgbkdhaW4uY29ubmVjdCh0aGlzLnNmeEdhaW4pO1xuICAgICAgbm9pc2Uuc3RhcnQobm93KTtcbiAgICAgIG5vaXNlLnN0b3Aobm93ICsgMC42Mik7XG4gICAgfVxuXG4gICAgLy8gMy4gRGVzY2VuZGluZyByZXRybyBwb3dlci1kb3duIHN3ZWVwXG4gICAgY29uc3QgZG93biA9IHRoaXMuY3R4LmNyZWF0ZU9zY2lsbGF0b3IoKTtcbiAgICBjb25zdCBkR2FpbiA9IHRoaXMuY3R4LmNyZWF0ZUdhaW4oKTtcbiAgICBkb3duLnR5cGUgPSAnc3F1YXJlJztcbiAgICBkb3duLmZyZXF1ZW5jeS5zZXRWYWx1ZUF0VGltZSg2NDAsIG5vdyArIDAuMDgpO1xuICAgIGRvd24uZnJlcXVlbmN5LmV4cG9uZW50aWFsUmFtcFRvVmFsdWVBdFRpbWUoODAsIG5vdyArIDAuNTIpO1xuICAgIGRHYWluLmdhaW4uc2V0VmFsdWVBdFRpbWUoMC4xNCwgbm93ICsgMC4wOCk7XG4gICAgZEdhaW4uZ2Fpbi5leHBvbmVudGlhbFJhbXBUb1ZhbHVlQXRUaW1lKDAuMDAxLCBub3cgKyAwLjU1KTtcbiAgICBkb3duLmNvbm5lY3QoZEdhaW4pO1xuICAgIGRHYWluLmNvbm5lY3QodGhpcy5zZnhHYWluKTtcbiAgICBkb3duLnN0YXJ0KG5vdyArIDAuMDgpO1xuICAgIGRvd24uc3RvcChub3cgKyAwLjU4KTtcbiAgfVxufVxuIiwgImNvbnN0IEhJR0hfU0NPUkVfS0VZID0gJ25lb25fc2VycGVudF9oaWdoX3Njb3JlJztcbmNvbnN0IE1VVEVfS0VZID0gJ25lb25fc2VycGVudF9tdXRlZCc7XG5jb25zdCBtZW1vcnlGYWxsYmFjayA9IG5ldyBNYXA8c3RyaW5nLCB1bmtub3duPigpO1xuXG5mdW5jdGlvbiByZWFkRmFsbGJhY2s8VD4oa2V5OiBzdHJpbmcsIGRlZmF1bHRWYWx1ZTogVCk6IFQge1xuICBpZiAobWVtb3J5RmFsbGJhY2suaGFzKGtleSkpIHtcbiAgICByZXR1cm4gbWVtb3J5RmFsbGJhY2suZ2V0KGtleSkgYXMgVDtcbiAgfVxuICB0cnkge1xuICAgIGNvbnN0IHJhdyA9IHdpbmRvdy5sb2NhbFN0b3JhZ2UuZ2V0SXRlbShrZXkpO1xuICAgIGlmIChyYXcgIT09IG51bGwpIHtcbiAgICAgIHJldHVybiBKU09OLnBhcnNlKHJhdykgYXMgVDtcbiAgICB9XG4gIH0gY2F0Y2gge1xuICAgIC8vIElnbm9yZSBTZWN1cml0eUVycm9yIGluc2lkZSBzYW5kYm94ZWQgaWZyYW1lc1xuICB9XG4gIHJldHVybiBkZWZhdWx0VmFsdWU7XG59XG5cbmZ1bmN0aW9uIHdyaXRlRmFsbGJhY2s8VD4oa2V5OiBzdHJpbmcsIHZhbHVlOiBUKTogdm9pZCB7XG4gIG1lbW9yeUZhbGxiYWNrLnNldChrZXksIHZhbHVlKTtcbiAgdHJ5IHtcbiAgICB3aW5kb3cubG9jYWxTdG9yYWdlLnNldEl0ZW0oa2V5LCBKU09OLnN0cmluZ2lmeSh2YWx1ZSkpO1xuICB9IGNhdGNoIHtcbiAgICAvLyBJZ25vcmUgU2VjdXJpdHlFcnJvciBpbnNpZGUgc2FuZGJveGVkIGlmcmFtZXNcbiAgfVxufVxuXG5leHBvcnQgYXN5bmMgZnVuY3Rpb24gbG9hZEhpZ2hTY29yZSgpOiBQcm9taXNlPG51bWJlcj4ge1xuICBjb25zdCBzdG9yYWdlID0gd2luZG93LnBpbGxvd2ZvcnQ/LnN0b3JhZ2U7XG4gIGlmIChzdG9yYWdlKSB7XG4gICAgdHJ5IHtcbiAgICAgIGNvbnN0IHZhbCA9IGF3YWl0IFByb21pc2UucmFjZShbXG4gICAgICAgIHN0b3JhZ2UuZ2V0PG51bWJlcj4oSElHSF9TQ09SRV9LRVksIDApLFxuICAgICAgICBuZXcgUHJvbWlzZTxudW1iZXI+KChyZXNvbHZlKSA9PiBzZXRUaW1lb3V0KCgpID0+IHJlc29sdmUoMCksIDYwMCkpLFxuICAgICAgXSk7XG4gICAgICByZXR1cm4gdHlwZW9mIHZhbCA9PT0gJ251bWJlcicgJiYgTnVtYmVyLmlzRmluaXRlKHZhbCkgJiYgdmFsID49IDAgPyBNYXRoLmZsb29yKHZhbCkgOiAwO1xuICAgIH0gY2F0Y2gge1xuICAgICAgcmV0dXJuIHJlYWRGYWxsYmFjayhISUdIX1NDT1JFX0tFWSwgMCk7XG4gICAgfVxuICB9XG4gIGNvbnN0IGxvY2FsID0gcmVhZEZhbGxiYWNrKEhJR0hfU0NPUkVfS0VZLCAwKTtcbiAgcmV0dXJuIHR5cGVvZiBsb2NhbCA9PT0gJ251bWJlcicgJiYgTnVtYmVyLmlzRmluaXRlKGxvY2FsKSAmJiBsb2NhbCA+PSAwID8gTWF0aC5mbG9vcihsb2NhbCkgOiAwO1xufVxuXG5leHBvcnQgYXN5bmMgZnVuY3Rpb24gc2F2ZUhpZ2hTY29yZShzY29yZTogbnVtYmVyKTogUHJvbWlzZTx2b2lkPiB7XG4gIGNvbnN0IGNsZWFuID0gTWF0aC5tYXgoMCwgTWF0aC5mbG9vcihzY29yZSkpO1xuICB3cml0ZUZhbGxiYWNrKEhJR0hfU0NPUkVfS0VZLCBjbGVhbik7XG4gIGNvbnN0IHN0b3JhZ2UgPSB3aW5kb3cucGlsbG93Zm9ydD8uc3RvcmFnZTtcbiAgaWYgKHN0b3JhZ2UpIHtcbiAgICB0cnkge1xuICAgICAgYXdhaXQgc3RvcmFnZS5zZXQoSElHSF9TQ09SRV9LRVksIGNsZWFuKTtcbiAgICB9IGNhdGNoIHtcbiAgICAgIC8vIElnbm9yZSB0cmFuc2llbnQgc3RvcmFnZSBlcnJvcnNcbiAgICB9XG4gIH1cbn1cblxuZXhwb3J0IGFzeW5jIGZ1bmN0aW9uIGxvYWRNdXRlZFByZWYoKTogUHJvbWlzZTxib29sZWFuPiB7XG4gIGNvbnN0IHN0b3JhZ2UgPSB3aW5kb3cucGlsbG93Zm9ydD8uc3RvcmFnZTtcbiAgaWYgKHN0b3JhZ2UpIHtcbiAgICB0cnkge1xuICAgICAgY29uc3QgdmFsID0gYXdhaXQgUHJvbWlzZS5yYWNlKFtcbiAgICAgICAgc3RvcmFnZS5nZXQ8Ym9vbGVhbj4oTVVURV9LRVksIGZhbHNlKSxcbiAgICAgICAgbmV3IFByb21pc2U8Ym9vbGVhbj4oKHJlc29sdmUpID0+IHNldFRpbWVvdXQoKCkgPT4gcmVzb2x2ZShmYWxzZSksIDQwMCkpLFxuICAgICAgXSk7XG4gICAgICByZXR1cm4gQm9vbGVhbih2YWwpO1xuICAgIH0gY2F0Y2gge1xuICAgICAgcmV0dXJuIEJvb2xlYW4ocmVhZEZhbGxiYWNrKE1VVEVfS0VZLCBmYWxzZSkpO1xuICAgIH1cbiAgfVxuICByZXR1cm4gQm9vbGVhbihyZWFkRmFsbGJhY2soTVVURV9LRVksIGZhbHNlKSk7XG59XG5cbmV4cG9ydCBhc3luYyBmdW5jdGlvbiBzYXZlTXV0ZWRQcmVmKG11dGVkOiBib29sZWFuKTogUHJvbWlzZTx2b2lkPiB7XG4gIHdyaXRlRmFsbGJhY2soTVVURV9LRVksIEJvb2xlYW4obXV0ZWQpKTtcbiAgY29uc3Qgc3RvcmFnZSA9IHdpbmRvdy5waWxsb3dmb3J0Py5zdG9yYWdlO1xuICBpZiAoc3RvcmFnZSkge1xuICAgIHRyeSB7XG4gICAgICBhd2FpdCBzdG9yYWdlLnNldChNVVRFX0tFWSwgQm9vbGVhbihtdXRlZCkpO1xuICAgIH0gY2F0Y2gge1xuICAgICAgLy8gSWdub3JlIHRyYW5zaWVudCBzdG9yYWdlIGVycm9yc1xuICAgIH1cbiAgfVxufVxuXG5leHBvcnQgZnVuY3Rpb24gcmVnaXN0ZXJBdXRvU2F2ZShnZXRIaWdoU2NvcmU6ICgpID0+IG51bWJlcik6ICgpID0+IHZvaWQge1xuICBjb25zdCBzdG9yYWdlID0gd2luZG93LnBpbGxvd2ZvcnQ/LnN0b3JhZ2U7XG4gIGlmICghc3RvcmFnZT8ub25BdXRvU2F2ZSkge1xuICAgIHJldHVybiAoKSA9PiB7fTtcbiAgfVxuICByZXR1cm4gc3RvcmFnZS5vbkF1dG9TYXZlKFxuICAgICgpID0+ICh7XG4gICAgICBbSElHSF9TQ09SRV9LRVldOiBNYXRoLm1heCgwLCBNYXRoLmZsb29yKGdldEhpZ2hTY29yZSgpKSksXG4gICAgfSksXG4gICAgeyBpbnRlcnZhbE1zOiAxMDAwMCB9XG4gICk7XG59XG5cbmV4cG9ydCBmdW5jdGlvbiBzZXRUb3VjaEdhbWVwYWQoYWN0aXZlOiBib29sZWFuKTogdm9pZCB7XG4gIHRyeSB7XG4gICAgaWYgKGFjdGl2ZSkge1xuICAgICAgd2luZG93LnBpbGxvd2ZvcnQ/LmdhbWVwYWQ/LnNldENvbnRyb2xzKHsgZHBhZDogJ2Fycm93cycgfSk7XG4gICAgfSBlbHNlIHtcbiAgICAgIHdpbmRvdy5waWxsb3dmb3J0Py5nYW1lcGFkPy5zZXRDb250cm9scyhudWxsKTtcbiAgICB9XG4gIH0gY2F0Y2gge1xuICAgIC8vIElnbm9yZSBpZiB0b3VjaC1nYW1lcGFkIHNjcmlwdCBpcyBhYnNlbnRcbiAgfVxufVxuIiwgImltcG9ydCB7IFN5bnRoQXVkaW8gfSBmcm9tICcuL2F1ZGlvJztcbmltcG9ydCB7XG4gIGxvYWRIaWdoU2NvcmUsXG4gIGxvYWRNdXRlZFByZWYsXG4gIHJlZ2lzdGVyQXV0b1NhdmUsXG4gIHNhdmVIaWdoU2NvcmUsXG4gIHNhdmVNdXRlZFByZWYsXG4gIHNldFRvdWNoR2FtZXBhZCxcbn0gZnJvbSAnLi9wbGF0Zm9ybSc7XG5pbXBvcnQge1xuICBEaXIsXG4gIEVuZXJneU5vZGUsXG4gIEZsb2F0aW5nQ2FsbG91dCxcbiAgR2FtZUhhbmRsZSxcbiAgR2FtZVN0YXRlU25hcHNob3QsXG4gIEdyaWRQb3MsXG4gIE1vdmluZ0JhcnJpZXIsXG4gIFNjcmVlblN0YXRlLFxuICBTaG9ja3dhdmUsXG4gIFR1bm5lbFB1bHNlLFxuICBWZWN0b3JQYXJ0aWNsZSxcbn0gZnJvbSAnLi90eXBlcyc7XG5cbmNvbnN0IEdSSURfQ09MUyA9IDI0O1xuY29uc3QgR1JJRF9ST1dTID0gMTg7XG5cbmNvbnN0IENPTE9SX0JHID0gJyMwNTA1MTAnO1xuY29uc3QgQ09MT1JfQ1lBTiA9ICcjMDBmNWZmJztcbmNvbnN0IENPTE9SX01BR0VOVEEgPSAnI2ZmMmJkNic7XG5jb25zdCBDT0xPUl9WSU9MRVQgPSAnIzlkNGVkZCc7XG5jb25zdCBDT0xPUl9BTUJFUiA9ICcjZmZiZTBiJztcbmNvbnN0IENPTE9SX0NSSU1TT04gPSAnI2ZmMmE2ZCc7XG5jb25zdCBDT0xPUl9XSElURSA9ICcjZjRmYmZmJztcblxuaW50ZXJmYWNlIExheW91dFJlY3Qge1xuICB4OiBudW1iZXI7XG4gIHk6IG51bWJlcjtcbiAgdzogbnVtYmVyO1xuICBoOiBudW1iZXI7XG59XG5cbmludGVyZmFjZSBCdXR0b25IaXRCb3ggZXh0ZW5kcyBMYXlvdXRSZWN0IHtcbiAgaWQ6ICdzdGFydCcgfCAncmVzdGFydCcgfCAnbXV0ZScgfCAncGF1c2UnO1xufVxuXG5mdW5jdGlvbiBvcHBvc2l0ZURpcihhOiBEaXIsIGI6IERpcik6IGJvb2xlYW4ge1xuICByZXR1cm4gKFxuICAgIChhID09PSAnVVAnICYmIGIgPT09ICdET1dOJykgfHxcbiAgICAoYSA9PT0gJ0RPV04nICYmIGIgPT09ICdVUCcpIHx8XG4gICAgKGEgPT09ICdMRUZUJyAmJiBiID09PSAnUklHSFQnKSB8fFxuICAgIChhID09PSAnUklHSFQnICYmIGIgPT09ICdMRUZUJylcbiAgKTtcbn1cblxuZnVuY3Rpb24gZGlyRGVsdGEoZGlyOiBEaXIpOiBHcmlkUG9zIHtcbiAgc3dpdGNoIChkaXIpIHtcbiAgICBjYXNlICdVUCc6XG4gICAgICByZXR1cm4geyB4OiAwLCB5OiAtMSB9O1xuICAgIGNhc2UgJ0RPV04nOlxuICAgICAgcmV0dXJuIHsgeDogMCwgeTogMSB9O1xuICAgIGNhc2UgJ0xFRlQnOlxuICAgICAgcmV0dXJuIHsgeDogLTEsIHk6IDAgfTtcbiAgICBjYXNlICdSSUdIVCc6XG4gICAgICByZXR1cm4geyB4OiAxLCB5OiAwIH07XG4gIH1cbn1cblxuZnVuY3Rpb24gbGVycChhOiBudW1iZXIsIGI6IG51bWJlciwgdDogbnVtYmVyKTogbnVtYmVyIHtcbiAgcmV0dXJuIGEgKyAoYiAtIGEpICogdDtcbn1cblxuZXhwb3J0IGNsYXNzIE5lb25TZXJwZW50R2FtZSB7XG4gIHByaXZhdGUgY2FudmFzOiBIVE1MQ2FudmFzRWxlbWVudDtcbiAgcHJpdmF0ZSBjdHg6IENhbnZhc1JlbmRlcmluZ0NvbnRleHQyRDtcbiAgcHJpdmF0ZSBhdWRpbyA9IG5ldyBTeW50aEF1ZGlvKCk7XG5cbiAgcHJpdmF0ZSB2aWV3VyA9IDEyODA7XG4gIHByaXZhdGUgdmlld0ggPSA3MjA7XG4gIHByaXZhdGUgZHByID0gMTtcbiAgcHJpdmF0ZSBjZWxsU2l6ZSA9IDMyO1xuICBwcml2YXRlIGJvYXJkUmVjdDogTGF5b3V0UmVjdCA9IHsgeDogMCwgeTogMCwgdzogNzY4LCBoOiA1NzYgfTtcbiAgcHJpdmF0ZSB0b3BIdWRIID0gNjQ7XG4gIHByaXZhdGUgaXNDb21wYWN0ID0gZmFsc2U7XG5cbiAgcHJpdmF0ZSBidXR0b25zOiBCdXR0b25IaXRCb3hbXSA9IFtdO1xuICBwcml2YXRlIGhvdmVyQnV0dG9uSWQ6IHN0cmluZyB8IG51bGwgPSBudWxsO1xuXG4gIHByaXZhdGUgc2NyZWVuOiBTY3JlZW5TdGF0ZSA9ICd0aXRsZSc7XG4gIHByaXZhdGUgcGF1c2VkID0gZmFsc2U7XG4gIHByaXZhdGUgc2NvcmUgPSAwO1xuICBwcml2YXRlIGhpZ2hTY29yZSA9IDA7XG4gIHByaXZhdGUgaXNOZXdIaWdoU2NvcmUgPSBmYWxzZTtcbiAgcHJpdmF0ZSBsZXZlbCA9IDE7XG4gIHByaXZhdGUgbm9kZXNDb2xsZWN0ZWQgPSAwO1xuICBwcml2YXRlIGNvbWJvID0gMTtcbiAgcHJpdmF0ZSBjb21ib1RpbWVyID0gMDtcbiAgcHJpdmF0ZSBiZXN0TGVuZ3RoID0gNDtcblxuICAvLyBTZXJwZW50IHN0YXRlXG4gIHByaXZhdGUgc25ha2U6IEdyaWRQb3NbXSA9IFtdO1xuICBwcml2YXRlIHByZXZTbmFrZTogR3JpZFBvc1tdID0gW107XG4gIHByaXZhdGUgZGlyOiBEaXIgPSAnUklHSFQnO1xuICBwcml2YXRlIGlucHV0UXVldWU6IERpcltdID0gW107XG4gIHByaXZhdGUgcGVuZGluZ0dyb3d0aCA9IDA7XG4gIHByaXZhdGUgc3RlcEFjY3VtdWxhdG9yID0gMDtcbiAgcHJpdmF0ZSBzdGVwSW50ZXJ2YWwgPSAwLjEzNTtcbiAgcHJpdmF0ZSBlYXRXYXZlczogbnVtYmVyW10gPSBbXTtcblxuICAvLyBUaXRsZSBhdHRyYWN0IG1vZGUgc2VycGVudFxuICBwcml2YXRlIGRlbW9TbmFrZTogR3JpZFBvc1tdID0gW107XG4gIHByaXZhdGUgZGVtb1ByZXZTbmFrZTogR3JpZFBvc1tdID0gW107XG4gIHByaXZhdGUgZGVtb0RpcjogRGlyID0gJ1JJR0hUJztcbiAgcHJpdmF0ZSBkZW1vU3RlcFRpbWVyID0gMDtcbiAgcHJpdmF0ZSBkZW1vVGFyZ2V0OiBHcmlkUG9zID0geyB4OiAxOCwgeTogOSB9O1xuXG4gIC8vIFdvcmxkIGl0ZW1zICYgaGF6YXJkc1xuICBwcml2YXRlIG5vZGVzOiBFbmVyZ3lOb2RlW10gPSBbXTtcbiAgcHJpdmF0ZSBiYXJyaWVyczogTW92aW5nQmFycmllcltdID0gW107XG4gIHByaXZhdGUgbmV4dEJhcnJpZXJJZCA9IDE7XG4gIHByaXZhdGUgbmVhck1pc3NDb29sZG93bnMgPSBuZXcgTWFwPG51bWJlciwgbnVtYmVyPigpO1xuXG4gIC8vIFZpc3VhbCBGWFxuICBwcml2YXRlIHRpbWUgPSAwO1xuICBwcml2YXRlIGhpdFN0b3BUaW1lciA9IDA7XG4gIHByaXZhdGUgc2hha2VUaW1lciA9IDA7XG4gIHByaXZhdGUgc2hha2VJbnRlbnNpdHkgPSAwO1xuICBwcml2YXRlIGJvcmRlckZsYXNoID0gMDtcbiAgcHJpdmF0ZSBib3JkZXJGbGFzaENvbG9yID0gQ09MT1JfQ1lBTjtcbiAgcHJpdmF0ZSBnYW1lT3ZlclJldmVhbFRpbWVyID0gMDtcbiAgcHJpdmF0ZSBsZXZlbEJhbm5lclRpbWVyID0gMDtcbiAgcHJpdmF0ZSBsZXZlbEJhbm5lclRleHQgPSAnJztcblxuICBwcml2YXRlIHBhcnRpY2xlczogVmVjdG9yUGFydGljbGVbXSA9IFtdO1xuICBwcml2YXRlIHNob2Nrd2F2ZXM6IFNob2Nrd2F2ZVtdID0gW107XG4gIHByaXZhdGUgY2FsbG91dHM6IEZsb2F0aW5nQ2FsbG91dFtdID0gW107XG4gIHByaXZhdGUgdHVubmVsUHVsc2VzOiBUdW5uZWxQdWxzZVtdID0gW107XG5cbiAgLy8gSW5wdXQgJiBsb29wIHRyYWNraW5nXG4gIHByaXZhdGUgcmFmSWQgPSAwO1xuICBwcml2YXRlIGxhc3RGcmFtZVRpbWUgPSAwO1xuICBwcml2YXRlIHRvdWNoU3RhcnQ6IHsgeDogbnVtYmVyOyB5OiBudW1iZXIgfSB8IG51bGwgPSBudWxsO1xuICBwcml2YXRlIGdhbWVwYWRQcmV2RGlyOiBEaXIgfCBudWxsID0gbnVsbDtcbiAgcHJpdmF0ZSBnYW1lcGFkUHJldkFjdGlvbiA9IGZhbHNlO1xuICBwcml2YXRlIHVuc3ViQXV0b1NhdmU6ICgpID0+IHZvaWQgPSAoKSA9PiB7fTtcbiAgcHJpdmF0ZSBmb250c1JlYWR5ID0gZmFsc2U7XG5cbiAgcHJpdmF0ZSByZXNpemVIYW5kbGVyID0gKCkgPT4gdGhpcy51cGRhdGVMYXlvdXQoKTtcbiAgcHJpdmF0ZSBrZXlEb3duSGFuZGxlciA9IChlOiBLZXlib2FyZEV2ZW50KSA9PiB0aGlzLm9uS2V5RG93bihlKTtcbiAgcHJpdmF0ZSBwb2ludGVyRG93bkhhbmRsZXIgPSAoZTogUG9pbnRlckV2ZW50KSA9PiB0aGlzLm9uUG9pbnRlckRvd24oZSk7XG4gIHByaXZhdGUgcG9pbnRlck1vdmVIYW5kbGVyID0gKGU6IFBvaW50ZXJFdmVudCkgPT4gdGhpcy5vblBvaW50ZXJNb3ZlKGUpO1xuICBwcml2YXRlIHBvaW50ZXJVcEhhbmRsZXIgPSAoZTogUG9pbnRlckV2ZW50KSA9PiB0aGlzLm9uUG9pbnRlclVwKGUpO1xuICBwcml2YXRlIGNvbnRleHRMb3N0SGFuZGxlciA9IChlOiBFdmVudCkgPT4ge1xuICAgIGUucHJldmVudERlZmF1bHQoKTtcbiAgfTtcblxuICBjb25zdHJ1Y3RvcihjYW52YXM6IEhUTUxDYW52YXNFbGVtZW50KSB7XG4gICAgdGhpcy5jYW52YXMgPSBjYW52YXM7XG4gICAgY29uc3QgY29udGV4dCA9IGNhbnZhcy5nZXRDb250ZXh0KCcyZCcsIHsgYWxwaGE6IGZhbHNlIH0pO1xuICAgIGlmICghY29udGV4dCkge1xuICAgICAgdGhyb3cgbmV3IEVycm9yKCdDb3VsZCBub3QgaW5pdGlhbGl6ZSAyRCBjYW52YXMgY29udGV4dCcpO1xuICAgIH1cbiAgICB0aGlzLmN0eCA9IGNvbnRleHQ7XG5cbiAgICB0aGlzLmluaXREZW1vU25ha2UoKTtcbiAgICB0aGlzLnJlc2V0UnVuU3RhdGUoKTtcbiAgICB0aGlzLnNjcmVlbiA9ICd0aXRsZSc7XG4gICAgdGhpcy51cGRhdGVMYXlvdXQoKTtcbiAgICB0aGlzLmF0dGFjaEV2ZW50cygpO1xuICAgIHRoaXMucmVnaXN0ZXJEZWJ1Z0hhbmRsZSgpO1xuICAgIHZvaWQgdGhpcy5oeWRyYXRlUGVyc2lzdGVudFN0YXRlKCk7XG4gIH1cblxuICBwcml2YXRlIGFzeW5jIGh5ZHJhdGVQZXJzaXN0ZW50U3RhdGUoKTogUHJvbWlzZTx2b2lkPiB7XG4gICAgaWYgKGRvY3VtZW50LmZvbnRzICYmIGRvY3VtZW50LmZvbnRzLnJlYWR5KSB7XG4gICAgICB2b2lkIGRvY3VtZW50LmZvbnRzLnJlYWR5LnRoZW4oKCkgPT4ge1xuICAgICAgICB0aGlzLmZvbnRzUmVhZHkgPSB0cnVlO1xuICAgICAgfSk7XG4gICAgfSBlbHNlIHtcbiAgICAgIHRoaXMuZm9udHNSZWFkeSA9IHRydWU7XG4gICAgfVxuXG4gICAgY29uc3QgW3NhdmVkSGlnaCwgc2F2ZWRNdXRlZF0gPSBhd2FpdCBQcm9taXNlLmFsbChbbG9hZEhpZ2hTY29yZSgpLCBsb2FkTXV0ZWRQcmVmKCldKTtcbiAgICB0aGlzLmhpZ2hTY29yZSA9IE1hdGgubWF4KHRoaXMuaGlnaFNjb3JlLCBzYXZlZEhpZ2gpO1xuICAgIHRoaXMuYXVkaW8uc2V0TXV0ZWQoc2F2ZWRNdXRlZCk7XG4gICAgdGhpcy51bnN1YkF1dG9TYXZlID0gcmVnaXN0ZXJBdXRvU2F2ZSgoKSA9PiB0aGlzLmhpZ2hTY29yZSk7XG4gIH1cblxuICBwdWJsaWMgc3RhcnRMb29wKCk6IHZvaWQge1xuICAgIHRoaXMubGFzdEZyYW1lVGltZSA9IHBlcmZvcm1hbmNlLm5vdygpO1xuICAgIGNvbnN0IGxvb3AgPSAobm93OiBudW1iZXIpID0+IHtcbiAgICAgIGNvbnN0IGR0ID0gTWF0aC5taW4oMC4wNSwgTWF0aC5tYXgoMCwgKG5vdyAtIHRoaXMubGFzdEZyYW1lVGltZSkgLyAxMDAwKSk7XG4gICAgICB0aGlzLmxhc3RGcmFtZVRpbWUgPSBub3c7XG4gICAgICB0aGlzLnRpY2soZHQpO1xuICAgICAgdGhpcy5yZW5kZXIoKTtcbiAgICAgIHRoaXMucmFmSWQgPSByZXF1ZXN0QW5pbWF0aW9uRnJhbWUobG9vcCk7XG4gICAgfTtcbiAgICB0aGlzLnJhZklkID0gcmVxdWVzdEFuaW1hdGlvbkZyYW1lKGxvb3ApO1xuICB9XG5cbiAgcHVibGljIGRlc3Ryb3koKTogdm9pZCB7XG4gICAgY2FuY2VsQW5pbWF0aW9uRnJhbWUodGhpcy5yYWZJZCk7XG4gICAgd2luZG93LnJlbW92ZUV2ZW50TGlzdGVuZXIoJ3Jlc2l6ZScsIHRoaXMucmVzaXplSGFuZGxlcik7XG4gICAgd2luZG93LnJlbW92ZUV2ZW50TGlzdGVuZXIoJ2tleWRvd24nLCB0aGlzLmtleURvd25IYW5kbGVyKTtcbiAgICB0aGlzLmNhbnZhcy5yZW1vdmVFdmVudExpc3RlbmVyKCdwb2ludGVyZG93bicsIHRoaXMucG9pbnRlckRvd25IYW5kbGVyKTtcbiAgICB0aGlzLmNhbnZhcy5yZW1vdmVFdmVudExpc3RlbmVyKCdwb2ludGVybW92ZScsIHRoaXMucG9pbnRlck1vdmVIYW5kbGVyKTtcbiAgICB0aGlzLmNhbnZhcy5yZW1vdmVFdmVudExpc3RlbmVyKCdwb2ludGVydXAnLCB0aGlzLnBvaW50ZXJVcEhhbmRsZXIpO1xuICAgIHRoaXMuY2FudmFzLnJlbW92ZUV2ZW50TGlzdGVuZXIoJ3dlYmdsY29udGV4dGxvc3QnLCB0aGlzLmNvbnRleHRMb3N0SGFuZGxlcik7XG4gICAgdGhpcy51bnN1YkF1dG9TYXZlKCk7XG4gICAgc2V0VG91Y2hHYW1lcGFkKGZhbHNlKTtcbiAgfVxuXG4gIHByaXZhdGUgYXR0YWNoRXZlbnRzKCk6IHZvaWQge1xuICAgIHdpbmRvdy5hZGRFdmVudExpc3RlbmVyKCdyZXNpemUnLCB0aGlzLnJlc2l6ZUhhbmRsZXIpO1xuICAgIHdpbmRvdy5hZGRFdmVudExpc3RlbmVyKCdrZXlkb3duJywgdGhpcy5rZXlEb3duSGFuZGxlcik7XG4gICAgdGhpcy5jYW52YXMuYWRkRXZlbnRMaXN0ZW5lcigncG9pbnRlcmRvd24nLCB0aGlzLnBvaW50ZXJEb3duSGFuZGxlcik7XG4gICAgdGhpcy5jYW52YXMuYWRkRXZlbnRMaXN0ZW5lcigncG9pbnRlcm1vdmUnLCB0aGlzLnBvaW50ZXJNb3ZlSGFuZGxlcik7XG4gICAgdGhpcy5jYW52YXMuYWRkRXZlbnRMaXN0ZW5lcigncG9pbnRlcnVwJywgdGhpcy5wb2ludGVyVXBIYW5kbGVyKTtcbiAgICB0aGlzLmNhbnZhcy5hZGRFdmVudExpc3RlbmVyKCd3ZWJnbGNvbnRleHRsb3N0JywgdGhpcy5jb250ZXh0TG9zdEhhbmRsZXIpO1xuICB9XG5cbiAgcHJpdmF0ZSByZWdpc3RlckRlYnVnSGFuZGxlKCk6IHZvaWQge1xuICAgIGNvbnN0IHNlbGYgPSB0aGlzO1xuICAgIGNvbnN0IGhhbmRsZTogR2FtZUhhbmRsZSA9IHtcbiAgICAgIGdldCBzdGF0ZSgpOiBHYW1lU3RhdGVTbmFwc2hvdCB7XG4gICAgICAgIGNvbnN0IGhlYWQgPSBzZWxmLnNuYWtlWzBdID8/IHsgeDogMCwgeTogMCB9O1xuICAgICAgICByZXR1cm4ge1xuICAgICAgICAgIHNjcmVlbjogc2VsZi5zY3JlZW4sXG4gICAgICAgICAgc2NvcmU6IHNlbGYuc2NvcmUsXG4gICAgICAgICAgaGlnaFNjb3JlOiBzZWxmLmhpZ2hTY29yZSxcbiAgICAgICAgICBsaXZlczogc2VsZi5zY3JlZW4gPT09ICdnYW1lb3ZlcicgPyAwIDogMSxcbiAgICAgICAgICBsZXZlbDogc2VsZi5sZXZlbCxcbiAgICAgICAgICBsZW5ndGg6IHNlbGYuc25ha2UubGVuZ3RoLFxuICAgICAgICAgIGNvbWJvOiBzZWxmLmNvbWJvLFxuICAgICAgICAgIHBhdXNlZDogc2VsZi5wYXVzZWQsXG4gICAgICAgICAgbXV0ZWQ6IHNlbGYuYXVkaW8uaXNNdXRlZCgpLFxuICAgICAgICAgIHNwZWVkTXM6IE1hdGgucm91bmQoc2VsZi5zdGVwSW50ZXJ2YWwgKiAxMDAwKSxcbiAgICAgICAgICBwbGF5ZXI6IHsgeDogaGVhZC54LCB5OiBoZWFkLnksIGRpcjogc2VsZi5kaXIgfSxcbiAgICAgICAgICBiYXJyaWVyc0NvdW50OiBzZWxmLmJhcnJpZXJzLmxlbmd0aCxcbiAgICAgICAgfTtcbiAgICAgIH0sXG4gICAgICBzaW0oc2Vjb25kczogbnVtYmVyKSB7XG4gICAgICAgIGNvbnN0IGZpeGVkRHQgPSAxIC8gNjA7XG4gICAgICAgIGNvbnN0IHN0ZXBzID0gTWF0aC5tYXgoMSwgTWF0aC5yb3VuZChzZWNvbmRzIC8gZml4ZWREdCkpO1xuICAgICAgICBmb3IgKGxldCBpID0gMDsgaSA8IHN0ZXBzOyBpKyspIHtcbiAgICAgICAgICBzZWxmLnRpY2soZml4ZWREdCk7XG4gICAgICAgIH1cbiAgICAgICAgc2VsZi5yZW5kZXIoKTtcbiAgICAgIH0sXG4gICAgICBwYXVzZSgpIHtcbiAgICAgICAgaWYgKHNlbGYuc2NyZWVuID09PSAncGxheWluZycpIHtcbiAgICAgICAgICBzZWxmLnBhdXNlZCA9IHRydWU7XG4gICAgICAgICAgc2VsZi5hdWRpby5zZXRNdXNpY0FjdGl2ZShmYWxzZSk7XG4gICAgICAgIH1cbiAgICAgIH0sXG4gICAgICByZXN1bWUoKSB7XG4gICAgICAgIGlmIChzZWxmLnNjcmVlbiA9PT0gJ3BsYXlpbmcnKSB7XG4gICAgICAgICAgc2VsZi5wYXVzZWQgPSBmYWxzZTtcbiAgICAgICAgICBzZWxmLmF1ZGlvLnNldE11c2ljQWN0aXZlKHRydWUpO1xuICAgICAgICB9XG4gICAgICB9LFxuICAgICAgc3RhcnQoKSB7XG4gICAgICAgIHNlbGYuc3RhcnRHYW1lKCk7XG4gICAgICB9LFxuICAgICAgcmVzdGFydCgpIHtcbiAgICAgICAgc2VsZi5zdGFydEdhbWUoKTtcbiAgICAgIH0sXG4gICAgfTtcbiAgICB3aW5kb3cuZ2FtZSA9IGhhbmRsZTtcbiAgfVxuXG4gIHByaXZhdGUgdXBkYXRlTGF5b3V0KCk6IHZvaWQge1xuICAgIGNvbnN0IHJlY3QgPSB0aGlzLmNhbnZhcy5nZXRCb3VuZGluZ0NsaWVudFJlY3QoKTtcbiAgICB0aGlzLnZpZXdXID0gTWF0aC5tYXgoMzIwLCBNYXRoLmZsb29yKHJlY3Qud2lkdGggfHwgd2luZG93LmlubmVyV2lkdGgpKTtcbiAgICB0aGlzLnZpZXdIID0gTWF0aC5tYXgoMjQwLCBNYXRoLmZsb29yKHJlY3QuaGVpZ2h0IHx8IHdpbmRvdy5pbm5lckhlaWdodCkpO1xuICAgIHRoaXMuZHByID0gTWF0aC5taW4oMiwgTWF0aC5tYXgoMSwgd2luZG93LmRldmljZVBpeGVsUmF0aW8gfHwgMSkpO1xuXG4gICAgdGhpcy5jYW52YXMud2lkdGggPSBNYXRoLmZsb29yKHRoaXMudmlld1cgKiB0aGlzLmRwcik7XG4gICAgdGhpcy5jYW52YXMuaGVpZ2h0ID0gTWF0aC5mbG9vcih0aGlzLnZpZXdIICogdGhpcy5kcHIpO1xuXG4gICAgdGhpcy5pc0NvbXBhY3QgPSB0aGlzLnZpZXdXIDwgNjIwIHx8IHRoaXMudmlld0ggPCA0ODA7XG4gICAgdGhpcy50b3BIdWRIID0gdGhpcy5pc0NvbXBhY3QgPyA3NiA6IDY4O1xuXG4gICAgY29uc3Qgc2lkZU1hcmdpbiA9IE1hdGgubWF4KDE4LCBNYXRoLmZsb29yKHRoaXMudmlld1cgKiAwLjA1NSkpO1xuICAgIGNvbnN0IGJvdHRvbU1hcmdpbiA9IE1hdGgubWF4KDIwLCBNYXRoLmZsb29yKHRoaXMudmlld0ggKiAwLjA1NSkpO1xuICAgIGNvbnN0IGF2YWlsVyA9IE1hdGgubWF4KDE4MCwgdGhpcy52aWV3VyAtIHNpZGVNYXJnaW4gKiAyKTtcbiAgICBjb25zdCBhdmFpbEggPSBNYXRoLm1heCgxNTAsIHRoaXMudmlld0ggLSB0aGlzLnRvcEh1ZEggLSBib3R0b21NYXJnaW4pO1xuXG4gICAgdGhpcy5jZWxsU2l6ZSA9IE1hdGgubWF4KDEwLCBNYXRoLmZsb29yKE1hdGgubWluKGF2YWlsVyAvIEdSSURfQ09MUywgYXZhaWxIIC8gR1JJRF9ST1dTKSkpO1xuICAgIGNvbnN0IGJvYXJkVyA9IHRoaXMuY2VsbFNpemUgKiBHUklEX0NPTFM7XG4gICAgY29uc3QgYm9hcmRIID0gdGhpcy5jZWxsU2l6ZSAqIEdSSURfUk9XUztcbiAgICBjb25zdCBib2FyZFggPSBNYXRoLmZsb29yKCh0aGlzLnZpZXdXIC0gYm9hcmRXKSAvIDIpO1xuICAgIGNvbnN0IGJvYXJkWSA9IE1hdGguZmxvb3IodGhpcy50b3BIdWRIICsgKGF2YWlsSCAtIGJvYXJkSCkgLyAyKTtcblxuICAgIHRoaXMuYm9hcmRSZWN0ID0geyB4OiBib2FyZFgsIHk6IGJvYXJkWSwgdzogYm9hcmRXLCBoOiBib2FyZEggfTtcbiAgfVxuXG4gIHByaXZhdGUgaW5pdERlbW9TbmFrZSgpOiB2b2lkIHtcbiAgICB0aGlzLmRlbW9TbmFrZSA9IFtcbiAgICAgIHsgeDogOCwgeTogOSB9LFxuICAgICAgeyB4OiA3LCB5OiA5IH0sXG4gICAgICB7IHg6IDYsIHk6IDkgfSxcbiAgICAgIHsgeDogNSwgeTogOSB9LFxuICAgICAgeyB4OiA0LCB5OiA5IH0sXG4gICAgICB7IHg6IDMsIHk6IDkgfSxcbiAgICBdO1xuICAgIHRoaXMuZGVtb1ByZXZTbmFrZSA9IHRoaXMuZGVtb1NuYWtlLm1hcCgocCkgPT4gKHsgLi4ucCB9KSk7XG4gICAgdGhpcy5kZW1vRGlyID0gJ1JJR0hUJztcbiAgICB0aGlzLmRlbW9UYXJnZXQgPSB7IHg6IDE4LCB5OiA1IH07XG4gICAgdGhpcy5kZW1vU3RlcFRpbWVyID0gMDtcbiAgfVxuXG4gIHByaXZhdGUgcmVzZXRSdW5TdGF0ZSgpOiB2b2lkIHtcbiAgICB0aGlzLnNjb3JlID0gMDtcbiAgICB0aGlzLmlzTmV3SGlnaFNjb3JlID0gZmFsc2U7XG4gICAgdGhpcy5sZXZlbCA9IDE7XG4gICAgdGhpcy5ub2Rlc0NvbGxlY3RlZCA9IDA7XG4gICAgdGhpcy5jb21ibyA9IDE7XG4gICAgdGhpcy5jb21ib1RpbWVyID0gMDtcbiAgICB0aGlzLnBhdXNlZCA9IGZhbHNlO1xuXG4gICAgdGhpcy5zbmFrZSA9IFtcbiAgICAgIHsgeDogNiwgeTogOSB9LFxuICAgICAgeyB4OiA1LCB5OiA5IH0sXG4gICAgICB7IHg6IDQsIHk6IDkgfSxcbiAgICAgIHsgeDogMywgeTogOSB9LFxuICAgIF07XG4gICAgdGhpcy5wcmV2U25ha2UgPSB0aGlzLnNuYWtlLm1hcCgocCkgPT4gKHsgLi4ucCB9KSk7XG4gICAgdGhpcy5iZXN0TGVuZ3RoID0gdGhpcy5zbmFrZS5sZW5ndGg7XG4gICAgdGhpcy5kaXIgPSAnUklHSFQnO1xuICAgIHRoaXMuaW5wdXRRdWV1ZSA9IFtdO1xuICAgIHRoaXMucGVuZGluZ0dyb3d0aCA9IDA7XG4gICAgdGhpcy5zdGVwQWNjdW11bGF0b3IgPSAwO1xuICAgIHRoaXMuc3RlcEludGVydmFsID0gdGhpcy5jb21wdXRlU3RlcEludGVydmFsKDEpO1xuICAgIHRoaXMuZWF0V2F2ZXMgPSBbXTtcblxuICAgIHRoaXMubm9kZXMgPSBbXTtcbiAgICB0aGlzLmJhcnJpZXJzID0gW107XG4gICAgdGhpcy5uZXh0QmFycmllcklkID0gMTtcbiAgICB0aGlzLm5lYXJNaXNzQ29vbGRvd25zLmNsZWFyKCk7XG5cbiAgICB0aGlzLnBhcnRpY2xlcyA9IFtdO1xuICAgIHRoaXMuc2hvY2t3YXZlcyA9IFtdO1xuICAgIHRoaXMuY2FsbG91dHMgPSBbXTtcbiAgICB0aGlzLnR1bm5lbFB1bHNlcyA9IFtdO1xuICAgIHRoaXMuaGl0U3RvcFRpbWVyID0gMDtcbiAgICB0aGlzLnNoYWtlVGltZXIgPSAwO1xuICAgIHRoaXMuYm9yZGVyRmxhc2ggPSAwO1xuICAgIHRoaXMuZ2FtZU92ZXJSZXZlYWxUaW1lciA9IDA7XG4gICAgdGhpcy5sZXZlbEJhbm5lclRpbWVyID0gMDtcblxuICAgIC8vIFNwYXduIDEgcmVhZGFibGUgaW5pdGlhbCBwYXRyb2xsaW5nIGJhcnJpZXIgYXdheSBmcm9tIHN0YXJ0aW5nIGxhbmVcbiAgICB0aGlzLnNwYXduQmFycmllcihmYWxzZSk7XG4gICAgdGhpcy5zcGF3bk5vZGUoJ2NvcmUnKTtcbiAgICB0aGlzLmF1ZGlvLnNldEludGVuc2l0eSgxKTtcbiAgfVxuXG4gIHByaXZhdGUgY29tcHV0ZVN0ZXBJbnRlcnZhbChsZXZlbDogbnVtYmVyKTogbnVtYmVyIHtcbiAgICByZXR1cm4gTWF0aC5tYXgoMC4wNjgsIDAuMTM1IC0gKGxldmVsIC0gMSkgKiAwLjAwODUpO1xuICB9XG5cbiAgcHVibGljIHN0YXJ0R2FtZSgpOiB2b2lkIHtcbiAgICB0aGlzLmF1ZGlvLnVubG9jaygpO1xuICAgIHRoaXMuYXVkaW8ucGxheUNsaWNrKCk7XG4gICAgdGhpcy5yZXNldFJ1blN0YXRlKCk7XG4gICAgdGhpcy5zY3JlZW4gPSAncGxheWluZyc7XG4gICAgdGhpcy5hdWRpby5zZXRNdXNpY0FjdGl2ZSh0cnVlKTtcbiAgICBzZXRUb3VjaEdhbWVwYWQodHJ1ZSk7XG4gICAgdGhpcy50cmlnZ2VyVHVubmVsUHVsc2UoQ09MT1JfQ1lBTiwgMS4wKTtcbiAgfVxuXG4gIHByaXZhdGUgcXVldWVEaXJlY3Rpb24obmV4dDogRGlyKTogdm9pZCB7XG4gICAgaWYgKHRoaXMuc2NyZWVuICE9PSAncGxheWluZycgfHwgdGhpcy5wYXVzZWQpIHJldHVybjtcbiAgICBjb25zdCByZWZlcmVuY2VEaXIgPSB0aGlzLmlucHV0UXVldWUubGVuZ3RoID4gMCA/IHRoaXMuaW5wdXRRdWV1ZVt0aGlzLmlucHV0UXVldWUubGVuZ3RoIC0gMV0gOiB0aGlzLmRpcjtcbiAgICBpZiAobmV4dCA9PT0gcmVmZXJlbmNlRGlyIHx8IG9wcG9zaXRlRGlyKG5leHQsIHJlZmVyZW5jZURpcikpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgaWYgKHRoaXMuaW5wdXRRdWV1ZS5sZW5ndGggPCAyKSB7XG4gICAgICB0aGlzLmlucHV0UXVldWUucHVzaChuZXh0KTtcbiAgICB9XG4gIH1cblxuICBwcml2YXRlIG9uS2V5RG93bihlOiBLZXlib2FyZEV2ZW50KTogdm9pZCB7XG4gICAgdGhpcy5hdWRpby51bmxvY2soKTtcblxuICAgIGNvbnN0IGNvZGUgPSBlLmNvZGU7XG4gICAgY29uc3Qga2V5ID0gZS5rZXk7XG5cbiAgICBpZiAoY29kZSA9PT0gJ0tleU0nIHx8IGtleSA9PT0gJ20nIHx8IGtleSA9PT0gJ00nKSB7XG4gICAgICBjb25zdCBtdXRlZCA9IHRoaXMuYXVkaW8udG9nZ2xlTXV0ZSgpO1xuICAgICAgdm9pZCBzYXZlTXV0ZWRQcmVmKG11dGVkKTtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICBpZiAodGhpcy5zY3JlZW4gPT09ICd0aXRsZScpIHtcbiAgICAgIGlmIChjb2RlID09PSAnU3BhY2UnIHx8IGNvZGUgPT09ICdFbnRlcicgfHwgY29kZS5zdGFydHNXaXRoKCdBcnJvdycpIHx8IFsnS2V5VycsICdLZXlBJywgJ0tleVMnLCAnS2V5RCddLmluY2x1ZGVzKGNvZGUpKSB7XG4gICAgICAgIGUucHJldmVudERlZmF1bHQoKTtcbiAgICAgICAgdGhpcy5zdGFydEdhbWUoKTtcbiAgICAgIH1cbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICBpZiAodGhpcy5zY3JlZW4gPT09ICdnYW1lb3ZlcicpIHtcbiAgICAgIGlmICgoY29kZSA9PT0gJ1NwYWNlJyB8fCBjb2RlID09PSAnRW50ZXInKSAmJiB0aGlzLmdhbWVPdmVyUmV2ZWFsVGltZXIgPj0gMC40NSkge1xuICAgICAgICBlLnByZXZlbnREZWZhdWx0KCk7XG4gICAgICAgIHRoaXMuc3RhcnRHYW1lKCk7XG4gICAgICB9XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgaWYgKGNvZGUgPT09ICdLZXlQJyB8fCBjb2RlID09PSAnRXNjYXBlJykge1xuICAgICAgZS5wcmV2ZW50RGVmYXVsdCgpO1xuICAgICAgdGhpcy50b2dnbGVQYXVzZSgpO1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIGlmICh0aGlzLnBhdXNlZCkge1xuICAgICAgaWYgKGNvZGUgPT09ICdTcGFjZScgfHwgY29kZSA9PT0gJ0VudGVyJykge1xuICAgICAgICBlLnByZXZlbnREZWZhdWx0KCk7XG4gICAgICAgIHRoaXMudG9nZ2xlUGF1c2UoKTtcbiAgICAgIH1cbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICBsZXQgbmV4dERpcjogRGlyIHwgbnVsbCA9IG51bGw7XG4gICAgaWYgKGNvZGUgPT09ICdBcnJvd1VwJyB8fCBjb2RlID09PSAnS2V5VycpIG5leHREaXIgPSAnVVAnO1xuICAgIGVsc2UgaWYgKGNvZGUgPT09ICdBcnJvd0Rvd24nIHx8IGNvZGUgPT09ICdLZXlTJykgbmV4dERpciA9ICdET1dOJztcbiAgICBlbHNlIGlmIChjb2RlID09PSAnQXJyb3dMZWZ0JyB8fCBjb2RlID09PSAnS2V5QScpIG5leHREaXIgPSAnTEVGVCc7XG4gICAgZWxzZSBpZiAoY29kZSA9PT0gJ0Fycm93UmlnaHQnIHx8IGNvZGUgPT09ICdLZXlEJykgbmV4dERpciA9ICdSSUdIVCc7XG5cbiAgICBpZiAobmV4dERpcikge1xuICAgICAgZS5wcmV2ZW50RGVmYXVsdCgpO1xuICAgICAgdGhpcy5xdWV1ZURpcmVjdGlvbihuZXh0RGlyKTtcbiAgICB9XG4gIH1cblxuICBwcml2YXRlIHRvZ2dsZVBhdXNlKCk6IHZvaWQge1xuICAgIGlmICh0aGlzLnNjcmVlbiAhPT0gJ3BsYXlpbmcnKSByZXR1cm47XG4gICAgdGhpcy5wYXVzZWQgPSAhdGhpcy5wYXVzZWQ7XG4gICAgdGhpcy5hdWRpby5wbGF5Q2xpY2soKTtcbiAgICB0aGlzLmF1ZGlvLnNldE11c2ljQWN0aXZlKCF0aGlzLnBhdXNlZCk7XG4gIH1cblxuICBwcml2YXRlIGdldENhbnZhc0Nvb3JkcyhlOiBQb2ludGVyRXZlbnQpOiB7IHg6IG51bWJlcjsgeTogbnVtYmVyIH0ge1xuICAgIGNvbnN0IHJlY3QgPSB0aGlzLmNhbnZhcy5nZXRCb3VuZGluZ0NsaWVudFJlY3QoKTtcbiAgICByZXR1cm4ge1xuICAgICAgeDogZS5jbGllbnRYIC0gcmVjdC5sZWZ0LFxuICAgICAgeTogZS5jbGllbnRZIC0gcmVjdC50b3AsXG4gICAgfTtcbiAgfVxuXG4gIHByaXZhdGUgaGl0VGVzdEJ1dHRvbih4OiBudW1iZXIsIHk6IG51bWJlcik6IEJ1dHRvbkhpdEJveCB8IG51bGwge1xuICAgIGZvciAobGV0IGkgPSB0aGlzLmJ1dHRvbnMubGVuZ3RoIC0gMTsgaSA+PSAwOyBpLS0pIHtcbiAgICAgIGNvbnN0IGIgPSB0aGlzLmJ1dHRvbnNbaV07XG4gICAgICBpZiAoeCA+PSBiLnggJiYgeCA8PSBiLnggKyBiLncgJiYgeSA+PSBiLnkgJiYgeSA8PSBiLnkgKyBiLmgpIHtcbiAgICAgICAgcmV0dXJuIGI7XG4gICAgICB9XG4gICAgfVxuICAgIHJldHVybiBudWxsO1xuICB9XG5cbiAgcHJpdmF0ZSBvblBvaW50ZXJNb3ZlKGU6IFBvaW50ZXJFdmVudCk6IHZvaWQge1xuICAgIGNvbnN0IHB0ID0gdGhpcy5nZXRDYW52YXNDb29yZHMoZSk7XG4gICAgY29uc3QgaGl0ID0gdGhpcy5oaXRUZXN0QnV0dG9uKHB0LngsIHB0LnkpO1xuICAgIHRoaXMuaG92ZXJCdXR0b25JZCA9IGhpdCA/IGhpdC5pZCA6IG51bGw7XG4gIH1cblxuICBwcml2YXRlIG9uUG9pbnRlckRvd24oZTogUG9pbnRlckV2ZW50KTogdm9pZCB7XG4gICAgdGhpcy5hdWRpby51bmxvY2soKTtcbiAgICBjb25zdCBwdCA9IHRoaXMuZ2V0Q2FudmFzQ29vcmRzKGUpO1xuICAgIGNvbnN0IGhpdCA9IHRoaXMuaGl0VGVzdEJ1dHRvbihwdC54LCBwdC55KTtcblxuICAgIGlmIChoaXQpIHtcbiAgICAgIGlmIChoaXQuaWQgPT09ICdtdXRlJykge1xuICAgICAgICBjb25zdCBtdXRlZCA9IHRoaXMuYXVkaW8udG9nZ2xlTXV0ZSgpO1xuICAgICAgICB2b2lkIHNhdmVNdXRlZFByZWYobXV0ZWQpO1xuICAgICAgICB0aGlzLmF1ZGlvLnBsYXlDbGljaygpO1xuICAgICAgICByZXR1cm47XG4gICAgICB9XG4gICAgICBpZiAoaGl0LmlkID09PSAncGF1c2UnKSB7XG4gICAgICAgIHRoaXMudG9nZ2xlUGF1c2UoKTtcbiAgICAgICAgcmV0dXJuO1xuICAgICAgfVxuICAgICAgaWYgKGhpdC5pZCA9PT0gJ3N0YXJ0JyAmJiB0aGlzLnNjcmVlbiA9PT0gJ3RpdGxlJykge1xuICAgICAgICB0aGlzLnN0YXJ0R2FtZSgpO1xuICAgICAgICByZXR1cm47XG4gICAgICB9XG4gICAgICBpZiAoaGl0LmlkID09PSAncmVzdGFydCcgJiYgdGhpcy5zY3JlZW4gPT09ICdnYW1lb3ZlcicpIHtcbiAgICAgICAgdGhpcy5zdGFydEdhbWUoKTtcbiAgICAgICAgcmV0dXJuO1xuICAgICAgfVxuICAgIH1cblxuICAgIGlmICh0aGlzLnNjcmVlbiA9PT0gJ3RpdGxlJykge1xuICAgICAgdGhpcy5zdGFydEdhbWUoKTtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICBpZiAodGhpcy5zY3JlZW4gPT09ICdnYW1lb3ZlcicgJiYgdGhpcy5nYW1lT3ZlclJldmVhbFRpbWVyID49IDAuNDUpIHtcbiAgICAgIHRoaXMuc3RhcnRHYW1lKCk7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgaWYgKHRoaXMuc2NyZWVuID09PSAncGxheWluZycpIHtcbiAgICAgIGlmICh0aGlzLnBhdXNlZCkge1xuICAgICAgICB0aGlzLnRvZ2dsZVBhdXNlKCk7XG4gICAgICAgIHJldHVybjtcbiAgICAgIH1cbiAgICAgIHRoaXMudG91Y2hTdGFydCA9IHsgeDogcHQueCwgeTogcHQueSB9O1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgb25Qb2ludGVyVXAoZTogUG9pbnRlckV2ZW50KTogdm9pZCB7XG4gICAgaWYgKCF0aGlzLnRvdWNoU3RhcnQgfHwgdGhpcy5zY3JlZW4gIT09ICdwbGF5aW5nJyB8fCB0aGlzLnBhdXNlZCkge1xuICAgICAgdGhpcy50b3VjaFN0YXJ0ID0gbnVsbDtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgY29uc3QgcHQgPSB0aGlzLmdldENhbnZhc0Nvb3JkcyhlKTtcbiAgICBjb25zdCBkeCA9IHB0LnggLSB0aGlzLnRvdWNoU3RhcnQueDtcbiAgICBjb25zdCBkeSA9IHB0LnkgLSB0aGlzLnRvdWNoU3RhcnQueTtcbiAgICB0aGlzLnRvdWNoU3RhcnQgPSBudWxsO1xuXG4gICAgaWYgKE1hdGguaHlwb3QoZHgsIGR5KSA8IDIyKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgaWYgKE1hdGguYWJzKGR4KSA+IE1hdGguYWJzKGR5KSkge1xuICAgICAgdGhpcy5xdWV1ZURpcmVjdGlvbihkeCA+IDAgPyAnUklHSFQnIDogJ0xFRlQnKTtcbiAgICB9IGVsc2Uge1xuICAgICAgdGhpcy5xdWV1ZURpcmVjdGlvbihkeSA+IDAgPyAnRE9XTicgOiAnVVAnKTtcbiAgICB9XG4gIH1cblxuICBwcml2YXRlIHBvbGxHYW1lcGFkKCk6IHZvaWQge1xuICAgIGlmICghbmF2aWdhdG9yLmdldEdhbWVwYWRzKSByZXR1cm47XG4gICAgY29uc3QgcGFkcyA9IG5hdmlnYXRvci5nZXRHYW1lcGFkcygpO1xuICAgIGxldCBhY3RpdmVQYWQ6IEdhbWVwYWQgfCBudWxsID0gbnVsbDtcbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IHBhZHMubGVuZ3RoOyBpKyspIHtcbiAgICAgIGlmIChwYWRzW2ldICYmIHBhZHNbaV0hLmNvbm5lY3RlZCkge1xuICAgICAgICBhY3RpdmVQYWQgPSBwYWRzW2ldO1xuICAgICAgICBicmVhaztcbiAgICAgIH1cbiAgICB9XG4gICAgaWYgKCFhY3RpdmVQYWQpIHJldHVybjtcblxuICAgIGNvbnN0IGFjdGlvblByZXNzZWQgPSBCb29sZWFuKGFjdGl2ZVBhZC5idXR0b25zWzBdPy5wcmVzc2VkIHx8IGFjdGl2ZVBhZC5idXR0b25zWzldPy5wcmVzc2VkKTtcbiAgICBpZiAoYWN0aW9uUHJlc3NlZCAmJiAhdGhpcy5nYW1lcGFkUHJldkFjdGlvbikge1xuICAgICAgdGhpcy5hdWRpby51bmxvY2soKTtcbiAgICAgIGlmICh0aGlzLnNjcmVlbiA9PT0gJ3RpdGxlJykge1xuICAgICAgICB0aGlzLnN0YXJ0R2FtZSgpO1xuICAgICAgfSBlbHNlIGlmICh0aGlzLnNjcmVlbiA9PT0gJ2dhbWVvdmVyJyAmJiB0aGlzLmdhbWVPdmVyUmV2ZWFsVGltZXIgPj0gMC40NSkge1xuICAgICAgICB0aGlzLnN0YXJ0R2FtZSgpO1xuICAgICAgfSBlbHNlIGlmICh0aGlzLnNjcmVlbiA9PT0gJ3BsYXlpbmcnICYmIGFjdGl2ZVBhZC5idXR0b25zWzldPy5wcmVzc2VkKSB7XG4gICAgICAgIHRoaXMudG9nZ2xlUGF1c2UoKTtcbiAgICAgIH1cbiAgICB9XG4gICAgdGhpcy5nYW1lcGFkUHJldkFjdGlvbiA9IGFjdGlvblByZXNzZWQ7XG5cbiAgICBsZXQgZ3BEaXI6IERpciB8IG51bGwgPSBudWxsO1xuICAgIGlmIChhY3RpdmVQYWQuYnV0dG9uc1sxMl0/LnByZXNzZWQpIGdwRGlyID0gJ1VQJztcbiAgICBlbHNlIGlmIChhY3RpdmVQYWQuYnV0dG9uc1sxM10/LnByZXNzZWQpIGdwRGlyID0gJ0RPV04nO1xuICAgIGVsc2UgaWYgKGFjdGl2ZVBhZC5idXR0b25zWzE0XT8ucHJlc3NlZCkgZ3BEaXIgPSAnTEVGVCc7XG4gICAgZWxzZSBpZiAoYWN0aXZlUGFkLmJ1dHRvbnNbMTVdPy5wcmVzc2VkKSBncERpciA9ICdSSUdIVCc7XG4gICAgZWxzZSBpZiAoYWN0aXZlUGFkLmF4ZXMubGVuZ3RoID49IDIpIHtcbiAgICAgIGNvbnN0IGF4ID0gYWN0aXZlUGFkLmF4ZXNbMF07XG4gICAgICBjb25zdCBheSA9IGFjdGl2ZVBhZC5heGVzWzFdO1xuICAgICAgaWYgKE1hdGguYWJzKGF4KSA+IDAuNSB8fCBNYXRoLmFicyhheSkgPiAwLjUpIHtcbiAgICAgICAgaWYgKE1hdGguYWJzKGF4KSA+IE1hdGguYWJzKGF5KSkge1xuICAgICAgICAgIGdwRGlyID0gYXggPiAwID8gJ1JJR0hUJyA6ICdMRUZUJztcbiAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICBncERpciA9IGF5ID4gMCA/ICdET1dOJyA6ICdVUCc7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9XG5cbiAgICBpZiAoZ3BEaXIgJiYgZ3BEaXIgIT09IHRoaXMuZ2FtZXBhZFByZXZEaXIpIHtcbiAgICAgIHRoaXMucXVldWVEaXJlY3Rpb24oZ3BEaXIpO1xuICAgIH1cbiAgICB0aGlzLmdhbWVwYWRQcmV2RGlyID0gZ3BEaXI7XG4gIH1cblxuICBwcml2YXRlIHRpY2soZHQ6IG51bWJlcik6IHZvaWQge1xuICAgIHRoaXMudGltZSArPSBkdDtcbiAgICB0aGlzLmF1ZGlvLnVwZGF0ZSgpO1xuICAgIHRoaXMucG9sbEdhbWVwYWQoKTtcblxuICAgIC8vIEFsd2F5cyBhbmltYXRlIEZYIHBhcnRpY2xlcywgc2hvY2t3YXZlcywgY2FsbG91dHMsIGFuZCB0dW5uZWwgcHVsc2VzXG4gICAgdGhpcy51cGRhdGVGWChkdCk7XG5cbiAgICBpZiAodGhpcy5zY3JlZW4gPT09ICd0aXRsZScpIHtcbiAgICAgIHRoaXMudXBkYXRlRGVtb0F0dHJhY3QoZHQpO1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIGlmICh0aGlzLnNjcmVlbiA9PT0gJ2dhbWVvdmVyJykge1xuICAgICAgdGhpcy5nYW1lT3ZlclJldmVhbFRpbWVyICs9IGR0O1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIGlmICh0aGlzLnBhdXNlZCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIGlmICh0aGlzLmhpdFN0b3BUaW1lciA+IDApIHtcbiAgICAgIHRoaXMuaGl0U3RvcFRpbWVyID0gTWF0aC5tYXgoMCwgdGhpcy5oaXRTdG9wVGltZXIgLSBkdCk7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgaWYgKHRoaXMubGV2ZWxCYW5uZXJUaW1lciA+IDApIHtcbiAgICAgIHRoaXMubGV2ZWxCYW5uZXJUaW1lciA9IE1hdGgubWF4KDAsIHRoaXMubGV2ZWxCYW5uZXJUaW1lciAtIGR0KTtcbiAgICB9XG5cbiAgICAvLyBDb21ibyBkZWNheVxuICAgIGlmICh0aGlzLmNvbWJvID4gMSkge1xuICAgICAgdGhpcy5jb21ib1RpbWVyIC09IGR0O1xuICAgICAgaWYgKHRoaXMuY29tYm9UaW1lciA8PSAwKSB7XG4gICAgICAgIHRoaXMuY29tYm8gPSAxO1xuICAgICAgICB0aGlzLmNvbWJvVGltZXIgPSAwO1xuICAgICAgfVxuICAgIH1cblxuICAgIC8vIE5lYXItbWlzcyBjb29sZG93bnNcbiAgICBmb3IgKGNvbnN0IFtpZCwgY2RdIG9mIHRoaXMubmVhck1pc3NDb29sZG93bnMuZW50cmllcygpKSB7XG4gICAgICBpZiAoY2QgPD0gZHQpIHRoaXMubmVhck1pc3NDb29sZG93bnMuZGVsZXRlKGlkKTtcbiAgICAgIGVsc2UgdGhpcy5uZWFyTWlzc0Nvb2xkb3ducy5zZXQoaWQsIGNkIC0gZHQpO1xuICAgIH1cblxuICAgIC8vIFVwZGF0ZSB0aW1lZCBib251cyBub2Rlc1xuICAgIGZvciAobGV0IGkgPSB0aGlzLm5vZGVzLmxlbmd0aCAtIDE7IGkgPj0gMDsgaS0tKSB7XG4gICAgICBjb25zdCBuID0gdGhpcy5ub2Rlc1tpXTtcbiAgICAgIG4ucGhhc2UgKz0gZHQgKiAzLjI7XG4gICAgICBpZiAobi50dGwgPiAwKSB7XG4gICAgICAgIG4udHRsIC09IGR0O1xuICAgICAgICBpZiAobi50dGwgPD0gMCkge1xuICAgICAgICAgIHRoaXMubm9kZXMuc3BsaWNlKGksIDEpO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgfVxuXG4gICAgLy8gRWF0IHB1bHNlIHdhdmUgdHJhdmVsaW5nIGhlYWQgLT4gdGFpbFxuICAgIGZvciAobGV0IGkgPSB0aGlzLmVhdFdhdmVzLmxlbmd0aCAtIDE7IGkgPj0gMDsgaS0tKSB7XG4gICAgICB0aGlzLmVhdFdhdmVzW2ldICs9IGR0ICogMS45O1xuICAgICAgaWYgKHRoaXMuZWF0V2F2ZXNbaV0gPiAxLjIpIHtcbiAgICAgICAgdGhpcy5lYXRXYXZlcy5zcGxpY2UoaSwgMSk7XG4gICAgICB9XG4gICAgfVxuXG4gICAgLy8gVXBkYXRlIG1vdmluZyBiYXJyaWVyc1xuICAgIHRoaXMudXBkYXRlQmFycmllcnMoZHQpO1xuICAgIGlmICh0aGlzLnNjcmVlbiAhPT0gJ3BsYXlpbmcnKSByZXR1cm47XG5cbiAgICAvLyBBZHZhbmNlIHNlcnBlbnQgc3RlcCBhY2N1bXVsYXRvclxuICAgIHRoaXMuc3RlcEFjY3VtdWxhdG9yICs9IGR0O1xuICAgIHdoaWxlICh0aGlzLnN0ZXBBY2N1bXVsYXRvciA+PSB0aGlzLnN0ZXBJbnRlcnZhbCkge1xuICAgICAgdGhpcy5zdGVwQWNjdW11bGF0b3IgLT0gdGhpcy5zdGVwSW50ZXJ2YWw7XG4gICAgICB0aGlzLnN0ZXBTZXJwZW50KCk7XG4gICAgICBpZiAodGhpcy5zY3JlZW4gIT09ICdwbGF5aW5nJykgYnJlYWs7XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSB1cGRhdGVEZW1vQXR0cmFjdChkdDogbnVtYmVyKTogdm9pZCB7XG4gICAgY29uc3QgZGVtb0ludGVydmFsID0gMC4xMjtcbiAgICB0aGlzLmRlbW9TdGVwVGltZXIgKz0gZHQ7XG4gICAgd2hpbGUgKHRoaXMuZGVtb1N0ZXBUaW1lciA+PSBkZW1vSW50ZXJ2YWwpIHtcbiAgICAgIHRoaXMuZGVtb1N0ZXBUaW1lciAtPSBkZW1vSW50ZXJ2YWw7XG4gICAgICB0aGlzLmRlbW9QcmV2U25ha2UgPSB0aGlzLmRlbW9TbmFrZS5tYXAoKHApID0+ICh7IC4uLnAgfSkpO1xuXG4gICAgICBjb25zdCBoZWFkID0gdGhpcy5kZW1vU25ha2VbMF07XG4gICAgICBjb25zdCBjYW5kaWRhdGVzOiBEaXJbXSA9IFsnVVAnLCAnRE9XTicsICdMRUZUJywgJ1JJR0hUJ10uZmlsdGVyKFxuICAgICAgICAoZCkgPT4gIW9wcG9zaXRlRGlyKGQgYXMgRGlyLCB0aGlzLmRlbW9EaXIpXG4gICAgICApIGFzIERpcltdO1xuXG4gICAgICBsZXQgYmVzdERpciA9IHRoaXMuZGVtb0RpcjtcbiAgICAgIGxldCBiZXN0U2NvcmUgPSBJbmZpbml0eTtcblxuICAgICAgZm9yIChjb25zdCBjYW5kIG9mIGNhbmRpZGF0ZXMpIHtcbiAgICAgICAgY29uc3QgZCA9IGRpckRlbHRhKGNhbmQpO1xuICAgICAgICBjb25zdCBueCA9IGhlYWQueCArIGQueDtcbiAgICAgICAgY29uc3QgbnkgPSBoZWFkLnkgKyBkLnk7XG4gICAgICAgIGlmIChueCA8IDEgfHwgbnggPj0gR1JJRF9DT0xTIC0gMSB8fCBueSA8IDEgfHwgbnkgPj0gR1JJRF9ST1dTIC0gMSkgY29udGludWU7XG4gICAgICAgIGlmICh0aGlzLmRlbW9TbmFrZS5zb21lKChzZWcsIGlkeCkgPT4gaWR4IDwgdGhpcy5kZW1vU25ha2UubGVuZ3RoIC0gMSAmJiBzZWcueCA9PT0gbnggJiYgc2VnLnkgPT09IG55KSkge1xuICAgICAgICAgIGNvbnRpbnVlO1xuICAgICAgICB9XG4gICAgICAgIGNvbnN0IGRpc3QgPSBNYXRoLmFicyhueCAtIHRoaXMuZGVtb1RhcmdldC54KSArIE1hdGguYWJzKG55IC0gdGhpcy5kZW1vVGFyZ2V0LnkpO1xuICAgICAgICBpZiAoZGlzdCA8IGJlc3RTY29yZSkge1xuICAgICAgICAgIGJlc3RTY29yZSA9IGRpc3Q7XG4gICAgICAgICAgYmVzdERpciA9IGNhbmQ7XG4gICAgICAgIH1cbiAgICAgIH1cblxuICAgICAgdGhpcy5kZW1vRGlyID0gYmVzdERpcjtcbiAgICAgIGNvbnN0IGRlbHRhID0gZGlyRGVsdGEodGhpcy5kZW1vRGlyKTtcbiAgICAgIGNvbnN0IG5leHRIZWFkID0geyB4OiBoZWFkLnggKyBkZWx0YS54LCB5OiBoZWFkLnkgKyBkZWx0YS55IH07XG5cbiAgICAgIHRoaXMuZGVtb1NuYWtlLnVuc2hpZnQobmV4dEhlYWQpO1xuICAgICAgaWYgKG5leHRIZWFkLnggPT09IHRoaXMuZGVtb1RhcmdldC54ICYmIG5leHRIZWFkLnkgPT09IHRoaXMuZGVtb1RhcmdldC55KSB7XG4gICAgICAgIHRoaXMudHJpZ2dlclR1bm5lbFB1bHNlKENPTE9SX0NZQU4sIDAuNSk7XG4gICAgICAgIHRoaXMuZGVtb1RhcmdldCA9IHtcbiAgICAgICAgICB4OiAyICsgTWF0aC5mbG9vcihNYXRoLnJhbmRvbSgpICogKEdSSURfQ09MUyAtIDQpKSxcbiAgICAgICAgICB5OiAyICsgTWF0aC5mbG9vcihNYXRoLnJhbmRvbSgpICogKEdSSURfUk9XUyAtIDQpKSxcbiAgICAgICAgfTtcbiAgICAgICAgaWYgKHRoaXMuZGVtb1NuYWtlLmxlbmd0aCA+IDEwKSB7XG4gICAgICAgICAgdGhpcy5kZW1vU25ha2UucG9wKCk7XG4gICAgICAgIH1cbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIHRoaXMuZGVtb1NuYWtlLnBvcCgpO1xuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgdXBkYXRlRlgoZHQ6IG51bWJlcik6IHZvaWQge1xuICAgIGlmICh0aGlzLnNoYWtlVGltZXIgPiAwKSB7XG4gICAgICB0aGlzLnNoYWtlVGltZXIgPSBNYXRoLm1heCgwLCB0aGlzLnNoYWtlVGltZXIgLSBkdCk7XG4gICAgfVxuICAgIGlmICh0aGlzLmJvcmRlckZsYXNoID4gMCkge1xuICAgICAgdGhpcy5ib3JkZXJGbGFzaCA9IE1hdGgubWF4KDAsIHRoaXMuYm9yZGVyRmxhc2ggLSBkdCAqIDIuNCk7XG4gICAgfVxuXG4gICAgZm9yIChsZXQgaSA9IHRoaXMudHVubmVsUHVsc2VzLmxlbmd0aCAtIDE7IGkgPj0gMDsgaS0tKSB7XG4gICAgICBjb25zdCBwID0gdGhpcy50dW5uZWxQdWxzZXNbaV07XG4gICAgICBwLnByb2dyZXNzICs9IGR0ICogcC5zcGVlZDtcbiAgICAgIGlmIChwLnByb2dyZXNzID49IDEuMTUpIHtcbiAgICAgICAgdGhpcy50dW5uZWxQdWxzZXMuc3BsaWNlKGksIDEpO1xuICAgICAgfVxuICAgIH1cblxuICAgIGZvciAobGV0IGkgPSB0aGlzLnNob2Nrd2F2ZXMubGVuZ3RoIC0gMTsgaSA+PSAwOyBpLS0pIHtcbiAgICAgIGNvbnN0IHN3ID0gdGhpcy5zaG9ja3dhdmVzW2ldO1xuICAgICAgc3cubGlmZSArPSBkdDtcbiAgICAgIGlmIChzdy5saWZlID49IHN3Lm1heExpZmUpIHtcbiAgICAgICAgdGhpcy5zaG9ja3dhdmVzLnNwbGljZShpLCAxKTtcbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIGNvbnN0IHQgPSBzdy5saWZlIC8gc3cubWF4TGlmZTtcbiAgICAgICAgc3cucmFkaXVzID0gc3cubWF4UmFkaXVzICogKDEgLSBNYXRoLnBvdygxIC0gdCwgMi40KSk7XG4gICAgICB9XG4gICAgfVxuXG4gICAgZm9yIChsZXQgaSA9IHRoaXMucGFydGljbGVzLmxlbmd0aCAtIDE7IGkgPj0gMDsgaS0tKSB7XG4gICAgICBjb25zdCBwdCA9IHRoaXMucGFydGljbGVzW2ldO1xuICAgICAgcHQubGlmZSArPSBkdDtcbiAgICAgIGlmIChwdC5saWZlID49IHB0Lm1heExpZmUpIHtcbiAgICAgICAgdGhpcy5wYXJ0aWNsZXMuc3BsaWNlKGksIDEpO1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cbiAgICAgIHB0LnggKz0gcHQudnggKiBkdDtcbiAgICAgIHB0LnkgKz0gcHQudnkgKiBkdDtcbiAgICAgIHB0LnZ4ICo9IE1hdGgucG93KDAuMTgsIGR0KTtcbiAgICAgIHB0LnZ5ICo9IE1hdGgucG93KDAuMTgsIGR0KTtcbiAgICAgIHB0LmFuZ2xlICs9IHB0LnZBbmdsZSAqIGR0O1xuICAgIH1cblxuICAgIGZvciAobGV0IGkgPSB0aGlzLmNhbGxvdXRzLmxlbmd0aCAtIDE7IGkgPj0gMDsgaS0tKSB7XG4gICAgICBjb25zdCBjID0gdGhpcy5jYWxsb3V0c1tpXTtcbiAgICAgIGMubGlmZSArPSBkdDtcbiAgICAgIGMueSArPSBjLnZ5ICogZHQ7XG4gICAgICBpZiAoYy5saWZlID49IGMubWF4TGlmZSkge1xuICAgICAgICB0aGlzLmNhbGxvdXRzLnNwbGljZShpLCAxKTtcbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICBwcml2YXRlIHN0ZXBTZXJwZW50KCk6IHZvaWQge1xuICAgIHRoaXMucHJldlNuYWtlID0gdGhpcy5zbmFrZS5tYXAoKHApID0+ICh7IC4uLnAgfSkpO1xuXG4gICAgaWYgKHRoaXMuaW5wdXRRdWV1ZS5sZW5ndGggPiAwKSB7XG4gICAgICBjb25zdCBuZXh0ID0gdGhpcy5pbnB1dFF1ZXVlLnNoaWZ0KCkhO1xuICAgICAgaWYgKCFvcHBvc2l0ZURpcihuZXh0LCB0aGlzLmRpcikpIHtcbiAgICAgICAgaWYgKG5leHQgIT09IHRoaXMuZGlyKSB7XG4gICAgICAgICAgdGhpcy5hdWRpby5wbGF5VHVybigpO1xuICAgICAgICB9XG4gICAgICAgIHRoaXMuZGlyID0gbmV4dDtcbiAgICAgIH1cbiAgICB9XG5cbiAgICBjb25zdCBkZWx0YSA9IGRpckRlbHRhKHRoaXMuZGlyKTtcbiAgICBjb25zdCBuZXh0SGVhZDogR3JpZFBvcyA9IHtcbiAgICAgIHg6IHRoaXMuc25ha2VbMF0ueCArIGRlbHRhLngsXG4gICAgICB5OiB0aGlzLnNuYWtlWzBdLnkgKyBkZWx0YS55LFxuICAgIH07XG5cbiAgICAvLyAxLiBDaGVjayB3YWxsIGNvbGxpc2lvblxuICAgIGlmIChuZXh0SGVhZC54IDwgMCB8fCBuZXh0SGVhZC54ID49IEdSSURfQ09MUyB8fCBuZXh0SGVhZC55IDwgMCB8fCBuZXh0SGVhZC55ID49IEdSSURfUk9XUykge1xuICAgICAgdGhpcy50cmlnZ2VyQ3Jhc2gobmV4dEhlYWQpO1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIC8vIDIuIENoZWNrIGFjdGl2ZSBtb3ZpbmcgYmFycmllciBjb2xsaXNpb25cbiAgICBmb3IgKGNvbnN0IGIgb2YgdGhpcy5iYXJyaWVycykge1xuICAgICAgaWYgKGIud2FybXVwVGltZXIgPiAwKSBjb250aW51ZTtcbiAgICAgIGlmIChiLmNlbGxzLnNvbWUoKGMpID0+IGMueCA9PT0gbmV4dEhlYWQueCAmJiBjLnkgPT09IG5leHRIZWFkLnkpKSB7XG4gICAgICAgIHRoaXMudHJpZ2dlckNyYXNoKG5leHRIZWFkKTtcbiAgICAgICAgcmV0dXJuO1xuICAgICAgfVxuICAgIH1cblxuICAgIC8vIDMuIENoZWNrIHNlbGYgY29sbGlzaW9uICh0YWlsIHRpcCB2YWNhdGVzIHVubGVzcyBncm93aW5nKVxuICAgIGNvbnN0IGNoZWNrQ291bnQgPSB0aGlzLnBlbmRpbmdHcm93dGggPiAwID8gdGhpcy5zbmFrZS5sZW5ndGggOiB0aGlzLnNuYWtlLmxlbmd0aCAtIDE7XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBjaGVja0NvdW50OyBpKyspIHtcbiAgICAgIGlmICh0aGlzLnNuYWtlW2ldLnggPT09IG5leHRIZWFkLnggJiYgdGhpcy5zbmFrZVtpXS55ID09PSBuZXh0SGVhZC55KSB7XG4gICAgICAgIHRoaXMudHJpZ2dlckNyYXNoKG5leHRIZWFkKTtcbiAgICAgICAgcmV0dXJuO1xuICAgICAgfVxuICAgIH1cblxuICAgIC8vIEFkdmFuY2Ugc2VycGVudFxuICAgIHRoaXMuc25ha2UudW5zaGlmdChuZXh0SGVhZCk7XG4gICAgaWYgKHRoaXMucGVuZGluZ0dyb3d0aCA+IDApIHtcbiAgICAgIHRoaXMucGVuZGluZ0dyb3d0aC0tO1xuICAgIH0gZWxzZSB7XG4gICAgICB0aGlzLnNuYWtlLnBvcCgpO1xuICAgIH1cbiAgICB0aGlzLmJlc3RMZW5ndGggPSBNYXRoLm1heCh0aGlzLmJlc3RMZW5ndGgsIHRoaXMuc25ha2UubGVuZ3RoKTtcblxuICAgIC8vIENoZWNrIG5vZGUgY29sbGVjdGlvblxuICAgIGNvbnN0IGhpdE5vZGVJZHggPSB0aGlzLm5vZGVzLmZpbmRJbmRleCgobikgPT4gbi54ID09PSBuZXh0SGVhZC54ICYmIG4ueSA9PT0gbmV4dEhlYWQueSk7XG4gICAgaWYgKGhpdE5vZGVJZHggIT09IC0xKSB7XG4gICAgICBjb25zdCBjb2xsZWN0ZWQgPSB0aGlzLm5vZGVzW2hpdE5vZGVJZHhdO1xuICAgICAgdGhpcy5ub2Rlcy5zcGxpY2UoaGl0Tm9kZUlkeCwgMSk7XG4gICAgICB0aGlzLmhhbmRsZU5vZGVDb2xsZWN0ZWQoY29sbGVjdGVkKTtcbiAgICB9XG5cbiAgICAvLyBDaGVjayBuZWFyLW1pc3MgYWdhaW5zdCBhY3RpdmUgYmFycmllcnNcbiAgICB0aGlzLmNoZWNrTmVhck1pc3MobmV4dEhlYWQpO1xuICB9XG5cbiAgcHJpdmF0ZSBoYW5kbGVOb2RlQ29sbGVjdGVkKG5vZGU6IEVuZXJneU5vZGUpOiB2b2lkIHtcbiAgICBjb25zdCBpc0JvbnVzID0gbm9kZS5raW5kID09PSAnb3ZlcmRyaXZlJztcbiAgICBpZiAodGhpcy5jb21ib1RpbWVyID4gMCkge1xuICAgICAgdGhpcy5jb21ibyA9IE1hdGgubWluKDUsIHRoaXMuY29tYm8gKyAxKTtcbiAgICB9IGVsc2Uge1xuICAgICAgdGhpcy5jb21ibyA9IDE7XG4gICAgfVxuICAgIHRoaXMuY29tYm9UaW1lciA9IDQuNjtcblxuICAgIGNvbnN0IGJhc2VQdHMgPSBpc0JvbnVzID8gMzAwIDogMTAwO1xuICAgIGNvbnN0IHB0cyA9IGJhc2VQdHMgKiB0aGlzLmNvbWJvICsgKHRoaXMubGV2ZWwgLSAxKSAqIDI1O1xuICAgIHRoaXMuc2NvcmUgKz0gcHRzO1xuXG4gICAgaWYgKHRoaXMuc2NvcmUgPiB0aGlzLmhpZ2hTY29yZSkge1xuICAgICAgdGhpcy5oaWdoU2NvcmUgPSB0aGlzLnNjb3JlO1xuICAgICAgdGhpcy5pc05ld0hpZ2hTY29yZSA9IHRydWU7XG4gICAgICB2b2lkIHNhdmVIaWdoU2NvcmUodGhpcy5oaWdoU2NvcmUpO1xuICAgIH1cblxuICAgIHRoaXMucGVuZGluZ0dyb3d0aCArPSBpc0JvbnVzID8gMiA6IDE7XG4gICAgdGhpcy5lYXRXYXZlcy5wdXNoKDApO1xuXG4gICAgY29uc3QgY2VudGVyID0gdGhpcy5ncmlkVG9TY3JlZW4obm9kZS54LCBub2RlLnkpO1xuICAgIGNvbnN0IGZ4Q29sb3IgPSBpc0JvbnVzID8gQ09MT1JfQ1lBTiA6IENPTE9SX0FNQkVSO1xuICAgIHRoaXMuYXVkaW8ucGxheVBpY2t1cCh0aGlzLmNvbWJvLCBpc0JvbnVzKTtcbiAgICB0aGlzLnRyaWdnZXJUdW5uZWxQdWxzZShpc0JvbnVzID8gQ09MT1JfQ1lBTiA6IENPTE9SX01BR0VOVEEsIGlzQm9udXMgPyAxLjI1IDogMC45NSk7XG4gICAgdGhpcy5ib3JkZXJGbGFzaCA9IGlzQm9udXMgPyAxLjAgOiAwLjc4O1xuICAgIHRoaXMuYm9yZGVyRmxhc2hDb2xvciA9IGlzQm9udXMgPyBDT0xPUl9DWUFOIDogQ09MT1JfTUFHRU5UQTtcblxuICAgIHRoaXMuc2hvY2t3YXZlcy5wdXNoKHtcbiAgICAgIHg6IGNlbnRlci54LFxuICAgICAgeTogY2VudGVyLnksXG4gICAgICByYWRpdXM6IHRoaXMuY2VsbFNpemUgKiAwLjMsXG4gICAgICBtYXhSYWRpdXM6IHRoaXMuY2VsbFNpemUgKiAoaXNCb251cyA/IDUuNSA6IDMuOCksXG4gICAgICBsaWZlOiAwLFxuICAgICAgbWF4TGlmZTogMC40OCxcbiAgICAgIGNvbG9yOiBmeENvbG9yLFxuICAgICAgbGluZVdpZHRoOiBpc0JvbnVzID8gMyA6IDIuMixcbiAgICB9KTtcblxuICAgIHRoaXMuc3Bhd25CdXJzdChjZW50ZXIueCwgY2VudGVyLnksIGZ4Q29sb3IsIGlzQm9udXMgPyAyMCA6IDEyLCAxODApO1xuICAgIGNvbnN0IGxhYmVsID0gdGhpcy5jb21ibyA+IDEgPyBgKyR7cHRzfSAgeCR7dGhpcy5jb21ib31gIDogYCske3B0c31gO1xuICAgIHRoaXMuY2FsbG91dHMucHVzaCh7XG4gICAgICB4OiBjZW50ZXIueCxcbiAgICAgIHk6IGNlbnRlci55IC0gdGhpcy5jZWxsU2l6ZSAqIDAuNCxcbiAgICAgIHZ5OiAtMzYsXG4gICAgICB0ZXh0OiBsYWJlbCxcbiAgICAgIGNvbG9yOiBmeENvbG9yLFxuICAgICAgbGlmZTogMCxcbiAgICAgIG1heExpZmU6IDAuODUsXG4gICAgfSk7XG5cbiAgICBpZiAoIWlzQm9udXMpIHtcbiAgICAgIHRoaXMubm9kZXNDb2xsZWN0ZWQrKztcbiAgICAgIGNvbnN0IG5ld0xldmVsID0gMSArIE1hdGguZmxvb3IodGhpcy5ub2Rlc0NvbGxlY3RlZCAvIDUpO1xuICAgICAgaWYgKG5ld0xldmVsID4gdGhpcy5sZXZlbCkge1xuICAgICAgICB0aGlzLmxldmVsID0gbmV3TGV2ZWw7XG4gICAgICAgIHRoaXMuc3RlcEludGVydmFsID0gdGhpcy5jb21wdXRlU3RlcEludGVydmFsKHRoaXMubGV2ZWwpO1xuICAgICAgICB0aGlzLmF1ZGlvLnNldEludGVuc2l0eSh0aGlzLmxldmVsKTtcbiAgICAgICAgdGhpcy5hdWRpby5wbGF5TGV2ZWxVcCgpO1xuICAgICAgICB0aGlzLmxldmVsQmFubmVyVGV4dCA9IGBTRUNUT1IgMCR7dGhpcy5sZXZlbH0gIFx1MjAyMiAgU1BFRUQgVVBgO1xuICAgICAgICB0aGlzLmxldmVsQmFubmVyVGltZXIgPSAyLjE7XG4gICAgICAgIHRoaXMudHJpZ2dlclR1bm5lbFB1bHNlKENPTE9SX0FNQkVSLCAxLjMpO1xuXG4gICAgICAgIC8vIEluY3JlYXNlIGJhcnJpZXIgc3BlZWQgc2xpZ2h0bHkgb24gYWxsIGV4aXN0aW5nIGJhcnJpZXJzXG4gICAgICAgIGZvciAoY29uc3QgYiBvZiB0aGlzLmJhcnJpZXJzKSB7XG4gICAgICAgICAgYi5zdGVwSW50ZXJ2YWwgPSBNYXRoLm1heCgwLjE0LCB0aGlzLnN0ZXBJbnRlcnZhbCAqIDIuMDUpO1xuICAgICAgICB9XG5cbiAgICAgICAgLy8gU3Bhd24gYWRkaXRpb25hbCBtb3ZpbmcgYmFycmllciB1cCB0byA1XG4gICAgICAgIGNvbnN0IHRhcmdldEJhcnJpZXJzID0gTWF0aC5taW4oNSwgdGhpcy5sZXZlbCk7XG4gICAgICAgIGlmICh0aGlzLmJhcnJpZXJzLmxlbmd0aCA8IHRhcmdldEJhcnJpZXJzKSB7XG4gICAgICAgICAgdGhpcy5zcGF3bkJhcnJpZXIodHJ1ZSk7XG4gICAgICAgIH1cbiAgICAgIH1cblxuICAgICAgLy8gQWx3YXlzIGtlZXAgYSBjb3JlIG5vZGUgYWN0aXZlXG4gICAgICB0aGlzLnNwYXduTm9kZSgnY29yZScpO1xuXG4gICAgICAvLyBTcGF3biBwZXJpb2RpYyBib251cyBvdmVyZHJpdmUgcHJpc20gZXZlcnkgNXRoIGNvcmUgbm9kZVxuICAgICAgaWYgKHRoaXMubm9kZXNDb2xsZWN0ZWQgJSA1ID09PSAwICYmICF0aGlzLm5vZGVzLnNvbWUoKG4pID0+IG4ua2luZCA9PT0gJ292ZXJkcml2ZScpKSB7XG4gICAgICAgIHRoaXMuc3Bhd25Ob2RlKCdvdmVyZHJpdmUnKTtcbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICBwcml2YXRlIGNoZWNrTmVhck1pc3MoaGVhZDogR3JpZFBvcyk6IHZvaWQge1xuICAgIGZvciAoY29uc3QgYiBvZiB0aGlzLmJhcnJpZXJzKSB7XG4gICAgICBpZiAoYi53YXJtdXBUaW1lciA+IDApIGNvbnRpbnVlO1xuICAgICAgaWYgKHRoaXMubmVhck1pc3NDb29sZG93bnMuaGFzKGIuaWQpKSBjb250aW51ZTtcblxuICAgICAgY29uc3QgYWRqYWNlbnQgPSBiLmNlbGxzLnNvbWUoXG4gICAgICAgIChjKSA9PiBNYXRoLmFicyhjLnggLSBoZWFkLngpICsgTWF0aC5hYnMoYy55IC0gaGVhZC55KSA9PT0gMVxuICAgICAgKTtcbiAgICAgIGlmIChhZGphY2VudCkge1xuICAgICAgICB0aGlzLm5lYXJNaXNzQ29vbGRvd25zLnNldChiLmlkLCAxLjYpO1xuICAgICAgICB0aGlzLnNjb3JlICs9IDUwO1xuICAgICAgICBpZiAodGhpcy5zY29yZSA+IHRoaXMuaGlnaFNjb3JlKSB7XG4gICAgICAgICAgdGhpcy5oaWdoU2NvcmUgPSB0aGlzLnNjb3JlO1xuICAgICAgICAgIHRoaXMuaXNOZXdIaWdoU2NvcmUgPSB0cnVlO1xuICAgICAgICAgIHZvaWQgc2F2ZUhpZ2hTY29yZSh0aGlzLmhpZ2hTY29yZSk7XG4gICAgICAgIH1cbiAgICAgICAgY29uc3QgcG9zID0gdGhpcy5ncmlkVG9TY3JlZW4oaGVhZC54LCBoZWFkLnkpO1xuICAgICAgICB0aGlzLmF1ZGlvLnBsYXlOZWFyTWlzcygpO1xuICAgICAgICB0aGlzLnNwYXduQnVyc3QocG9zLngsIHBvcy55LCBDT0xPUl9DWUFOLCA2LCAxMTApO1xuICAgICAgICB0aGlzLmNhbGxvdXRzLnB1c2goe1xuICAgICAgICAgIHg6IHBvcy54LFxuICAgICAgICAgIHk6IHBvcy55IC0gdGhpcy5jZWxsU2l6ZSAqIDAuNSxcbiAgICAgICAgICB2eTogLTMwLFxuICAgICAgICAgIHRleHQ6ICdDTE9TRSArNTAnLFxuICAgICAgICAgIGNvbG9yOiBDT0xPUl9DWUFOLFxuICAgICAgICAgIGxpZmU6IDAsXG4gICAgICAgICAgbWF4TGlmZTogMC43LFxuICAgICAgICB9KTtcbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICBwcml2YXRlIHVwZGF0ZUJhcnJpZXJzKGR0OiBudW1iZXIpOiB2b2lkIHtcbiAgICBmb3IgKGNvbnN0IGIgb2YgdGhpcy5iYXJyaWVycykge1xuICAgICAgYi5wdWxzZSArPSBkdCAqIDQ7XG4gICAgICBpZiAoYi53YXJtdXBUaW1lciA+IDApIHtcbiAgICAgICAgYi53YXJtdXBUaW1lciA9IE1hdGgubWF4KDAsIGIud2FybXVwVGltZXIgLSBkdCk7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuXG4gICAgICBiLnN0ZXBUaW1lciArPSBkdDtcbiAgICAgIGlmIChiLnN0ZXBUaW1lciA+PSBiLnN0ZXBJbnRlcnZhbCkge1xuICAgICAgICBiLnN0ZXBUaW1lciAtPSBiLnN0ZXBJbnRlcnZhbDtcbiAgICAgICAgdGhpcy5zdGVwU2luZ2xlQmFycmllcihiKTtcbiAgICAgICAgaWYgKHRoaXMuc2NyZWVuICE9PSAncGxheWluZycpIHJldHVybjtcbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICBwcml2YXRlIGdldE5leHRCYXJyaWVyQ2VsbHMoYjogTW92aW5nQmFycmllcik6IEdyaWRQb3NbXSB7XG4gICAgY29uc3QgaGVhZFZhbCA9IGIuYXhpcyA9PT0gJ3gnID8gYi5jZWxsc1swXS54IDogYi5jZWxsc1swXS55O1xuICAgIGxldCBuZXh0RGlyID0gYi5kaXI7XG4gICAgaWYgKG5leHREaXIgPT09IDEgJiYgaGVhZFZhbCArIGIubGVuZ3RoIC0gMSA+PSBiLm1heENvb3JkKSB7XG4gICAgICBuZXh0RGlyID0gLTE7XG4gICAgfSBlbHNlIGlmIChuZXh0RGlyID09PSAtMSAmJiBoZWFkVmFsIDw9IGIubWluQ29vcmQpIHtcbiAgICAgIG5leHREaXIgPSAxO1xuICAgIH1cblxuICAgIHJldHVybiBiLmNlbGxzLm1hcCgoYykgPT4gKHtcbiAgICAgIHg6IGIuYXhpcyA9PT0gJ3gnID8gYy54ICsgbmV4dERpciA6IGMueCxcbiAgICAgIHk6IGIuYXhpcyA9PT0gJ3knID8gYy55ICsgbmV4dERpciA6IGMueSxcbiAgICB9KSk7XG4gIH1cblxuICBwcml2YXRlIHN0ZXBTaW5nbGVCYXJyaWVyKGI6IE1vdmluZ0JhcnJpZXIpOiB2b2lkIHtcbiAgICBjb25zdCBmaXJzdENvb3JkID0gYi5heGlzID09PSAneCcgPyBiLmNlbGxzWzBdLnggOiBiLmNlbGxzWzBdLnk7XG4gICAgaWYgKGIuZGlyID09PSAxICYmIGZpcnN0Q29vcmQgKyBiLmxlbmd0aCAtIDEgPj0gYi5tYXhDb29yZCkge1xuICAgICAgYi5kaXIgPSAtMTtcbiAgICB9IGVsc2UgaWYgKGIuZGlyID09PSAtMSAmJiBmaXJzdENvb3JkIDw9IGIubWluQ29vcmQpIHtcbiAgICAgIGIuZGlyID0gMTtcbiAgICB9XG5cbiAgICBjb25zdCBjYW5kaWRhdGVDZWxscyA9IGIuY2VsbHMubWFwKChjKSA9PiAoe1xuICAgICAgeDogYi5heGlzID09PSAneCcgPyBjLnggKyBiLmRpciA6IGMueCxcbiAgICAgIHk6IGIuYXhpcyA9PT0gJ3knID8gYy55ICsgYi5kaXIgOiBjLnksXG4gICAgfSkpO1xuXG4gICAgLy8gSWYgc3RlcHBpbmcgZGlyZWN0bHkgaW50byB0aGUgc2VycGVudCdzIGhlYWQgLT4gY3Jhc2hcbiAgICBjb25zdCBzbmFrZUhlYWQgPSB0aGlzLnNuYWtlWzBdO1xuICAgIGlmIChjYW5kaWRhdGVDZWxscy5zb21lKChjKSA9PiBjLnggPT09IHNuYWtlSGVhZC54ICYmIGMueSA9PT0gc25ha2VIZWFkLnkpKSB7XG4gICAgICBiLmNlbGxzID0gY2FuZGlkYXRlQ2VsbHM7XG4gICAgICB0aGlzLnRyaWdnZXJDcmFzaChzbmFrZUhlYWQpO1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIC8vIEJvdW5jZSBjbGVhbmx5IG9mZiBzZXJwZW50IGJvZHkvdGFpbCwgbm9kZXMsIG9yIG90aGVyIGJhcnJpZXJzIGZvciBmYWlyIHJlYWRhYmlsaXR5XG4gICAgY29uc3QgYmxvY2tlZEJ5VGFpbCA9IGNhbmRpZGF0ZUNlbGxzLnNvbWUoKGMpID0+XG4gICAgICB0aGlzLnNuYWtlLnNvbWUoKHMsIGlkeCkgPT4gaWR4ID4gMCAmJiBzLnggPT09IGMueCAmJiBzLnkgPT09IGMueSlcbiAgICApO1xuICAgIGNvbnN0IGJsb2NrZWRCeU5vZGUgPSBjYW5kaWRhdGVDZWxscy5zb21lKChjKSA9PlxuICAgICAgdGhpcy5ub2Rlcy5zb21lKChuKSA9PiBuLnggPT09IGMueCAmJiBuLnkgPT09IGMueSlcbiAgICApO1xuICAgIGNvbnN0IGJsb2NrZWRCeUJhcnJpZXIgPSBjYW5kaWRhdGVDZWxscy5zb21lKChjKSA9PlxuICAgICAgdGhpcy5iYXJyaWVycy5zb21lKChvdGhlcikgPT4gb3RoZXIuaWQgIT09IGIuaWQgJiYgb3RoZXIuY2VsbHMuc29tZSgob2MpID0+IG9jLnggPT09IGMueCAmJiBvYy55ID09PSBjLnkpKVxuICAgICk7XG5cbiAgICBpZiAoYmxvY2tlZEJ5VGFpbCB8fCBibG9ja2VkQnlOb2RlIHx8IGJsb2NrZWRCeUJhcnJpZXIpIHtcbiAgICAgIGIuZGlyID0gYi5kaXIgPT09IDEgPyAtMSA6IDE7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgYi5jZWxscyA9IGNhbmRpZGF0ZUNlbGxzO1xuICB9XG5cbiAgcHJpdmF0ZSBzcGF3bkJhcnJpZXIod2l0aFdhcm11cDogYm9vbGVhbik6IHZvaWQge1xuICAgIGNvbnN0IGhlYWQgPSB0aGlzLnNuYWtlWzBdO1xuICAgIGNvbnN0IGlzSG9yaXpvbnRhbCA9IHRoaXMuYmFycmllcnMubGVuZ3RoICUgMiA9PT0gMDtcbiAgICBjb25zdCBsZW5ndGggPSB0aGlzLmxldmVsID49IDMgJiYgdGhpcy5iYXJyaWVycy5sZW5ndGggJSAyID09PSAwID8gMyA6IDI7XG5cbiAgICBmb3IgKGxldCBhdHRlbXB0ID0gMDsgYXR0ZW1wdCA8IDQwOyBhdHRlbXB0KyspIHtcbiAgICAgIGNvbnN0IGF4aXM6ICd4JyB8ICd5JyA9IGlzSG9yaXpvbnRhbCA/ICd4JyA6ICd5JztcbiAgICAgIGNvbnN0IGZpeGVkQ29vcmQgPVxuICAgICAgICBheGlzID09PSAneCdcbiAgICAgICAgICA/IDIgKyBNYXRoLmZsb29yKE1hdGgucmFuZG9tKCkgKiAoR1JJRF9ST1dTIC0gNCkpXG4gICAgICAgICAgOiAyICsgTWF0aC5mbG9vcihNYXRoLnJhbmRvbSgpICogKEdSSURfQ09MUyAtIDQpKTtcblxuICAgICAgY29uc3QgbWF4U3BhbiA9IGF4aXMgPT09ICd4JyA/IEdSSURfQ09MUyAtIDIgOiBHUklEX1JPV1MgLSAyO1xuICAgICAgY29uc3QgdHJhY2tMZW4gPSA2ICsgTWF0aC5mbG9vcihNYXRoLnJhbmRvbSgpICogNSk7XG4gICAgICBjb25zdCBtaW5Db29yZCA9IDEgKyBNYXRoLmZsb29yKE1hdGgucmFuZG9tKCkgKiBNYXRoLm1heCgxLCBtYXhTcGFuIC0gdHJhY2tMZW4pKTtcbiAgICAgIGNvbnN0IG1heENvb3JkID0gTWF0aC5taW4obWF4U3BhbiwgbWluQ29vcmQgKyB0cmFja0xlbik7XG5cbiAgICAgIGNvbnN0IHN0YXJ0Q29vcmQgPSBtaW5Db29yZCArIE1hdGguZmxvb3IoTWF0aC5yYW5kb20oKSAqIE1hdGgubWF4KDEsIG1heENvb3JkIC0gbWluQ29vcmQgLSBsZW5ndGggKyAxKSk7XG4gICAgICBjb25zdCBjZWxsczogR3JpZFBvc1tdID0gW107XG4gICAgICBmb3IgKGxldCBpID0gMDsgaSA8IGxlbmd0aDsgaSsrKSB7XG4gICAgICAgIGNlbGxzLnB1c2goYXhpcyA9PT0gJ3gnID8geyB4OiBzdGFydENvb3JkICsgaSwgeTogZml4ZWRDb29yZCB9IDogeyB4OiBmaXhlZENvb3JkLCB5OiBzdGFydENvb3JkICsgaSB9KTtcbiAgICAgIH1cblxuICAgICAgLy8gRW5zdXJlIHNhZmUgZGlzdGFuY2UgZnJvbSBzZXJwZW50IGhlYWQgJiBub3Qgb3ZlcmxhcHBpbmcgc25ha2UsIG5vZGVzLCBvciBleGlzdGluZyBiYXJyaWVyc1xuICAgICAgY29uc3QgdG9vQ2xvc2VUb0hlYWQgPSBjZWxscy5zb21lKFxuICAgICAgICAoYykgPT4gTWF0aC5hYnMoYy54IC0gaGVhZC54KSArIE1hdGguYWJzKGMueSAtIGhlYWQueSkgPCA1XG4gICAgICApO1xuICAgICAgaWYgKHRvb0Nsb3NlVG9IZWFkKSBjb250aW51ZTtcblxuICAgICAgY29uc3Qgb3ZlcmxhcHNTbmFrZSA9IGNlbGxzLnNvbWUoKGMpID0+IHRoaXMuc25ha2Uuc29tZSgocykgPT4gcy54ID09PSBjLnggJiYgcy55ID09PSBjLnkpKTtcbiAgICAgIGNvbnN0IG92ZXJsYXBzTm9kZSA9IGNlbGxzLnNvbWUoKGMpID0+IHRoaXMubm9kZXMuc29tZSgobikgPT4gbi54ID09PSBjLnggJiYgbi55ID09PSBjLnkpKTtcbiAgICAgIGNvbnN0IG92ZXJsYXBzQmFycmllciA9IGNlbGxzLnNvbWUoKGMpID0+XG4gICAgICAgIHRoaXMuYmFycmllcnMuc29tZSgob2IpID0+IG9iLmNlbGxzLnNvbWUoKG9jKSA9PiBvYy54ID09PSBjLnggJiYgb2MueSA9PT0gYy55KSlcbiAgICAgICk7XG4gICAgICBpZiAob3ZlcmxhcHNTbmFrZSB8fCBvdmVybGFwc05vZGUgfHwgb3ZlcmxhcHNCYXJyaWVyKSBjb250aW51ZTtcblxuICAgICAgY29uc3QgYjogTW92aW5nQmFycmllciA9IHtcbiAgICAgICAgaWQ6IHRoaXMubmV4dEJhcnJpZXJJZCsrLFxuICAgICAgICBjZWxscyxcbiAgICAgICAgYXhpcyxcbiAgICAgICAgZGlyOiBNYXRoLnJhbmRvbSgpIDwgMC41ID8gMSA6IC0xLFxuICAgICAgICBtaW5Db29yZCxcbiAgICAgICAgbWF4Q29vcmQsXG4gICAgICAgIGZpeGVkQ29vcmQsXG4gICAgICAgIGxlbmd0aCxcbiAgICAgICAgc3RlcFRpbWVyOiAwLFxuICAgICAgICBzdGVwSW50ZXJ2YWw6IE1hdGgubWF4KDAuMTUsIHRoaXMuc3RlcEludGVydmFsICogMi4xKSxcbiAgICAgICAgd2FybXVwVGltZXI6IHdpdGhXYXJtdXAgPyAyLjEgOiAwLFxuICAgICAgICBodWU6IHRoaXMuYmFycmllcnMubGVuZ3RoICUgMiA9PT0gMCA/IENPTE9SX0NSSU1TT04gOiBDT0xPUl9NQUdFTlRBLFxuICAgICAgICBwdWxzZTogTWF0aC5yYW5kb20oKSAqIE1hdGguUEkgKiAyLFxuICAgICAgfTtcbiAgICAgIHRoaXMuYmFycmllcnMucHVzaChiKTtcbiAgICAgIGlmICh3aXRoV2FybXVwKSB7XG4gICAgICAgIHRoaXMuYXVkaW8ucGxheUJhcnJpZXJTcGF3bigpO1xuICAgICAgfVxuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgc3Bhd25Ob2RlKGtpbmQ6ICdjb3JlJyB8ICdvdmVyZHJpdmUnKTogdm9pZCB7XG4gICAgY29uc3QgY2FuZGlkYXRlczogR3JpZFBvc1tdID0gW107XG4gICAgZm9yIChsZXQgeSA9IDA7IHkgPCBHUklEX1JPV1M7IHkrKykge1xuICAgICAgZm9yIChsZXQgeCA9IDA7IHggPCBHUklEX0NPTFM7IHgrKykge1xuICAgICAgICBjb25zdCBvblNuYWtlID0gdGhpcy5zbmFrZS5zb21lKChzKSA9PiBzLnggPT09IHggJiYgcy55ID09PSB5KTtcbiAgICAgICAgY29uc3Qgb25Ob2RlID0gdGhpcy5ub2Rlcy5zb21lKChuKSA9PiBuLnggPT09IHggJiYgbi55ID09PSB5KTtcbiAgICAgICAgY29uc3Qgb25CYXJyaWVyID0gdGhpcy5iYXJyaWVycy5zb21lKChiKSA9PiBiLmNlbGxzLnNvbWUoKGMpID0+IGMueCA9PT0geCAmJiBjLnkgPT09IHkpKTtcbiAgICAgICAgaWYgKCFvblNuYWtlICYmICFvbk5vZGUgJiYgIW9uQmFycmllcikge1xuICAgICAgICAgIGNhbmRpZGF0ZXMucHVzaCh7IHgsIHkgfSk7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9XG5cbiAgICBpZiAoY2FuZGlkYXRlcy5sZW5ndGggPT09IDApIHJldHVybjtcblxuICAgIC8vIFByZWZlciBjZWxscyBub3QgZGlyZWN0bHkgb24gYW4gYWN0aXZlIGJhcnJpZXIncyBuZXh0IHN0ZXBcbiAgICBjb25zdCBzYWZlQ2FuZGlkYXRlcyA9IGNhbmRpZGF0ZXMuZmlsdGVyKChwb3MpID0+IHtcbiAgICAgIHJldHVybiAhdGhpcy5iYXJyaWVycy5zb21lKChiKSA9PlxuICAgICAgICB0aGlzLmdldE5leHRCYXJyaWVyQ2VsbHMoYikuc29tZSgobmMpID0+IG5jLnggPT09IHBvcy54ICYmIG5jLnkgPT09IHBvcy55KVxuICAgICAgKTtcbiAgICB9KTtcblxuICAgIGNvbnN0IHBvb2wgPSBzYWZlQ2FuZGlkYXRlcy5sZW5ndGggPiAwID8gc2FmZUNhbmRpZGF0ZXMgOiBjYW5kaWRhdGVzO1xuICAgIGNvbnN0IGNob3NlbiA9IHBvb2xbTWF0aC5mbG9vcihNYXRoLnJhbmRvbSgpICogcG9vbC5sZW5ndGgpXTtcblxuICAgIHRoaXMubm9kZXMucHVzaCh7XG4gICAgICB4OiBjaG9zZW4ueCxcbiAgICAgIHk6IGNob3Nlbi55LFxuICAgICAga2luZCxcbiAgICAgIHNwYXduVGltZTogdGhpcy50aW1lLFxuICAgICAgdHRsOiBraW5kID09PSAnb3ZlcmRyaXZlJyA/IDkuNSA6IDAsXG4gICAgICBwaGFzZTogMCxcbiAgICB9KTtcbiAgfVxuXG4gIHByaXZhdGUgdHJpZ2dlckNyYXNoKGNyYXNoR3JpZFBvczogR3JpZFBvcyk6IHZvaWQge1xuICAgIHRoaXMuc2NyZWVuID0gJ2dhbWVvdmVyJztcbiAgICB0aGlzLmdhbWVPdmVyUmV2ZWFsVGltZXIgPSAwO1xuICAgIHRoaXMuaGl0U3RvcFRpbWVyID0gMC4wODtcbiAgICB0aGlzLnNoYWtlVGltZXIgPSAwLjQ1O1xuICAgIHRoaXMuc2hha2VJbnRlbnNpdHkgPSAxMjtcbiAgICB0aGlzLmJvcmRlckZsYXNoID0gMS4yO1xuICAgIHRoaXMuYm9yZGVyRmxhc2hDb2xvciA9IENPTE9SX0NSSU1TT047XG5cbiAgICB0aGlzLmF1ZGlvLnNldE11c2ljQWN0aXZlKGZhbHNlKTtcbiAgICB0aGlzLmF1ZGlvLnBsYXlFeHBsb3Npb24oKTtcbiAgICBzZXRUb3VjaEdhbWVwYWQoZmFsc2UpO1xuXG4gICAgaWYgKHRoaXMuc2NvcmUgPiB0aGlzLmhpZ2hTY29yZSkge1xuICAgICAgdGhpcy5oaWdoU2NvcmUgPSB0aGlzLnNjb3JlO1xuICAgICAgdGhpcy5pc05ld0hpZ2hTY29yZSA9IHRydWU7XG4gICAgfVxuICAgIHZvaWQgc2F2ZUhpZ2hTY29yZSh0aGlzLmhpZ2hTY29yZSk7XG5cbiAgICAvLyBFeHBsb2RlIHNlcnBlbnQgc2VnbWVudHMgaW50byBnbG93aW5nIHZlY3RvciBmcmFnbWVudHNcbiAgICBjb25zdCBjbGFtcGVkUG9zID0ge1xuICAgICAgeDogTWF0aC5tYXgoMCwgTWF0aC5taW4oR1JJRF9DT0xTIC0gMSwgY3Jhc2hHcmlkUG9zLngpKSxcbiAgICAgIHk6IE1hdGgubWF4KDAsIE1hdGgubWluKEdSSURfUk9XUyAtIDEsIGNyYXNoR3JpZFBvcy55KSksXG4gICAgfTtcbiAgICBjb25zdCBvcmlnaW4gPSB0aGlzLmdyaWRUb1NjcmVlbihjbGFtcGVkUG9zLngsIGNsYW1wZWRQb3MueSk7XG5cbiAgICB0aGlzLnNob2Nrd2F2ZXMucHVzaCh7XG4gICAgICB4OiBvcmlnaW4ueCxcbiAgICAgIHk6IG9yaWdpbi55LFxuICAgICAgcmFkaXVzOiA2LFxuICAgICAgbWF4UmFkaXVzOiB0aGlzLmNlbGxTaXplICogNy41LFxuICAgICAgbGlmZTogMCxcbiAgICAgIG1heExpZmU6IDAuNzIsXG4gICAgICBjb2xvcjogQ09MT1JfQ1JJTVNPTixcbiAgICAgIGxpbmVXaWR0aDogMy41LFxuICAgIH0pO1xuICAgIHRoaXMuc2hvY2t3YXZlcy5wdXNoKHtcbiAgICAgIHg6IG9yaWdpbi54LFxuICAgICAgeTogb3JpZ2luLnksXG4gICAgICByYWRpdXM6IDQsXG4gICAgICBtYXhSYWRpdXM6IHRoaXMuY2VsbFNpemUgKiA1LFxuICAgICAgbGlmZTogMCxcbiAgICAgIG1heExpZmU6IDAuNTUsXG4gICAgICBjb2xvcjogQ09MT1JfQU1CRVIsXG4gICAgICBsaW5lV2lkdGg6IDIuNSxcbiAgICB9KTtcblxuICAgIHRoaXMuc3Bhd25CdXJzdChvcmlnaW4ueCwgb3JpZ2luLnksIENPTE9SX0NSSU1TT04sIDI4LCAzNDApO1xuICAgIHRoaXMuc3Bhd25CdXJzdChvcmlnaW4ueCwgb3JpZ2luLnksIENPTE9SX0NZQU4sIDE4LCAyODApO1xuXG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCB0aGlzLnNuYWtlLmxlbmd0aDsgaSsrKSB7XG4gICAgICBjb25zdCBzZWdQdCA9IHRoaXMuZ3JpZFRvU2NyZWVuKHRoaXMuc25ha2VbaV0ueCwgdGhpcy5zbmFrZVtpXS55KTtcbiAgICAgIGNvbnN0IHQgPSBpIC8gTWF0aC5tYXgoMSwgdGhpcy5zbmFrZS5sZW5ndGggLSAxKTtcbiAgICAgIGNvbnN0IGNvbCA9IHQgPCAwLjQ1ID8gQ09MT1JfQ1lBTiA6IHQgPCAwLjc1ID8gQ09MT1JfVklPTEVUIDogQ09MT1JfTUFHRU5UQTtcbiAgICAgIHRoaXMuc3Bhd25CdXJzdChzZWdQdC54LCBzZWdQdC55LCBjb2wsIGkgPT09IDAgPyAxMiA6IDQsIDIxMCk7XG4gICAgfVxuXG4gICAgdGhpcy50cmlnZ2VyVHVubmVsUHVsc2UoQ09MT1JfQ1JJTVNPTiwgMS40KTtcbiAgfVxuXG4gIHByaXZhdGUgc3Bhd25CdXJzdCh4OiBudW1iZXIsIHk6IG51bWJlciwgY29sb3I6IHN0cmluZywgY291bnQ6IG51bWJlciwgbWF4U3BlZWQ6IG51bWJlcik6IHZvaWQge1xuICAgIGNvbnN0IHNoYXBlczogVmVjdG9yUGFydGljbGVbJ3NoYXBlJ11bXSA9IFsnbGluZScsICd0cmknLCAnZGlhbW9uZCddO1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgY291bnQ7IGkrKykge1xuICAgICAgY29uc3QgYW5nbGUgPSBNYXRoLnJhbmRvbSgpICogTWF0aC5QSSAqIDI7XG4gICAgICBjb25zdCBzcGVlZCA9IG1heFNwZWVkICogKDAuMjUgKyBNYXRoLnJhbmRvbSgpICogMC43NSk7XG4gICAgICB0aGlzLnBhcnRpY2xlcy5wdXNoKHtcbiAgICAgICAgeCxcbiAgICAgICAgeSxcbiAgICAgICAgdng6IE1hdGguY29zKGFuZ2xlKSAqIHNwZWVkLFxuICAgICAgICB2eTogTWF0aC5zaW4oYW5nbGUpICogc3BlZWQsXG4gICAgICAgIGFuZ2xlOiBNYXRoLnJhbmRvbSgpICogTWF0aC5QSSAqIDIsXG4gICAgICAgIHZBbmdsZTogKE1hdGgucmFuZG9tKCkgLSAwLjUpICogMTQsXG4gICAgICAgIHNpemU6IDMgKyBNYXRoLnJhbmRvbSgpICogKHRoaXMuY2VsbFNpemUgKiAwLjM0KSxcbiAgICAgICAgbGlmZTogMCxcbiAgICAgICAgbWF4TGlmZTogMC40NSArIE1hdGgucmFuZG9tKCkgKiAwLjY1LFxuICAgICAgICBjb2xvcixcbiAgICAgICAgc2hhcGU6IHNoYXBlc1tpICUgc2hhcGVzLmxlbmd0aF0sXG4gICAgICB9KTtcbiAgICB9XG4gIH1cblxuICBwcml2YXRlIHRyaWdnZXJUdW5uZWxQdWxzZShjb2xvcjogc3RyaW5nLCBpbnRlbnNpdHk6IG51bWJlcik6IHZvaWQge1xuICAgIHRoaXMudHVubmVsUHVsc2VzLnB1c2goe1xuICAgICAgcHJvZ3Jlc3M6IDAsXG4gICAgICBzcGVlZDogMi4zLFxuICAgICAgY29sb3IsXG4gICAgICBpbnRlbnNpdHksXG4gICAgfSk7XG4gIH1cblxuICBwcml2YXRlIGdyaWRUb1NjcmVlbihneDogbnVtYmVyLCBneTogbnVtYmVyKTogeyB4OiBudW1iZXI7IHk6IG51bWJlciB9IHtcbiAgICByZXR1cm4ge1xuICAgICAgeDogdGhpcy5ib2FyZFJlY3QueCArIChneCArIDAuNSkgKiB0aGlzLmNlbGxTaXplLFxuICAgICAgeTogdGhpcy5ib2FyZFJlY3QueSArIChneSArIDAuNSkgKiB0aGlzLmNlbGxTaXplLFxuICAgIH07XG4gIH1cblxuICAvLyA9PT09PT09PT09PT09PT09PT09PSBSRU5ERVJJTkcgPT09PT09PT09PT09PT09PT09PT1cblxuICBwcml2YXRlIHJlbmRlcigpOiB2b2lkIHtcbiAgICBjb25zdCBjdHggPSB0aGlzLmN0eDtcbiAgICB0aGlzLmJ1dHRvbnMgPSBbXTtcblxuICAgIGN0eC5zYXZlKCk7XG4gICAgY3R4LnNjYWxlKHRoaXMuZHByLCB0aGlzLmRwcik7XG5cbiAgICAvLyBBcHBseSBzY3JlZW4gc2hha2UgZHVyaW5nIGNyYXNoXG4gICAgaWYgKHRoaXMuc2hha2VUaW1lciA+IDApIHtcbiAgICAgIGNvbnN0IG1hZyA9IHRoaXMuc2hha2VJbnRlbnNpdHkgKiAodGhpcy5zaGFrZVRpbWVyIC8gMC40NSk7XG4gICAgICBjb25zdCBzeCA9IChNYXRoLnJhbmRvbSgpIC0gMC41KSAqIDIgKiBtYWc7XG4gICAgICBjb25zdCBzeSA9IChNYXRoLnJhbmRvbSgpIC0gMC41KSAqIDIgKiBtYWc7XG4gICAgICBjdHgudHJhbnNsYXRlKHN4LCBzeSk7XG4gICAgfVxuXG4gICAgLy8gMS4gRGVlcCBzeW50aHdhdmUgZGFyayBiYWNrZ3JvdW5kXG4gICAgY29uc3QgYmdHcmFkID0gY3R4LmNyZWF0ZVJhZGlhbEdyYWRpZW50KFxuICAgICAgdGhpcy5ib2FyZFJlY3QueCArIHRoaXMuYm9hcmRSZWN0LncgKiAwLjUsXG4gICAgICB0aGlzLmJvYXJkUmVjdC55ICsgdGhpcy5ib2FyZFJlY3QuaCAqIDAuNSxcbiAgICAgIHRoaXMuYm9hcmRSZWN0LncgKiAwLjEsXG4gICAgICB0aGlzLmJvYXJkUmVjdC54ICsgdGhpcy5ib2FyZFJlY3QudyAqIDAuNSxcbiAgICAgIHRoaXMuYm9hcmRSZWN0LnkgKyB0aGlzLmJvYXJkUmVjdC5oICogMC41LFxuICAgICAgTWF0aC5tYXgodGhpcy52aWV3VywgdGhpcy52aWV3SCkgKiAwLjc4XG4gICAgKTtcbiAgICBiZ0dyYWQuYWRkQ29sb3JTdG9wKDAsICcjMGEwNTFkJyk7XG4gICAgYmdHcmFkLmFkZENvbG9yU3RvcCgwLjU1LCAnIzA3MDQxNicpO1xuICAgIGJnR3JhZC5hZGRDb2xvclN0b3AoMSwgQ09MT1JfQkcpO1xuICAgIGN0eC5maWxsU3R5bGUgPSBiZ0dyYWQ7XG4gICAgY3R4LmZpbGxSZWN0KC0yMCwgLTIwLCB0aGlzLnZpZXdXICsgNDAsIHRoaXMudmlld0ggKyA0MCk7XG5cbiAgICAvLyAyLiBQZXJzcGVjdGl2ZSB3aXJlZnJhbWUgdHVubmVsIGFyb3VuZCB0aGUgcGxheWZpZWxkXG4gICAgdGhpcy5yZW5kZXJQZXJzcGVjdGl2ZVR1bm5lbChjdHgpO1xuXG4gICAgLy8gMy4gUGxheWZpZWxkIGdyaWQgJiBnbG93aW5nIGFyZW5hIGJvcmRlclxuICAgIHRoaXMucmVuZGVyQXJlbmFHcmlkKGN0eCk7XG5cbiAgICAvLyA0LiBXb3JsZCBlbnRpdGllc1xuICAgIGlmICh0aGlzLnNjcmVlbiA9PT0gJ3RpdGxlJykge1xuICAgICAgdGhpcy5yZW5kZXJEZW1vRW50aXRpZXMoY3R4KTtcbiAgICB9IGVsc2Uge1xuICAgICAgdGhpcy5yZW5kZXJCYXJyaWVycyhjdHgpO1xuICAgICAgdGhpcy5yZW5kZXJOb2RlcyhjdHgpO1xuICAgICAgaWYgKHRoaXMuc2NyZWVuID09PSAncGxheWluZycgfHwgdGhpcy5nYW1lT3ZlclJldmVhbFRpbWVyIDwgMC4wOCkge1xuICAgICAgICB0aGlzLnJlbmRlclNlcnBlbnQoY3R4KTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICAvLyA1LiBTaG9ja3dhdmVzLCB2ZWN0b3Igc2hhdHRlciBwYXJ0aWNsZXMsIGZsb2F0aW5nIGNhbGxvdXRzXG4gICAgdGhpcy5yZW5kZXJGWChjdHgpO1xuXG4gICAgLy8gNi4gU3VidGxlIENSVCBzY2FubGluZSBzaGVlblxuICAgIHRoaXMucmVuZGVyU2NhbmxpbmVzKGN0eCk7XG5cbiAgICAvLyA3LiBDcmlzcCBIVURcbiAgICB0aGlzLnJlbmRlckhVRChjdHgpO1xuXG4gICAgLy8gOC4gT3ZlcmxheXMgKFRpdGxlLCBQYXVzZSwgR2FtZSBPdmVyKVxuICAgIGlmICh0aGlzLnNjcmVlbiA9PT0gJ3RpdGxlJykge1xuICAgICAgdGhpcy5yZW5kZXJUaXRsZU92ZXJsYXkoY3R4KTtcbiAgICB9IGVsc2UgaWYgKHRoaXMuc2NyZWVuID09PSAncGxheWluZycgJiYgdGhpcy5wYXVzZWQpIHtcbiAgICAgIHRoaXMucmVuZGVyUGF1c2VPdmVybGF5KGN0eCk7XG4gICAgfSBlbHNlIGlmICh0aGlzLnNjcmVlbiA9PT0gJ2dhbWVvdmVyJyAmJiB0aGlzLmdhbWVPdmVyUmV2ZWFsVGltZXIgPj0gMC40NSkge1xuICAgICAgdGhpcy5yZW5kZXJHYW1lT3Zlck92ZXJsYXkoY3R4KTtcbiAgICB9XG5cbiAgICBjdHgucmVzdG9yZSgpO1xuXG4gICAgLy8gVXBkYXRlIGN1cnNvciBmZWVkYmFja1xuICAgIHRoaXMuY2FudmFzLnN0eWxlLmN1cnNvciA9IHRoaXMuaG92ZXJCdXR0b25JZCA/ICdwb2ludGVyJyA6IHRoaXMuc2NyZWVuID09PSAncGxheWluZycgPyAnZGVmYXVsdCcgOiAncG9pbnRlcic7XG4gIH1cblxuICBwcml2YXRlIHJlbmRlclBlcnNwZWN0aXZlVHVubmVsKGN0eDogQ2FudmFzUmVuZGVyaW5nQ29udGV4dDJEKTogdm9pZCB7XG4gICAgY29uc3QgYnggPSB0aGlzLmJvYXJkUmVjdC54O1xuICAgIGNvbnN0IGJ5ID0gdGhpcy5ib2FyZFJlY3QueTtcbiAgICBjb25zdCBidyA9IHRoaXMuYm9hcmRSZWN0Lnc7XG4gICAgY29uc3QgYmggPSB0aGlzLmJvYXJkUmVjdC5oO1xuICAgIGNvbnN0IGN4ID0gYnggKyBidyAqIDAuNTtcbiAgICBjb25zdCBjeSA9IGJ5ICsgYmggKiAwLjU7XG5cbiAgICBjb25zdCBiZWF0ID0gdGhpcy5hdWRpby5nZXRCZWF0UHVsc2UoKTtcbiAgICBjb25zdCBpZGxlV2F2ZSA9IDAuNSArIDAuNSAqIE1hdGguc2luKHRoaXMudGltZSAqIDIuNCk7XG4gICAgY29uc3QgcHVsc2VCYXNlID0gTWF0aC5tYXgoYmVhdCwgaWRsZVdhdmUgKiAwLjQ1KTtcblxuICAgIGN0eC5zYXZlKCk7XG4gICAgY3R4Lmdsb2JhbENvbXBvc2l0ZU9wZXJhdGlvbiA9ICdsaWdodGVyJztcblxuICAgIC8vIFJhZGlhbCBwZXJzcGVjdGl2ZSB0dW5uZWwgc3Bva2VzIGZyb20gYm9hcmQgcGVyaW1ldGVyIG91dHdhcmRcbiAgICBjb25zdCBzcG9rZUZyYWN0aW9ucyA9IFswLCAwLjI1LCAwLjUsIDAuNzUsIDFdO1xuICAgIGNvbnN0IHBlcmltZXRlclB0czogeyB4OiBudW1iZXI7IHk6IG51bWJlciB9W10gPSBbXTtcblxuICAgIGZvciAoY29uc3QgZiBvZiBzcG9rZUZyYWN0aW9ucykgcGVyaW1ldGVyUHRzLnB1c2goeyB4OiBieCArIGJ3ICogZiwgeTogYnkgfSk7IC8vIHRvcFxuICAgIGZvciAobGV0IGkgPSAxOyBpIDwgc3Bva2VGcmFjdGlvbnMubGVuZ3RoOyBpKyspIHBlcmltZXRlclB0cy5wdXNoKHsgeDogYnggKyBidywgeTogYnkgKyBiaCAqIHNwb2tlRnJhY3Rpb25zW2ldIH0pOyAvLyByaWdodFxuICAgIGZvciAobGV0IGkgPSAxOyBpIDwgc3Bva2VGcmFjdGlvbnMubGVuZ3RoOyBpKyspIHBlcmltZXRlclB0cy5wdXNoKHsgeDogYnggKyBidyAqICgxIC0gc3Bva2VGcmFjdGlvbnNbaV0pLCB5OiBieSArIGJoIH0pOyAvLyBib3R0b21cbiAgICBmb3IgKGxldCBpID0gMTsgaSA8IHNwb2tlRnJhY3Rpb25zLmxlbmd0aCAtIDE7IGkrKykgcGVyaW1ldGVyUHRzLnB1c2goeyB4OiBieCwgeTogYnkgKyBiaCAqICgxIC0gc3Bva2VGcmFjdGlvbnNbaV0pIH0pOyAvLyBsZWZ0XG5cbiAgICBjb25zdCBvdXRlclNjYWxlID0gMi42O1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgcGVyaW1ldGVyUHRzLmxlbmd0aDsgaSsrKSB7XG4gICAgICBjb25zdCBwID0gcGVyaW1ldGVyUHRzW2ldO1xuICAgICAgY29uc3Qgb3ggPSBjeCArIChwLnggLSBjeCkgKiBvdXRlclNjYWxlO1xuICAgICAgY29uc3Qgb3kgPSBjeSArIChwLnkgLSBjeSkgKiBvdXRlclNjYWxlO1xuXG4gICAgICBjb25zdCBncmFkID0gY3R4LmNyZWF0ZUxpbmVhckdyYWRpZW50KHAueCwgcC55LCBveCwgb3kpO1xuICAgICAgY29uc3QgaXNDb3JuZXIgPSBpICUgNCA9PT0gMDtcbiAgICAgIGNvbnN0IGFscGhhID0gKGlzQ29ybmVyID8gMC41MiA6IDAuMjgpICsgcHVsc2VCYXNlICogMC4yMjtcbiAgICAgIGdyYWQuYWRkQ29sb3JTdG9wKDAsIGByZ2JhKDAsIDI0NSwgMjU1LCAke2FscGhhICogMC44NX0pYCk7XG4gICAgICBncmFkLmFkZENvbG9yU3RvcCgwLjM1LCBgcmdiYSgxNTcsIDc4LCAyMjEsICR7YWxwaGF9KWApO1xuICAgICAgZ3JhZC5hZGRDb2xvclN0b3AoMC43NSwgYHJnYmEoMjU1LCA0MywgMjE0LCAke2FscGhhICogMC42NX0pYCk7XG4gICAgICBncmFkLmFkZENvbG9yU3RvcCgxLCAncmdiYSgwLCAyNDUsIDI1NSwgMC4wOCknKTtcblxuICAgICAgY3R4LnN0cm9rZVN0eWxlID0gZ3JhZDtcbiAgICAgIGN0eC5saW5lV2lkdGggPSBpc0Nvcm5lciA/IDIuMCA6IDEuMjU7XG4gICAgICBjdHguYmVnaW5QYXRoKCk7XG4gICAgICBjdHgubW92ZVRvKHAueCwgcC55KTtcbiAgICAgIGN0eC5saW5lVG8ob3gsIG95KTtcbiAgICAgIGN0eC5zdHJva2UoKTtcbiAgICB9XG5cbiAgICAvLyBDb25jZW50cmljIHJlY2VkaW5nIGRlcHRoIHJpbmdzXG4gICAgY29uc3QgcmluZ0NvdW50ID0gNjtcbiAgICBmb3IgKGxldCByID0gMTsgciA8PSByaW5nQ291bnQ7IHIrKykge1xuICAgICAgY29uc3QgZGVwdGggPSByIC8gcmluZ0NvdW50O1xuICAgICAgY29uc3Qgc2NhbGUgPSAxICsgTWF0aC5wb3coZGVwdGgsIDEuMzgpICogMS4xNTtcbiAgICAgIGNvbnN0IHJ4ID0gY3ggLSAoYncgKiBzY2FsZSkgKiAwLjU7XG4gICAgICBjb25zdCByeSA9IGN5IC0gKGJoICogc2NhbGUpICogMC41O1xuICAgICAgY29uc3QgcncgPSBidyAqIHNjYWxlO1xuICAgICAgY29uc3QgcmggPSBiaCAqIHNjYWxlO1xuXG4gICAgICBsZXQgcmluZ0NvbG9yID0gciAlIDIgPT09IDAgPyBDT0xPUl9NQUdFTlRBIDogQ09MT1JfVklPTEVUO1xuICAgICAgbGV0IHJpbmdBbHBoYSA9IDAuMjIgKyBwdWxzZUJhc2UgKiAwLjE4O1xuICAgICAgbGV0IGxpbmVXID0gMS40O1xuXG4gICAgICAvLyBDaGVjayBhY3RpdmUgdHVubmVsIHB1bHNlcyBzd2VlcGluZyBvdXR3YXJkXG4gICAgICBmb3IgKGNvbnN0IHRwIG9mIHRoaXMudHVubmVsUHVsc2VzKSB7XG4gICAgICAgIGNvbnN0IGRpc3QgPSBNYXRoLmFicyh0cC5wcm9ncmVzcyAtIGRlcHRoKTtcbiAgICAgICAgaWYgKGRpc3QgPCAwLjI2KSB7XG4gICAgICAgICAgY29uc3QgYm9vc3QgPSAoMSAtIGRpc3QgLyAwLjI2KSAqIHRwLmludGVuc2l0eTtcbiAgICAgICAgICByaW5nQWxwaGEgPSBNYXRoLm1pbigwLjk4LCByaW5nQWxwaGEgKyBib29zdCAqIDAuNzIpO1xuICAgICAgICAgIGxpbmVXICs9IGJvb3N0ICogMi42O1xuICAgICAgICAgIHJpbmdDb2xvciA9IHRwLmNvbG9yO1xuICAgICAgICB9XG4gICAgICB9XG5cbiAgICAgIGN0eC5zdHJva2VTdHlsZSA9IHJpbmdDb2xvcjtcbiAgICAgIGN0eC5nbG9iYWxBbHBoYSA9IHJpbmdBbHBoYTtcbiAgICAgIGN0eC5saW5lV2lkdGggPSBsaW5lVztcbiAgICAgIGN0eC5zdHJva2VSZWN0KHJ4LCByeSwgcncsIHJoKTtcbiAgICB9XG5cbiAgICBjdHgucmVzdG9yZSgpO1xuICB9XG5cbiAgcHJpdmF0ZSByZW5kZXJBcmVuYUdyaWQoY3R4OiBDYW52YXNSZW5kZXJpbmdDb250ZXh0MkQpOiB2b2lkIHtcbiAgICBjb25zdCB7IHgsIHksIHcsIGggfSA9IHRoaXMuYm9hcmRSZWN0O1xuICAgIGNvbnN0IGNzID0gdGhpcy5jZWxsU2l6ZTtcblxuICAgIC8vIERhcmsgaW50ZXJpb3IgcGxhdGUgc28gZ2FtZSBlbGVtZW50cyBwb3AgY2xlYW5seVxuICAgIGN0eC5maWxsU3R5bGUgPSAncmdiYSg1LCA1LCAxNiwgMC45MiknO1xuICAgIGN0eC5maWxsUmVjdCh4LCB5LCB3LCBoKTtcblxuICAgIC8vIFN1YnRsZSBwdWxzaW5nIGludGVyaW9yIGdyaWQgbGluZXNcbiAgICBjb25zdCBncmlkUHVsc2UgPSAwLjE2ICsgMC4wNSAqIE1hdGguc2luKHRoaXMudGltZSAqIDIuNSk7XG4gICAgY3R4LnN0cm9rZVN0eWxlID0gYHJnYmEoMTIwLCA2MiwgMjI1LCAke2dyaWRQdWxzZX0pYDtcbiAgICBjdHgubGluZVdpZHRoID0gMTtcbiAgICBjdHguYmVnaW5QYXRoKCk7XG4gICAgZm9yIChsZXQgYyA9IDE7IGMgPCBHUklEX0NPTFM7IGMrKykge1xuICAgICAgY29uc3QgZ3ggPSBNYXRoLmZsb29yKHggKyBjICogY3MpICsgMC41O1xuICAgICAgY3R4Lm1vdmVUbyhneCwgeSk7XG4gICAgICBjdHgubGluZVRvKGd4LCB5ICsgaCk7XG4gICAgfVxuICAgIGZvciAobGV0IHIgPSAxOyByIDwgR1JJRF9ST1dTOyByKyspIHtcbiAgICAgIGNvbnN0IGd5ID0gTWF0aC5mbG9vcih5ICsgciAqIGNzKSArIDAuNTtcbiAgICAgIGN0eC5tb3ZlVG8oeCwgZ3kpO1xuICAgICAgY3R4LmxpbmVUbyh4ICsgdywgZ3kpO1xuICAgIH1cbiAgICBjdHguc3Ryb2tlKCk7XG5cbiAgICAvLyBDcmlzcCB2ZXJ0ZXggY3Jvc3NlcyBldmVyeSAyIGNlbGxzXG4gICAgY3R4LmZpbGxTdHlsZSA9IGByZ2JhKDAsIDI0NSwgMjU1LCAkezAuMTggKyB0aGlzLmJvcmRlckZsYXNoICogMC4yNX0pYDtcbiAgICBmb3IgKGxldCBjID0gMjsgYyA8IEdSSURfQ09MUzsgYyArPSAyKSB7XG4gICAgICBmb3IgKGxldCByID0gMjsgciA8IEdSSURfUk9XUzsgciArPSAyKSB7XG4gICAgICAgIGNvbnN0IHZ4ID0geCArIGMgKiBjcztcbiAgICAgICAgY29uc3QgdnkgPSB5ICsgciAqIGNzO1xuICAgICAgICBjdHguZmlsbFJlY3QodnggLSAxLCB2eSAtIDEsIDIsIDIpO1xuICAgICAgfVxuICAgIH1cblxuICAgIC8vIEFyZW5hIGJvcmRlciB3aXRoIG5lb24gZ2xvdyArIGZsYXNoIG9uIG5vZGUgcGlja3VwXG4gICAgY3R4LnNhdmUoKTtcbiAgICBjdHguZ2xvYmFsQ29tcG9zaXRlT3BlcmF0aW9uID0gJ2xpZ2h0ZXInO1xuICAgIGNvbnN0IGZsYXNoID0gTWF0aC5taW4oMSwgdGhpcy5ib3JkZXJGbGFzaCk7XG4gICAgY29uc3QgYm9yZGVyQ29sb3IgPSBmbGFzaCA+IDAuMTUgPyB0aGlzLmJvcmRlckZsYXNoQ29sb3IgOiBDT0xPUl9DWUFOO1xuXG4gICAgY3R4LnN0cm9rZVN0eWxlID0gYm9yZGVyQ29sb3I7XG4gICAgY3R4Lmdsb2JhbEFscGhhID0gMC4zNSArIGZsYXNoICogMC41O1xuICAgIGN0eC5saW5lV2lkdGggPSA2ICsgZmxhc2ggKiA2O1xuICAgIGN0eC5zdHJva2VSZWN0KHgsIHksIHcsIGgpO1xuXG4gICAgY3R4LnN0cm9rZVN0eWxlID0gQ09MT1JfV0hJVEU7XG4gICAgY3R4Lmdsb2JhbEFscGhhID0gMC44ICsgZmxhc2ggKiAwLjI7XG4gICAgY3R4LmxpbmVXaWR0aCA9IDI7XG4gICAgY3R4LnN0cm9rZVJlY3QoeCwgeSwgdywgaCk7XG4gICAgY3R4LnJlc3RvcmUoKTtcbiAgfVxuXG4gIHByaXZhdGUgcmVuZGVyRGVtb0VudGl0aWVzKGN0eDogQ2FudmFzUmVuZGVyaW5nQ29udGV4dDJEKTogdm9pZCB7XG4gICAgLy8gRHJhdyBkZW1vIHRhcmdldCBub2RlXG4gICAgY29uc3QgdGFyZ2V0UHQgPSB0aGlzLmdyaWRUb1NjcmVlbih0aGlzLmRlbW9UYXJnZXQueCwgdGhpcy5kZW1vVGFyZ2V0LnkpO1xuICAgIHRoaXMuZHJhd0RpYW1vbmROb2RlKGN0eCwgdGFyZ2V0UHQueCwgdGFyZ2V0UHQueSwgdGhpcy5jZWxsU2l6ZSAqIDAuMzgsIENPTE9SX0FNQkVSLCB0aGlzLnRpbWUgKiAyLjUpO1xuXG4gICAgLy8gRHJhdyBzbW9vdGhseSBpbnRlcnBvbGF0ZWQgZGVtbyBzZXJwZW50XG4gICAgY29uc3QgdCA9IE1hdGgubWluKDEsIHRoaXMuZGVtb1N0ZXBUaW1lciAvIDAuMTIpO1xuICAgIHRoaXMuZHJhd1ZlY3RvclNlcnBlbnQoY3R4LCB0aGlzLmRlbW9TbmFrZSwgdGhpcy5kZW1vUHJldlNuYWtlLCB0aGlzLmRlbW9EaXIsIHQsIFtdKTtcbiAgfVxuXG4gIHByaXZhdGUgcmVuZGVyTm9kZXMoY3R4OiBDYW52YXNSZW5kZXJpbmdDb250ZXh0MkQpOiB2b2lkIHtcbiAgICBmb3IgKGNvbnN0IG5vZGUgb2YgdGhpcy5ub2Rlcykge1xuICAgICAgY29uc3QgcHQgPSB0aGlzLmdyaWRUb1NjcmVlbihub2RlLngsIG5vZGUueSk7XG4gICAgICBjb25zdCBpc0JvbnVzID0gbm9kZS5raW5kID09PSAnb3ZlcmRyaXZlJztcbiAgICAgIGNvbnN0IGJhc2VSID0gdGhpcy5jZWxsU2l6ZSAqIChpc0JvbnVzID8gMC40NCA6IDAuMzYpO1xuICAgICAgY29uc3QgY29sb3IgPSBpc0JvbnVzID8gQ09MT1JfQ1lBTiA6IENPTE9SX0FNQkVSO1xuXG4gICAgICB0aGlzLmRyYXdEaWFtb25kTm9kZShjdHgsIHB0LngsIHB0LnksIGJhc2VSLCBjb2xvciwgbm9kZS5waGFzZSk7XG5cbiAgICAgIGlmIChpc0JvbnVzKSB7XG4gICAgICAgIC8vIE9yYml0aW5nIG91dGVyIHByaXNtICsgY291bnRkb3duIHJpbmdcbiAgICAgICAgY29uc3QgZnJhYyA9IE1hdGgubWF4KDAsIG5vZGUudHRsIC8gOS41KTtcbiAgICAgICAgY3R4LnNhdmUoKTtcbiAgICAgICAgY3R4Lmdsb2JhbENvbXBvc2l0ZU9wZXJhdGlvbiA9ICdsaWdodGVyJztcbiAgICAgICAgY3R4LnN0cm9rZVN0eWxlID0gQ09MT1JfTUFHRU5UQTtcbiAgICAgICAgY3R4LmxpbmVXaWR0aCA9IDIuMjtcbiAgICAgICAgY3R4LmJlZ2luUGF0aCgpO1xuICAgICAgICBjdHguYXJjKHB0LngsIHB0LnksIGJhc2VSICogMS40NSwgLU1hdGguUEkgLyAyLCAtTWF0aC5QSSAvIDIgKyBNYXRoLlBJICogMiAqIGZyYWMpO1xuICAgICAgICBjdHguc3Ryb2tlKCk7XG4gICAgICAgIGN0eC5yZXN0b3JlKCk7XG4gICAgICB9XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSBkcmF3RGlhbW9uZE5vZGUoXG4gICAgY3R4OiBDYW52YXNSZW5kZXJpbmdDb250ZXh0MkQsXG4gICAgY3g6IG51bWJlcixcbiAgICBjeTogbnVtYmVyLFxuICAgIHJhZGl1czogbnVtYmVyLFxuICAgIGNvbG9yOiBzdHJpbmcsXG4gICAgcGhhc2U6IG51bWJlclxuICApOiB2b2lkIHtcbiAgICBjb25zdCBwdWxzZSA9IDEgKyAwLjE0ICogTWF0aC5zaW4ocGhhc2UgKiAxLjcpO1xuICAgIGNvbnN0IHIgPSByYWRpdXMgKiBwdWxzZTtcblxuICAgIGN0eC5zYXZlKCk7XG4gICAgY3R4LnRyYW5zbGF0ZShjeCwgY3kpO1xuICAgIGN0eC5nbG9iYWxDb21wb3NpdGVPcGVyYXRpb24gPSAnbGlnaHRlcic7XG5cbiAgICAvLyBPdXRlciByb3RhdGluZyByaW5nIGRpYW1vbmRcbiAgICBjdHguc2F2ZSgpO1xuICAgIGN0eC5yb3RhdGUocGhhc2UgKiAwLjgpO1xuICAgIGN0eC5zdHJva2VTdHlsZSA9IGNvbG9yO1xuICAgIGN0eC5nbG9iYWxBbHBoYSA9IDAuNDU7XG4gICAgY3R4LmxpbmVXaWR0aCA9IDMuNTtcbiAgICBjdHguYmVnaW5QYXRoKCk7XG4gICAgY3R4Lm1vdmVUbygwLCAtciAqIDEuMjUpO1xuICAgIGN0eC5saW5lVG8ociAqIDEuMjUsIDApO1xuICAgIGN0eC5saW5lVG8oMCwgciAqIDEuMjUpO1xuICAgIGN0eC5saW5lVG8oLXIgKiAxLjI1LCAwKTtcbiAgICBjdHguY2xvc2VQYXRoKCk7XG4gICAgY3R4LnN0cm9rZSgpO1xuXG4gICAgY3R4LnN0cm9rZVN0eWxlID0gQ09MT1JfV0hJVEU7XG4gICAgY3R4Lmdsb2JhbEFscGhhID0gMC44NTtcbiAgICBjdHgubGluZVdpZHRoID0gMS40O1xuICAgIGN0eC5zdHJva2UoKTtcbiAgICBjdHgucmVzdG9yZSgpO1xuXG4gICAgLy8gSW5uZXIgY291bnRlci1yb3RhdGluZyBicmlnaHQgY29yZVxuICAgIGN0eC5zYXZlKCk7XG4gICAgY3R4LnJvdGF0ZSgtcGhhc2UgKiAxLjIpO1xuICAgIGN0eC5maWxsU3R5bGUgPSBjb2xvcjtcbiAgICBjdHguZ2xvYmFsQWxwaGEgPSAwLjM1O1xuICAgIGN0eC5iZWdpblBhdGgoKTtcbiAgICBjdHgubW92ZVRvKDAsIC1yICogMC43OCk7XG4gICAgY3R4LmxpbmVUbyhyICogMC43OCwgMCk7XG4gICAgY3R4LmxpbmVUbygwLCByICogMC43OCk7XG4gICAgY3R4LmxpbmVUbygtciAqIDAuNzgsIDApO1xuICAgIGN0eC5jbG9zZVBhdGgoKTtcbiAgICBjdHguZmlsbCgpO1xuXG4gICAgY3R4LnN0cm9rZVN0eWxlID0gQ09MT1JfV0hJVEU7XG4gICAgY3R4Lmdsb2JhbEFscGhhID0gMC45NTtcbiAgICBjdHgubGluZVdpZHRoID0gMS42O1xuICAgIGN0eC5zdHJva2UoKTtcbiAgICBjdHgucmVzdG9yZSgpO1xuXG4gICAgY3R4LnJlc3RvcmUoKTtcbiAgfVxuXG4gIHByaXZhdGUgcmVuZGVyQmFycmllcnMoY3R4OiBDYW52YXNSZW5kZXJpbmdDb250ZXh0MkQpOiB2b2lkIHtcbiAgICBjb25zdCBjcyA9IHRoaXMuY2VsbFNpemU7XG5cbiAgICBmb3IgKGNvbnN0IGIgb2YgdGhpcy5iYXJyaWVycykge1xuICAgICAgLy8gMS4gUGF0cm9sIGNvcnJpZG9yIHRyYWNrIHJhaWxcbiAgICAgIGNvbnN0IHN0YXJ0VHJhY2sgPVxuICAgICAgICBiLmF4aXMgPT09ICd4J1xuICAgICAgICAgID8gdGhpcy5ncmlkVG9TY3JlZW4oYi5taW5Db29yZCwgYi5maXhlZENvb3JkKVxuICAgICAgICAgIDogdGhpcy5ncmlkVG9TY3JlZW4oYi5maXhlZENvb3JkLCBiLm1pbkNvb3JkKTtcbiAgICAgIGNvbnN0IGVuZFRyYWNrID1cbiAgICAgICAgYi5heGlzID09PSAneCdcbiAgICAgICAgICA/IHRoaXMuZ3JpZFRvU2NyZWVuKGIubWF4Q29vcmQsIGIuZml4ZWRDb29yZClcbiAgICAgICAgICA6IHRoaXMuZ3JpZFRvU2NyZWVuKGIuZml4ZWRDb29yZCwgYi5tYXhDb29yZCk7XG5cbiAgICAgIGN0eC5zYXZlKCk7XG4gICAgICBjdHguc3Ryb2tlU3R5bGUgPSAncmdiYSgyNTUsIDQyLCAxMDksIDAuMjUpJztcbiAgICAgIGN0eC5saW5lV2lkdGggPSAxLjU7XG4gICAgICBjdHguc2V0TGluZURhc2goWzQsIDZdKTtcbiAgICAgIGN0eC5iZWdpblBhdGgoKTtcbiAgICAgIGN0eC5tb3ZlVG8oc3RhcnRUcmFjay54LCBzdGFydFRyYWNrLnkpO1xuICAgICAgY3R4LmxpbmVUbyhlbmRUcmFjay54LCBlbmRUcmFjay55KTtcbiAgICAgIGN0eC5zdHJva2UoKTtcbiAgICAgIGN0eC5zZXRMaW5lRGFzaChbXSk7XG5cbiAgICAgIC8vIFRyYWNrIGVuZHBvaW50IGRpYW1vbmRzXG4gICAgICBmb3IgKGNvbnN0IGVwIG9mIFtzdGFydFRyYWNrLCBlbmRUcmFja10pIHtcbiAgICAgICAgY3R4LmZpbGxTdHlsZSA9ICdyZ2JhKDI1NSwgNDIsIDEwOSwgMC40NSknO1xuICAgICAgICBjdHguYmVnaW5QYXRoKCk7XG4gICAgICAgIGN0eC5tb3ZlVG8oZXAueCwgZXAueSAtIDMuNSk7XG4gICAgICAgIGN0eC5saW5lVG8oZXAueCArIDMuNSwgZXAueSk7XG4gICAgICAgIGN0eC5saW5lVG8oZXAueCwgZXAueSArIDMuNSk7XG4gICAgICAgIGN0eC5saW5lVG8oZXAueCAtIDMuNSwgZXAueSk7XG4gICAgICAgIGN0eC5jbG9zZVBhdGgoKTtcbiAgICAgICAgY3R4LmZpbGwoKTtcbiAgICAgIH1cblxuICAgICAgLy8gMi4gTmV4dC1zdGVwIHRlbGVncmFwaCBnaG9zdCBvdXRsaW5lIChkdXJpbmcgc2Vjb25kIGhhbGYgb2Ygc3RlcCBpbnRlcnZhbClcbiAgICAgIGNvbnN0IGNoYXJnZSA9IGIud2FybXVwVGltZXIgPiAwID8gMCA6IGIuc3RlcFRpbWVyIC8gYi5zdGVwSW50ZXJ2YWw7XG4gICAgICBpZiAoYi53YXJtdXBUaW1lciA8PSAwICYmIGNoYXJnZSA+PSAwLjQ1KSB7XG4gICAgICAgIGNvbnN0IG5leHRDZWxscyA9IHRoaXMuZ2V0TmV4dEJhcnJpZXJDZWxscyhiKTtcbiAgICAgICAgY29uc3QgdGVsZWdyYXBoQWxwaGEgPSAwLjI1ICsgKChjaGFyZ2UgLSAwLjQ1KSAvIDAuNTUpICogMC41NTtcbiAgICAgICAgY3R4LnN0cm9rZVN0eWxlID0gYHJnYmEoMjU1LCAxOTAsIDExLCAke3RlbGVncmFwaEFscGhhfSlgO1xuICAgICAgICBjdHgubGluZVdpZHRoID0gMS42O1xuICAgICAgICBjdHguc2V0TGluZURhc2goWzMsIDNdKTtcbiAgICAgICAgZm9yIChjb25zdCBuYyBvZiBuZXh0Q2VsbHMpIHtcbiAgICAgICAgICBjb25zdCBpc09jY3VwaWVkTm93ID0gYi5jZWxscy5zb21lKChjKSA9PiBjLnggPT09IG5jLnggJiYgYy55ID09PSBuYy55KTtcbiAgICAgICAgICBpZiAoaXNPY2N1cGllZE5vdykgY29udGludWU7XG4gICAgICAgICAgY29uc3QgeDAgPSB0aGlzLmJvYXJkUmVjdC54ICsgbmMueCAqIGNzICsgY3MgKiAwLjE0O1xuICAgICAgICAgIGNvbnN0IHkwID0gdGhpcy5ib2FyZFJlY3QueSArIG5jLnkgKiBjcyArIGNzICogMC4xNDtcbiAgICAgICAgICBjb25zdCBzeiA9IGNzICogMC43MjtcbiAgICAgICAgICBjdHguc3Ryb2tlUmVjdCh4MCwgeTAsIHN6LCBzeik7XG4gICAgICAgIH1cbiAgICAgICAgY3R4LnNldExpbmVEYXNoKFtdKTtcbiAgICAgIH1cblxuICAgICAgLy8gMy4gQmFycmllciBib2R5IHdpcmVmcmFtZVxuICAgICAgY3R4Lmdsb2JhbENvbXBvc2l0ZU9wZXJhdGlvbiA9ICdsaWdodGVyJztcbiAgICAgIGNvbnN0IGlzV2FybWluZyA9IGIud2FybXVwVGltZXIgPiAwO1xuICAgICAgY29uc3QgZmxpY2tlciA9IGlzV2FybWluZyA/IChNYXRoLnNpbih0aGlzLnRpbWUgKiAyNCkgPiAwID8gMC41NSA6IDAuMikgOiAxO1xuXG4gICAgICBjb25zdCBtaW5DZWxsID0gYi5jZWxsc1swXTtcbiAgICAgIGNvbnN0IG1heENlbGwgPSBiLmNlbGxzW2IuY2VsbHMubGVuZ3RoIC0gMV07XG4gICAgICBjb25zdCBwYWQgPSBjcyAqIDAuMTI7XG4gICAgICBjb25zdCByeCA9IHRoaXMuYm9hcmRSZWN0LnggKyBtaW5DZWxsLnggKiBjcyArIHBhZDtcbiAgICAgIGNvbnN0IHJ5ID0gdGhpcy5ib2FyZFJlY3QueSArIG1pbkNlbGwueSAqIGNzICsgcGFkO1xuICAgICAgY29uc3QgcncgPSAobWF4Q2VsbC54IC0gbWluQ2VsbC54ICsgMSkgKiBjcyAtIHBhZCAqIDI7XG4gICAgICBjb25zdCByaCA9IChtYXhDZWxsLnkgLSBtaW5DZWxsLnkgKyAxKSAqIGNzIC0gcGFkICogMjtcblxuICAgICAgLy8gT3V0ZXIgbmVvbiBnbG93XG4gICAgICBjdHguc3Ryb2tlU3R5bGUgPSBiLmh1ZTtcbiAgICAgIGN0eC5nbG9iYWxBbHBoYSA9IDAuNDIgKiBmbGlja2VyO1xuICAgICAgY3R4LmxpbmVXaWR0aCA9IDY7XG4gICAgICBjdHguc3Ryb2tlUmVjdChyeCwgcnksIHJ3LCByaCk7XG5cbiAgICAgIC8vIEZpbGwgdGludFxuICAgICAgY3R4LmZpbGxTdHlsZSA9IGIuaHVlO1xuICAgICAgY3R4Lmdsb2JhbEFscGhhID0gKGlzV2FybWluZyA/IDAuMDggOiAwLjE4KSAqIGZsaWNrZXI7XG4gICAgICBjdHguZmlsbFJlY3QocngsIHJ5LCBydywgcmgpO1xuXG4gICAgICAvLyBTaGFycCB3aXJlZnJhbWUgb3V0bGluZSAmIFgtYnJhY2luZyBwZXIgY2VsbFxuICAgICAgY3R4LnN0cm9rZVN0eWxlID0gaXNXYXJtaW5nID8gQ09MT1JfQU1CRVIgOiBDT0xPUl9XSElURTtcbiAgICAgIGN0eC5nbG9iYWxBbHBoYSA9IDAuOSAqIGZsaWNrZXI7XG4gICAgICBjdHgubGluZVdpZHRoID0gMS44O1xuICAgICAgY3R4LnN0cm9rZVJlY3QocngsIHJ5LCBydywgcmgpO1xuXG4gICAgICBjdHguc3Ryb2tlU3R5bGUgPSBiLmh1ZTtcbiAgICAgIGN0eC5nbG9iYWxBbHBoYSA9IDAuNzUgKiBmbGlja2VyO1xuICAgICAgY3R4LmxpbmVXaWR0aCA9IDEuNDtcbiAgICAgIGZvciAoY29uc3QgYyBvZiBiLmNlbGxzKSB7XG4gICAgICAgIGNvbnN0IGN4MCA9IHRoaXMuYm9hcmRSZWN0LnggKyBjLnggKiBjcyArIHBhZDtcbiAgICAgICAgY29uc3QgY3kwID0gdGhpcy5ib2FyZFJlY3QueSArIGMueSAqIGNzICsgcGFkO1xuICAgICAgICBjb25zdCBjdyA9IGNzIC0gcGFkICogMjtcbiAgICAgICAgY3R4LmJlZ2luUGF0aCgpO1xuICAgICAgICBjdHgubW92ZVRvKGN4MCwgY3kwKTtcbiAgICAgICAgY3R4LmxpbmVUbyhjeDAgKyBjdywgY3kwICsgY3cpO1xuICAgICAgICBjdHgubW92ZVRvKGN4MCArIGN3LCBjeTApO1xuICAgICAgICBjdHgubGluZVRvKGN4MCwgY3kwICsgY3cpO1xuICAgICAgICBjdHguc3Ryb2tlKCk7XG4gICAgICB9XG5cbiAgICAgIGN0eC5yZXN0b3JlKCk7XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSByZW5kZXJTZXJwZW50KGN0eDogQ2FudmFzUmVuZGVyaW5nQ29udGV4dDJEKTogdm9pZCB7XG4gICAgY29uc3QgdCA9IE1hdGgubWluKDEsIHRoaXMuc3RlcEFjY3VtdWxhdG9yIC8gdGhpcy5zdGVwSW50ZXJ2YWwpO1xuICAgIHRoaXMuZHJhd1ZlY3RvclNlcnBlbnQoY3R4LCB0aGlzLnNuYWtlLCB0aGlzLnByZXZTbmFrZSwgdGhpcy5kaXIsIHQsIHRoaXMuZWF0V2F2ZXMpO1xuICB9XG5cbiAgcHJpdmF0ZSBkcmF3VmVjdG9yU2VycGVudChcbiAgICBjdHg6IENhbnZhc1JlbmRlcmluZ0NvbnRleHQyRCxcbiAgICBzbmFrZTogR3JpZFBvc1tdLFxuICAgIHByZXZTbmFrZTogR3JpZFBvc1tdLFxuICAgIGhlYWREaXI6IERpcixcbiAgICB0OiBudW1iZXIsXG4gICAgZWF0V2F2ZXM6IG51bWJlcltdXG4gICk6IHZvaWQge1xuICAgIGlmIChzbmFrZS5sZW5ndGggPT09IDApIHJldHVybjtcblxuICAgIGNvbnN0IHB0czogeyB4OiBudW1iZXI7IHk6IG51bWJlciB9W10gPSBbXTtcbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IHNuYWtlLmxlbmd0aDsgaSsrKSB7XG4gICAgICBjb25zdCBjdXJyID0gc25ha2VbaV07XG4gICAgICBjb25zdCBwcmV2ID0gcHJldlNuYWtlW01hdGgubWluKGksIHByZXZTbmFrZS5sZW5ndGggLSAxKV0gPz8gY3VycjtcbiAgICAgIGNvbnN0IGd4ID0gbGVycChwcmV2LngsIGN1cnIueCwgdCk7XG4gICAgICBjb25zdCBneSA9IGxlcnAocHJldi55LCBjdXJyLnksIHQpO1xuICAgICAgcHRzLnB1c2godGhpcy5ncmlkVG9TY3JlZW4oZ3gsIGd5KSk7XG4gICAgfVxuXG4gICAgLy8gQnVpbGQgY29ybmVyLWh1Z2dpbmcgc3BpbmUgcGF0aCB0aHJvdWdoIHNoYXJlZCBjb3JuZXIgc25ha2VbaSsxXSAoPSBwcmV2U25ha2VbaV0pXG4gICAgY29uc3Qgc3BpbmU6IHsgeDogbnVtYmVyOyB5OiBudW1iZXIgfVtdID0gW3B0c1swXV07XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBwdHMubGVuZ3RoIC0gMTsgaSsrKSB7XG4gICAgICBjb25zdCBhID0gcHRzW2ldO1xuICAgICAgY29uc3QgYiA9IHB0c1tpICsgMV07XG4gICAgICBpZiAoTWF0aC5hYnMoYS54IC0gYi54KSA+IDAuNSAmJiBNYXRoLmFicyhhLnkgLSBiLnkpID4gMC41KSB7XG4gICAgICAgIHNwaW5lLnB1c2godGhpcy5ncmlkVG9TY3JlZW4oc25ha2VbaSArIDFdLngsIHNuYWtlW2kgKyAxXS55KSk7XG4gICAgICB9XG4gICAgICBzcGluZS5wdXNoKGIpO1xuICAgIH1cblxuICAgIGN0eC5zYXZlKCk7XG4gICAgY3R4Lmdsb2JhbENvbXBvc2l0ZU9wZXJhdGlvbiA9ICdsaWdodGVyJztcblxuICAgIC8vIDEuIEdsb3dpbmcgdmVjdG9yIHNwaW5lIGJlYW0gKG91dGVyIGdsb3cgKyBicmlnaHQgY29yZSlcbiAgICBjb25zdCBoZWFkUHQgPSBwdHNbMF07XG4gICAgY29uc3QgdGFpbFB0ID0gcHRzW3B0cy5sZW5ndGggLSAxXTtcbiAgICBjb25zdCBzcGluZUdyYWQgPSBjdHguY3JlYXRlTGluZWFyR3JhZGllbnQoaGVhZFB0LngsIGhlYWRQdC55LCB0YWlsUHQueCwgdGFpbFB0LnkpO1xuICAgIHNwaW5lR3JhZC5hZGRDb2xvclN0b3AoMCwgQ09MT1JfQ1lBTik7XG4gICAgc3BpbmVHcmFkLmFkZENvbG9yU3RvcCgwLjUsIENPTE9SX1ZJT0xFVCk7XG4gICAgc3BpbmVHcmFkLmFkZENvbG9yU3RvcCgxLCBDT0xPUl9NQUdFTlRBKTtcblxuICAgIGN0eC5saW5lQ2FwID0gJ3JvdW5kJztcbiAgICBjdHgubGluZUpvaW4gPSAncm91bmQnO1xuICAgIGN0eC5zdHJva2VTdHlsZSA9IHNwaW5lR3JhZDtcbiAgICBjdHguZ2xvYmFsQWxwaGEgPSAwLjM1O1xuICAgIGN0eC5saW5lV2lkdGggPSB0aGlzLmNlbGxTaXplICogMC40MjtcbiAgICBjdHguYmVnaW5QYXRoKCk7XG4gICAgY3R4Lm1vdmVUbyhzcGluZVswXS54LCBzcGluZVswXS55KTtcbiAgICBmb3IgKGxldCBpID0gMTsgaSA8IHNwaW5lLmxlbmd0aDsgaSsrKSBjdHgubGluZVRvKHNwaW5lW2ldLngsIHNwaW5lW2ldLnkpO1xuICAgIGN0eC5zdHJva2UoKTtcblxuICAgIGN0eC5zdHJva2VTdHlsZSA9IENPTE9SX1dISVRFO1xuICAgIGN0eC5nbG9iYWxBbHBoYSA9IDAuODU7XG4gICAgY3R4LmxpbmVXaWR0aCA9IE1hdGgubWF4KDEuOCwgdGhpcy5jZWxsU2l6ZSAqIDAuMTEpO1xuICAgIGN0eC5zdHJva2UoKTtcblxuICAgIC8vIDIuIEluZGl2aWR1YWwgZ2VvbWV0cmljIGRpYW1vbmQvY2hldnJvbiB0YWlsIHNlZ21lbnRzIChiYWNrIHRvIGZyb250KVxuICAgIGZvciAobGV0IGkgPSBwdHMubGVuZ3RoIC0gMTsgaSA+PSAxOyBpLS0pIHtcbiAgICAgIGNvbnN0IGZyYWMgPSBpIC8gTWF0aC5tYXgoMSwgcHRzLmxlbmd0aCAtIDEpO1xuICAgICAgY29uc3QgcHQgPSBwdHNbaV07XG4gICAgICBjb25zdCBwcmV2UHQgPSBwdHNbaSAtIDFdO1xuICAgICAgY29uc3QgYW5nbGUgPSBNYXRoLmF0YW4yKHByZXZQdC55IC0gcHQueSwgcHJldlB0LnggLSBwdC54KTtcblxuICAgICAgLy8gQ2hlY2sgaWYgYW4gZWF0IGVuZXJneSB3YXZlIGlzIHBhc3NpbmcgdGhpcyBzZWdtZW50XG4gICAgICBsZXQgd2F2ZUJvb3N0ID0gMDtcbiAgICAgIGZvciAoY29uc3QgdyBvZiBlYXRXYXZlcykge1xuICAgICAgICBjb25zdCBkID0gTWF0aC5hYnModyAtIGZyYWMpO1xuICAgICAgICBpZiAoZCA8IDAuMTgpIHtcbiAgICAgICAgICB3YXZlQm9vc3QgPSBNYXRoLm1heCh3YXZlQm9vc3QsIDEgLSBkIC8gMC4xOCk7XG4gICAgICAgIH1cbiAgICAgIH1cblxuICAgICAgY29uc3Qgc2VnQ29sb3IgPSBmcmFjIDwgMC40ID8gQ09MT1JfQ1lBTiA6IGZyYWMgPCAwLjcyID8gQ09MT1JfVklPTEVUIDogQ09MT1JfTUFHRU5UQTtcbiAgICAgIGNvbnN0IHRhcGVyID0gMSAtIGZyYWMgKiAwLjQyO1xuICAgICAgY29uc3QgciA9IHRoaXMuY2VsbFNpemUgKiAwLjM0ICogdGFwZXIgKiAoMSArIHdhdmVCb29zdCAqIDAuNDUpO1xuXG4gICAgICBjdHguc2F2ZSgpO1xuICAgICAgY3R4LnRyYW5zbGF0ZShwdC54LCBwdC55KTtcbiAgICAgIGN0eC5yb3RhdGUoYW5nbGUpO1xuXG4gICAgICAvLyBTaGFycCBjaGV2cm9uL2RpYW1vbmQgc2hlbGxcbiAgICAgIGN0eC5iZWdpblBhdGgoKTtcbiAgICAgIGN0eC5tb3ZlVG8ociAqIDEuMSwgMCk7XG4gICAgICBjdHgubGluZVRvKC1yICogMC4yLCAtciAqIDAuODUpO1xuICAgICAgY3R4LmxpbmVUbygtciAqIDAuOTUsIDApO1xuICAgICAgY3R4LmxpbmVUbygtciAqIDAuMiwgciAqIDAuODUpO1xuICAgICAgY3R4LmNsb3NlUGF0aCgpO1xuXG4gICAgICBjdHguZmlsbFN0eWxlID0gc2VnQ29sb3I7XG4gICAgICBjdHguZ2xvYmFsQWxwaGEgPSAwLjI0ICsgd2F2ZUJvb3N0ICogMC4zODtcbiAgICAgIGN0eC5maWxsKCk7XG5cbiAgICAgIGN0eC5zdHJva2VTdHlsZSA9IHNlZ0NvbG9yO1xuICAgICAgY3R4Lmdsb2JhbEFscGhhID0gMC41NTtcbiAgICAgIGN0eC5saW5lV2lkdGggPSAzLjI7XG4gICAgICBjdHguc3Ryb2tlKCk7XG5cbiAgICAgIGN0eC5zdHJva2VTdHlsZSA9IHdhdmVCb29zdCA+IDAuMzUgPyBDT0xPUl9XSElURSA6IHNlZ0NvbG9yO1xuICAgICAgY3R4Lmdsb2JhbEFscGhhID0gMC45NTtcbiAgICAgIGN0eC5saW5lV2lkdGggPSAxLjU7XG4gICAgICBjdHguc3Ryb2tlKCk7XG5cbiAgICAgIGN0eC5yZXN0b3JlKCk7XG4gICAgfVxuXG4gICAgLy8gMy4gU2hhcnAgZ2VvbWV0cmljIHZlY3RvciBTZXJwZW50IEhlYWRcbiAgICBjb25zdCBkID0gZGlyRGVsdGEoaGVhZERpcik7XG4gICAgY29uc3QgaGVhZEFuZ2xlID0gTWF0aC5hdGFuMihkLnksIGQueCk7XG4gICAgY29uc3QgaHIgPSB0aGlzLmNlbGxTaXplICogMC40NjtcblxuICAgIGN0eC5zYXZlKCk7XG4gICAgY3R4LnRyYW5zbGF0ZShoZWFkUHQueCwgaGVhZFB0LnkpO1xuICAgIGN0eC5yb3RhdGUoaGVhZEFuZ2xlKTtcblxuICAgIC8vIE91dGVyIGdsb3dcbiAgICBjdHguYmVnaW5QYXRoKCk7XG4gICAgY3R4Lm1vdmVUbyhociAqIDEuMTUsIDApO1xuICAgIGN0eC5saW5lVG8oLWhyICogMC40NSwgLWhyICogMC45Mik7XG4gICAgY3R4LmxpbmVUbygtaHIgKiAwLjg4LCAtaHIgKiAwLjQyKTtcbiAgICBjdHgubGluZVRvKC1ociAqIDAuNTIsIDApO1xuICAgIGN0eC5saW5lVG8oLWhyICogMC44OCwgaHIgKiAwLjQyKTtcbiAgICBjdHgubGluZVRvKC1ociAqIDAuNDUsIGhyICogMC45Mik7XG4gICAgY3R4LmNsb3NlUGF0aCgpO1xuXG4gICAgY3R4LmZpbGxTdHlsZSA9IENPTE9SX0NZQU47XG4gICAgY3R4Lmdsb2JhbEFscGhhID0gMC4zMjtcbiAgICBjdHguZmlsbCgpO1xuXG4gICAgY3R4LnN0cm9rZVN0eWxlID0gQ09MT1JfQ1lBTjtcbiAgICBjdHguZ2xvYmFsQWxwaGEgPSAwLjY1O1xuICAgIGN0eC5saW5lV2lkdGggPSA1O1xuICAgIGN0eC5zdHJva2UoKTtcblxuICAgIGN0eC5zdHJva2VTdHlsZSA9IENPTE9SX1dISVRFO1xuICAgIGN0eC5nbG9iYWxBbHBoYSA9IDE7XG4gICAgY3R4LmxpbmVXaWR0aCA9IDI7XG4gICAgY3R4LnN0cm9rZSgpO1xuXG4gICAgLy8gR2xvd2luZyB0d2luIHZlY3RvciBleWVzIC8gZm9yd2FyZCBzZW5zb3IgcHJvbmdzXG4gICAgY3R4LmZpbGxTdHlsZSA9IENPTE9SX0FNQkVSO1xuICAgIGN0eC5nbG9iYWxBbHBoYSA9IDAuOTU7XG4gICAgY3R4LmZpbGxSZWN0KGhyICogMC4xLCAtaHIgKiAwLjM4LCBociAqIDAuMjYsIGhyICogMC4xNik7XG4gICAgY3R4LmZpbGxSZWN0KGhyICogMC4xLCBociAqIDAuMjIsIGhyICogMC4yNiwgaHIgKiAwLjE2KTtcblxuICAgIGN0eC5yZXN0b3JlKCk7XG4gICAgY3R4LnJlc3RvcmUoKTtcbiAgfVxuXG4gIHByaXZhdGUgcmVuZGVyRlgoY3R4OiBDYW52YXNSZW5kZXJpbmdDb250ZXh0MkQpOiB2b2lkIHtcbiAgICBjdHguc2F2ZSgpO1xuICAgIGN0eC5nbG9iYWxDb21wb3NpdGVPcGVyYXRpb24gPSAnbGlnaHRlcic7XG5cbiAgICBmb3IgKGNvbnN0IHN3IG9mIHRoaXMuc2hvY2t3YXZlcykge1xuICAgICAgY29uc3QgYWxwaGEgPSBNYXRoLm1heCgwLCAxIC0gc3cubGlmZSAvIHN3Lm1heExpZmUpO1xuICAgICAgY3R4LnN0cm9rZVN0eWxlID0gc3cuY29sb3I7XG4gICAgICBjdHguZ2xvYmFsQWxwaGEgPSBhbHBoYSAqIDAuODU7XG4gICAgICBjdHgubGluZVdpZHRoID0gc3cubGluZVdpZHRoICogYWxwaGE7XG4gICAgICBjdHguYmVnaW5QYXRoKCk7XG4gICAgICBjdHguYXJjKHN3LngsIHN3LnksIHN3LnJhZGl1cywgMCwgTWF0aC5QSSAqIDIpO1xuICAgICAgY3R4LnN0cm9rZSgpO1xuICAgIH1cblxuICAgIGZvciAoY29uc3QgcCBvZiB0aGlzLnBhcnRpY2xlcykge1xuICAgICAgY29uc3QgYWxwaGEgPSBNYXRoLm1heCgwLCAxIC0gcC5saWZlIC8gcC5tYXhMaWZlKTtcbiAgICAgIGN0eC5zYXZlKCk7XG4gICAgICBjdHgudHJhbnNsYXRlKHAueCwgcC55KTtcbiAgICAgIGN0eC5yb3RhdGUocC5hbmdsZSk7XG4gICAgICBjdHguc3Ryb2tlU3R5bGUgPSBwLmNvbG9yO1xuICAgICAgY3R4Lmdsb2JhbEFscGhhID0gYWxwaGE7XG4gICAgICBjdHgubGluZVdpZHRoID0gMS44O1xuXG4gICAgICBjdHguYmVnaW5QYXRoKCk7XG4gICAgICBpZiAocC5zaGFwZSA9PT0gJ2xpbmUnKSB7XG4gICAgICAgIGN0eC5tb3ZlVG8oLXAuc2l6ZSwgMCk7XG4gICAgICAgIGN0eC5saW5lVG8ocC5zaXplLCAwKTtcbiAgICAgIH0gZWxzZSBpZiAocC5zaGFwZSA9PT0gJ3RyaScpIHtcbiAgICAgICAgY3R4Lm1vdmVUbyhwLnNpemUsIDApO1xuICAgICAgICBjdHgubGluZVRvKC1wLnNpemUgKiAwLjcsIC1wLnNpemUgKiAwLjY1KTtcbiAgICAgICAgY3R4LmxpbmVUbygtcC5zaXplICogMC43LCBwLnNpemUgKiAwLjY1KTtcbiAgICAgICAgY3R4LmNsb3NlUGF0aCgpO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgY3R4Lm1vdmVUbygwLCAtcC5zaXplICogMC44KTtcbiAgICAgICAgY3R4LmxpbmVUbyhwLnNpemUgKiAwLjgsIDApO1xuICAgICAgICBjdHgubGluZVRvKDAsIHAuc2l6ZSAqIDAuOCk7XG4gICAgICAgIGN0eC5saW5lVG8oLXAuc2l6ZSAqIDAuOCwgMCk7XG4gICAgICAgIGN0eC5jbG9zZVBhdGgoKTtcbiAgICAgIH1cbiAgICAgIGN0eC5zdHJva2UoKTtcbiAgICAgIGN0eC5yZXN0b3JlKCk7XG4gICAgfVxuXG4gICAgY3R4LnJlc3RvcmUoKTtcblxuICAgIC8vIEZsb2F0aW5nIHNjb3JlIC8gbmVhci1taXNzIGNhbGxvdXRzXG4gICAgZm9yIChjb25zdCBjIG9mIHRoaXMuY2FsbG91dHMpIHtcbiAgICAgIGNvbnN0IGFscGhhID0gTWF0aC5tYXgoMCwgMSAtIGMubGlmZSAvIGMubWF4TGlmZSk7XG4gICAgICBjdHguc2F2ZSgpO1xuICAgICAgY3R4LmZvbnQgPSBgNzAwICR7TWF0aC5tYXgoMTMsIE1hdGgucm91bmQodGhpcy5jZWxsU2l6ZSAqIDAuNSkpfXB4IENoYWtyYVBldGNoLCBtb25vc3BhY2VgO1xuICAgICAgY3R4LnRleHRBbGlnbiA9ICdjZW50ZXInO1xuICAgICAgY3R4LnRleHRCYXNlbGluZSA9ICdtaWRkbGUnO1xuICAgICAgY3R4LmZpbGxTdHlsZSA9ICdyZ2JhKDUsIDUsIDE2LCAwLjc1KSc7XG4gICAgICBjdHguZ2xvYmFsQWxwaGEgPSBhbHBoYTtcbiAgICAgIGN0eC5maWxsVGV4dChjLnRleHQsIGMueCArIDEsIGMueSArIDEpO1xuICAgICAgY3R4LmZpbGxTdHlsZSA9IGMuY29sb3I7XG4gICAgICBjdHguZmlsbFRleHQoYy50ZXh0LCBjLngsIGMueSk7XG4gICAgICBjdHgucmVzdG9yZSgpO1xuICAgIH1cblxuICAgIC8vIEJyaWVmIHNlY3RvciBsZXZlbC11cCBiYW5uZXIgKG5vbi1ibG9ja2luZywgYWJvdmUgdG9wLWNlbnRlciBvZiBwbGF5ZmllbGQpXG4gICAgaWYgKHRoaXMubGV2ZWxCYW5uZXJUaW1lciA+IDApIHtcbiAgICAgIGNvbnN0IGFscGhhID0gTWF0aC5taW4oMSwgdGhpcy5sZXZlbEJhbm5lclRpbWVyICogMS44KTtcbiAgICAgIGNvbnN0IGJ4ID0gdGhpcy5ib2FyZFJlY3QueCArIHRoaXMuYm9hcmRSZWN0LncgKiAwLjU7XG4gICAgICBjb25zdCBieSA9IHRoaXMuYm9hcmRSZWN0LnkgKyAyODtcbiAgICAgIGN0eC5zYXZlKCk7XG4gICAgICBjdHguZ2xvYmFsQWxwaGEgPSBhbHBoYTtcbiAgICAgIGN0eC5mb250ID0gYDcwMCAke3RoaXMuaXNDb21wYWN0ID8gMTQgOiAxOH1weCBBdWRpb3dpZGUsIENoYWtyYVBldGNoLCBzYW5zLXNlcmlmYDtcbiAgICAgIGN0eC50ZXh0QWxpZ24gPSAnY2VudGVyJztcbiAgICAgIGN0eC50ZXh0QmFzZWxpbmUgPSAnbWlkZGxlJztcbiAgICAgIGNvbnN0IHR3ID0gY3R4Lm1lYXN1cmVUZXh0KHRoaXMubGV2ZWxCYW5uZXJUZXh0KS53aWR0aCArIDMyO1xuICAgICAgY3R4LmZpbGxTdHlsZSA9ICdyZ2JhKDEwLCA1LCAyOCwgMC44NSknO1xuICAgICAgY3R4LmZpbGxSZWN0KGJ4IC0gdHcgKiAwLjUsIGJ5IC0gMTYsIHR3LCAzMik7XG4gICAgICBjdHguc3Ryb2tlU3R5bGUgPSBDT0xPUl9BTUJFUjtcbiAgICAgIGN0eC5saW5lV2lkdGggPSAxLjY7XG4gICAgICBjdHguc3Ryb2tlUmVjdChieCAtIHR3ICogMC41LCBieSAtIDE2LCB0dywgMzIpO1xuICAgICAgY3R4LmZpbGxTdHlsZSA9IENPTE9SX0FNQkVSO1xuICAgICAgY3R4LmZpbGxUZXh0KHRoaXMubGV2ZWxCYW5uZXJUZXh0LCBieCwgYnkpO1xuICAgICAgY3R4LnJlc3RvcmUoKTtcbiAgICB9XG4gIH1cblxuICBwcml2YXRlIHJlbmRlclNjYW5saW5lcyhjdHg6IENhbnZhc1JlbmRlcmluZ0NvbnRleHQyRCk6IHZvaWQge1xuICAgIGN0eC5zYXZlKCk7XG4gICAgY3R4LmZpbGxTdHlsZSA9ICdyZ2JhKDAsIDAsIDAsIDAuMTQpJztcbiAgICBmb3IgKGxldCB5ID0gMDsgeSA8IHRoaXMudmlld0g7IHkgKz0gNCkge1xuICAgICAgY3R4LmZpbGxSZWN0KDAsIHksIHRoaXMudmlld1csIDEpO1xuICAgIH1cbiAgICBjdHgucmVzdG9yZSgpO1xuICB9XG5cbiAgcHJpdmF0ZSByZW5kZXJIVUQoY3R4OiBDYW52YXNSZW5kZXJpbmdDb250ZXh0MkQpOiB2b2lkIHtcbiAgICBjb25zdCBwYWRYID0gdGhpcy5pc0NvbXBhY3QgPyAxMiA6IDIyO1xuICAgIGNvbnN0IHRvcFkgPSB0aGlzLmlzQ29tcGFjdCA/IDEwIDogMTQ7XG4gICAgY29uc3QgYmFySCA9IHRoaXMuaXNDb21wYWN0ID8gNTQgOiA0NDtcblxuICAgIC8vIEJhY2tpbmcgc3RyaXAgZm9yIHVsdHJhLWNsZWFuIGNvbnRyYXN0XG4gICAgY3R4LnNhdmUoKTtcbiAgICBjdHguZmlsbFN0eWxlID0gJ3JnYmEoNSwgNSwgMTYsIDAuODIpJztcbiAgICBjdHguZmlsbFJlY3QoMCwgMCwgdGhpcy52aWV3VywgdGhpcy50b3BIdWRIIC0gNik7XG4gICAgY3R4LnN0cm9rZVN0eWxlID0gJ3JnYmEoMCwgMjQ1LCAyNTUsIDAuMjgpJztcbiAgICBjdHgubGluZVdpZHRoID0gMTtcbiAgICBjdHguYmVnaW5QYXRoKCk7XG4gICAgY3R4Lm1vdmVUbygwLCB0aGlzLnRvcEh1ZEggLSA2KTtcbiAgICBjdHgubGluZVRvKHRoaXMudmlld1csIHRoaXMudG9wSHVkSCAtIDYpO1xuICAgIGN0eC5zdHJva2UoKTtcblxuICAgIGNvbnN0IGxhYmVsU2l6ZSA9IHRoaXMuaXNDb21wYWN0ID8gMTEgOiAxMjtcbiAgICBjb25zdCB2YWxTaXplID0gdGhpcy5pc0NvbXBhY3QgPyAxNyA6IDIwO1xuXG4gICAgLy8gVG9wLWxlZnQ6IFNDT1JFICYgQkVTVFxuICAgIGN0eC50ZXh0QmFzZWxpbmUgPSAndG9wJztcbiAgICBjdHgudGV4dEFsaWduID0gJ2xlZnQnO1xuICAgIGN0eC5mb250ID0gYDcwMCAke2xhYmVsU2l6ZX1weCBDaGFrcmFQZXRjaCwgbW9ub3NwYWNlYDtcbiAgICBjdHguZmlsbFN0eWxlID0gJ3JnYmEoMCwgMjQ1LCAyNTUsIDAuOCknO1xuICAgIGN0eC5maWxsVGV4dCgnU0NPUkUnLCBwYWRYLCB0b3BZKTtcblxuICAgIGN0eC5mb250ID0gYDcwMCAke3ZhbFNpemV9cHggQXVkaW93aWRlLCBDaGFrcmFQZXRjaCwgbW9ub3NwYWNlYDtcbiAgICBjdHguZmlsbFN0eWxlID0gQ09MT1JfV0hJVEU7XG4gICAgY3R4LmZpbGxUZXh0KFN0cmluZyh0aGlzLnNjb3JlKS5wYWRTdGFydCg1LCAnMCcpLCBwYWRYLCB0b3BZICsgbGFiZWxTaXplICsgMik7XG5cbiAgICBjb25zdCBiZXN0T2Zmc2V0ID0gdGhpcy5pc0NvbXBhY3QgPyA4OCA6IDExODtcbiAgICBjdHguZm9udCA9IGA3MDAgJHtsYWJlbFNpemV9cHggQ2hha3JhUGV0Y2gsIG1vbm9zcGFjZWA7XG4gICAgY3R4LmZpbGxTdHlsZSA9ICdyZ2JhKDI1NSwgMTkwLCAxMSwgMC44NSknO1xuICAgIGN0eC5maWxsVGV4dCgnQkVTVCcsIHBhZFggKyBiZXN0T2Zmc2V0LCB0b3BZKTtcblxuICAgIGN0eC5mb250ID0gYDcwMCAke3ZhbFNpemV9cHggQXVkaW93aWRlLCBDaGFrcmFQZXRjaCwgbW9ub3NwYWNlYDtcbiAgICBjdHguZmlsbFN0eWxlID0gQ09MT1JfQU1CRVI7XG4gICAgY3R4LmZpbGxUZXh0KFN0cmluZyh0aGlzLmhpZ2hTY29yZSkucGFkU3RhcnQoNSwgJzAnKSwgcGFkWCArIGJlc3RPZmZzZXQsIHRvcFkgKyBsYWJlbFNpemUgKyAyKTtcblxuICAgIC8vIFRvcC1yaWdodDogTXV0ZSAmIFBhdXNlIHZlY3RvciBidXR0b25zXG4gICAgY29uc3QgYnRuSCA9IDM0O1xuICAgIGNvbnN0IG11dGVXID0gdGhpcy5pc0NvbXBhY3QgPyA1MiA6IDc2O1xuICAgIGNvbnN0IHBhdXNlVyA9IHRoaXMuc2NyZWVuID09PSAncGxheWluZycgPyAodGhpcy5pc0NvbXBhY3QgPyAzOCA6IDQ0KSA6IDA7XG4gICAgY29uc3QgZ2FwID0gODtcblxuICAgIGNvbnN0IG11dGVYID0gdGhpcy52aWV3VyAtIHBhZFggLSBtdXRlVztcbiAgICBjb25zdCBidG5ZID0gdG9wWSArIE1hdGguZmxvb3IoKGJhckggLSBidG5IKSAqIDAuMjUpO1xuICAgIGNvbnN0IG11dGVMYWJlbCA9IHRoaXMuYXVkaW8uaXNNdXRlZCgpID8gJ01VVEUnIDogJ1NGWCc7XG4gICAgdGhpcy5kcmF3SHVkQnV0dG9uKGN0eCwgbXV0ZVgsIGJ0blksIG11dGVXLCBidG5ILCBtdXRlTGFiZWwsIHRoaXMuYXVkaW8uaXNNdXRlZCgpID8gQ09MT1JfQ1JJTVNPTiA6IENPTE9SX0NZQU4sICdtdXRlJyk7XG5cbiAgICBpZiAodGhpcy5zY3JlZW4gPT09ICdwbGF5aW5nJykge1xuICAgICAgY29uc3QgcGF1c2VYID0gbXV0ZVggLSBnYXAgLSBwYXVzZVc7XG4gICAgICB0aGlzLmRyYXdIdWRCdXR0b24oY3R4LCBwYXVzZVgsIGJ0blksIHBhdXNlVywgYnRuSCwgdGhpcy5wYXVzZWQgPyAnXHUyNUI2JyA6ICdJSScsIENPTE9SX01BR0VOVEEsICdwYXVzZScpO1xuICAgIH1cblxuICAgIC8vIFRvcC1jZW50ZXI6IExWTCAmIExFTiAob25seSBjZW50ZXJlZCBiZXR3ZWVuIGxlZnQgJiByaWdodCBzYWZlIGJvdW5kcylcbiAgICBjb25zdCBjZW50ZXJYID0gdGhpcy52aWV3VyAqIDAuNTtcbiAgICBpZiAoIXRoaXMuaXNDb21wYWN0KSB7XG4gICAgICBjb25zdCBjb21ib1N1ZmZpeCA9IHRoaXMuY29tYm8gPiAxID8gYCAgIFx1MjAyMiAgIHgke3RoaXMuY29tYm99YCA6ICcnO1xuICAgICAgY29uc3QgY2VudGVyVGV4dCA9IGBMVkwgJHtTdHJpbmcodGhpcy5sZXZlbCkucGFkU3RhcnQoMiwgJzAnKX0gICBcdTIwMjIgICBMRU4gJHtTdHJpbmcodGhpcy5zbmFrZS5sZW5ndGgpLnBhZFN0YXJ0KDIsICcwJyl9JHtjb21ib1N1ZmZpeH1gO1xuICAgICAgY3R4LmZvbnQgPSBgNzAwIDE1cHggQ2hha3JhUGV0Y2gsIG1vbm9zcGFjZWA7XG4gICAgICBjdHgudGV4dEFsaWduID0gJ2NlbnRlcic7XG4gICAgICBjdHgudGV4dEJhc2VsaW5lID0gJ21pZGRsZSc7XG4gICAgICBjdHguZmlsbFN0eWxlID0gdGhpcy5jb21ibyA+IDEgPyBDT0xPUl9BTUJFUiA6IENPTE9SX01BR0VOVEE7XG4gICAgICBjdHguZmlsbFRleHQoY2VudGVyVGV4dCwgY2VudGVyWCwgdG9wWSArIDIwKTtcbiAgICB9IGVsc2Uge1xuICAgICAgLy8gQ29tcGFjdCBwbGFjZW1lbnQgaW5zaWRlIHJlbWFpbmluZyBzcGFjZVxuICAgICAgY29uc3QgcmlnaHRFZGdlT2ZMZWZ0ID0gcGFkWCArIGJlc3RPZmZzZXQgKyA3NDtcbiAgICAgIGNvbnN0IGxlZnRFZGdlT2ZSaWdodCA9IG11dGVYIC0gZ2FwIC0gKHBhdXNlVyA+IDAgPyBwYXVzZVcgKyBnYXAgOiAwKTtcbiAgICAgIGNvbnN0IG1pZFNwYWNlID0gbGVmdEVkZ2VPZlJpZ2h0IC0gcmlnaHRFZGdlT2ZMZWZ0O1xuICAgICAgaWYgKG1pZFNwYWNlID4gNzIpIHtcbiAgICAgICAgY3R4LmZvbnQgPSBgNzAwIDEycHggQ2hha3JhUGV0Y2gsIG1vbm9zcGFjZWA7XG4gICAgICAgIGN0eC50ZXh0QWxpZ24gPSAnY2VudGVyJztcbiAgICAgICAgY3R4LnRleHRCYXNlbGluZSA9ICd0b3AnO1xuICAgICAgICBjdHguZmlsbFN0eWxlID0gQ09MT1JfTUFHRU5UQTtcbiAgICAgICAgY3R4LmZpbGxUZXh0KGBMJHt0aGlzLmxldmVsfSBcdTIwMjIgJHt0aGlzLnNuYWtlLmxlbmd0aH1gLCByaWdodEVkZ2VPZkxlZnQgKyBtaWRTcGFjZSAqIDAuNSwgdG9wWSArIDE0KTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICBjdHgucmVzdG9yZSgpO1xuICB9XG5cbiAgcHJpdmF0ZSBkcmF3SHVkQnV0dG9uKFxuICAgIGN0eDogQ2FudmFzUmVuZGVyaW5nQ29udGV4dDJELFxuICAgIHg6IG51bWJlcixcbiAgICB5OiBudW1iZXIsXG4gICAgdzogbnVtYmVyLFxuICAgIGg6IG51bWJlcixcbiAgICBsYWJlbDogc3RyaW5nLFxuICAgIGNvbG9yOiBzdHJpbmcsXG4gICAgaWQ6IEJ1dHRvbkhpdEJveFsnaWQnXVxuICApOiB2b2lkIHtcbiAgICBjb25zdCBob3ZlcmVkID0gdGhpcy5ob3ZlckJ1dHRvbklkID09PSBpZDtcbiAgICB0aGlzLmJ1dHRvbnMucHVzaCh7IGlkLCB4LCB5LCB3LCBoIH0pO1xuXG4gICAgY3R4LnNhdmUoKTtcbiAgICBjdHguZmlsbFN0eWxlID0gaG92ZXJlZCA/ICdyZ2JhKDAsIDI0NSwgMjU1LCAwLjE2KScgOiAncmdiYSgxMiwgOCwgMzAsIDAuOSknO1xuICAgIGN0eC5maWxsUmVjdCh4LCB5LCB3LCBoKTtcbiAgICBjdHguc3Ryb2tlU3R5bGUgPSBjb2xvcjtcbiAgICBjdHgubGluZVdpZHRoID0gaG92ZXJlZCA/IDIgOiAxLjQ7XG4gICAgY3R4LnN0cm9rZVJlY3QoeCwgeSwgdywgaCk7XG5cbiAgICBjdHguZm9udCA9IGA3MDAgMTJweCBDaGFrcmFQZXRjaCwgbW9ub3NwYWNlYDtcbiAgICBjdHgudGV4dEFsaWduID0gJ2NlbnRlcic7XG4gICAgY3R4LnRleHRCYXNlbGluZSA9ICdtaWRkbGUnO1xuICAgIGN0eC5maWxsU3R5bGUgPSBob3ZlcmVkID8gQ09MT1JfV0hJVEUgOiBjb2xvcjtcbiAgICBjdHguZmlsbFRleHQobGFiZWwsIHggKyB3ICogMC41LCB5ICsgaCAqIDAuNSArIDEpO1xuICAgIGN0eC5yZXN0b3JlKCk7XG4gIH1cblxuICBwcml2YXRlIGRyYXdDaGFtZmVyUGFuZWwoXG4gICAgY3R4OiBDYW52YXNSZW5kZXJpbmdDb250ZXh0MkQsXG4gICAgeDogbnVtYmVyLFxuICAgIHk6IG51bWJlcixcbiAgICB3OiBudW1iZXIsXG4gICAgaDogbnVtYmVyLFxuICAgIGJvcmRlckNvbG9yOiBzdHJpbmcsXG4gICAgYWNjZW50Q29sb3I6IHN0cmluZ1xuICApOiB2b2lkIHtcbiAgICBjb25zdCBjdXQgPSAxODtcbiAgICBjb25zdCBkcmF3UGF0aCA9ICgpID0+IHtcbiAgICAgIGN0eC5iZWdpblBhdGgoKTtcbiAgICAgIGN0eC5tb3ZlVG8oeCArIGN1dCwgeSk7XG4gICAgICBjdHgubGluZVRvKHggKyB3IC0gY3V0LCB5KTtcbiAgICAgIGN0eC5saW5lVG8oeCArIHcsIHkgKyBjdXQpO1xuICAgICAgY3R4LmxpbmVUbyh4ICsgdywgeSArIGggLSBjdXQpO1xuICAgICAgY3R4LmxpbmVUbyh4ICsgdyAtIGN1dCwgeSArIGgpO1xuICAgICAgY3R4LmxpbmVUbyh4ICsgY3V0LCB5ICsgaCk7XG4gICAgICBjdHgubGluZVRvKHgsIHkgKyBoIC0gY3V0KTtcbiAgICAgIGN0eC5saW5lVG8oeCwgeSArIGN1dCk7XG4gICAgICBjdHguY2xvc2VQYXRoKCk7XG4gICAgfTtcblxuICAgIGN0eC5zYXZlKCk7XG4gICAgZHJhd1BhdGgoKTtcbiAgICBjdHguZmlsbFN0eWxlID0gJ3JnYmEoNywgNSwgMjIsIDAuODgpJztcbiAgICBjdHguZmlsbCgpO1xuXG4gICAgY3R4Lmdsb2JhbENvbXBvc2l0ZU9wZXJhdGlvbiA9ICdsaWdodGVyJztcbiAgICBjdHguc3Ryb2tlU3R5bGUgPSBhY2NlbnRDb2xvcjtcbiAgICBjdHguZ2xvYmFsQWxwaGEgPSAwLjM1O1xuICAgIGN0eC5saW5lV2lkdGggPSA2O1xuICAgIGN0eC5zdHJva2UoKTtcblxuICAgIGN0eC5zdHJva2VTdHlsZSA9IGJvcmRlckNvbG9yO1xuICAgIGN0eC5nbG9iYWxBbHBoYSA9IDAuOTU7XG4gICAgY3R4LmxpbmVXaWR0aCA9IDI7XG4gICAgY3R4LnN0cm9rZSgpO1xuXG4gICAgLy8gSW5uZXIgaGFpcmxpbmUgYWNjZW50XG4gICAgY3R4LnN0cm9rZVN0eWxlID0gYWNjZW50Q29sb3I7XG4gICAgY3R4Lmdsb2JhbEFscGhhID0gMC40NTtcbiAgICBjdHgubGluZVdpZHRoID0gMTtcbiAgICBjdHguc3Ryb2tlUmVjdCh4ICsgOCwgeSArIDgsIHcgLSAxNiwgaCAtIDE2KTtcbiAgICBjdHgucmVzdG9yZSgpO1xuICB9XG5cbiAgcHJpdmF0ZSBkcmF3UHJpbWFyeUN0YShcbiAgICBjdHg6IENhbnZhc1JlbmRlcmluZ0NvbnRleHQyRCxcbiAgICBjeDogbnVtYmVyLFxuICAgIGN5OiBudW1iZXIsXG4gICAgdzogbnVtYmVyLFxuICAgIGg6IG51bWJlcixcbiAgICBsYWJlbDogc3RyaW5nLFxuICAgIGlkOiAnc3RhcnQnIHwgJ3Jlc3RhcnQnXG4gICk6IHZvaWQge1xuICAgIGNvbnN0IHggPSBNYXRoLmZsb29yKGN4IC0gdyAqIDAuNSk7XG4gICAgY29uc3QgeSA9IE1hdGguZmxvb3IoY3kgLSBoICogMC41KTtcbiAgICBjb25zdCBob3ZlcmVkID0gdGhpcy5ob3ZlckJ1dHRvbklkID09PSBpZDtcbiAgICB0aGlzLmJ1dHRvbnMucHVzaCh7IGlkLCB4LCB5LCB3LCBoIH0pO1xuXG4gICAgY29uc3QgcHVsc2UgPSAwLjggKyAwLjIgKiBNYXRoLnNpbih0aGlzLnRpbWUgKiA1KTtcbiAgICBjb25zdCBjdXQgPSAxMDtcblxuICAgIGN0eC5zYXZlKCk7XG4gICAgY3R4LmJlZ2luUGF0aCgpO1xuICAgIGN0eC5tb3ZlVG8oeCArIGN1dCwgeSk7XG4gICAgY3R4LmxpbmVUbyh4ICsgdyAtIGN1dCwgeSk7XG4gICAgY3R4LmxpbmVUbyh4ICsgdywgeSArIGN1dCk7XG4gICAgY3R4LmxpbmVUbyh4ICsgdywgeSArIGggLSBjdXQpO1xuICAgIGN0eC5saW5lVG8oeCArIHcgLSBjdXQsIHkgKyBoKTtcbiAgICBjdHgubGluZVRvKHggKyBjdXQsIHkgKyBoKTtcbiAgICBjdHgubGluZVRvKHgsIHkgKyBoIC0gY3V0KTtcbiAgICBjdHgubGluZVRvKHgsIHkgKyBjdXQpO1xuICAgIGN0eC5jbG9zZVBhdGgoKTtcblxuICAgIGN0eC5maWxsU3R5bGUgPSBob3ZlcmVkID8gJ3JnYmEoMCwgMjQ1LCAyNTUsIDAuMjgpJyA6ICdyZ2JhKDAsIDI0NSwgMjU1LCAwLjE0KSc7XG4gICAgY3R4LmZpbGwoKTtcblxuICAgIGN0eC5nbG9iYWxDb21wb3NpdGVPcGVyYXRpb24gPSAnbGlnaHRlcic7XG4gICAgY3R4LnN0cm9rZVN0eWxlID0gQ09MT1JfQ1lBTjtcbiAgICBjdHguZ2xvYmFsQWxwaGEgPSAwLjQ1ICogcHVsc2U7XG4gICAgY3R4LmxpbmVXaWR0aCA9IDY7XG4gICAgY3R4LnN0cm9rZSgpO1xuXG4gICAgY3R4LnN0cm9rZVN0eWxlID0gaG92ZXJlZCA/IENPTE9SX1dISVRFIDogQ09MT1JfQ1lBTjtcbiAgICBjdHguZ2xvYmFsQWxwaGEgPSAxO1xuICAgIGN0eC5saW5lV2lkdGggPSAyLjI7XG4gICAgY3R4LnN0cm9rZSgpO1xuXG4gICAgY3R4LmZvbnQgPSBgNzAwICR7dGhpcy5pc0NvbXBhY3QgPyAxNiA6IDE4fXB4IEF1ZGlvd2lkZSwgQ2hha3JhUGV0Y2gsIHNhbnMtc2VyaWZgO1xuICAgIGN0eC50ZXh0QWxpZ24gPSAnY2VudGVyJztcbiAgICBjdHgudGV4dEJhc2VsaW5lID0gJ21pZGRsZSc7XG4gICAgY3R4LmZpbGxTdHlsZSA9IENPTE9SX1dISVRFO1xuICAgIGN0eC5maWxsVGV4dChsYWJlbCwgY3gsIGN5ICsgMSk7XG4gICAgY3R4LnJlc3RvcmUoKTtcbiAgfVxuXG4gIHByaXZhdGUgcmVuZGVyVGl0bGVPdmVybGF5KGN0eDogQ2FudmFzUmVuZGVyaW5nQ29udGV4dDJEKTogdm9pZCB7XG4gICAgY29uc3QgcGFuZWxXID0gTWF0aC5taW4odGhpcy52aWV3VyAtIDMyLCA1NDApO1xuICAgIGNvbnN0IHBhbmVsSCA9IHRoaXMuaXNDb21wYWN0ID8gMjcwIDogMzAwO1xuICAgIGNvbnN0IHB4ID0gTWF0aC5mbG9vcigodGhpcy52aWV3VyAtIHBhbmVsVykgKiAwLjUpO1xuICAgIGNvbnN0IHB5ID0gTWF0aC5mbG9vcih0aGlzLnRvcEh1ZEggKyAodGhpcy52aWV3SCAtIHRoaXMudG9wSHVkSCAtIHBhbmVsSCkgKiAwLjUpO1xuICAgIGNvbnN0IGN4ID0gcHggKyBwYW5lbFcgKiAwLjU7XG5cbiAgICB0aGlzLmRyYXdDaGFtZmVyUGFuZWwoY3R4LCBweCwgcHksIHBhbmVsVywgcGFuZWxILCBDT0xPUl9DWUFOLCBDT0xPUl9NQUdFTlRBKTtcblxuICAgIGN0eC5zYXZlKCk7XG4gICAgY3R4LnRleHRBbGlnbiA9ICdjZW50ZXInO1xuICAgIGN0eC50ZXh0QmFzZWxpbmUgPSAnbWlkZGxlJztcblxuICAgIC8vIFN1YnRpdGxlIHRhZ1xuICAgIGN0eC5mb250ID0gYDcwMCAke3RoaXMuaXNDb21wYWN0ID8gMTEgOiAxM31weCBDaGFrcmFQZXRjaCwgbW9ub3NwYWNlYDtcbiAgICBjdHguZmlsbFN0eWxlID0gQ09MT1JfTUFHRU5UQTtcbiAgICBjdHguZmlsbFRleHQoJ1JFVFJPIFZFQ1RPUiBBUkNBREUgQ0lSQ1VJVCcsIGN4LCBweSArIDQyKTtcblxuICAgIC8vIE1haW4gdGl0bGUgd2l0aCBzeW50aHdhdmUgb2Zmc2V0IG5lb24gc2hhZG93XG4gICAgY29uc3QgdGl0bGVTaXplID0gdGhpcy5pc0NvbXBhY3QgPyAyNCA6IDM2O1xuICAgIGN0eC5mb250ID0gYDQwMCAke3RpdGxlU2l6ZX1weCBBdWRpb3dpZGUsIENoYWtyYVBldGNoLCBzYW5zLXNlcmlmYDtcbiAgICBjb25zdCB0aXRsZVkgPSBweSArICh0aGlzLmlzQ29tcGFjdCA/IDg0IDogOTYpO1xuXG4gICAgY3R4LmZpbGxTdHlsZSA9IENPTE9SX01BR0VOVEE7XG4gICAgY3R4LmZpbGxUZXh0KCdORU9OIFNFUlBFTlQgR1JJRCcsIGN4ICsgMiwgdGl0bGVZICsgMik7XG4gICAgY3R4LmZpbGxTdHlsZSA9IENPTE9SX0NZQU47XG4gICAgY3R4LmZpbGxUZXh0KCdORU9OIFNFUlBFTlQgR1JJRCcsIGN4IC0gMSwgdGl0bGVZIC0gMSk7XG4gICAgY3R4LmZpbGxTdHlsZSA9IENPTE9SX1dISVRFO1xuICAgIGN0eC5maWxsVGV4dCgnTkVPTiBTRVJQRU5UIEdSSUQnLCBjeCwgdGl0bGVZKTtcblxuICAgIC8vIENvbmNpc2UgbWVjaGFuaWNzIHN1bW1hcnlcbiAgICBjdHguZm9udCA9IGA0MDAgJHt0aGlzLmlzQ29tcGFjdCA/IDEzIDogMTV9cHggQ2hha3JhUGV0Y2gsIHNhbnMtc2VyaWZgO1xuICAgIGN0eC5maWxsU3R5bGUgPSAncmdiYSgyNDQsIDI1MSwgMjU1LCAwLjg4KSc7XG4gICAgY3R4LmZpbGxUZXh0KCdDb2xsZWN0IGdsb3dpbmcgbm9kZXMuIERvZGdlIHNoaWZ0aW5nIHdpcmVmcmFtZSBiYXJyaWVycy4nLCBjeCwgdGl0bGVZICsgNDYpO1xuXG4gICAgLy8gUHJpbWFyeSBTdGFydCBDVEFcbiAgICBjb25zdCBjdGFZID0gcHkgKyBwYW5lbEggLSAodGhpcy5pc0NvbXBhY3QgPyA4MiA6IDkwKTtcbiAgICB0aGlzLmRyYXdQcmltYXJ5Q3RhKGN0eCwgY3gsIGN0YVksIE1hdGgubWluKDI0MCwgcGFuZWxXIC0gNjApLCA0OCwgJ1NUQVJUIEdBTUUnLCAnc3RhcnQnKTtcblxuICAgIC8vIENvbnRyb2xzIGhpbnRcbiAgICBjdHguZm9udCA9IGA0MDAgJHt0aGlzLmlzQ29tcGFjdCA/IDExIDogMTN9cHggQ2hha3JhUGV0Y2gsIG1vbm9zcGFjZWA7XG4gICAgY3R4LmZpbGxTdHlsZSA9ICdyZ2JhKDAsIDI0NSwgMjU1LCAwLjgpJztcbiAgICBjb25zdCBoaW50ID0gdGhpcy5pc0NvbXBhY3RcbiAgICAgID8gJ1NXSVBFIE9SIEQtUEFEIFRPIFNURUVSIFx1MjAyMiBUQVAgU1RBUlQnXG4gICAgICA6ICdBUlJPV1MgLyBXQVNEIFRPIFNURUVSICBcdTIwMjIgIE06IEFVRElPICBcdTIwMjIgIFNQQUNFIFRPIFNUQVJUJztcbiAgICBjdHguZmlsbFRleHQoaGludCwgY3gsIHB5ICsgcGFuZWxIIC0gMzApO1xuXG4gICAgY3R4LnJlc3RvcmUoKTtcbiAgfVxuXG4gIHByaXZhdGUgcmVuZGVyUGF1c2VPdmVybGF5KGN0eDogQ2FudmFzUmVuZGVyaW5nQ29udGV4dDJEKTogdm9pZCB7XG4gICAgY29uc3QgcGFuZWxXID0gTWF0aC5taW4odGhpcy52aWV3VyAtIDQwLCAzNjApO1xuICAgIGNvbnN0IHBhbmVsSCA9IDE2MDtcbiAgICBjb25zdCBweCA9IE1hdGguZmxvb3IoKHRoaXMudmlld1cgLSBwYW5lbFcpICogMC41KTtcbiAgICBjb25zdCBweSA9IE1hdGguZmxvb3IoKHRoaXMudmlld0ggLSBwYW5lbEgpICogMC41KTtcbiAgICBjb25zdCBjeCA9IHB4ICsgcGFuZWxXICogMC41O1xuXG4gICAgdGhpcy5kcmF3Q2hhbWZlclBhbmVsKGN0eCwgcHgsIHB5LCBwYW5lbFcsIHBhbmVsSCwgQ09MT1JfTUFHRU5UQSwgQ09MT1JfQ1lBTik7XG5cbiAgICBjdHguc2F2ZSgpO1xuICAgIGN0eC50ZXh0QWxpZ24gPSAnY2VudGVyJztcbiAgICBjdHgudGV4dEJhc2VsaW5lID0gJ21pZGRsZSc7XG4gICAgY3R4LmZvbnQgPSBgNDAwIDI2cHggQXVkaW93aWRlLCBDaGFrcmFQZXRjaCwgc2Fucy1zZXJpZmA7XG4gICAgY3R4LmZpbGxTdHlsZSA9IENPTE9SX1dISVRFO1xuICAgIGN0eC5maWxsVGV4dCgnUEFVU0VEJywgY3gsIHB5ICsgNTgpO1xuXG4gICAgY3R4LmZvbnQgPSBgNDAwIDE0cHggQ2hha3JhUGV0Y2gsIG1vbm9zcGFjZWA7XG4gICAgY3R4LmZpbGxTdHlsZSA9IENPTE9SX0NZQU47XG4gICAgY3R4LmZpbGxUZXh0KCdQUkVTUyBTUEFDRSwgUCBPUiBUQVAgVE8gUkVTVU1FJywgY3gsIHB5ICsgMTEyKTtcbiAgICBjdHgucmVzdG9yZSgpO1xuICB9XG5cbiAgcHJpdmF0ZSByZW5kZXJHYW1lT3Zlck92ZXJsYXkoY3R4OiBDYW52YXNSZW5kZXJpbmdDb250ZXh0MkQpOiB2b2lkIHtcbiAgICBjb25zdCBwYW5lbFcgPSBNYXRoLm1pbih0aGlzLnZpZXdXIC0gMzIsIDQ4MCk7XG4gICAgY29uc3QgcGFuZWxIID0gdGhpcy5pc0NvbXBhY3QgPyAyOTAgOiAzMTA7XG4gICAgY29uc3QgcHggPSBNYXRoLmZsb29yKCh0aGlzLnZpZXdXIC0gcGFuZWxXKSAqIDAuNSk7XG4gICAgY29uc3QgcHkgPSBNYXRoLmZsb29yKHRoaXMudG9wSHVkSCArICh0aGlzLnZpZXdIIC0gdGhpcy50b3BIdWRIIC0gcGFuZWxIKSAqIDAuNSk7XG4gICAgY29uc3QgY3ggPSBweCArIHBhbmVsVyAqIDAuNTtcblxuICAgIHRoaXMuZHJhd0NoYW1mZXJQYW5lbChjdHgsIHB4LCBweSwgcGFuZWxXLCBwYW5lbEgsIENPTE9SX0NSSU1TT04sIENPTE9SX01BR0VOVEEpO1xuXG4gICAgY3R4LnNhdmUoKTtcbiAgICBjdHgudGV4dEFsaWduID0gJ2NlbnRlcic7XG4gICAgY3R4LnRleHRCYXNlbGluZSA9ICdtaWRkbGUnO1xuXG4gICAgY3R4LmZvbnQgPSBgNDAwICR7dGhpcy5pc0NvbXBhY3QgPyAyNCA6IDMyfXB4IEF1ZGlvd2lkZSwgQ2hha3JhUGV0Y2gsIHNhbnMtc2VyaWZgO1xuICAgIGN0eC5maWxsU3R5bGUgPSBDT0xPUl9DUklNU09OO1xuICAgIGN0eC5maWxsVGV4dCgnQ0lSQ1VJVCBTSEFUVEVSRUQnLCBjeCArIDIsIHB5ICsgNDgpO1xuICAgIGN0eC5maWxsU3R5bGUgPSBDT0xPUl9XSElURTtcbiAgICBjdHguZmlsbFRleHQoJ0NJUkNVSVQgU0hBVFRFUkVEJywgY3gsIHB5ICsgNDYpO1xuXG4gICAgaWYgKHRoaXMuaXNOZXdIaWdoU2NvcmUpIHtcbiAgICAgIGN0eC5mb250ID0gYDcwMCAxNHB4IENoYWtyYVBldGNoLCBtb25vc3BhY2VgO1xuICAgICAgY3R4LmZpbGxTdHlsZSA9IENPTE9SX0FNQkVSO1xuICAgICAgY3R4LmZpbGxUZXh0KCdcdTI2MDUgTkVXIEhJR0ggU0NPUkUgXHUyNjA1JywgY3gsIHB5ICsgODQpO1xuICAgIH1cblxuICAgIC8vIFN0YXRzIGJsb2NrXG4gICAgY29uc3Qgc3RhdFkgPSBweSArICh0aGlzLmlzTmV3SGlnaFNjb3JlID8gMTIyIDogMTEyKTtcbiAgICBjb25zdCBjb2xPZmZzZXQgPSBwYW5lbFcgKiAwLjI1O1xuXG4gICAgY3R4LmZvbnQgPSBgNzAwIDEycHggQ2hha3JhUGV0Y2gsIG1vbm9zcGFjZWA7XG4gICAgY3R4LmZpbGxTdHlsZSA9ICdyZ2JhKDAsIDI0NSwgMjU1LCAwLjgpJztcbiAgICBjdHguZmlsbFRleHQoJ0ZJTkFMIFNDT1JFJywgY3ggLSBjb2xPZmZzZXQsIHN0YXRZIC0gMTQpO1xuICAgIGN0eC5maWxsU3R5bGUgPSAncmdiYSgyNTUsIDE5MCwgMTEsIDAuODUpJztcbiAgICBjdHguZmlsbFRleHQoJ0hJR0ggU0NPUkUnLCBjeCArIGNvbE9mZnNldCwgc3RhdFkgLSAxNCk7XG5cbiAgICBjdHguZm9udCA9IGA3MDAgJHt0aGlzLmlzQ29tcGFjdCA/IDIyIDogMjZ9cHggQXVkaW93aWRlLCBDaGFrcmFQZXRjaCwgbW9ub3NwYWNlYDtcbiAgICBjdHguZmlsbFN0eWxlID0gQ09MT1JfV0hJVEU7XG4gICAgY3R4LmZpbGxUZXh0KFN0cmluZyh0aGlzLnNjb3JlKSwgY3ggLSBjb2xPZmZzZXQsIHN0YXRZICsgMTIpO1xuICAgIGN0eC5maWxsU3R5bGUgPSBDT0xPUl9BTUJFUjtcbiAgICBjdHguZmlsbFRleHQoU3RyaW5nKHRoaXMuaGlnaFNjb3JlKSwgY3ggKyBjb2xPZmZzZXQsIHN0YXRZICsgMTIpO1xuXG4gICAgY3R4LmZvbnQgPSBgNzAwIDE0cHggQ2hha3JhUGV0Y2gsIG1vbm9zcGFjZWA7XG4gICAgY3R4LmZpbGxTdHlsZSA9IENPTE9SX01BR0VOVEE7XG4gICAgY3R4LmZpbGxUZXh0KGBTRUNUT1IgJHtTdHJpbmcodGhpcy5sZXZlbCkucGFkU3RhcnQoMiwgJzAnKX0gICBcdTIwMjIgICBNQVggTEVOR1RIICR7dGhpcy5iZXN0TGVuZ3RofWAsIGN4LCBzdGF0WSArIDUyKTtcblxuICAgIGNvbnN0IGN0YVkgPSBweSArIHBhbmVsSCAtIDc2O1xuICAgIHRoaXMuZHJhd1ByaW1hcnlDdGEoY3R4LCBjeCwgY3RhWSwgTWF0aC5taW4oMjMwLCBwYW5lbFcgLSA2MCksIDQ2LCAnUExBWSBBR0FJTicsICdyZXN0YXJ0Jyk7XG5cbiAgICBjdHguZm9udCA9IGA0MDAgMTJweCBDaGFrcmFQZXRjaCwgbW9ub3NwYWNlYDtcbiAgICBjdHguZmlsbFN0eWxlID0gJ3JnYmEoMjQ0LCAyNTEsIDI1NSwgMC43OCknO1xuICAgIGN0eC5maWxsVGV4dCgnU1BBQ0UgLyBFTlRFUiBPUiBUQVAgVE8gUkVTVEFSVCcsIGN4LCBweSArIHBhbmVsSCAtIDI2KTtcblxuICAgIGN0eC5yZXN0b3JlKCk7XG4gIH1cbn1cbiIsICJpbXBvcnQgeyBOZW9uU2VycGVudEdhbWUgfSBmcm9tICcuL2dhbWUnO1xuXG5mdW5jdGlvbiBib290c3RyYXAoKTogdm9pZCB7XG4gIGNvbnN0IGNhbnZhcyA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdnYW1lLWNhbnZhcycpIGFzIEhUTUxDYW52YXNFbGVtZW50IHwgbnVsbDtcbiAgaWYgKCFjYW52YXMpIHtcbiAgICB0aHJvdyBuZXcgRXJyb3IoJ01pc3NpbmcgI2dhbWUtY2FudmFzIGVsZW1lbnQnKTtcbiAgfVxuXG4gIGNvbnN0IGdhbWUgPSBuZXcgTmVvblNlcnBlbnRHYW1lKGNhbnZhcyk7XG4gIGdhbWUuc3RhcnRMb29wKCk7XG59XG5cbmlmIChkb2N1bWVudC5yZWFkeVN0YXRlID09PSAnbG9hZGluZycpIHtcbiAgZG9jdW1lbnQuYWRkRXZlbnRMaXN0ZW5lcignRE9NQ29udGVudExvYWRlZCcsIGJvb3RzdHJhcCwgeyBvbmNlOiB0cnVlIH0pO1xufSBlbHNlIHtcbiAgYm9vdHN0cmFwKCk7XG59XG4iXSwKICAibWFwcGluZ3MiOiAiOztBQUVBLE1BQU0sTUFBTTtBQUNaLE1BQU0sV0FBVyxLQUFLLE1BQU07QUFJNUIsTUFBTSxZQUFZLENBQUMsSUFBSSxJQUFJLElBQUksRUFBRTtBQUNqQyxNQUFNLGNBQWM7QUFBQSxJQUNsQixDQUFDLEdBQUcsR0FBRyxJQUFJLElBQUksSUFBSSxJQUFJLElBQUksQ0FBQztBQUFBO0FBQUEsSUFDNUIsQ0FBQyxHQUFHLEdBQUcsSUFBSSxJQUFJLElBQUksSUFBSSxJQUFJLENBQUM7QUFBQTtBQUFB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
