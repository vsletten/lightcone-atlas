// ============================================================================
// LIGHTCONE // PROCEDURAL COSMOLOGICAL & STARSHIP WEB AUDIO SYNTHESIZER
// ============================================================================
// Subtle observatory telemetry tones, redshift-shifted harmonic chimes, and
// optional starship hyperdrive / autopilot audio cues (muted by default).

class CosmicAudio {
  constructor() {
    this.enabled = false;
    this.ctx = null;
  }

  _ensureCtx() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setEnabled(flag) {
    this.enabled = Boolean(flag);
    if (this.enabled) {
      this._ensureCtx();
      this.playLock(0.2);
    }
  }

  toggle() {
    this.setEnabled(!this.enabled);
    return this.enabled;
  }

  _tone(freq, duration = 0.09, type = 'sine', gainVal = 0.045, delay = 0, freqEnd = null) {
    if (!this.enabled) return;
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(36, freq), now);
    if (freqEnd !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(36, freqEnd), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.03);
  }

  click() {
    this._tone(1040, 0.028, 'triangle', 0.028);
  }

  playLock(z = 0) {
    const stretch = 1 / Math.pow(1 + Math.max(0, Math.min(20, z)), 0.32);
    const base = 660 * stretch;
    this._tone(base, 0.09, 'sine', 0.042, 0);
    this._tone(base * 1.5, 0.14, 'sine', 0.038, 0.055);
  }

  lock(z = 0) {
    this.playLock(z);
  }

  ping(z = 0) {
    const stretch = 1 / Math.pow(1 + Math.max(0, Math.min(20, z)), 0.28);
    this._tone(1280 * stretch, 0.42, 'sine', 0.05, 0, 920 * stretch);
    this._tone(2560 * stretch, 0.18, 'triangle', 0.016, 0.025, 1920 * stretch);
  }

  morph() {
    this._tone(220, 0.32, 'sine', 0.032, 0, 440);
    this._tone(330, 0.28, 'triangle', 0.018, 0.04, 660);
  }

  /**
   * Starship Hyperdrive / Warp Jump engage sweep
   */
  warpEngage() {
    this._tone(68, 0.62, 'sawtooth', 0.028, 0, 210);
    this._tone(136, 0.58, 'sine', 0.042, 0.02, 540);
    this._tone(440, 0.36, 'triangle', 0.02, 0.08, 1220);
  }

  /**
   * Starship Hyperdrive drop-out deceleration chime
   */
  warpDisengage() {
    this._tone(320, 0.42, 'sine', 0.038, 0, 82);
    this._tone(640, 0.28, 'triangle', 0.018, 0.02, 220);
  }

  /**
   * Enter/Exit Cockpit Bridge power-up triad
   */
  cockpitToggle(entering) {
    if (entering) {
      this._tone(180, 0.16, 'sine', 0.035, 0, 260);
      this._tone(360, 0.18, 'triangle', 0.025, 0.07, 520);
      this._tone(720, 0.22, 'sine', 0.022, 0.14);
    } else {
      this._tone(520, 0.16, 'sine', 0.03, 0, 220);
    }
  }
}

export const sfx = new CosmicAudio();
