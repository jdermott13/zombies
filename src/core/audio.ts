/**
 * All sound is synthesised with Web Audio, never <audio> elements: iOS 26 can leave those silent
 * when a Home Screen app is reopened (WebKit bug 295518). The context is also checked, and rebuilt
 * if its clock has stopped, on the first touch after the app returns.
 */
export class Sound {
  private ctx?: AudioContext;
  private out!: GainNode;
  private noise!: AudioBuffer;
  private suspect = false;
  rebuilds = 0;

  constructor() {
    document.addEventListener('visibilitychange', () => { this.suspect = true; });
    addEventListener('pointerdown', () => { if (this.suspect && this.ctx) void this.recover(); }, { capture: true });
  }
  get state(): string { return this.ctx?.state ?? 'not started'; }

  /** Must be called from inside a tap. */
  start() {
    if (this.ctx) return;
    const ctx = this.ctx = new AudioContext({ latencyHint: 'interactive' });
    const squash = ctx.createDynamicsCompressor();
    this.out = ctx.createGain();
    this.out.gain.value = 0.8;
    this.out.connect(squash).connect(ctx.destination);
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    void ctx.resume();
    this.wind();
  }

  private async recover() {
    this.suspect = false;
    const ctx = this.ctx!;
    const before = ctx.currentTime;
    void ctx.resume().catch(() => {});
    await new Promise((r) => setTimeout(r, 250));
    if (this.ctx === ctx && (ctx.state !== 'running' || ctx.currentTime === before)) {
      this.ctx = undefined;
      void ctx.close().catch(() => {});
      this.rebuilds++;
      // Outside the tap by now, so the fresh context may need one more touch to run.
      this.start();
      this.suspect = this.state !== 'running';
    }
  }

  private burst(type: BiquadFilterType, freq: number, len: number, gain: number, pan = 0, sweepTo = freq, delay = 0) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    f.frequency.exponentialRampToValueAtTime(sweepTo, t + len);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    src.connect(f).connect(g).connect(p).connect(this.out);
    src.start(t, Math.random());
    src.stop(t + len);
  }
  private tone(type: OscillatorType, from: number, to: number, len: number, gain: number, pan = 0, cutoff = 8000) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(to, t + len);
    const f = ctx.createBiquadFilter();
    f.frequency.value = cutoff;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + Math.min(0.05, len / 4));
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    o.connect(f).connect(g).connect(p).connect(this.out);
    o.start(t);
    o.stop(t + len);
  }
  private wind() {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 340;
    f.Q.value = 1.2;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.13;
    const depth = ctx.createGain();
    depth.gain.value = 170;
    lfo.connect(depth).connect(f.frequency);
    const g = ctx.createGain();
    g.gain.value = 0.22;
    src.connect(f).connect(g).connect(this.out);
    src.start();
    lfo.start();
  }

  shot() {
    this.burst('lowpass', 5200, 0.32, 1.1, 0, 220);
    this.tone('sine', 150, 38, 0.26, 0.9);
    this.burst('bandpass', 2600, 0.05, 0.35, 0, 2600, 0.34);
    this.burst('bandpass', 1900, 0.06, 0.4, 0, 1900, 0.46);
  }
  swing(hit: boolean) {
    this.burst('bandpass', 700, 0.16, 0.45, 0, 2200);
    if (hit) { this.burst('lowpass', 900, 0.14, 1, 0, 160, 0.05); this.tone('triangle', 190, 60, 0.14, 0.5); }
  }
  groan(pan: number, distance: number) {
    const near = Math.max(0, 1 - distance / 520);
    const base = 70 + Math.random() * 45;
    this.tone('sawtooth', base * 1.25, base * 0.8, 0.7 + Math.random() * 0.5, 0.05 + 0.2 * near, pan, 260 + 900 * near);
  }
}
