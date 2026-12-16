(() => {
  var __create = Object.create;
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __getProtoOf = Object.getPrototypeOf;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __commonJS = (cb, mod) => function __require() {
    try {
      return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
    } catch (e) {
      throw mod = 0, e;
    }
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
    // If the importer is in node compatibility mode or this is not an ESM
    // file that has been converted to a CommonJS file using a Babel-
    // compatible transform (i.e. "__esModule" has not been set), then set
    // "default" to the CommonJS "module.exports" for node compatibility.
    isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
    mod
  ));

  // ../tmp/pf-build-phaser-shim-5dyMnc/phaser-global-shim.cjs
  var require_phaser_global_shim = __commonJS({
    "../tmp/pf-build-phaser-shim-5dyMnc/phaser-global-shim.cjs"(exports, module) {
      module.exports = globalThis.Phaser;
    }
  });

  // src/main.ts
  var import_phaser2 = __toESM(require_phaser_global_shim());

  // src/scenes/WorkoutScene.ts
  var import_phaser = __toESM(require_phaser_global_shim());

  // src/audio/AudioEngine.ts
  var SFX_URLS = {
    whistle: "assets/audio/whistle.wav",
    perfect: "assets/audio/perfect.wav",
    great: "assets/audio/great.wav",
    miss: "assets/audio/miss.wav",
    rival_horn: "assets/audio/rival_horn.wav",
    cheer: "assets/audio/cheer.wav",
    ui_click: "assets/audio/ui_click.wav"
  };
  var CHORD_ROOTS = [43.65, 34.65, 38.89, 43.65];
  var CHORD_STABS = [
    [349.23, 415.3, 523.25],
    // Fm (F4, Ab4, C5)
    [277.18, 349.23, 415.3],
    // Db (Db4, F4, Ab4)
    [311.13, 392, 466.16],
    // Eb (Eb4, G4, Bb4)
    [261.63, 329.63, 392, 466.16]
    // C7 (C4, E4, G4, Bb4)
  ];
  var LEAD_HOOK_NOTES = [
    523.25,
    0,
    622.25,
    0,
    698.46,
    0,
    622.25,
    523.25,
    466.16,
    0,
    415.3,
    0,
    466.16,
    523.25,
    0,
    0,
    622.25,
    0,
    698.46,
    0,
    830.61,
    0,
    698.46,
    622.25,
    587.33,
    523.25,
    466.16,
    0,
    523.25,
    0,
    698.46,
    0
  ];
  var AudioEngine = class {
    ctx = null;
    masterGain = null;
    musicGain = null;
    sfxGain = null;
    noiseBuffer = null;
    sfxBuffers = /* @__PURE__ */ new Map();
    titleIntroBuffer = null;
    titleSource = null;
    muted = false;
    unlocked = false;
    loadingStarted = false;
    // Sequencer state
    playing = false;
    paused = false;
    bpm = 124;
    nextStepTime = 0;
    currentStep = 0;
    intensity = 1;
    // 1 = normal, 2 = rival overdrive
    timerId = null;
    isMuted() {
      return this.muted;
    }
    setMuted(mute) {
      this.muted = mute;
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(mute ? 0 : 0.85, this.ctx.currentTime, 0.02);
      }
    }
    toggleMute() {
      this.setMuted(!this.muted);
      return this.muted;
    }
    unlock() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : 0.85;
        this.masterGain.connect(this.ctx.destination);
        this.musicGain = this.ctx.createGain();
        this.musicGain.gain.value = 0.7;
        this.musicGain.connect(this.masterGain);
        this.sfxGain = this.ctx.createGain();
        this.sfxGain.gain.value = 0.85;
        this.sfxGain.connect(this.masterGain);
        this.noiseBuffer = this.createNoiseBuffer(this.ctx);
      }
      if (this.ctx.state === "suspended") {
        void this.ctx.resume();
      }
      this.unlocked = true;
      if (!this.loadingStarted) {
        this.loadingStarted = true;
        void this.preloadBuffers();
      }
    }
    createNoiseBuffer(ctx) {
      const length = ctx.sampleRate * 1;
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      return buffer;
    }
    async preloadBuffers() {
      if (!this.ctx) return;
      const entries = Object.entries(SFX_URLS);
      await Promise.all(
        entries.map(async ([name, url]) => {
          try {
            const resp = await fetch(url);
            if (!resp.ok) return;
            const arr = await resp.arrayBuffer();
            if (this.ctx) {
              const decoded = await this.ctx.decodeAudioData(arr);
              this.sfxBuffers.set(name, decoded);
            }
          } catch {
          }
        })
      );
      try {
        const resp = await fetch("assets/audio/studio_theme_intro.wav");
        if (resp.ok && this.ctx) {
          const arr = await resp.arrayBuffer();
          this.titleIntroBuffer = await this.ctx.decodeAudioData(arr);
        }
      } catch {
      }
    }
    startTitleLoop() {
      this.unlock();
      if (!this.ctx || !this.musicGain || !this.titleIntroBuffer || this.titleSource || this.playing) return;
      try {
        const src = this.ctx.createBufferSource();
        src.buffer = this.titleIntroBuffer;
        src.loop = true;
        const g = this.ctx.createGain();
        g.gain.value = 0.35;
        src.connect(g);
        g.connect(this.musicGain);
        src.start();
        this.titleSource = src;
      } catch {
      }
    }
    stopTitleLoop() {
      if (this.titleSource) {
        try {
          this.titleSource.stop();
          this.titleSource.disconnect();
        } catch {
        }
        this.titleSource = null;
      }
    }
    playSfx(name, volume = 0.75) {
      if (!this.unlocked) this.unlock();
      if (!this.ctx || !this.sfxGain || this.muted) return;
      const buf = this.sfxBuffers.get(name);
      if (buf) {
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        const g2 = this.ctx.createGain();
        g2.gain.value = volume;
        src.connect(g2);
        g2.connect(this.sfxGain);
        src.start();
        return;
      }
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = name === "miss" ? "sawtooth" : "triangle";
      const f = name === "perfect" ? 1046 : name === "great" ? 784 : name === "miss" ? 180 : 880;
      osc.frequency.setValueAtTime(f, now);
      g.gain.setValueAtTime(0.18 * volume, now);
      g.gain.exponentialRampToValueAtTime(1e-3, now + 0.14);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.15);
    }
    startSequencer(bpm) {
      this.unlock();
      this.stopTitleLoop();
      this.stopSequencer();
      this.bpm = bpm;
      this.intensity = 1;
      this.currentStep = 0;
      this.paused = false;
      this.playing = true;
      if (!this.ctx) return;
      this.nextStepTime = this.ctx.currentTime + 0.05;
      this.timerId = window.setInterval(() => this.schedulerTick(), 25);
    }
    setBpm(bpm) {
      this.bpm = bpm;
    }
    setIntensity(level) {
      this.intensity = level;
    }
    setPaused(pause) {
      this.paused = pause;
      if (!pause && this.ctx && this.playing) {
        this.nextStepTime = this.ctx.currentTime + 0.04;
      }
    }
    stopSequencer() {
      this.playing = false;
      if (this.timerId !== null) {
        window.clearInterval(this.timerId);
        this.timerId = null;
      }
    }
    schedulerTick() {
      if (!this.playing || this.paused || !this.ctx || !this.musicGain) return;
      const stepDuration = 60 / this.bpm / 4;
      while (this.nextStepTime < this.ctx.currentTime + 0.12) {
        this.scheduleStep(this.currentStep, this.nextStepTime, stepDuration);
        this.nextStepTime += stepDuration;
        this.currentStep++;
      }
    }
    scheduleStep(step, time, stepDur) {
      if (!this.ctx || !this.musicGain) return;
      const stepInBar = step % 16;
      const barIndex = Math.floor(step / 16) % 4;
      const root = CHORD_ROOTS[barIndex];
      if (stepInBar % 4 === 0) {
        this.triggerKick(time);
      }
      if (stepInBar === 4 || stepInBar === 12 || barIndex === 3 && stepInBar === 15) {
        this.triggerSnare(time, stepInBar === 15 ? 0.5 : 0.9);
      }
      if (stepInBar % 4 === 2) {
        this.triggerHat(time, true);
      } else if (stepInBar % 2 === 1 || this.intensity === 2) {
        this.triggerHat(time, false);
      }
      const bassMap = {
        0: { mult: 1, pop: false },
        2: { mult: 1, pop: false },
        3: { mult: 2, pop: true },
        6: { mult: 1, pop: false },
        7: { mult: 2, pop: true },
        8: { mult: 1, pop: false },
        10: { mult: 1.5, pop: false },
        11: { mult: 2, pop: true },
        14: { mult: 1.78, pop: false },
        15: { mult: 2, pop: true }
      };
      const bassNote = bassMap[stepInBar];
      if (bassNote) {
        this.triggerSlapBass(time, root * bassNote.mult, stepDur * (bassNote.pop ? 0.8 : 1.3), bassNote.pop);
      }
      if (stepInBar === 0 || stepInBar === 6 || stepInBar === 10 || this.intensity === 2 && stepInBar === 14) {
        const chord = CHORD_STABS[barIndex];
        this.triggerSynthStab(time, chord, stepDur * 1.6);
      }
      const hookIdx = step % LEAD_HOOK_NOTES.length;
      const hookFreq = LEAD_HOOK_NOTES[hookIdx];
      if (hookFreq > 0) {
        const octaveBoost = this.intensity === 2 ? 1 : 1;
        this.triggerSynthLead(time, hookFreq * octaveBoost, stepDur * 1.45);
      }
    }
    triggerKick(time) {
      if (!this.ctx || !this.musicGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(145, time);
      osc.frequency.exponentialRampToValueAtTime(44, time + 0.09);
      g.gain.setValueAtTime(0.55, time);
      g.gain.exponentialRampToValueAtTime(1e-3, time + 0.16);
      osc.connect(g);
      g.connect(this.musicGain);
      osc.start(time);
      osc.stop(time + 0.17);
    }
    triggerSnare(time, level = 0.9) {
      if (!this.ctx || !this.musicGain || !this.noiseBuffer) return;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(1800, time);
      filter.Q.value = 0.9;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.32 * level, time);
      g.gain.setValueAtTime(0.24 * level, time + 0.06);
      g.gain.exponentialRampToValueAtTime(1e-3, time + 0.14);
      src.connect(filter);
      filter.connect(g);
      g.connect(this.musicGain);
      src.start(time);
      src.stop(time + 0.15);
      const osc = this.ctx.createOscillator();
      const og = this.ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(210, time);
      osc.frequency.exponentialRampToValueAtTime(110, time + 0.06);
      og.gain.setValueAtTime(0.22 * level, time);
      og.gain.exponentialRampToValueAtTime(1e-3, time + 0.08);
      osc.connect(og);
      og.connect(this.musicGain);
      osc.start(time);
      osc.stop(time + 0.09);
    }
    triggerHat(time, open) {
      if (!this.ctx || !this.musicGain || !this.noiseBuffer) return;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const hp = this.ctx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.setValueAtTime(7200, time);
      const g = this.ctx.createGain();
      const dur = open ? 0.11 : 0.04;
      g.gain.setValueAtTime(open ? 0.13 : 0.07, time);
      g.gain.exponentialRampToValueAtTime(1e-3, time + dur);
      src.connect(hp);
      hp.connect(g);
      g.connect(this.musicGain);
      src.start(time);
      src.stop(time + dur + 0.01);
    }
    triggerSlapBass(time, freq, dur, pop) {
      if (!this.ctx || !this.musicGain) return;
      const osc1 = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      osc1.type = "sawtooth";
      osc2.type = "square";
      osc1.frequency.setValueAtTime(freq, time);
      osc2.frequency.setValueAtTime(freq * 1.004, time);
      const filter = this.ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.Q.value = pop ? 8.5 : 5.5;
      filter.frequency.setValueAtTime(pop ? 3200 : 1900, time);
      filter.frequency.exponentialRampToValueAtTime(220, time + Math.min(dur, 0.16));
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(pop ? 0.28 : 0.34, time);
      g.gain.exponentialRampToValueAtTime(1e-3, time + dur);
      osc1.connect(filter);
      osc2.connect(filter);
      filter.connect(g);
      g.connect(this.musicGain);
      osc1.start(time);
      osc2.start(time);
      osc1.stop(time + dur + 0.02);
      osc2.stop(time + dur + 0.02);
    }
    triggerSynthStab(time, freqs, dur) {
      if (!this.ctx || !this.musicGain) return;
      const filter = this.ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(2600, time);
      filter.frequency.exponentialRampToValueAtTime(750, time + dur);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.06, time);
      g.gain.exponentialRampToValueAtTime(1e-3, time + dur);
      filter.connect(g);
      g.connect(this.musicGain);
      for (const f of freqs) {
        const osc = this.ctx.createOscillator();
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(f, time);
        osc.connect(filter);
        osc.start(time);
        osc.stop(time + dur + 0.02);
      }
    }
    triggerSynthLead(time, freq, dur) {
      if (!this.ctx || !this.musicGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = "square";
      osc.frequency.setValueAtTime(freq, time);
      const filter = this.ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(3400, time);
      filter.frequency.exponentialRampToValueAtTime(1100, time + dur);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(this.intensity === 2 ? 0.11 : 0.085, time);
      g.gain.exponentialRampToValueAtTime(1e-3, time + dur);
      osc.connect(filter);
      filter.connect(g);
      g.connect(this.musicGain);
      osc.start(time);
      osc.stop(time + dur + 0.02);
    }
  };

  // src/platform.ts
  var STORAGE_KEY = "neon_beat_aerobics_v1";
  var DEFAULT_RECORD = {
    bestScore: 0,
    bestStars: 0,
    bestCombo: 0,
    routinesCleared: 0
  };
  var memoryFallback = /* @__PURE__ */ new Map();
  function sanitizeRecord(raw) {
    if (!raw || typeof raw !== "object") {
      return { ...DEFAULT_RECORD };
    }
    const obj = raw;
    return {
      bestScore: typeof obj.bestScore === "number" && Number.isFinite(obj.bestScore) && obj.bestScore >= 0 ? Math.floor(obj.bestScore) : 0,
      bestStars: typeof obj.bestStars === "number" && Number.isFinite(obj.bestStars) ? Math.max(0, Math.min(5, obj.bestStars)) : 0,
      bestCombo: typeof obj.bestCombo === "number" && Number.isFinite(obj.bestCombo) && obj.bestCombo >= 0 ? Math.floor(obj.bestCombo) : 0,
      routinesCleared: typeof obj.routinesCleared === "number" && Number.isFinite(obj.routinesCleared) && obj.routinesCleared >= 0 ? Math.floor(obj.routinesCleared) : 0
    };
  }
  async function loadBestRecord() {
    const storage = window.pillowfort?.storage;
    if (storage) {
      try {
        const timeout = new Promise((resolve) => setTimeout(() => resolve(null), 600));
        const data = await Promise.race([storage.get(STORAGE_KEY, DEFAULT_RECORD), timeout]);
        return sanitizeRecord(data);
      } catch {
        return { ...DEFAULT_RECORD };
      }
    }
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        return sanitizeRecord(JSON.parse(raw));
      }
    } catch {
      const mem = memoryFallback.get(STORAGE_KEY);
      if (mem) {
        return sanitizeRecord(JSON.parse(mem));
      }
    }
    return { ...DEFAULT_RECORD };
  }
  async function saveBestRecord(record) {
    const clean = sanitizeRecord(record);
    const storage = window.pillowfort?.storage;
    if (storage) {
      try {
        await storage.set(STORAGE_KEY, clean);
        return;
      } catch {
      }
    }
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
    } catch {
      memoryFallback.set(STORAGE_KEY, JSON.stringify(clean));
    }
  }
  function registerAutoSave(getter) {
    const storage = window.pillowfort?.storage;
    if (storage?.onAutoSave) {
      return storage.onAutoSave(
        () => ({
          [STORAGE_KEY]: sanitizeRecord(getter())
        }),
        { intervalMs: 1e4 }
      );
    }
    return () => {
    };
  }
  function setTouchControls(enabled) {
    try {
      window.pillowfort?.gamepad?.setControls(
        enabled ? { dpad: "arrows" } : null
      );
    } catch {
    }
  }

  // src/rhythm/ChartGenerator.ts
  var DIFFICULTIES = {
    warmup: {
      id: "warmup",
      label: "WARM-UP",
      bpmMultiplier: 0.92,
      density: 1,
      starDrainPerMiss: 0.35
    },
    pro: {
      id: "pro",
      label: "AEROBICS PRO",
      bpmMultiplier: 1,
      density: 2,
      starDrainPerMiss: 0.48
    },
    turbo: {
      id: "turbo",
      label: "TURBO BURN",
      bpmMultiplier: 1.1,
      density: 3,
      starDrainPerMiss: 0.58
    }
  };
  var ROUTINE_SECTIONS = [
    {
      name: "WARM-UP BOUNCE",
      startBeat: 4,
      endBeat: 36,
      isRivalChallenge: false,
      pepTalk: "LET'S GO, SQUAD! KNEES HIGH, HIT THOSE ARROWS!"
    },
    {
      name: "CARDIO GROOVE",
      startBeat: 36,
      endBeat: 56,
      isRivalChallenge: false,
      pepTalk: "PUMP THOSE ARMS! MAKE THOSE LEG WARMERS GLOW!"
    },
    {
      name: "RIVAL SHOWDOWN!",
      startBeat: 56,
      endBeat: 88,
      isRivalChallenge: true,
      pepTalk: "ROXY CHROME CRASHED THE SET! OUT-DANCE HER NOW!"
    },
    {
      name: "COOL-DOWN SIZZLE",
      startBeat: 88,
      endBeat: 108,
      isRivalChallenge: false,
      pepTalk: "WAY TO BURN! KEEP THAT COMBO STREAK ALIVE!"
    },
    {
      name: "PRIME-TIME FINALE!",
      startBeat: 108,
      endBeat: 136,
      isRivalChallenge: true,
      pepTalk: "FINAL CAMERAS ROLLING! GIVE ME EVERYTHING YOU GOT!"
    }
  ];
  var TOTAL_ROUTINE_BEATS = 138;
  var STEP_MOTIFS = [
    [0, 3, 0, 3],
    // Step-touch left-right
    [1, 2, 1, 2],
    // Squat and star-jump!
    [0, 1, 2, 3],
    // Wave sweep
    [3, 2, 1, 0],
    // Reverse wave
    [0, 2, 3, 2],
    // Grapevine bounce
    [1, 0, 1, 3]
    // Low lunge combos
  ];
  function generateRoutine(difficultyId) {
    const diff = DIFFICULTIES[difficultyId];
    const baseBpm = Math.round(124 * diff.bpmMultiplier);
    const secPerBeat = 60 / baseBpm;
    const notes = [];
    let nextId = 1;
    let seed = 1984;
    const nextRand = () => {
      seed = seed * 1664525 + 1013904223 >>> 0;
      return seed / 4294967296;
    };
    for (const section of ROUTINE_SECTIONS) {
      const rival = section.isRivalChallenge;
      for (let beat = section.startBeat; beat < section.endBeat; beat++) {
        const motif = STEP_MOTIFS[Math.floor((beat - section.startBeat) / 4) % STEP_MOTIFS.length];
        const lane = motif[beat % 4];
        notes.push({
          id: nextId++,
          beat,
          timeSec: beat * secPerBeat,
          lane,
          isRivalNote: rival,
          hit: false,
          missed: false
        });
        const offbeatChance = (diff.density === 1 ? 0.14 : diff.density === 2 ? 0.35 : 0.62) + (rival ? 0.28 : 0);
        if (beat % 2 === 1 && nextRand() < offbeatChance && beat + 0.5 < section.endBeat) {
          const offLane = (lane + (nextRand() < 0.5 ? 1 : 3)) % 4;
          notes.push({
            id: nextId++,
            beat: beat + 0.5,
            timeSec: (beat + 0.5) * secPerBeat,
            lane: offLane,
            isRivalNote: rival,
            hit: false,
            missed: false
          });
        }
        if (diff.density >= 2 && beat % 8 === 0 && beat > section.startBeat && rival) {
          const pairLane = lane === 0 ? 3 : lane === 3 ? 0 : lane === 1 ? 2 : 1;
          notes.push({
            id: nextId++,
            beat,
            timeSec: beat * secPerBeat,
            lane: pairLane,
            isRivalNote: true,
            hit: false,
            missed: false
          });
        }
      }
    }
    notes.sort((a, b) => a.timeSec - b.timeSec);
    return {
      baseBpm,
      totalDurationSec: TOTAL_ROUTINE_BEATS * secPerBeat,
      notes,
      sections: ROUTINE_SECTIONS
    };
  }

  // src/scenes/WorkoutScene.ts
  var LANES = [
    { index: 0, name: "LEFT", keyHint: "\u2190 / A", angleDeg: -90, color: 16735932, hex: "#ff5ebc" },
    { index: 1, name: "DOWN", keyHint: "\u2193 / S", angleDeg: 180, color: 3729663, hex: "#38e8ff" },
    { index: 2, name: "UP", keyHint: "\u2191 / W", angleDeg: 0, color: 6094768, hex: "#5cffb0" },
    { index: 3, name: "RIGHT", keyHint: "\u2192 / D", angleDeg: 90, color: 16770637, hex: "#ffe64d" }
  ];
  var HYPE_WORDS_PERFECT = ["FABULOUS!", "ON FIRE!", "TOTALLY RAD!", "ELECTRIC!", "MAX POWER!"];
  var HYPE_WORDS_GREAT = ["FEEL THE BURN!", "KEEP PUSHING!", "GROOVY!", "WORK IT!"];
  var HYPE_WORDS_GOOD = ["NICE STEP!", "STAY ON BEAT!", "GO GO GO!"];
  var PEP_COMBO_LINES = [
    "FEEL THE BURN! YOUR LEG WARMERS ARE SMOKING!",
    "PURE 80s MAGIC! THE CAMERAS LOVE YOU!",
    "UNSTOPPABLE! PUMP THAT NEON ENERGY!",
    "LOOK AT THAT FORM! PRIME-TIME PERFECTION!"
  ];
  var PEP_LOW_STAR_LINES = [
    "WAKE UP, SPANDEX SQUAD! HIT THOSE ARROWS!",
    "DON'T QUIT ON ME NOW! EYES ON THE BEAT!",
    "PUSH THROUGH THE BURN! PICK UP THAT TEMPO!"
  ];
  var WorkoutScene = class extends import_phaser.default.Scene {
    audio = new AudioEngine();
    screen = "title";
    difficulty = "pro";
    routine;
    bestRecord = { bestScore: 0, bestStars: 0, bestCombo: 0, routinesCleared: 0 };
    unsubscribeAutoSave = null;
    // Gameplay stats
    score = 0;
    combo = 0;
    maxCombo = 0;
    hits = 0;
    misses = 0;
    perfects = 0;
    stars = 3;
    restarts = 0;
    songTimeSec = 0;
    leadInSec = 1.6;
    paused = false;
    rewindingTimer = 0;
    currentSectionIdx = -1;
    // Rival challenge state
    rivalActive = false;
    rivalChallengeHits = 0;
    rivalChallengeMisses = 0;
    rivalChallengesWon = 0;
    rivalAuraPhase = 0;
    // Lead pose state
    currentPose = "idle";
    lastLane = -1;
    poseHoldTimer = 0;
    beatPhase = 0;
    lastBeatInt = -1;
    // Layout metrics
    viewW = 1280;
    viewH = 720;
    stageCenterX = 360;
    stageCenterY = 390;
    leadBaseScale = 0.5;
    highwayX = 760;
    highwayW = 400;
    highwayTop = 90;
    highwayBottom = 670;
    receptorY = 175;
    laneCentersX = [810, 910, 1010, 1110];
    noteTravelSec = 1.55;
    // Background & Stage objects
    bgImage;
    spotlightLeft;
    spotlightRight;
    spotlightCenter;
    boomboxLeft;
    boomboxRight;
    leadSprite;
    backupLeft;
    backupRight;
    rivalSprite;
    rivalAura;
    rivalTag;
    // Rhythm Highway objects
    highwayContainer;
    highwayBg;
    receptorSprites = [];
    receptorRings = [];
    receptorLabels = [];
    activeNotes = /* @__PURE__ */ new Map();
    judgmentText;
    judgmentTimer = 0;
    popups = [];
    // Retro TV Broadcast HUD
    hudContainer;
    tvFrameGfx;
    scanlinesGfx;
    liveDot;
    liveText;
    showBadgeText;
    sectionBadgeText;
    scoreText;
    comboText;
    starIcons = [];
    starBarBg;
    starBarFill;
    progressBarBg;
    progressBarFill;
    muteBtn;
    muteBtnText;
    pauseBtn;
    pauseBtnText;
    // Drill Sergeant Sarge Flex Pep Talk Banner
    pepContainer;
    pepBg;
    pepPortrait;
    pepSpeakerText;
    pepSpeechText;
    pepTimer = 0;
    pepCooldown = 0;
    // Rewind & Pause Overlays
    rewindBanner;
    rewindText;
    pauseOverlay;
    // Title & GameOver Overlays
    titleOverlay;
    titleBestText;
    diffButtons = [];
    gameOverOverlay;
    goTitleText;
    goStatsText;
    goStars = [];
    // Input state
    prevGamepadButtons = [];
    resizeHandler = null;
    keydownHandler = null;
    constructor() {
      super("WorkoutScene");
    }
    init() {
      this.screen = "title";
      this.paused = false;
      this.rewindingTimer = 0;
      this.score = 0;
      this.combo = 0;
      this.maxCombo = 0;
      this.hits = 0;
      this.misses = 0;
      this.perfects = 0;
      this.stars = 3;
      this.restarts = 0;
      this.songTimeSec = 0;
      this.currentSectionIdx = -1;
      this.rivalActive = false;
      this.rivalChallengeHits = 0;
      this.rivalChallengeMisses = 0;
      this.rivalChallengesWon = 0;
      this.rivalAuraPhase = 0;
      this.currentPose = "idle";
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
    preload() {
      const w = this.scale.width;
      const h = this.scale.height;
      const loadGfx = this.add.graphics();
      loadGfx.fillStyle(2757197, 1);
      loadGfx.fillRect(0, 0, w, h);
      loadGfx.fillStyle(16735932, 0.85);
      loadGfx.fillRoundedRect(w / 2 - 170, h / 2 - 22, 340, 44, 12);
      const loadTxt = this.add.text(w / 2, h / 2, "TUNING STUDIO 84...", {
        fontFamily: "ChakraPetch",
        fontSize: "20px",
        color: "#ffe64d"
      }).setOrigin(0.5);
      this.load.once("complete", () => {
        loadGfx.destroy();
        loadTxt.destroy();
      });
      this.load.image("studio_floor", "assets/backgrounds/studio_floor.png");
      this.load.image("instructor_lead", "assets/sprites/instructor_lead.png");
      this.load.image("pose_left", "assets/sprites/instructor_pose_left.png");
      this.load.image("pose_down", "assets/sprites/instructor_pose_down.png");
      this.load.image("pose_up", "assets/sprites/instructor_pose_up.png");
      this.load.image("pose_right", "assets/sprites/instructor_pose_right.png");
      this.load.image("coach_sarge", "assets/sprites/coach_sarge.png");
      this.load.image("boombox", "assets/sprites/boombox.png");
      this.load.image("arrow_cue", "assets/sprites/arrow_cue.png");
      this.load.image("star_badge", "assets/sprites/star_badge.png");
      this.load.spritesheet("lead_dance", "assets/sprites/instructor_lead_dance_8x4.png", {
        frameWidth: 512,
        frameHeight: 512
      });
      this.load.spritesheet("backup_dance", "assets/sprites/instructor_backup_dance_8x4.png", {
        frameWidth: 512,
        frameHeight: 512
      });
      this.load.spritesheet("rival_dance", "assets/sprites/rival_icon_dance_8x4.png", {
        frameWidth: 512,
        frameHeight: 512
      });
    }
    create() {
      this.createAnimations();
      this.routine = generateRoutine(this.difficulty);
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
      this.setScreen("title");
      this.resizeHandler = () => this.layoutScene();
      this.scale.on("resize", this.resizeHandler);
      this.events.once("shutdown", () => this.cleanupScene());
      this.events.once("destroy", () => this.cleanupScene());
    }
    cleanupScene() {
      this.audio.stopSequencer();
      this.audio.stopTitleLoop();
      setTouchControls(false);
      if (this.unsubscribeAutoSave) {
        this.unsubscribeAutoSave();
        this.unsubscribeAutoSave = null;
      }
      if (this.resizeHandler) {
        this.scale.off("resize", this.resizeHandler);
        this.resizeHandler = null;
      }
      if (this.keydownHandler) {
        window.removeEventListener("keydown", this.keydownHandler);
        this.keydownHandler = null;
      }
    }
    createAnimations() {
      if (!this.anims.exists("lead_dance_loop")) {
        this.anims.create({
          key: "lead_dance_loop",
          frames: this.anims.generateFrameNumbers("lead_dance", { start: 0, end: 23 }),
          frameRate: 10,
          repeat: -1
        });
      }
      if (!this.anims.exists("backup_dance_loop")) {
        this.anims.create({
          key: "backup_dance_loop",
          frames: this.anims.generateFrameNumbers("backup_dance", { start: 0, end: 25 }),
          frameRate: 10,
          repeat: -1
        });
      }
      if (!this.anims.exists("rival_dance_loop")) {
        this.anims.create({
          key: "rival_dance_loop",
          frames: this.anims.generateFrameNumbers("rival_dance", { start: 0, end: 25 }),
          frameRate: 11,
          repeat: -1
        });
      }
    }
    buildStage() {
      this.bgImage = this.add.image(0, 0, "studio_floor").setOrigin(0.5).setDepth(0);
      this.spotlightLeft = this.add.circle(0, 0, 150, 16737996, 0.14).setDepth(1);
      this.spotlightRight = this.add.circle(0, 0, 150, 3729663, 0.14).setDepth(1);
      this.spotlightCenter = this.add.circle(0, 0, 175, 16770637, 0.15).setDepth(1);
      this.boomboxLeft = this.add.image(0, 0, "boombox").setDepth(4);
      this.boomboxRight = this.add.image(0, 0, "boombox").setDepth(4);
      this.backupLeft = this.add.sprite(0, 0, "backup_dance").setDepth(5);
      this.backupLeft.play("backup_dance_loop");
      this.backupRight = this.add.sprite(0, 0, "backup_dance").setDepth(5).setFlipX(true);
      this.backupRight.play({ key: "backup_dance_loop", startFrame: 12 });
      this.leadSprite = this.add.sprite(0, 0, "lead_dance").setDepth(7);
      this.leadSprite.play("lead_dance_loop");
      this.rivalAura = this.add.circle(0, 0, 110, 12078591, 0.25).setDepth(6).setVisible(false);
      this.rivalAura.setStrokeStyle(5, 16770637, 0.9);
      this.rivalSprite = this.add.sprite(0, 0, "rival_dance").setDepth(8).setVisible(false);
      this.rivalSprite.play("rival_dance_loop");
      this.rivalTag = this.add.text(0, 0, "RIVAL: ROXY CHROME!", {
        fontFamily: "Bangers",
        fontSize: "26px",
        color: "#ffe64d",
        stroke: "#2d0b4f",
        strokeThickness: 6
      }).setOrigin(0.5).setDepth(9).setVisible(false);
    }
    buildHighway() {
      this.highwayContainer = this.add.container(0, 0).setDepth(12);
      this.highwayBg = this.add.graphics();
      this.highwayContainer.add(this.highwayBg);
      for (let i = 0; i < 4; i++) {
        const meta = LANES[i];
        const ring = this.add.circle(0, 0, 34, 1706803, 0.85);
        ring.setStrokeStyle(4, meta.color, 0.95);
        const receptor = this.add.image(0, 0, "arrow_cue").setAngle(meta.angleDeg).setTint(meta.color).setAlpha(0.45);
        const label = this.add.text(0, 0, meta.keyHint, {
          fontFamily: "ChakraPetch",
          fontSize: "15px",
          color: "#ffffff",
          stroke: "#1a0b33",
          strokeThickness: 4
        }).setOrigin(0.5);
        ring.setInteractive({ useHandCursor: true });
        ring.on("pointerdown", () => {
          if (this.screen === "playing" && !this.paused && this.rewindingTimer <= 0) {
            this.audio.unlock();
            this.handleLaneInput(meta.index);
          }
        });
        this.receptorRings.push(ring);
        this.receptorSprites.push(receptor);
        this.receptorLabels.push(label);
        this.highwayContainer.add([ring, receptor, label]);
      }
      this.judgmentText = this.add.text(0, 0, "", {
        fontFamily: "Bangers",
        fontSize: "42px",
        color: "#ffe64d",
        stroke: "#260845",
        strokeThickness: 8
      }).setOrigin(0.5).setDepth(24).setAlpha(0);
    }
    buildBroadcastHud() {
      this.tvFrameGfx = this.add.graphics().setDepth(30);
      this.scanlinesGfx = this.add.graphics().setDepth(29);
      this.hudContainer = this.add.container(0, 0).setDepth(32);
      this.liveDot = this.add.circle(0, 0, 7, 16722773);
      this.liveText = this.add.text(0, 0, "LIVE \u2022 CH 84", {
        fontFamily: "ChakraPetch",
        fontSize: "16px",
        color: "#ffffff",
        stroke: "#1d0b36",
        strokeThickness: 4
      }).setOrigin(0, 0.5);
      this.showBadgeText = this.add.text(0, 0, "NEON BEAT AEROBICS", {
        fontFamily: "Bangers",
        fontSize: "26px",
        color: "#ffe64d",
        stroke: "#2a0948",
        strokeThickness: 6
      }).setOrigin(0, 0.5);
      this.sectionBadgeText = this.add.text(0, 0, "WARM-UP BOUNCE", {
        fontFamily: "ChakraPetch",
        fontSize: "15px",
        color: "#5cffb0",
        stroke: "#1d0b36",
        strokeThickness: 4
      }).setOrigin(0, 0.5);
      this.scoreText = this.add.text(0, 0, "SCORE 000000", {
        fontFamily: "ChakraPetch",
        fontSize: "22px",
        color: "#ffffff",
        stroke: "#1d0b36",
        strokeThickness: 5
      }).setOrigin(1, 0.5);
      this.comboText = this.add.text(0, 0, "COMBO x0", {
        fontFamily: "Bangers",
        fontSize: "28px",
        color: "#38e8ff",
        stroke: "#1d0b36",
        strokeThickness: 6
      }).setOrigin(1, 0.5);
      this.starBarBg = this.add.rectangle(0, 0, 170, 14, 1640752, 0.85).setStrokeStyle(2, 16735932);
      this.starBarFill = this.add.rectangle(0, 0, 102, 10, 16770637, 1).setOrigin(0, 0.5);
      for (let i = 0; i < 5; i++) {
        const s = this.add.image(0, 0, "star_badge").setDisplaySize(26, 26);
        this.starIcons.push(s);
      }
      this.progressBarBg = this.add.rectangle(0, 0, 400, 8, 1640752, 0.85).setStrokeStyle(1.5, 3729663);
      this.progressBarFill = this.add.rectangle(0, 0, 0, 6, 16735932, 1).setOrigin(0, 0.5);
      this.muteBtn = this.makeHudPill("SOUND: ON", 3729663, () => {
        this.audio.unlock();
        const muted = this.audio.toggleMute();
        this.muteBtnText.setText(muted ? "SOUND: OFF" : "SOUND: ON");
        if (!muted) this.audio.playSfx("ui_click", 0.6);
      });
      this.muteBtnText = this.muteBtn.getData("label");
      this.pauseBtn = this.makeHudPill("PAUSE", 16735932, () => {
        if (this.screen === "playing") {
          this.audio.playSfx("ui_click", 0.6);
          if (this.paused) this.resumeGame();
          else this.pauseGame();
        }
      });
      this.pauseBtnText = this.pauseBtn.getData("label");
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
        this.pauseBtn
      ]);
    }
    makeHudPill(labelStr, strokeColor, onClick) {
      const c = this.add.container(0, 0);
      const bg = this.add.rectangle(0, 0, 108, 32, 2231618, 0.92).setStrokeStyle(2.5, strokeColor);
      const label = this.add.text(0, 0, labelStr, {
        fontFamily: "ChakraPetch",
        fontSize: "14px",
        color: "#ffffff"
      }).setOrigin(0.5);
      bg.setInteractive({ useHandCursor: true });
      bg.on("pointerdown", onClick);
      bg.on("pointerover", () => bg.setFillStyle(3807339, 0.96));
      bg.on("pointerout", () => bg.setFillStyle(2231618, 0.92));
      c.add([bg, label]);
      c.setData("label", label);
      return c;
    }
    buildPepBanner() {
      this.pepContainer = this.add.container(0, 0).setDepth(26).setAlpha(0);
      this.pepBg = this.add.graphics();
      this.pepPortrait = this.add.image(-130, 0, "coach_sarge").setDisplaySize(76, 76);
      this.pepSpeakerText = this.add.text(-80, -24, "SARGE FLEX SAYS:", {
        fontFamily: "ChakraPetch",
        fontSize: "13px",
        color: "#ffe64d"
      }).setOrigin(0, 0.5);
      this.pepSpeechText = this.add.text(-80, 6, "LET'S GO, SQUAD!", {
        fontFamily: "ChakraPetch",
        fontSize: "16px",
        color: "#ffffff",
        wordWrap: { width: 250 }
      }).setOrigin(0, 0.5);
      this.pepContainer.add([this.pepBg, this.pepPortrait, this.pepSpeakerText, this.pepSpeechText]);
    }
    drawPepBg(borderColor) {
      this.pepBg.clear();
      this.pepBg.fillStyle(2034237, 0.93);
      this.pepBg.fillRoundedRect(-178, -46, 356, 92, 14);
      this.pepBg.lineStyle(3.5, borderColor, 1);
      this.pepBg.strokeRoundedRect(-178, -46, 356, 92, 14);
    }
    buildOverlays() {
      this.rewindBanner = this.add.container(0, 0).setDepth(45).setVisible(false);
      const rwBg = this.add.rectangle(0, 0, 560, 140, 2492485, 0.95).setStrokeStyle(5, 16770637);
      const rwSarge = this.add.image(-210, 0, "coach_sarge").setDisplaySize(104, 104);
      this.rewindText = this.add.text(45, -16, "CUT! TAKE IT FROM THE TOP!", {
        fontFamily: "Bangers",
        fontSize: "40px",
        color: "#ffe64d",
        stroke: "#ff2b85",
        strokeThickness: 6
      }).setOrigin(0.5);
      const rwSub = this.add.text(45, 32, "STAR RATING DROPPED \u2014 REWINDING TAPE...", {
        fontFamily: "ChakraPetch",
        fontSize: "16px",
        color: "#38e8ff"
      }).setOrigin(0.5);
      this.rewindBanner.add([rwBg, rwSarge, this.rewindText, rwSub]);
      this.pauseOverlay = this.add.container(0, 0).setDepth(48).setVisible(false);
      const pDim = this.add.rectangle(0, 0, 2e3, 2e3, 1180964, 0.72).setInteractive();
      const pBox = this.add.rectangle(0, 0, 420, 260, 2296389, 0.96).setStrokeStyle(4, 3729663);
      const pTitle = this.add.text(0, -78, "TAPE PAUSED", {
        fontFamily: "Bangers",
        fontSize: "48px",
        color: "#ffe64d",
        stroke: "#1d0b36",
        strokeThickness: 6
      }).setOrigin(0.5);
      const resumeBtn = this.makeActionButton(0, -6, 230, 50, "RESUME WORKOUT", 6094768, 1706038, () => {
        this.audio.playSfx("ui_click", 0.6);
        this.resumeGame();
      });
      const restartBtn = this.makeActionButton(0, 62, 230, 46, "RESTART ROUTINE", 16735932, 16777215, () => {
        this.audio.playSfx("ui_click", 0.6);
        this.startWorkout();
      });
      this.pauseOverlay.add([pDim, pBox, pTitle, resumeBtn, restartBtn]);
      this.titleOverlay = this.add.container(0, 0).setDepth(50);
      const tBackdrop = this.add.rectangle(0, 0, 2600, 2600, 1443627, 0.36);
      const tPanel = this.add.graphics();
      tPanel.fillStyle(2034237, 0.9);
      tPanel.fillRoundedRect(-270, -210, 540, 420, 22);
      tPanel.lineStyle(5, 16735932, 1);
      tPanel.strokeRoundedRect(-270, -210, 540, 420, 22);
      tPanel.lineStyle(2.5, 3729663, 0.9);
      tPanel.strokeRoundedRect(-261, -201, 522, 402, 18);
      const tLive = this.add.text(0, -172, "CHANNEL 84 \u2022 LIVE STUDIO AEROBICS", {
        fontFamily: "ChakraPetch",
        fontSize: "15px",
        color: "#38e8ff"
      }).setOrigin(0.5);
      const tTitle = this.add.text(0, -112, "NEON BEAT\nAEROBICS", {
        fontFamily: "Bangers",
        fontSize: "58px",
        color: "#ffe64d",
        align: "center",
        lineSpacing: -4,
        stroke: "#ff2b85",
        strokeThickness: 9
      }).setOrigin(0.5);
      const tSub = this.add.text(0, -26, "Follow Coach Sunny, out-dance rival Roxy Chrome,\nand keep your Star Rating high!", {
        fontFamily: "ChakraPetch",
        fontSize: "15px",
        color: "#f2e6ff",
        align: "center"
      }).setOrigin(0.5);
      const diffIds = ["warmup", "pro", "turbo"];
      diffIds.forEach((id, idx) => {
        const bx = (idx - 1) * 164;
        const by = 32;
        const g = this.add.graphics();
        const lbl = this.add.text(bx, by, DIFFICULTIES[id].label, {
          fontFamily: "ChakraPetch",
          fontSize: "14px",
          color: "#ffffff"
        }).setOrigin(0.5);
        const hit = this.add.rectangle(bx, by, 148, 38, 16777215, 0).setInteractive({ useHandCursor: true });
        hit.on("pointerdown", () => {
          this.audio.unlock();
          this.audio.playSfx("ui_click", 0.6);
          this.difficulty = id;
          this.refreshDifficultyButtons();
        });
        this.diffButtons.push({ id, bg: g, label: lbl });
        this.titleOverlay.add([g, lbl, hit]);
      });
      const startBtn = this.makeActionButton(0, 102, 290, 58, "START WORKOUT!", 6094768, 1706038, () => {
        this.audio.unlock();
        this.audio.playSfx("whistle", 0.7);
        this.startWorkout();
      });
      const controlsTxt = this.add.text(0, 154, "CONTROLS: Arrow Keys / WASD (or tap arrows) to hit the beat", {
        fontFamily: "ChakraPetch",
        fontSize: "13px",
        color: "#c9b3ff"
      }).setOrigin(0.5);
      this.titleBestText = this.add.text(0, 182, "BEST BROADCAST: 0 PTS \u2022 0.0 STARS", {
        fontFamily: "ChakraPetch",
        fontSize: "14px",
        color: "#ffe64d"
      }).setOrigin(0.5);
      this.titleOverlay.add([tBackdrop, tPanel, tLive, tTitle, tSub, startBtn, controlsTxt, this.titleBestText]);
      this.titleOverlay.bringToTop(startBtn);
      this.titleOverlay.bringToTop(controlsTxt);
      this.titleOverlay.bringToTop(this.titleBestText);
      for (const d of this.diffButtons) {
        this.titleOverlay.bringToTop(d.bg);
        this.titleOverlay.bringToTop(d.label);
      }
      this.refreshDifficultyButtons();
      this.gameOverOverlay = this.add.container(0, 0).setDepth(52).setVisible(false);
      const goDim = this.add.rectangle(0, 0, 2600, 2600, 1312296, 0.72).setInteractive();
      const goPanel = this.add.graphics();
      goPanel.fillStyle(2034237, 0.95);
      goPanel.fillRoundedRect(-250, -195, 500, 390, 22);
      goPanel.lineStyle(5, 3729663, 1);
      goPanel.strokeRoundedRect(-250, -195, 500, 390, 22);
      this.goTitleText = this.add.text(0, -144, "BROADCAST COMPLETE!", {
        fontFamily: "Bangers",
        fontSize: "46px",
        color: "#ffe64d",
        stroke: "#ff2b85",
        strokeThickness: 7
      }).setOrigin(0.5);
      for (let i = 0; i < 5; i++) {
        const star = this.add.image((i - 2) * 52, -82, "star_badge").setDisplaySize(44, 44);
        this.goStars.push(star);
      }
      this.goStatsText = this.add.text(0, 12, "", {
        fontFamily: "ChakraPetch",
        fontSize: "18px",
        color: "#ffffff",
        align: "center",
        lineSpacing: 8
      }).setOrigin(0.5);
      const replayBtn = this.makeActionButton(-95, 132, 175, 50, "DANCE AGAIN!", 6094768, 1706038, () => {
        this.audio.playSfx("whistle", 0.7);
        this.startWorkout();
      });
      const menuBtn = this.makeActionButton(95, 132, 175, 50, "MAIN MENU", 16735932, 16777215, () => {
        this.audio.playSfx("ui_click", 0.6);
        this.setScreen("title");
      });
      this.gameOverOverlay.add([goDim, goPanel, this.goTitleText, ...this.goStars, this.goStatsText, replayBtn, menuBtn]);
    }
    makeActionButton(x, y, w, h, text, fillColor, textColor, onClick) {
      const c = this.add.container(x, y);
      const rect = this.add.rectangle(0, 0, w, h, fillColor, 1).setStrokeStyle(3.5, 1706038);
      const hex = "#" + textColor.toString(16).padStart(6, "0");
      const lbl = this.add.text(0, 0, text, {
        fontFamily: "Bangers",
        fontSize: h >= 54 ? "28px" : "22px",
        color: hex,
        letterSpacing: 1
      }).setOrigin(0.5);
      rect.setInteractive({ useHandCursor: true });
      rect.on("pointerdown", onClick);
      rect.on("pointerover", () => {
        c.setScale(1.05);
      });
      rect.on("pointerout", () => {
        c.setScale(1);
      });
      c.add([rect, lbl]);
      return c;
    }
    refreshDifficultyButtons() {
      for (const d of this.diffButtons) {
        const selected = d.id === this.difficulty;
        const bx = d.label.x;
        const by = d.label.y;
        d.bg.clear();
        d.bg.fillStyle(selected ? 16735932 : 2756687, 0.95);
        d.bg.fillRoundedRect(bx - 74, by - 19, 148, 38, 10);
        d.bg.lineStyle(2.5, selected ? 16770637 : 7030184, 1);
        d.bg.strokeRoundedRect(bx - 74, by - 19, 148, 38, 10);
        d.label.setColor(selected ? "#ffe64d" : "#dfd4ff");
      }
    }
    refreshTitleBest() {
      if (this.titleBestText) {
        this.titleBestText.setText(
          `BEST BROADCAST: ${this.bestRecord.bestScore.toLocaleString()} PTS \u2022 ${this.bestRecord.bestStars.toFixed(1)} STARS`
        );
      }
    }
    bindInputs() {
      this.keydownHandler = (e) => {
        const code = e.code;
        const key = e.key;
        this.audio.unlock();
        if (this.screen === "title") {
          if (code === "Enter" || code === "Space") {
            e.preventDefault();
            this.audio.playSfx("whistle", 0.7);
            this.startWorkout();
          }
          return;
        }
        if (this.screen === "gameover") {
          if (code === "Enter" || code === "Space") {
            e.preventDefault();
            this.audio.playSfx("whistle", 0.7);
            this.startWorkout();
          }
          return;
        }
        if (code === "Escape" || code === "KeyP") {
          e.preventDefault();
          if (this.paused) this.resumeGame();
          else this.pauseGame();
          return;
        }
        if (code === "KeyM") {
          const muted = this.audio.toggleMute();
          this.muteBtnText.setText(muted ? "SOUND: OFF" : "SOUND: ON");
          return;
        }
        if (this.paused || this.rewindingTimer > 0) return;
        let lane = null;
        if (code === "ArrowLeft" || code === "KeyA" || key === "ArrowLeft") lane = 0;
        else if (code === "ArrowDown" || code === "KeyS" || key === "ArrowDown") lane = 1;
        else if (code === "ArrowUp" || code === "KeyW" || key === "ArrowUp") lane = 2;
        else if (code === "ArrowRight" || code === "KeyD" || key === "ArrowRight") lane = 3;
        if (lane !== null) {
          e.preventDefault();
          if (!e.repeat) {
            this.handleLaneInput(lane);
          }
        }
      };
      window.addEventListener("keydown", this.keydownHandler);
    }
    setScreen(next) {
      this.screen = next;
      this.titleOverlay.setVisible(next === "title");
      this.gameOverOverlay.setVisible(next === "gameover");
      this.highwayContainer.setVisible(next === "playing");
      this.pauseBtn.setVisible(next === "playing");
      this.progressBarBg.setVisible(next === "playing");
      this.progressBarFill.setVisible(next === "playing");
      const showGameplayHud = next === "playing";
      this.sectionBadgeText.setVisible(showGameplayHud);
      this.scoreText.setVisible(showGameplayHud);
      this.comboText.setVisible(showGameplayHud);
      this.starBarBg.setVisible(showGameplayHud);
      this.starBarFill.setVisible(showGameplayHud);
      for (const s of this.starIcons) {
        s.setVisible(showGameplayHud);
      }
      if (next === "title") {
        this.audio.stopSequencer();
        setTouchControls(false);
        this.rivalActive = false;
        this.rivalSprite.setVisible(false);
        this.rivalAura.setVisible(false);
        this.rivalTag.setVisible(false);
        this.pepContainer.setAlpha(0);
        this.rewindBanner.setVisible(false);
        this.pauseOverlay.setVisible(false);
      } else if (next === "playing") {
        setTouchControls(true);
        this.pauseOverlay.setVisible(false);
      } else if (next === "gameover") {
        this.audio.stopSequencer();
        setTouchControls(false);
        this.rivalActive = false;
        this.rivalSprite.setVisible(false);
        this.rivalAura.setVisible(false);
        this.rivalTag.setVisible(false);
        this.pauseOverlay.setVisible(false);
      }
    }
    startWorkout() {
      this.clearActiveNoteSprites();
      this.routine = generateRoutine(this.difficulty);
      this.score = 0;
      this.combo = 0;
      this.maxCombo = 0;
      this.hits = 0;
      this.misses = 0;
      this.perfects = 0;
      this.stars = 3;
      this.restarts = 0;
      this.songTimeSec = -this.leadInSec;
      this.paused = false;
      this.rewindingTimer = 0;
      this.currentSectionIdx = -1;
      this.rivalActive = false;
      this.rivalChallengeHits = 0;
      this.rivalChallengeMisses = 0;
      this.rivalChallengesWon = 0;
      this.currentPose = "idle";
      this.poseHoldTimer = 0;
      this.lastBeatInt = -1;
      this.judgmentText.setAlpha(0);
      this.rewindBanner.setVisible(false);
      this.setScreen("playing");
      this.audio.startSequencer(this.routine.baseBpm);
      this.updateHud();
      this.showPepTalk("LET'S GO, SQUAD! KNEES HIGH, HIT THOSE ARROWS!", 6094768, 3.6);
    }
    triggerEarlyRestart() {
      this.restarts++;
      this.rewindingTimer = 1.55;
      this.combo = 0;
      this.rivalActive = false;
      this.rivalSprite.setVisible(false);
      this.rivalAura.setVisible(false);
      this.rivalTag.setVisible(false);
      this.audio.setPaused(true);
      this.audio.playSfx("whistle", 0.85);
      this.rewindBanner.setVisible(true);
      this.rewindBanner.setScale(0.85);
      this.tweens.add({
        targets: this.rewindBanner,
        scaleX: 1,
        scaleY: 1,
        duration: 220,
        ease: "Back.easeOut"
      });
      this.showPepTalk("CUT! REWIND THE TAPE! TAKE IT FROM THE TOP!", 16770637, 2.8);
    }
    completeEarlyRestart() {
      this.rewindBanner.setVisible(false);
      this.clearActiveNoteSprites();
      for (const n of this.routine.notes) {
        n.hit = false;
        n.missed = false;
      }
      this.stars = 3;
      this.songTimeSec = -this.leadInSec;
      this.currentSectionIdx = -1;
      this.lastBeatInt = -1;
      this.audio.startSequencer(this.routine.baseBpm);
      this.updateHud();
    }
    pauseGame() {
      if (this.screen !== "playing" || this.paused) return;
      this.paused = true;
      this.audio.setPaused(true);
      this.pauseOverlay.setVisible(true);
      this.pauseBtnText.setText("RESUME");
    }
    resumeGame() {
      if (this.screen !== "playing" || !this.paused) return;
      this.paused = false;
      this.audio.setPaused(false);
      this.pauseOverlay.setVisible(false);
      this.pauseBtnText.setText("PAUSE");
    }
    clearActiveNoteSprites() {
      for (const item of this.activeNotes.values()) {
        item.sprite.destroy();
        if (item.halo) item.halo.destroy();
      }
      this.activeNotes.clear();
    }
    handleLaneInput(lane) {
      this.lastLane = lane;
      const ring = this.receptorRings[lane];
      const rec = this.receptorSprites[lane];
      ring.setScale(1.25);
      rec.setAlpha(1);
      this.tweens.add({
        targets: ring,
        scaleX: 1,
        scaleY: 1,
        duration: 130,
        ease: "Quad.easeOut"
      });
      this.tweens.add({
        targets: rec,
        alpha: 0.45,
        duration: 160
      });
      this.applyInstructorPose(lane);
      const maxWindow = 0.19;
      let bestNote = null;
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
      let judgment = "GOOD";
      let basePts = 100;
      let starGain = 0.05;
      if (bestAbsDt <= 0.07) {
        judgment = "PERFECT";
        basePts = 300;
        starGain = 0.16;
        this.perfects++;
        this.audio.playSfx("perfect", 0.65);
      } else if (bestAbsDt <= 0.125) {
        judgment = "GREAT";
        basePts = 200;
        starGain = 0.1;
        this.audio.playSfx("great", 0.6);
      } else {
        judgment = "GOOD";
        basePts = 100;
        starGain = 0.04;
        this.audio.playSfx("great", 0.45);
      }
      this.hits++;
      this.combo++;
      if (this.combo > this.maxCombo) this.maxCombo = this.combo;
      if (this.rivalActive) this.rivalChallengeHits++;
      const multiplier = 1 + Math.min(3, Math.floor(this.combo / 10)) * 0.5 + (this.rivalActive ? 0.5 : 0);
      this.score += Math.round(basePts * multiplier);
      this.stars = Math.min(5, this.stars + starGain);
      this.spawnHitBurst(this.laneCentersX[lane], this.receptorY, LANES[lane].color);
      this.showJudgment(judgment);
      if (judgment === "PERFECT" || this.combo % 8 === 0) {
        const pool = judgment === "PERFECT" ? HYPE_WORDS_PERFECT : HYPE_WORDS_GREAT;
        const word = pool[(this.hits + this.combo) % pool.length];
        this.spawnHypePopup(word, LANES[lane].hex);
      } else if (this.combo > 0 && this.combo % 5 === 0) {
        const word = HYPE_WORDS_GOOD[this.hits % HYPE_WORDS_GOOD.length];
        this.spawnHypePopup(word, "#5cffb0");
      }
      if (this.combo > 0 && this.combo % 15 === 0 && this.pepCooldown <= 0) {
        const line = PEP_COMBO_LINES[this.combo / 15 % PEP_COMBO_LINES.length | 0];
        this.showPepTalk(line, 3729663, 3);
      }
      this.updateHud();
    }
    applyInstructorPose(lane) {
      const poseMap = {
        0: { key: "pose_left", name: "left" },
        1: { key: "pose_down", name: "down" },
        2: { key: "pose_up", name: "up" },
        3: { key: "pose_right", name: "right" }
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
        ease: "Back.easeOut"
      });
    }
    spawnHitBurst(x, y, color) {
      for (let i = 0; i < 8; i++) {
        const angle = Math.PI * 2 * i / 8;
        const dot = this.add.circle(x, y, 7, color, 0.95).setDepth(22);
        this.tweens.add({
          targets: dot,
          x: x + Math.cos(angle) * 48,
          y: y + Math.sin(angle) * 48,
          scale: 0.2,
          alpha: 0,
          duration: 280,
          ease: "Quad.easeOut",
          onComplete: () => dot.destroy()
        });
      }
    }
    showJudgment(kind) {
      const colorMap = {
        PERFECT: "#ffe64d",
        GREAT: "#38e8ff",
        GOOD: "#5cffb0",
        MISS: "#ff4d6d"
      };
      this.judgmentText.setText(kind === "MISS" ? "MISS!" : `${kind}!`);
      this.judgmentText.setColor(colorMap[kind]);
      this.judgmentText.setAlpha(1);
      this.judgmentText.setScale(1.25);
      this.judgmentTimer = 0.55;
      this.tweens.add({
        targets: this.judgmentText,
        scaleX: 1,
        scaleY: 1,
        duration: 130,
        ease: "Back.easeOut"
      });
    }
    spawnHypePopup(word, colorHex) {
      const x = this.stageCenterX + import_phaser.default.Math.Between(-90, 90);
      const y = this.stageCenterY - 85 + import_phaser.default.Math.Between(-30, 20);
      const txt = this.add.text(x, y, word, {
        fontFamily: "Bangers",
        fontSize: "40px",
        color: colorHex,
        stroke: "#260845",
        strokeThickness: 8
      }).setOrigin(0.5).setDepth(25).setAngle(import_phaser.default.Math.Between(-8, 8)).setScale(0.4);
      this.tweens.add({
        targets: txt,
        scaleX: 1.15,
        scaleY: 1.15,
        duration: 140,
        ease: "Back.easeOut"
      });
      this.popups.push({ text: txt, vy: -58, life: 0.85, maxLife: 0.85 });
    }
    showPepTalk(message, borderColor, duration = 3.2) {
      this.drawPepBg(borderColor);
      this.pepSpeechText.setText(message);
      this.pepContainer.setAlpha(1);
      this.pepTimer = duration;
      this.pepCooldown = 2;
      this.pepContainer.setScale(0.92);
      this.tweens.add({
        targets: this.pepContainer,
        scaleX: 1,
        scaleY: 1,
        duration: 180,
        ease: "Back.easeOut"
      });
    }
    update(_time, deltaMs) {
      const dt = Math.min(0.05, deltaMs / 1e3);
      this.pollHardwareGamepad();
      this.stepSimulation(dt);
    }
    pollHardwareGamepad() {
      if (this.screen !== "playing" || this.paused || this.rewindingTimer > 0) return;
      if (typeof navigator === "undefined" || !navigator.getGamepads) return;
      const pads = navigator.getGamepads();
      const pad = pads?.[0];
      if (!pad) return;
      const checks = [
        [14, 0],
        [2, 0],
        [13, 1],
        [0, 1],
        [12, 2],
        [3, 2],
        [15, 3],
        [1, 3]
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
    stepSimulation(dt) {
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
      this.liveDot.setAlpha(0.45 + 0.55 * Math.abs(Math.sin(this.time.now * 4e-3)));
      const secPerBeat = 60 / (this.routine?.baseBpm || 124);
      this.beatPhase = (this.beatPhase + dt / secPerBeat) % 1;
      const beatBump = Math.pow(1 - this.beatPhase, 2);
      this.spotlightCenter.setAlpha(0.1 + beatBump * 0.14);
      this.spotlightLeft.setAlpha(0.08 + beatBump * 0.12);
      this.spotlightRight.setAlpha(0.08 + beatBump * 0.12);
      const boomScale = this.leadBaseScale * 0.65 * (1 + beatBump * 0.08);
      this.boomboxLeft.setScale(boomScale);
      this.boomboxRight.setScale(boomScale);
      if (this.screen !== "playing" || this.paused) return;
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
      if (this.poseHoldTimer > 0) {
        this.poseHoldTimer -= dt;
        if (this.poseHoldTimer <= 0) {
          this.currentPose = "idle";
          this.leadSprite.setTexture("lead_dance");
          this.leadSprite.setScale(this.leadBaseScale);
          this.leadSprite.play("lead_dance_loop", true);
        }
      }
      this.songTimeSec += dt;
      const currentBeat = this.songTimeSec / secPerBeat;
      const beatInt = Math.floor(currentBeat);
      if (beatInt !== this.lastBeatInt && beatInt >= 0) {
        this.lastBeatInt = beatInt;
        if (this.currentPose === "idle") {
          this.leadSprite.setScale(this.leadBaseScale * 1.05);
          this.tweens.add({
            targets: this.leadSprite,
            scaleX: this.leadBaseScale,
            scaleY: this.leadBaseScale,
            duration: 120
          });
        }
      }
      this.updateRoutineSections(currentBeat);
      this.updateNotes();
      if (this.rivalActive) {
        this.rivalAuraPhase += dt * 6;
        this.rivalAura.setScale(1 + Math.sin(this.rivalAuraPhase) * 0.08);
      }
      this.updateHud();
      if (this.songTimeSec >= this.routine.totalDurationSec + 1) {
        this.finishRoutine();
      }
    }
    updateRoutineSections(currentBeat) {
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
      this.sectionBadgeText.setColor(sec.isRivalChallenge ? "#ffe64d" : "#5cffb0");
      if (sec.isRivalChallenge) {
        this.startRivalChallenge(sec.pepTalk);
      } else {
        this.audio.setIntensity(1);
        this.audio.setBpm(this.routine.baseBpm);
        this.showPepTalk(sec.pepTalk, 3729663, 3.2);
      }
    }
    startRivalChallenge(pepTalk) {
      this.rivalActive = true;
      this.rivalChallengeHits = 0;
      this.rivalChallengeMisses = 0;
      this.audio.setIntensity(2);
      this.audio.setBpm(Math.round(this.routine.baseBpm * 1.04));
      this.audio.playSfx("rival_horn", 0.7);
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
        ease: "Back.easeOut"
      });
      this.spawnHypePopup("RIVAL CHALLENGE!", "#ffe64d");
      this.showPepTalk(pepTalk, 16770637, 3.8);
    }
    endRivalChallenge() {
      this.rivalActive = false;
      this.audio.setIntensity(1);
      this.audio.setBpm(this.routine.baseBpm);
      this.rivalAura.setVisible(false);
      this.rivalSprite.setVisible(false);
      this.rivalTag.setVisible(false);
      if (this.rivalChallengeHits >= 8 && this.rivalChallengeMisses <= 3) {
        this.rivalChallengesWon++;
        this.score += 2500;
        this.stars = Math.min(5, this.stars + 0.5);
        this.audio.playSfx("cheer", 0.75);
        this.spawnHypePopup("RIVAL DEFEATED! +2500", "#5cffb0");
        this.showPepTalk("YOU SMOKED ROXY CHROME! THAT'S STUDIO GOLD!", 6094768, 3.2);
      } else {
        this.spawnHypePopup("KEEP PUSHING!", "#ff5ebc");
        this.showPepTalk("ROXY SLIPPED AWAY! LOCK IN THAT RHYTHM!", 16735932, 3);
      }
    }
    updateNotes() {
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
            const sprite = this.add.image(this.laneCentersX[note.lane], this.highwayBottom, "arrow_cue").setAngle(meta.angleDeg).setTint(note.isRivalNote ? 16770637 : meta.color).setDisplaySize(58, 58).setDepth(16);
            let halo;
            if (note.isRivalNote) {
              halo = this.add.circle(this.laneCentersX[note.lane], this.highwayBottom, 34, 12078591, 0.22).setDepth(15);
              halo.setStrokeStyle(2.5, 16770637, 0.9);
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
    onNoteMissed(note) {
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
      this.audio.playSfx("miss", 0.55);
      this.showJudgment("MISS");
      if (this.stars <= 1.4 && this.pepCooldown <= 0) {
        const line = PEP_LOW_STAR_LINES[this.misses % PEP_LOW_STAR_LINES.length];
        this.showPepTalk(line, 16731501, 2.8);
      }
      if (this.stars <= 0.5) {
        this.triggerEarlyRestart();
      }
    }
    finishRoutine() {
      if (this.rivalActive) {
        this.endRivalChallenge();
      }
      this.audio.playSfx("cheer", 0.85);
      this.setScreen("gameover");
      const totalNotes = this.hits + this.misses;
      const accuracy = totalNotes > 0 ? Math.round(this.hits / totalNotes * 100) : 100;
      const roundedStars = Math.max(1, Math.min(5, Math.round(this.stars)));
      this.bestRecord = {
        bestScore: Math.max(this.bestRecord.bestScore, this.score),
        bestStars: Math.max(this.bestRecord.bestStars, Number(this.stars.toFixed(1))),
        bestCombo: Math.max(this.bestRecord.bestCombo, this.maxCombo),
        routinesCleared: this.bestRecord.routinesCleared + 1
      };
      void saveBestRecord(this.bestRecord);
      this.refreshTitleBest();
      this.goTitleText.setText(roundedStars >= 4 ? "TUBULAR ROUTINE!" : "BROADCAST COMPLETE!");
      for (let i = 0; i < 5; i++) {
        const lit = i < roundedStars;
        this.goStars[i].setAlpha(lit ? 1 : 0.25);
        this.goStars[i].setTint(lit ? 16777215 : 5585786);
      }
      this.goStatsText.setText(
        `SCORE: ${this.score.toLocaleString()}   (BEST: ${this.bestRecord.bestScore.toLocaleString()})
MAX STREAK: x${this.maxCombo}   \u2022   ACCURACY: ${accuracy}%
PERFECTS: ${this.perfects}   \u2022   RIVAL WINS: ${this.rivalChallengesWon}`
      );
    }
    updateHud() {
      this.scoreText.setText(`SCORE ${String(this.score).padStart(6, "0")}`);
      this.comboText.setText(`COMBO x${this.combo}`);
      this.comboText.setColor(this.combo >= 15 ? "#ffe64d" : this.combo >= 5 ? "#5cffb0" : "#38e8ff");
      const frac = Math.max(0, Math.min(1, this.stars / 5));
      this.starBarFill.width = Math.max(2, 166 * frac);
      this.starBarFill.setFillStyle(this.stars <= 1.2 ? 16731501 : this.stars >= 4 ? 6094768 : 16770637);
      for (let i = 0; i < 5; i++) {
        const filled = this.stars >= i + 0.75;
        this.starIcons[i].setAlpha(filled ? 1 : 0.26);
        this.starIcons[i].setTint(filled ? 16777215 : 6440076);
      }
      const prog = Math.max(0, Math.min(1, this.songTimeSec / this.routine.totalDurationSec));
      this.progressBarFill.width = this.progressBarBg.width * prog;
    }
    layoutScene() {
      const w = this.scale.width;
      const h = this.scale.height;
      this.viewW = w;
      this.viewH = h;
      const portrait = h > w * 1.05;
      const bgScale = Math.max(w / 2048, h / 1024);
      this.bgImage.setPosition(w / 2, h / 2).setScale(bgScale);
      this.tvFrameGfx.clear();
      this.tvFrameGfx.lineStyle(4, 3729663, 0.75);
      const pad = 10;
      const corner = 26;
      this.tvFrameGfx.beginPath();
      this.tvFrameGfx.moveTo(pad, pad + corner);
      this.tvFrameGfx.lineTo(pad, pad);
      this.tvFrameGfx.lineTo(pad + corner, pad);
      this.tvFrameGfx.strokePath();
      this.tvFrameGfx.beginPath();
      this.tvFrameGfx.moveTo(w - pad - corner, pad);
      this.tvFrameGfx.lineTo(w - pad, pad);
      this.tvFrameGfx.lineTo(w - pad, pad + corner);
      this.tvFrameGfx.strokePath();
      this.tvFrameGfx.beginPath();
      this.tvFrameGfx.moveTo(pad, h - pad - corner);
      this.tvFrameGfx.lineTo(pad, h - pad);
      this.tvFrameGfx.lineTo(pad + corner, h - pad);
      this.tvFrameGfx.strokePath();
      this.tvFrameGfx.beginPath();
      this.tvFrameGfx.moveTo(w - pad - corner, h - pad);
      this.tvFrameGfx.lineTo(w - pad, h - pad);
      this.tvFrameGfx.lineTo(w - pad, h - pad - corner);
      this.tvFrameGfx.strokePath();
      this.scanlinesGfx.clear();
      this.scanlinesGfx.fillStyle(0, 0.05);
      for (let sy = 0; sy < h; sy += 6) {
        this.scanlinesGfx.fillRect(0, sy, w, 2);
      }
      const topY = 34;
      const leftSafe = 30;
      const rightSafe = w - 30;
      this.liveDot.setPosition(leftSafe + 6, topY);
      this.liveText.setPosition(leftSafe + 20, topY);
      this.showBadgeText.setPosition(leftSafe, topY + 28);
      this.sectionBadgeText.setPosition(leftSafe, topY + 56);
      this.muteBtn.setPosition(rightSafe - 56, topY);
      this.pauseBtn.setPosition(rightSafe - 174, topY);
      const compact = w < 900;
      this.scoreText.setFontSize(compact ? "18px" : "22px");
      this.comboText.setFontSize(compact ? "22px" : "28px");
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
        const shortLandscape2 = h < 500;
        this.stageCenterX = w * 0.28;
        this.stageCenterY = shortLandscape2 ? h * 0.68 : h * 0.59;
        this.leadBaseScale = Math.min(w / 1850, h / 1100);
        this.leadBaseScale = Math.max(0.32, Math.min(0.66, this.leadBaseScale));
        this.highwayW = Math.min(420, w * 0.37);
        this.highwayX = w - this.highwayW - Math.max(28, w * 0.04);
        this.highwayTop = shortLandscape2 ? 110 : 122;
        this.highwayBottom = h - (shortLandscape2 ? 20 : 36);
        this.receptorY = this.highwayTop + (shortLandscape2 ? 54 : 62);
      }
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
      this.highwayBg.clear();
      this.highwayBg.fillStyle(1771576, 0.82);
      this.highwayBg.fillRoundedRect(this.highwayX, this.highwayTop, this.highwayW, this.highwayBottom - this.highwayTop, 18);
      this.highwayBg.lineStyle(4, 16735932, 0.95);
      this.highwayBg.strokeRoundedRect(this.highwayX, this.highwayTop, this.highwayW, this.highwayBottom - this.highwayTop, 18);
      const colW = this.highwayW / 4;
      this.highwayBg.lineStyle(2, 4924546, 0.7);
      for (let i = 1; i < 4; i++) {
        const lx = this.highwayX + colW * i;
        this.highwayBg.lineBetween(lx, this.highwayTop + 12, lx, this.highwayBottom - 12);
      }
      this.highwayBg.lineStyle(3, 3729663, 0.4);
      this.highwayBg.lineBetween(this.highwayX + 10, this.receptorY, this.highwayX + this.highwayW - 10, this.receptorY);
      for (let i = 0; i < 4; i++) {
        const cx = this.highwayX + colW * (i + 0.5);
        this.laneCentersX[i] = cx;
        this.receptorRings[i].setPosition(cx, this.receptorY);
        this.receptorSprites[i].setPosition(cx, this.receptorY).setDisplaySize(54, 54);
        this.receptorLabels[i].setPosition(cx, this.receptorY - 44);
      }
      this.judgmentText.setPosition(this.highwayX + this.highwayW / 2, this.receptorY + 62);
      const shortLandscape = !portrait && h < 500;
      const pepScale = shortLandscape ? 0.72 : compact ? 0.84 : 1;
      const pepX = portrait ? w * 0.5 : Math.max(leftSafe + 178 * pepScale, w * 0.16);
      const pepY = portrait ? topY + 150 : shortLandscape ? topY + 104 : Math.max(158, h * 0.22);
      this.pepContainer.setPosition(pepX, pepY).setScale(pepScale);
      const overlayScale = Math.min(1, (w - 32) / 560, (h - 90) / 460);
      const titleX = portrait || w < 760 ? w / 2 : w * 0.72;
      const titleY = portrait || w < 760 ? h / 2 : h * 0.53;
      this.titleOverlay.setPosition(titleX, titleY).setScale(overlayScale);
      this.gameOverOverlay.setPosition(w / 2, h / 2).setScale(overlayScale);
      this.pauseOverlay.setPosition(w / 2, h / 2).setScale(overlayScale);
      this.rewindBanner.setPosition(w / 2, h / 2).setScale(overlayScale);
    }
    getStateSnapshot() {
      const progress = this.routine && this.routine.totalDurationSec > 0 ? Math.max(0, Math.min(1, this.songTimeSec / this.routine.totalDurationSec)) : 0;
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
          y: Math.round(this.leadSprite?.y || 0)
        }
      };
    }
  };

  // src/main.ts
  function bootGame() {
    const container = document.getElementById("game-container");
    if (!container) return;
    const scene = new WorkoutScene();
    const game = new import_phaser2.default.Game({
      type: import_phaser2.default.AUTO,
      parent: "game-container",
      width: window.innerWidth,
      height: window.innerHeight,
      backgroundColor: "#1d1035",
      scale: {
        mode: import_phaser2.default.Scale.RESIZE,
        autoCenter: import_phaser2.default.Scale.CENTER_BOTH
      },
      render: {
        antialias: true,
        mipmapFilter: "LINEAR_MIPMAP_LINEAR"
      },
      scene: [scene]
    });
    game.events.once("ready", () => {
      const canvas = game.canvas;
      if (canvas) {
        canvas.addEventListener("webglcontextlost", (e) => {
          e.preventDefault();
        });
      }
    });
    const handle = {
      get state() {
        return scene.getStateSnapshot();
      },
      sim(seconds) {
        const steps = Math.max(1, Math.round(seconds * 60));
        const dt = seconds / steps;
        for (let i = 0; i < steps; i++) {
          scene.stepSimulation(dt);
        }
      },
      pause() {
        scene.pauseGame();
      },
      resume() {
        scene.resumeGame();
      }
    };
    window.game = handle;
  }
  async function startAfterFonts() {
    if (document.fonts) {
      try {
        await Promise.race([
          Promise.all([
            document.fonts.load('48px "Bangers"'),
            document.fonts.load('20px "ChakraPetch"'),
            document.fonts.ready
          ]),
          new Promise((resolve) => setTimeout(resolve, 1200))
        ]);
      } catch {
      }
    }
    bootGame();
  }
  void startAfterFonts();
})();
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vdG1wL3BmLWJ1aWxkLXBoYXNlci1zaGltLTVkeU1uYy9waGFzZXItZ2xvYmFsLXNoaW0uY2pzIiwgIi4uL3NyYy9tYWluLnRzIiwgIi4uL3NyYy9zY2VuZXMvV29ya291dFNjZW5lLnRzIiwgIi4uL3NyYy9hdWRpby9BdWRpb0VuZ2luZS50cyIsICIuLi9zcmMvcGxhdGZvcm0udHMiLCAiLi4vc3JjL3JoeXRobS9DaGFydEdlbmVyYXRvci50cyJdLAogICJzb3VyY2VzQ29udGVudCI6IFsibW9kdWxlLmV4cG9ydHMgPSBnbG9iYWxUaGlzLlBoYXNlcjtcbiIsICJpbXBvcnQgUGhhc2VyIGZyb20gJ3BoYXNlcic7XG5pbXBvcnQgeyBXb3Jrb3V0U2NlbmUgfSBmcm9tICcuL3NjZW5lcy9Xb3Jrb3V0U2NlbmUnO1xuaW1wb3J0IHsgR2FtZUhhbmRsZSB9IGZyb20gJy4vdHlwZXMnO1xuXG5mdW5jdGlvbiBib290R2FtZSgpOiB2b2lkIHtcbiAgY29uc3QgY29udGFpbmVyID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2dhbWUtY29udGFpbmVyJyk7XG4gIGlmICghY29udGFpbmVyKSByZXR1cm47XG5cbiAgY29uc3Qgc2NlbmUgPSBuZXcgV29ya291dFNjZW5lKCk7XG5cbiAgY29uc3QgZ2FtZSA9IG5ldyBQaGFzZXIuR2FtZSh7XG4gICAgdHlwZTogUGhhc2VyLkFVVE8sXG4gICAgcGFyZW50OiAnZ2FtZS1jb250YWluZXInLFxuICAgIHdpZHRoOiB3aW5kb3cuaW5uZXJXaWR0aCxcbiAgICBoZWlnaHQ6IHdpbmRvdy5pbm5lckhlaWdodCxcbiAgICBiYWNrZ3JvdW5kQ29sb3I6ICcjMWQxMDM1JyxcbiAgICBzY2FsZToge1xuICAgICAgbW9kZTogUGhhc2VyLlNjYWxlLlJFU0laRSxcbiAgICAgIGF1dG9DZW50ZXI6IFBoYXNlci5TY2FsZS5DRU5URVJfQk9USCxcbiAgICB9LFxuICAgIHJlbmRlcjoge1xuICAgICAgYW50aWFsaWFzOiB0cnVlLFxuICAgICAgbWlwbWFwRmlsdGVyOiAnTElORUFSX01JUE1BUF9MSU5FQVInLFxuICAgIH0sXG4gICAgc2NlbmU6IFtzY2VuZV0sXG4gIH0pO1xuXG4gIC8vIEhhbmRsZSBXZWJHTCBjb250ZXh0IGxvc3MgZ3JhY2VmdWxseVxuICBnYW1lLmV2ZW50cy5vbmNlKCdyZWFkeScsICgpID0+IHtcbiAgICBjb25zdCBjYW52YXMgPSBnYW1lLmNhbnZhcztcbiAgICBpZiAoY2FudmFzKSB7XG4gICAgICBjYW52YXMuYWRkRXZlbnRMaXN0ZW5lcignd2ViZ2xjb250ZXh0bG9zdCcsIChlKSA9PiB7XG4gICAgICAgIGUucHJldmVudERlZmF1bHQoKTtcbiAgICAgIH0pO1xuICAgIH1cbiAgfSk7XG5cbiAgY29uc3QgaGFuZGxlOiBHYW1lSGFuZGxlID0ge1xuICAgIGdldCBzdGF0ZSgpIHtcbiAgICAgIHJldHVybiBzY2VuZS5nZXRTdGF0ZVNuYXBzaG90KCk7XG4gICAgfSxcbiAgICBzaW0oc2Vjb25kczogbnVtYmVyKSB7XG4gICAgICBjb25zdCBzdGVwcyA9IE1hdGgubWF4KDEsIE1hdGgucm91bmQoc2Vjb25kcyAqIDYwKSk7XG4gICAgICBjb25zdCBkdCA9IHNlY29uZHMgLyBzdGVwcztcbiAgICAgIGZvciAobGV0IGkgPSAwOyBpIDwgc3RlcHM7IGkrKykge1xuICAgICAgICBzY2VuZS5zdGVwU2ltdWxhdGlvbihkdCk7XG4gICAgICB9XG4gICAgfSxcbiAgICBwYXVzZSgpIHtcbiAgICAgIHNjZW5lLnBhdXNlR2FtZSgpO1xuICAgIH0sXG4gICAgcmVzdW1lKCkge1xuICAgICAgc2NlbmUucmVzdW1lR2FtZSgpO1xuICAgIH0sXG4gIH07XG5cbiAgd2luZG93LmdhbWUgPSBoYW5kbGU7XG59XG5cbmFzeW5jIGZ1bmN0aW9uIHN0YXJ0QWZ0ZXJGb250cygpOiBQcm9taXNlPHZvaWQ+IHtcbiAgaWYgKGRvY3VtZW50LmZvbnRzKSB7XG4gICAgdHJ5IHtcbiAgICAgIGF3YWl0IFByb21pc2UucmFjZShbXG4gICAgICAgIFByb21pc2UuYWxsKFtcbiAgICAgICAgICBkb2N1bWVudC5mb250cy5sb2FkKCc0OHB4IFwiQmFuZ2Vyc1wiJyksXG4gICAgICAgICAgZG9jdW1lbnQuZm9udHMubG9hZCgnMjBweCBcIkNoYWtyYVBldGNoXCInKSxcbiAgICAgICAgICBkb2N1bWVudC5mb250cy5yZWFkeSxcbiAgICAgICAgXSksXG4gICAgICAgIG5ldyBQcm9taXNlKChyZXNvbHZlKSA9PiBzZXRUaW1lb3V0KHJlc29sdmUsIDEyMDApKSxcbiAgICAgIF0pO1xuICAgIH0gY2F0Y2gge1xuICAgICAgLy8gUHJvY2VlZCB3aXRoIGZhbGxiYWNrXG4gICAgfVxuICB9XG4gIGJvb3RHYW1lKCk7XG59XG5cbnZvaWQgc3RhcnRBZnRlckZvbnRzKCk7XG4iLCAiaW1wb3J0IFBoYXNlciBmcm9tICdwaGFzZXInO1xuaW1wb3J0IHsgQXVkaW9FbmdpbmUgfSBmcm9tICcuLi9hdWRpby9BdWRpb0VuZ2luZSc7XG5pbXBvcnQgeyBsb2FkQmVzdFJlY29yZCwgcmVnaXN0ZXJBdXRvU2F2ZSwgc2F2ZUJlc3RSZWNvcmQsIHNldFRvdWNoQ29udHJvbHMgfSBmcm9tICcuLi9wbGF0Zm9ybSc7XG5pbXBvcnQgeyBESUZGSUNVTFRJRVMsIGdlbmVyYXRlUm91dGluZSwgR2VuZXJhdGVkUm91dGluZSB9IGZyb20gJy4uL3JoeXRobS9DaGFydEdlbmVyYXRvcic7XG5pbXBvcnQge1xuICBDaGFydE5vdGUsXG4gIERpZmZpY3VsdHlJZCxcbiAgR2FtZVNjcmVlbixcbiAgR2FtZVN0YXRlU25hcHNob3QsXG4gIEp1ZGdtZW50S2luZCxcbiAgTGFuZUluZGV4LFxuICBTYXZlUmVjb3JkLFxufSBmcm9tICcuLi90eXBlcyc7XG5cbmludGVyZmFjZSBMYW5lTWV0YSB7XG4gIGluZGV4OiBMYW5lSW5kZXg7XG4gIG5hbWU6IHN0cmluZztcbiAga2V5SGludDogc3RyaW5nO1xuICBhbmdsZURlZzogbnVtYmVyO1xuICBjb2xvcjogbnVtYmVyO1xuICBoZXg6IHN0cmluZztcbn1cblxuY29uc3QgTEFORVM6IExhbmVNZXRhW10gPSBbXG4gIHsgaW5kZXg6IDAsIG5hbWU6ICdMRUZUJywga2V5SGludDogJ1x1MjE5MCAvIEEnLCBhbmdsZURlZzogLTkwLCBjb2xvcjogMHhmZjVlYmMsIGhleDogJyNmZjVlYmMnIH0sXG4gIHsgaW5kZXg6IDEsIG5hbWU6ICdET1dOJywga2V5SGludDogJ1x1MjE5MyAvIFMnLCBhbmdsZURlZzogMTgwLCBjb2xvcjogMHgzOGU4ZmYsIGhleDogJyMzOGU4ZmYnIH0sXG4gIHsgaW5kZXg6IDIsIG5hbWU6ICdVUCcsIGtleUhpbnQ6ICdcdTIxOTEgLyBXJywgYW5nbGVEZWc6IDAsIGNvbG9yOiAweDVjZmZiMCwgaGV4OiAnIzVjZmZiMCcgfSxcbiAgeyBpbmRleDogMywgbmFtZTogJ1JJR0hUJywga2V5SGludDogJ1x1MjE5MiAvIEQnLCBhbmdsZURlZzogOTAsIGNvbG9yOiAweGZmZTY0ZCwgaGV4OiAnI2ZmZTY0ZCcgfSxcbl07XG5cbmNvbnN0IEhZUEVfV09SRFNfUEVSRkVDVCA9IFsnRkFCVUxPVVMhJywgJ09OIEZJUkUhJywgJ1RPVEFMTFkgUkFEIScsICdFTEVDVFJJQyEnLCAnTUFYIFBPV0VSISddO1xuY29uc3QgSFlQRV9XT1JEU19HUkVBVCA9IFsnRkVFTCBUSEUgQlVSTiEnLCAnS0VFUCBQVVNISU5HIScsICdHUk9PVlkhJywgJ1dPUksgSVQhJ107XG5jb25zdCBIWVBFX1dPUkRTX0dPT0QgPSBbJ05JQ0UgU1RFUCEnLCAnU1RBWSBPTiBCRUFUIScsICdHTyBHTyBHTyEnXTtcblxuY29uc3QgUEVQX0NPTUJPX0xJTkVTID0gW1xuICAnRkVFTCBUSEUgQlVSTiEgWU9VUiBMRUcgV0FSTUVSUyBBUkUgU01PS0lORyEnLFxuICAnUFVSRSA4MHMgTUFHSUMhIFRIRSBDQU1FUkFTIExPVkUgWU9VIScsXG4gICdVTlNUT1BQQUJMRSEgUFVNUCBUSEFUIE5FT04gRU5FUkdZIScsXG4gICdMT09LIEFUIFRIQVQgRk9STSEgUFJJTUUtVElNRSBQRVJGRUNUSU9OIScsXG5dO1xuXG5jb25zdCBQRVBfTE9XX1NUQVJfTElORVMgPSBbXG4gICdXQUtFIFVQLCBTUEFOREVYIFNRVUFEISBISVQgVEhPU0UgQVJST1dTIScsXG4gICdET05cXCdUIFFVSVQgT04gTUUgTk9XISBFWUVTIE9OIFRIRSBCRUFUIScsXG4gICdQVVNIIFRIUk9VR0ggVEhFIEJVUk4hIFBJQ0sgVVAgVEhBVCBURU1QTyEnLFxuXTtcblxuaW50ZXJmYWNlIEFjdGl2ZU5vdGVTcHJpdGUge1xuICBub3RlOiBDaGFydE5vdGU7XG4gIHNwcml0ZTogUGhhc2VyLkdhbWVPYmplY3RzLkltYWdlO1xuICBoYWxvPzogUGhhc2VyLkdhbWVPYmplY3RzLkFyYztcbn1cblxuaW50ZXJmYWNlIEZsb2F0aW5nUG9wdXAge1xuICB0ZXh0OiBQaGFzZXIuR2FtZU9iamVjdHMuVGV4dDtcbiAgdnk6IG51bWJlcjtcbiAgbGlmZTogbnVtYmVyO1xuICBtYXhMaWZlOiBudW1iZXI7XG59XG5cbmV4cG9ydCBjbGFzcyBXb3Jrb3V0U2NlbmUgZXh0ZW5kcyBQaGFzZXIuU2NlbmUge1xuICBwcml2YXRlIGF1ZGlvID0gbmV3IEF1ZGlvRW5naW5lKCk7XG4gIHByaXZhdGUgc2NyZWVuOiBHYW1lU2NyZWVuID0gJ3RpdGxlJztcbiAgcHJpdmF0ZSBkaWZmaWN1bHR5OiBEaWZmaWN1bHR5SWQgPSAncHJvJztcbiAgcHJpdmF0ZSByb3V0aW5lITogR2VuZXJhdGVkUm91dGluZTtcbiAgcHJpdmF0ZSBiZXN0UmVjb3JkOiBTYXZlUmVjb3JkID0geyBiZXN0U2NvcmU6IDAsIGJlc3RTdGFyczogMCwgYmVzdENvbWJvOiAwLCByb3V0aW5lc0NsZWFyZWQ6IDAgfTtcbiAgcHJpdmF0ZSB1bnN1YnNjcmliZUF1dG9TYXZlOiAoKCkgPT4gdm9pZCkgfCBudWxsID0gbnVsbDtcblxuICAvLyBHYW1lcGxheSBzdGF0c1xuICBwcml2YXRlIHNjb3JlID0gMDtcbiAgcHJpdmF0ZSBjb21ibyA9IDA7XG4gIHByaXZhdGUgbWF4Q29tYm8gPSAwO1xuICBwcml2YXRlIGhpdHMgPSAwO1xuICBwcml2YXRlIG1pc3NlcyA9IDA7XG4gIHByaXZhdGUgcGVyZmVjdHMgPSAwO1xuICBwcml2YXRlIHN0YXJzID0gMy4wO1xuICBwcml2YXRlIHJlc3RhcnRzID0gMDtcbiAgcHJpdmF0ZSBzb25nVGltZVNlYyA9IDA7XG4gIHByaXZhdGUgbGVhZEluU2VjID0gMS42O1xuICBwcml2YXRlIHBhdXNlZCA9IGZhbHNlO1xuICBwcml2YXRlIHJld2luZGluZ1RpbWVyID0gMDtcbiAgcHJpdmF0ZSBjdXJyZW50U2VjdGlvbklkeCA9IC0xO1xuXG4gIC8vIFJpdmFsIGNoYWxsZW5nZSBzdGF0ZVxuICBwcml2YXRlIHJpdmFsQWN0aXZlID0gZmFsc2U7XG4gIHByaXZhdGUgcml2YWxDaGFsbGVuZ2VIaXRzID0gMDtcbiAgcHJpdmF0ZSByaXZhbENoYWxsZW5nZU1pc3NlcyA9IDA7XG4gIHByaXZhdGUgcml2YWxDaGFsbGVuZ2VzV29uID0gMDtcbiAgcHJpdmF0ZSByaXZhbEF1cmFQaGFzZSA9IDA7XG5cbiAgLy8gTGVhZCBwb3NlIHN0YXRlXG4gIHByaXZhdGUgY3VycmVudFBvc2UgPSAnaWRsZSc7XG4gIHByaXZhdGUgbGFzdExhbmUgPSAtMTtcbiAgcHJpdmF0ZSBwb3NlSG9sZFRpbWVyID0gMDtcbiAgcHJpdmF0ZSBiZWF0UGhhc2UgPSAwO1xuICBwcml2YXRlIGxhc3RCZWF0SW50ID0gLTE7XG5cbiAgLy8gTGF5b3V0IG1ldHJpY3NcbiAgcHJpdmF0ZSB2aWV3VyA9IDEyODA7XG4gIHByaXZhdGUgdmlld0ggPSA3MjA7XG4gIHByaXZhdGUgc3RhZ2VDZW50ZXJYID0gMzYwO1xuICBwcml2YXRlIHN0YWdlQ2VudGVyWSA9IDM5MDtcbiAgcHJpdmF0ZSBsZWFkQmFzZVNjYWxlID0gMC41O1xuICBwcml2YXRlIGhpZ2h3YXlYID0gNzYwO1xuICBwcml2YXRlIGhpZ2h3YXlXID0gNDAwO1xuICBwcml2YXRlIGhpZ2h3YXlUb3AgPSA5MDtcbiAgcHJpdmF0ZSBoaWdod2F5Qm90dG9tID0gNjcwO1xuICBwcml2YXRlIHJlY2VwdG9yWSA9IDE3NTtcbiAgcHJpdmF0ZSBsYW5lQ2VudGVyc1g6IG51bWJlcltdID0gWzgxMCwgOTEwLCAxMDEwLCAxMTEwXTtcbiAgcHJpdmF0ZSBub3RlVHJhdmVsU2VjID0gMS41NTtcblxuICAvLyBCYWNrZ3JvdW5kICYgU3RhZ2Ugb2JqZWN0c1xuICBwcml2YXRlIGJnSW1hZ2UhOiBQaGFzZXIuR2FtZU9iamVjdHMuSW1hZ2U7XG4gIHByaXZhdGUgc3BvdGxpZ2h0TGVmdCE6IFBoYXNlci5HYW1lT2JqZWN0cy5BcmM7XG4gIHByaXZhdGUgc3BvdGxpZ2h0UmlnaHQhOiBQaGFzZXIuR2FtZU9iamVjdHMuQXJjO1xuICBwcml2YXRlIHNwb3RsaWdodENlbnRlciE6IFBoYXNlci5HYW1lT2JqZWN0cy5BcmM7XG4gIHByaXZhdGUgYm9vbWJveExlZnQhOiBQaGFzZXIuR2FtZU9iamVjdHMuSW1hZ2U7XG4gIHByaXZhdGUgYm9vbWJveFJpZ2h0ITogUGhhc2VyLkdhbWVPYmplY3RzLkltYWdlO1xuICBwcml2YXRlIGxlYWRTcHJpdGUhOiBQaGFzZXIuR2FtZU9iamVjdHMuU3ByaXRlO1xuICBwcml2YXRlIGJhY2t1cExlZnQhOiBQaGFzZXIuR2FtZU9iamVjdHMuU3ByaXRlO1xuICBwcml2YXRlIGJhY2t1cFJpZ2h0ITogUGhhc2VyLkdhbWVPYmplY3RzLlNwcml0ZTtcbiAgcHJpdmF0ZSByaXZhbFNwcml0ZSE6IFBoYXNlci5HYW1lT2JqZWN0cy5TcHJpdGU7XG4gIHByaXZhdGUgcml2YWxBdXJhITogUGhhc2VyLkdhbWVPYmplY3RzLkFyYztcbiAgcHJpdmF0ZSByaXZhbFRhZyE6IFBoYXNlci5HYW1lT2JqZWN0cy5UZXh0O1xuXG4gIC8vIFJoeXRobSBIaWdod2F5IG9iamVjdHNcbiAgcHJpdmF0ZSBoaWdod2F5Q29udGFpbmVyITogUGhhc2VyLkdhbWVPYmplY3RzLkNvbnRhaW5lcjtcbiAgcHJpdmF0ZSBoaWdod2F5QmchOiBQaGFzZXIuR2FtZU9iamVjdHMuR3JhcGhpY3M7XG4gIHByaXZhdGUgcmVjZXB0b3JTcHJpdGVzOiBQaGFzZXIuR2FtZU9iamVjdHMuSW1hZ2VbXSA9IFtdO1xuICBwcml2YXRlIHJlY2VwdG9yUmluZ3M6IFBoYXNlci5HYW1lT2JqZWN0cy5BcmNbXSA9IFtdO1xuICBwcml2YXRlIHJlY2VwdG9yTGFiZWxzOiBQaGFzZXIuR2FtZU9iamVjdHMuVGV4dFtdID0gW107XG4gIHByaXZhdGUgYWN0aXZlTm90ZXMgPSBuZXcgTWFwPG51bWJlciwgQWN0aXZlTm90ZVNwcml0ZT4oKTtcbiAgcHJpdmF0ZSBqdWRnbWVudFRleHQhOiBQaGFzZXIuR2FtZU9iamVjdHMuVGV4dDtcbiAgcHJpdmF0ZSBqdWRnbWVudFRpbWVyID0gMDtcbiAgcHJpdmF0ZSBwb3B1cHM6IEZsb2F0aW5nUG9wdXBbXSA9IFtdO1xuXG4gIC8vIFJldHJvIFRWIEJyb2FkY2FzdCBIVURcbiAgcHJpdmF0ZSBodWRDb250YWluZXIhOiBQaGFzZXIuR2FtZU9iamVjdHMuQ29udGFpbmVyO1xuICBwcml2YXRlIHR2RnJhbWVHZnghOiBQaGFzZXIuR2FtZU9iamVjdHMuR3JhcGhpY3M7XG4gIHByaXZhdGUgc2NhbmxpbmVzR2Z4ITogUGhhc2VyLkdhbWVPYmplY3RzLkdyYXBoaWNzO1xuICBwcml2YXRlIGxpdmVEb3QhOiBQaGFzZXIuR2FtZU9iamVjdHMuQXJjO1xuICBwcml2YXRlIGxpdmVUZXh0ITogUGhhc2VyLkdhbWVPYmplY3RzLlRleHQ7XG4gIHByaXZhdGUgc2hvd0JhZGdlVGV4dCE6IFBoYXNlci5HYW1lT2JqZWN0cy5UZXh0O1xuICBwcml2YXRlIHNlY3Rpb25CYWRnZVRleHQhOiBQaGFzZXIuR2FtZU9iamVjdHMuVGV4dDtcbiAgcHJpdmF0ZSBzY29yZVRleHQhOiBQaGFzZXIuR2FtZU9iamVjdHMuVGV4dDtcbiAgcHJpdmF0ZSBjb21ib1RleHQhOiBQaGFzZXIuR2FtZU9iamVjdHMuVGV4dDtcbiAgcHJpdmF0ZSBzdGFySWNvbnM6IFBoYXNlci5HYW1lT2JqZWN0cy5JbWFnZVtdID0gW107XG4gIHByaXZhdGUgc3RhckJhckJnITogUGhhc2VyLkdhbWVPYmplY3RzLlJlY3RhbmdsZTtcbiAgcHJpdmF0ZSBzdGFyQmFyRmlsbCE6IFBoYXNlci5HYW1lT2JqZWN0cy5SZWN0YW5nbGU7XG4gIHByaXZhdGUgcHJvZ3Jlc3NCYXJCZyE6IFBoYXNlci5HYW1lT2JqZWN0cy5SZWN0YW5nbGU7XG4gIHByaXZhdGUgcHJvZ3Jlc3NCYXJGaWxsITogUGhhc2VyLkdhbWVPYmplY3RzLlJlY3RhbmdsZTtcbiAgcHJpdmF0ZSBtdXRlQnRuITogUGhhc2VyLkdhbWVPYmplY3RzLkNvbnRhaW5lcjtcbiAgcHJpdmF0ZSBtdXRlQnRuVGV4dCE6IFBoYXNlci5HYW1lT2JqZWN0cy5UZXh0O1xuICBwcml2YXRlIHBhdXNlQnRuITogUGhhc2VyLkdhbWVPYmplY3RzLkNvbnRhaW5lcjtcbiAgcHJpdmF0ZSBwYXVzZUJ0blRleHQhOiBQaGFzZXIuR2FtZU9iamVjdHMuVGV4dDtcblxuICAvLyBEcmlsbCBTZXJnZWFudCBTYXJnZSBGbGV4IFBlcCBUYWxrIEJhbm5lclxuICBwcml2YXRlIHBlcENvbnRhaW5lciE6IFBoYXNlci5HYW1lT2JqZWN0cy5Db250YWluZXI7XG4gIHByaXZhdGUgcGVwQmchOiBQaGFzZXIuR2FtZU9iamVjdHMuR3JhcGhpY3M7XG4gIHByaXZhdGUgcGVwUG9ydHJhaXQhOiBQaGFzZXIuR2FtZU9iamVjdHMuSW1hZ2U7XG4gIHByaXZhdGUgcGVwU3BlYWtlclRleHQhOiBQaGFzZXIuR2FtZU9iamVjdHMuVGV4dDtcbiAgcHJpdmF0ZSBwZXBTcGVlY2hUZXh0ITogUGhhc2VyLkdhbWVPYmplY3RzLlRleHQ7XG4gIHByaXZhdGUgcGVwVGltZXIgPSAwO1xuICBwcml2YXRlIHBlcENvb2xkb3duID0gMDtcblxuICAvLyBSZXdpbmQgJiBQYXVzZSBPdmVybGF5c1xuICBwcml2YXRlIHJld2luZEJhbm5lciE6IFBoYXNlci5HYW1lT2JqZWN0cy5Db250YWluZXI7XG4gIHByaXZhdGUgcmV3aW5kVGV4dCE6IFBoYXNlci5HYW1lT2JqZWN0cy5UZXh0O1xuICBwcml2YXRlIHBhdXNlT3ZlcmxheSE6IFBoYXNlci5HYW1lT2JqZWN0cy5Db250YWluZXI7XG5cbiAgLy8gVGl0bGUgJiBHYW1lT3ZlciBPdmVybGF5c1xuICBwcml2YXRlIHRpdGxlT3ZlcmxheSE6IFBoYXNlci5HYW1lT2JqZWN0cy5Db250YWluZXI7XG4gIHByaXZhdGUgdGl0bGVCZXN0VGV4dCE6IFBoYXNlci5HYW1lT2JqZWN0cy5UZXh0O1xuICBwcml2YXRlIGRpZmZCdXR0b25zOiB7IGlkOiBEaWZmaWN1bHR5SWQ7IGJnOiBQaGFzZXIuR2FtZU9iamVjdHMuR3JhcGhpY3M7IGxhYmVsOiBQaGFzZXIuR2FtZU9iamVjdHMuVGV4dCB9W10gPSBbXTtcbiAgcHJpdmF0ZSBnYW1lT3Zlck92ZXJsYXkhOiBQaGFzZXIuR2FtZU9iamVjdHMuQ29udGFpbmVyO1xuICBwcml2YXRlIGdvVGl0bGVUZXh0ITogUGhhc2VyLkdhbWVPYmplY3RzLlRleHQ7XG4gIHByaXZhdGUgZ29TdGF0c1RleHQhOiBQaGFzZXIuR2FtZU9iamVjdHMuVGV4dDtcbiAgcHJpdmF0ZSBnb1N0YXJzOiBQaGFzZXIuR2FtZU9iamVjdHMuSW1hZ2VbXSA9IFtdO1xuXG4gIC8vIElucHV0IHN0YXRlXG4gIHByaXZhdGUgcHJldkdhbWVwYWRCdXR0b25zOiBib29sZWFuW10gPSBbXTtcbiAgcHJpdmF0ZSByZXNpemVIYW5kbGVyOiAoKCkgPT4gdm9pZCkgfCBudWxsID0gbnVsbDtcbiAgcHJpdmF0ZSBrZXlkb3duSGFuZGxlcjogKChlOiBLZXlib2FyZEV2ZW50KSA9PiB2b2lkKSB8IG51bGwgPSBudWxsO1xuXG4gIGNvbnN0cnVjdG9yKCkge1xuICAgIHN1cGVyKCdXb3Jrb3V0U2NlbmUnKTtcbiAgfVxuXG4gIHB1YmxpYyBpbml0KCk6IHZvaWQge1xuICAgIHRoaXMuc2NyZWVuID0gJ3RpdGxlJztcbiAgICB0aGlzLnBhdXNlZCA9IGZhbHNlO1xuICAgIHRoaXMucmV3aW5kaW5nVGltZXIgPSAwO1xuICAgIHRoaXMuc2NvcmUgPSAwO1xuICAgIHRoaXMuY29tYm8gPSAwO1xuICAgIHRoaXMubWF4Q29tYm8gPSAwO1xuICAgIHRoaXMuaGl0cyA9IDA7XG4gICAgdGhpcy5taXNzZXMgPSAwO1xuICAgIHRoaXMucGVyZmVjdHMgPSAwO1xuICAgIHRoaXMuc3RhcnMgPSAzLjA7XG4gICAgdGhpcy5yZXN0YXJ0cyA9IDA7XG4gICAgdGhpcy5zb25nVGltZVNlYyA9IDA7XG4gICAgdGhpcy5jdXJyZW50U2VjdGlvbklkeCA9IC0xO1xuICAgIHRoaXMucml2YWxBY3RpdmUgPSBmYWxzZTtcbiAgICB0aGlzLnJpdmFsQ2hhbGxlbmdlSGl0cyA9IDA7XG4gICAgdGhpcy5yaXZhbENoYWxsZW5nZU1pc3NlcyA9IDA7XG4gICAgdGhpcy5yaXZhbENoYWxsZW5nZXNXb24gPSAwO1xuICAgIHRoaXMucml2YWxBdXJhUGhhc2UgPSAwO1xuICAgIHRoaXMuY3VycmVudFBvc2UgPSAnaWRsZSc7XG4gICAgdGhpcy5sYXN0TGFuZSA9IC0xO1xuICAgIHRoaXMucG9zZUhvbGRUaW1lciA9IDA7XG4gICAgdGhpcy5iZWF0UGhhc2UgPSAwO1xuICAgIHRoaXMubGFzdEJlYXRJbnQgPSAtMTtcbiAgICB0aGlzLnBlcFRpbWVyID0gMDtcbiAgICB0aGlzLnBlcENvb2xkb3duID0gMDtcbiAgICB0aGlzLmp1ZGdtZW50VGltZXIgPSAwO1xuICAgIHRoaXMuYWN0aXZlTm90ZXMuY2xlYXIoKTtcbiAgICB0aGlzLnBvcHVwcyA9IFtdO1xuICAgIHRoaXMuc3Rhckljb25zID0gW107XG4gICAgdGhpcy5nb1N0YXJzID0gW107XG4gICAgdGhpcy5kaWZmQnV0dG9ucyA9IFtdO1xuICAgIHRoaXMucmVjZXB0b3JTcHJpdGVzID0gW107XG4gICAgdGhpcy5yZWNlcHRvclJpbmdzID0gW107XG4gICAgdGhpcy5yZWNlcHRvckxhYmVscyA9IFtdO1xuICAgIHRoaXMucHJldkdhbWVwYWRCdXR0b25zID0gW107XG4gIH1cblxuICBwdWJsaWMgcHJlbG9hZCgpOiB2b2lkIHtcbiAgICBjb25zdCB3ID0gdGhpcy5zY2FsZS53aWR0aDtcbiAgICBjb25zdCBoID0gdGhpcy5zY2FsZS5oZWlnaHQ7XG4gICAgY29uc3QgbG9hZEdmeCA9IHRoaXMuYWRkLmdyYXBoaWNzKCk7XG4gICAgbG9hZEdmeC5maWxsU3R5bGUoMHgyYTEyNGQsIDEpO1xuICAgIGxvYWRHZnguZmlsbFJlY3QoMCwgMCwgdywgaCk7XG4gICAgbG9hZEdmeC5maWxsU3R5bGUoMHhmZjVlYmMsIDAuODUpO1xuICAgIGxvYWRHZnguZmlsbFJvdW5kZWRSZWN0KHcgLyAyIC0gMTcwLCBoIC8gMiAtIDIyLCAzNDAsIDQ0LCAxMik7XG4gICAgY29uc3QgbG9hZFR4dCA9IHRoaXMuYWRkXG4gICAgICAudGV4dCh3IC8gMiwgaCAvIDIsICdUVU5JTkcgU1RVRElPIDg0Li4uJywge1xuICAgICAgICBmb250RmFtaWx5OiAnQ2hha3JhUGV0Y2gnLFxuICAgICAgICBmb250U2l6ZTogJzIwcHgnLFxuICAgICAgICBjb2xvcjogJyNmZmU2NGQnLFxuICAgICAgfSlcbiAgICAgIC5zZXRPcmlnaW4oMC41KTtcbiAgICB0aGlzLmxvYWQub25jZSgnY29tcGxldGUnLCAoKSA9PiB7XG4gICAgICBsb2FkR2Z4LmRlc3Ryb3koKTtcbiAgICAgIGxvYWRUeHQuZGVzdHJveSgpO1xuICAgIH0pO1xuXG4gICAgdGhpcy5sb2FkLmltYWdlKCdzdHVkaW9fZmxvb3InLCAnYXNzZXRzL2JhY2tncm91bmRzL3N0dWRpb19mbG9vci5wbmcnKTtcbiAgICB0aGlzLmxvYWQuaW1hZ2UoJ2luc3RydWN0b3JfbGVhZCcsICdhc3NldHMvc3ByaXRlcy9pbnN0cnVjdG9yX2xlYWQucG5nJyk7XG4gICAgdGhpcy5sb2FkLmltYWdlKCdwb3NlX2xlZnQnLCAnYXNzZXRzL3Nwcml0ZXMvaW5zdHJ1Y3Rvcl9wb3NlX2xlZnQucG5nJyk7XG4gICAgdGhpcy5sb2FkLmltYWdlKCdwb3NlX2Rvd24nLCAnYXNzZXRzL3Nwcml0ZXMvaW5zdHJ1Y3Rvcl9wb3NlX2Rvd24ucG5nJyk7XG4gICAgdGhpcy5sb2FkLmltYWdlKCdwb3NlX3VwJywgJ2Fzc2V0cy9zcHJpdGVzL2luc3RydWN0b3JfcG9zZV91cC5wbmcnKTtcbiAgICB0aGlzLmxvYWQuaW1hZ2UoJ3Bvc2VfcmlnaHQnLCAnYXNzZXRzL3Nwcml0ZXMvaW5zdHJ1Y3Rvcl9wb3NlX3JpZ2h0LnBuZycpO1xuICAgIHRoaXMubG9hZC5pbWFnZSgnY29hY2hfc2FyZ2UnLCAnYXNzZXRzL3Nwcml0ZXMvY29hY2hfc2FyZ2UucG5nJyk7XG4gICAgdGhpcy5sb2FkLmltYWdlKCdib29tYm94JywgJ2Fzc2V0cy9zcHJpdGVzL2Jvb21ib3gucG5nJyk7XG4gICAgdGhpcy5sb2FkLmltYWdlKCdhcnJvd19jdWUnLCAnYXNzZXRzL3Nwcml0ZXMvYXJyb3dfY3VlLnBuZycpO1xuICAgIHRoaXMubG9hZC5pbWFnZSgnc3Rhcl9iYWRnZScsICdhc3NldHMvc3ByaXRlcy9zdGFyX2JhZGdlLnBuZycpO1xuXG4gICAgdGhpcy5sb2FkLnNwcml0ZXNoZWV0KCdsZWFkX2RhbmNlJywgJ2Fzc2V0cy9zcHJpdGVzL2luc3RydWN0b3JfbGVhZF9kYW5jZV84eDQucG5nJywge1xuICAgICAgZnJhbWVXaWR0aDogNTEyLFxuICAgICAgZnJhbWVIZWlnaHQ6IDUxMixcbiAgICB9KTtcbiAgICB0aGlzLmxvYWQuc3ByaXRlc2hlZXQoJ2JhY2t1cF9kYW5jZScsICdhc3NldHMvc3ByaXRlcy9pbnN0cnVjdG9yX2JhY2t1cF9kYW5jZV84eDQucG5nJywge1xuICAgICAgZnJhbWVXaWR0aDogNTEyLFxuICAgICAgZnJhbWVIZWlnaHQ6IDUxMixcbiAgICB9KTtcbiAgICB0aGlzLmxvYWQuc3ByaXRlc2hlZXQoJ3JpdmFsX2RhbmNlJywgJ2Fzc2V0cy9zcHJpdGVzL3JpdmFsX2ljb25fZGFuY2VfOHg0LnBuZycsIHtcbiAgICAgIGZyYW1lV2lkdGg6IDUxMixcbiAgICAgIGZyYW1lSGVpZ2h0OiA1MTIsXG4gICAgfSk7XG4gIH1cblxuICBwdWJsaWMgY3JlYXRlKCk6IHZvaWQge1xuICAgIHRoaXMuY3JlYXRlQW5pbWF0aW9ucygpO1xuICAgIHRoaXMucm91dGluZSA9IGdlbmVyYXRlUm91dGluZSh0aGlzLmRpZmZpY3VsdHkpO1xuXG4gICAgLy8gSHlkcmF0ZSBiZXN0IHJlY29yZHMgYXN5bmNocm9ub3VzbHkgd2l0aG91dCBibG9ja2luZyBib290XG4gICAgdm9pZCBsb2FkQmVzdFJlY29yZCgpLnRoZW4oKHJlYykgPT4ge1xuICAgICAgdGhpcy5iZXN0UmVjb3JkID0gcmVjO1xuICAgICAgdGhpcy5yZWZyZXNoVGl0bGVCZXN0KCk7XG4gICAgfSk7XG4gICAgdGhpcy51bnN1YnNjcmliZUF1dG9TYXZlID0gcmVnaXN0ZXJBdXRvU2F2ZSgoKSA9PiB0aGlzLmJlc3RSZWNvcmQpO1xuXG4gICAgdGhpcy5idWlsZFN0YWdlKCk7XG4gICAgdGhpcy5idWlsZEhpZ2h3YXkoKTtcbiAgICB0aGlzLmJ1aWxkQnJvYWRjYXN0SHVkKCk7XG4gICAgdGhpcy5idWlsZFBlcEJhbm5lcigpO1xuICAgIHRoaXMuYnVpbGRPdmVybGF5cygpO1xuICAgIHRoaXMuYmluZElucHV0cygpO1xuXG4gICAgdGhpcy5sYXlvdXRTY2VuZSgpO1xuICAgIHRoaXMuc2V0U2NyZWVuKCd0aXRsZScpO1xuXG4gICAgdGhpcy5yZXNpemVIYW5kbGVyID0gKCkgPT4gdGhpcy5sYXlvdXRTY2VuZSgpO1xuICAgIHRoaXMuc2NhbGUub24oJ3Jlc2l6ZScsIHRoaXMucmVzaXplSGFuZGxlcik7XG5cbiAgICB0aGlzLmV2ZW50cy5vbmNlKCdzaHV0ZG93bicsICgpID0+IHRoaXMuY2xlYW51cFNjZW5lKCkpO1xuICAgIHRoaXMuZXZlbnRzLm9uY2UoJ2Rlc3Ryb3knLCAoKSA9PiB0aGlzLmNsZWFudXBTY2VuZSgpKTtcbiAgfVxuXG4gIHByaXZhdGUgY2xlYW51cFNjZW5lKCk6IHZvaWQge1xuICAgIHRoaXMuYXVkaW8uc3RvcFNlcXVlbmNlcigpO1xuICAgIHRoaXMuYXVkaW8uc3RvcFRpdGxlTG9vcCgpO1xuICAgIHNldFRvdWNoQ29udHJvbHMoZmFsc2UpO1xuICAgIGlmICh0aGlzLnVuc3Vic2NyaWJlQXV0b1NhdmUpIHtcbiAgICAgIHRoaXMudW5zdWJzY3JpYmVBdXRvU2F2ZSgpO1xuICAgICAgdGhpcy51bnN1YnNjcmliZUF1dG9TYXZlID0gbnVsbDtcbiAgICB9XG4gICAgaWYgKHRoaXMucmVzaXplSGFuZGxlcikge1xuICAgICAgdGhpcy5zY2FsZS5vZmYoJ3Jlc2l6ZScsIHRoaXMucmVzaXplSGFuZGxlcik7XG4gICAgICB0aGlzLnJlc2l6ZUhhbmRsZXIgPSBudWxsO1xuICAgIH1cbiAgICBpZiAodGhpcy5rZXlkb3duSGFuZGxlcikge1xuICAgICAgd2luZG93LnJlbW92ZUV2ZW50TGlzdGVuZXIoJ2tleWRvd24nLCB0aGlzLmtleWRvd25IYW5kbGVyKTtcbiAgICAgIHRoaXMua2V5ZG93bkhhbmRsZXIgPSBudWxsO1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgY3JlYXRlQW5pbWF0aW9ucygpOiB2b2lkIHtcbiAgICBpZiAoIXRoaXMuYW5pbXMuZXhpc3RzKCdsZWFkX2RhbmNlX2xvb3AnKSkge1xuICAgICAgdGhpcy5hbmltcy5jcmVhdGUoe1xuICAgICAgICBrZXk6ICdsZWFkX2RhbmNlX2xvb3AnLFxuICAgICAgICBmcmFtZXM6IHRoaXMuYW5pbXMuZ2VuZXJhdGVGcmFtZU51bWJlcnMoJ2xlYWRfZGFuY2UnLCB7IHN0YXJ0OiAwLCBlbmQ6IDIzIH0pLFxuICAgICAgICBmcmFtZVJhdGU6IDEwLFxuICAgICAgICByZXBlYXQ6IC0xLFxuICAgICAgfSk7XG4gICAgfVxuICAgIGlmICghdGhpcy5hbmltcy5leGlzdHMoJ2JhY2t1cF9kYW5jZV9sb29wJykpIHtcbiAgICAgIHRoaXMuYW5pbXMuY3JlYXRlKHtcbiAgICAgICAga2V5OiAnYmFja3VwX2RhbmNlX2xvb3AnLFxuICAgICAgICBmcmFtZXM6IHRoaXMuYW5pbXMuZ2VuZXJhdGVGcmFtZU51bWJlcnMoJ2JhY2t1cF9kYW5jZScsIHsgc3RhcnQ6IDAsIGVuZDogMjUgfSksXG4gICAgICAgIGZyYW1lUmF0ZTogMTAsXG4gICAgICAgIHJlcGVhdDogLTEsXG4gICAgICB9KTtcbiAgICB9XG4gICAgaWYgKCF0aGlzLmFuaW1zLmV4aXN0cygncml2YWxfZGFuY2VfbG9vcCcpKSB7XG4gICAgICB0aGlzLmFuaW1zLmNyZWF0ZSh7XG4gICAgICAgIGtleTogJ3JpdmFsX2RhbmNlX2xvb3AnLFxuICAgICAgICBmcmFtZXM6IHRoaXMuYW5pbXMuZ2VuZXJhdGVGcmFtZU51bWJlcnMoJ3JpdmFsX2RhbmNlJywgeyBzdGFydDogMCwgZW5kOiAyNSB9KSxcbiAgICAgICAgZnJhbWVSYXRlOiAxMSxcbiAgICAgICAgcmVwZWF0OiAtMSxcbiAgICAgIH0pO1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgYnVpbGRTdGFnZSgpOiB2b2lkIHtcbiAgICB0aGlzLmJnSW1hZ2UgPSB0aGlzLmFkZC5pbWFnZSgwLCAwLCAnc3R1ZGlvX2Zsb29yJykuc2V0T3JpZ2luKDAuNSkuc2V0RGVwdGgoMCk7XG5cbiAgICAvLyBTdWJ0bGUgcHVsc2luZyBzdHVkaW8gc3BvdGxpZ2h0c1xuICAgIHRoaXMuc3BvdGxpZ2h0TGVmdCA9IHRoaXMuYWRkLmNpcmNsZSgwLCAwLCAxNTAsIDB4ZmY2NmNjLCAwLjE0KS5zZXREZXB0aCgxKTtcbiAgICB0aGlzLnNwb3RsaWdodFJpZ2h0ID0gdGhpcy5hZGQuY2lyY2xlKDAsIDAsIDE1MCwgMHgzOGU4ZmYsIDAuMTQpLnNldERlcHRoKDEpO1xuICAgIHRoaXMuc3BvdGxpZ2h0Q2VudGVyID0gdGhpcy5hZGQuY2lyY2xlKDAsIDAsIDE3NSwgMHhmZmU2NGQsIDAuMTUpLnNldERlcHRoKDEpO1xuXG4gICAgLy8gU3R1ZGlvIGJvb21ib3hlc1xuICAgIHRoaXMuYm9vbWJveExlZnQgPSB0aGlzLmFkZC5pbWFnZSgwLCAwLCAnYm9vbWJveCcpLnNldERlcHRoKDQpO1xuICAgIHRoaXMuYm9vbWJveFJpZ2h0ID0gdGhpcy5hZGQuaW1hZ2UoMCwgMCwgJ2Jvb21ib3gnKS5zZXREZXB0aCg0KTtcblxuICAgIC8vIEJhY2t1cCBkYW5jZXJzXG4gICAgdGhpcy5iYWNrdXBMZWZ0ID0gdGhpcy5hZGQuc3ByaXRlKDAsIDAsICdiYWNrdXBfZGFuY2UnKS5zZXREZXB0aCg1KTtcbiAgICB0aGlzLmJhY2t1cExlZnQucGxheSgnYmFja3VwX2RhbmNlX2xvb3AnKTtcblxuICAgIHRoaXMuYmFja3VwUmlnaHQgPSB0aGlzLmFkZC5zcHJpdGUoMCwgMCwgJ2JhY2t1cF9kYW5jZScpLnNldERlcHRoKDUpLnNldEZsaXBYKHRydWUpO1xuICAgIHRoaXMuYmFja3VwUmlnaHQucGxheSh7IGtleTogJ2JhY2t1cF9kYW5jZV9sb29wJywgc3RhcnRGcmFtZTogMTIgfSk7XG5cbiAgICAvLyBMZWFkIEluc3RydWN0b3IgQ29hY2ggU3VubnlcbiAgICB0aGlzLmxlYWRTcHJpdGUgPSB0aGlzLmFkZC5zcHJpdGUoMCwgMCwgJ2xlYWRfZGFuY2UnKS5zZXREZXB0aCg3KTtcbiAgICB0aGlzLmxlYWRTcHJpdGUucGxheSgnbGVhZF9kYW5jZV9sb29wJyk7XG5cbiAgICAvLyBSaXZhbCBGaXRuZXNzIEljb24gUm94eSBDaHJvbWUgKGVudGVycyBkdXJpbmcgcml2YWwgY2hhbGxlbmdlKVxuICAgIHRoaXMucml2YWxBdXJhID0gdGhpcy5hZGQuY2lyY2xlKDAsIDAsIDExMCwgMHhiODRkZmYsIDAuMjUpLnNldERlcHRoKDYpLnNldFZpc2libGUoZmFsc2UpO1xuICAgIHRoaXMucml2YWxBdXJhLnNldFN0cm9rZVN0eWxlKDUsIDB4ZmZlNjRkLCAwLjkpO1xuICAgIHRoaXMucml2YWxTcHJpdGUgPSB0aGlzLmFkZC5zcHJpdGUoMCwgMCwgJ3JpdmFsX2RhbmNlJykuc2V0RGVwdGgoOCkuc2V0VmlzaWJsZShmYWxzZSk7XG4gICAgdGhpcy5yaXZhbFNwcml0ZS5wbGF5KCdyaXZhbF9kYW5jZV9sb29wJyk7XG4gICAgdGhpcy5yaXZhbFRhZyA9IHRoaXMuYWRkXG4gICAgICAudGV4dCgwLCAwLCAnUklWQUw6IFJPWFkgQ0hST01FIScsIHtcbiAgICAgICAgZm9udEZhbWlseTogJ0JhbmdlcnMnLFxuICAgICAgICBmb250U2l6ZTogJzI2cHgnLFxuICAgICAgICBjb2xvcjogJyNmZmU2NGQnLFxuICAgICAgICBzdHJva2U6ICcjMmQwYjRmJyxcbiAgICAgICAgc3Ryb2tlVGhpY2tuZXNzOiA2LFxuICAgICAgfSlcbiAgICAgIC5zZXRPcmlnaW4oMC41KVxuICAgICAgLnNldERlcHRoKDkpXG4gICAgICAuc2V0VmlzaWJsZShmYWxzZSk7XG4gIH1cblxuICBwcml2YXRlIGJ1aWxkSGlnaHdheSgpOiB2b2lkIHtcbiAgICB0aGlzLmhpZ2h3YXlDb250YWluZXIgPSB0aGlzLmFkZC5jb250YWluZXIoMCwgMCkuc2V0RGVwdGgoMTIpO1xuICAgIHRoaXMuaGlnaHdheUJnID0gdGhpcy5hZGQuZ3JhcGhpY3MoKTtcbiAgICB0aGlzLmhpZ2h3YXlDb250YWluZXIuYWRkKHRoaXMuaGlnaHdheUJnKTtcblxuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgNDsgaSsrKSB7XG4gICAgICBjb25zdCBtZXRhID0gTEFORVNbaV07XG4gICAgICBjb25zdCByaW5nID0gdGhpcy5hZGQuY2lyY2xlKDAsIDAsIDM0LCAweDFhMGIzMywgMC44NSk7XG4gICAgICByaW5nLnNldFN0cm9rZVN0eWxlKDQsIG1ldGEuY29sb3IsIDAuOTUpO1xuICAgICAgY29uc3QgcmVjZXB0b3IgPSB0aGlzLmFkZFxuICAgICAgICAuaW1hZ2UoMCwgMCwgJ2Fycm93X2N1ZScpXG4gICAgICAgIC5zZXRBbmdsZShtZXRhLmFuZ2xlRGVnKVxuICAgICAgICAuc2V0VGludChtZXRhLmNvbG9yKVxuICAgICAgICAuc2V0QWxwaGEoMC40NSk7XG4gICAgICBjb25zdCBsYWJlbCA9IHRoaXMuYWRkXG4gICAgICAgIC50ZXh0KDAsIDAsIG1ldGEua2V5SGludCwge1xuICAgICAgICAgIGZvbnRGYW1pbHk6ICdDaGFrcmFQZXRjaCcsXG4gICAgICAgICAgZm9udFNpemU6ICcxNXB4JyxcbiAgICAgICAgICBjb2xvcjogJyNmZmZmZmYnLFxuICAgICAgICAgIHN0cm9rZTogJyMxYTBiMzMnLFxuICAgICAgICAgIHN0cm9rZVRoaWNrbmVzczogNCxcbiAgICAgICAgfSlcbiAgICAgICAgLnNldE9yaWdpbigwLjUpO1xuXG4gICAgICAvLyBEaXJlY3QgdG91Y2gvY2xpY2sgaGl0IG9uIHJlY2VwdG9yIHJpbmdcbiAgICAgIHJpbmcuc2V0SW50ZXJhY3RpdmUoeyB1c2VIYW5kQ3Vyc29yOiB0cnVlIH0pO1xuICAgICAgcmluZy5vbigncG9pbnRlcmRvd24nLCAoKSA9PiB7XG4gICAgICAgIGlmICh0aGlzLnNjcmVlbiA9PT0gJ3BsYXlpbmcnICYmICF0aGlzLnBhdXNlZCAmJiB0aGlzLnJld2luZGluZ1RpbWVyIDw9IDApIHtcbiAgICAgICAgICB0aGlzLmF1ZGlvLnVubG9jaygpO1xuICAgICAgICAgIHRoaXMuaGFuZGxlTGFuZUlucHV0KG1ldGEuaW5kZXgpO1xuICAgICAgICB9XG4gICAgICB9KTtcblxuICAgICAgdGhpcy5yZWNlcHRvclJpbmdzLnB1c2gocmluZyk7XG4gICAgICB0aGlzLnJlY2VwdG9yU3ByaXRlcy5wdXNoKHJlY2VwdG9yKTtcbiAgICAgIHRoaXMucmVjZXB0b3JMYWJlbHMucHVzaChsYWJlbCk7XG4gICAgICB0aGlzLmhpZ2h3YXlDb250YWluZXIuYWRkKFtyaW5nLCByZWNlcHRvciwgbGFiZWxdKTtcbiAgICB9XG5cbiAgICB0aGlzLmp1ZGdtZW50VGV4dCA9IHRoaXMuYWRkXG4gICAgICAudGV4dCgwLCAwLCAnJywge1xuICAgICAgICBmb250RmFtaWx5OiAnQmFuZ2VycycsXG4gICAgICAgIGZvbnRTaXplOiAnNDJweCcsXG4gICAgICAgIGNvbG9yOiAnI2ZmZTY0ZCcsXG4gICAgICAgIHN0cm9rZTogJyMyNjA4NDUnLFxuICAgICAgICBzdHJva2VUaGlja25lc3M6IDgsXG4gICAgICB9KVxuICAgICAgLnNldE9yaWdpbigwLjUpXG4gICAgICAuc2V0RGVwdGgoMjQpXG4gICAgICAuc2V0QWxwaGEoMCk7XG4gIH1cblxuICBwcml2YXRlIGJ1aWxkQnJvYWRjYXN0SHVkKCk6IHZvaWQge1xuICAgIHRoaXMudHZGcmFtZUdmeCA9IHRoaXMuYWRkLmdyYXBoaWNzKCkuc2V0RGVwdGgoMzApO1xuICAgIHRoaXMuc2NhbmxpbmVzR2Z4ID0gdGhpcy5hZGQuZ3JhcGhpY3MoKS5zZXREZXB0aCgyOSk7XG5cbiAgICB0aGlzLmh1ZENvbnRhaW5lciA9IHRoaXMuYWRkLmNvbnRhaW5lcigwLCAwKS5zZXREZXB0aCgzMik7XG5cbiAgICAvLyBMSVZFIGJhZGdlXG4gICAgdGhpcy5saXZlRG90ID0gdGhpcy5hZGQuY2lyY2xlKDAsIDAsIDcsIDB4ZmYyYjU1KTtcbiAgICB0aGlzLmxpdmVUZXh0ID0gdGhpcy5hZGRcbiAgICAgIC50ZXh0KDAsIDAsICdMSVZFIFx1MjAyMiBDSCA4NCcsIHtcbiAgICAgICAgZm9udEZhbWlseTogJ0NoYWtyYVBldGNoJyxcbiAgICAgICAgZm9udFNpemU6ICcxNnB4JyxcbiAgICAgICAgY29sb3I6ICcjZmZmZmZmJyxcbiAgICAgICAgc3Ryb2tlOiAnIzFkMGIzNicsXG4gICAgICAgIHN0cm9rZVRoaWNrbmVzczogNCxcbiAgICAgIH0pXG4gICAgICAuc2V0T3JpZ2luKDAsIDAuNSk7XG5cbiAgICB0aGlzLnNob3dCYWRnZVRleHQgPSB0aGlzLmFkZFxuICAgICAgLnRleHQoMCwgMCwgJ05FT04gQkVBVCBBRVJPQklDUycsIHtcbiAgICAgICAgZm9udEZhbWlseTogJ0JhbmdlcnMnLFxuICAgICAgICBmb250U2l6ZTogJzI2cHgnLFxuICAgICAgICBjb2xvcjogJyNmZmU2NGQnLFxuICAgICAgICBzdHJva2U6ICcjMmEwOTQ4JyxcbiAgICAgICAgc3Ryb2tlVGhpY2tuZXNzOiA2LFxuICAgICAgfSlcbiAgICAgIC5zZXRPcmlnaW4oMCwgMC41KTtcblxuICAgIHRoaXMuc2VjdGlvbkJhZGdlVGV4dCA9IHRoaXMuYWRkXG4gICAgICAudGV4dCgwLCAwLCAnV0FSTS1VUCBCT1VOQ0UnLCB7XG4gICAgICAgIGZvbnRGYW1pbHk6ICdDaGFrcmFQZXRjaCcsXG4gICAgICAgIGZvbnRTaXplOiAnMTVweCcsXG4gICAgICAgIGNvbG9yOiAnIzVjZmZiMCcsXG4gICAgICAgIHN0cm9rZTogJyMxZDBiMzYnLFxuICAgICAgICBzdHJva2VUaGlja25lc3M6IDQsXG4gICAgICB9KVxuICAgICAgLnNldE9yaWdpbigwLCAwLjUpO1xuXG4gICAgdGhpcy5zY29yZVRleHQgPSB0aGlzLmFkZFxuICAgICAgLnRleHQoMCwgMCwgJ1NDT1JFIDAwMDAwMCcsIHtcbiAgICAgICAgZm9udEZhbWlseTogJ0NoYWtyYVBldGNoJyxcbiAgICAgICAgZm9udFNpemU6ICcyMnB4JyxcbiAgICAgICAgY29sb3I6ICcjZmZmZmZmJyxcbiAgICAgICAgc3Ryb2tlOiAnIzFkMGIzNicsXG4gICAgICAgIHN0cm9rZVRoaWNrbmVzczogNSxcbiAgICAgIH0pXG4gICAgICAuc2V0T3JpZ2luKDEsIDAuNSk7XG5cbiAgICB0aGlzLmNvbWJvVGV4dCA9IHRoaXMuYWRkXG4gICAgICAudGV4dCgwLCAwLCAnQ09NQk8geDAnLCB7XG4gICAgICAgIGZvbnRGYW1pbHk6ICdCYW5nZXJzJyxcbiAgICAgICAgZm9udFNpemU6ICcyOHB4JyxcbiAgICAgICAgY29sb3I6ICcjMzhlOGZmJyxcbiAgICAgICAgc3Ryb2tlOiAnIzFkMGIzNicsXG4gICAgICAgIHN0cm9rZVRoaWNrbmVzczogNixcbiAgICAgIH0pXG4gICAgICAuc2V0T3JpZ2luKDEsIDAuNSk7XG5cbiAgICAvLyBTdGFyIFJhdGluZyBtZXRlciAoNSBzdGFycyArIGJhcilcbiAgICB0aGlzLnN0YXJCYXJCZyA9IHRoaXMuYWRkLnJlY3RhbmdsZSgwLCAwLCAxNzAsIDE0LCAweDE5MDkzMCwgMC44NSkuc2V0U3Ryb2tlU3R5bGUoMiwgMHhmZjVlYmMpO1xuICAgIHRoaXMuc3RhckJhckZpbGwgPSB0aGlzLmFkZC5yZWN0YW5nbGUoMCwgMCwgMTAyLCAxMCwgMHhmZmU2NGQsIDEpLnNldE9yaWdpbigwLCAwLjUpO1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgNTsgaSsrKSB7XG4gICAgICBjb25zdCBzID0gdGhpcy5hZGQuaW1hZ2UoMCwgMCwgJ3N0YXJfYmFkZ2UnKS5zZXREaXNwbGF5U2l6ZSgyNiwgMjYpO1xuICAgICAgdGhpcy5zdGFySWNvbnMucHVzaChzKTtcbiAgICB9XG5cbiAgICAvLyBTb25nIHByb2dyZXNzIGJhclxuICAgIHRoaXMucHJvZ3Jlc3NCYXJCZyA9IHRoaXMuYWRkLnJlY3RhbmdsZSgwLCAwLCA0MDAsIDgsIDB4MTkwOTMwLCAwLjg1KS5zZXRTdHJva2VTdHlsZSgxLjUsIDB4MzhlOGZmKTtcbiAgICB0aGlzLnByb2dyZXNzQmFyRmlsbCA9IHRoaXMuYWRkLnJlY3RhbmdsZSgwLCAwLCAwLCA2LCAweGZmNWViYywgMSkuc2V0T3JpZ2luKDAsIDAuNSk7XG5cbiAgICAvLyBNdXRlIGJ1dHRvblxuICAgIHRoaXMubXV0ZUJ0biA9IHRoaXMubWFrZUh1ZFBpbGwoJ1NPVU5EOiBPTicsIDB4MzhlOGZmLCAoKSA9PiB7XG4gICAgICB0aGlzLmF1ZGlvLnVubG9jaygpO1xuICAgICAgY29uc3QgbXV0ZWQgPSB0aGlzLmF1ZGlvLnRvZ2dsZU11dGUoKTtcbiAgICAgIHRoaXMubXV0ZUJ0blRleHQuc2V0VGV4dChtdXRlZCA/ICdTT1VORDogT0ZGJyA6ICdTT1VORDogT04nKTtcbiAgICAgIGlmICghbXV0ZWQpIHRoaXMuYXVkaW8ucGxheVNmeCgndWlfY2xpY2snLCAwLjYpO1xuICAgIH0pO1xuICAgIHRoaXMubXV0ZUJ0blRleHQgPSB0aGlzLm11dGVCdG4uZ2V0RGF0YSgnbGFiZWwnKSBhcyBQaGFzZXIuR2FtZU9iamVjdHMuVGV4dDtcblxuICAgIC8vIFBhdXNlIGJ1dHRvblxuICAgIHRoaXMucGF1c2VCdG4gPSB0aGlzLm1ha2VIdWRQaWxsKCdQQVVTRScsIDB4ZmY1ZWJjLCAoKSA9PiB7XG4gICAgICBpZiAodGhpcy5zY3JlZW4gPT09ICdwbGF5aW5nJykge1xuICAgICAgICB0aGlzLmF1ZGlvLnBsYXlTZngoJ3VpX2NsaWNrJywgMC42KTtcbiAgICAgICAgaWYgKHRoaXMucGF1c2VkKSB0aGlzLnJlc3VtZUdhbWUoKTtcbiAgICAgICAgZWxzZSB0aGlzLnBhdXNlR2FtZSgpO1xuICAgICAgfVxuICAgIH0pO1xuICAgIHRoaXMucGF1c2VCdG5UZXh0ID0gdGhpcy5wYXVzZUJ0bi5nZXREYXRhKCdsYWJlbCcpIGFzIFBoYXNlci5HYW1lT2JqZWN0cy5UZXh0O1xuXG4gICAgdGhpcy5odWRDb250YWluZXIuYWRkKFtcbiAgICAgIHRoaXMubGl2ZURvdCxcbiAgICAgIHRoaXMubGl2ZVRleHQsXG4gICAgICB0aGlzLnNob3dCYWRnZVRleHQsXG4gICAgICB0aGlzLnNlY3Rpb25CYWRnZVRleHQsXG4gICAgICB0aGlzLnNjb3JlVGV4dCxcbiAgICAgIHRoaXMuY29tYm9UZXh0LFxuICAgICAgdGhpcy5zdGFyQmFyQmcsXG4gICAgICB0aGlzLnN0YXJCYXJGaWxsLFxuICAgICAgLi4udGhpcy5zdGFySWNvbnMsXG4gICAgICB0aGlzLnByb2dyZXNzQmFyQmcsXG4gICAgICB0aGlzLnByb2dyZXNzQmFyRmlsbCxcbiAgICAgIHRoaXMubXV0ZUJ0bixcbiAgICAgIHRoaXMucGF1c2VCdG4sXG4gICAgXSk7XG4gIH1cblxuICBwcml2YXRlIG1ha2VIdWRQaWxsKGxhYmVsU3RyOiBzdHJpbmcsIHN0cm9rZUNvbG9yOiBudW1iZXIsIG9uQ2xpY2s6ICgpID0+IHZvaWQpOiBQaGFzZXIuR2FtZU9iamVjdHMuQ29udGFpbmVyIHtcbiAgICBjb25zdCBjID0gdGhpcy5hZGQuY29udGFpbmVyKDAsIDApO1xuICAgIGNvbnN0IGJnID0gdGhpcy5hZGQucmVjdGFuZ2xlKDAsIDAsIDEwOCwgMzIsIDB4MjIwZDQyLCAwLjkyKS5zZXRTdHJva2VTdHlsZSgyLjUsIHN0cm9rZUNvbG9yKTtcbiAgICBjb25zdCBsYWJlbCA9IHRoaXMuYWRkXG4gICAgICAudGV4dCgwLCAwLCBsYWJlbFN0ciwge1xuICAgICAgICBmb250RmFtaWx5OiAnQ2hha3JhUGV0Y2gnLFxuICAgICAgICBmb250U2l6ZTogJzE0cHgnLFxuICAgICAgICBjb2xvcjogJyNmZmZmZmYnLFxuICAgICAgfSlcbiAgICAgIC5zZXRPcmlnaW4oMC41KTtcbiAgICBiZy5zZXRJbnRlcmFjdGl2ZSh7IHVzZUhhbmRDdXJzb3I6IHRydWUgfSk7XG4gICAgYmcub24oJ3BvaW50ZXJkb3duJywgb25DbGljayk7XG4gICAgYmcub24oJ3BvaW50ZXJvdmVyJywgKCkgPT4gYmcuc2V0RmlsbFN0eWxlKDB4M2ExODZiLCAwLjk2KSk7XG4gICAgYmcub24oJ3BvaW50ZXJvdXQnLCAoKSA9PiBiZy5zZXRGaWxsU3R5bGUoMHgyMjBkNDIsIDAuOTIpKTtcbiAgICBjLmFkZChbYmcsIGxhYmVsXSk7XG4gICAgYy5zZXREYXRhKCdsYWJlbCcsIGxhYmVsKTtcbiAgICByZXR1cm4gYztcbiAgfVxuXG4gIHByaXZhdGUgYnVpbGRQZXBCYW5uZXIoKTogdm9pZCB7XG4gICAgdGhpcy5wZXBDb250YWluZXIgPSB0aGlzLmFkZC5jb250YWluZXIoMCwgMCkuc2V0RGVwdGgoMjYpLnNldEFscGhhKDApO1xuICAgIHRoaXMucGVwQmcgPSB0aGlzLmFkZC5ncmFwaGljcygpO1xuICAgIHRoaXMucGVwUG9ydHJhaXQgPSB0aGlzLmFkZC5pbWFnZSgtMTMwLCAwLCAnY29hY2hfc2FyZ2UnKS5zZXREaXNwbGF5U2l6ZSg3NiwgNzYpO1xuICAgIHRoaXMucGVwU3BlYWtlclRleHQgPSB0aGlzLmFkZFxuICAgICAgLnRleHQoLTgwLCAtMjQsICdTQVJHRSBGTEVYIFNBWVM6Jywge1xuICAgICAgICBmb250RmFtaWx5OiAnQ2hha3JhUGV0Y2gnLFxuICAgICAgICBmb250U2l6ZTogJzEzcHgnLFxuICAgICAgICBjb2xvcjogJyNmZmU2NGQnLFxuICAgICAgfSlcbiAgICAgIC5zZXRPcmlnaW4oMCwgMC41KTtcbiAgICB0aGlzLnBlcFNwZWVjaFRleHQgPSB0aGlzLmFkZFxuICAgICAgLnRleHQoLTgwLCA2LCAnTEVUXFwnUyBHTywgU1FVQUQhJywge1xuICAgICAgICBmb250RmFtaWx5OiAnQ2hha3JhUGV0Y2gnLFxuICAgICAgICBmb250U2l6ZTogJzE2cHgnLFxuICAgICAgICBjb2xvcjogJyNmZmZmZmYnLFxuICAgICAgICB3b3JkV3JhcDogeyB3aWR0aDogMjUwIH0sXG4gICAgICB9KVxuICAgICAgLnNldE9yaWdpbigwLCAwLjUpO1xuXG4gICAgdGhpcy5wZXBDb250YWluZXIuYWRkKFt0aGlzLnBlcEJnLCB0aGlzLnBlcFBvcnRyYWl0LCB0aGlzLnBlcFNwZWFrZXJUZXh0LCB0aGlzLnBlcFNwZWVjaFRleHRdKTtcbiAgfVxuXG4gIHByaXZhdGUgZHJhd1BlcEJnKGJvcmRlckNvbG9yOiBudW1iZXIpOiB2b2lkIHtcbiAgICB0aGlzLnBlcEJnLmNsZWFyKCk7XG4gICAgdGhpcy5wZXBCZy5maWxsU3R5bGUoMHgxZjBhM2QsIDAuOTMpO1xuICAgIHRoaXMucGVwQmcuZmlsbFJvdW5kZWRSZWN0KC0xNzgsIC00NiwgMzU2LCA5MiwgMTQpO1xuICAgIHRoaXMucGVwQmcubGluZVN0eWxlKDMuNSwgYm9yZGVyQ29sb3IsIDEpO1xuICAgIHRoaXMucGVwQmcuc3Ryb2tlUm91bmRlZFJlY3QoLTE3OCwgLTQ2LCAzNTYsIDkyLCAxNCk7XG4gIH1cblxuICBwcml2YXRlIGJ1aWxkT3ZlcmxheXMoKTogdm9pZCB7XG4gICAgLy8gMS4gUmV3aW5kIFwiVEFLRSBJVCBGUk9NIFRIRSBUT1AhXCIgYmFubmVyXG4gICAgdGhpcy5yZXdpbmRCYW5uZXIgPSB0aGlzLmFkZC5jb250YWluZXIoMCwgMCkuc2V0RGVwdGgoNDUpLnNldFZpc2libGUoZmFsc2UpO1xuICAgIGNvbnN0IHJ3QmcgPSB0aGlzLmFkZC5yZWN0YW5nbGUoMCwgMCwgNTYwLCAxNDAsIDB4MjYwODQ1LCAwLjk1KS5zZXRTdHJva2VTdHlsZSg1LCAweGZmZTY0ZCk7XG4gICAgY29uc3QgcndTYXJnZSA9IHRoaXMuYWRkLmltYWdlKC0yMTAsIDAsICdjb2FjaF9zYXJnZScpLnNldERpc3BsYXlTaXplKDEwNCwgMTA0KTtcbiAgICB0aGlzLnJld2luZFRleHQgPSB0aGlzLmFkZFxuICAgICAgLnRleHQoNDUsIC0xNiwgJ0NVVCEgVEFLRSBJVCBGUk9NIFRIRSBUT1AhJywge1xuICAgICAgICBmb250RmFtaWx5OiAnQmFuZ2VycycsXG4gICAgICAgIGZvbnRTaXplOiAnNDBweCcsXG4gICAgICAgIGNvbG9yOiAnI2ZmZTY0ZCcsXG4gICAgICAgIHN0cm9rZTogJyNmZjJiODUnLFxuICAgICAgICBzdHJva2VUaGlja25lc3M6IDYsXG4gICAgICB9KVxuICAgICAgLnNldE9yaWdpbigwLjUpO1xuICAgIGNvbnN0IHJ3U3ViID0gdGhpcy5hZGRcbiAgICAgIC50ZXh0KDQ1LCAzMiwgJ1NUQVIgUkFUSU5HIERST1BQRUQgXHUyMDE0IFJFV0lORElORyBUQVBFLi4uJywge1xuICAgICAgICBmb250RmFtaWx5OiAnQ2hha3JhUGV0Y2gnLFxuICAgICAgICBmb250U2l6ZTogJzE2cHgnLFxuICAgICAgICBjb2xvcjogJyMzOGU4ZmYnLFxuICAgICAgfSlcbiAgICAgIC5zZXRPcmlnaW4oMC41KTtcbiAgICB0aGlzLnJld2luZEJhbm5lci5hZGQoW3J3QmcsIHJ3U2FyZ2UsIHRoaXMucmV3aW5kVGV4dCwgcndTdWJdKTtcblxuICAgIC8vIDIuIFBhdXNlIG92ZXJsYXlcbiAgICB0aGlzLnBhdXNlT3ZlcmxheSA9IHRoaXMuYWRkLmNvbnRhaW5lcigwLCAwKS5zZXREZXB0aCg0OCkuc2V0VmlzaWJsZShmYWxzZSk7XG4gICAgY29uc3QgcERpbSA9IHRoaXMuYWRkLnJlY3RhbmdsZSgwLCAwLCAyMDAwLCAyMDAwLCAweDEyMDUyNCwgMC43Mikuc2V0SW50ZXJhY3RpdmUoKTtcbiAgICBjb25zdCBwQm94ID0gdGhpcy5hZGQucmVjdGFuZ2xlKDAsIDAsIDQyMCwgMjYwLCAweDIzMGE0NSwgMC45Nikuc2V0U3Ryb2tlU3R5bGUoNCwgMHgzOGU4ZmYpO1xuICAgIGNvbnN0IHBUaXRsZSA9IHRoaXMuYWRkXG4gICAgICAudGV4dCgwLCAtNzgsICdUQVBFIFBBVVNFRCcsIHtcbiAgICAgICAgZm9udEZhbWlseTogJ0JhbmdlcnMnLFxuICAgICAgICBmb250U2l6ZTogJzQ4cHgnLFxuICAgICAgICBjb2xvcjogJyNmZmU2NGQnLFxuICAgICAgICBzdHJva2U6ICcjMWQwYjM2JyxcbiAgICAgICAgc3Ryb2tlVGhpY2tuZXNzOiA2LFxuICAgICAgfSlcbiAgICAgIC5zZXRPcmlnaW4oMC41KTtcbiAgICBjb25zdCByZXN1bWVCdG4gPSB0aGlzLm1ha2VBY3Rpb25CdXR0b24oMCwgLTYsIDIzMCwgNTAsICdSRVNVTUUgV09SS09VVCcsIDB4NWNmZmIwLCAweDFhMDgzNiwgKCkgPT4ge1xuICAgICAgdGhpcy5hdWRpby5wbGF5U2Z4KCd1aV9jbGljaycsIDAuNik7XG4gICAgICB0aGlzLnJlc3VtZUdhbWUoKTtcbiAgICB9KTtcbiAgICBjb25zdCByZXN0YXJ0QnRuID0gdGhpcy5tYWtlQWN0aW9uQnV0dG9uKDAsIDYyLCAyMzAsIDQ2LCAnUkVTVEFSVCBST1VUSU5FJywgMHhmZjVlYmMsIDB4ZmZmZmZmLCAoKSA9PiB7XG4gICAgICB0aGlzLmF1ZGlvLnBsYXlTZngoJ3VpX2NsaWNrJywgMC42KTtcbiAgICAgIHRoaXMuc3RhcnRXb3Jrb3V0KCk7XG4gICAgfSk7XG4gICAgdGhpcy5wYXVzZU92ZXJsYXkuYWRkKFtwRGltLCBwQm94LCBwVGl0bGUsIHJlc3VtZUJ0biwgcmVzdGFydEJ0bl0pO1xuXG4gICAgLy8gMy4gVGl0bGUgT3ZlcmxheSAoY29tcGFjdCBjYXJkIHNvIGRhbmNpbmcgc3R1ZGlvIHNoaW5lcyBiZWhpbmQgaXQpXG4gICAgdGhpcy50aXRsZU92ZXJsYXkgPSB0aGlzLmFkZC5jb250YWluZXIoMCwgMCkuc2V0RGVwdGgoNTApO1xuICAgIGNvbnN0IHRCYWNrZHJvcCA9IHRoaXMuYWRkLnJlY3RhbmdsZSgwLCAwLCAyNjAwLCAyNjAwLCAweDE2MDcyYiwgMC4zNik7XG4gICAgY29uc3QgdFBhbmVsID0gdGhpcy5hZGQuZ3JhcGhpY3MoKTtcbiAgICB0UGFuZWwuZmlsbFN0eWxlKDB4MWYwYTNkLCAwLjkpO1xuICAgIHRQYW5lbC5maWxsUm91bmRlZFJlY3QoLTI3MCwgLTIxMCwgNTQwLCA0MjAsIDIyKTtcbiAgICB0UGFuZWwubGluZVN0eWxlKDUsIDB4ZmY1ZWJjLCAxKTtcbiAgICB0UGFuZWwuc3Ryb2tlUm91bmRlZFJlY3QoLTI3MCwgLTIxMCwgNTQwLCA0MjAsIDIyKTtcbiAgICB0UGFuZWwubGluZVN0eWxlKDIuNSwgMHgzOGU4ZmYsIDAuOSk7XG4gICAgdFBhbmVsLnN0cm9rZVJvdW5kZWRSZWN0KC0yNjEsIC0yMDEsIDUyMiwgNDAyLCAxOCk7XG5cbiAgICBjb25zdCB0TGl2ZSA9IHRoaXMuYWRkXG4gICAgICAudGV4dCgwLCAtMTcyLCAnQ0hBTk5FTCA4NCBcdTIwMjIgTElWRSBTVFVESU8gQUVST0JJQ1MnLCB7XG4gICAgICAgIGZvbnRGYW1pbHk6ICdDaGFrcmFQZXRjaCcsXG4gICAgICAgIGZvbnRTaXplOiAnMTVweCcsXG4gICAgICAgIGNvbG9yOiAnIzM4ZThmZicsXG4gICAgICB9KVxuICAgICAgLnNldE9yaWdpbigwLjUpO1xuXG4gICAgY29uc3QgdFRpdGxlID0gdGhpcy5hZGRcbiAgICAgIC50ZXh0KDAsIC0xMTIsICdORU9OIEJFQVRcXG5BRVJPQklDUycsIHtcbiAgICAgICAgZm9udEZhbWlseTogJ0JhbmdlcnMnLFxuICAgICAgICBmb250U2l6ZTogJzU4cHgnLFxuICAgICAgICBjb2xvcjogJyNmZmU2NGQnLFxuICAgICAgICBhbGlnbjogJ2NlbnRlcicsXG4gICAgICAgIGxpbmVTcGFjaW5nOiAtNCxcbiAgICAgICAgc3Ryb2tlOiAnI2ZmMmI4NScsXG4gICAgICAgIHN0cm9rZVRoaWNrbmVzczogOSxcbiAgICAgIH0pXG4gICAgICAuc2V0T3JpZ2luKDAuNSk7XG5cbiAgICBjb25zdCB0U3ViID0gdGhpcy5hZGRcbiAgICAgIC50ZXh0KDAsIC0yNiwgJ0ZvbGxvdyBDb2FjaCBTdW5ueSwgb3V0LWRhbmNlIHJpdmFsIFJveHkgQ2hyb21lLFxcbmFuZCBrZWVwIHlvdXIgU3RhciBSYXRpbmcgaGlnaCEnLCB7XG4gICAgICAgIGZvbnRGYW1pbHk6ICdDaGFrcmFQZXRjaCcsXG4gICAgICAgIGZvbnRTaXplOiAnMTVweCcsXG4gICAgICAgIGNvbG9yOiAnI2YyZTZmZicsXG4gICAgICAgIGFsaWduOiAnY2VudGVyJyxcbiAgICAgIH0pXG4gICAgICAuc2V0T3JpZ2luKDAuNSk7XG5cbiAgICAvLyBEaWZmaWN1bHR5IGJ1dHRvbnNcbiAgICBjb25zdCBkaWZmSWRzOiBEaWZmaWN1bHR5SWRbXSA9IFsnd2FybXVwJywgJ3BybycsICd0dXJibyddO1xuICAgIGRpZmZJZHMuZm9yRWFjaCgoaWQsIGlkeCkgPT4ge1xuICAgICAgY29uc3QgYnggPSAoaWR4IC0gMSkgKiAxNjQ7XG4gICAgICBjb25zdCBieSA9IDMyO1xuICAgICAgY29uc3QgZyA9IHRoaXMuYWRkLmdyYXBoaWNzKCk7XG4gICAgICBjb25zdCBsYmwgPSB0aGlzLmFkZFxuICAgICAgICAudGV4dChieCwgYnksIERJRkZJQ1VMVElFU1tpZF0ubGFiZWwsIHtcbiAgICAgICAgICBmb250RmFtaWx5OiAnQ2hha3JhUGV0Y2gnLFxuICAgICAgICAgIGZvbnRTaXplOiAnMTRweCcsXG4gICAgICAgICAgY29sb3I6ICcjZmZmZmZmJyxcbiAgICAgICAgfSlcbiAgICAgICAgLnNldE9yaWdpbigwLjUpO1xuICAgICAgY29uc3QgaGl0ID0gdGhpcy5hZGQucmVjdGFuZ2xlKGJ4LCBieSwgMTQ4LCAzOCwgMHhmZmZmZmYsIDApLnNldEludGVyYWN0aXZlKHsgdXNlSGFuZEN1cnNvcjogdHJ1ZSB9KTtcbiAgICAgIGhpdC5vbigncG9pbnRlcmRvd24nLCAoKSA9PiB7XG4gICAgICAgIHRoaXMuYXVkaW8udW5sb2NrKCk7XG4gICAgICAgIHRoaXMuYXVkaW8ucGxheVNmeCgndWlfY2xpY2snLCAwLjYpO1xuICAgICAgICB0aGlzLmRpZmZpY3VsdHkgPSBpZDtcbiAgICAgICAgdGhpcy5yZWZyZXNoRGlmZmljdWx0eUJ1dHRvbnMoKTtcbiAgICAgIH0pO1xuICAgICAgdGhpcy5kaWZmQnV0dG9ucy5wdXNoKHsgaWQsIGJnOiBnLCBsYWJlbDogbGJsIH0pO1xuICAgICAgdGhpcy50aXRsZU92ZXJsYXkuYWRkKFtnLCBsYmwsIGhpdF0pO1xuICAgIH0pO1xuXG4gICAgY29uc3Qgc3RhcnRCdG4gPSB0aGlzLm1ha2VBY3Rpb25CdXR0b24oMCwgMTAyLCAyOTAsIDU4LCAnU1RBUlQgV09SS09VVCEnLCAweDVjZmZiMCwgMHgxYTA4MzYsICgpID0+IHtcbiAgICAgIHRoaXMuYXVkaW8udW5sb2NrKCk7XG4gICAgICB0aGlzLmF1ZGlvLnBsYXlTZngoJ3doaXN0bGUnLCAwLjcpO1xuICAgICAgdGhpcy5zdGFydFdvcmtvdXQoKTtcbiAgICB9KTtcblxuICAgIGNvbnN0IGNvbnRyb2xzVHh0ID0gdGhpcy5hZGRcbiAgICAgIC50ZXh0KDAsIDE1NCwgJ0NPTlRST0xTOiBBcnJvdyBLZXlzIC8gV0FTRCAob3IgdGFwIGFycm93cykgdG8gaGl0IHRoZSBiZWF0Jywge1xuICAgICAgICBmb250RmFtaWx5OiAnQ2hha3JhUGV0Y2gnLFxuICAgICAgICBmb250U2l6ZTogJzEzcHgnLFxuICAgICAgICBjb2xvcjogJyNjOWIzZmYnLFxuICAgICAgfSlcbiAgICAgIC5zZXRPcmlnaW4oMC41KTtcblxuICAgIHRoaXMudGl0bGVCZXN0VGV4dCA9IHRoaXMuYWRkXG4gICAgICAudGV4dCgwLCAxODIsICdCRVNUIEJST0FEQ0FTVDogMCBQVFMgXHUyMDIyIDAuMCBTVEFSUycsIHtcbiAgICAgICAgZm9udEZhbWlseTogJ0NoYWtyYVBldGNoJyxcbiAgICAgICAgZm9udFNpemU6ICcxNHB4JyxcbiAgICAgICAgY29sb3I6ICcjZmZlNjRkJyxcbiAgICAgIH0pXG4gICAgICAuc2V0T3JpZ2luKDAuNSk7XG5cbiAgICB0aGlzLnRpdGxlT3ZlcmxheS5hZGQoW3RCYWNrZHJvcCwgdFBhbmVsLCB0TGl2ZSwgdFRpdGxlLCB0U3ViLCBzdGFydEJ0biwgY29udHJvbHNUeHQsIHRoaXMudGl0bGVCZXN0VGV4dF0pO1xuICAgIHRoaXMudGl0bGVPdmVybGF5LmJyaW5nVG9Ub3Aoc3RhcnRCdG4pO1xuICAgIHRoaXMudGl0bGVPdmVybGF5LmJyaW5nVG9Ub3AoY29udHJvbHNUeHQpO1xuICAgIHRoaXMudGl0bGVPdmVybGF5LmJyaW5nVG9Ub3AodGhpcy50aXRsZUJlc3RUZXh0KTtcbiAgICAvLyBLZWVwIGRpZmYgYnV0dG9ucyBhYm92ZSBwYW5lbFxuICAgIGZvciAoY29uc3QgZCBvZiB0aGlzLmRpZmZCdXR0b25zKSB7XG4gICAgICB0aGlzLnRpdGxlT3ZlcmxheS5icmluZ1RvVG9wKGQuYmcpO1xuICAgICAgdGhpcy50aXRsZU92ZXJsYXkuYnJpbmdUb1RvcChkLmxhYmVsKTtcbiAgICB9XG4gICAgdGhpcy5yZWZyZXNoRGlmZmljdWx0eUJ1dHRvbnMoKTtcblxuICAgIC8vIDQuIEdhbWUgT3ZlciAvIEJyb2FkY2FzdCBDb21wbGV0ZSBPdmVybGF5XG4gICAgdGhpcy5nYW1lT3Zlck92ZXJsYXkgPSB0aGlzLmFkZC5jb250YWluZXIoMCwgMCkuc2V0RGVwdGgoNTIpLnNldFZpc2libGUoZmFsc2UpO1xuICAgIGNvbnN0IGdvRGltID0gdGhpcy5hZGQucmVjdGFuZ2xlKDAsIDAsIDI2MDAsIDI2MDAsIDB4MTQwNjI4LCAwLjcyKS5zZXRJbnRlcmFjdGl2ZSgpO1xuICAgIGNvbnN0IGdvUGFuZWwgPSB0aGlzLmFkZC5ncmFwaGljcygpO1xuICAgIGdvUGFuZWwuZmlsbFN0eWxlKDB4MWYwYTNkLCAwLjk1KTtcbiAgICBnb1BhbmVsLmZpbGxSb3VuZGVkUmVjdCgtMjUwLCAtMTk1LCA1MDAsIDM5MCwgMjIpO1xuICAgIGdvUGFuZWwubGluZVN0eWxlKDUsIDB4MzhlOGZmLCAxKTtcbiAgICBnb1BhbmVsLnN0cm9rZVJvdW5kZWRSZWN0KC0yNTAsIC0xOTUsIDUwMCwgMzkwLCAyMik7XG5cbiAgICB0aGlzLmdvVGl0bGVUZXh0ID0gdGhpcy5hZGRcbiAgICAgIC50ZXh0KDAsIC0xNDQsICdCUk9BRENBU1QgQ09NUExFVEUhJywge1xuICAgICAgICBmb250RmFtaWx5OiAnQmFuZ2VycycsXG4gICAgICAgIGZvbnRTaXplOiAnNDZweCcsXG4gICAgICAgIGNvbG9yOiAnI2ZmZTY0ZCcsXG4gICAgICAgIHN0cm9rZTogJyNmZjJiODUnLFxuICAgICAgICBzdHJva2VUaGlja25lc3M6IDcsXG4gICAgICB9KVxuICAgICAgLnNldE9yaWdpbigwLjUpO1xuXG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCA1OyBpKyspIHtcbiAgICAgIGNvbnN0IHN0YXIgPSB0aGlzLmFkZC5pbWFnZSgoaSAtIDIpICogNTIsIC04MiwgJ3N0YXJfYmFkZ2UnKS5zZXREaXNwbGF5U2l6ZSg0NCwgNDQpO1xuICAgICAgdGhpcy5nb1N0YXJzLnB1c2goc3Rhcik7XG4gICAgfVxuXG4gICAgdGhpcy5nb1N0YXRzVGV4dCA9IHRoaXMuYWRkXG4gICAgICAudGV4dCgwLCAxMiwgJycsIHtcbiAgICAgICAgZm9udEZhbWlseTogJ0NoYWtyYVBldGNoJyxcbiAgICAgICAgZm9udFNpemU6ICcxOHB4JyxcbiAgICAgICAgY29sb3I6ICcjZmZmZmZmJyxcbiAgICAgICAgYWxpZ246ICdjZW50ZXInLFxuICAgICAgICBsaW5lU3BhY2luZzogOCxcbiAgICAgIH0pXG4gICAgICAuc2V0T3JpZ2luKDAuNSk7XG5cbiAgICBjb25zdCByZXBsYXlCdG4gPSB0aGlzLm1ha2VBY3Rpb25CdXR0b24oLTk1LCAxMzIsIDE3NSwgNTAsICdEQU5DRSBBR0FJTiEnLCAweDVjZmZiMCwgMHgxYTA4MzYsICgpID0+IHtcbiAgICAgIHRoaXMuYXVkaW8ucGxheVNmeCgnd2hpc3RsZScsIDAuNyk7XG4gICAgICB0aGlzLnN0YXJ0V29ya291dCgpO1xuICAgIH0pO1xuICAgIGNvbnN0IG1lbnVCdG4gPSB0aGlzLm1ha2VBY3Rpb25CdXR0b24oOTUsIDEzMiwgMTc1LCA1MCwgJ01BSU4gTUVOVScsIDB4ZmY1ZWJjLCAweGZmZmZmZiwgKCkgPT4ge1xuICAgICAgdGhpcy5hdWRpby5wbGF5U2Z4KCd1aV9jbGljaycsIDAuNik7XG4gICAgICB0aGlzLnNldFNjcmVlbigndGl0bGUnKTtcbiAgICB9KTtcblxuICAgIHRoaXMuZ2FtZU92ZXJPdmVybGF5LmFkZChbZ29EaW0sIGdvUGFuZWwsIHRoaXMuZ29UaXRsZVRleHQsIC4uLnRoaXMuZ29TdGFycywgdGhpcy5nb1N0YXRzVGV4dCwgcmVwbGF5QnRuLCBtZW51QnRuXSk7XG4gIH1cblxuICBwcml2YXRlIG1ha2VBY3Rpb25CdXR0b24oXG4gICAgeDogbnVtYmVyLFxuICAgIHk6IG51bWJlcixcbiAgICB3OiBudW1iZXIsXG4gICAgaDogbnVtYmVyLFxuICAgIHRleHQ6IHN0cmluZyxcbiAgICBmaWxsQ29sb3I6IG51bWJlcixcbiAgICB0ZXh0Q29sb3I6IG51bWJlcixcbiAgICBvbkNsaWNrOiAoKSA9PiB2b2lkXG4gICk6IFBoYXNlci5HYW1lT2JqZWN0cy5Db250YWluZXIge1xuICAgIGNvbnN0IGMgPSB0aGlzLmFkZC5jb250YWluZXIoeCwgeSk7XG4gICAgY29uc3QgcmVjdCA9IHRoaXMuYWRkLnJlY3RhbmdsZSgwLCAwLCB3LCBoLCBmaWxsQ29sb3IsIDEpLnNldFN0cm9rZVN0eWxlKDMuNSwgMHgxYTA4MzYpO1xuICAgIGNvbnN0IGhleCA9ICcjJyArIHRleHRDb2xvci50b1N0cmluZygxNikucGFkU3RhcnQoNiwgJzAnKTtcbiAgICBjb25zdCBsYmwgPSB0aGlzLmFkZFxuICAgICAgLnRleHQoMCwgMCwgdGV4dCwge1xuICAgICAgICBmb250RmFtaWx5OiAnQmFuZ2VycycsXG4gICAgICAgIGZvbnRTaXplOiBoID49IDU0ID8gJzI4cHgnIDogJzIycHgnLFxuICAgICAgICBjb2xvcjogaGV4LFxuICAgICAgICBsZXR0ZXJTcGFjaW5nOiAxLFxuICAgICAgfSlcbiAgICAgIC5zZXRPcmlnaW4oMC41KTtcbiAgICByZWN0LnNldEludGVyYWN0aXZlKHsgdXNlSGFuZEN1cnNvcjogdHJ1ZSB9KTtcbiAgICByZWN0Lm9uKCdwb2ludGVyZG93bicsIG9uQ2xpY2spO1xuICAgIHJlY3Qub24oJ3BvaW50ZXJvdmVyJywgKCkgPT4ge1xuICAgICAgYy5zZXRTY2FsZSgxLjA1KTtcbiAgICB9KTtcbiAgICByZWN0Lm9uKCdwb2ludGVyb3V0JywgKCkgPT4ge1xuICAgICAgYy5zZXRTY2FsZSgxLjApO1xuICAgIH0pO1xuICAgIGMuYWRkKFtyZWN0LCBsYmxdKTtcbiAgICByZXR1cm4gYztcbiAgfVxuXG4gIHByaXZhdGUgcmVmcmVzaERpZmZpY3VsdHlCdXR0b25zKCk6IHZvaWQge1xuICAgIGZvciAoY29uc3QgZCBvZiB0aGlzLmRpZmZCdXR0b25zKSB7XG4gICAgICBjb25zdCBzZWxlY3RlZCA9IGQuaWQgPT09IHRoaXMuZGlmZmljdWx0eTtcbiAgICAgIGNvbnN0IGJ4ID0gZC5sYWJlbC54O1xuICAgICAgY29uc3QgYnkgPSBkLmxhYmVsLnk7XG4gICAgICBkLmJnLmNsZWFyKCk7XG4gICAgICBkLmJnLmZpbGxTdHlsZShzZWxlY3RlZCA/IDB4ZmY1ZWJjIDogMHgyYTEwNGYsIDAuOTUpO1xuICAgICAgZC5iZy5maWxsUm91bmRlZFJlY3QoYnggLSA3NCwgYnkgLSAxOSwgMTQ4LCAzOCwgMTApO1xuICAgICAgZC5iZy5saW5lU3R5bGUoMi41LCBzZWxlY3RlZCA/IDB4ZmZlNjRkIDogMHg2YjQ1YTgsIDEpO1xuICAgICAgZC5iZy5zdHJva2VSb3VuZGVkUmVjdChieCAtIDc0LCBieSAtIDE5LCAxNDgsIDM4LCAxMCk7XG4gICAgICBkLmxhYmVsLnNldENvbG9yKHNlbGVjdGVkID8gJyNmZmU2NGQnIDogJyNkZmQ0ZmYnKTtcbiAgICB9XG4gIH1cblxuICBwcml2YXRlIHJlZnJlc2hUaXRsZUJlc3QoKTogdm9pZCB7XG4gICAgaWYgKHRoaXMudGl0bGVCZXN0VGV4dCkge1xuICAgICAgdGhpcy50aXRsZUJlc3RUZXh0LnNldFRleHQoXG4gICAgICAgIGBCRVNUIEJST0FEQ0FTVDogJHt0aGlzLmJlc3RSZWNvcmQuYmVzdFNjb3JlLnRvTG9jYWxlU3RyaW5nKCl9IFBUUyBcdTIwMjIgJHt0aGlzLmJlc3RSZWNvcmQuYmVzdFN0YXJzLnRvRml4ZWQoMSl9IFNUQVJTYFxuICAgICAgKTtcbiAgICB9XG4gIH1cblxuICBwcml2YXRlIGJpbmRJbnB1dHMoKTogdm9pZCB7XG4gICAgdGhpcy5rZXlkb3duSGFuZGxlciA9IChlOiBLZXlib2FyZEV2ZW50KSA9PiB7XG4gICAgICBjb25zdCBjb2RlID0gZS5jb2RlO1xuICAgICAgY29uc3Qga2V5ID0gZS5rZXk7XG5cbiAgICAgIC8vIFVubG9jayBhdWRpbyBvbiBmaXJzdCBrZXkgZ2VzdHVyZVxuICAgICAgdGhpcy5hdWRpby51bmxvY2soKTtcblxuICAgICAgaWYgKHRoaXMuc2NyZWVuID09PSAndGl0bGUnKSB7XG4gICAgICAgIGlmIChjb2RlID09PSAnRW50ZXInIHx8IGNvZGUgPT09ICdTcGFjZScpIHtcbiAgICAgICAgICBlLnByZXZlbnREZWZhdWx0KCk7XG4gICAgICAgICAgdGhpcy5hdWRpby5wbGF5U2Z4KCd3aGlzdGxlJywgMC43KTtcbiAgICAgICAgICB0aGlzLnN0YXJ0V29ya291dCgpO1xuICAgICAgICB9XG4gICAgICAgIHJldHVybjtcbiAgICAgIH1cblxuICAgICAgaWYgKHRoaXMuc2NyZWVuID09PSAnZ2FtZW92ZXInKSB7XG4gICAgICAgIGlmIChjb2RlID09PSAnRW50ZXInIHx8IGNvZGUgPT09ICdTcGFjZScpIHtcbiAgICAgICAgICBlLnByZXZlbnREZWZhdWx0KCk7XG4gICAgICAgICAgdGhpcy5hdWRpby5wbGF5U2Z4KCd3aGlzdGxlJywgMC43KTtcbiAgICAgICAgICB0aGlzLnN0YXJ0V29ya291dCgpO1xuICAgICAgICB9XG4gICAgICAgIHJldHVybjtcbiAgICAgIH1cblxuICAgICAgLy8gUGxheWluZyBzY3JlZW4gc2hvcnRjdXRzXG4gICAgICBpZiAoY29kZSA9PT0gJ0VzY2FwZScgfHwgY29kZSA9PT0gJ0tleVAnKSB7XG4gICAgICAgIGUucHJldmVudERlZmF1bHQoKTtcbiAgICAgICAgaWYgKHRoaXMucGF1c2VkKSB0aGlzLnJlc3VtZUdhbWUoKTtcbiAgICAgICAgZWxzZSB0aGlzLnBhdXNlR2FtZSgpO1xuICAgICAgICByZXR1cm47XG4gICAgICB9XG4gICAgICBpZiAoY29kZSA9PT0gJ0tleU0nKSB7XG4gICAgICAgIGNvbnN0IG11dGVkID0gdGhpcy5hdWRpby50b2dnbGVNdXRlKCk7XG4gICAgICAgIHRoaXMubXV0ZUJ0blRleHQuc2V0VGV4dChtdXRlZCA/ICdTT1VORDogT0ZGJyA6ICdTT1VORDogT04nKTtcbiAgICAgICAgcmV0dXJuO1xuICAgICAgfVxuXG4gICAgICBpZiAodGhpcy5wYXVzZWQgfHwgdGhpcy5yZXdpbmRpbmdUaW1lciA+IDApIHJldHVybjtcblxuICAgICAgbGV0IGxhbmU6IExhbmVJbmRleCB8IG51bGwgPSBudWxsO1xuICAgICAgaWYgKGNvZGUgPT09ICdBcnJvd0xlZnQnIHx8IGNvZGUgPT09ICdLZXlBJyB8fCBrZXkgPT09ICdBcnJvd0xlZnQnKSBsYW5lID0gMDtcbiAgICAgIGVsc2UgaWYgKGNvZGUgPT09ICdBcnJvd0Rvd24nIHx8IGNvZGUgPT09ICdLZXlTJyB8fCBrZXkgPT09ICdBcnJvd0Rvd24nKSBsYW5lID0gMTtcbiAgICAgIGVsc2UgaWYgKGNvZGUgPT09ICdBcnJvd1VwJyB8fCBjb2RlID09PSAnS2V5VycgfHwga2V5ID09PSAnQXJyb3dVcCcpIGxhbmUgPSAyO1xuICAgICAgZWxzZSBpZiAoY29kZSA9PT0gJ0Fycm93UmlnaHQnIHx8IGNvZGUgPT09ICdLZXlEJyB8fCBrZXkgPT09ICdBcnJvd1JpZ2h0JykgbGFuZSA9IDM7XG5cbiAgICAgIGlmIChsYW5lICE9PSBudWxsKSB7XG4gICAgICAgIGUucHJldmVudERlZmF1bHQoKTtcbiAgICAgICAgaWYgKCFlLnJlcGVhdCkge1xuICAgICAgICAgIHRoaXMuaGFuZGxlTGFuZUlucHV0KGxhbmUpO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgfTtcbiAgICB3aW5kb3cuYWRkRXZlbnRMaXN0ZW5lcigna2V5ZG93bicsIHRoaXMua2V5ZG93bkhhbmRsZXIpO1xuICB9XG5cbiAgcHJpdmF0ZSBzZXRTY3JlZW4obmV4dDogR2FtZVNjcmVlbik6IHZvaWQge1xuICAgIHRoaXMuc2NyZWVuID0gbmV4dDtcbiAgICB0aGlzLnRpdGxlT3ZlcmxheS5zZXRWaXNpYmxlKG5leHQgPT09ICd0aXRsZScpO1xuICAgIHRoaXMuZ2FtZU92ZXJPdmVybGF5LnNldFZpc2libGUobmV4dCA9PT0gJ2dhbWVvdmVyJyk7XG4gICAgdGhpcy5oaWdod2F5Q29udGFpbmVyLnNldFZpc2libGUobmV4dCA9PT0gJ3BsYXlpbmcnKTtcbiAgICB0aGlzLnBhdXNlQnRuLnNldFZpc2libGUobmV4dCA9PT0gJ3BsYXlpbmcnKTtcbiAgICB0aGlzLnByb2dyZXNzQmFyQmcuc2V0VmlzaWJsZShuZXh0ID09PSAncGxheWluZycpO1xuICAgIHRoaXMucHJvZ3Jlc3NCYXJGaWxsLnNldFZpc2libGUobmV4dCA9PT0gJ3BsYXlpbmcnKTtcblxuICAgIGNvbnN0IHNob3dHYW1lcGxheUh1ZCA9IG5leHQgPT09ICdwbGF5aW5nJztcbiAgICB0aGlzLnNlY3Rpb25CYWRnZVRleHQuc2V0VmlzaWJsZShzaG93R2FtZXBsYXlIdWQpO1xuICAgIHRoaXMuc2NvcmVUZXh0LnNldFZpc2libGUoc2hvd0dhbWVwbGF5SHVkKTtcbiAgICB0aGlzLmNvbWJvVGV4dC5zZXRWaXNpYmxlKHNob3dHYW1lcGxheUh1ZCk7XG4gICAgdGhpcy5zdGFyQmFyQmcuc2V0VmlzaWJsZShzaG93R2FtZXBsYXlIdWQpO1xuICAgIHRoaXMuc3RhckJhckZpbGwuc2V0VmlzaWJsZShzaG93R2FtZXBsYXlIdWQpO1xuICAgIGZvciAoY29uc3QgcyBvZiB0aGlzLnN0YXJJY29ucykge1xuICAgICAgcy5zZXRWaXNpYmxlKHNob3dHYW1lcGxheUh1ZCk7XG4gICAgfVxuXG4gICAgaWYgKG5leHQgPT09ICd0aXRsZScpIHtcbiAgICAgIHRoaXMuYXVkaW8uc3RvcFNlcXVlbmNlcigpO1xuICAgICAgc2V0VG91Y2hDb250cm9scyhmYWxzZSk7XG4gICAgICB0aGlzLnJpdmFsQWN0aXZlID0gZmFsc2U7XG4gICAgICB0aGlzLnJpdmFsU3ByaXRlLnNldFZpc2libGUoZmFsc2UpO1xuICAgICAgdGhpcy5yaXZhbEF1cmEuc2V0VmlzaWJsZShmYWxzZSk7XG4gICAgICB0aGlzLnJpdmFsVGFnLnNldFZpc2libGUoZmFsc2UpO1xuICAgICAgdGhpcy5wZXBDb250YWluZXIuc2V0QWxwaGEoMCk7XG4gICAgICB0aGlzLnJld2luZEJhbm5lci5zZXRWaXNpYmxlKGZhbHNlKTtcbiAgICAgIHRoaXMucGF1c2VPdmVybGF5LnNldFZpc2libGUoZmFsc2UpO1xuICAgIH0gZWxzZSBpZiAobmV4dCA9PT0gJ3BsYXlpbmcnKSB7XG4gICAgICBzZXRUb3VjaENvbnRyb2xzKHRydWUpO1xuICAgICAgdGhpcy5wYXVzZU92ZXJsYXkuc2V0VmlzaWJsZShmYWxzZSk7XG4gICAgfSBlbHNlIGlmIChuZXh0ID09PSAnZ2FtZW92ZXInKSB7XG4gICAgICB0aGlzLmF1ZGlvLnN0b3BTZXF1ZW5jZXIoKTtcbiAgICAgIHNldFRvdWNoQ29udHJvbHMoZmFsc2UpO1xuICAgICAgdGhpcy5yaXZhbEFjdGl2ZSA9IGZhbHNlO1xuICAgICAgdGhpcy5yaXZhbFNwcml0ZS5zZXRWaXNpYmxlKGZhbHNlKTtcbiAgICAgIHRoaXMucml2YWxBdXJhLnNldFZpc2libGUoZmFsc2UpO1xuICAgICAgdGhpcy5yaXZhbFRhZy5zZXRWaXNpYmxlKGZhbHNlKTtcbiAgICAgIHRoaXMucGF1c2VPdmVybGF5LnNldFZpc2libGUoZmFsc2UpO1xuICAgIH1cbiAgfVxuXG4gIHB1YmxpYyBzdGFydFdvcmtvdXQoKTogdm9pZCB7XG4gICAgdGhpcy5jbGVhckFjdGl2ZU5vdGVTcHJpdGVzKCk7XG4gICAgdGhpcy5yb3V0aW5lID0gZ2VuZXJhdGVSb3V0aW5lKHRoaXMuZGlmZmljdWx0eSk7XG4gICAgdGhpcy5zY29yZSA9IDA7XG4gICAgdGhpcy5jb21ibyA9IDA7XG4gICAgdGhpcy5tYXhDb21ibyA9IDA7XG4gICAgdGhpcy5oaXRzID0gMDtcbiAgICB0aGlzLm1pc3NlcyA9IDA7XG4gICAgdGhpcy5wZXJmZWN0cyA9IDA7XG4gICAgdGhpcy5zdGFycyA9IDMuMDtcbiAgICB0aGlzLnJlc3RhcnRzID0gMDtcbiAgICB0aGlzLnNvbmdUaW1lU2VjID0gLXRoaXMubGVhZEluU2VjO1xuICAgIHRoaXMucGF1c2VkID0gZmFsc2U7XG4gICAgdGhpcy5yZXdpbmRpbmdUaW1lciA9IDA7XG4gICAgdGhpcy5jdXJyZW50U2VjdGlvbklkeCA9IC0xO1xuICAgIHRoaXMucml2YWxBY3RpdmUgPSBmYWxzZTtcbiAgICB0aGlzLnJpdmFsQ2hhbGxlbmdlSGl0cyA9IDA7XG4gICAgdGhpcy5yaXZhbENoYWxsZW5nZU1pc3NlcyA9IDA7XG4gICAgdGhpcy5yaXZhbENoYWxsZW5nZXNXb24gPSAwO1xuICAgIHRoaXMuY3VycmVudFBvc2UgPSAnaWRsZSc7XG4gICAgdGhpcy5wb3NlSG9sZFRpbWVyID0gMDtcbiAgICB0aGlzLmxhc3RCZWF0SW50ID0gLTE7XG4gICAgdGhpcy5qdWRnbWVudFRleHQuc2V0QWxwaGEoMCk7XG4gICAgdGhpcy5yZXdpbmRCYW5uZXIuc2V0VmlzaWJsZShmYWxzZSk7XG5cbiAgICB0aGlzLnNldFNjcmVlbigncGxheWluZycpO1xuICAgIHRoaXMuYXVkaW8uc3RhcnRTZXF1ZW5jZXIodGhpcy5yb3V0aW5lLmJhc2VCcG0pO1xuICAgIHRoaXMudXBkYXRlSHVkKCk7XG4gICAgdGhpcy5zaG93UGVwVGFsaygnTEVUXFwnUyBHTywgU1FVQUQhIEtORUVTIEhJR0gsIEhJVCBUSE9TRSBBUlJPV1MhJywgMHg1Y2ZmYjAsIDMuNik7XG4gIH1cblxuICBwcml2YXRlIHRyaWdnZXJFYXJseVJlc3RhcnQoKTogdm9pZCB7XG4gICAgdGhpcy5yZXN0YXJ0cysrO1xuICAgIHRoaXMucmV3aW5kaW5nVGltZXIgPSAxLjU1O1xuICAgIHRoaXMuY29tYm8gPSAwO1xuICAgIHRoaXMucml2YWxBY3RpdmUgPSBmYWxzZTtcbiAgICB0aGlzLnJpdmFsU3ByaXRlLnNldFZpc2libGUoZmFsc2UpO1xuICAgIHRoaXMucml2YWxBdXJhLnNldFZpc2libGUoZmFsc2UpO1xuICAgIHRoaXMucml2YWxUYWcuc2V0VmlzaWJsZShmYWxzZSk7XG4gICAgdGhpcy5hdWRpby5zZXRQYXVzZWQodHJ1ZSk7XG4gICAgdGhpcy5hdWRpby5wbGF5U2Z4KCd3aGlzdGxlJywgMC44NSk7XG4gICAgdGhpcy5yZXdpbmRCYW5uZXIuc2V0VmlzaWJsZSh0cnVlKTtcbiAgICB0aGlzLnJld2luZEJhbm5lci5zZXRTY2FsZSgwLjg1KTtcbiAgICB0aGlzLnR3ZWVucy5hZGQoe1xuICAgICAgdGFyZ2V0czogdGhpcy5yZXdpbmRCYW5uZXIsXG4gICAgICBzY2FsZVg6IDEsXG4gICAgICBzY2FsZVk6IDEsXG4gICAgICBkdXJhdGlvbjogMjIwLFxuICAgICAgZWFzZTogJ0JhY2suZWFzZU91dCcsXG4gICAgfSk7XG4gICAgdGhpcy5zaG93UGVwVGFsaygnQ1VUISBSRVdJTkQgVEhFIFRBUEUhIFRBS0UgSVQgRlJPTSBUSEUgVE9QIScsIDB4ZmZlNjRkLCAyLjgpO1xuICB9XG5cbiAgcHJpdmF0ZSBjb21wbGV0ZUVhcmx5UmVzdGFydCgpOiB2b2lkIHtcbiAgICB0aGlzLnJld2luZEJhbm5lci5zZXRWaXNpYmxlKGZhbHNlKTtcbiAgICB0aGlzLmNsZWFyQWN0aXZlTm90ZVNwcml0ZXMoKTtcbiAgICBmb3IgKGNvbnN0IG4gb2YgdGhpcy5yb3V0aW5lLm5vdGVzKSB7XG4gICAgICBuLmhpdCA9IGZhbHNlO1xuICAgICAgbi5taXNzZWQgPSBmYWxzZTtcbiAgICB9XG4gICAgdGhpcy5zdGFycyA9IDMuMDtcbiAgICB0aGlzLnNvbmdUaW1lU2VjID0gLXRoaXMubGVhZEluU2VjO1xuICAgIHRoaXMuY3VycmVudFNlY3Rpb25JZHggPSAtMTtcbiAgICB0aGlzLmxhc3RCZWF0SW50ID0gLTE7XG4gICAgdGhpcy5hdWRpby5zdGFydFNlcXVlbmNlcih0aGlzLnJvdXRpbmUuYmFzZUJwbSk7XG4gICAgdGhpcy51cGRhdGVIdWQoKTtcbiAgfVxuXG4gIHB1YmxpYyBwYXVzZUdhbWUoKTogdm9pZCB7XG4gICAgaWYgKHRoaXMuc2NyZWVuICE9PSAncGxheWluZycgfHwgdGhpcy5wYXVzZWQpIHJldHVybjtcbiAgICB0aGlzLnBhdXNlZCA9IHRydWU7XG4gICAgdGhpcy5hdWRpby5zZXRQYXVzZWQodHJ1ZSk7XG4gICAgdGhpcy5wYXVzZU92ZXJsYXkuc2V0VmlzaWJsZSh0cnVlKTtcbiAgICB0aGlzLnBhdXNlQnRuVGV4dC5zZXRUZXh0KCdSRVNVTUUnKTtcbiAgfVxuXG4gIHB1YmxpYyByZXN1bWVHYW1lKCk6IHZvaWQge1xuICAgIGlmICh0aGlzLnNjcmVlbiAhPT0gJ3BsYXlpbmcnIHx8ICF0aGlzLnBhdXNlZCkgcmV0dXJuO1xuICAgIHRoaXMucGF1c2VkID0gZmFsc2U7XG4gICAgdGhpcy5hdWRpby5zZXRQYXVzZWQoZmFsc2UpO1xuICAgIHRoaXMucGF1c2VPdmVybGF5LnNldFZpc2libGUoZmFsc2UpO1xuICAgIHRoaXMucGF1c2VCdG5UZXh0LnNldFRleHQoJ1BBVVNFJyk7XG4gIH1cblxuICBwcml2YXRlIGNsZWFyQWN0aXZlTm90ZVNwcml0ZXMoKTogdm9pZCB7XG4gICAgZm9yIChjb25zdCBpdGVtIG9mIHRoaXMuYWN0aXZlTm90ZXMudmFsdWVzKCkpIHtcbiAgICAgIGl0ZW0uc3ByaXRlLmRlc3Ryb3koKTtcbiAgICAgIGlmIChpdGVtLmhhbG8pIGl0ZW0uaGFsby5kZXN0cm95KCk7XG4gICAgfVxuICAgIHRoaXMuYWN0aXZlTm90ZXMuY2xlYXIoKTtcbiAgfVxuXG4gIHByaXZhdGUgaGFuZGxlTGFuZUlucHV0KGxhbmU6IExhbmVJbmRleCk6IHZvaWQge1xuICAgIHRoaXMubGFzdExhbmUgPSBsYW5lO1xuXG4gICAgLy8gUHVsc2UgcmVjZXB0b3IgcmluZyBpbW1lZGlhdGVseSBmb3IgY3Jpc3AgdGFjdGlsZSBmZWVkYmFja1xuICAgIGNvbnN0IHJpbmcgPSB0aGlzLnJlY2VwdG9yUmluZ3NbbGFuZV07XG4gICAgY29uc3QgcmVjID0gdGhpcy5yZWNlcHRvclNwcml0ZXNbbGFuZV07XG4gICAgcmluZy5zZXRTY2FsZSgxLjI1KTtcbiAgICByZWMuc2V0QWxwaGEoMS4wKTtcbiAgICB0aGlzLnR3ZWVucy5hZGQoe1xuICAgICAgdGFyZ2V0czogcmluZyxcbiAgICAgIHNjYWxlWDogMSxcbiAgICAgIHNjYWxlWTogMSxcbiAgICAgIGR1cmF0aW9uOiAxMzAsXG4gICAgICBlYXNlOiAnUXVhZC5lYXNlT3V0JyxcbiAgICB9KTtcbiAgICB0aGlzLnR3ZWVucy5hZGQoe1xuICAgICAgdGFyZ2V0czogcmVjLFxuICAgICAgYWxwaGE6IDAuNDUsXG4gICAgICBkdXJhdGlvbjogMTYwLFxuICAgIH0pO1xuXG4gICAgLy8gU25hcCBDb2FjaCBTdW5ueSBpbnRvIGNvcnJlc3BvbmRpbmcgYWVyb2JpY3MgcG9zZSFcbiAgICB0aGlzLmFwcGx5SW5zdHJ1Y3RvclBvc2UobGFuZSk7XG5cbiAgICAvLyBGaW5kIGNsb3Nlc3QgdW5oaXQgbm90ZSBpbiB0aGlzIGxhbmUgd2l0aGluIHRpbWluZyB3aW5kb3dcbiAgICBjb25zdCBtYXhXaW5kb3cgPSAwLjE5O1xuICAgIGxldCBiZXN0Tm90ZTogQ2hhcnROb3RlIHwgbnVsbCA9IG51bGw7XG4gICAgbGV0IGJlc3RBYnNEdCA9IEluZmluaXR5O1xuXG4gICAgZm9yIChjb25zdCBub3RlIG9mIHRoaXMucm91dGluZS5ub3Rlcykge1xuICAgICAgaWYgKG5vdGUuaGl0IHx8IG5vdGUubWlzc2VkIHx8IG5vdGUubGFuZSAhPT0gbGFuZSkgY29udGludWU7XG4gICAgICBjb25zdCBkdCA9IG5vdGUudGltZVNlYyAtIHRoaXMuc29uZ1RpbWVTZWM7XG4gICAgICBjb25zdCBhYnNEdCA9IE1hdGguYWJzKGR0KTtcbiAgICAgIGlmIChhYnNEdCA8PSBtYXhXaW5kb3cgJiYgYWJzRHQgPCBiZXN0QWJzRHQpIHtcbiAgICAgICAgYmVzdEFic0R0ID0gYWJzRHQ7XG4gICAgICAgIGJlc3ROb3RlID0gbm90ZTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICBpZiAoIWJlc3ROb3RlKSByZXR1cm47XG5cbiAgICBiZXN0Tm90ZS5oaXQgPSB0cnVlO1xuICAgIGNvbnN0IGFjdGl2ZSA9IHRoaXMuYWN0aXZlTm90ZXMuZ2V0KGJlc3ROb3RlLmlkKTtcbiAgICBpZiAoYWN0aXZlKSB7XG4gICAgICBhY3RpdmUuc3ByaXRlLmRlc3Ryb3koKTtcbiAgICAgIGlmIChhY3RpdmUuaGFsbykgYWN0aXZlLmhhbG8uZGVzdHJveSgpO1xuICAgICAgdGhpcy5hY3RpdmVOb3Rlcy5kZWxldGUoYmVzdE5vdGUuaWQpO1xuICAgIH1cblxuICAgIGxldCBqdWRnbWVudDogSnVkZ21lbnRLaW5kID0gJ0dPT0QnO1xuICAgIGxldCBiYXNlUHRzID0gMTAwO1xuICAgIGxldCBzdGFyR2FpbiA9IDAuMDU7XG4gICAgaWYgKGJlc3RBYnNEdCA8PSAwLjA3KSB7XG4gICAgICBqdWRnbWVudCA9ICdQRVJGRUNUJztcbiAgICAgIGJhc2VQdHMgPSAzMDA7XG4gICAgICBzdGFyR2FpbiA9IDAuMTY7XG4gICAgICB0aGlzLnBlcmZlY3RzKys7XG4gICAgICB0aGlzLmF1ZGlvLnBsYXlTZngoJ3BlcmZlY3QnLCAwLjY1KTtcbiAgICB9IGVsc2UgaWYgKGJlc3RBYnNEdCA8PSAwLjEyNSkge1xuICAgICAganVkZ21lbnQgPSAnR1JFQVQnO1xuICAgICAgYmFzZVB0cyA9IDIwMDtcbiAgICAgIHN0YXJHYWluID0gMC4xO1xuICAgICAgdGhpcy5hdWRpby5wbGF5U2Z4KCdncmVhdCcsIDAuNik7XG4gICAgfSBlbHNlIHtcbiAgICAgIGp1ZGdtZW50ID0gJ0dPT0QnO1xuICAgICAgYmFzZVB0cyA9IDEwMDtcbiAgICAgIHN0YXJHYWluID0gMC4wNDtcbiAgICAgIHRoaXMuYXVkaW8ucGxheVNmeCgnZ3JlYXQnLCAwLjQ1KTtcbiAgICB9XG5cbiAgICB0aGlzLmhpdHMrKztcbiAgICB0aGlzLmNvbWJvKys7XG4gICAgaWYgKHRoaXMuY29tYm8gPiB0aGlzLm1heENvbWJvKSB0aGlzLm1heENvbWJvID0gdGhpcy5jb21ibztcbiAgICBpZiAodGhpcy5yaXZhbEFjdGl2ZSkgdGhpcy5yaXZhbENoYWxsZW5nZUhpdHMrKztcblxuICAgIGNvbnN0IG11bHRpcGxpZXIgPSAxICsgTWF0aC5taW4oMywgTWF0aC5mbG9vcih0aGlzLmNvbWJvIC8gMTApKSAqIDAuNSArICh0aGlzLnJpdmFsQWN0aXZlID8gMC41IDogMCk7XG4gICAgdGhpcy5zY29yZSArPSBNYXRoLnJvdW5kKGJhc2VQdHMgKiBtdWx0aXBsaWVyKTtcbiAgICB0aGlzLnN0YXJzID0gTWF0aC5taW4oNS4wLCB0aGlzLnN0YXJzICsgc3RhckdhaW4pO1xuXG4gICAgdGhpcy5zcGF3bkhpdEJ1cnN0KHRoaXMubGFuZUNlbnRlcnNYW2xhbmVdLCB0aGlzLnJlY2VwdG9yWSwgTEFORVNbbGFuZV0uY29sb3IpO1xuICAgIHRoaXMuc2hvd0p1ZGdtZW50KGp1ZGdtZW50KTtcblxuICAgIC8vIFRyaWdnZXIgaHlwZSB0eXBvZ3JhcGh5IHdvcmRzIG9uIHN0YWdlXG4gICAgaWYgKGp1ZGdtZW50ID09PSAnUEVSRkVDVCcgfHwgdGhpcy5jb21ibyAlIDggPT09IDApIHtcbiAgICAgIGNvbnN0IHBvb2wgPSBqdWRnbWVudCA9PT0gJ1BFUkZFQ1QnID8gSFlQRV9XT1JEU19QRVJGRUNUIDogSFlQRV9XT1JEU19HUkVBVDtcbiAgICAgIGNvbnN0IHdvcmQgPSBwb29sWyh0aGlzLmhpdHMgKyB0aGlzLmNvbWJvKSAlIHBvb2wubGVuZ3RoXTtcbiAgICAgIHRoaXMuc3Bhd25IeXBlUG9wdXAod29yZCwgTEFORVNbbGFuZV0uaGV4KTtcbiAgICB9IGVsc2UgaWYgKHRoaXMuY29tYm8gPiAwICYmIHRoaXMuY29tYm8gJSA1ID09PSAwKSB7XG4gICAgICBjb25zdCB3b3JkID0gSFlQRV9XT1JEU19HT09EW3RoaXMuaGl0cyAlIEhZUEVfV09SRFNfR09PRC5sZW5ndGhdO1xuICAgICAgdGhpcy5zcGF3bkh5cGVQb3B1cCh3b3JkLCAnIzVjZmZiMCcpO1xuICAgIH1cblxuICAgIC8vIFNhcmdlIEZsZXggcGVwIHRhbGtzIGF0IGNvbWJvIG1pbGVzdG9uZXNcbiAgICBpZiAodGhpcy5jb21ibyA+IDAgJiYgdGhpcy5jb21ibyAlIDE1ID09PSAwICYmIHRoaXMucGVwQ29vbGRvd24gPD0gMCkge1xuICAgICAgY29uc3QgbGluZSA9IFBFUF9DT01CT19MSU5FU1sodGhpcy5jb21ibyAvIDE1KSAlIFBFUF9DT01CT19MSU5FUy5sZW5ndGggfCAwXTtcbiAgICAgIHRoaXMuc2hvd1BlcFRhbGsobGluZSwgMHgzOGU4ZmYsIDMuMCk7XG4gICAgfVxuXG4gICAgdGhpcy51cGRhdGVIdWQoKTtcbiAgfVxuXG4gIHByaXZhdGUgYXBwbHlJbnN0cnVjdG9yUG9zZShsYW5lOiBMYW5lSW5kZXgpOiB2b2lkIHtcbiAgICBjb25zdCBwb3NlTWFwOiBSZWNvcmQ8TGFuZUluZGV4LCB7IGtleTogc3RyaW5nOyBuYW1lOiBzdHJpbmcgfT4gPSB7XG4gICAgICAwOiB7IGtleTogJ3Bvc2VfbGVmdCcsIG5hbWU6ICdsZWZ0JyB9LFxuICAgICAgMTogeyBrZXk6ICdwb3NlX2Rvd24nLCBuYW1lOiAnZG93bicgfSxcbiAgICAgIDI6IHsga2V5OiAncG9zZV91cCcsIG5hbWU6ICd1cCcgfSxcbiAgICAgIDM6IHsga2V5OiAncG9zZV9yaWdodCcsIG5hbWU6ICdyaWdodCcgfSxcbiAgICB9O1xuICAgIGNvbnN0IGluZm8gPSBwb3NlTWFwW2xhbmVdO1xuICAgIHRoaXMuY3VycmVudFBvc2UgPSBpbmZvLm5hbWU7XG4gICAgdGhpcy5wb3NlSG9sZFRpbWVyID0gMC4yODtcbiAgICB0aGlzLmxlYWRTcHJpdGUuc3RvcCgpO1xuICAgIHRoaXMubGVhZFNwcml0ZS5zZXRUZXh0dXJlKGluZm8ua2V5KTtcbiAgICB0aGlzLmxlYWRTcHJpdGUuc2V0U2NhbGUodGhpcy5sZWFkQmFzZVNjYWxlICogMS4xMik7XG4gICAgdGhpcy50d2VlbnMuYWRkKHtcbiAgICAgIHRhcmdldHM6IHRoaXMubGVhZFNwcml0ZSxcbiAgICAgIHNjYWxlWDogdGhpcy5sZWFkQmFzZVNjYWxlLFxuICAgICAgc2NhbGVZOiB0aGlzLmxlYWRCYXNlU2NhbGUsXG4gICAgICBkdXJhdGlvbjogMTQwLFxuICAgICAgZWFzZTogJ0JhY2suZWFzZU91dCcsXG4gICAgfSk7XG4gIH1cblxuICBwcml2YXRlIHNwYXduSGl0QnVyc3QoeDogbnVtYmVyLCB5OiBudW1iZXIsIGNvbG9yOiBudW1iZXIpOiB2b2lkIHtcbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IDg7IGkrKykge1xuICAgICAgY29uc3QgYW5nbGUgPSAoTWF0aC5QSSAqIDIgKiBpKSAvIDg7XG4gICAgICBjb25zdCBkb3QgPSB0aGlzLmFkZC5jaXJjbGUoeCwgeSwgNywgY29sb3IsIDAuOTUpLnNldERlcHRoKDIyKTtcbiAgICAgIHRoaXMudHdlZW5zLmFkZCh7XG4gICAgICAgIHRhcmdldHM6IGRvdCxcbiAgICAgICAgeDogeCArIE1hdGguY29zKGFuZ2xlKSAqIDQ4LFxuICAgICAgICB5OiB5ICsgTWF0aC5zaW4oYW5nbGUpICogNDgsXG4gICAgICAgIHNjYWxlOiAwLjIsXG4gICAgICAgIGFscGhhOiAwLFxuICAgICAgICBkdXJhdGlvbjogMjgwLFxuICAgICAgICBlYXNlOiAnUXVhZC5lYXNlT3V0JyxcbiAgICAgICAgb25Db21wbGV0ZTogKCkgPT4gZG90LmRlc3Ryb3koKSxcbiAgICAgIH0pO1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgc2hvd0p1ZGdtZW50KGtpbmQ6IEp1ZGdtZW50S2luZCk6IHZvaWQge1xuICAgIGNvbnN0IGNvbG9yTWFwOiBSZWNvcmQ8SnVkZ21lbnRLaW5kLCBzdHJpbmc+ID0ge1xuICAgICAgUEVSRkVDVDogJyNmZmU2NGQnLFxuICAgICAgR1JFQVQ6ICcjMzhlOGZmJyxcbiAgICAgIEdPT0Q6ICcjNWNmZmIwJyxcbiAgICAgIE1JU1M6ICcjZmY0ZDZkJyxcbiAgICB9O1xuICAgIHRoaXMuanVkZ21lbnRUZXh0LnNldFRleHQoa2luZCA9PT0gJ01JU1MnID8gJ01JU1MhJyA6IGAke2tpbmR9IWApO1xuICAgIHRoaXMuanVkZ21lbnRUZXh0LnNldENvbG9yKGNvbG9yTWFwW2tpbmRdKTtcbiAgICB0aGlzLmp1ZGdtZW50VGV4dC5zZXRBbHBoYSgxKTtcbiAgICB0aGlzLmp1ZGdtZW50VGV4dC5zZXRTY2FsZSgxLjI1KTtcbiAgICB0aGlzLmp1ZGdtZW50VGltZXIgPSAwLjU1O1xuICAgIHRoaXMudHdlZW5zLmFkZCh7XG4gICAgICB0YXJnZXRzOiB0aGlzLmp1ZGdtZW50VGV4dCxcbiAgICAgIHNjYWxlWDogMS4wLFxuICAgICAgc2NhbGVZOiAxLjAsXG4gICAgICBkdXJhdGlvbjogMTMwLFxuICAgICAgZWFzZTogJ0JhY2suZWFzZU91dCcsXG4gICAgfSk7XG4gIH1cblxuICBwcml2YXRlIHNwYXduSHlwZVBvcHVwKHdvcmQ6IHN0cmluZywgY29sb3JIZXg6IHN0cmluZyk6IHZvaWQge1xuICAgIGNvbnN0IHggPSB0aGlzLnN0YWdlQ2VudGVyWCArIFBoYXNlci5NYXRoLkJldHdlZW4oLTkwLCA5MCk7XG4gICAgY29uc3QgeSA9IHRoaXMuc3RhZ2VDZW50ZXJZIC0gODUgKyBQaGFzZXIuTWF0aC5CZXR3ZWVuKC0zMCwgMjApO1xuICAgIGNvbnN0IHR4dCA9IHRoaXMuYWRkXG4gICAgICAudGV4dCh4LCB5LCB3b3JkLCB7XG4gICAgICAgIGZvbnRGYW1pbHk6ICdCYW5nZXJzJyxcbiAgICAgICAgZm9udFNpemU6ICc0MHB4JyxcbiAgICAgICAgY29sb3I6IGNvbG9ySGV4LFxuICAgICAgICBzdHJva2U6ICcjMjYwODQ1JyxcbiAgICAgICAgc3Ryb2tlVGhpY2tuZXNzOiA4LFxuICAgICAgfSlcbiAgICAgIC5zZXRPcmlnaW4oMC41KVxuICAgICAgLnNldERlcHRoKDI1KVxuICAgICAgLnNldEFuZ2xlKFBoYXNlci5NYXRoLkJldHdlZW4oLTgsIDgpKVxuICAgICAgLnNldFNjYWxlKDAuNCk7XG5cbiAgICB0aGlzLnR3ZWVucy5hZGQoe1xuICAgICAgdGFyZ2V0czogdHh0LFxuICAgICAgc2NhbGVYOiAxLjE1LFxuICAgICAgc2NhbGVZOiAxLjE1LFxuICAgICAgZHVyYXRpb246IDE0MCxcbiAgICAgIGVhc2U6ICdCYWNrLmVhc2VPdXQnLFxuICAgIH0pO1xuXG4gICAgdGhpcy5wb3B1cHMucHVzaCh7IHRleHQ6IHR4dCwgdnk6IC01OCwgbGlmZTogMC44NSwgbWF4TGlmZTogMC44NSB9KTtcbiAgfVxuXG4gIHByaXZhdGUgc2hvd1BlcFRhbGsobWVzc2FnZTogc3RyaW5nLCBib3JkZXJDb2xvcjogbnVtYmVyLCBkdXJhdGlvbiA9IDMuMik6IHZvaWQge1xuICAgIHRoaXMuZHJhd1BlcEJnKGJvcmRlckNvbG9yKTtcbiAgICB0aGlzLnBlcFNwZWVjaFRleHQuc2V0VGV4dChtZXNzYWdlKTtcbiAgICB0aGlzLnBlcENvbnRhaW5lci5zZXRBbHBoYSgxKTtcbiAgICB0aGlzLnBlcFRpbWVyID0gZHVyYXRpb247XG4gICAgdGhpcy5wZXBDb29sZG93biA9IDIuMDtcbiAgICB0aGlzLnBlcENvbnRhaW5lci5zZXRTY2FsZSgwLjkyKTtcbiAgICB0aGlzLnR3ZWVucy5hZGQoe1xuICAgICAgdGFyZ2V0czogdGhpcy5wZXBDb250YWluZXIsXG4gICAgICBzY2FsZVg6IDEsXG4gICAgICBzY2FsZVk6IDEsXG4gICAgICBkdXJhdGlvbjogMTgwLFxuICAgICAgZWFzZTogJ0JhY2suZWFzZU91dCcsXG4gICAgfSk7XG4gIH1cblxuICBwdWJsaWMgdXBkYXRlKF90aW1lOiBudW1iZXIsIGRlbHRhTXM6IG51bWJlcik6IHZvaWQge1xuICAgIGNvbnN0IGR0ID0gTWF0aC5taW4oMC4wNSwgZGVsdGFNcyAvIDEwMDApO1xuICAgIHRoaXMucG9sbEhhcmR3YXJlR2FtZXBhZCgpO1xuICAgIHRoaXMuc3RlcFNpbXVsYXRpb24oZHQpO1xuICB9XG5cbiAgcHJpdmF0ZSBwb2xsSGFyZHdhcmVHYW1lcGFkKCk6IHZvaWQge1xuICAgIGlmICh0aGlzLnNjcmVlbiAhPT0gJ3BsYXlpbmcnIHx8IHRoaXMucGF1c2VkIHx8IHRoaXMucmV3aW5kaW5nVGltZXIgPiAwKSByZXR1cm47XG4gICAgaWYgKHR5cGVvZiBuYXZpZ2F0b3IgPT09ICd1bmRlZmluZWQnIHx8ICFuYXZpZ2F0b3IuZ2V0R2FtZXBhZHMpIHJldHVybjtcbiAgICBjb25zdCBwYWRzID0gbmF2aWdhdG9yLmdldEdhbWVwYWRzKCk7XG4gICAgY29uc3QgcGFkID0gcGFkcz8uWzBdO1xuICAgIGlmICghcGFkKSByZXR1cm47XG5cbiAgICAvLyBTdGFuZGFyZCBtYXBwaW5nOiAxND1MZWZ0LCAxMz1Eb3duLCAxMj1VcCwgMTU9UmlnaHQ7IGZhY2UgYnV0dG9ucyAyPVgoTGVmdCksIDA9QShEb3duKSwgMz1ZKFVwKSwgMT1CKFJpZ2h0KVxuICAgIGNvbnN0IGNoZWNrczogW251bWJlciwgTGFuZUluZGV4XVtdID0gW1xuICAgICAgWzE0LCAwXSxcbiAgICAgIFsyLCAwXSxcbiAgICAgIFsxMywgMV0sXG4gICAgICBbMCwgMV0sXG4gICAgICBbMTIsIDJdLFxuICAgICAgWzMsIDJdLFxuICAgICAgWzE1LCAzXSxcbiAgICAgIFsxLCAzXSxcbiAgICBdO1xuICAgIGZvciAoY29uc3QgW2J0bklkeCwgbGFuZV0gb2YgY2hlY2tzKSB7XG4gICAgICBjb25zdCBwcmVzc2VkID0gQm9vbGVhbihwYWQuYnV0dG9uc1tidG5JZHhdPy5wcmVzc2VkKTtcbiAgICAgIGNvbnN0IHdhcyA9IEJvb2xlYW4odGhpcy5wcmV2R2FtZXBhZEJ1dHRvbnNbYnRuSWR4XSk7XG4gICAgICBpZiAocHJlc3NlZCAmJiAhd2FzKSB7XG4gICAgICAgIHRoaXMuYXVkaW8udW5sb2NrKCk7XG4gICAgICAgIHRoaXMuaGFuZGxlTGFuZUlucHV0KGxhbmUpO1xuICAgICAgfVxuICAgICAgdGhpcy5wcmV2R2FtZXBhZEJ1dHRvbnNbYnRuSWR4XSA9IHByZXNzZWQ7XG4gICAgfVxuICB9XG5cbiAgcHVibGljIHN0ZXBTaW11bGF0aW9uKGR0OiBudW1iZXIpOiB2b2lkIHtcbiAgICAvLyBBbmltYXRlIGZsb2F0aW5nIHBvcHVwcyBldmVuIG9uIHRpdGxlL3RyYW5zaXRpb25zXG4gICAgZm9yIChsZXQgaSA9IHRoaXMucG9wdXBzLmxlbmd0aCAtIDE7IGkgPj0gMDsgaS0tKSB7XG4gICAgICBjb25zdCBwID0gdGhpcy5wb3B1cHNbaV07XG4gICAgICBwLmxpZmUgLT0gZHQ7XG4gICAgICBwLnRleHQueSArPSBwLnZ5ICogZHQ7XG4gICAgICBwLnRleHQuc2V0QWxwaGEoTWF0aC5tYXgoMCwgcC5saWZlIC8gcC5tYXhMaWZlKSk7XG4gICAgICBpZiAocC5saWZlIDw9IDApIHtcbiAgICAgICAgcC50ZXh0LmRlc3Ryb3koKTtcbiAgICAgICAgdGhpcy5wb3B1cHMuc3BsaWNlKGksIDEpO1xuICAgICAgfVxuICAgIH1cblxuICAgIC8vIFB1bHNlIExJVkUgaW5kaWNhdG9yXG4gICAgdGhpcy5saXZlRG90LnNldEFscGhhKDAuNDUgKyAwLjU1ICogTWF0aC5hYnMoTWF0aC5zaW4odGhpcy50aW1lLm5vdyAqIDAuMDA0KSkpO1xuXG4gICAgLy8gQmVhdCBwdWxzZSBvbiBsaWdodHMgJiBib29tYm94ZXMgZXZlbiBvbiB0aXRsZSBzY3JlZW5cbiAgICBjb25zdCBzZWNQZXJCZWF0ID0gNjAgLyAodGhpcy5yb3V0aW5lPy5iYXNlQnBtIHx8IDEyNCk7XG4gICAgdGhpcy5iZWF0UGhhc2UgPSAodGhpcy5iZWF0UGhhc2UgKyBkdCAvIHNlY1BlckJlYXQpICUgMTtcbiAgICBjb25zdCBiZWF0QnVtcCA9IE1hdGgucG93KDEgLSB0aGlzLmJlYXRQaGFzZSwgMik7XG4gICAgdGhpcy5zcG90bGlnaHRDZW50ZXIuc2V0QWxwaGEoMC4xICsgYmVhdEJ1bXAgKiAwLjE0KTtcbiAgICB0aGlzLnNwb3RsaWdodExlZnQuc2V0QWxwaGEoMC4wOCArIGJlYXRCdW1wICogMC4xMik7XG4gICAgdGhpcy5zcG90bGlnaHRSaWdodC5zZXRBbHBoYSgwLjA4ICsgYmVhdEJ1bXAgKiAwLjEyKTtcbiAgICBjb25zdCBib29tU2NhbGUgPSB0aGlzLmxlYWRCYXNlU2NhbGUgKiAwLjY1ICogKDEgKyBiZWF0QnVtcCAqIDAuMDgpO1xuICAgIHRoaXMuYm9vbWJveExlZnQuc2V0U2NhbGUoYm9vbVNjYWxlKTtcbiAgICB0aGlzLmJvb21ib3hSaWdodC5zZXRTY2FsZShib29tU2NhbGUpO1xuXG4gICAgaWYgKHRoaXMuc2NyZWVuICE9PSAncGxheWluZycgfHwgdGhpcy5wYXVzZWQpIHJldHVybjtcblxuICAgIGlmICh0aGlzLnJld2luZGluZ1RpbWVyID4gMCkge1xuICAgICAgdGhpcy5yZXdpbmRpbmdUaW1lciAtPSBkdDtcbiAgICAgIGlmICh0aGlzLnJld2luZGluZ1RpbWVyIDw9IDApIHtcbiAgICAgICAgdGhpcy5jb21wbGV0ZUVhcmx5UmVzdGFydCgpO1xuICAgICAgfVxuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIGlmICh0aGlzLnBlcENvb2xkb3duID4gMCkgdGhpcy5wZXBDb29sZG93biAtPSBkdDtcbiAgICBpZiAodGhpcy5wZXBUaW1lciA+IDApIHtcbiAgICAgIHRoaXMucGVwVGltZXIgLT0gZHQ7XG4gICAgICBpZiAodGhpcy5wZXBUaW1lciA8PSAwKSB7XG4gICAgICAgIHRoaXMudHdlZW5zLmFkZCh7IHRhcmdldHM6IHRoaXMucGVwQ29udGFpbmVyLCBhbHBoYTogMCwgZHVyYXRpb246IDI1MCB9KTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICBpZiAodGhpcy5qdWRnbWVudFRpbWVyID4gMCkge1xuICAgICAgdGhpcy5qdWRnbWVudFRpbWVyIC09IGR0O1xuICAgICAgaWYgKHRoaXMuanVkZ21lbnRUaW1lciA8PSAwKSB7XG4gICAgICAgIHRoaXMuanVkZ21lbnRUZXh0LnNldEFscGhhKDApO1xuICAgICAgfVxuICAgIH1cblxuICAgIC8vIFJlc3RvcmUgbGVhZCBpbnN0cnVjdG9yIHRvIGlkbGUgZGFuY2UgYWZ0ZXIgZGlyZWN0aW9uYWwgcG9zZSBob2xkXG4gICAgaWYgKHRoaXMucG9zZUhvbGRUaW1lciA+IDApIHtcbiAgICAgIHRoaXMucG9zZUhvbGRUaW1lciAtPSBkdDtcbiAgICAgIGlmICh0aGlzLnBvc2VIb2xkVGltZXIgPD0gMCkge1xuICAgICAgICB0aGlzLmN1cnJlbnRQb3NlID0gJ2lkbGUnO1xuICAgICAgICB0aGlzLmxlYWRTcHJpdGUuc2V0VGV4dHVyZSgnbGVhZF9kYW5jZScpO1xuICAgICAgICB0aGlzLmxlYWRTcHJpdGUuc2V0U2NhbGUodGhpcy5sZWFkQmFzZVNjYWxlKTtcbiAgICAgICAgdGhpcy5sZWFkU3ByaXRlLnBsYXkoJ2xlYWRfZGFuY2VfbG9vcCcsIHRydWUpO1xuICAgICAgfVxuICAgIH1cblxuICAgIHRoaXMuc29uZ1RpbWVTZWMgKz0gZHQ7XG4gICAgY29uc3QgY3VycmVudEJlYXQgPSB0aGlzLnNvbmdUaW1lU2VjIC8gc2VjUGVyQmVhdDtcblxuICAgIC8vIEJlYXQgZmxhc2ggb24gZmxvb3JcbiAgICBjb25zdCBiZWF0SW50ID0gTWF0aC5mbG9vcihjdXJyZW50QmVhdCk7XG4gICAgaWYgKGJlYXRJbnQgIT09IHRoaXMubGFzdEJlYXRJbnQgJiYgYmVhdEludCA+PSAwKSB7XG4gICAgICB0aGlzLmxhc3RCZWF0SW50ID0gYmVhdEludDtcbiAgICAgIGlmICh0aGlzLmN1cnJlbnRQb3NlID09PSAnaWRsZScpIHtcbiAgICAgICAgdGhpcy5sZWFkU3ByaXRlLnNldFNjYWxlKHRoaXMubGVhZEJhc2VTY2FsZSAqIDEuMDUpO1xuICAgICAgICB0aGlzLnR3ZWVucy5hZGQoe1xuICAgICAgICAgIHRhcmdldHM6IHRoaXMubGVhZFNwcml0ZSxcbiAgICAgICAgICBzY2FsZVg6IHRoaXMubGVhZEJhc2VTY2FsZSxcbiAgICAgICAgICBzY2FsZVk6IHRoaXMubGVhZEJhc2VTY2FsZSxcbiAgICAgICAgICBkdXJhdGlvbjogMTIwLFxuICAgICAgICB9KTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICAvLyBDaGVjayByb3V0aW5lIHNlY3Rpb24gdHJhbnNpdGlvbnMgJiBSaXZhbCBDaGFsbGVuZ2VcbiAgICB0aGlzLnVwZGF0ZVJvdXRpbmVTZWN0aW9ucyhjdXJyZW50QmVhdCk7XG5cbiAgICAvLyBTcGF3biAmIHNjcm9sbCB2aXNpYmxlIG5vdGVzXG4gICAgdGhpcy51cGRhdGVOb3RlcygpO1xuXG4gICAgLy8gVXBkYXRlIHJpdmFsIGF1cmEgc2hpbW1lclxuICAgIGlmICh0aGlzLnJpdmFsQWN0aXZlKSB7XG4gICAgICB0aGlzLnJpdmFsQXVyYVBoYXNlICs9IGR0ICogNjtcbiAgICAgIHRoaXMucml2YWxBdXJhLnNldFNjYWxlKDEgKyBNYXRoLnNpbih0aGlzLnJpdmFsQXVyYVBoYXNlKSAqIDAuMDgpO1xuICAgIH1cblxuICAgIHRoaXMudXBkYXRlSHVkKCk7XG5cbiAgICAvLyBSb3V0aW5lIGNvbXBsZXRlIGNoZWNrXG4gICAgaWYgKHRoaXMuc29uZ1RpbWVTZWMgPj0gdGhpcy5yb3V0aW5lLnRvdGFsRHVyYXRpb25TZWMgKyAxLjApIHtcbiAgICAgIHRoaXMuZmluaXNoUm91dGluZSgpO1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgdXBkYXRlUm91dGluZVNlY3Rpb25zKGN1cnJlbnRCZWF0OiBudW1iZXIpOiB2b2lkIHtcbiAgICBjb25zdCBzZWN0aW9ucyA9IHRoaXMucm91dGluZS5zZWN0aW9ucztcbiAgICBsZXQgZm91bmRJZHggPSAtMTtcbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IHNlY3Rpb25zLmxlbmd0aDsgaSsrKSB7XG4gICAgICBpZiAoY3VycmVudEJlYXQgPj0gc2VjdGlvbnNbaV0uc3RhcnRCZWF0ICYmIGN1cnJlbnRCZWF0IDwgc2VjdGlvbnNbaV0uZW5kQmVhdCkge1xuICAgICAgICBmb3VuZElkeCA9IGk7XG4gICAgICAgIGJyZWFrO1xuICAgICAgfVxuICAgIH1cbiAgICBpZiAoZm91bmRJZHggPT09IC0xIHx8IGZvdW5kSWR4ID09PSB0aGlzLmN1cnJlbnRTZWN0aW9uSWR4KSByZXR1cm47XG5cbiAgICBjb25zdCBwcmV2U2VjdGlvbiA9IHRoaXMuY3VycmVudFNlY3Rpb25JZHggPj0gMCA/IHNlY3Rpb25zW3RoaXMuY3VycmVudFNlY3Rpb25JZHhdIDogbnVsbDtcbiAgICBpZiAocHJldlNlY3Rpb24/LmlzUml2YWxDaGFsbGVuZ2UgJiYgdGhpcy5yaXZhbEFjdGl2ZSkge1xuICAgICAgdGhpcy5lbmRSaXZhbENoYWxsZW5nZSgpO1xuICAgIH1cblxuICAgIHRoaXMuY3VycmVudFNlY3Rpb25JZHggPSBmb3VuZElkeDtcbiAgICBjb25zdCBzZWMgPSBzZWN0aW9uc1tmb3VuZElkeF07XG4gICAgdGhpcy5zZWN0aW9uQmFkZ2VUZXh0LnNldFRleHQoc2VjLm5hbWUpO1xuICAgIHRoaXMuc2VjdGlvbkJhZGdlVGV4dC5zZXRDb2xvcihzZWMuaXNSaXZhbENoYWxsZW5nZSA/ICcjZmZlNjRkJyA6ICcjNWNmZmIwJyk7XG5cbiAgICBpZiAoc2VjLmlzUml2YWxDaGFsbGVuZ2UpIHtcbiAgICAgIHRoaXMuc3RhcnRSaXZhbENoYWxsZW5nZShzZWMucGVwVGFsayk7XG4gICAgfSBlbHNlIHtcbiAgICAgIHRoaXMuYXVkaW8uc2V0SW50ZW5zaXR5KDEpO1xuICAgICAgdGhpcy5hdWRpby5zZXRCcG0odGhpcy5yb3V0aW5lLmJhc2VCcG0pO1xuICAgICAgdGhpcy5zaG93UGVwVGFsayhzZWMucGVwVGFsaywgMHgzOGU4ZmYsIDMuMik7XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSBzdGFydFJpdmFsQ2hhbGxlbmdlKHBlcFRhbGs6IHN0cmluZyk6IHZvaWQge1xuICAgIHRoaXMucml2YWxBY3RpdmUgPSB0cnVlO1xuICAgIHRoaXMucml2YWxDaGFsbGVuZ2VIaXRzID0gMDtcbiAgICB0aGlzLnJpdmFsQ2hhbGxlbmdlTWlzc2VzID0gMDtcbiAgICB0aGlzLmF1ZGlvLnNldEludGVuc2l0eSgyKTtcbiAgICB0aGlzLmF1ZGlvLnNldEJwbShNYXRoLnJvdW5kKHRoaXMucm91dGluZS5iYXNlQnBtICogMS4wNCkpO1xuICAgIHRoaXMuYXVkaW8ucGxheVNmeCgncml2YWxfaG9ybicsIDAuNyk7XG5cbiAgICB0aGlzLnJpdmFsQXVyYS5zZXRWaXNpYmxlKHRydWUpO1xuICAgIHRoaXMucml2YWxTcHJpdGUuc2V0VmlzaWJsZSh0cnVlKTtcbiAgICB0aGlzLnJpdmFsVGFnLnNldFZpc2libGUodHJ1ZSk7XG4gICAgdGhpcy5yaXZhbFNwcml0ZS5zZXRTY2FsZSgwLjEpO1xuICAgIGNvbnN0IHJpdmFsU2NhbGUgPSB0aGlzLmxlYWRCYXNlU2NhbGUgKiAoMzEyIC8gMjY5KTtcbiAgICB0aGlzLnR3ZWVucy5hZGQoe1xuICAgICAgdGFyZ2V0czogdGhpcy5yaXZhbFNwcml0ZSxcbiAgICAgIHNjYWxlWDogcml2YWxTY2FsZSxcbiAgICAgIHNjYWxlWTogcml2YWxTY2FsZSxcbiAgICAgIGR1cmF0aW9uOiAzMjAsXG4gICAgICBlYXNlOiAnQmFjay5lYXNlT3V0JyxcbiAgICB9KTtcblxuICAgIHRoaXMuc3Bhd25IeXBlUG9wdXAoJ1JJVkFMIENIQUxMRU5HRSEnLCAnI2ZmZTY0ZCcpO1xuICAgIHRoaXMuc2hvd1BlcFRhbGsocGVwVGFsaywgMHhmZmU2NGQsIDMuOCk7XG4gIH1cblxuICBwcml2YXRlIGVuZFJpdmFsQ2hhbGxlbmdlKCk6IHZvaWQge1xuICAgIHRoaXMucml2YWxBY3RpdmUgPSBmYWxzZTtcbiAgICB0aGlzLmF1ZGlvLnNldEludGVuc2l0eSgxKTtcbiAgICB0aGlzLmF1ZGlvLnNldEJwbSh0aGlzLnJvdXRpbmUuYmFzZUJwbSk7XG4gICAgdGhpcy5yaXZhbEF1cmEuc2V0VmlzaWJsZShmYWxzZSk7XG4gICAgdGhpcy5yaXZhbFNwcml0ZS5zZXRWaXNpYmxlKGZhbHNlKTtcbiAgICB0aGlzLnJpdmFsVGFnLnNldFZpc2libGUoZmFsc2UpO1xuXG4gICAgaWYgKHRoaXMucml2YWxDaGFsbGVuZ2VIaXRzID49IDggJiYgdGhpcy5yaXZhbENoYWxsZW5nZU1pc3NlcyA8PSAzKSB7XG4gICAgICB0aGlzLnJpdmFsQ2hhbGxlbmdlc1dvbisrO1xuICAgICAgdGhpcy5zY29yZSArPSAyNTAwO1xuICAgICAgdGhpcy5zdGFycyA9IE1hdGgubWluKDUuMCwgdGhpcy5zdGFycyArIDAuNSk7XG4gICAgICB0aGlzLmF1ZGlvLnBsYXlTZngoJ2NoZWVyJywgMC43NSk7XG4gICAgICB0aGlzLnNwYXduSHlwZVBvcHVwKCdSSVZBTCBERUZFQVRFRCEgKzI1MDAnLCAnIzVjZmZiMCcpO1xuICAgICAgdGhpcy5zaG93UGVwVGFsaygnWU9VIFNNT0tFRCBST1hZIENIUk9NRSEgVEhBVFxcJ1MgU1RVRElPIEdPTEQhJywgMHg1Y2ZmYjAsIDMuMik7XG4gICAgfSBlbHNlIHtcbiAgICAgIHRoaXMuc3Bhd25IeXBlUG9wdXAoJ0tFRVAgUFVTSElORyEnLCAnI2ZmNWViYycpO1xuICAgICAgdGhpcy5zaG93UGVwVGFsaygnUk9YWSBTTElQUEVEIEFXQVkhIExPQ0sgSU4gVEhBVCBSSFlUSE0hJywgMHhmZjVlYmMsIDMuMCk7XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSB1cGRhdGVOb3RlcygpOiB2b2lkIHtcbiAgICBjb25zdCBoaWdod2F5U3BhbiA9IHRoaXMuaGlnaHdheUJvdHRvbSAtIHRoaXMucmVjZXB0b3JZO1xuICAgIGNvbnN0IHNwZWVkUHhQZXJTZWMgPSBoaWdod2F5U3BhbiAvIHRoaXMubm90ZVRyYXZlbFNlYztcbiAgICBjb25zdCBzcGF3bkFoZWFkU2VjID0gdGhpcy5ub3RlVHJhdmVsU2VjICsgMC4xNTtcbiAgICBjb25zdCBtaXNzVGhyZXNob2xkU2VjID0gLTAuMTk7XG5cbiAgICBmb3IgKGNvbnN0IG5vdGUgb2YgdGhpcy5yb3V0aW5lLm5vdGVzKSB7XG4gICAgICBpZiAobm90ZS5oaXQgfHwgbm90ZS5taXNzZWQpIGNvbnRpbnVlO1xuICAgICAgY29uc3QgZHQgPSBub3RlLnRpbWVTZWMgLSB0aGlzLnNvbmdUaW1lU2VjO1xuXG4gICAgICBpZiAoZHQgPCBtaXNzVGhyZXNob2xkU2VjKSB7XG4gICAgICAgIG5vdGUubWlzc2VkID0gdHJ1ZTtcbiAgICAgICAgdGhpcy5vbk5vdGVNaXNzZWQobm90ZSk7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuXG4gICAgICBpZiAoZHQgPD0gc3Bhd25BaGVhZFNlYykge1xuICAgICAgICBsZXQgZW50cnkgPSB0aGlzLmFjdGl2ZU5vdGVzLmdldChub3RlLmlkKTtcbiAgICAgICAgaWYgKCFlbnRyeSkge1xuICAgICAgICAgIGNvbnN0IG1ldGEgPSBMQU5FU1tub3RlLmxhbmVdO1xuICAgICAgICAgIGNvbnN0IHNwcml0ZSA9IHRoaXMuYWRkXG4gICAgICAgICAgICAuaW1hZ2UodGhpcy5sYW5lQ2VudGVyc1hbbm90ZS5sYW5lXSwgdGhpcy5oaWdod2F5Qm90dG9tLCAnYXJyb3dfY3VlJylcbiAgICAgICAgICAgIC5zZXRBbmdsZShtZXRhLmFuZ2xlRGVnKVxuICAgICAgICAgICAgLnNldFRpbnQobm90ZS5pc1JpdmFsTm90ZSA/IDB4ZmZlNjRkIDogbWV0YS5jb2xvcilcbiAgICAgICAgICAgIC5zZXREaXNwbGF5U2l6ZSg1OCwgNTgpXG4gICAgICAgICAgICAuc2V0RGVwdGgoMTYpO1xuICAgICAgICAgIGxldCBoYWxvOiBQaGFzZXIuR2FtZU9iamVjdHMuQXJjIHwgdW5kZWZpbmVkO1xuICAgICAgICAgIGlmIChub3RlLmlzUml2YWxOb3RlKSB7XG4gICAgICAgICAgICBoYWxvID0gdGhpcy5hZGQuY2lyY2xlKHRoaXMubGFuZUNlbnRlcnNYW25vdGUubGFuZV0sIHRoaXMuaGlnaHdheUJvdHRvbSwgMzQsIDB4Yjg0ZGZmLCAwLjIyKS5zZXREZXB0aCgxNSk7XG4gICAgICAgICAgICBoYWxvLnNldFN0cm9rZVN0eWxlKDIuNSwgMHhmZmU2NGQsIDAuOSk7XG4gICAgICAgICAgICB0aGlzLmhpZ2h3YXlDb250YWluZXIuYWRkKGhhbG8pO1xuICAgICAgICAgIH1cbiAgICAgICAgICB0aGlzLmhpZ2h3YXlDb250YWluZXIuYWRkKHNwcml0ZSk7XG4gICAgICAgICAgZW50cnkgPSB7IG5vdGUsIHNwcml0ZSwgaGFsbyB9O1xuICAgICAgICAgIHRoaXMuYWN0aXZlTm90ZXMuc2V0KG5vdGUuaWQsIGVudHJ5KTtcbiAgICAgICAgfVxuICAgICAgICBjb25zdCB5ID0gdGhpcy5yZWNlcHRvclkgKyBkdCAqIHNwZWVkUHhQZXJTZWM7XG4gICAgICAgIGVudHJ5LnNwcml0ZS5zZXRQb3NpdGlvbih0aGlzLmxhbmVDZW50ZXJzWFtub3RlLmxhbmVdLCB5KTtcbiAgICAgICAgaWYgKGVudHJ5LmhhbG8pIGVudHJ5LmhhbG8uc2V0UG9zaXRpb24odGhpcy5sYW5lQ2VudGVyc1hbbm90ZS5sYW5lXSwgeSk7XG4gICAgICB9XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSBvbk5vdGVNaXNzZWQobm90ZTogQ2hhcnROb3RlKTogdm9pZCB7XG4gICAgY29uc3QgYWN0aXZlID0gdGhpcy5hY3RpdmVOb3Rlcy5nZXQobm90ZS5pZCk7XG4gICAgaWYgKGFjdGl2ZSkge1xuICAgICAgYWN0aXZlLnNwcml0ZS5kZXN0cm95KCk7XG4gICAgICBpZiAoYWN0aXZlLmhhbG8pIGFjdGl2ZS5oYWxvLmRlc3Ryb3koKTtcbiAgICAgIHRoaXMuYWN0aXZlTm90ZXMuZGVsZXRlKG5vdGUuaWQpO1xuICAgIH1cblxuICAgIHRoaXMubWlzc2VzKys7XG4gICAgdGhpcy5jb21ibyA9IDA7XG4gICAgaWYgKHRoaXMucml2YWxBY3RpdmUpIHRoaXMucml2YWxDaGFsbGVuZ2VNaXNzZXMrKztcblxuICAgIGNvbnN0IGRyYWluID0gRElGRklDVUxUSUVTW3RoaXMuZGlmZmljdWx0eV0uc3RhckRyYWluUGVyTWlzcztcbiAgICB0aGlzLnN0YXJzID0gTWF0aC5tYXgoMCwgdGhpcy5zdGFycyAtIGRyYWluKTtcbiAgICB0aGlzLmF1ZGlvLnBsYXlTZngoJ21pc3MnLCAwLjU1KTtcbiAgICB0aGlzLnNob3dKdWRnbWVudCgnTUlTUycpO1xuXG4gICAgaWYgKHRoaXMuc3RhcnMgPD0gMS40ICYmIHRoaXMucGVwQ29vbGRvd24gPD0gMCkge1xuICAgICAgY29uc3QgbGluZSA9IFBFUF9MT1dfU1RBUl9MSU5FU1t0aGlzLm1pc3NlcyAlIFBFUF9MT1dfU1RBUl9MSU5FUy5sZW5ndGhdO1xuICAgICAgdGhpcy5zaG93UGVwVGFsayhsaW5lLCAweGZmNGQ2ZCwgMi44KTtcbiAgICB9XG5cbiAgICBpZiAodGhpcy5zdGFycyA8PSAwLjUpIHtcbiAgICAgIHRoaXMudHJpZ2dlckVhcmx5UmVzdGFydCgpO1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgZmluaXNoUm91dGluZSgpOiB2b2lkIHtcbiAgICBpZiAodGhpcy5yaXZhbEFjdGl2ZSkge1xuICAgICAgdGhpcy5lbmRSaXZhbENoYWxsZW5nZSgpO1xuICAgIH1cbiAgICB0aGlzLmF1ZGlvLnBsYXlTZngoJ2NoZWVyJywgMC44NSk7XG4gICAgdGhpcy5zZXRTY3JlZW4oJ2dhbWVvdmVyJyk7XG5cbiAgICBjb25zdCB0b3RhbE5vdGVzID0gdGhpcy5oaXRzICsgdGhpcy5taXNzZXM7XG4gICAgY29uc3QgYWNjdXJhY3kgPSB0b3RhbE5vdGVzID4gMCA/IE1hdGgucm91bmQoKHRoaXMuaGl0cyAvIHRvdGFsTm90ZXMpICogMTAwKSA6IDEwMDtcbiAgICBjb25zdCByb3VuZGVkU3RhcnMgPSBNYXRoLm1heCgxLCBNYXRoLm1pbig1LCBNYXRoLnJvdW5kKHRoaXMuc3RhcnMpKSk7XG5cbiAgICAvLyBQZXJzaXN0IGxpZmV0aW1lIHJlY29yZFxuICAgIHRoaXMuYmVzdFJlY29yZCA9IHtcbiAgICAgIGJlc3RTY29yZTogTWF0aC5tYXgodGhpcy5iZXN0UmVjb3JkLmJlc3RTY29yZSwgdGhpcy5zY29yZSksXG4gICAgICBiZXN0U3RhcnM6IE1hdGgubWF4KHRoaXMuYmVzdFJlY29yZC5iZXN0U3RhcnMsIE51bWJlcih0aGlzLnN0YXJzLnRvRml4ZWQoMSkpKSxcbiAgICAgIGJlc3RDb21ibzogTWF0aC5tYXgodGhpcy5iZXN0UmVjb3JkLmJlc3RDb21ibywgdGhpcy5tYXhDb21ibyksXG4gICAgICByb3V0aW5lc0NsZWFyZWQ6IHRoaXMuYmVzdFJlY29yZC5yb3V0aW5lc0NsZWFyZWQgKyAxLFxuICAgIH07XG4gICAgdm9pZCBzYXZlQmVzdFJlY29yZCh0aGlzLmJlc3RSZWNvcmQpO1xuICAgIHRoaXMucmVmcmVzaFRpdGxlQmVzdCgpO1xuXG4gICAgdGhpcy5nb1RpdGxlVGV4dC5zZXRUZXh0KHJvdW5kZWRTdGFycyA+PSA0ID8gJ1RVQlVMQVIgUk9VVElORSEnIDogJ0JST0FEQ0FTVCBDT01QTEVURSEnKTtcbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IDU7IGkrKykge1xuICAgICAgY29uc3QgbGl0ID0gaSA8IHJvdW5kZWRTdGFycztcbiAgICAgIHRoaXMuZ29TdGFyc1tpXS5zZXRBbHBoYShsaXQgPyAxIDogMC4yNSk7XG4gICAgICB0aGlzLmdvU3RhcnNbaV0uc2V0VGludChsaXQgPyAweGZmZmZmZiA6IDB4NTUzYjdhKTtcbiAgICB9XG4gICAgdGhpcy5nb1N0YXRzVGV4dC5zZXRUZXh0KFxuICAgICAgYFNDT1JFOiAke3RoaXMuc2NvcmUudG9Mb2NhbGVTdHJpbmcoKX0gICAoQkVTVDogJHt0aGlzLmJlc3RSZWNvcmQuYmVzdFNjb3JlLnRvTG9jYWxlU3RyaW5nKCl9KVxcbmAgK1xuICAgICAgICBgTUFYIFNUUkVBSzogeCR7dGhpcy5tYXhDb21ib30gICBcdTIwMjIgICBBQ0NVUkFDWTogJHthY2N1cmFjeX0lXFxuYCArXG4gICAgICAgIGBQRVJGRUNUUzogJHt0aGlzLnBlcmZlY3RzfSAgIFx1MjAyMiAgIFJJVkFMIFdJTlM6ICR7dGhpcy5yaXZhbENoYWxsZW5nZXNXb259YFxuICAgICk7XG4gIH1cblxuICBwcml2YXRlIHVwZGF0ZUh1ZCgpOiB2b2lkIHtcbiAgICB0aGlzLnNjb3JlVGV4dC5zZXRUZXh0KGBTQ09SRSAke1N0cmluZyh0aGlzLnNjb3JlKS5wYWRTdGFydCg2LCAnMCcpfWApO1xuICAgIHRoaXMuY29tYm9UZXh0LnNldFRleHQoYENPTUJPIHgke3RoaXMuY29tYm99YCk7XG4gICAgdGhpcy5jb21ib1RleHQuc2V0Q29sb3IodGhpcy5jb21ibyA+PSAxNSA/ICcjZmZlNjRkJyA6IHRoaXMuY29tYm8gPj0gNSA/ICcjNWNmZmIwJyA6ICcjMzhlOGZmJyk7XG5cbiAgICAvLyBTdGFyIHJhdGluZyBtZXRlciAmIGljb25zXG4gICAgY29uc3QgZnJhYyA9IE1hdGgubWF4KDAsIE1hdGgubWluKDEsIHRoaXMuc3RhcnMgLyA1LjApKTtcbiAgICB0aGlzLnN0YXJCYXJGaWxsLndpZHRoID0gTWF0aC5tYXgoMiwgMTY2ICogZnJhYyk7XG4gICAgdGhpcy5zdGFyQmFyRmlsbC5zZXRGaWxsU3R5bGUodGhpcy5zdGFycyA8PSAxLjIgPyAweGZmNGQ2ZCA6IHRoaXMuc3RhcnMgPj0gNC4wID8gMHg1Y2ZmYjAgOiAweGZmZTY0ZCk7XG5cbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IDU7IGkrKykge1xuICAgICAgY29uc3QgZmlsbGVkID0gdGhpcy5zdGFycyA+PSBpICsgMC43NTtcbiAgICAgIHRoaXMuc3Rhckljb25zW2ldLnNldEFscGhhKGZpbGxlZCA/IDEgOiAwLjI2KTtcbiAgICAgIHRoaXMuc3Rhckljb25zW2ldLnNldFRpbnQoZmlsbGVkID8gMHhmZmZmZmYgOiAweDYyNDQ4Yyk7XG4gICAgfVxuXG4gICAgLy8gUHJvZ3Jlc3MgYmFyXG4gICAgY29uc3QgcHJvZyA9IE1hdGgubWF4KDAsIE1hdGgubWluKDEsIHRoaXMuc29uZ1RpbWVTZWMgLyB0aGlzLnJvdXRpbmUudG90YWxEdXJhdGlvblNlYykpO1xuICAgIHRoaXMucHJvZ3Jlc3NCYXJGaWxsLndpZHRoID0gdGhpcy5wcm9ncmVzc0JhckJnLndpZHRoICogcHJvZztcbiAgfVxuXG4gIHByaXZhdGUgbGF5b3V0U2NlbmUoKTogdm9pZCB7XG4gICAgY29uc3QgdyA9IHRoaXMuc2NhbGUud2lkdGg7XG4gICAgY29uc3QgaCA9IHRoaXMuc2NhbGUuaGVpZ2h0O1xuICAgIHRoaXMudmlld1cgPSB3O1xuICAgIHRoaXMudmlld0ggPSBoO1xuICAgIGNvbnN0IHBvcnRyYWl0ID0gaCA+IHcgKiAxLjA1O1xuXG4gICAgLy8gQ292ZXIgYmFja2dyb3VuZCBjbGVhbmx5XG4gICAgY29uc3QgYmdTY2FsZSA9IE1hdGgubWF4KHcgLyAyMDQ4LCBoIC8gMTAyNCk7XG4gICAgdGhpcy5iZ0ltYWdlLnNldFBvc2l0aW9uKHcgLyAyLCBoIC8gMikuc2V0U2NhbGUoYmdTY2FsZSk7XG5cbiAgICAvLyBSZXRybyBUViBCcm9hZGNhc3QgY29ybmVyIGJyYWNrZXRzICYgc2NhbmxpbmVzXG4gICAgdGhpcy50dkZyYW1lR2Z4LmNsZWFyKCk7XG4gICAgdGhpcy50dkZyYW1lR2Z4LmxpbmVTdHlsZSg0LCAweDM4ZThmZiwgMC43NSk7XG4gICAgY29uc3QgcGFkID0gMTA7XG4gICAgY29uc3QgY29ybmVyID0gMjY7XG4gICAgLy8gVExcbiAgICB0aGlzLnR2RnJhbWVHZnguYmVnaW5QYXRoKCk7XG4gICAgdGhpcy50dkZyYW1lR2Z4Lm1vdmVUbyhwYWQsIHBhZCArIGNvcm5lcik7XG4gICAgdGhpcy50dkZyYW1lR2Z4LmxpbmVUbyhwYWQsIHBhZCk7XG4gICAgdGhpcy50dkZyYW1lR2Z4LmxpbmVUbyhwYWQgKyBjb3JuZXIsIHBhZCk7XG4gICAgdGhpcy50dkZyYW1lR2Z4LnN0cm9rZVBhdGgoKTtcbiAgICAvLyBUUlxuICAgIHRoaXMudHZGcmFtZUdmeC5iZWdpblBhdGgoKTtcbiAgICB0aGlzLnR2RnJhbWVHZngubW92ZVRvKHcgLSBwYWQgLSBjb3JuZXIsIHBhZCk7XG4gICAgdGhpcy50dkZyYW1lR2Z4LmxpbmVUbyh3IC0gcGFkLCBwYWQpO1xuICAgIHRoaXMudHZGcmFtZUdmeC5saW5lVG8odyAtIHBhZCwgcGFkICsgY29ybmVyKTtcbiAgICB0aGlzLnR2RnJhbWVHZnguc3Ryb2tlUGF0aCgpO1xuICAgIC8vIEJMXG4gICAgdGhpcy50dkZyYW1lR2Z4LmJlZ2luUGF0aCgpO1xuICAgIHRoaXMudHZGcmFtZUdmeC5tb3ZlVG8ocGFkLCBoIC0gcGFkIC0gY29ybmVyKTtcbiAgICB0aGlzLnR2RnJhbWVHZngubGluZVRvKHBhZCwgaCAtIHBhZCk7XG4gICAgdGhpcy50dkZyYW1lR2Z4LmxpbmVUbyhwYWQgKyBjb3JuZXIsIGggLSBwYWQpO1xuICAgIHRoaXMudHZGcmFtZUdmeC5zdHJva2VQYXRoKCk7XG4gICAgLy8gQlJcbiAgICB0aGlzLnR2RnJhbWVHZnguYmVnaW5QYXRoKCk7XG4gICAgdGhpcy50dkZyYW1lR2Z4Lm1vdmVUbyh3IC0gcGFkIC0gY29ybmVyLCBoIC0gcGFkKTtcbiAgICB0aGlzLnR2RnJhbWVHZngubGluZVRvKHcgLSBwYWQsIGggLSBwYWQpO1xuICAgIHRoaXMudHZGcmFtZUdmeC5saW5lVG8odyAtIHBhZCwgaCAtIHBhZCAtIGNvcm5lcik7XG4gICAgdGhpcy50dkZyYW1lR2Z4LnN0cm9rZVBhdGgoKTtcblxuICAgIC8vIFN1YnRsZSBWSFMgc2NhbmxpbmVzXG4gICAgdGhpcy5zY2FubGluZXNHZnguY2xlYXIoKTtcbiAgICB0aGlzLnNjYW5saW5lc0dmeC5maWxsU3R5bGUoMHgwMDAwMDAsIDAuMDUpO1xuICAgIGZvciAobGV0IHN5ID0gMDsgc3kgPCBoOyBzeSArPSA2KSB7XG4gICAgICB0aGlzLnNjYW5saW5lc0dmeC5maWxsUmVjdCgwLCBzeSwgdywgMik7XG4gICAgfVxuXG4gICAgLy8gVG9wIEhVRCBwb3NpdGlvbmluZyB3aXRoIHNhZmUgbWFyZ2lucyBpbnNpZGUgVFYgY29ybmVyIGJyYWNrZXRzXG4gICAgY29uc3QgdG9wWSA9IDM0O1xuICAgIGNvbnN0IGxlZnRTYWZlID0gMzA7XG4gICAgY29uc3QgcmlnaHRTYWZlID0gdyAtIDMwO1xuXG4gICAgdGhpcy5saXZlRG90LnNldFBvc2l0aW9uKGxlZnRTYWZlICsgNiwgdG9wWSk7XG4gICAgdGhpcy5saXZlVGV4dC5zZXRQb3NpdGlvbihsZWZ0U2FmZSArIDIwLCB0b3BZKTtcbiAgICB0aGlzLnNob3dCYWRnZVRleHQuc2V0UG9zaXRpb24obGVmdFNhZmUsIHRvcFkgKyAyOCk7XG4gICAgdGhpcy5zZWN0aW9uQmFkZ2VUZXh0LnNldFBvc2l0aW9uKGxlZnRTYWZlLCB0b3BZICsgNTYpO1xuXG4gICAgLy8gVG9wLXJpZ2h0IE11dGUgJiBQYXVzZSBidXR0b25zXG4gICAgdGhpcy5tdXRlQnRuLnNldFBvc2l0aW9uKHJpZ2h0U2FmZSAtIDU2LCB0b3BZKTtcbiAgICB0aGlzLnBhdXNlQnRuLnNldFBvc2l0aW9uKHJpZ2h0U2FmZSAtIDE3NCwgdG9wWSk7XG5cbiAgICAvLyBTY29yZSwgQ29tYm8gJiBTdGFyIE1ldGVyXG4gICAgY29uc3QgY29tcGFjdCA9IHcgPCA5MDA7XG4gICAgdGhpcy5zY29yZVRleHQuc2V0Rm9udFNpemUoY29tcGFjdCA/ICcxOHB4JyA6ICcyMnB4Jyk7XG4gICAgdGhpcy5jb21ib1RleHQuc2V0Rm9udFNpemUoY29tcGFjdCA/ICcyMnB4JyA6ICcyOHB4Jyk7XG5cbiAgICB0aGlzLnNjb3JlVGV4dC5zZXRQb3NpdGlvbihyaWdodFNhZmUsIHRvcFkgKyAzNCk7XG4gICAgdGhpcy5jb21ib1RleHQuc2V0UG9zaXRpb24ocmlnaHRTYWZlLCB0b3BZICsgNjIpO1xuXG4gICAgY29uc3Qgc3RhckNlbnRlclggPSBwb3J0cmFpdCA/IHcgKiAwLjUgOiBNYXRoLm1pbih3ICogMC41MiwgcmlnaHRTYWZlIC0gMzQwKTtcbiAgICBjb25zdCBzdGFyWSA9IHBvcnRyYWl0ID8gdG9wWSArIDg2IDogdG9wWSArIDQ7XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCA1OyBpKyspIHtcbiAgICAgIHRoaXMuc3Rhckljb25zW2ldLnNldFBvc2l0aW9uKHN0YXJDZW50ZXJYIC0gNjAgKyBpICogMzAsIHN0YXJZKTtcbiAgICB9XG4gICAgdGhpcy5zdGFyQmFyQmcuc2V0UG9zaXRpb24oc3RhckNlbnRlclgsIHN0YXJZICsgMjIpO1xuICAgIHRoaXMuc3RhckJhckZpbGwuc2V0UG9zaXRpb24oc3RhckNlbnRlclggLSA4Mywgc3RhclkgKyAyMik7XG5cbiAgICBjb25zdCBwcm9nVyA9IE1hdGgubWluKDM0MCwgdyAqIDAuMzIpO1xuICAgIHRoaXMucHJvZ3Jlc3NCYXJCZy5zZXRQb3NpdGlvbihzdGFyQ2VudGVyWCwgc3RhclkgKyA0Mikuc2V0U2l6ZShwcm9nVywgOCk7XG4gICAgdGhpcy5wcm9ncmVzc0JhckZpbGwuc2V0UG9zaXRpb24oc3RhckNlbnRlclggLSBwcm9nVyAvIDIsIHN0YXJZICsgNDIpO1xuXG4gICAgLy8gU3RhZ2UgJiBIaWdod2F5IHNwbGl0IGxheW91dFxuICAgIGlmIChwb3J0cmFpdCkge1xuICAgICAgdGhpcy5zdGFnZUNlbnRlclggPSB3ICogMC41O1xuICAgICAgdGhpcy5zdGFnZUNlbnRlclkgPSBoICogMC4zNDtcbiAgICAgIHRoaXMubGVhZEJhc2VTY2FsZSA9IE1hdGgubWluKHcsIGgpIC8gMTQwMDtcblxuICAgICAgdGhpcy5oaWdod2F5VyA9IE1hdGgubWluKHcgLSA0MCwgMzgwKTtcbiAgICAgIHRoaXMuaGlnaHdheVggPSAodyAtIHRoaXMuaGlnaHdheVcpIC8gMjtcbiAgICAgIHRoaXMuaGlnaHdheVRvcCA9IGggKiAwLjU7XG4gICAgICB0aGlzLmhpZ2h3YXlCb3R0b20gPSBoIC0gMzI7XG4gICAgICB0aGlzLnJlY2VwdG9yWSA9IHRoaXMuaGlnaHdheVRvcCArIDU2O1xuICAgIH0gZWxzZSB7XG4gICAgICBjb25zdCBzaG9ydExhbmRzY2FwZSA9IGggPCA1MDA7XG4gICAgICB0aGlzLnN0YWdlQ2VudGVyWCA9IHcgKiAwLjI4O1xuICAgICAgdGhpcy5zdGFnZUNlbnRlclkgPSBzaG9ydExhbmRzY2FwZSA/IGggKiAwLjY4IDogaCAqIDAuNTk7XG4gICAgICB0aGlzLmxlYWRCYXNlU2NhbGUgPSBNYXRoLm1pbih3IC8gMTg1MCwgaCAvIDExMDApO1xuICAgICAgdGhpcy5sZWFkQmFzZVNjYWxlID0gTWF0aC5tYXgoMC4zMiwgTWF0aC5taW4oMC42NiwgdGhpcy5sZWFkQmFzZVNjYWxlKSk7XG5cbiAgICAgIHRoaXMuaGlnaHdheVcgPSBNYXRoLm1pbig0MjAsIHcgKiAwLjM3KTtcbiAgICAgIHRoaXMuaGlnaHdheVggPSB3IC0gdGhpcy5oaWdod2F5VyAtIE1hdGgubWF4KDI4LCB3ICogMC4wNCk7XG4gICAgICB0aGlzLmhpZ2h3YXlUb3AgPSBzaG9ydExhbmRzY2FwZSA/IDExMCA6IDEyMjtcbiAgICAgIHRoaXMuaGlnaHdheUJvdHRvbSA9IGggLSAoc2hvcnRMYW5kc2NhcGUgPyAyMCA6IDM2KTtcbiAgICAgIHRoaXMucmVjZXB0b3JZID0gdGhpcy5oaWdod2F5VG9wICsgKHNob3J0TGFuZHNjYXBlID8gNTQgOiA2Mik7XG4gICAgfVxuXG4gICAgLy8gUG9zaXRpb24gU3RhZ2UgY2hhcmFjdGVycyAmIGxpZ2h0c1xuICAgIGNvbnN0IHNwcmVhZFggPSAxNjUgKiB0aGlzLmxlYWRCYXNlU2NhbGUgKiAyO1xuICAgIGNvbnN0IGJhY2t1cFNjYWxlID0gdGhpcy5sZWFkQmFzZVNjYWxlICogMC44ODtcbiAgICBjb25zdCByaXZhbFNjYWxlID0gdGhpcy5sZWFkQmFzZVNjYWxlICogKDMxMiAvIDI2OSk7XG5cbiAgICB0aGlzLnNwb3RsaWdodENlbnRlci5zZXRQb3NpdGlvbih0aGlzLnN0YWdlQ2VudGVyWCwgdGhpcy5zdGFnZUNlbnRlclkpLnNldFJhZGl1cygxNjUgKiB0aGlzLmxlYWRCYXNlU2NhbGUgKiAyKTtcbiAgICB0aGlzLnNwb3RsaWdodExlZnQuc2V0UG9zaXRpb24odGhpcy5zdGFnZUNlbnRlclggLSBzcHJlYWRYLCB0aGlzLnN0YWdlQ2VudGVyWSAtIDQwKS5zZXRSYWRpdXMoMTE1ICogdGhpcy5sZWFkQmFzZVNjYWxlICogMik7XG4gICAgdGhpcy5zcG90bGlnaHRSaWdodC5zZXRQb3NpdGlvbih0aGlzLnN0YWdlQ2VudGVyWCArIHNwcmVhZFgsIHRoaXMuc3RhZ2VDZW50ZXJZIC0gNDApLnNldFJhZGl1cygxMTUgKiB0aGlzLmxlYWRCYXNlU2NhbGUgKiAyKTtcblxuICAgIHRoaXMubGVhZFNwcml0ZS5zZXRQb3NpdGlvbih0aGlzLnN0YWdlQ2VudGVyWCwgdGhpcy5zdGFnZUNlbnRlclkpLnNldFNjYWxlKHRoaXMubGVhZEJhc2VTY2FsZSk7XG4gICAgdGhpcy5iYWNrdXBMZWZ0LnNldFBvc2l0aW9uKHRoaXMuc3RhZ2VDZW50ZXJYIC0gc3ByZWFkWCwgdGhpcy5zdGFnZUNlbnRlclkgLSA1Nikuc2V0U2NhbGUoYmFja3VwU2NhbGUpO1xuICAgIHRoaXMuYmFja3VwUmlnaHQuc2V0UG9zaXRpb24odGhpcy5zdGFnZUNlbnRlclggKyBzcHJlYWRYLCB0aGlzLnN0YWdlQ2VudGVyWSAtIDU2KS5zZXRTY2FsZShiYWNrdXBTY2FsZSk7XG5cbiAgICBjb25zdCByaXZhbFggPSB0aGlzLnN0YWdlQ2VudGVyWCArIHNwcmVhZFggKiAwLjkyO1xuICAgIGNvbnN0IHJpdmFsWSA9IHRoaXMuc3RhZ2VDZW50ZXJZICsgNTY7XG4gICAgdGhpcy5yaXZhbEF1cmEuc2V0UG9zaXRpb24ocml2YWxYLCByaXZhbFkpLnNldFJhZGl1cyg5OCAqIHJpdmFsU2NhbGUgKiAxLjgpO1xuICAgIHRoaXMucml2YWxTcHJpdGUuc2V0UG9zaXRpb24ocml2YWxYLCByaXZhbFkpLnNldFNjYWxlKHJpdmFsU2NhbGUpO1xuICAgIHRoaXMucml2YWxUYWcuc2V0UG9zaXRpb24ocml2YWxYLCByaXZhbFkgLSAxMTUgKiByaXZhbFNjYWxlICogMS40KTtcblxuICAgIHRoaXMuYm9vbWJveExlZnQuc2V0UG9zaXRpb24odGhpcy5zdGFnZUNlbnRlclggLSBzcHJlYWRYICogMS4xNSwgdGhpcy5zdGFnZUNlbnRlclkgLSAxNDAgKiB0aGlzLmxlYWRCYXNlU2NhbGUgKiAxLjgpO1xuICAgIHRoaXMuYm9vbWJveFJpZ2h0LnNldFBvc2l0aW9uKHRoaXMuc3RhZ2VDZW50ZXJYICsgc3ByZWFkWCAqIDEuMTUsIHRoaXMuc3RhZ2VDZW50ZXJZIC0gMTQwICogdGhpcy5sZWFkQmFzZVNjYWxlICogMS44KTtcblxuICAgIC8vIERyYXcgUmh5dGhtIEhpZ2h3YXlcbiAgICB0aGlzLmhpZ2h3YXlCZy5jbGVhcigpO1xuICAgIHRoaXMuaGlnaHdheUJnLmZpbGxTdHlsZSgweDFiMDgzOCwgMC44Mik7XG4gICAgdGhpcy5oaWdod2F5QmcuZmlsbFJvdW5kZWRSZWN0KHRoaXMuaGlnaHdheVgsIHRoaXMuaGlnaHdheVRvcCwgdGhpcy5oaWdod2F5VywgdGhpcy5oaWdod2F5Qm90dG9tIC0gdGhpcy5oaWdod2F5VG9wLCAxOCk7XG4gICAgdGhpcy5oaWdod2F5QmcubGluZVN0eWxlKDQsIDB4ZmY1ZWJjLCAwLjk1KTtcbiAgICB0aGlzLmhpZ2h3YXlCZy5zdHJva2VSb3VuZGVkUmVjdCh0aGlzLmhpZ2h3YXlYLCB0aGlzLmhpZ2h3YXlUb3AsIHRoaXMuaGlnaHdheVcsIHRoaXMuaGlnaHdheUJvdHRvbSAtIHRoaXMuaGlnaHdheVRvcCwgMTgpO1xuXG4gICAgLy8gU3VidGxlIHZlcnRpY2FsIGxhbmUgZGl2aWRlcnMgKyBoaXQgbGluZVxuICAgIGNvbnN0IGNvbFcgPSB0aGlzLmhpZ2h3YXlXIC8gNDtcbiAgICB0aGlzLmhpZ2h3YXlCZy5saW5lU3R5bGUoMiwgMHg0YjI0ODIsIDAuNyk7XG4gICAgZm9yIChsZXQgaSA9IDE7IGkgPCA0OyBpKyspIHtcbiAgICAgIGNvbnN0IGx4ID0gdGhpcy5oaWdod2F5WCArIGNvbFcgKiBpO1xuICAgICAgdGhpcy5oaWdod2F5QmcubGluZUJldHdlZW4obHgsIHRoaXMuaGlnaHdheVRvcCArIDEyLCBseCwgdGhpcy5oaWdod2F5Qm90dG9tIC0gMTIpO1xuICAgIH1cbiAgICB0aGlzLmhpZ2h3YXlCZy5saW5lU3R5bGUoMywgMHgzOGU4ZmYsIDAuNCk7XG4gICAgdGhpcy5oaWdod2F5QmcubGluZUJldHdlZW4odGhpcy5oaWdod2F5WCArIDEwLCB0aGlzLnJlY2VwdG9yWSwgdGhpcy5oaWdod2F5WCArIHRoaXMuaGlnaHdheVcgLSAxMCwgdGhpcy5yZWNlcHRvclkpO1xuXG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCA0OyBpKyspIHtcbiAgICAgIGNvbnN0IGN4ID0gdGhpcy5oaWdod2F5WCArIGNvbFcgKiAoaSArIDAuNSk7XG4gICAgICB0aGlzLmxhbmVDZW50ZXJzWFtpXSA9IGN4O1xuICAgICAgdGhpcy5yZWNlcHRvclJpbmdzW2ldLnNldFBvc2l0aW9uKGN4LCB0aGlzLnJlY2VwdG9yWSk7XG4gICAgICB0aGlzLnJlY2VwdG9yU3ByaXRlc1tpXS5zZXRQb3NpdGlvbihjeCwgdGhpcy5yZWNlcHRvclkpLnNldERpc3BsYXlTaXplKDU0LCA1NCk7XG4gICAgICB0aGlzLnJlY2VwdG9yTGFiZWxzW2ldLnNldFBvc2l0aW9uKGN4LCB0aGlzLnJlY2VwdG9yWSAtIDQ0KTtcbiAgICB9XG4gICAgdGhpcy5qdWRnbWVudFRleHQuc2V0UG9zaXRpb24odGhpcy5oaWdod2F5WCArIHRoaXMuaGlnaHdheVcgLyAyLCB0aGlzLnJlY2VwdG9yWSArIDYyKTtcblxuICAgIC8vIFBlcCBUYWxrIGJhbm5lciAoc2FmZSBtaWQtbGVmdCwgYXdheSBmcm9tIGJvdHRvbS1sZWZ0IG1vYmlsZSBnYW1lcGFkKVxuICAgIGNvbnN0IHNob3J0TGFuZHNjYXBlID0gIXBvcnRyYWl0ICYmIGggPCA1MDA7XG4gICAgY29uc3QgcGVwU2NhbGUgPSBzaG9ydExhbmRzY2FwZSA/IDAuNzIgOiBjb21wYWN0ID8gMC44NCA6IDEuMDtcbiAgICBjb25zdCBwZXBYID0gcG9ydHJhaXQgPyB3ICogMC41IDogTWF0aC5tYXgobGVmdFNhZmUgKyAxNzggKiBwZXBTY2FsZSwgdyAqIDAuMTYpO1xuICAgIGNvbnN0IHBlcFkgPSBwb3J0cmFpdCA/IHRvcFkgKyAxNTAgOiBzaG9ydExhbmRzY2FwZSA/IHRvcFkgKyAxMDQgOiBNYXRoLm1heCgxNTgsIGggKiAwLjIyKTtcbiAgICB0aGlzLnBlcENvbnRhaW5lci5zZXRQb3NpdGlvbihwZXBYLCBwZXBZKS5zZXRTY2FsZShwZXBTY2FsZSk7XG5cbiAgICAvLyBPdmVybGF5c1xuICAgIGNvbnN0IG92ZXJsYXlTY2FsZSA9IE1hdGgubWluKDEsICh3IC0gMzIpIC8gNTYwLCAoaCAtIDkwKSAvIDQ2MCk7XG4gICAgY29uc3QgdGl0bGVYID0gcG9ydHJhaXQgfHwgdyA8IDc2MCA/IHcgLyAyIDogdyAqIDAuNzI7XG4gICAgY29uc3QgdGl0bGVZID0gcG9ydHJhaXQgfHwgdyA8IDc2MCA/IGggLyAyIDogaCAqIDAuNTM7XG4gICAgdGhpcy50aXRsZU92ZXJsYXkuc2V0UG9zaXRpb24odGl0bGVYLCB0aXRsZVkpLnNldFNjYWxlKG92ZXJsYXlTY2FsZSk7XG4gICAgdGhpcy5nYW1lT3Zlck92ZXJsYXkuc2V0UG9zaXRpb24odyAvIDIsIGggLyAyKS5zZXRTY2FsZShvdmVybGF5U2NhbGUpO1xuICAgIHRoaXMucGF1c2VPdmVybGF5LnNldFBvc2l0aW9uKHcgLyAyLCBoIC8gMikuc2V0U2NhbGUob3ZlcmxheVNjYWxlKTtcbiAgICB0aGlzLnJld2luZEJhbm5lci5zZXRQb3NpdGlvbih3IC8gMiwgaCAvIDIpLnNldFNjYWxlKG92ZXJsYXlTY2FsZSk7XG4gIH1cblxuICBwdWJsaWMgZ2V0U3RhdGVTbmFwc2hvdCgpOiBHYW1lU3RhdGVTbmFwc2hvdCB7XG4gICAgY29uc3QgcHJvZ3Jlc3MgPVxuICAgICAgdGhpcy5yb3V0aW5lICYmIHRoaXMucm91dGluZS50b3RhbER1cmF0aW9uU2VjID4gMFxuICAgICAgICA/IE1hdGgubWF4KDAsIE1hdGgubWluKDEsIHRoaXMuc29uZ1RpbWVTZWMgLyB0aGlzLnJvdXRpbmUudG90YWxEdXJhdGlvblNlYykpXG4gICAgICAgIDogMDtcbiAgICByZXR1cm4ge1xuICAgICAgc2NyZWVuOiB0aGlzLnNjcmVlbixcbiAgICAgIHNjb3JlOiB0aGlzLnNjb3JlLFxuICAgICAgYmVzdFNjb3JlOiB0aGlzLmJlc3RSZWNvcmQuYmVzdFNjb3JlLFxuICAgICAgbGl2ZXM6IE1hdGgubWF4KDAsIE1hdGgucm91bmQodGhpcy5zdGFycyAqIDIpKSxcbiAgICAgIHN0YXJzOiBOdW1iZXIodGhpcy5zdGFycy50b0ZpeGVkKDIpKSxcbiAgICAgIGNvbWJvOiB0aGlzLmNvbWJvLFxuICAgICAgbWF4Q29tYm86IHRoaXMubWF4Q29tYm8sXG4gICAgICBoaXRzOiB0aGlzLmhpdHMsXG4gICAgICBtaXNzZXM6IHRoaXMubWlzc2VzLFxuICAgICAgZGlmZmljdWx0eTogdGhpcy5kaWZmaWN1bHR5LFxuICAgICAgcml2YWxBY3RpdmU6IHRoaXMucml2YWxBY3RpdmUsXG4gICAgICByZXN0YXJ0czogdGhpcy5yZXN0YXJ0cyxcbiAgICAgIHByb2dyZXNzOiBOdW1iZXIocHJvZ3Jlc3MudG9GaXhlZCgzKSksXG4gICAgICBzb25nVGltZVNlYzogTnVtYmVyKHRoaXMuc29uZ1RpbWVTZWMudG9GaXhlZCgzKSksXG4gICAgICBwbGF5ZXI6IHtcbiAgICAgICAgcG9zZTogdGhpcy5jdXJyZW50UG9zZSxcbiAgICAgICAgbGFzdExhbmU6IHRoaXMubGFzdExhbmUsXG4gICAgICAgIHg6IE1hdGgucm91bmQodGhpcy5sZWFkU3ByaXRlPy54IHx8IDApLFxuICAgICAgICB5OiBNYXRoLnJvdW5kKHRoaXMubGVhZFNwcml0ZT8ueSB8fCAwKSxcbiAgICAgIH0sXG4gICAgfTtcbiAgfVxufVxuIiwgImV4cG9ydCB0eXBlIFNmeE5hbWUgPVxuICB8ICd3aGlzdGxlJ1xuICB8ICdwZXJmZWN0J1xuICB8ICdncmVhdCdcbiAgfCAnbWlzcydcbiAgfCAncml2YWxfaG9ybidcbiAgfCAnY2hlZXInXG4gIHwgJ3VpX2NsaWNrJztcblxuY29uc3QgU0ZYX1VSTFM6IFJlY29yZDxTZnhOYW1lLCBzdHJpbmc+ID0ge1xuICB3aGlzdGxlOiAnYXNzZXRzL2F1ZGlvL3doaXN0bGUud2F2JyxcbiAgcGVyZmVjdDogJ2Fzc2V0cy9hdWRpby9wZXJmZWN0LndhdicsXG4gIGdyZWF0OiAnYXNzZXRzL2F1ZGlvL2dyZWF0LndhdicsXG4gIG1pc3M6ICdhc3NldHMvYXVkaW8vbWlzcy53YXYnLFxuICByaXZhbF9ob3JuOiAnYXNzZXRzL2F1ZGlvL3JpdmFsX2hvcm4ud2F2JyxcbiAgY2hlZXI6ICdhc3NldHMvYXVkaW8vY2hlZXIud2F2JyxcbiAgdWlfY2xpY2s6ICdhc3NldHMvYXVkaW8vdWlfY2xpY2sud2F2Jyxcbn07XG5cbi8vIDgwcyBGdW5reSBFbGVjdHJvIFNsYXAgQmFzcyAmIFN5bnRoIEhvb2sgU2VxdWVuY2VyXG4vLyBLZXkgb2YgRiBtaW5vciAoRjE9NDMuNjUsIEFiMT01MS45MSwgQmIxPTU4LjI3LCBDMj02NS40MSwgRWIyPTc3Ljc4LCBGMj04Ny4zMSwgQWIyPTEwMy44MywgQmIyPTExNi41NCwgQzM9MTMwLjgxKVxuLy8gMTYtc3RlcCBwYXR0ZXJuIHJlcGVhdGVkIG92ZXIgNC1iYXIgY2hvcmQgcHJvZ3Jlc3Npb246IEZtIC0+IERiIC0+IEViIC0+IEM3L0ZtXG5jb25zdCBDSE9SRF9ST09UUyA9IFs0My42NSwgMzQuNjUsIDM4Ljg5LCA0My42NV07IC8vIEYxLCBEYjEsIEViMSwgRjFcbmNvbnN0IENIT1JEX1NUQUJTOiBudW1iZXJbXVtdID0gW1xuICBbMzQ5LjIzLCA0MTUuMzAsIDUyMy4yNV0sIC8vIEZtIChGNCwgQWI0LCBDNSlcbiAgWzI3Ny4xOCwgMzQ5LjIzLCA0MTUuMzBdLCAvLyBEYiAoRGI0LCBGNCwgQWI0KVxuICBbMzExLjEzLCAzOTIuMDAsIDQ2Ni4xNl0sIC8vIEViIChFYjQsIEc0LCBCYjQpXG4gIFsyNjEuNjMsIDMyOS42MywgMzkyLjAwLCA0NjYuMTZdLCAvLyBDNyAoQzQsIEU0LCBHNCwgQmI0KVxuXTtcbmNvbnN0IExFQURfSE9PS19OT1RFUyA9IFtcbiAgNTIzLjI1LCAwLCA2MjIuMjUsIDAsIDY5OC40NiwgMCwgNjIyLjI1LCA1MjMuMjUsXG4gIDQ2Ni4xNiwgMCwgNDE1LjMwLCAwLCA0NjYuMTYsIDUyMy4yNSwgMCwgMCxcbiAgNjIyLjI1LCAwLCA2OTguNDYsIDAsIDgzMC42MSwgMCwgNjk4LjQ2LCA2MjIuMjUsXG4gIDU4Ny4zMywgNTIzLjI1LCA0NjYuMTYsIDAsIDUyMy4yNSwgMCwgNjk4LjQ2LCAwLFxuXTtcblxuZXhwb3J0IGNsYXNzIEF1ZGlvRW5naW5lIHtcbiAgcHJpdmF0ZSBjdHg6IEF1ZGlvQ29udGV4dCB8IG51bGwgPSBudWxsO1xuICBwcml2YXRlIG1hc3RlckdhaW46IEdhaW5Ob2RlIHwgbnVsbCA9IG51bGw7XG4gIHByaXZhdGUgbXVzaWNHYWluOiBHYWluTm9kZSB8IG51bGwgPSBudWxsO1xuICBwcml2YXRlIHNmeEdhaW46IEdhaW5Ob2RlIHwgbnVsbCA9IG51bGw7XG4gIHByaXZhdGUgbm9pc2VCdWZmZXI6IEF1ZGlvQnVmZmVyIHwgbnVsbCA9IG51bGw7XG4gIHByaXZhdGUgc2Z4QnVmZmVycyA9IG5ldyBNYXA8U2Z4TmFtZSwgQXVkaW9CdWZmZXI+KCk7XG4gIHByaXZhdGUgdGl0bGVJbnRyb0J1ZmZlcjogQXVkaW9CdWZmZXIgfCBudWxsID0gbnVsbDtcbiAgcHJpdmF0ZSB0aXRsZVNvdXJjZTogQXVkaW9CdWZmZXJTb3VyY2VOb2RlIHwgbnVsbCA9IG51bGw7XG5cbiAgcHJpdmF0ZSBtdXRlZCA9IGZhbHNlO1xuICBwcml2YXRlIHVubG9ja2VkID0gZmFsc2U7XG4gIHByaXZhdGUgbG9hZGluZ1N0YXJ0ZWQgPSBmYWxzZTtcblxuICAvLyBTZXF1ZW5jZXIgc3RhdGVcbiAgcHJpdmF0ZSBwbGF5aW5nID0gZmFsc2U7XG4gIHByaXZhdGUgcGF1c2VkID0gZmFsc2U7XG4gIHByaXZhdGUgYnBtID0gMTI0O1xuICBwcml2YXRlIG5leHRTdGVwVGltZSA9IDA7XG4gIHByaXZhdGUgY3VycmVudFN0ZXAgPSAwO1xuICBwcml2YXRlIGludGVuc2l0eSA9IDE7IC8vIDEgPSBub3JtYWwsIDIgPSByaXZhbCBvdmVyZHJpdmVcbiAgcHJpdmF0ZSB0aW1lcklkOiBudW1iZXIgfCBudWxsID0gbnVsbDtcblxuICBwdWJsaWMgaXNNdXRlZCgpOiBib29sZWFuIHtcbiAgICByZXR1cm4gdGhpcy5tdXRlZDtcbiAgfVxuXG4gIHB1YmxpYyBzZXRNdXRlZChtdXRlOiBib29sZWFuKTogdm9pZCB7XG4gICAgdGhpcy5tdXRlZCA9IG11dGU7XG4gICAgaWYgKHRoaXMubWFzdGVyR2FpbiAmJiB0aGlzLmN0eCkge1xuICAgICAgdGhpcy5tYXN0ZXJHYWluLmdhaW4uc2V0VGFyZ2V0QXRUaW1lKG11dGUgPyAwIDogMC44NSwgdGhpcy5jdHguY3VycmVudFRpbWUsIDAuMDIpO1xuICAgIH1cbiAgfVxuXG4gIHB1YmxpYyB0b2dnbGVNdXRlKCk6IGJvb2xlYW4ge1xuICAgIHRoaXMuc2V0TXV0ZWQoIXRoaXMubXV0ZWQpO1xuICAgIHJldHVybiB0aGlzLm11dGVkO1xuICB9XG5cbiAgcHVibGljIHVubG9jaygpOiB2b2lkIHtcbiAgICBpZiAoIXRoaXMuY3R4KSB7XG4gICAgICBjb25zdCBBdWRpb0N0eCA9IHdpbmRvdy5BdWRpb0NvbnRleHQgfHwgKHdpbmRvdyBhcyB1bmtub3duIGFzIHsgd2Via2l0QXVkaW9Db250ZXh0OiB0eXBlb2YgQXVkaW9Db250ZXh0IH0pLndlYmtpdEF1ZGlvQ29udGV4dDtcbiAgICAgIGlmICghQXVkaW9DdHgpIHJldHVybjtcbiAgICAgIHRoaXMuY3R4ID0gbmV3IEF1ZGlvQ3R4KCk7XG4gICAgICB0aGlzLm1hc3RlckdhaW4gPSB0aGlzLmN0eC5jcmVhdGVHYWluKCk7XG4gICAgICB0aGlzLm1hc3RlckdhaW4uZ2Fpbi52YWx1ZSA9IHRoaXMubXV0ZWQgPyAwIDogMC44NTtcbiAgICAgIHRoaXMubWFzdGVyR2Fpbi5jb25uZWN0KHRoaXMuY3R4LmRlc3RpbmF0aW9uKTtcblxuICAgICAgdGhpcy5tdXNpY0dhaW4gPSB0aGlzLmN0eC5jcmVhdGVHYWluKCk7XG4gICAgICB0aGlzLm11c2ljR2Fpbi5nYWluLnZhbHVlID0gMC43O1xuICAgICAgdGhpcy5tdXNpY0dhaW4uY29ubmVjdCh0aGlzLm1hc3RlckdhaW4pO1xuXG4gICAgICB0aGlzLnNmeEdhaW4gPSB0aGlzLmN0eC5jcmVhdGVHYWluKCk7XG4gICAgICB0aGlzLnNmeEdhaW4uZ2Fpbi52YWx1ZSA9IDAuODU7XG4gICAgICB0aGlzLnNmeEdhaW4uY29ubmVjdCh0aGlzLm1hc3RlckdhaW4pO1xuXG4gICAgICB0aGlzLm5vaXNlQnVmZmVyID0gdGhpcy5jcmVhdGVOb2lzZUJ1ZmZlcih0aGlzLmN0eCk7XG4gICAgfVxuXG4gICAgaWYgKHRoaXMuY3R4LnN0YXRlID09PSAnc3VzcGVuZGVkJykge1xuICAgICAgdm9pZCB0aGlzLmN0eC5yZXN1bWUoKTtcbiAgICB9XG4gICAgdGhpcy51bmxvY2tlZCA9IHRydWU7XG5cbiAgICBpZiAoIXRoaXMubG9hZGluZ1N0YXJ0ZWQpIHtcbiAgICAgIHRoaXMubG9hZGluZ1N0YXJ0ZWQgPSB0cnVlO1xuICAgICAgdm9pZCB0aGlzLnByZWxvYWRCdWZmZXJzKCk7XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSBjcmVhdGVOb2lzZUJ1ZmZlcihjdHg6IEF1ZGlvQ29udGV4dCk6IEF1ZGlvQnVmZmVyIHtcbiAgICBjb25zdCBsZW5ndGggPSBjdHguc2FtcGxlUmF0ZSAqIDEuMDtcbiAgICBjb25zdCBidWZmZXIgPSBjdHguY3JlYXRlQnVmZmVyKDEsIGxlbmd0aCwgY3R4LnNhbXBsZVJhdGUpO1xuICAgIGNvbnN0IGRhdGEgPSBidWZmZXIuZ2V0Q2hhbm5lbERhdGEoMCk7XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBsZW5ndGg7IGkrKykge1xuICAgICAgZGF0YVtpXSA9IE1hdGgucmFuZG9tKCkgKiAyIC0gMTtcbiAgICB9XG4gICAgcmV0dXJuIGJ1ZmZlcjtcbiAgfVxuXG4gIHByaXZhdGUgYXN5bmMgcHJlbG9hZEJ1ZmZlcnMoKTogUHJvbWlzZTx2b2lkPiB7XG4gICAgaWYgKCF0aGlzLmN0eCkgcmV0dXJuO1xuICAgIGNvbnN0IGVudHJpZXMgPSBPYmplY3QuZW50cmllcyhTRlhfVVJMUykgYXMgW1NmeE5hbWUsIHN0cmluZ11bXTtcbiAgICBhd2FpdCBQcm9taXNlLmFsbChcbiAgICAgIGVudHJpZXMubWFwKGFzeW5jIChbbmFtZSwgdXJsXSkgPT4ge1xuICAgICAgICB0cnkge1xuICAgICAgICAgIGNvbnN0IHJlc3AgPSBhd2FpdCBmZXRjaCh1cmwpO1xuICAgICAgICAgIGlmICghcmVzcC5vaykgcmV0dXJuO1xuICAgICAgICAgIGNvbnN0IGFyciA9IGF3YWl0IHJlc3AuYXJyYXlCdWZmZXIoKTtcbiAgICAgICAgICBpZiAodGhpcy5jdHgpIHtcbiAgICAgICAgICAgIGNvbnN0IGRlY29kZWQgPSBhd2FpdCB0aGlzLmN0eC5kZWNvZGVBdWRpb0RhdGEoYXJyKTtcbiAgICAgICAgICAgIHRoaXMuc2Z4QnVmZmVycy5zZXQobmFtZSwgZGVjb2RlZCk7XG4gICAgICAgICAgfVxuICAgICAgICB9IGNhdGNoIHtcbiAgICAgICAgICAvLyBJZ25vcmUgZGVjb2RlIGVycm9ycyBpbiByZXN0cmljdGVkIGVudmlyb25tZW50c1xuICAgICAgICB9XG4gICAgICB9KVxuICAgICk7XG5cbiAgICB0cnkge1xuICAgICAgY29uc3QgcmVzcCA9IGF3YWl0IGZldGNoKCdhc3NldHMvYXVkaW8vc3R1ZGlvX3RoZW1lX2ludHJvLndhdicpO1xuICAgICAgaWYgKHJlc3Aub2sgJiYgdGhpcy5jdHgpIHtcbiAgICAgICAgY29uc3QgYXJyID0gYXdhaXQgcmVzcC5hcnJheUJ1ZmZlcigpO1xuICAgICAgICB0aGlzLnRpdGxlSW50cm9CdWZmZXIgPSBhd2FpdCB0aGlzLmN0eC5kZWNvZGVBdWRpb0RhdGEoYXJyKTtcbiAgICAgIH1cbiAgICB9IGNhdGNoIHtcbiAgICAgIC8vIE9wdGlvbmFsIHRpdGxlIGxvb3BcbiAgICB9XG4gIH1cblxuICBwdWJsaWMgc3RhcnRUaXRsZUxvb3AoKTogdm9pZCB7XG4gICAgdGhpcy51bmxvY2soKTtcbiAgICBpZiAoIXRoaXMuY3R4IHx8ICF0aGlzLm11c2ljR2FpbiB8fCAhdGhpcy50aXRsZUludHJvQnVmZmVyIHx8IHRoaXMudGl0bGVTb3VyY2UgfHwgdGhpcy5wbGF5aW5nKSByZXR1cm47XG4gICAgdHJ5IHtcbiAgICAgIGNvbnN0IHNyYyA9IHRoaXMuY3R4LmNyZWF0ZUJ1ZmZlclNvdXJjZSgpO1xuICAgICAgc3JjLmJ1ZmZlciA9IHRoaXMudGl0bGVJbnRyb0J1ZmZlcjtcbiAgICAgIHNyYy5sb29wID0gdHJ1ZTtcbiAgICAgIGNvbnN0IGcgPSB0aGlzLmN0eC5jcmVhdGVHYWluKCk7XG4gICAgICBnLmdhaW4udmFsdWUgPSAwLjM1O1xuICAgICAgc3JjLmNvbm5lY3QoZyk7XG4gICAgICBnLmNvbm5lY3QodGhpcy5tdXNpY0dhaW4pO1xuICAgICAgc3JjLnN0YXJ0KCk7XG4gICAgICB0aGlzLnRpdGxlU291cmNlID0gc3JjO1xuICAgIH0gY2F0Y2gge1xuICAgICAgLy8gSWdub3JlIGlmIHVuYWJsZSB0byBzdGFydFxuICAgIH1cbiAgfVxuXG4gIHB1YmxpYyBzdG9wVGl0bGVMb29wKCk6IHZvaWQge1xuICAgIGlmICh0aGlzLnRpdGxlU291cmNlKSB7XG4gICAgICB0cnkge1xuICAgICAgICB0aGlzLnRpdGxlU291cmNlLnN0b3AoKTtcbiAgICAgICAgdGhpcy50aXRsZVNvdXJjZS5kaXNjb25uZWN0KCk7XG4gICAgICB9IGNhdGNoIHtcbiAgICAgICAgLy8gSWdub3JlXG4gICAgICB9XG4gICAgICB0aGlzLnRpdGxlU291cmNlID0gbnVsbDtcbiAgICB9XG4gIH1cblxuICBwdWJsaWMgcGxheVNmeChuYW1lOiBTZnhOYW1lLCB2b2x1bWUgPSAwLjc1KTogdm9pZCB7XG4gICAgaWYgKCF0aGlzLnVubG9ja2VkKSB0aGlzLnVubG9jaygpO1xuICAgIGlmICghdGhpcy5jdHggfHwgIXRoaXMuc2Z4R2FpbiB8fCB0aGlzLm11dGVkKSByZXR1cm47XG5cbiAgICBjb25zdCBidWYgPSB0aGlzLnNmeEJ1ZmZlcnMuZ2V0KG5hbWUpO1xuICAgIGlmIChidWYpIHtcbiAgICAgIGNvbnN0IHNyYyA9IHRoaXMuY3R4LmNyZWF0ZUJ1ZmZlclNvdXJjZSgpO1xuICAgICAgc3JjLmJ1ZmZlciA9IGJ1ZjtcbiAgICAgIGNvbnN0IGcgPSB0aGlzLmN0eC5jcmVhdGVHYWluKCk7XG4gICAgICBnLmdhaW4udmFsdWUgPSB2b2x1bWU7XG4gICAgICBzcmMuY29ubmVjdChnKTtcbiAgICAgIGcuY29ubmVjdCh0aGlzLnNmeEdhaW4pO1xuICAgICAgc3JjLnN0YXJ0KCk7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgLy8gSW1tZWRpYXRlIHByb2NlZHVyYWwgZmFsbGJhY2sgaWYgV0FWIGlzIHN0aWxsIGxvYWRpbmdcbiAgICBjb25zdCBub3cgPSB0aGlzLmN0eC5jdXJyZW50VGltZTtcbiAgICBjb25zdCBvc2MgPSB0aGlzLmN0eC5jcmVhdGVPc2NpbGxhdG9yKCk7XG4gICAgY29uc3QgZyA9IHRoaXMuY3R4LmNyZWF0ZUdhaW4oKTtcbiAgICBvc2MudHlwZSA9IG5hbWUgPT09ICdtaXNzJyA/ICdzYXd0b290aCcgOiAndHJpYW5nbGUnO1xuICAgIGNvbnN0IGYgPSBuYW1lID09PSAncGVyZmVjdCcgPyAxMDQ2IDogbmFtZSA9PT0gJ2dyZWF0JyA/IDc4NCA6IG5hbWUgPT09ICdtaXNzJyA/IDE4MCA6IDg4MDtcbiAgICBvc2MuZnJlcXVlbmN5LnNldFZhbHVlQXRUaW1lKGYsIG5vdyk7XG4gICAgZy5nYWluLnNldFZhbHVlQXRUaW1lKDAuMTggKiB2b2x1bWUsIG5vdyk7XG4gICAgZy5nYWluLmV4cG9uZW50aWFsUmFtcFRvVmFsdWVBdFRpbWUoMC4wMDEsIG5vdyArIDAuMTQpO1xuICAgIG9zYy5jb25uZWN0KGcpO1xuICAgIGcuY29ubmVjdCh0aGlzLnNmeEdhaW4pO1xuICAgIG9zYy5zdGFydChub3cpO1xuICAgIG9zYy5zdG9wKG5vdyArIDAuMTUpO1xuICB9XG5cbiAgcHVibGljIHN0YXJ0U2VxdWVuY2VyKGJwbTogbnVtYmVyKTogdm9pZCB7XG4gICAgdGhpcy51bmxvY2soKTtcbiAgICB0aGlzLnN0b3BUaXRsZUxvb3AoKTtcbiAgICB0aGlzLnN0b3BTZXF1ZW5jZXIoKTtcbiAgICB0aGlzLmJwbSA9IGJwbTtcbiAgICB0aGlzLmludGVuc2l0eSA9IDE7XG4gICAgdGhpcy5jdXJyZW50U3RlcCA9IDA7XG4gICAgdGhpcy5wYXVzZWQgPSBmYWxzZTtcbiAgICB0aGlzLnBsYXlpbmcgPSB0cnVlO1xuICAgIGlmICghdGhpcy5jdHgpIHJldHVybjtcbiAgICB0aGlzLm5leHRTdGVwVGltZSA9IHRoaXMuY3R4LmN1cnJlbnRUaW1lICsgMC4wNTtcbiAgICB0aGlzLnRpbWVySWQgPSB3aW5kb3cuc2V0SW50ZXJ2YWwoKCkgPT4gdGhpcy5zY2hlZHVsZXJUaWNrKCksIDI1KTtcbiAgfVxuXG4gIHB1YmxpYyBzZXRCcG0oYnBtOiBudW1iZXIpOiB2b2lkIHtcbiAgICB0aGlzLmJwbSA9IGJwbTtcbiAgfVxuXG4gIHB1YmxpYyBzZXRJbnRlbnNpdHkobGV2ZWw6IDEgfCAyKTogdm9pZCB7XG4gICAgdGhpcy5pbnRlbnNpdHkgPSBsZXZlbDtcbiAgfVxuXG4gIHB1YmxpYyBzZXRQYXVzZWQocGF1c2U6IGJvb2xlYW4pOiB2b2lkIHtcbiAgICB0aGlzLnBhdXNlZCA9IHBhdXNlO1xuICAgIGlmICghcGF1c2UgJiYgdGhpcy5jdHggJiYgdGhpcy5wbGF5aW5nKSB7XG4gICAgICB0aGlzLm5leHRTdGVwVGltZSA9IHRoaXMuY3R4LmN1cnJlbnRUaW1lICsgMC4wNDtcbiAgICB9XG4gIH1cblxuICBwdWJsaWMgc3RvcFNlcXVlbmNlcigpOiB2b2lkIHtcbiAgICB0aGlzLnBsYXlpbmcgPSBmYWxzZTtcbiAgICBpZiAodGhpcy50aW1lcklkICE9PSBudWxsKSB7XG4gICAgICB3aW5kb3cuY2xlYXJJbnRlcnZhbCh0aGlzLnRpbWVySWQpO1xuICAgICAgdGhpcy50aW1lcklkID0gbnVsbDtcbiAgICB9XG4gIH1cblxuICBwcml2YXRlIHNjaGVkdWxlclRpY2soKTogdm9pZCB7XG4gICAgaWYgKCF0aGlzLnBsYXlpbmcgfHwgdGhpcy5wYXVzZWQgfHwgIXRoaXMuY3R4IHx8ICF0aGlzLm11c2ljR2FpbikgcmV0dXJuO1xuICAgIGNvbnN0IHN0ZXBEdXJhdGlvbiA9IDYwIC8gdGhpcy5icG0gLyA0OyAvLyAxNnRoIG5vdGVcbiAgICB3aGlsZSAodGhpcy5uZXh0U3RlcFRpbWUgPCB0aGlzLmN0eC5jdXJyZW50VGltZSArIDAuMTIpIHtcbiAgICAgIHRoaXMuc2NoZWR1bGVTdGVwKHRoaXMuY3VycmVudFN0ZXAsIHRoaXMubmV4dFN0ZXBUaW1lLCBzdGVwRHVyYXRpb24pO1xuICAgICAgdGhpcy5uZXh0U3RlcFRpbWUgKz0gc3RlcER1cmF0aW9uO1xuICAgICAgdGhpcy5jdXJyZW50U3RlcCsrO1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgc2NoZWR1bGVTdGVwKHN0ZXA6IG51bWJlciwgdGltZTogbnVtYmVyLCBzdGVwRHVyOiBudW1iZXIpOiB2b2lkIHtcbiAgICBpZiAoIXRoaXMuY3R4IHx8ICF0aGlzLm11c2ljR2FpbikgcmV0dXJuO1xuICAgIGNvbnN0IHN0ZXBJbkJhciA9IHN0ZXAgJSAxNjtcbiAgICBjb25zdCBiYXJJbmRleCA9IE1hdGguZmxvb3Ioc3RlcCAvIDE2KSAlIDQ7XG4gICAgY29uc3Qgcm9vdCA9IENIT1JEX1JPT1RTW2JhckluZGV4XTtcblxuICAgIC8vIDEuIFB1bmNoeSA4MHMgRm91ci1vbi10aGUtRmxvb3IgS2lja1xuICAgIGlmIChzdGVwSW5CYXIgJSA0ID09PSAwKSB7XG4gICAgICB0aGlzLnRyaWdnZXJLaWNrKHRpbWUpO1xuICAgIH1cblxuICAgIC8vIDIuIEdhdGVkIFJldmVyYiA4MHMgU25hcmUgb24gYmVhdHMgMiAmIDQgKHBsdXMgZmlsbCBvbiBzdGVwIDE1IGV2ZXJ5IDR0aCBiYXIpXG4gICAgaWYgKHN0ZXBJbkJhciA9PT0gNCB8fCBzdGVwSW5CYXIgPT09IDEyIHx8IChiYXJJbmRleCA9PT0gMyAmJiBzdGVwSW5CYXIgPT09IDE1KSkge1xuICAgICAgdGhpcy50cmlnZ2VyU25hcmUodGltZSwgc3RlcEluQmFyID09PSAxNSA/IDAuNSA6IDAuOSk7XG4gICAgfVxuXG4gICAgLy8gMy4gQ3Jpc3AgSGktSGF0cyAob2ZmYmVhdCBvcGVuIGhhdCArIDE2dGggcHVsc2UpXG4gICAgaWYgKHN0ZXBJbkJhciAlIDQgPT09IDIpIHtcbiAgICAgIHRoaXMudHJpZ2dlckhhdCh0aW1lLCB0cnVlKTtcbiAgICB9IGVsc2UgaWYgKHN0ZXBJbkJhciAlIDIgPT09IDEgfHwgdGhpcy5pbnRlbnNpdHkgPT09IDIpIHtcbiAgICAgIHRoaXMudHJpZ2dlckhhdCh0aW1lLCBmYWxzZSk7XG4gICAgfVxuXG4gICAgLy8gNC4gRnVua3kgRWxlY3RybyBTbGFwIEJhc3MgKHN5bmNvcGF0ZWQgdGh1bWIgc2xhcCArIG9jdGF2ZSBwb3AhKVxuICAgIC8vIFBhdHRlcm46IDAocm9vdCksIDIocm9vdCksIDMob2N0YXZlIHBvcCksIDYocm9vdCksIDcob2N0YXZlKSwgOChyb290KSwgMTAoZmlmdGgpLCAxMShvY3RhdmUgcG9wKSwgMTQoc2V2ZW50aCksIDE1KHBvcClcbiAgICBjb25zdCBiYXNzTWFwOiBSZWNvcmQ8bnVtYmVyLCB7IG11bHQ6IG51bWJlcjsgcG9wOiBib29sZWFuIH0+ID0ge1xuICAgICAgMDogeyBtdWx0OiAxLCBwb3A6IGZhbHNlIH0sXG4gICAgICAyOiB7IG11bHQ6IDEsIHBvcDogZmFsc2UgfSxcbiAgICAgIDM6IHsgbXVsdDogMiwgcG9wOiB0cnVlIH0sXG4gICAgICA2OiB7IG11bHQ6IDEsIHBvcDogZmFsc2UgfSxcbiAgICAgIDc6IHsgbXVsdDogMiwgcG9wOiB0cnVlIH0sXG4gICAgICA4OiB7IG11bHQ6IDEsIHBvcDogZmFsc2UgfSxcbiAgICAgIDEwOiB7IG11bHQ6IDEuNSwgcG9wOiBmYWxzZSB9LFxuICAgICAgMTE6IHsgbXVsdDogMiwgcG9wOiB0cnVlIH0sXG4gICAgICAxNDogeyBtdWx0OiAxLjc4LCBwb3A6IGZhbHNlIH0sXG4gICAgICAxNTogeyBtdWx0OiAyLCBwb3A6IHRydWUgfSxcbiAgICB9O1xuICAgIGNvbnN0IGJhc3NOb3RlID0gYmFzc01hcFtzdGVwSW5CYXJdO1xuICAgIGlmIChiYXNzTm90ZSkge1xuICAgICAgdGhpcy50cmlnZ2VyU2xhcEJhc3ModGltZSwgcm9vdCAqIGJhc3NOb3RlLm11bHQsIHN0ZXBEdXIgKiAoYmFzc05vdGUucG9wID8gMC44IDogMS4zKSwgYmFzc05vdGUucG9wKTtcbiAgICB9XG5cbiAgICAvLyA1LiBCcmlnaHQgODBzIFN5bnRoIEJyYXNzIFN0YWJzXG4gICAgaWYgKHN0ZXBJbkJhciA9PT0gMCB8fCBzdGVwSW5CYXIgPT09IDYgfHwgc3RlcEluQmFyID09PSAxMCB8fCAodGhpcy5pbnRlbnNpdHkgPT09IDIgJiYgc3RlcEluQmFyID09PSAxNCkpIHtcbiAgICAgIGNvbnN0IGNob3JkID0gQ0hPUkRfU1RBQlNbYmFySW5kZXhdO1xuICAgICAgdGhpcy50cmlnZ2VyU3ludGhTdGFiKHRpbWUsIGNob3JkLCBzdGVwRHVyICogMS42KTtcbiAgICB9XG5cbiAgICAvLyA2LiBDYXRjaHkgODBzIFN5bnRoIExlYWQgSG9vayAoMi1iYXIgbWVsb2R5IHBocmFzZSlcbiAgICBjb25zdCBob29rSWR4ID0gc3RlcCAlIExFQURfSE9PS19OT1RFUy5sZW5ndGg7XG4gICAgY29uc3QgaG9va0ZyZXEgPSBMRUFEX0hPT0tfTk9URVNbaG9va0lkeF07XG4gICAgaWYgKGhvb2tGcmVxID4gMCkge1xuICAgICAgY29uc3Qgb2N0YXZlQm9vc3QgPSB0aGlzLmludGVuc2l0eSA9PT0gMiA/IDEuMCA6IDEuMDtcbiAgICAgIHRoaXMudHJpZ2dlclN5bnRoTGVhZCh0aW1lLCBob29rRnJlcSAqIG9jdGF2ZUJvb3N0LCBzdGVwRHVyICogMS40NSk7XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSB0cmlnZ2VyS2ljayh0aW1lOiBudW1iZXIpOiB2b2lkIHtcbiAgICBpZiAoIXRoaXMuY3R4IHx8ICF0aGlzLm11c2ljR2FpbikgcmV0dXJuO1xuICAgIGNvbnN0IG9zYyA9IHRoaXMuY3R4LmNyZWF0ZU9zY2lsbGF0b3IoKTtcbiAgICBjb25zdCBnID0gdGhpcy5jdHguY3JlYXRlR2FpbigpO1xuICAgIG9zYy50eXBlID0gJ3NpbmUnO1xuICAgIG9zYy5mcmVxdWVuY3kuc2V0VmFsdWVBdFRpbWUoMTQ1LCB0aW1lKTtcbiAgICBvc2MuZnJlcXVlbmN5LmV4cG9uZW50aWFsUmFtcFRvVmFsdWVBdFRpbWUoNDQsIHRpbWUgKyAwLjA5KTtcbiAgICBnLmdhaW4uc2V0VmFsdWVBdFRpbWUoMC41NSwgdGltZSk7XG4gICAgZy5nYWluLmV4cG9uZW50aWFsUmFtcFRvVmFsdWVBdFRpbWUoMC4wMDEsIHRpbWUgKyAwLjE2KTtcbiAgICBvc2MuY29ubmVjdChnKTtcbiAgICBnLmNvbm5lY3QodGhpcy5tdXNpY0dhaW4pO1xuICAgIG9zYy5zdGFydCh0aW1lKTtcbiAgICBvc2Muc3RvcCh0aW1lICsgMC4xNyk7XG4gIH1cblxuICBwcml2YXRlIHRyaWdnZXJTbmFyZSh0aW1lOiBudW1iZXIsIGxldmVsID0gMC45KTogdm9pZCB7XG4gICAgaWYgKCF0aGlzLmN0eCB8fCAhdGhpcy5tdXNpY0dhaW4gfHwgIXRoaXMubm9pc2VCdWZmZXIpIHJldHVybjtcbiAgICAvLyBOb2lzZSBidXJzdCAoZ2F0ZWQgODBzIHNuYXJlKVxuICAgIGNvbnN0IHNyYyA9IHRoaXMuY3R4LmNyZWF0ZUJ1ZmZlclNvdXJjZSgpO1xuICAgIHNyYy5idWZmZXIgPSB0aGlzLm5vaXNlQnVmZmVyO1xuICAgIGNvbnN0IGZpbHRlciA9IHRoaXMuY3R4LmNyZWF0ZUJpcXVhZEZpbHRlcigpO1xuICAgIGZpbHRlci50eXBlID0gJ2JhbmRwYXNzJztcbiAgICBmaWx0ZXIuZnJlcXVlbmN5LnNldFZhbHVlQXRUaW1lKDE4MDAsIHRpbWUpO1xuICAgIGZpbHRlci5RLnZhbHVlID0gMC45O1xuICAgIGNvbnN0IGcgPSB0aGlzLmN0eC5jcmVhdGVHYWluKCk7XG4gICAgZy5nYWluLnNldFZhbHVlQXRUaW1lKDAuMzIgKiBsZXZlbCwgdGltZSk7XG4gICAgZy5nYWluLnNldFZhbHVlQXRUaW1lKDAuMjQgKiBsZXZlbCwgdGltZSArIDAuMDYpO1xuICAgIGcuZ2Fpbi5leHBvbmVudGlhbFJhbXBUb1ZhbHVlQXRUaW1lKDAuMDAxLCB0aW1lICsgMC4xNCk7XG4gICAgc3JjLmNvbm5lY3QoZmlsdGVyKTtcbiAgICBmaWx0ZXIuY29ubmVjdChnKTtcbiAgICBnLmNvbm5lY3QodGhpcy5tdXNpY0dhaW4pO1xuICAgIHNyYy5zdGFydCh0aW1lKTtcbiAgICBzcmMuc3RvcCh0aW1lICsgMC4xNSk7XG5cbiAgICAvLyBTbmFwcHkgYm9keSB0b25lXG4gICAgY29uc3Qgb3NjID0gdGhpcy5jdHguY3JlYXRlT3NjaWxsYXRvcigpO1xuICAgIGNvbnN0IG9nID0gdGhpcy5jdHguY3JlYXRlR2FpbigpO1xuICAgIG9zYy50eXBlID0gJ3RyaWFuZ2xlJztcbiAgICBvc2MuZnJlcXVlbmN5LnNldFZhbHVlQXRUaW1lKDIxMCwgdGltZSk7XG4gICAgb3NjLmZyZXF1ZW5jeS5leHBvbmVudGlhbFJhbXBUb1ZhbHVlQXRUaW1lKDExMCwgdGltZSArIDAuMDYpO1xuICAgIG9nLmdhaW4uc2V0VmFsdWVBdFRpbWUoMC4yMiAqIGxldmVsLCB0aW1lKTtcbiAgICBvZy5nYWluLmV4cG9uZW50aWFsUmFtcFRvVmFsdWVBdFRpbWUoMC4wMDEsIHRpbWUgKyAwLjA4KTtcbiAgICBvc2MuY29ubmVjdChvZyk7XG4gICAgb2cuY29ubmVjdCh0aGlzLm11c2ljR2Fpbik7XG4gICAgb3NjLnN0YXJ0KHRpbWUpO1xuICAgIG9zYy5zdG9wKHRpbWUgKyAwLjA5KTtcbiAgfVxuXG4gIHByaXZhdGUgdHJpZ2dlckhhdCh0aW1lOiBudW1iZXIsIG9wZW46IGJvb2xlYW4pOiB2b2lkIHtcbiAgICBpZiAoIXRoaXMuY3R4IHx8ICF0aGlzLm11c2ljR2FpbiB8fCAhdGhpcy5ub2lzZUJ1ZmZlcikgcmV0dXJuO1xuICAgIGNvbnN0IHNyYyA9IHRoaXMuY3R4LmNyZWF0ZUJ1ZmZlclNvdXJjZSgpO1xuICAgIHNyYy5idWZmZXIgPSB0aGlzLm5vaXNlQnVmZmVyO1xuICAgIGNvbnN0IGhwID0gdGhpcy5jdHguY3JlYXRlQmlxdWFkRmlsdGVyKCk7XG4gICAgaHAudHlwZSA9ICdoaWdocGFzcyc7XG4gICAgaHAuZnJlcXVlbmN5LnNldFZhbHVlQXRUaW1lKDcyMDAsIHRpbWUpO1xuICAgIGNvbnN0IGcgPSB0aGlzLmN0eC5jcmVhdGVHYWluKCk7XG4gICAgY29uc3QgZHVyID0gb3BlbiA/IDAuMTEgOiAwLjA0O1xuICAgIGcuZ2Fpbi5zZXRWYWx1ZUF0VGltZShvcGVuID8gMC4xMyA6IDAuMDcsIHRpbWUpO1xuICAgIGcuZ2Fpbi5leHBvbmVudGlhbFJhbXBUb1ZhbHVlQXRUaW1lKDAuMDAxLCB0aW1lICsgZHVyKTtcbiAgICBzcmMuY29ubmVjdChocCk7XG4gICAgaHAuY29ubmVjdChnKTtcbiAgICBnLmNvbm5lY3QodGhpcy5tdXNpY0dhaW4pO1xuICAgIHNyYy5zdGFydCh0aW1lKTtcbiAgICBzcmMuc3RvcCh0aW1lICsgZHVyICsgMC4wMSk7XG4gIH1cblxuICBwcml2YXRlIHRyaWdnZXJTbGFwQmFzcyh0aW1lOiBudW1iZXIsIGZyZXE6IG51bWJlciwgZHVyOiBudW1iZXIsIHBvcDogYm9vbGVhbik6IHZvaWQge1xuICAgIGlmICghdGhpcy5jdHggfHwgIXRoaXMubXVzaWNHYWluKSByZXR1cm47XG4gICAgY29uc3Qgb3NjMSA9IHRoaXMuY3R4LmNyZWF0ZU9zY2lsbGF0b3IoKTtcbiAgICBjb25zdCBvc2MyID0gdGhpcy5jdHguY3JlYXRlT3NjaWxsYXRvcigpO1xuICAgIG9zYzEudHlwZSA9ICdzYXd0b290aCc7XG4gICAgb3NjMi50eXBlID0gJ3NxdWFyZSc7XG4gICAgb3NjMS5mcmVxdWVuY3kuc2V0VmFsdWVBdFRpbWUoZnJlcSwgdGltZSk7XG4gICAgb3NjMi5mcmVxdWVuY3kuc2V0VmFsdWVBdFRpbWUoZnJlcSAqIDEuMDA0LCB0aW1lKTtcblxuICAgIGNvbnN0IGZpbHRlciA9IHRoaXMuY3R4LmNyZWF0ZUJpcXVhZEZpbHRlcigpO1xuICAgIGZpbHRlci50eXBlID0gJ2xvd3Bhc3MnO1xuICAgIGZpbHRlci5RLnZhbHVlID0gcG9wID8gOC41IDogNS41O1xuICAgIC8vIFNsYXAgYmFzcyByZXNvbmFudCBmaWx0ZXIgcGx1Y2shXG4gICAgZmlsdGVyLmZyZXF1ZW5jeS5zZXRWYWx1ZUF0VGltZShwb3AgPyAzMjAwIDogMTkwMCwgdGltZSk7XG4gICAgZmlsdGVyLmZyZXF1ZW5jeS5leHBvbmVudGlhbFJhbXBUb1ZhbHVlQXRUaW1lKDIyMCwgdGltZSArIE1hdGgubWluKGR1ciwgMC4xNikpO1xuXG4gICAgY29uc3QgZyA9IHRoaXMuY3R4LmNyZWF0ZUdhaW4oKTtcbiAgICBnLmdhaW4uc2V0VmFsdWVBdFRpbWUocG9wID8gMC4yOCA6IDAuMzQsIHRpbWUpO1xuICAgIGcuZ2Fpbi5leHBvbmVudGlhbFJhbXBUb1ZhbHVlQXRUaW1lKDAuMDAxLCB0aW1lICsgZHVyKTtcblxuICAgIG9zYzEuY29ubmVjdChmaWx0ZXIpO1xuICAgIG9zYzIuY29ubmVjdChmaWx0ZXIpO1xuICAgIGZpbHRlci5jb25uZWN0KGcpO1xuICAgIGcuY29ubmVjdCh0aGlzLm11c2ljR2Fpbik7XG4gICAgb3NjMS5zdGFydCh0aW1lKTtcbiAgICBvc2MyLnN0YXJ0KHRpbWUpO1xuICAgIG9zYzEuc3RvcCh0aW1lICsgZHVyICsgMC4wMik7XG4gICAgb3NjMi5zdG9wKHRpbWUgKyBkdXIgKyAwLjAyKTtcbiAgfVxuXG4gIHByaXZhdGUgdHJpZ2dlclN5bnRoU3RhYih0aW1lOiBudW1iZXIsIGZyZXFzOiBudW1iZXJbXSwgZHVyOiBudW1iZXIpOiB2b2lkIHtcbiAgICBpZiAoIXRoaXMuY3R4IHx8ICF0aGlzLm11c2ljR2FpbikgcmV0dXJuO1xuICAgIGNvbnN0IGZpbHRlciA9IHRoaXMuY3R4LmNyZWF0ZUJpcXVhZEZpbHRlcigpO1xuICAgIGZpbHRlci50eXBlID0gJ2xvd3Bhc3MnO1xuICAgIGZpbHRlci5mcmVxdWVuY3kuc2V0VmFsdWVBdFRpbWUoMjYwMCwgdGltZSk7XG4gICAgZmlsdGVyLmZyZXF1ZW5jeS5leHBvbmVudGlhbFJhbXBUb1ZhbHVlQXRUaW1lKDc1MCwgdGltZSArIGR1cik7XG5cbiAgICBjb25zdCBnID0gdGhpcy5jdHguY3JlYXRlR2FpbigpO1xuICAgIGcuZ2Fpbi5zZXRWYWx1ZUF0VGltZSgwLjA2LCB0aW1lKTtcbiAgICBnLmdhaW4uZXhwb25lbnRpYWxSYW1wVG9WYWx1ZUF0VGltZSgwLjAwMSwgdGltZSArIGR1cik7XG4gICAgZmlsdGVyLmNvbm5lY3QoZyk7XG4gICAgZy5jb25uZWN0KHRoaXMubXVzaWNHYWluKTtcblxuICAgIGZvciAoY29uc3QgZiBvZiBmcmVxcykge1xuICAgICAgY29uc3Qgb3NjID0gdGhpcy5jdHguY3JlYXRlT3NjaWxsYXRvcigpO1xuICAgICAgb3NjLnR5cGUgPSAnc2F3dG9vdGgnO1xuICAgICAgb3NjLmZyZXF1ZW5jeS5zZXRWYWx1ZUF0VGltZShmLCB0aW1lKTtcbiAgICAgIG9zYy5jb25uZWN0KGZpbHRlcik7XG4gICAgICBvc2Muc3RhcnQodGltZSk7XG4gICAgICBvc2Muc3RvcCh0aW1lICsgZHVyICsgMC4wMik7XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSB0cmlnZ2VyU3ludGhMZWFkKHRpbWU6IG51bWJlciwgZnJlcTogbnVtYmVyLCBkdXI6IG51bWJlcik6IHZvaWQge1xuICAgIGlmICghdGhpcy5jdHggfHwgIXRoaXMubXVzaWNHYWluKSByZXR1cm47XG4gICAgY29uc3Qgb3NjID0gdGhpcy5jdHguY3JlYXRlT3NjaWxsYXRvcigpO1xuICAgIG9zYy50eXBlID0gJ3NxdWFyZSc7XG4gICAgb3NjLmZyZXF1ZW5jeS5zZXRWYWx1ZUF0VGltZShmcmVxLCB0aW1lKTtcbiAgICBjb25zdCBmaWx0ZXIgPSB0aGlzLmN0eC5jcmVhdGVCaXF1YWRGaWx0ZXIoKTtcbiAgICBmaWx0ZXIudHlwZSA9ICdsb3dwYXNzJztcbiAgICBmaWx0ZXIuZnJlcXVlbmN5LnNldFZhbHVlQXRUaW1lKDM0MDAsIHRpbWUpO1xuICAgIGZpbHRlci5mcmVxdWVuY3kuZXhwb25lbnRpYWxSYW1wVG9WYWx1ZUF0VGltZSgxMTAwLCB0aW1lICsgZHVyKTtcbiAgICBjb25zdCBnID0gdGhpcy5jdHguY3JlYXRlR2FpbigpO1xuICAgIGcuZ2Fpbi5zZXRWYWx1ZUF0VGltZSh0aGlzLmludGVuc2l0eSA9PT0gMiA/IDAuMTEgOiAwLjA4NSwgdGltZSk7XG4gICAgZy5nYWluLmV4cG9uZW50aWFsUmFtcFRvVmFsdWVBdFRpbWUoMC4wMDEsIHRpbWUgKyBkdXIpO1xuICAgIG9zYy5jb25uZWN0KGZpbHRlcik7XG4gICAgZmlsdGVyLmNvbm5lY3QoZyk7XG4gICAgZy5jb25uZWN0KHRoaXMubXVzaWNHYWluKTtcbiAgICBvc2Muc3RhcnQodGltZSk7XG4gICAgb3NjLnN0b3AodGltZSArIGR1ciArIDAuMDIpO1xuICB9XG59XG4iLCAiaW1wb3J0IHsgU2F2ZVJlY29yZCB9IGZyb20gJy4vdHlwZXMnO1xuXG5jb25zdCBTVE9SQUdFX0tFWSA9ICduZW9uX2JlYXRfYWVyb2JpY3NfdjEnO1xuXG5jb25zdCBERUZBVUxUX1JFQ09SRDogU2F2ZVJlY29yZCA9IHtcbiAgYmVzdFNjb3JlOiAwLFxuICBiZXN0U3RhcnM6IDAsXG4gIGJlc3RDb21ibzogMCxcbiAgcm91dGluZXNDbGVhcmVkOiAwLFxufTtcblxuY29uc3QgbWVtb3J5RmFsbGJhY2sgPSBuZXcgTWFwPHN0cmluZywgc3RyaW5nPigpO1xuXG5mdW5jdGlvbiBzYW5pdGl6ZVJlY29yZChyYXc6IHVua25vd24pOiBTYXZlUmVjb3JkIHtcbiAgaWYgKCFyYXcgfHwgdHlwZW9mIHJhdyAhPT0gJ29iamVjdCcpIHtcbiAgICByZXR1cm4geyAuLi5ERUZBVUxUX1JFQ09SRCB9O1xuICB9XG4gIGNvbnN0IG9iaiA9IHJhdyBhcyBSZWNvcmQ8c3RyaW5nLCB1bmtub3duPjtcbiAgcmV0dXJuIHtcbiAgICBiZXN0U2NvcmU6XG4gICAgICB0eXBlb2Ygb2JqLmJlc3RTY29yZSA9PT0gJ251bWJlcicgJiYgTnVtYmVyLmlzRmluaXRlKG9iai5iZXN0U2NvcmUpICYmIG9iai5iZXN0U2NvcmUgPj0gMFxuICAgICAgICA/IE1hdGguZmxvb3Iob2JqLmJlc3RTY29yZSlcbiAgICAgICAgOiAwLFxuICAgIGJlc3RTdGFyczpcbiAgICAgIHR5cGVvZiBvYmouYmVzdFN0YXJzID09PSAnbnVtYmVyJyAmJiBOdW1iZXIuaXNGaW5pdGUob2JqLmJlc3RTdGFycylcbiAgICAgICAgPyBNYXRoLm1heCgwLCBNYXRoLm1pbig1LCBvYmouYmVzdFN0YXJzKSlcbiAgICAgICAgOiAwLFxuICAgIGJlc3RDb21ibzpcbiAgICAgIHR5cGVvZiBvYmouYmVzdENvbWJvID09PSAnbnVtYmVyJyAmJiBOdW1iZXIuaXNGaW5pdGUob2JqLmJlc3RDb21ibykgJiYgb2JqLmJlc3RDb21ibyA+PSAwXG4gICAgICAgID8gTWF0aC5mbG9vcihvYmouYmVzdENvbWJvKVxuICAgICAgICA6IDAsXG4gICAgcm91dGluZXNDbGVhcmVkOlxuICAgICAgdHlwZW9mIG9iai5yb3V0aW5lc0NsZWFyZWQgPT09ICdudW1iZXInICYmIE51bWJlci5pc0Zpbml0ZShvYmoucm91dGluZXNDbGVhcmVkKSAmJiBvYmoucm91dGluZXNDbGVhcmVkID49IDBcbiAgICAgICAgPyBNYXRoLmZsb29yKG9iai5yb3V0aW5lc0NsZWFyZWQpXG4gICAgICAgIDogMCxcbiAgfTtcbn1cblxuZXhwb3J0IGFzeW5jIGZ1bmN0aW9uIGxvYWRCZXN0UmVjb3JkKCk6IFByb21pc2U8U2F2ZVJlY29yZD4ge1xuICBjb25zdCBzdG9yYWdlID0gd2luZG93LnBpbGxvd2ZvcnQ/LnN0b3JhZ2U7XG4gIGlmIChzdG9yYWdlKSB7XG4gICAgdHJ5IHtcbiAgICAgIGNvbnN0IHRpbWVvdXQgPSBuZXcgUHJvbWlzZTxudWxsPigocmVzb2x2ZSkgPT4gc2V0VGltZW91dCgoKSA9PiByZXNvbHZlKG51bGwpLCA2MDApKTtcbiAgICAgIGNvbnN0IGRhdGEgPSBhd2FpdCBQcm9taXNlLnJhY2UoW3N0b3JhZ2UuZ2V0PFNhdmVSZWNvcmQ+KFNUT1JBR0VfS0VZLCBERUZBVUxUX1JFQ09SRCksIHRpbWVvdXRdKTtcbiAgICAgIHJldHVybiBzYW5pdGl6ZVJlY29yZChkYXRhKTtcbiAgICB9IGNhdGNoIHtcbiAgICAgIHJldHVybiB7IC4uLkRFRkFVTFRfUkVDT1JEIH07XG4gICAgfVxuICB9XG4gIHRyeSB7XG4gICAgY29uc3QgcmF3ID0gd2luZG93LmxvY2FsU3RvcmFnZS5nZXRJdGVtKFNUT1JBR0VfS0VZKTtcbiAgICBpZiAocmF3KSB7XG4gICAgICByZXR1cm4gc2FuaXRpemVSZWNvcmQoSlNPTi5wYXJzZShyYXcpKTtcbiAgICB9XG4gIH0gY2F0Y2gge1xuICAgIGNvbnN0IG1lbSA9IG1lbW9yeUZhbGxiYWNrLmdldChTVE9SQUdFX0tFWSk7XG4gICAgaWYgKG1lbSkge1xuICAgICAgcmV0dXJuIHNhbml0aXplUmVjb3JkKEpTT04ucGFyc2UobWVtKSk7XG4gICAgfVxuICB9XG4gIHJldHVybiB7IC4uLkRFRkFVTFRfUkVDT1JEIH07XG59XG5cbmV4cG9ydCBhc3luYyBmdW5jdGlvbiBzYXZlQmVzdFJlY29yZChyZWNvcmQ6IFNhdmVSZWNvcmQpOiBQcm9taXNlPHZvaWQ+IHtcbiAgY29uc3QgY2xlYW4gPSBzYW5pdGl6ZVJlY29yZChyZWNvcmQpO1xuICBjb25zdCBzdG9yYWdlID0gd2luZG93LnBpbGxvd2ZvcnQ/LnN0b3JhZ2U7XG4gIGlmIChzdG9yYWdlKSB7XG4gICAgdHJ5IHtcbiAgICAgIGF3YWl0IHN0b3JhZ2Uuc2V0KFNUT1JBR0VfS0VZLCBjbGVhbik7XG4gICAgICByZXR1cm47XG4gICAgfSBjYXRjaCB7XG4gICAgICAvLyBGYWxsIHRocm91Z2ggc2lsZW50bHlcbiAgICB9XG4gIH1cbiAgdHJ5IHtcbiAgICB3aW5kb3cubG9jYWxTdG9yYWdlLnNldEl0ZW0oU1RPUkFHRV9LRVksIEpTT04uc3RyaW5naWZ5KGNsZWFuKSk7XG4gIH0gY2F0Y2gge1xuICAgIG1lbW9yeUZhbGxiYWNrLnNldChTVE9SQUdFX0tFWSwgSlNPTi5zdHJpbmdpZnkoY2xlYW4pKTtcbiAgfVxufVxuXG5leHBvcnQgZnVuY3Rpb24gcmVnaXN0ZXJBdXRvU2F2ZShnZXR0ZXI6ICgpID0+IFNhdmVSZWNvcmQpOiAoKSA9PiB2b2lkIHtcbiAgY29uc3Qgc3RvcmFnZSA9IHdpbmRvdy5waWxsb3dmb3J0Py5zdG9yYWdlO1xuICBpZiAoc3RvcmFnZT8ub25BdXRvU2F2ZSkge1xuICAgIHJldHVybiBzdG9yYWdlLm9uQXV0b1NhdmUoXG4gICAgICAoKSA9PiAoe1xuICAgICAgICBbU1RPUkFHRV9LRVldOiBzYW5pdGl6ZVJlY29yZChnZXR0ZXIoKSksXG4gICAgICB9KSxcbiAgICAgIHsgaW50ZXJ2YWxNczogMTAwMDAgfVxuICAgICk7XG4gIH1cbiAgcmV0dXJuICgpID0+IHt9O1xufVxuXG5leHBvcnQgZnVuY3Rpb24gc2V0VG91Y2hDb250cm9scyhlbmFibGVkOiBib29sZWFuKTogdm9pZCB7XG4gIHRyeSB7XG4gICAgd2luZG93LnBpbGxvd2ZvcnQ/LmdhbWVwYWQ/LnNldENvbnRyb2xzKFxuICAgICAgZW5hYmxlZCA/IHsgZHBhZDogJ2Fycm93cycgfSA6IG51bGxcbiAgICApO1xuICB9IGNhdGNoIHtcbiAgICAvLyBJZ25vcmUgd2hlbiBvdXRzaWRlIFBpbGxvd2ZvcnQgaG9zdFxuICB9XG59XG4iLCAiaW1wb3J0IHsgQ2hhcnROb3RlLCBEaWZmaWN1bHR5Q29uZmlnLCBEaWZmaWN1bHR5SWQsIExhbmVJbmRleCwgUm91dGluZVNlY3Rpb24gfSBmcm9tICcuLi90eXBlcyc7XG5cbmV4cG9ydCBjb25zdCBESUZGSUNVTFRJRVM6IFJlY29yZDxEaWZmaWN1bHR5SWQsIERpZmZpY3VsdHlDb25maWc+ID0ge1xuICB3YXJtdXA6IHtcbiAgICBpZDogJ3dhcm11cCcsXG4gICAgbGFiZWw6ICdXQVJNLVVQJyxcbiAgICBicG1NdWx0aXBsaWVyOiAwLjkyLFxuICAgIGRlbnNpdHk6IDEsXG4gICAgc3RhckRyYWluUGVyTWlzczogMC4zNSxcbiAgfSxcbiAgcHJvOiB7XG4gICAgaWQ6ICdwcm8nLFxuICAgIGxhYmVsOiAnQUVST0JJQ1MgUFJPJyxcbiAgICBicG1NdWx0aXBsaWVyOiAxLjAsXG4gICAgZGVuc2l0eTogMixcbiAgICBzdGFyRHJhaW5QZXJNaXNzOiAwLjQ4LFxuICB9LFxuICB0dXJibzoge1xuICAgIGlkOiAndHVyYm8nLFxuICAgIGxhYmVsOiAnVFVSQk8gQlVSTicsXG4gICAgYnBtTXVsdGlwbGllcjogMS4xLFxuICAgIGRlbnNpdHk6IDMsXG4gICAgc3RhckRyYWluUGVyTWlzczogMC41OCxcbiAgfSxcbn07XG5cbmV4cG9ydCBjb25zdCBST1VUSU5FX1NFQ1RJT05TOiBSb3V0aW5lU2VjdGlvbltdID0gW1xuICB7XG4gICAgbmFtZTogJ1dBUk0tVVAgQk9VTkNFJyxcbiAgICBzdGFydEJlYXQ6IDQsXG4gICAgZW5kQmVhdDogMzYsXG4gICAgaXNSaXZhbENoYWxsZW5nZTogZmFsc2UsXG4gICAgcGVwVGFsazogJ0xFVFxcJ1MgR08sIFNRVUFEISBLTkVFUyBISUdILCBISVQgVEhPU0UgQVJST1dTIScsXG4gIH0sXG4gIHtcbiAgICBuYW1lOiAnQ0FSRElPIEdST09WRScsXG4gICAgc3RhcnRCZWF0OiAzNixcbiAgICBlbmRCZWF0OiA1NixcbiAgICBpc1JpdmFsQ2hhbGxlbmdlOiBmYWxzZSxcbiAgICBwZXBUYWxrOiAnUFVNUCBUSE9TRSBBUk1TISBNQUtFIFRIT1NFIExFRyBXQVJNRVJTIEdMT1chJyxcbiAgfSxcbiAge1xuICAgIG5hbWU6ICdSSVZBTCBTSE9XRE9XTiEnLFxuICAgIHN0YXJ0QmVhdDogNTYsXG4gICAgZW5kQmVhdDogODgsXG4gICAgaXNSaXZhbENoYWxsZW5nZTogdHJ1ZSxcbiAgICBwZXBUYWxrOiAnUk9YWSBDSFJPTUUgQ1JBU0hFRCBUSEUgU0VUISBPVVQtREFOQ0UgSEVSIE5PVyEnLFxuICB9LFxuICB7XG4gICAgbmFtZTogJ0NPT0wtRE9XTiBTSVpaTEUnLFxuICAgIHN0YXJ0QmVhdDogODgsXG4gICAgZW5kQmVhdDogMTA4LFxuICAgIGlzUml2YWxDaGFsbGVuZ2U6IGZhbHNlLFxuICAgIHBlcFRhbGs6ICdXQVkgVE8gQlVSTiEgS0VFUCBUSEFUIENPTUJPIFNUUkVBSyBBTElWRSEnLFxuICB9LFxuICB7XG4gICAgbmFtZTogJ1BSSU1FLVRJTUUgRklOQUxFIScsXG4gICAgc3RhcnRCZWF0OiAxMDgsXG4gICAgZW5kQmVhdDogMTM2LFxuICAgIGlzUml2YWxDaGFsbGVuZ2U6IHRydWUsXG4gICAgcGVwVGFsazogJ0ZJTkFMIENBTUVSQVMgUk9MTElORyEgR0lWRSBNRSBFVkVSWVRISU5HIFlPVSBHT1QhJyxcbiAgfSxcbl07XG5cbmV4cG9ydCBjb25zdCBUT1RBTF9ST1VUSU5FX0JFQVRTID0gMTM4O1xuXG4vLyBDbGFzc2ljIDgwcyBhZXJvYmljcyBkYW5jZSBwYXR0ZXJucyAoTGVmdD0wLCBEb3duPTEsIFVwPTIsIFJpZ2h0PTMpXG5jb25zdCBTVEVQX01PVElGUzogTGFuZUluZGV4W11bXSA9IFtcbiAgWzAsIDMsIDAsIDNdLCAvLyBTdGVwLXRvdWNoIGxlZnQtcmlnaHRcbiAgWzEsIDIsIDEsIDJdLCAvLyBTcXVhdCBhbmQgc3Rhci1qdW1wIVxuICBbMCwgMSwgMiwgM10sIC8vIFdhdmUgc3dlZXBcbiAgWzMsIDIsIDEsIDBdLCAvLyBSZXZlcnNlIHdhdmVcbiAgWzAsIDIsIDMsIDJdLCAvLyBHcmFwZXZpbmUgYm91bmNlXG4gIFsxLCAwLCAxLCAzXSwgLy8gTG93IGx1bmdlIGNvbWJvc1xuXTtcblxuZXhwb3J0IGludGVyZmFjZSBHZW5lcmF0ZWRSb3V0aW5lIHtcbiAgYmFzZUJwbTogbnVtYmVyO1xuICB0b3RhbER1cmF0aW9uU2VjOiBudW1iZXI7XG4gIG5vdGVzOiBDaGFydE5vdGVbXTtcbiAgc2VjdGlvbnM6IFJvdXRpbmVTZWN0aW9uW107XG59XG5cbmV4cG9ydCBmdW5jdGlvbiBnZW5lcmF0ZVJvdXRpbmUoZGlmZmljdWx0eUlkOiBEaWZmaWN1bHR5SWQpOiBHZW5lcmF0ZWRSb3V0aW5lIHtcbiAgY29uc3QgZGlmZiA9IERJRkZJQ1VMVElFU1tkaWZmaWN1bHR5SWRdO1xuICBjb25zdCBiYXNlQnBtID0gTWF0aC5yb3VuZCgxMjQgKiBkaWZmLmJwbU11bHRpcGxpZXIpO1xuICBjb25zdCBzZWNQZXJCZWF0ID0gNjAgLyBiYXNlQnBtO1xuICBjb25zdCBub3RlczogQ2hhcnROb3RlW10gPSBbXTtcbiAgbGV0IG5leHRJZCA9IDE7XG5cbiAgLy8gRGV0ZXJtaW5pc3RpYyBwc2V1ZG8tcmFuZG9tIGhlbHBlciBmb3IgbXVzaWNhbCB2YXJpZXR5XG4gIGxldCBzZWVkID0gMTk4NDtcbiAgY29uc3QgbmV4dFJhbmQgPSAoKSA9PiB7XG4gICAgc2VlZCA9IChzZWVkICogMTY2NDUyNSArIDEwMTM5MDQyMjMpID4+PiAwO1xuICAgIHJldHVybiBzZWVkIC8gNDI5NDk2NzI5NjtcbiAgfTtcblxuICBmb3IgKGNvbnN0IHNlY3Rpb24gb2YgUk9VVElORV9TRUNUSU9OUykge1xuICAgIGNvbnN0IHJpdmFsID0gc2VjdGlvbi5pc1JpdmFsQ2hhbGxlbmdlO1xuICAgIGZvciAobGV0IGJlYXQgPSBzZWN0aW9uLnN0YXJ0QmVhdDsgYmVhdCA8IHNlY3Rpb24uZW5kQmVhdDsgYmVhdCsrKSB7XG4gICAgICBjb25zdCBtb3RpZiA9IFNURVBfTU9USUZTW01hdGguZmxvb3IoKGJlYXQgLSBzZWN0aW9uLnN0YXJ0QmVhdCkgLyA0KSAlIFNURVBfTU9USUZTLmxlbmd0aF07XG4gICAgICBjb25zdCBsYW5lID0gbW90aWZbYmVhdCAlIDRdO1xuXG4gICAgICBub3Rlcy5wdXNoKHtcbiAgICAgICAgaWQ6IG5leHRJZCsrLFxuICAgICAgICBiZWF0LFxuICAgICAgICB0aW1lU2VjOiBiZWF0ICogc2VjUGVyQmVhdCxcbiAgICAgICAgbGFuZSxcbiAgICAgICAgaXNSaXZhbE5vdGU6IHJpdmFsLFxuICAgICAgICBoaXQ6IGZhbHNlLFxuICAgICAgICBtaXNzZWQ6IGZhbHNlLFxuICAgICAgfSk7XG5cbiAgICAgIC8vIEFkZCBvZmZiZWF0IDh0aC1ub3RlIHN5bmNvcGF0aW9ucyBkZXBlbmRpbmcgb24gZGlmZmljdWx0eSAmIHJpdmFsIGNoYWxsZW5nZVxuICAgICAgY29uc3Qgb2ZmYmVhdENoYW5jZSA9XG4gICAgICAgIChkaWZmLmRlbnNpdHkgPT09IDEgPyAwLjE0IDogZGlmZi5kZW5zaXR5ID09PSAyID8gMC4zNSA6IDAuNjIpICtcbiAgICAgICAgKHJpdmFsID8gMC4yOCA6IDApO1xuXG4gICAgICBpZiAoYmVhdCAlIDIgPT09IDEgJiYgbmV4dFJhbmQoKSA8IG9mZmJlYXRDaGFuY2UgJiYgYmVhdCArIDAuNSA8IHNlY3Rpb24uZW5kQmVhdCkge1xuICAgICAgICBjb25zdCBvZmZMYW5lID0gKChsYW5lICsgKG5leHRSYW5kKCkgPCAwLjUgPyAxIDogMykpICUgNCkgYXMgTGFuZUluZGV4O1xuICAgICAgICBub3Rlcy5wdXNoKHtcbiAgICAgICAgICBpZDogbmV4dElkKyssXG4gICAgICAgICAgYmVhdDogYmVhdCArIDAuNSxcbiAgICAgICAgICB0aW1lU2VjOiAoYmVhdCArIDAuNSkgKiBzZWNQZXJCZWF0LFxuICAgICAgICAgIGxhbmU6IG9mZkxhbmUsXG4gICAgICAgICAgaXNSaXZhbE5vdGU6IHJpdmFsLFxuICAgICAgICAgIGhpdDogZmFsc2UsXG4gICAgICAgICAgbWlzc2VkOiBmYWxzZSxcbiAgICAgICAgfSk7XG4gICAgICB9XG5cbiAgICAgIC8vIE9jY2FzaW9uYWwgZG91YmxlLXN0ZXAganVtcCBvbiBtYWpvciA4LWJlYXQgcGhyYXNlIGRvd25iZWF0cyAoUHJvL1R1cmJvIG9yIFJpdmFsKVxuICAgICAgaWYgKGRpZmYuZGVuc2l0eSA+PSAyICYmIGJlYXQgJSA4ID09PSAwICYmIGJlYXQgPiBzZWN0aW9uLnN0YXJ0QmVhdCAmJiByaXZhbCkge1xuICAgICAgICBjb25zdCBwYWlyTGFuZSA9IChsYW5lID09PSAwID8gMyA6IGxhbmUgPT09IDMgPyAwIDogbGFuZSA9PT0gMSA/IDIgOiAxKSBhcyBMYW5lSW5kZXg7XG4gICAgICAgIG5vdGVzLnB1c2goe1xuICAgICAgICAgIGlkOiBuZXh0SWQrKyxcbiAgICAgICAgICBiZWF0LFxuICAgICAgICAgIHRpbWVTZWM6IGJlYXQgKiBzZWNQZXJCZWF0LFxuICAgICAgICAgIGxhbmU6IHBhaXJMYW5lLFxuICAgICAgICAgIGlzUml2YWxOb3RlOiB0cnVlLFxuICAgICAgICAgIGhpdDogZmFsc2UsXG4gICAgICAgICAgbWlzc2VkOiBmYWxzZSxcbiAgICAgICAgfSk7XG4gICAgICB9XG4gICAgfVxuICB9XG5cbiAgbm90ZXMuc29ydCgoYSwgYikgPT4gYS50aW1lU2VjIC0gYi50aW1lU2VjKTtcblxuICByZXR1cm4ge1xuICAgIGJhc2VCcG0sXG4gICAgdG90YWxEdXJhdGlvblNlYzogVE9UQUxfUk9VVElORV9CRUFUUyAqIHNlY1BlckJlYXQsXG4gICAgbm90ZXMsXG4gICAgc2VjdGlvbnM6IFJPVVRJTkVfU0VDVElPTlMsXG4gIH07XG59XG4iXSwKICAibWFwcGluZ3MiOiAiOzs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7OztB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QU0sWUFBWSxTQUFTLGVBQWUsZ0JBQWdCO0FBQzFELFFBQUksQ0FBQyxVQUFXO0FBRWhCLFVBQU0sUUFBUSxJQUFJLGFBQWE7QUFFL0IsVUFBTSxPQUFPLElBQUksZUFBQUMsUUFBTyxLQUFLO0FBQUEsTUFDM0IsTUFBTSxlQUFBQSxRQUFPO0FBQUEsTUFDYixRQUFRO0FBQUEsTUFDUixPQUFPLE9BQU87QUFBQSxNQUNkLFFBQVEsT0FBTztBQUFBLE1BQ2YsaUJBQWlCO0FBQUEsTUFDakIsT0FBTztBQUFBLFFBQ0wsTUFBTSxlQUFBQSxRQUFPLE1BQU07QUFBQSxRQUNuQixZQUFZLGVBQUFBLFFBQU8sTUFBTTtBQUFBLE1BQzNCO0FBQUEsTUFDQSxRQUFRO0FBQUEsUUFDTixXQUFXO0FBQUEsUUFDWCxjQUFjO0FBQUEsTUFDaEI7QUFBQSxNQUNBLE9BQU8sQ0FBQyxLQUFLO0FBQUEsSUFDZixDQUFDO0FBR0QsU0FBSyxPQUFPLEtBQUssU0FBUyxNQUFNO0FBQzlCLFlBQU0sU0FBUyxLQUFLO0FBQ3BCLFVBQUksUUFBUTtBQUNWLGVBQU8saUJBQWlCLG9CQUFvQixDQUFDLE1BQU07QUFDakQsWUFBRSxlQUFlO0FBQUEsUUFDbkIsQ0FBQztBQUFBLE1BQ0g7QUFBQSxJQUNGLENBQUM7QUFFRCxVQUFNLFNBQXFCO0FBQUEsTUFDekIsSUFBSSxRQUFRO0FBQ1YsZUFBTyxNQUFNLGlCQUFpQjtBQUFBLE1BQ2hDO0FBQUEsTUFDQSxJQUFJLFNBQWlCO0FBQ25CLGNBQU0sUUFBUSxLQUFLLElBQUksR0FBRyxLQUFLLE1BQU0sVUFBVSxFQUFFLENBQUM7QUFDbEQsY0FBTSxLQUFLLFVBQVU7QUFDckIsaUJBQVMsSUFBSSxHQUFHLElBQUksT0FBTyxLQUFLO0FBQzlCLGdCQUFNLGVBQWUsRUFBRTtBQUFBLFFBQ3pCO0FBQUEsTUFDRjtBQUFBLE1BQ0EsUUFBUTtBQUNOLGNBQU0sVUFBVTtBQUFBLE1BQ2xCO0FBQUEsTUFDQSxTQUFTO0FBQ1AsY0FBTSxXQUFXO0FBQUEsTUFDbkI7QUFBQSxJQUNGO0FBRUEsV0FBTyxPQUFPO0FBQUEsRUFDaEI7QUFFQSxpQkFBZSxrQkFBaUM7QUFDOUMsUUFBSSxTQUFTLE9BQU87QUFDbEIsVUFBSTtBQUNGLGNBQU0sUUFBUSxLQUFLO0FBQUEsVUFDakIsUUFBUSxJQUFJO0FBQUEsWUFDVixTQUFTLE1BQU0sS0FBSyxnQkFBZ0I7QUFBQSxZQUNwQyxTQUFTLE1BQU0sS0FBSyxvQkFBb0I7QUFBQSxZQUN4QyxTQUFTLE1BQU07QUFBQSxVQUNqQixDQUFDO0FBQUEsVUFDRCxJQUFJLFFBQVEsQ0FBQyxZQUFZLFdBQVcsU0FBUyxJQUFJLENBQUM7QUFBQSxRQUNwRCxDQUFDO0FBQUEsTUFDSCxRQUFRO0FBQUEsTUFFUjtBQUFBLElBQ0Y7QUFDQSxhQUFTO0FBQUEsRUFDWDtBQUVBLE9BQUssZ0JBQWdCOyIsCiAgIm5hbWVzIjogWyJpbXBvcnRfcGhhc2VyIiwgImciLCAiUGhhc2VyIiwgInNob3J0TGFuZHNjYXBlIiwgIlBoYXNlciJdCn0K
