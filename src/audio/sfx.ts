// Procedurally synthesized stadium audio (no external assets).
export class Sfx {
  ctx: AudioContext | null = null;
  master!: GainNode;
  crowdGain!: GainNode;
  private crowdFilter!: BiquadFilterNode;
  private noiseBuf!: AudioBuffer;
  enabled = true;

  init() {
    if (this.ctx) { this.ctx.resume(); return; }
    const ctx = new AudioContext();
    this.ctx = ctx;
    this.master = ctx.createGain(); this.master.gain.value = 0.8; this.master.connect(ctx.destination);
    const len = ctx.sampleRate * 3;
    this.noiseBuf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = this.noiseBuf.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) { // pinkish noise
        const w = Math.random() * 2 - 1;
        b0 = 0.99765 * b0 + w * 0.099; b1 = 0.963 * b1 + w * 0.2965; b2 = 0.57 * b2 + w * 1.0526;
        d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.18;
      }
    }
    // crowd bed
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
    this.crowdFilter = ctx.createBiquadFilter(); this.crowdFilter.type = 'bandpass'; this.crowdFilter.frequency.value = 900; this.crowdFilter.Q.value = 0.5;
    this.crowdGain = ctx.createGain(); this.crowdGain.gain.value = 0.12;
    src.connect(this.crowdFilter).connect(this.crowdGain).connect(this.master); src.start();
    // murmur modulation
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.13; const lg = ctx.createGain(); lg.gain.value = 0.03;
    lfo.connect(lg).connect(this.crowdGain.gain); lfo.start();
  }

  setEnabled(on: boolean) { this.enabled = on; if (this.master) this.master.gain.value = on ? 0.8 : 0; }

  private noiseBurst(dur: number, freq: number, q: number, gain: number, type: BiquadFilterType = 'bandpass', when = 0) {
    const ctx = this.ctx; if (!ctx) return;
    const t = ctx.currentTime + when;
    const s = ctx.createBufferSource(); s.buffer = this.noiseBuf; s.playbackRate.value = 1;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.master); s.start(t, Math.random() * 2, dur + 0.05);
  }
  private tone(freq: number, dur: number, gain: number, type: OscillatorType = 'sine', when = 0, slide = 1) {
    const ctx = this.ctx; if (!ctx) return;
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master); o.start(t); o.stop(t + dur + 0.02);
  }

  batHit(power: number) {
    // sharp willow "tock": short resonant click + body
    this.noiseBurst(0.05, 2400, 3, 0.9 * power);
    this.tone(780, 0.09, 0.5 * power, 'triangle', 0, 0.7);
    this.tone(1650, 0.04, 0.25 * power, 'sine');
  }
  edge() { this.noiseBurst(0.03, 4200, 6, 0.5); this.tone(2200, 0.03, 0.15, 'square'); }
  pad() { this.noiseBurst(0.08, 400, 1.2, 0.6, 'lowpass'); }
  bounce(v = 1) { this.noiseBurst(0.06, 300, 1.5, 0.35 * v, 'lowpass'); }
  stumps() { this.noiseBurst(0.18, 1800, 2, 0.9); this.tone(520, 0.25, 0.3, 'triangle', 0, 0.6); this.tone(900, 0.15, 0.2, 'triangle', 0.05, 0.7); }
  catchSound() { this.noiseBurst(0.06, 700, 1.5, 0.5, 'lowpass'); }
  keeperGlove() { this.noiseBurst(0.07, 600, 1.2, 0.55, 'lowpass'); }
  click() { this.tone(1200, 0.04, 0.08, 'sine'); }

  cheer(intensity: number, dur = 3) {
    const ctx = this.ctx; if (!ctx) return;
    const t = ctx.currentTime;
    const s = ctx.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1100; f.Q.value = 0.4;
    const f2 = ctx.createBiquadFilter(); f2.type = 'peaking'; f2.frequency.value = 2500; f2.gain.value = 6;
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.55 * intensity, t + 0.35); g.gain.linearRampToValueAtTime(0.4 * intensity, t + dur * 0.5); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f).connect(f2).connect(g).connect(this.master); s.start(t); s.stop(t + dur + 0.1);
    // horns/whistles
    if (intensity > 0.6) for (let i = 0; i < 4; i++) this.tone(1800 + Math.random() * 900, 0.25 + Math.random() * 0.3, 0.04, 'sine', Math.random() * 1.2, 1.02);
    if (intensity > 0.8) for (let i = 0; i < 6; i++) this.tone(220 + Math.random() * 80, 0.18, 0.06, 'sawtooth', 0.2 + i * 0.22);
  }
  groan() {
    const ctx = this.ctx; if (!ctx) return;
    const t = ctx.currentTime;
    const s = ctx.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(900, t); f.frequency.linearRampToValueAtTime(350, t + 1.2);
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.35, t + 0.15); g.gain.exponentialRampToValueAtTime(0.001, t + 1.5);
    s.connect(f).connect(g).connect(this.master); s.start(t); s.stop(t + 1.6);
  }
  appeal() { this.cheer(0.5, 1.2); }
  setTension(x: number) { if (this.crowdGain && this.ctx) this.crowdGain.gain.setTargetAtTime(0.1 + x * 0.12, this.ctx.currentTime, 0.4); }
}
export const sfx = new Sfx();
