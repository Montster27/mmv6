// Procedural Web Audio synthwave soundtrack & retro vector sound effects

const BPM = 124;
const STEP_SEC = 60 / BPM / 4; // 16th note duration (~0.121s)

// Classic driving C minor synthwave progression (4 bars of 16 steps = 64 steps)
// Bass MIDI roots per bar: C2 (36), G#1 (32), A#1 (34), G1 (31)
const BAR_ROOTS = [36, 32, 34, 31];
const ARP_OFFSETS = [
  [0, 7, 12, 15, 19, 15, 12, 7], // Cm9 flavor
  [0, 7, 12, 16, 19, 16, 12, 7], // Abmaj7
  [0, 7, 12, 14, 19, 14, 12, 7], // Bb6/9
  [0, 7, 12, 15, 19, 15, 12, 7], // Gm
];

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export class SynthAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private muted = false;
  private unlocked = false;
  private musicActive = false;
  private intensity = 1; // Scales with game level (1..8)

  private nextNoteTime = 0;
  private currentStep = 0;
  private lastBeatTime = 0;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.72, this.ctx.currentTime, 0.02);
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public setIntensity(level: number): void {
    this.intensity = Math.max(1, Math.min(8, level));
  }

  public setMusicActive(active: boolean): void {
    this.musicActive = active;
    if (active && this.ctx && this.ctx.state === 'running') {
      if (this.nextNoteTime < this.ctx.currentTime) {
        this.nextNoteTime = this.ctx.currentTime + 0.04;
      }
    }
  }

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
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

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    this.unlocked = true;
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * 1.2);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  public update(): void {
    if (!this.unlocked || !this.ctx || this.ctx.state !== 'running') return;
    if (!this.musicActive) {
      this.nextNoteTime = this.ctx.currentTime + 0.05;
      return;
    }

    const scheduleAhead = 0.14;
    // Clamp catch-up if tab was backgrounded
    if (this.ctx.currentTime - this.nextNoteTime > 0.4) {
      this.nextNoteTime = this.ctx.currentTime + 0.03;
    }

    while (this.nextNoteTime < this.ctx.currentTime + scheduleAhead) {
      this.scheduleStep(this.currentStep, this.nextNoteTime);
      this.nextNoteTime += STEP_SEC;
      this.currentStep = (this.currentStep + 1) % 64;
    }
  }

  public getBeatPulse(): number {
    if (!this.ctx || !this.musicActive || this.muted) {
      return 0;
    }
    const elapsed = this.ctx.currentTime - this.lastBeatTime;
    const beatDur = STEP_SEC * 4;
    if (elapsed < 0 || elapsed > beatDur) return 0;
    const norm = elapsed / beatDur;
    return Math.max(0, Math.pow(1 - norm, 2.2));
  }

  private scheduleStep(step: number, time: number): void {
    if (!this.ctx || !this.musicGain) return;

    const bar = Math.floor(step / 16);
    const stepInBar = step % 16;
    const rootMidi = BAR_ROOTS[bar];

    // 1. Kick drum on quarter notes (0, 4, 8, 12)
    if (stepInBar % 4 === 0) {
      this.triggerKick(time);
      this.lastBeatTime = time;
    }

    // 2. Gated electronic snare on beats 2 & 4 (4, 12)
    if (stepInBar === 4 || stepInBar === 12) {
      this.triggerSnare(time);
    }

    // 3. Crisp hi-hat on offbeats and 16ths at higher intensity
    if (stepInBar % 2 === 1 || (this.intensity >= 3 && stepInBar % 4 === 2)) {
      const open = stepInBar === 10 || stepInBar === 14;
      this.triggerHat(time, open ? 0.08 : 0.035, open ? 0.09 : 0.05);
    }

    // 4. Driving 16th-note octave synthwave bassline
    const octaveShift = stepInBar % 4 === 2 || stepInBar % 4 === 3 ? 12 : 0;
    const bassFreq = midiToHz(rootMidi + octaveShift);
    this.triggerBass(time, bassFreq, STEP_SEC * 0.88);

    // 5. Arpeggiated neon synth lead (always active on 8th notes, richer at higher levels)
    if (stepInBar % 2 === 0) {
      const arpPattern = ARP_OFFSETS[bar];
      const arpNote = rootMidi + 24 + arpPattern[(stepInBar / 2) % arpPattern.length];
      this.triggerArp(time, midiToHz(arpNote), STEP_SEC * 1.6);
    }

    // 6. Pad stab on downbeat of each bar
    if (stepInBar === 0) {
      this.triggerPad(time, midiToHz(rootMidi + 12), STEP_SEC * 14);
      this.triggerPad(time, midiToHz(rootMidi + 19), STEP_SEC * 14);
    }
  }

  private triggerKick(time: number): void {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.09);
    osc.frequency.exponentialRampToValueAtTime(28, time + 0.22);

    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(0.75, time + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.24);

    osc.connect(gain);
    gain.connect(this.musicGain);
    osc.start(time);
    osc.stop(time + 0.25);
  }

  private triggerSnare(time: number): void {
    if (!this.ctx || !this.musicGain || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1900, time);
    filter.Q.value = 0.8;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(0.38, time + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.16);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);
    src.start(time);
    src.stop(time + 0.18);

    // Body tone
    const osc = this.ctx.createOscillator();
    const oGain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(190, time);
    osc.frequency.exponentialRampToValueAtTime(95, time + 0.08);
    oGain.gain.setValueAtTime(0.24, time);
    oGain.gain.exponentialRampToValueAtTime(0.001, time + 0.09);
    osc.connect(oGain);
    oGain.connect(this.musicGain);
    osc.start(time);
    osc.stop(time + 0.1);
  }

  private triggerHat(time: number, dur: number, vol: number): void {
    if (!this.ctx || !this.musicGain || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(7500, time);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);
    src.start(time);
    src.stop(time + dur + 0.02);
  }

  private triggerBass(time: number, freq: number, dur: number): void {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, time);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    const cutoffPeak = 680 + this.intensity * 130;
    filter.frequency.setValueAtTime(cutoffPeak, time);
    filter.frequency.exponentialRampToValueAtTime(190, time + dur);
    filter.Q.value = 3.2;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(0.28, time + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  private triggerArp(time: number, freq: number, dur: number): void {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(freq, time);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2200 + this.intensity * 260, time);
    filter.frequency.exponentialRampToValueAtTime(700, time + dur);

    const gain = this.ctx.createGain();
    const vol = 0.065 + Math.min(0.04, this.intensity * 0.005);
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(vol, time + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  private triggerPad(time: number, freq: number, dur: number): void {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, time);
    osc.detune.value = 6;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(950, time);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(0.055, time + 0.28);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);
    osc.start(time);
    osc.stop(time + dur + 0.05);
  }

  // --- Retro Vector Sound Effects ---

  public playTurn(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(780, now + 0.032);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.038);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.045);
  }

  public playPickup(combo: number, isBonus: boolean): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const baseMidi = 64 + Math.min(12, (combo - 1) * 2);
    const notes = isBonus ? [0, 4, 7, 12, 16] : [0, 7, 12];

    notes.forEach((interval, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const t = now + idx * 0.042;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = isBonus ? 'sawtooth' : 'square';
      osc.frequency.setValueAtTime(midiToHz(baseMidi + interval), t);

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(isBonus ? 0.16 : 0.14, t + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);

      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.16);
    });
  }

  public playNearMiss(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(1180, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.09);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  public playBarrierSpawn(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      const t = now + i * 0.085;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(320 - i * 40, t);
      gain.gain.setValueAtTime(0.09, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.07);
    }
  }

  public playLevelUp(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = [60, 63, 67, 72, 75];
    notes.forEach((m, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const t = now + i * 0.05;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(midiToHz(m), t);
      gain.gain.setValueAtTime(0.18, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.24);
    });
  }

  public playClick(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.exponentialRampToValueAtTime(1320, now + 0.04);
    gain.gain.setValueAtTime(0.15, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  public playExplosion(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;

    // 1. Sub drop
    const sub = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    sub.type = 'sawtooth';
    sub.frequency.setValueAtTime(220, now);
    sub.frequency.exponentialRampToValueAtTime(34, now + 0.55);
    subGain.gain.setValueAtTime(0.36, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
    sub.connect(subGain);
    subGain.connect(this.sfxGain);
    sub.start(now);
    sub.stop(now + 0.62);

    // 2. Vector shatter noise burst
    if (this.noiseBuffer) {
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(4200, now);
      filter.frequency.exponentialRampToValueAtTime(180, now + 0.58);

      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.42, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.6);

      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(this.sfxGain);
      noise.start(now);
      noise.stop(now + 0.62);
    }

    // 3. Descending retro power-down sweep
    const down = this.ctx.createOscillator();
    const dGain = this.ctx.createGain();
    down.type = 'square';
    down.frequency.setValueAtTime(640, now + 0.08);
    down.frequency.exponentialRampToValueAtTime(80, now + 0.52);
    dGain.gain.setValueAtTime(0.14, now + 0.08);
    dGain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
    down.connect(dGain);
    dGain.connect(this.sfxGain);
    down.start(now + 0.08);
    down.stop(now + 0.58);
  }
}
