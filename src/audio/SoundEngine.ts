/**
 * Procedural Napoleonic Battlefield Audio Engine (Web Audio API):
 * - Rope-tensioned military snare & bass drums (quickstep, pas-de-charge, alarm rolls)
 * - Warm dual-oscillator brass cavalry bugles & French hunting horns (Charge, Advance, Rally, Rout)
 * - Rolling multi-rank flintlock musket volleys, 12-pdr cannon thunder with valley echoes,
 *   canister blasts, metallic steel clashes, thundering hoofbeats, and battlefield wind.
 * - Zero repetitive melody loops!
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private masterGain: GainNode | null = null;
  private initialized = false;
  public muted = false;
  public ambienceEnabled = true;
  public volume = 0.48;

  private lastHoofTime = 0;
  private lastDrumTime = 0;
  private lastMeleeTime = 0;

  // Ambient war-drum & distant-horn scheduler (tasteful intermittent battlefield atmosphere, no melody!)
  private cadenceCooldown = 3.5;
  private cadenceBeatsLeft = 0;
  private cadenceBeatTimer = 0;
  private cadenceStep = 0;
  private distantHornCooldown = 14.0;
  private distantRumbleCooldown = 6.5;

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

    this.startBattlefieldWind();
    this.initialized = true;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.muted ? 0 : this.volume,
        this.ctx.currentTime,
        0.04
      );
    }
    return this.muted;
  }

  public toggleMusic(): boolean {
    this.ambienceEnabled = !this.ambienceEnabled;
    return this.ambienceEnabled;
  }

  // ─── CORE NAPOLEONIC INSTRUMENT SYNTHESIZERS ───

  /**
   * Authentic Napoleonic rope-tensioned wooden field snare drum (wooden shell body + gut snare wires).
   */
  private triggerSnare(time: number, gain = 0.16, accent = false): void {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain) return;

    // Drumhead tonal shell thump
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(accent ? 210 : 185, time);
    osc.frequency.exponentialRampToValueAtTime(108, time + 0.065);
    const oGain = this.ctx.createGain();
    oGain.gain.setValueAtTime(gain * (accent ? 0.85 : 0.55), time);
    oGain.gain.exponentialRampToValueAtTime(0.001, time + 0.085);
    osc.connect(oGain);
    oGain.connect(this.masterGain);
    osc.start(time);
    osc.stop(time + 0.09);

    // Snare wire crisp rattle
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(accent ? 2350 : 1950, time);
    bp.Q.value = 0.9;

    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(gain * (accent ? 1.05 : 0.72), time);
    nGain.gain.exponentialRampToValueAtTime(0.001, time + (accent ? 0.12 : 0.085));
    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(this.masterGain);
    noise.start(time);
    noise.stop(time + 0.13);
  }

  /**
   * Deep Napoleonic field bass drum (Gran Cassa) chest punch.
   */
  private triggerBassDrum(time: number, gain = 0.24): void {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain) return;

    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(98, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.18);
    const oGain = this.ctx.createGain();
    oGain.gain.setValueAtTime(gain, time);
    oGain.gain.exponentialRampToValueAtTime(0.001, time + 0.24);
    osc.connect(oGain);
    oGain.connect(this.masterGain);
    osc.start(time);
    osc.stop(time + 0.26);

    // Leather beater attack
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 260;
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(gain * 0.48, time);
    nGain.gain.exponentialRampToValueAtTime(0.001, time + 0.09);
    noise.connect(lp);
    lp.connect(nGain);
    nGain.connect(this.masterGain);
    noise.start(time);
    noise.stop(time + 0.1);
  }

  /**
   * Warm dual-oscillator Napoleonic brass bugle / French horn note with dynamic lip-attack filter bloom.
   */
  private triggerBrassNote(
    freq: number,
    time: number,
    duration: number,
    gain = 0.14,
    warmHorn = false
  ): void {
    if (!this.ctx || !this.masterGain) return;

    const filt = this.ctx.createBiquadFilter();
    filt.type = 'lowpass';
    const peakCutoff = warmHorn ? Math.min(1350, freq * 3.1) : Math.min(2400, freq * 4.2);
    filt.frequency.setValueAtTime(peakCutoff * 0.42, time);
    filt.frequency.linearRampToValueAtTime(peakCutoff, time + Math.min(0.06, duration * 0.28));
    filt.frequency.exponentialRampToValueAtTime(peakCutoff * 0.48, time + duration);
    filt.Q.value = warmHorn ? 1.1 : 1.6;

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.001, time);
    env.gain.linearRampToValueAtTime(gain, time + Math.min(0.038, duration * 0.22));
    env.gain.setValueAtTime(gain * 0.86, time + duration * 0.72);
    env.gain.exponentialRampToValueAtTime(0.001, time + duration + 0.05);

    filt.connect(env);
    env.connect(this.masterGain);

    // Pair of slightly detuned sawtooth oscillators for natural brass ensemble body
    for (const detune of [1.0, 1.0042]) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq * detune, time);
      osc.connect(filt);
      osc.start(time);
      osc.stop(time + duration + 0.07);
    }

    // Sub-harmonic warmth for French horn calls
    if (warmHorn) {
      const sub = this.ctx.createOscillator();
      sub.type = 'triangle';
      sub.frequency.setValueAtTime(freq * 0.5, time);
      const subG = this.ctx.createGain();
      subG.gain.value = 0.4;
      sub.connect(subG);
      subG.connect(filt);
      sub.start(time);
      sub.stop(time + duration + 0.07);
    }
  }

  // ─── AMBIENT NAPOLEONIC BATTLEFIELD DRUMS & DISTANT HORNS (NO ANNOYING THEME!) ───

  public updateMarchMusic(dt: number, activeBattle: boolean): void {
    if (
      !activeBattle ||
      !this.ambienceEnabled ||
      this.muted ||
      !this.ctx ||
      !this.masterGain ||
      !this.noiseBuffer
    ) {
      return;
    }

    const now = this.ctx.currentTime;

    // 1. Periodic authentic Napoleonic field drum cadences (short 16-beat bursts, then natural silence!)
    if (this.cadenceBeatsLeft > 0) {
      this.cadenceBeatTimer -= dt;
      if (this.cadenceBeatTimer <= 0) {
        this.cadenceBeatTimer = 0.21; // Crisp ~142 BPM Napoleonic Pas-de-Charge cadence
        const s = this.cadenceStep % 16;
        this.cadenceStep++;
        this.cadenceBeatsLeft--;

        // Classic military snare pattern: BOOM-ta-da-BOOM-ta / roll
        if (s === 0 || s === 4 || s === 8 || s === 12) {
          this.triggerBassDrum(now, 0.14);
          this.triggerSnare(now, 0.095, true);
        } else if (s === 2 || s === 6 || s === 10 || s === 14) {
          this.triggerSnare(now, 0.068, false);
        } else if (s === 3 || s === 11 || s === 15) {
          // Crisp double-stroke flam leading into downbeat
          this.triggerSnare(now, 0.048, false);
          this.triggerSnare(now + 0.065, 0.06, false);
        }
      }
    } else {
      this.cadenceCooldown -= dt;
      if (this.cadenceCooldown <= 0) {
        this.cadenceBeatsLeft = 16; // One crisp 4-bar war drum cadence
        this.cadenceStep = 0;
        this.cadenceBeatTimer = 0;
        this.cadenceCooldown = 9.5 + Math.random() * 8.0; // Natural pause between drum cadences
      }
    }

    // 2. Occasional distant French Horn / Bugle call echoing across the 2km battlefield
    this.distantHornCooldown -= dt;
    if (this.distantHornCooldown <= 0) {
      this.distantHornCooldown = 16.0 + Math.random() * 14.0;
      const calls = [
        [293.66, 369.99, 440.0], // D4 - F#4 - A4 distant infantry horn
        [329.63, 440.0, 523.25], // E4 - A4 - C5 distant cavalry horn
        [261.63, 392.0, 523.25, 392.0], // C4 - G4 - C5 - G4 distant corps signal
      ];
      const motif = calls[Math.floor(Math.random() * calls.length)];
      motif.forEach((f, idx) => {
        const dur = idx === motif.length - 1 ? 0.65 : 0.24;
        this.triggerBrassNote(f, now + idx * 0.23, dur, 0.042, true);
      });
    }

    // 3. Subtle distant artillery horizon rumble so the battle feels massive & alive
    this.distantRumbleCooldown -= dt;
    if (this.distantRumbleCooldown <= 0) {
      this.distantRumbleCooldown = 6.5 + Math.random() * 7.5;
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(165, now);
      lp.frequency.exponentialRampToValueAtTime(55, now + 0.9);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.085, now + 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.05);
      noise.connect(lp);
      lp.connect(g);
      g.connect(this.masterGain);
      noise.start(now);
      noise.stop(now + 1.1);
    }
  }

  private startBattlefieldWind(): void {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 220;
    filter.Q.value = 1.6;

    const gain = this.ctx.createGain();
    gain.gain.value = 0.045;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start();
  }

  // ─── TACTICAL NAPOLEONIC HORN & DRUM CUES ───

  /**
   * Dramatic Opening Battle Fanfare: Snare roll + Bass drums + Grand French Brass Horn!
   */
  public playBattleStartFanfare(): void {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    // Rapid snare drum roll building into downbeat
    for (let i = 0; i < 8; i++) {
      this.triggerSnare(now + i * 0.055, 0.08 + i * 0.012, i === 7);
    }
    this.triggerBassDrum(now + 0.44, 0.34);
    this.triggerBassDrum(now + 0.88, 0.28);

    // Grand Napoleonic brass horn call (D4 -> A4 -> D5 -> F#5)
    const notes: [number, number, number][] = [
      [293.66, 0.44, 0.22],
      [440.0, 0.66, 0.22],
      [587.33, 0.88, 0.32],
      [739.99, 1.22, 0.68],
    ];
    for (const [f, off, dur] of notes) {
      this.triggerBrassNote(f, now + off, dur, 0.14, true);
    }
  }

  /**
   * Iconic Cavalry Charge Bugle Call + Thundering Snare Roll!
   */
  public playChargeHorn(): void {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    const notes: [number, number, number][] = [
      [392.0, 0.0, 0.11], // G4
      [523.25, 0.11, 0.11], // C5
      [659.25, 0.22, 0.11], // E5
      [783.99, 0.33, 0.22], // G5
      [659.25, 0.56, 0.11], // E5
      [783.99, 0.68, 0.42], // G5!!
    ];
    for (const [f, off, dur] of notes) {
      this.triggerBrassNote(f, now + off, dur, 0.145, false);
    }
    this.triggerBassDrum(now, 0.26);
    this.triggerSnare(now + 0.33, 0.16, true);
    this.triggerBassDrum(now + 0.68, 0.28);
  }

  /**
   * Formation Drum Signal: Rapid alarm drum roll + warning horn for Square, crisp snare drill for Line/Column!
   */
  public playFormationDrums(isSquareAlarm = false): void {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    if (isSquareAlarm) {
      for (let i = 0; i < 9; i++) {
        this.triggerSnare(now + i * 0.048, 0.12 + (i % 2) * 0.04, i === 8);
      }
      this.triggerBassDrum(now, 0.24);
      this.triggerBassDrum(now + 0.38, 0.26);
      this.triggerBrassNote(440.0, now + 0.05, 0.18, 0.11, false);
      this.triggerBrassNote(587.33, now + 0.24, 0.28, 0.12, false);
    } else {
      this.triggerSnare(now, 0.14, true);
      this.triggerSnare(now + 0.08, 0.1, false);
      this.triggerSnare(now + 0.14, 0.1, false);
      this.triggerSnare(now + 0.22, 0.16, true);
      this.triggerBassDrum(now + 0.22, 0.2);
    }
  }

  public playRallyBugle(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes: [number, number, number][] = [
      [392.0, 0.0, 0.13],
      [523.25, 0.13, 0.13],
      [659.25, 0.26, 0.15],
      [783.99, 0.42, 0.52],
    ];
    for (const [f, off, dur] of notes) {
      this.triggerBrassNote(f, now + off, dur, 0.15, false);
      this.triggerBrassNote(f * 0.5, now + off, dur, 0.08, true);
    }
    this.triggerBassDrum(now, 0.28);
    this.triggerBassDrum(now + 0.42, 0.3);
    this.playCheer();
  }

  public playOrderCue(isAttack: boolean): void {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    if (isAttack) {
      // Crisp Napoleonic Brass Advance Horn + Snare Tap
      this.triggerBrassNote(392.0, now, 0.12, 0.12, true);
      this.triggerBrassNote(523.25, now + 0.12, 0.13, 0.13, true);
      this.triggerBrassNote(659.25, now + 0.25, 0.26, 0.13, true);
      this.triggerSnare(now, 0.14, true);
      this.triggerBassDrum(now + 0.25, 0.2);
    } else {
      // Authentic Quickstep Snare & Bass Drum March Command!
      this.triggerSnare(now, 0.15, true);
      this.triggerSnare(now + 0.075, 0.11, false);
      this.triggerSnare(now + 0.16, 0.16, true);
      this.triggerBassDrum(now + 0.16, 0.19);
    }
  }

  public playCheer(): void {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    for (const freq of [460, 740, 1080]) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'bandpass';
      filt.frequency.setValueAtTime(freq, now);
      filt.frequency.linearRampToValueAtTime(freq * 1.18, now + 0.48);
      filt.Q.value = 2.6;

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.09, now + 0.16);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.05);

      src.connect(filt);
      filt.connect(g);
      g.connect(this.masterGain);
      src.start(now);
      src.stop(now + 1.1);
    }
  }

  // ─── REALISTIC NAPOLEONIC COMBAT SFX ───

  public playMusketVolley(distance: number, count = 8): void {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain || this.muted) return;
    if (distance > 540) return;

    const distFrac = 1 - distance / 540;
    const atten = Math.max(0.06, distFrac) * 0.36;
    const pops = Math.min(9, Math.max(3, Math.round(count / 12)));
    const baseNow = this.ctx.currentTime;

    for (let i = 0; i < pops; i++) {
      const t = baseNow + i * 0.024 + Math.random() * 0.03;

      // Sharp flintlock black-powder crack
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      const bright = 900 + distFrac * 1500 + Math.random() * 480;
      filter.frequency.setValueAtTime(bright, t);
      filter.frequency.exponentialRampToValueAtTime(220, t + 0.16);
      filter.Q.value = 0.72;

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(atten * (0.75 + Math.random() * 0.45), t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.19);

      noise.connect(filter);
      filter.connect(g);
      g.connect(this.masterGain);
      noise.start(t);
      noise.stop(t + 0.21);
    }
  }

  public playCannonBoom(distance: number): void {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain || this.muted) return;
    if (distance > 860) return;

    const now = this.ctx.currentTime;
    const distFrac = 1 - distance / 860;
    const atten = Math.max(0.1, distFrac) * 0.82;

    // 1. Sub-bass 12-pounder muzzle concussion wave
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(106, now);
    osc.frequency.exponentialRampToValueAtTime(24, now + 0.58);
    const oGain = this.ctx.createGain();
    oGain.gain.setValueAtTime(0.75 * atten, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
    osc.connect(oGain);
    oGain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.68);

    // 2. Sharp initial iron breech crack (closer = brighter)
    const crack = this.ctx.createBufferSource();
    crack.buffer = this.noiseBuffer;
    const crackF = this.ctx.createBiquadFilter();
    crackF.type = 'bandpass';
    crackF.frequency.setValueAtTime(520 + distFrac * 850, now);
    crackF.frequency.exponentialRampToValueAtTime(150, now + 0.22);
    const crackG = this.ctx.createGain();
    crackG.gain.setValueAtTime(0.58 * atten, now);
    crackG.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    crack.connect(crackF);
    crackF.connect(crackG);
    crackG.connect(this.masterGain);
    crack.start(now);
    crack.stop(now + 0.28);

    // 3. Rolling valley cannon echo thunder tail
    const echo = this.ctx.createBufferSource();
    echo.buffer = this.noiseBuffer;
    const echoF = this.ctx.createBiquadFilter();
    echoF.type = 'lowpass';
    echoF.frequency.setValueAtTime(420, now + 0.06);
    echoF.frequency.exponentialRampToValueAtTime(85, now + 1.05);
    const echoG = this.ctx.createGain();
    echoG.gain.setValueAtTime(0.45 * atten, now + 0.06);
    echoG.gain.exponentialRampToValueAtTime(0.001, now + 1.15);
    echo.connect(echoF);
    echoF.connect(echoG);
    echoG.connect(this.masterGain);
    echo.start(now + 0.06);
    echo.stop(now + 1.2);
  }

  public playCanisterBlast(distance: number): void {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain || this.muted) return;
    if (distance > 620) return;
    const now = this.ctx.currentTime;
    const atten = Math.max(0.12, 1 - distance / 620) * 0.72;

    this.triggerBassDrum(now, 0.35 * atten);

    // Tearing grapeshot shotgun roar
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2350, now);
    filter.frequency.exponentialRampToValueAtTime(280, now + 0.38);
    filter.Q.value = 0.5;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(atten, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.44);

    noise.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    noise.start(now);
    noise.stop(now + 0.46);
  }

  public playExplosion(distance: number): void {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain || this.muted) return;
    if (distance > 760) return;
    const now = this.ctx.currentTime;
    const atten = Math.max(0.1, 1 - distance / 760) * 0.72;

    const sub = this.ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(84, now);
    sub.frequency.exponentialRampToValueAtTime(22, now + 0.65);
    const sG = this.ctx.createGain();
    sG.gain.setValueAtTime(0.65 * atten, now);
    sG.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
    sub.connect(sG);
    sG.connect(this.masterGain);
    sub.start(now);
    sub.stop(now + 0.75);

    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(640, now);
    filter.frequency.exponentialRampToValueAtTime(75, now + 0.78);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(atten, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.85);

    noise.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    noise.start(now);
    noise.stop(now + 0.88);
  }

  public playIceCrack(distance: number): void {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain || this.muted) return;
    if (distance > 780) return;
    const now = this.ctx.currentTime;
    const atten = Math.max(0.15, 1 - distance / 780) * 0.62;

    for (let i = 0; i < 3; i++) {
      const t = now + i * 0.045;
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(2400 - i * 450, t);
      osc.frequency.exponentialRampToValueAtTime(520, t + 0.09);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.2 * atten, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.12);
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.value = 620;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.45 * atten, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.56);
    noise.connect(filt);
    filt.connect(g);
    g.connect(this.masterGain);
    noise.start(now + 0.08);
    noise.stop(now + 0.6);
  }

  /**
   * Realistic bayonet & cavalry saber steel-on-steel clash (inharmonic metallic ring, not a beep!).
   */
  public playMeleeClash(distance: number): void {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain || this.muted) return;
    if (distance > 360) return;
    const now = this.ctx.currentTime;
    if (now - this.lastMeleeTime < 0.2) return;
    this.lastMeleeTime = now;

    const atten = Math.max(0.07, 1 - distance / 360) * 0.18;
    const base = 1850 + Math.random() * 850;
    for (const ratio of [1.0, 1.54, 2.27]) {
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(base * ratio, now);
      osc.frequency.exponentialRampToValueAtTime(base * ratio * 0.94, now + 0.11);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(atten / ratio, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.13);
    }
  }

  /**
   * Thundering earthy cavalry hoofbeats (4-beat lowpass turf thuds).
   */
  public playCavalryHooves(distance: number): void {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain || this.muted) return;
    if (distance > 360) return;
    const now = this.ctx.currentTime;
    if (now - this.lastHoofTime < 0.28) return;
    this.lastHoofTime = now;

    const atten = Math.max(0.08, 1 - distance / 360) * 0.28;
    for (let i = 0; i < 4; i++) {
      const t = now + i * 0.065 + Math.random() * 0.015;
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 180 + Math.random() * 70;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(atten * (i === 0 ? 1.0 : 0.72), t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
      noise.connect(lp);
      lp.connect(g);
      g.connect(this.masterGain);
      noise.start(t);
      noise.stop(t + 0.06);
    }
  }

  /**
   * Proximity marching snare & bass drum cadence from nearby advancing infantry!
   */
  public playMarchCadence(distance: number): void {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain || this.muted) return;
    if (distance > 340) return;
    const now = this.ctx.currentTime;
    if (now - this.lastDrumTime < 0.85) return;
    this.lastDrumTime = now;

    const atten = Math.max(0.05, 1 - distance / 340) * 0.17;
    this.triggerBassDrum(now, atten * 0.9);
    this.triggerSnare(now, atten * 0.8, true);
    this.triggerSnare(now + 0.18, atten * 0.55, false);
    this.triggerSnare(now + 0.36, atten * 0.72, false);
  }

  public playBattleEnd(victory: boolean): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    if (victory) {
      for (let i = 0; i < 6; i++) this.triggerSnare(now + i * 0.055, 0.11, i === 5);
      const notes: [number, number, number][] = [
        [392.0, 0.32, 0.2],
        [493.88, 0.52, 0.2],
        [587.33, 0.72, 0.26],
        [783.99, 1.0, 0.95],
      ];
      for (const [f, off, dur] of notes) {
        this.triggerBrassNote(f, now + off, dur, 0.16, false);
        this.triggerBrassNote(f * 0.5, now + off, dur, 0.1, true);
      }
      this.triggerBassDrum(now + 0.32, 0.3);
      this.triggerBassDrum(now + 1.0, 0.35);
      this.playCheer();
    } else {
      // Solemn low horn & muffled funeral drum on defeat
      const notes: [number, number, number][] = [
        [329.63, 0.0, 0.35],
        [293.66, 0.36, 0.35],
        [261.63, 0.72, 0.4],
        [196.0, 1.15, 0.95],
      ];
      for (const [f, off, dur] of notes) {
        this.triggerBrassNote(f, now + off, dur, 0.14, true);
      }
      this.triggerBassDrum(now, 0.26);
      this.triggerBassDrum(now + 0.72, 0.26);
      this.triggerBassDrum(now + 1.15, 0.3);
    }
  }
}
