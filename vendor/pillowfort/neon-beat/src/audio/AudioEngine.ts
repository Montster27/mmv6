export type SfxName =
  | 'whistle'
  | 'perfect'
  | 'great'
  | 'miss'
  | 'rival_horn'
  | 'cheer'
  | 'ui_click';

const SFX_URLS: Record<SfxName, string> = {
  whistle: 'assets/audio/whistle.wav',
  perfect: 'assets/audio/perfect.wav',
  great: 'assets/audio/great.wav',
  miss: 'assets/audio/miss.wav',
  rival_horn: 'assets/audio/rival_horn.wav',
  cheer: 'assets/audio/cheer.wav',
  ui_click: 'assets/audio/ui_click.wav',
};

// 80s Funky Electro Slap Bass & Synth Hook Sequencer
// Key of F minor (F1=43.65, Ab1=51.91, Bb1=58.27, C2=65.41, Eb2=77.78, F2=87.31, Ab2=103.83, Bb2=116.54, C3=130.81)
// 16-step pattern repeated over 4-bar chord progression: Fm -> Db -> Eb -> C7/Fm
const CHORD_ROOTS = [43.65, 34.65, 38.89, 43.65]; // F1, Db1, Eb1, F1
const CHORD_STABS: number[][] = [
  [349.23, 415.30, 523.25], // Fm (F4, Ab4, C5)
  [277.18, 349.23, 415.30], // Db (Db4, F4, Ab4)
  [311.13, 392.00, 466.16], // Eb (Eb4, G4, Bb4)
  [261.63, 329.63, 392.00, 466.16], // C7 (C4, E4, G4, Bb4)
];
const LEAD_HOOK_NOTES = [
  523.25, 0, 622.25, 0, 698.46, 0, 622.25, 523.25,
  466.16, 0, 415.30, 0, 466.16, 523.25, 0, 0,
  622.25, 0, 698.46, 0, 830.61, 0, 698.46, 622.25,
  587.33, 523.25, 466.16, 0, 523.25, 0, 698.46, 0,
];

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private sfxBuffers = new Map<SfxName, AudioBuffer>();
  private titleIntroBuffer: AudioBuffer | null = null;
  private titleSource: AudioBufferSourceNode | null = null;

  private muted = false;
  private unlocked = false;
  private loadingStarted = false;

  // Sequencer state
  private playing = false;
  private paused = false;
  private bpm = 124;
  private nextStepTime = 0;
  private currentStep = 0;
  private intensity = 1; // 1 = normal, 2 = rival overdrive
  private timerId: number | null = null;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(mute ? 0 : 0.85, this.ctx.currentTime, 0.02);
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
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

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    this.unlocked = true;

    if (!this.loadingStarted) {
      this.loadingStarted = true;
      void this.preloadBuffers();
    }
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate * 1.0;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private async preloadBuffers(): Promise<void> {
    if (!this.ctx) return;
    const entries = Object.entries(SFX_URLS) as [SfxName, string][];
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
          // Ignore decode errors in restricted environments
        }
      })
    );

    try {
      const resp = await fetch('assets/audio/studio_theme_intro.wav');
      if (resp.ok && this.ctx) {
        const arr = await resp.arrayBuffer();
        this.titleIntroBuffer = await this.ctx.decodeAudioData(arr);
      }
    } catch {
      // Optional title loop
    }
  }

  public startTitleLoop(): void {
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
      // Ignore if unable to start
    }
  }

  public stopTitleLoop(): void {
    if (this.titleSource) {
      try {
        this.titleSource.stop();
        this.titleSource.disconnect();
      } catch {
        // Ignore
      }
      this.titleSource = null;
    }
  }

  public playSfx(name: SfxName, volume = 0.75): void {
    if (!this.unlocked) this.unlock();
    if (!this.ctx || !this.sfxGain || this.muted) return;

    const buf = this.sfxBuffers.get(name);
    if (buf) {
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const g = this.ctx.createGain();
      g.gain.value = volume;
      src.connect(g);
      g.connect(this.sfxGain);
      src.start();
      return;
    }

    // Immediate procedural fallback if WAV is still loading
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = name === 'miss' ? 'sawtooth' : 'triangle';
    const f = name === 'perfect' ? 1046 : name === 'great' ? 784 : name === 'miss' ? 180 : 880;
    osc.frequency.setValueAtTime(f, now);
    g.gain.setValueAtTime(0.18 * volume, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  public startSequencer(bpm: number): void {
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

  public setBpm(bpm: number): void {
    this.bpm = bpm;
  }

  public setIntensity(level: 1 | 2): void {
    this.intensity = level;
  }

  public setPaused(pause: boolean): void {
    this.paused = pause;
    if (!pause && this.ctx && this.playing) {
      this.nextStepTime = this.ctx.currentTime + 0.04;
    }
  }

  public stopSequencer(): void {
    this.playing = false;
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  private schedulerTick(): void {
    if (!this.playing || this.paused || !this.ctx || !this.musicGain) return;
    const stepDuration = 60 / this.bpm / 4; // 16th note
    while (this.nextStepTime < this.ctx.currentTime + 0.12) {
      this.scheduleStep(this.currentStep, this.nextStepTime, stepDuration);
      this.nextStepTime += stepDuration;
      this.currentStep++;
    }
  }

  private scheduleStep(step: number, time: number, stepDur: number): void {
    if (!this.ctx || !this.musicGain) return;
    const stepInBar = step % 16;
    const barIndex = Math.floor(step / 16) % 4;
    const root = CHORD_ROOTS[barIndex];

    // 1. Punchy 80s Four-on-the-Floor Kick
    if (stepInBar % 4 === 0) {
      this.triggerKick(time);
    }

    // 2. Gated Reverb 80s Snare on beats 2 & 4 (plus fill on step 15 every 4th bar)
    if (stepInBar === 4 || stepInBar === 12 || (barIndex === 3 && stepInBar === 15)) {
      this.triggerSnare(time, stepInBar === 15 ? 0.5 : 0.9);
    }

    // 3. Crisp Hi-Hats (offbeat open hat + 16th pulse)
    if (stepInBar % 4 === 2) {
      this.triggerHat(time, true);
    } else if (stepInBar % 2 === 1 || this.intensity === 2) {
      this.triggerHat(time, false);
    }

    // 4. Funky Electro Slap Bass (syncopated thumb slap + octave pop!)
    // Pattern: 0(root), 2(root), 3(octave pop), 6(root), 7(octave), 8(root), 10(fifth), 11(octave pop), 14(seventh), 15(pop)
    const bassMap: Record<number, { mult: number; pop: boolean }> = {
      0: { mult: 1, pop: false },
      2: { mult: 1, pop: false },
      3: { mult: 2, pop: true },
      6: { mult: 1, pop: false },
      7: { mult: 2, pop: true },
      8: { mult: 1, pop: false },
      10: { mult: 1.5, pop: false },
      11: { mult: 2, pop: true },
      14: { mult: 1.78, pop: false },
      15: { mult: 2, pop: true },
    };
    const bassNote = bassMap[stepInBar];
    if (bassNote) {
      this.triggerSlapBass(time, root * bassNote.mult, stepDur * (bassNote.pop ? 0.8 : 1.3), bassNote.pop);
    }

    // 5. Bright 80s Synth Brass Stabs
    if (stepInBar === 0 || stepInBar === 6 || stepInBar === 10 || (this.intensity === 2 && stepInBar === 14)) {
      const chord = CHORD_STABS[barIndex];
      this.triggerSynthStab(time, chord, stepDur * 1.6);
    }

    // 6. Catchy 80s Synth Lead Hook (2-bar melody phrase)
    const hookIdx = step % LEAD_HOOK_NOTES.length;
    const hookFreq = LEAD_HOOK_NOTES[hookIdx];
    if (hookFreq > 0) {
      const octaveBoost = this.intensity === 2 ? 1.0 : 1.0;
      this.triggerSynthLead(time, hookFreq * octaveBoost, stepDur * 1.45);
    }
  }

  private triggerKick(time: number): void {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145, time);
    osc.frequency.exponentialRampToValueAtTime(44, time + 0.09);
    g.gain.setValueAtTime(0.55, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.16);
    osc.connect(g);
    g.connect(this.musicGain);
    osc.start(time);
    osc.stop(time + 0.17);
  }

  private triggerSnare(time: number, level = 0.9): void {
    if (!this.ctx || !this.musicGain || !this.noiseBuffer) return;
    // Noise burst (gated 80s snare)
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1800, time);
    filter.Q.value = 0.9;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.32 * level, time);
    g.gain.setValueAtTime(0.24 * level, time + 0.06);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.14);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.musicGain);
    src.start(time);
    src.stop(time + 0.15);

    // Snappy body tone
    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(210, time);
    osc.frequency.exponentialRampToValueAtTime(110, time + 0.06);
    og.gain.setValueAtTime(0.22 * level, time);
    og.gain.exponentialRampToValueAtTime(0.001, time + 0.08);
    osc.connect(og);
    og.connect(this.musicGain);
    osc.start(time);
    osc.stop(time + 0.09);
  }

  private triggerHat(time: number, open: boolean): void {
    if (!this.ctx || !this.musicGain || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(7200, time);
    const g = this.ctx.createGain();
    const dur = open ? 0.11 : 0.04;
    g.gain.setValueAtTime(open ? 0.13 : 0.07, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + dur);
    src.connect(hp);
    hp.connect(g);
    g.connect(this.musicGain);
    src.start(time);
    src.stop(time + dur + 0.01);
  }

  private triggerSlapBass(time: number, freq: number, dur: number, pop: boolean): void {
    if (!this.ctx || !this.musicGain) return;
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc2.type = 'square';
    osc1.frequency.setValueAtTime(freq, time);
    osc2.frequency.setValueAtTime(freq * 1.004, time);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = pop ? 8.5 : 5.5;
    // Slap bass resonant filter pluck!
    filter.frequency.setValueAtTime(pop ? 3200 : 1900, time);
    filter.frequency.exponentialRampToValueAtTime(220, time + Math.min(dur, 0.16));

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(pop ? 0.28 : 0.34, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + dur);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(g);
    g.connect(this.musicGain);
    osc1.start(time);
    osc2.start(time);
    osc1.stop(time + dur + 0.02);
    osc2.stop(time + dur + 0.02);
  }

  private triggerSynthStab(time: number, freqs: number[], dur: number): void {
    if (!this.ctx || !this.musicGain) return;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2600, time);
    filter.frequency.exponentialRampToValueAtTime(750, time + dur);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.06, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + dur);
    filter.connect(g);
    g.connect(this.musicGain);

    for (const f of freqs) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, time);
      osc.connect(filter);
      osc.start(time);
      osc.stop(time + dur + 0.02);
    }
  }

  private triggerSynthLead(time: number, freq: number, dur: number): void {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(freq, time);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(3400, time);
    filter.frequency.exponentialRampToValueAtTime(1100, time + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(this.intensity === 2 ? 0.11 : 0.085, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + dur);
    osc.connect(filter);
    filter.connect(g);
    g.connect(this.musicGain);
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }
}
