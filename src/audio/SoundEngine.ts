export class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private masterGain: GainNode | null = null;
  private initialized = false;
  public muted = false;
  public musicEnabled = true;
  public volume = 0.42;

  private lastHoofTime = 0;
  private lastDrumTime = 0;
  private lastMeleeTime = 0;
  private musicTimer = 0;
  private musicStep = 0;
  // Original Napoleonic-style fife march motif (D Major military cadence in Hz)
  private readonly fifeNotes = [
    587.33, 0, 587.33, 659.25, 739.99, 0, 880.0, 0,
    739.99, 659.25, 587.33, 659.25, 739.99, 0, 0, 0,
    880.0, 0, 987.77, 880.0, 739.99, 659.25, 587.33, 0,
    659.25, 739.99, 659.25, 440.0, 587.33, 0, 0, 0,
  ];

  public unlock(): void {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : this.volume;
    this.masterGain.connect(this.ctx.destination);

    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * 2;
    this.noiseBuffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    this.startWinterWind();
    this.initialized = true;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.04);
    }
    return this.muted;
  }

  public toggleMusic(): boolean {
    this.musicEnabled = !this.musicEnabled;
    return this.musicEnabled;
  }

  /**
   * Procedural Napoleonic Fife & Snare-Drum March Music (stepped cleanly in the game loop).
   */
  public updateMarchMusic(dt: number, activeBattle: boolean): void {
    if (!activeBattle || !this.musicEnabled || this.muted || !this.ctx || !this.masterGain || !this.noiseBuffer) {
      return;
    }
    this.musicTimer -= dt;
    if (this.musicTimer > 0) return;
    this.musicTimer = 0.24; // ~125 BPM crisp military quickstep

    const now = this.ctx.currentTime;
    const step = this.musicStep % this.fifeNotes.length;
    this.musicStep++;

    // Crisp military snare drum rhythm on beats 0, 2, 3, 4, 6...
    if (step % 2 === 0 || step % 8 === 3) {
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'highpass';
      filt.frequency.value = 1350;
      const g = this.ctx.createGain();
      const accent = step % 4 === 0 ? 0.07 : 0.038;
      g.gain.setValueAtTime(accent, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      noise.connect(filt);
      filt.connect(g);
      g.connect(this.masterGain);
      noise.start(now);
      noise.stop(now + 0.065);
    }

    // Period-style fife note
    const freq = this.fifeNotes[step];
    if (freq > 0) {
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'bandpass';
      filt.frequency.value = freq * 1.1;
      filt.Q.value = 1.8;

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.052, now + 0.025);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);

      osc.connect(filt);
      filt.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.22);
    }
  }

  public playCheer(): void {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    // Layered crowd cheer roar when an enemy breaks or reinforcements arrive!
    for (const freq of [480, 760, 1120]) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'bandpass';
      filt.frequency.setValueAtTime(freq, now);
      filt.frequency.linearRampToValueAtTime(freq * 1.18, now + 0.45);
      filt.Q.value = 2.8;

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.08, now + 0.16);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.95);

      src.connect(filt);
      filt.connect(g);
      g.connect(this.masterGain);
      src.start(now);
      src.stop(now + 1.0);
    }
  }

  private startWinterWind(): void {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 250;
    filter.Q.value = 1.7;

    const gain = this.ctx.createGain();
    gain.gain.value = 0.05;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start();
  }

  public playMusketVolley(distance: number, count = 8): void {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain || this.muted) return;
    if (distance > 480) return;

    const atten = Math.max(0.06, 1 - distance / 480) * 0.34;
    const pops = Math.min(6, Math.max(2, Math.round(count / 6)));
    const baseNow = this.ctx.currentTime;

    for (let i = 0; i < pops; i++) {
      const t = baseNow + i * 0.028 + Math.random() * 0.022;
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1450 + Math.random() * 520, t);
      filter.frequency.exponentialRampToValueAtTime(240, t + 0.14);
      filter.Q.value = 0.85;

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(atten, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);

      noise.connect(filter);
      filter.connect(g);
      g.connect(this.masterGain);
      noise.start(t);
      noise.stop(t + 0.17);
    }
  }

  public playCannonBoom(distance: number): void {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain || this.muted) return;
    if (distance > 700) return;

    const now = this.ctx.currentTime;
    const atten = Math.max(0.1, 1 - distance / 700) * 0.72;

    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(95, now);
    osc.frequency.exponentialRampToValueAtTime(26, now + 0.45);

    const oGain = this.ctx.createGain();
    oGain.gain.setValueAtTime(0.68 * atten, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
    osc.connect(oGain);
    oGain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.52);

    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(780, now);
    filter.frequency.exponentialRampToValueAtTime(125, now + 0.58);

    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.55 * atten, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.65);

    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(this.masterGain);
    noise.start(now);
    noise.stop(now + 0.68);
  }

  public playCanisterBlast(distance: number): void {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain || this.muted) return;
    if (distance > 550) return;
    const now = this.ctx.currentTime;
    const atten = Math.max(0.12, 1 - distance / 550) * 0.65;

    // Wide tearing metallic grapeshot roar
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2200, now);
    filter.frequency.exponentialRampToValueAtTime(320, now + 0.34);
    filter.Q.value = 0.55;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(atten, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);

    noise.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    noise.start(now);
    noise.stop(now + 0.4);
  }

  public playExplosion(distance: number): void {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain || this.muted) return;
    if (distance > 620) return;
    const now = this.ctx.currentTime;
    const atten = Math.max(0.09, 1 - distance / 620) * 0.55;

    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(520, now);
    filter.frequency.exponentialRampToValueAtTime(88, now + 0.38);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(atten, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.42);

    noise.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    noise.start(now);
    noise.stop(now + 0.44);
  }

  public playIceCrack(distance: number): void {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain || this.muted) return;
    if (distance > 750) return;
    const now = this.ctx.currentTime;
    const atten = Math.max(0.15, 1 - distance / 750) * 0.6;

    // High crystalline ice fracture snaps
    for (let i = 0; i < 3; i++) {
      const t = now + i * 0.045;
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(2400 - i * 450, t);
      osc.frequency.exponentialRampToValueAtTime(520, t + 0.09);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.24 * atten, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.12);
    }

    // Deep freezing water splash
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.value = 650;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.45 * atten, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.52);
    noise.connect(filt);
    filt.connect(g);
    g.connect(this.masterGain);
    noise.start(now + 0.08);
    noise.stop(now + 0.55);
  }

  public playMeleeClash(distance: number): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    if (distance > 340) return;
    const now = this.ctx.currentTime;
    if (now - this.lastMeleeTime < 0.22) return;
    this.lastMeleeTime = now;

    const atten = Math.max(0.08, 1 - distance / 340) * 0.22;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(1700 + Math.random() * 900, now);
    osc.frequency.exponentialRampToValueAtTime(920, now + 0.08);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(atten, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playCavalryHooves(distance: number): void {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain || this.muted) return;
    if (distance > 320) return;
    const now = this.ctx.currentTime;
    if (now - this.lastHoofTime < 0.28) return;
    this.lastHoofTime = now;

    const atten = Math.max(0.08, 1 - distance / 320) * 0.25;
    for (let i = 0; i < 3; i++) {
      const t = now + i * 0.075;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(115 + Math.random() * 25, t);
      osc.frequency.exponentialRampToValueAtTime(48, t + 0.06);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(atten, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.065);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.07);
    }
  }

  public playMarchCadence(distance: number): void {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain || this.muted) return;
    if (distance > 280) return;
    const now = this.ctx.currentTime;
    if (now - this.lastDrumTime < 0.72) return;
    this.lastDrumTime = now;

    const atten = Math.max(0.05, 1 - distance / 280) * 0.14;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'highpass';
    filt.frequency.value = 1200;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(atten, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    noise.connect(filt);
    filt.connect(g);
    g.connect(this.masterGain);
    noise.start(now);
    noise.stop(now + 0.06);
  }

  public playRallyBugle(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = [392.0, 523.25, 659.25, 783.99];
    notes.forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.value = 1600;
      const t = now + idx * 0.11;
      const dur = idx === 3 ? 0.36 : 0.12;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.15, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.frequency.setValueAtTime(f, t);
      osc.connect(filt);
      filt.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    });
  }

  public playOrderCue(isAttack: boolean): void {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    if (isAttack) {
      const notes = [523.25, 659.25, 783.99];
      notes.forEach((f, idx) => {
        if (!this.ctx || !this.masterGain) return;
        const osc = this.ctx.createOscillator();
        osc.type = 'sawtooth';
        const filt = this.ctx.createBiquadFilter();
        filt.type = 'lowpass';
        filt.frequency.value = 1400;
        const g = this.ctx.createGain();
        const t = now + idx * 0.085;
        g.gain.setValueAtTime(0.12, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
        osc.frequency.setValueAtTime(f, t);
        osc.connect(filt);
        filt.connect(g);
        g.connect(this.masterGain);
        osc.start(t);
        osc.stop(t + 0.15);
      });
    } else {
      for (const offset of [0, 0.09]) {
        const t = now + offset;
        const noise = this.ctx.createBufferSource();
        noise.buffer = this.noiseBuffer;
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'highpass';
        filter.frequency.value = 1100;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.18, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.065);
        noise.connect(filter);
        filter.connect(g);
        g.connect(this.masterGain);
        noise.start(t);
        noise.stop(t + 0.07);
      }
    }
  }

  public playBattleEnd(victory: boolean): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = victory ? [392, 493.88, 587.33, 783.99] : [329.63, 293.66, 261.63, 196];
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.16);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.24, now + idx * 0.16);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.16 + 0.85);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now + idx * 0.16);
      osc.stop(now + idx * 0.16 + 0.9);
    });
  }
}
