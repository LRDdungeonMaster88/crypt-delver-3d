// Heavy steel, parry clang, spike snap, oil blast, and dark bell SFX for IRON & ASH

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    return this.ctx;
  }

  setMuted(m) {
    this.muted = m;
  }

  noise(dur, f0, f1, vol) {
    if (this.muted) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.3);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const flt = ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.setValueAtTime(f0, t);
    flt.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(flt);
    flt.connect(g);
    g.connect(ctx.destination);
    src.start(t);
  }

  tone(type, f0, f1, dur, vol, delay = 0) {
    if (this.muted) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(25, f1), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.03);
  }

  slash(combo) {
    this.noise(0.13, 1400 + combo * 160, 320, 0.16);
    this.tone('triangle', 260 + combo * 40, 110, 0.1, 0.06);
  }

  hit(crit = false) {
    this.noise(crit ? 0.18 : 0.09, crit ? 900 : 480, 90, crit ? 0.24 : 0.16);
    this.tone('sawtooth', crit ? 220 : 140, 48, crit ? 0.18 : 0.11, crit ? 0.16 : 0.1);
  }

  parry() {
    // Crisp ringing steel clang
    this.tone('triangle', 1180, 920, 0.36, 0.15);
    this.tone('sine', 1760, 1420, 0.28, 0.1);
    this.noise(0.08, 2800, 1000, 0.14);
  }

  shove() {
    this.noise(0.16, 420, 90, 0.2);
    this.tone('sine', 130, 52, 0.16, 0.14);
  }

  roll() {
    this.noise(0.14, 650, 180, 0.1);
  }

  boom() {
    this.noise(0.55, 850, 45, 0.34);
    this.tone('triangle', 95, 22, 0.5, 0.26);
  }

  flask() {
    this.tone('sine', 420, 680, 0.24, 0.08);
    this.tone('sine', 640, 960, 0.26, 0.07, 0.08);
  }

  hurt() {
    this.noise(0.18, 320, 70, 0.22);
    this.tone('sawtooth', 120, 38, 0.22, 0.16);
  }

  bell() {
    this.tone('sine', 220, 218, 1.0, 0.14);
    this.tone('triangle', 440, 434, 0.7, 0.06);
  }
}
