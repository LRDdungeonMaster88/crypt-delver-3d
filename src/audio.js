// Procedural Web Audio SFX for Crypt Delver 3D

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
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setMuted(m) {
    this.muted = m;
  }

  noise(duration, freqStart, freqEnd, vol) {
    if (this.muted) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    const len = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);

    const src = ctx.createBufferSource();
    src.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(freqStart, t);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t + duration);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(t);
  }

  tone(type, f1, f2, duration, vol, delay = 0) {
    if (this.muted) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f1, t);
    if (f2 !== f1) osc.frequency.exponentialRampToValueAtTime(Math.max(30, f2), t + duration);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  slash() {
    this.noise(0.14, 1600, 380, 0.16);
    this.tone('triangle', 320, 140, 0.11, 0.06);
  }

  hit() {
    this.noise(0.09, 520, 120, 0.15);
    this.tone('sawtooth', 160, 58, 0.12, 0.11);
  }

  crate() {
    this.noise(0.14, 900, 180, 0.18);
    this.tone('square', 140, 62, 0.1, 0.08);
  }

  bolt() {
    this.tone('sine', 780, 290, 0.18, 0.1);
    this.tone('triangle', 1100, 520, 0.1, 0.05);
  }

  dash() {
    this.noise(0.15, 2200, 600, 0.1);
  }

  coin() {
    this.tone('sine', 880, 1320, 0.12, 0.08);
    this.tone('sine', 1320, 1760, 0.14, 0.06, 0.05);
  }

  heal() {
    [523.25, 659.25, 783.99].forEach((f, i) => this.tone('sine', f, f, 0.22, 0.07, i * 0.06));
  }

  playerHurt() {
    this.noise(0.18, 360, 90, 0.2);
    this.tone('sawtooth', 130, 44, 0.22, 0.14);
  }

  portal() {
    [392, 523.25, 659.25, 783.99].forEach((f, i) => this.tone('triangle', f, f * 1.04, 0.34, 0.08, i * 0.08));
  }
}
