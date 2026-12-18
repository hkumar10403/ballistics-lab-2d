/**
 * BALLISTICS LAB - Procedural Web Audio Ballistics Engine
 * 100% procedural synthesis via Web Audio API. Zero external audio assets required.
 */

class SoundSystem {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.slowMoFilter = null;
    this.isMuted = false;
    this.volume = 0.8;
    this.isSlowMo = false;
    this.initialized = false;
  }

  init() {
    if (this.initialized && this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
      return;
    }

    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) {
      console.warn('Web Audio API not supported on this browser.');
      return;
    }

    this.ctx = new AudioContextClass();

    // Master Lowpass Filter for Bullet-Time / Slow-Mo effect
    this.slowMoFilter = this.ctx.createBiquadFilter();
    this.slowMoFilter.type = 'lowpass';
    this.slowMoFilter.frequency.setValueAtTime(20000, this.ctx.currentTime);
    this.slowMoFilter.Q.setValueAtTime(1.0, this.ctx.currentTime);

    // Master Gain
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.setValueAtTime(this.isMuted ? 0 : this.volume, this.ctx.currentTime);

    // Audio graph: Sound Source -> slowMoFilter -> masterGain -> destination
    this.slowMoFilter.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);

    this.initialized = true;
  }

  ensureReady() {
    if (!this.initialized) {
      this.init();
    } else if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  setMute(mute) {
    this.isMuted = !!mute;
    if (this.masterGain && this.ctx) {
      const target = this.isMuted ? 0 : this.volume;
      this.masterGain.gain.cancelScheduledValues(this.ctx.currentTime);
      this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.02);
    }
    return this.isMuted;
  }

  toggleMute() {
    return this.setMute(!this.isMuted);
  }

  setSlowMotion(active) {
    this.isSlowMo = !!active;
    if (!this.ctx || !this.slowMoFilter) return;

    const t = this.ctx.currentTime;
    this.slowMoFilter.frequency.cancelScheduledValues(t);
    if (this.isSlowMo) {
      // Muffler / underwater time-dilation acoustics
      this.slowMoFilter.frequency.setTargetAtTime(950, t, 0.08);
      this.slowMoFilter.Q.setTargetAtTime(3.5, t, 0.08);
      this.playSlowMoTransition(true);
    } else {
      this.slowMoFilter.frequency.setTargetAtTime(20000, t, 0.08);
      this.slowMoFilter.Q.setTargetAtTime(1.0, t, 0.08);
      this.playSlowMoTransition(false);
    }
  }

  createNoiseBuffer(duration = 0.5) {
    if (!this.ctx) return null;
    const bufferSize = Math.floor(this.ctx.sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  /**
   * P226 9mm Tactical Pistol Gunshot
   */
  playPistol() {
    this.ensureReady();
    if (!this.ctx || this.isMuted) return;

    const t = this.ctx.currentTime;
    const speed = this.isSlowMo ? 0.35 : 1.0;

    // 1. Initial High-Pressure Crack (Bandpass noise)
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.createNoiseBuffer(0.12 * speed);
    const noiseFilter = this.ctx.createBiquadFilter();
    noiseFilter.type = 'bandpass';
    noiseFilter.frequency.setValueAtTime(this.isSlowMo ? 800 : 2400, t);
    noiseFilter.Q.setValueAtTime(1.8, t);

    const noiseGain = this.ctx.createGain();
    noiseGain.gain.setValueAtTime(1.0, t);
    noiseGain.gain.exponentialRampToValueAtTime(0.01, t + 0.09 * speed);

    noise.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(this.slowMoFilter);
    noise.start(t);

    // 2. Body / Punch (Pitch-sweeping sine)
    const osc = this.ctx.createOscillator();
    const oscGain = this.ctx.createGain();
    osc.type = 'sine';
    const startFreq = this.isSlowMo ? 180 : 420;
    const endFreq = this.isSlowMo ? 25 : 55;
    osc.frequency.setValueAtTime(startFreq, t);
    osc.frequency.exponentialRampToValueAtTime(endFreq, t + 0.12 * speed);

    oscGain.gain.setValueAtTime(0.9, t);
    oscGain.gain.exponentialRampToValueAtTime(0.001, t + 0.14 * speed);

    osc.connect(oscGain);
    oscGain.connect(this.slowMoFilter);
    osc.start(t);
    osc.stop(t + 0.15 * speed);

    // 3. Mechanical slide action snap (slight delay)
    setTimeout(() => {
      this.playMechanicalClick(0.7, 1800);
    }, (40 * speed));
  }

  /**
   * M870 12-Gauge Pump Shotgun Blast
   */
  playShotgun() {
    this.ensureReady();
    if (!this.ctx || this.isMuted) return;

    const t = this.ctx.currentTime;
    const speed = this.isSlowMo ? 0.35 : 1.0;

    // 1. Heavy Muzzle Concussion (Low-frequency sub rumble)
    const sub = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    sub.type = 'triangle';
    sub.frequency.setValueAtTime(this.isSlowMo ? 70 : 160, t);
    sub.frequency.exponentialRampToValueAtTime(this.isSlowMo ? 18 : 35, t + 0.35 * speed);

    subGain.gain.setValueAtTime(1.3, t);
    subGain.gain.exponentialRampToValueAtTime(0.001, t + 0.38 * speed);

    sub.connect(subGain);
    subGain.connect(this.slowMoFilter);
    sub.start(t);
    sub.stop(t + 0.4 * speed);

    // 2. Roaring Blast Noise (Wideband punch)
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.createNoiseBuffer(0.3 * speed);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(this.isSlowMo ? 1200 : 3800, t);
    filter.frequency.exponentialRampToValueAtTime(this.isSlowMo ? 200 : 400, t + 0.28 * speed);

    const noiseGain = this.ctx.createGain();
    noiseGain.gain.setValueAtTime(1.1, t);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, t + 0.3 * speed);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(this.slowMoFilter);
    noise.start(t);
  }

  /**
   * M870 Mechanical Pump Rack (clack-clack)
   */
  playPumpRack() {
    this.ensureReady();
    if (!this.ctx || this.isMuted) return;

    const t = this.ctx.currentTime;
    const speed = this.isSlowMo ? 0.4 : 1.0;

    // Slide back (heavy mechanical chunk)
    this.playMechanicalClick(0.65, 950);
    // Slide forward (lock chamber)
    setTimeout(() => {
      this.playMechanicalClick(0.85, 1400);
    }, 140 * speed);
  }

  /**
   * M24 Bolt-Action Sniper Rifle Gunshot
   */
  playSniper() {
    this.ensureReady();
    if (!this.ctx || this.isMuted) return;

    const t = this.ctx.currentTime;
    const speed = this.isSlowMo ? 0.3 : 1.0;

    // 1. Supersonic Whip Shockwave (Sharp high-frequency noise spike)
    const whip = this.ctx.createBufferSource();
    whip.buffer = this.createNoiseBuffer(0.06 * speed);
    const whipFilter = this.ctx.createBiquadFilter();
    whipFilter.type = 'highpass';
    whipFilter.frequency.setValueAtTime(this.isSlowMo ? 1800 : 5000, t);

    const whipGain = this.ctx.createGain();
    whipGain.gain.setValueAtTime(1.4, t);
    whipGain.gain.exponentialRampToValueAtTime(0.001, t + 0.05 * speed);

    whip.connect(whipFilter);
    whipFilter.connect(whipGain);
    whipGain.connect(this.slowMoFilter);
    whip.start(t);

    // 2. High-Caliber Heavy Concussion (.308 punch)
    const punch = this.ctx.createOscillator();
    const punchGain = this.ctx.createGain();
    punch.type = 'sawtooth';
    punch.frequency.setValueAtTime(this.isSlowMo ? 140 : 310, t);
    punch.frequency.exponentialRampToValueAtTime(this.isSlowMo ? 20 : 38, t + 0.4 * speed);

    punchGain.gain.setValueAtTime(1.2, t);
    punchGain.gain.exponentialRampToValueAtTime(0.001, t + 0.45 * speed);

    punch.connect(punchGain);
    punchGain.connect(this.slowMoFilter);
    punch.start(t);
    punch.stop(t + 0.48 * speed);

    // 3. Extended distant echo / range reverberation
    const echo = this.ctx.createBufferSource();
    echo.buffer = this.createNoiseBuffer(0.7 * speed);
    const echoFilter = this.ctx.createBiquadFilter();
    echoFilter.type = 'bandpass';
    echoFilter.frequency.setValueAtTime(this.isSlowMo ? 350 : 700, t);
    echoFilter.Q.setValueAtTime(3.0, t);

    const echoGain = this.ctx.createGain();
    echoGain.gain.setValueAtTime(0.45, t + 0.04);
    echoGain.gain.exponentialRampToValueAtTime(0.001, t + 0.65 * speed);

    echo.connect(echoFilter);
    echoFilter.connect(echoGain);
    echoGain.connect(this.slowMoFilter);
    echo.start(t);
  }

  /**
   * M24 Bolt Chamber Cycle (unlatch -> pull back -> push forward -> lock down)
   */
  playBoltCycle() {
    this.ensureReady();
    if (!this.ctx || this.isMuted) return;

    const speed = this.isSlowMo ? 0.35 : 1.0;
    // 1. Bolt handle up
    this.playMechanicalClick(0.5, 2100);
    // 2. Pull back & eject casing
    setTimeout(() => {
      this.playMechanicalClick(0.7, 1200);
      this.playCasingDrop('sniper');
    }, 180 * speed);
    // 3. Push forward & chamber new cartridge
    setTimeout(() => {
      this.playMechanicalClick(0.65, 1450);
    }, 420 * speed);
    // 4. Bolt handle lock down
    setTimeout(() => {
      this.playMechanicalClick(0.8, 2500);
    }, 600 * speed);
  }

  /**
   * Metallic TING on steel reactive plates
   */
  playSteelHit(pitchMultiplier = 1.0) {
    this.ensureReady();
    if (!this.ctx || this.isMuted) return;

    const t = this.ctx.currentTime;
    const baseFreq = (2400 + Math.random() * 400) * pitchMultiplier;

    // Pure metallic resonant sine pair
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const gain1 = this.ctx.createGain();
    const gain2 = this.ctx.createGain();

    osc1.type = 'sine';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(baseFreq, t);
    osc2.frequency.setValueAtTime(baseFreq * 1.62, t); // Metallic harmonic ratio

    gain1.gain.setValueAtTime(0.7, t);
    gain1.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);

    gain2.gain.setValueAtTime(0.4, t);
    gain2.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);

    osc1.connect(gain1);
    gain1.connect(this.slowMoFilter);
    osc2.connect(gain2);
    gain2.connect(this.slowMoFilter);

    osc1.start(t);
    osc2.start(t);
    osc1.stop(t + 0.5);
    osc2.stop(t + 0.35);

    // Initial sharp tap
    this.playMechanicalClick(0.3, 4000);
  }

  /**
   * Steel Ricochet "PING-PZZEEEUUW" with Doppler pitch sweep
   */
  playRicochet() {
    this.ensureReady();
    if (!this.ctx || this.isMuted) return;

    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    const startF = 3200 + Math.random() * 800;
    const endF = 450 + Math.random() * 200;

    osc.frequency.setValueAtTime(startF, t);
    osc.frequency.exponentialRampToValueAtTime(endF, t + 0.28);

    // Highpass to keep the buzzing ricochet sizzle
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(900, t);

    gain.gain.setValueAtTime(0.65, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.3);

    osc.connect(hp);
    hp.connect(gain);
    gain.connect(this.slowMoFilter);

    osc.start(t);
    osc.stop(t + 0.32);
  }

  /**
   * Glass Shatter effect
   */
  playGlassShatter() {
    this.ensureReady();
    if (!this.ctx || this.isMuted) return;

    const t = this.ctx.currentTime;

    // Highpass noise crash
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.createNoiseBuffer(0.35);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(3200, t);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.85, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.32);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.slowMoFilter);
    noise.start(t);

    // High-pitched crystal shards pinging
    [2800, 3600, 4900].forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const oscGain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq + (Math.random() * 300 - 150), t + idx * 0.02);
      oscGain.gain.setValueAtTime(0.25, t + idx * 0.02);
      oscGain.gain.exponentialRampToValueAtTime(0.001, t + 0.15 + idx * 0.04);

      osc.connect(oscGain);
      oscGain.connect(this.slowMoFilter);
      osc.start(t + idx * 0.02);
      osc.stop(t + 0.25);
    });
  }

  /**
   * Explosive Red Barrel Detonation
   */
  playExplosion() {
    this.ensureReady();
    if (!this.ctx || this.isMuted) return;

    const t = this.ctx.currentTime;
    const speed = this.isSlowMo ? 0.4 : 1.0;

    // 1. Deep Sub Concussion
    const sub = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(this.isSlowMo ? 45 : 95, t);
    sub.frequency.exponentialRampToValueAtTime(15, t + 0.7 * speed);

    subGain.gain.setValueAtTime(1.5, t);
    subGain.gain.exponentialRampToValueAtTime(0.001, t + 0.75 * speed);

    sub.connect(subGain);
    subGain.connect(this.slowMoFilter);
    sub.start(t);
    sub.stop(t + 0.8 * speed);

    // 2. Fiery Roar (Lowpass noise with decay)
    const roar = this.ctx.createBufferSource();
    roar.buffer = this.createNoiseBuffer(0.9 * speed);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(this.isSlowMo ? 800 : 2200, t);
    filter.frequency.exponentialRampToValueAtTime(120, t + 0.8 * speed);

    const roarGain = this.ctx.createGain();
    roarGain.gain.setValueAtTime(1.2, t);
    roarGain.gain.exponentialRampToValueAtTime(0.001, t + 0.85 * speed);

    roar.connect(filter);
    filter.connect(roarGain);
    roarGain.connect(this.slowMoFilter);
    roar.start(t);
  }

  /**
   * Aerial Clay Disc Shatter
   */
  playClayBreak() {
    this.ensureReady();
    if (!this.ctx || this.isMuted) return;

    const t = this.ctx.currentTime;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.createNoiseBuffer(0.18);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1100, t);
    filter.Q.setValueAtTime(2.0, t);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.8, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.slowMoFilter);
    noise.start(t);
  }

  /**
   * Spinning Brass Shell Casing Drop & Bounce
   */
  playCasingDrop(type = 'pistol') {
    this.ensureReady();
    if (!this.ctx || this.isMuted) return;

    let baseFreq = 3800;
    let volume = 0.22;
    if (type === 'shotgun') {
      baseFreq = 1600; // Plastic/brass shell thud
      volume = 0.28;
    } else if (type === 'sniper') {
      baseFreq = 2600; // Heavy .308 brass casing
      volume = 0.32;
    }

    // First bounce
    this.playCasingTing(baseFreq, volume);

    // Second smaller bounce
    setTimeout(() => {
      this.playCasingTing(baseFreq * (0.95 + Math.random() * 0.1), volume * 0.55);
    }, 110 + Math.random() * 40);
  }

  playCasingTing(freq, vol) {
    if (!this.ctx || this.isMuted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t);

    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);

    osc.connect(gain);
    gain.connect(this.slowMoFilter);
    osc.start(t);
    osc.stop(t + 0.09);
  }

  /**
   * Active Reload Sound Cues
   */
  playActiveReload(status) {
    this.ensureReady();
    if (!this.ctx || this.isMuted) return;

    const t = this.ctx.currentTime;
    if (status === 'start') {
      // Magazine unlatch / pull
      this.playMechanicalClick(0.5, 1200);
    } else if (status === 'sweet') {
      // Perfect Tactical Reload sweet spot chime (clean positive chord)
      [1046.5, 1318.5, 1567.98].forEach((freq, idx) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, t + idx * 0.02);
        gain.gain.setValueAtTime(0.35, t + idx * 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.3 + idx * 0.02);
        osc.connect(gain);
        gain.connect(this.slowMoFilter);
        osc.start(t + idx * 0.02);
        osc.stop(t + 0.35);
      });
      // Tactical lock click
      setTimeout(() => this.playMechanicalClick(0.8, 2200), 40);
    } else if (status === 'fail') {
      // Jammed / missed timing dull click
      this.playMechanicalClick(0.4, 450);
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(140, t);
      osc.frequency.linearRampToValueAtTime(70, t + 0.15);
      gain.gain.setValueAtTime(0.25, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(gain);
      gain.connect(this.slowMoFilter);
      osc.start(t);
      osc.stop(t + 0.18);
    } else {
      // Standard finish reload
      this.playMechanicalClick(0.6, 1750);
    }
  }

  /**
   * Dry Fire Empty Click
   */
  playDryFire() {
    this.ensureReady();
    this.playMechanicalClick(0.65, 3200);
  }

  playMechanicalClick(vol = 0.5, freq = 2000) {
    if (!this.ctx || this.isMuted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.3, t + 0.03);

    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.035);

    osc.connect(gain);
    gain.connect(this.slowMoFilter);
    osc.start(t);
    osc.stop(t + 0.04);
  }

  playSlowMoTransition(entering) {
    if (!this.ctx || this.isMuted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    if (entering) {
      // Drop pitch
      osc.frequency.setValueAtTime(360, t);
      osc.frequency.exponentialRampToValueAtTime(70, t + 0.35);
    } else {
      // Rise pitch
      osc.frequency.setValueAtTime(90, t);
      osc.frequency.exponentialRampToValueAtTime(420, t + 0.25);
    }

    gain.gain.setValueAtTime(0.4, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.38);
  }

  playUIPop() {
    this.ensureReady();
    if (!this.ctx || this.isMuted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(800, t);
    osc.frequency.exponentialRampToValueAtTime(1400, t + 0.04);
    gain.gain.setValueAtTime(0.2, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.06);
  }
}

// Global Sound Instance
window.SoundSystem = SoundSystem;
window.audioEngine = new SoundSystem();
