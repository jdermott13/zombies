/**
 * All sound is synthesised with Web Audio, never <audio> elements: iOS 26 can leave those silent
 * when a Home Screen app is reopened (WebKit bug 295518). The context is also checked, and rebuilt
 * if its clock has stopped, on the first touch after the app returns.
 */
export class Sound {
  private ctx?: AudioContext;
  /** Everything that happens, and what is always there. Each has its own volume. */
  private out!: GainNode;
  private around!: GainNode;
  private volume = { effects: 1, surroundings: 1 };
  private noise!: AudioBuffer;
  private sky?: { ctx: AudioContext; out: GainNode; rain: GainNode; tone: BiquadFilterNode; roof: GainNode; roll: GainNode; crack: GainNode };
  /** How much rain and thunder hide of what is far off, and until when. */
  private din = { k: 0, until: 0 };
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
    this.around = ctx.createGain();
    this.out.connect(squash);
    this.around.connect(squash);
    squash.connect(ctx.destination);
    // Here as well as when they change, because the sound is sometimes rebuilt.
    this.level(this.volume.effects, this.volume.surroundings);
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    void ctx.resume();
    this.wind();
  }

  /** Sets both volumes, where 1 is as the game was made. */
  level(effects: number, surroundings: number) {
    this.volume = { effects, surroundings };
    if (!this.ctx) return;
    this.out.gain.value = 0.8 * effects;
    this.around.gain.value = 0.8 * surroundings;
    if (this.sky?.ctx === this.ctx) this.sky.out.gain.value = 0.8 * surroundings;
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

  burst(type: BiquadFilterType, freq: number, len: number, gain: number, pan = 0, sweepTo = freq, delay = 0, swell = false) {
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
    g.gain.setValueAtTime(swell ? 0.02 : gain, t);
    if (swell) g.gain.exponentialRampToValueAtTime(Math.max(0.0001, gain), t + len * 0.92);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    src.connect(f).connect(g).connect(p).connect(this.out);
    src.start(t, Math.random());
    src.stop(t + len);
  }
  tone(type: OscillatorType, from: number, to: number, len: number, gain: number, pan = 0, cutoff = 8000) {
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
    // Too far away to hear is still not zero: a ramp to nothing is an error, and would stop the game.
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, gain), t + Math.min(0.05, len / 4));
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
    src.connect(f).connect(g).connect(this.around);
    src.start();
    lfo.start();
  }

  /** Rain and thunder. They sound for as long as this keeps being called, and die away on their own. All of it is from 0 to 1, and `hush` is how far to draw back for a warning. */
  weather({ rain, thunder, crack, indoors, hush }: { rain: number; thunder: number; crack: number; indoors: number; hush: number }) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const sky = this.sky?.ctx === ctx ? this.sky : this.sky = this.clouds(ctx), t = ctx.currentTime;
    const to = ({ gain }: GainNode, v: number, pace: number) => { gain.cancelScheduledValues(t); gain.setTargetAtTime(v, t, pace); gain.setTargetAtTime(0, t + 0.3, 0.15); };
    // Thunder is lower and fuller than rain, so it has further to go before a growl is clear of it.
    const back = 1 - 0.85 * hush, low = 1 - 0.94 * hush;
    to(sky.rain, 0.15 * rain * (1 - 0.55 * indoors) * back, 0.05);
    to(sky.roof, 0.36 * rain * indoors * back, 0.05);
    to(sky.roll, 1.15 * thunder * low, 0.03);
    to(sky.crack, 0.34 * crack * low, 0.008);
    sky.tone.frequency.setTargetAtTime(6500 * (1500 / 6500) ** indoors, t, 0.05);
    this.din = { k: Math.min(1, 0.55 * rain + 0.5 * thunder), until: t + 0.3 };
  }
  /** Weather has its own way out, past the part that evens out the rest, so thunder never pushes other sounds down. */
  private clouds(ctx: AudioContext) {
    const gain = (v = 0) => { const g = ctx.createGain(); g.gain.value = v; return g; }, out = gain(0.8 * this.volume.surroundings);
    const filter = (type: BiquadFilterType, hz: number, Q = 0.7) => { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = hz; f.Q.value = Q; return f; };
    const layer = (rate: number, ...through: BiquadFilterNode[]) => {
      const src = ctx.createBufferSource(), g = gain();
      src.buffer = this.noise; src.loop = true; src.playbackRate.value = rate;
      let last: AudioNode = src;
      for (const f of through) { last.connect(f); last = f; }
      last.connect(g).connect(out);
      src.start(0, Math.random());
      return g;
    };
    out.connect(ctx.destination);
    const tone = filter('lowpass', 6500);
    return {
      ctx, out, tone, rain: layer(0.93, filter('highpass', 1100), tone), roof: layer(0.5, filter('bandpass', 420, 0.5)),
      // A phone's speaker has nothing below about 200 Hz, so the roll reaches well above it.
      roll: layer(0.31, filter('lowpass', 520), filter('highpass', 45)), crack: layer(1, filter('bandpass', 1900, 0.4)),
    };
  }
  /** How far off something seems, once rain and thunder have hidden some of it. Pass the distance of anything quiet through this, but never a warning, which is heard whatever the weather. */
  far(distance: number) { return distance * (1 + 1.1 * this.dull); }
  private get dull() { return this.ctx && this.ctx.currentTime < this.din.until ? this.din.k : 0; }

  shot(kick = 0) {
    if (kick) this.tone('sine', 95, 26, 0.3 + kick * 0.05, Math.min(0.9, 0.3 * kick));
    this.burst('lowpass', 5200, 0.32, 1.1, 0, 220);
    this.tone('sine', 150, 38, 0.26, 0.9);
    this.burst('bandpass', 2600, 0.05, 0.35, 0, 2600, 0.34);
    this.burst('bandpass', 1900, 0.06, 0.4, 0, 1900, 0.46);
  }
  /** A slug of air, the driver slamming home and the bottle hissing after it. Much quieter than the rifle. */
  nail(kick = 0) {
    this.burst('lowpass', 1500, 0.09, 0.8, 0, 260);
    this.tone('square', 104, 46, 0.09, 0.32 + kick * 0.04, 0, 900);
    this.burst('bandpass', 3100, 0.035, 0.6, 0, 2100, 0.02);
    this.burst('highpass', 4200, 0.34, 0.16, 0, 2400, 0.06);
    this.burst('bandpass', 1300, 0.05, 0.3, 0, 900, 0.62);
  }
  /** A heavy blade going up: cloth, breath and the haft creaking. */
  heave(length: number) { this.burst('bandpass', 260, length, 0.4, 0, 760, 0, true); this.tone('triangle', 88, 132, length, 0.09, 0, 600); }
  swing(hit: boolean, heavy = false) {
    if (heavy) {
      this.burst('bandpass', 380, 0.26, 0.75, 0, 1500);
      if (hit) { this.burst('lowpass', 620, 0.22, 1.1, 0, 90, 0.06); this.tone('sine', 120, 38, 0.24, 0.8); this.burst('bandpass', 1500, 0.05, 0.5, 0, 700, 0.07); }
      return;
    }
    this.burst('bandpass', 700, 0.16, 0.45, 0, 2200);
    if (hit) { this.burst('lowpass', 900, 0.14, 1, 0, 160, 0.05); this.tone('triangle', 190, 60, 0.14, 0.5); }
  }
  play(name: 'beam' | 'breath' | 'rush' | 'spray' | 'tear' | 'heal') {
    if (name === 'beam') { this.tone('sawtooth', 118, 124, 0.13, 0.13, 0, 900); this.burst('highpass', 4200, 0.12, 0.09); }
    else if (name === 'breath') { this.burst('bandpass', 300, 0.5, 0.9, 0, 900); this.tone('sawtooth', 70, 48, 0.45, 0.2, 0, 400); }
    else if (name === 'spray') this.burst('bandpass', 1900, 0.13, 0.4, 0, 700);
    else if (name === 'rush') { this.burst('bandpass', 600, 0.3, 0.6, 0, 1500); this.burst('bandpass', 900, 0.12, 0.3, 0, 1500, 0.2); }
    else if (name === 'tear') { this.gore(); this.burst('bandpass', 1500, 0.16, 0.8, 0, 500); }
    else { this.tone('sine', 262, 330, 0.5, 0.2); this.burst('highpass', 3000, 0.18, 0.2, 0, 1800); }
  }
  ignite(pan: number) { this.burst('lowpass', 500, 0.5, 0.8, pan, 1600, 0, true); this.burst('highpass', 2500, 0.3, 0.2, pan, 1200, 0.1); }
  shatter(pan: number) { this.burst('bandpass', 2300, 0.1, 0.7, pan, 900); this.burst('bandpass', 3100, 0.07, 0.4, pan, 1500, 0.05); }
  /** Something growing onto the weapon. */
  graft() { this.burst('lowpass', 700, 0.4, 0.8, 0, 200); this.tone('triangle', 95, 190, 0.6, 0.35, 0, 900); this.burst('bandpass', 2100, 0.06, 0.6, 0, 1500, 0.42); }
  deny() { this.burst('lowpass', 420, 0.09, 0.8, 0, 200); }
  click() { this.burst('highpass', 2600, 0.04, 0.5); }
  swap() { this.burst('bandpass', 1500, 0.07, 0.35); this.burst('bandpass', 2300, 0.05, 0.3, 0, 2300, 0.07); }
  whoosh() { this.burst('bandpass', 500, 0.24, 0.5, 0, 1300); }
  gore() { this.burst('lowpass', 1300, 0.2, 0.9, 0, 240); this.burst('bandpass', 420, 0.26, 0.6, 0, 180, 0.04); }
  hurt() { this.tone('sine', 120, 40, 0.3, 1); this.burst('lowpass', 700, 0.22, 0.9, 0, 120); }
  /** Rounds clicking into the rifle after a blade kill. */
  load(n: number) { for (let i = 0; i < n; i++) this.burst('bandpass', 1700 + i * 160, 0.05, 0.4, 0, 1500 + i * 160, 0.1 + i * 0.075); }
  /** The sound of a body drawing itself back, rising until the moment it springs. */
  coil(kind: 'shambler' | 'runner' | 'hound' | 'listener', pan: number, length: number) {
    if (kind === 'shambler') { this.burst('bandpass', 320, length, 0.55, pan, 1500, 0, true); this.tone('sawtooth', 62, 118, length, 0.2, pan, 700); }
    else if (kind === 'runner') { this.burst('bandpass', 900, length, 0.4, pan, 2600, 0, true); this.tone('sawtooth', 210, 520, length, 0.13, pan, 1700); }
    else if (kind === 'hound') { this.tone('sawtooth', 74, 96, length, 0.32, pan, 620); this.burst('lowpass', 420, length, 0.4, pan, 900, 0, true); }
    // Clicks that crowd together like a spun coin settling.
    else for (let i = 0; i < 11; i++) this.burst('bandpass', 1500 + i * 90, 0.03, 0.5, pan, 1000, length * (1 - (1 - i / 11) ** 2));
  }
  snap(pan: number) { this.burst('lowpass', 1600, 0.12, 0.7, pan, 300); }
  /** A blockage giving way. */
  clear(iron: boolean) {
    this.burst('lowpass', 900, 0.7, 1, 0, 120);
    this.tone('triangle', 90, 34, 0.6, 0.5);
    for (let i = 0; i < 6; i++) this.burst('bandpass', iron ? 2600 - i * 200 : 1100 - i * 90, 0.07, 0.7, Math.random() - 0.5, iron ? 1800 : 400, 0.06 + i * 0.07);
  }
  rustle(pan: number, distance: number) { this.burst('highpass', 1900, 0.16, 0.24 * Math.max(0, 1 - this.far(distance) / 560), pan, 1300); }
  /** Small bright metal, a long way off. */
  collar(pan: number, distance: number) { const near = Math.max(0, 1 - distance / 900); for (let i = 0; i < 2; i++) this.burst('bandpass', 5200 + Math.random() * 1400, 0.05, 0.16 * near, pan, 4600, i * 0.055); this.tone('sine', 3150 + Math.random() * 240, 3100, 0.16, 0.02 * near, pan); }
  wade() { this.burst('bandpass', 520, 0.2, 0.22, 0, 1100); }
  /** The mill's saws, heard long before they are seen. */
  blade(pan: number, distance: number) { const near = Math.max(0, 1 - distance / 850); if (near > 0.02) this.tone('sawtooth', 143, 141, 0.55, 0.075 * near * near + 0.004, pan, 500 + 1500 * near); }
  miss(pan: number) { this.burst('bandpass', 700, 0.14, 0.4, pan, 1500); }
  private held?: GainNode;
  /** The same whistle without an end. It sounds for as long as this keeps being called, and dies away on its own. */
  hold() {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    if (!this.held || this.held.context !== ctx) {
      const g = this.held = ctx.createGain(), f = ctx.createBiquadFilter();
      g.gain.value = 0;
      f.frequency.value = 2100;
      for (const [hz, gain] of [[508, 0.55], [636, 0.42], [641, 0.14]]) { const o = ctx.createOscillator(), v = ctx.createGain(); o.type = 'triangle'; o.frequency.value = hz; v.gain.value = gain; o.connect(v).connect(f); o.start(); }
      const air = ctx.createBufferSource(), band = ctx.createBiquadFilter(), v = ctx.createGain();
      air.buffer = this.noise; air.loop = true; band.type = 'bandpass'; band.frequency.value = 1700; v.gain.value = 0.3;
      air.connect(band).connect(v).connect(f);
      air.start();
      f.connect(g).connect(this.out);
    }
    const t = ctx.currentTime, { gain } = this.held;
    gain.cancelScheduledValues(t);
    gain.setTargetAtTime(0.13, t, 0.25);
    gain.setTargetAtTime(0, t + 0.2, 0.12);
  }
  whistle() {
    this.tone('triangle', 520, 505, 1.7, 0.16, -0.2, 2400);
    this.tone('triangle', 655, 632, 1.7, 0.12, 0.2, 2400);
    this.burst('bandpass', 1800, 1.4, 0.06, 0, 1500);
  }
  voice(kind: 'shambler' | 'runner' | 'hound' | 'listener', pan: number, distance: number) {
    const near = Math.max(0, 1 - this.far(distance) / 620), gain = 0.05 * Math.max(0, 1 - 2.2 * this.dull) + 0.22 * near, cut = 260 + 1100 * near, r = Math.random();
    if (kind === 'hound') { this.tone('sawtooth', 210 + r * 60, 120, 0.22, gain, pan, cut * 1.4); this.burst('bandpass', 700, 0.2, gain, pan, 350); }
    else if (kind === 'runner') this.tone('sawtooth', 190 + r * 90, 330 + r * 60, 0.35, gain, pan, cut * 1.5);
    else if (kind === 'listener') for (let i = 0; i < 6; i++) this.burst('bandpass', 1300 + 500 * Math.random(), 0.035, gain * 2.4, pan, 900, i * (0.05 + r * 0.05));
    else this.tone('sawtooth', 88 + r * 50, 58 + r * 30, 0.7 + r * 0.5, gain, pan, cut);
  }
}
