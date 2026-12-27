import type { Sound } from '../core/audio';
import { angleTo, turn } from '../core/math';
import { place, type Art } from '../game/art';
import { desk, type Story } from '../game/clues';
import { HoundRig } from '../game/figures';
import type { Foe } from '../game/game';
import type { Canvas, Part } from '../game/parts';
import type { Pt } from '../map/world';
import { STATION } from '../maps/station';
import { LOADING, inHand, type Load } from '../game/holds';
import { drawCoat } from './coat';
import { heard, type Home } from './home';
import type { Scale } from './scale';

/** Told whenever a run that counts is over, however it went. */
export function returned(story: Story) { if (story.yard?.includes('a') && !story.yard.includes('b')) story.yard.push('b'); }

const AWAY: Pt = { x: 1105, y: 1002 }, MAT: Pt = { x: 424, y: 386 };
const THERE: readonly Pt[] = [{ x: 1105, y: 830 }, { x: 1048, y: 700 }];
const HOME: readonly Pt[] = [{ x: 860, y: 600 }, { x: 760, y: 560 }, { x: 756, y: 460 }, { x: 640, y: 405 }, { x: 540, y: 410 }, MAT];
const TRAIL: readonly Pt[] = [{ x: 238, y: 432 }, { x: 236, y: 580 }, { x: 246, y: 776 }, { x: 380, y: 806 }, { x: 560, y: 838 }, { x: 668, y: 872 }];
const EVERY = 0.62, PAUSE = 1.5, ENOUGH = 3, BACK = 3.6;

type Carried = 'dish' | 'full' | 'bell';
type Stage = 'none' | 'calling' | 'listening' | 'shy' | 'coming' | 'resting' | 'going' | 'home';

/** Small things about the yard. */
export class Small implements Part {
  dish: 'over' | 'up' | 'carried' | 'step' = 'over';
  carried?: Carried;
  stage: Stage = 'none';
  want = 0;
  given = 0;
  right = 0;
  open: boolean;
  readonly it: Foe;
  private readonly rig = new HoundRig();
  private readonly tracks: { x: number; y: number; a: number }[] = [];
  private clock = 0;
  private told = 0;
  private wink = 0;
  private way: Pt[] = [];
  private glad = 0;
  private cues: ('jingle' | 'bell' | 'tin' | 'fill' | 'loose' | 'soft')[] = [];

  constructor(private h: Home, private scale: Scale) {
    const ready = () => !h.g.load || h.g.load.doing === 'hold';
    const { spots } = h, { step, tin, dish, sill, hatch, spike } = STATION, near = (q: Pt, dx: number, dy: number) => ({ x: q.x + dx, y: q.y + dy });
    if (this.has('a')) this.dish = 'step';
    this.open = this.has('c');
    this.stage = this.open ? 'home' : 'none';
    const at = this.open ? MAT : AWAY;
    this.it = { kind: 'hound', ...at, vx: 0, vy: 0, a: this.open ? 0.5 : -Math.PI / 2, hp: 1, step: 0, trait: 0.31, arms: [true, true], legs: [true, true], crawling: false, flash: 0, stagger: 0, windup: 0, lunge: 0, swipe: 0, cool: 0, risen: false, burn: 0, heat: 0, scorch: 0, bleed: 0, barbs: 0, rot: 0, hooked: 0, ache: 0, mode: 0, clock: 0, tx: 0, ty: 0, sx: 0, sy: 0, stuck: 0 };
    this.rig.update(1 / 60, this.it, { coil: this.open ? 0.8 : 0, leap: false, reel: 0, call: 0 });
    if (this.has('b') && !this.open) this.walkOff();
    spots.add(
      { at: [dish], r: 40, label: () => this.carried || !ready() ? undefined : this.dish === 'over' ? 'Turn it over' : this.dish === 'up' ? 'Pick it up' : undefined, act: () => { if (this.dish === 'over') { this.dish = 'up'; this.cues.push('tin'); } else this.take('dish', dish); } },
      { at: [near(tin, 0, 44)], r: 34, label: () => this.carried === 'dish' && ready() ? 'Fill it from the tin' : undefined, act: () => { this.carried = 'full'; this.doing('fill', tin); this.cues.push('fill'); } },
      { at: [step, near(step, 70, 0)], r: 44, label: () => !ready() ? undefined : this.carried === 'dish' || this.carried === 'full' ? 'Set it down' : !this.carried && this.dish === 'step' && !this.has('a') ? 'Pick it up' : undefined, act: () => {
        if (!this.carried) { this.take('dish', step); return; }
        this.dish = 'step';
        if (this.carried === 'full') this.mark('a');
        this.carried = undefined;
        this.doing('put', step);
      } },
      { at: [near(sill, 0, -46), near(sill, 0, 50)], r: 34, label: () => !ready() ? undefined : this.carried === 'bell' ? 'Put the bell back' : this.carried ? undefined : 'Take the bell', act: () => { if (this.carried) { this.carried = undefined; this.doing('put', sill); } else this.take('bell', sill); } },
      { at: [near(spike, 14, -34)], r: 32, label: () => 'Look closer', act: () => desk.look('slips') },
      { at: [near(hatch, 0, 34), near(hatch, 0, -10)], r: 40, label: () => this.open ? 'Look closer' : undefined, act: () => { desk.look('below'); if (this.stage === 'resting') this.go('going', HOME); } },
      { at: [this.it], r: 46, label: () => this.stage === 'resting' ? 'Look closer' : this.stage === 'home' ? 'Pet' : undefined, act: () => { if (this.stage === 'resting') desk.look('tag'); else { this.glad = 2.4; this.cues.push('jingle'); } } },
    );
    spots.spare = { at: [], label: () => this.carried === 'bell' && ready() ? 'Ring the bell' : undefined, act: () => this.answer() };
  }
  private take(what: 'dish' | 'bell', at: Pt) {
    this.carried = what;
    if (what === 'dish') this.dish = 'carried';
    this.h.g.load = { art: what === 'bell' ? 'handBell' : 'dish1', hands: what === 'bell' ? 1 : 2, doing: 'take', since: 0, at };
  }
  private doing(doing: Load['doing'], at: Pt) { const { load } = this.h.g; if (load) Object.assign(load, { doing, at, since: 0 }); }
  /** Moves the hands along, and hears when they close on something or let it go. */
  private handle(dt: number) {
    const { g } = this.h, { load } = g;
    if (!load) return;
    if (g.aboard) { g.load = undefined; if (this.dish === 'carried') this.dish = 'up'; this.carried = undefined; return; }
    const was = inHand(load), before = load.since;
    load.since += dt;
    if (load.shaken !== undefined) load.shaken += dt;
    if (was !== inHand(load)) this.cues.push(load.hands === 1 ? 'soft' : 'tin');
    if (load.doing === 'fill' && before < LOADING.full && load.since >= LOADING.full) load.art = 'dish2';
    if (load.doing === 'put' ? load.since >= LOADING.free : load.since >= (load.doing === 'fill' ? LOADING.filled : LOADING.held)) { if (load.doing === 'put') g.load = undefined; else load.doing = 'hold'; }
  }
  private has(k: string) { return !!this.h.story.yard?.includes(k); }
  private mark(k: string) { const { story, hooks } = this.h; if (this.has(k)) return; (story.yard ??= []).push(k); hooks.keep(); }
  private walkOff() {
    for (let i = 0, side = 1, left = 0; i + 1 < TRAIL.length; i++) {
      const p = TRAIL[i], q = TRAIL[i + 1], l = Math.hypot(q.x - p.x, q.y - p.y), a = Math.atan2(q.y - p.y, q.x - p.x);
      for (let d = left; d < l; d += 13) { side = -side; const o = side * 4.4; this.tracks.push({ x: p.x + Math.cos(a) * d - Math.sin(a) * o + Math.sin(d * 0.03) * 5, y: p.y + Math.sin(a) * d + Math.cos(a) * o, a }); left = d + 13 - l; }
    }
  }
  private go(stage: Stage, way: readonly Pt[]) { this.stage = stage; this.way = [...way]; }
  private get dark() { return this.h.lamps.out && !this.h.g.lit; }

  private call() {
    let n = this.want;
    while (n === this.want) n = 2 + Math.floor(Math.random() * 4);
    Object.assign(this, { stage: 'calling', want: n, given: 0, told: 0, clock: 1.1 });
  }
  private answer() {
    if (this.h.g.load) this.h.g.load.shaken = 0;
    this.cues.push('bell');
    if (this.stage === 'listening') { this.given++; this.clock = PAUSE; if (this.given > this.want) this.shy(); }
    else if (this.stage === 'calling' && this.told) this.shy();
  }
  private shy() { this.stage = 'shy'; this.clock = BACK; this.right = 0; this.want = 0; }

  update(dt: number) {
    const { g } = this.h, p = g.player, { it } = this;
    this.handle(dt);
    this.clock -= dt; this.wink -= dt; this.glad = Math.max(0, this.glad - dt);
    const here = this.has('b') && !this.open && this.dark && Math.abs(p.x - AWAY.x) < 400 && Math.abs(p.y - AWAY.y) < 185;
    if (this.stage === 'calling' || this.stage === 'listening' || this.stage === 'shy') { if (!here) { this.stage = 'none'; this.right = this.want = 0; } } else if (this.stage === 'none' && here) this.call();
    if (this.stage === 'calling' && this.clock <= 0) {
      if (this.told < this.want) { this.told++; this.clock = EVERY; this.wink = 0.2; this.cues.push('jingle'); }
      else { this.stage = 'listening'; this.given = 0; this.clock = 7; }
    } else if (this.stage === 'listening' && this.clock <= 0) {
      if (!this.given) { this.stage = 'calling'; this.told = 0; this.clock = 0.4; }
      else if (this.given !== this.want) this.shy();
      else if (++this.right >= ENOUGH) this.go('coming', THERE);
      else this.call();
    } else if (this.stage === 'shy' && this.clock <= 0) this.call();
    this.walk(dt);
    this.scale.extra = g.aboard ? this.scale.extra : this.stage === 'resting' ? 0.34 : 0;
    if (this.stage === 'resting' && !this.open && this.clock <= 0) { this.open = true; this.cues.push('loose'); this.mark('c'); }
    this.rig.update(dt, it, { coil: this.stage === 'resting' || this.stage === 'home' ? 0.8 : 0, leap: false, reel: 0, call: 0 });
    if (this.glad) this.rig.tail.v += Math.sin(this.glad * 22) * 260 * dt;
  }
  private walk(dt: number) {
    const { it } = this, to = this.way[0];
    if (!to) { it.vx = it.vy = 0; return; }
    const d = Math.hypot(to.x - it.x, to.y - it.y);
    if (d < 12) {
      this.way.shift();
      if (this.way.length) return;
      if (this.stage === 'coming') { this.stage = 'resting'; this.clock = 3.4; }
      else if (this.stage === 'going') this.stage = 'home';
      return;
    }
    const a = Math.atan2(to.y - it.y, to.x - it.x), v = 74 * Math.max(0.25, Math.cos(angleTo(it.a, a)));
    it.a = turn(it.a, a, dt * 5);
    it.vx = Math.cos(it.a) * v; it.vy = Math.sin(it.a) * v;
    it.x += it.vx * dt; it.y += it.vy * dt;
    if ((this.beat -= dt) <= 0) { this.beat = 0.42; this.cues.push('jingle'); }
  }
  private beat = 0;

  sounds(sound: Sound) {
    const { g } = this.h;
    for (const cue of this.cues.splice(0)) {
      const { pan } = heard(g, this.it);
      if (cue === 'jingle') sound.collar(pan, Math.min(240, Math.hypot(this.it.x - g.player.x, this.it.y - g.player.y) * 0.5));
      else if (cue === 'bell') { sound.tone('sine', 1180, 1172, 1.1, 0.2); sound.tone('sine', 2830, 2810, 0.6, 0.09); sound.tone('triangle', 1770, 1760, 0.4, 0.06); }
      else if (cue === 'tin') { sound.tone('triangle', 1240, 1130, 0.18, 0.12, 0, 5000); sound.burst('bandpass', 2600, 0.05, 0.4, 0, 1800); }
      else if (cue === 'fill') for (let i = 0; i < 7; i++) sound.burst('bandpass', 1700 + Math.random() * 900, 0.04, 0.35, 0, 1200, i * 0.05);
      else if (cue === 'soft') sound.tone('sine', 1180, 1172, 0.25, 0.05);
      else { const { pan: side, near } = heard(g, STATION.hatch, 900); sound.burst('lowpass', 520, 0.4, near, side, 90); sound.burst('bandpass', 1300, 0.12, 0.6 * near, side, 500, 0.18); sound.tone('triangle', 82, 50, 0.6, 0.35 * near, side, 700); }
    }
  }
  below(c: Canvas) {
    const { gfx, cam } = c, { step, dish, tin, sill, hatch, spike } = STATION, put = (art: Art, q: Pt, a: number, z: number, sx = 1) => place(gfx, art, q.x - cam.x, q.y - cam.y, a, z, { sx });
    for (const q of this.tracks) put('paw', q, q.a, 0.3, 1.1);
    put('tinBox', tin, 0, 19); put('spike', spike, 0.3, 20, 0.9);
    // Whatever is on its way up or down lies where it was until the hands have it.
    const { load } = this.h.g, loose = load && !inHand(load) ? load : undefined, held = load && inHand(load) ? load.hands : 0;
    if (loose) put(loose.art, loose.at, loose.hands === 1 ? -0.7 : 0.4, loose.hands === 1 ? 18 : 0.5);
    if (this.dish !== 'carried' && held !== 2 && loose?.hands !== 2) put(this.dish === 'over' ? 'dish0' : this.has('a') && !this.has('b') ? 'dish2' : 'dish1', this.dish === 'step' ? step : dish, 0.4, 0.5);
    if (this.carried !== 'bell' && held !== 1 && loose?.hands !== 1) put('handBell', sill, -0.7, 18);
    put(this.open ? 'hatch1' : 'hatch0', hatch, 0, 0.5, 0.8);
    if (this.stage === 'coming' || this.stage === 'resting' || this.stage === 'going' || this.stage === 'home') drawCoat(gfx, this.it.x - cam.x, this.it.y - cam.y, this.it, this.rig, this.rig.coil.x / 0.8);
  }
  above({ gfx, cam }: Canvas) {
    const p = this.h.g.player;
    if ((this.stage !== 'calling' && this.stage !== 'listening' && this.stage !== 'shy') || this.wink > 0) return;
    const off = this.stage === 'shy' ? Math.min(1, (BACK - this.clock) * 1.4) : 0, look = Math.atan2(p.y - AWAY.y, p.x - AWAY.x), x = AWAY.x - Math.cos(look) * off * 14 - cam.x, y = AWAY.y + off * 10 - cam.y, k = this.stage === 'shy' ? Math.max(0, 1 - off) : 1;
    if (k > 0.05) for (const s of [-1, 1]) gfx.shape(0, x - Math.sin(look) * s * 3.4, y + Math.cos(look) * s * 3.4, 1.15, 1.15, 0, 22, 1 * (1 + 0.6 * k), 0.8 * (1 + 0.6 * k), 0.34 * (1 + 0.6 * k));
  }
}
