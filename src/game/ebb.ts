import type { Sound } from '../core/audio';
import { TAU } from '../core/math';
import { CELL } from '../map/arena';
import { signedDistance } from '../map/shape';
import { FIELD, blockDistance, type Block, type Decor, type Pt } from '../map/world';
import { place, type Art } from './art';
import { desk, turned } from './clues';
import type { Foe, Game } from './game';
import { INFECTED, type Kind } from './infected';
import { counted, river } from './landing';
import type { Canvas, Part, Use } from './parts';
import { Tide, toll } from './tide';

type Cue = 'rung' | 'answer' | 'wheel' | 'loose' | 'stir' | 'links';
interface Figure extends Pt { a: number; k: number; /** From 0 to 1, how far out of the water. */ up: number }
/** What lies on the bed: its middle, which way it points, and how it is put together. */
interface Hull extends Pt { a: number; walls: Block[]; benches: Block[]; shut: Block }

const STRUCK = 3, SETTLE = 2.5;
/** The longest wait. */
const PATIENCE = 110;
/** How near, and how many at most. */
const NEAR = 300, FEW = 6;
/** How long the change takes, and in how many steps the land is worked out again. */
const RUN = 34, STEPS = 9;
/** How deep a strip beside the edge of the map can run dry, and how much along the very edge never does. */
const DEEP = 600, LEFT = 80;
/** Half of the thing on the bed, along and across, and half its way in. */
const LONG = 276, WIDE = 78, WAY = 39;
/** Rounds it stays open before the water comes back. */
const STAYS = 3;
const pick = (x: number, y: number) => { const v = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return v - Math.floor(v); };

export class Ebb implements Part {
  /** How far along he is, from 0 to 7. */
  stage = 0;
  figures: Figure[] = [];
  readonly bell?: Block;
  readonly wheel?: Block;
  readonly hull?: Hull;
  /** The count this time, or -1 once it has gone wrong. */
  private count = 0;
  private since = 0;
  private swing = 9;
  private turning = 9;
  private lit = 0;
  private waited = 0;
  private round = 0;
  private cleared = false;
  /** The water went down while he was still on his way. */
  private spent = false;
  private cues: Cue[] = [];
  /** What the bed was before, so it can be put back. */
  private bed?: Bed;
  private step = 0;
  private fresh = false;
  private hidden: { d: Decor; r: number }[] = [];
  private drip = 0;
  /** Sounds still to come, and how long until the next. */
  private calls = 0;
  private next = 0;

  constructor(private g: Game) {
    const { map } = g.arena;
    if (!map.places.some((q) => q.id === 'barge') || !map.terrain?.flood) return;
    this.bell = map.blocks.find((b) => b.kind === 'bell');
    const lock = map.places.find((q) => q.id === 'lock');
    if (lock) this.wheel = map.blocks.filter((b) => b.kind === 'machine' && Math.abs(b.x - lock.x) < lock.rx * 1.2 && Math.abs(b.y - lock.y) < lock.ry * 1.2).sort((p, q) => p.hw * p.hh - q.hw * q.hh)[0];
    this.bed = new Bed(g);
    this.hull = this.lay();
  }
  private get water(): Tide | undefined { return this.g.parts.find((q): q is Tide => q instanceof Tide); }
  private get home() { return this.g.arena.map.places.find((q) => q.id === 'barge')!; }

  /** Finds room on the bed, alongside and as near as it will go. */
  private lay(): Hull | undefined {
    const { g, bed } = this, home = this.home, { map } = g.arena, bunk = map.blocks.find((b) => b.kind === 'bunk' && Math.hypot(b.x - home.x, b.y - home.y) < home.rx * 1.2)?.a ?? 0;
    const { out } = river(g), clear = 32, lie = Math.atan(Math.tan(bunk));
    const ok = (x: number, y: number, a: number) => {
      for (let u = -LONG - clear; u <= LONG + clear; u += 15) for (let v = -WIDE - clear; v <= WIDE + clear; v += 15) { const q = turned(x, y, a, u, v); if (!bed!.takes(q.x, q.y)) return false; }
      return map.blocks.every((b) => Math.hypot(b.x - x, b.y - y) > 520 || [-1, -0.6, -0.2, 0.2, 0.6, 1].every((u) => [-1, 0, 1].every((v) => { const q = turned(x, y, a, u * LONG, v * WIDE); return blockDistance(b, q.x, q.y) > 26; })));
    };
    // It lies as the other does, or a little straighter where the river is too narrow for that.
    for (const k of [1, 0.6, 0.25, 0, -0.3]) for (let d = 60; d < 620; d += 15) for (const u of [0, 60, -60, 120, -120, 200, -200, 300, -300, 420, -420]) {
      const a = lie * k, x = home.x - Math.sin(a) * out * d + Math.cos(a) * u, y = home.y + Math.cos(a) * out * d + Math.sin(a) * u;
      if (ok(x, y, a)) return this.build(x, y, a);
    }
  }
  private build(x: number, y: number, a: number): Hull {
    // Its way in is at the end nearer the middle of the map, where the bed is widest.
    if (Math.cos(a) * (this.g.arena.w / 2 - x) > 0) a += Math.PI;
    const box = (kind: string, u: number, v: number, hw: number, hh: number, turn = 0, low = false): Block => ({ kind, ...turned(x, y, a, u, v), r: 0, hw, hh, a: a + turn, low }), up = Math.PI / 2, stub = (WIDE - WAY) / 2;
    const walls = [box('strake', 0, -WIDE, LONG + 8, 8), box('strake', 0, WIDE, LONG + 8, 8), box('strake', LONG, 0, WIDE, 8, up), box('strake', -LONG, -WAY - stub, stub, 8, up), box('strake', -LONG, WAY + stub, stub, 8, up)];
    const benches = [-1, 1].flatMap((s) => Array.from({ length: 6 }, (_, i) => box('settle', (i - 2.5) * 88, s * (WIDE - 18), 44, 9, s < 0 ? 0 : Math.PI, true)));
    return { x, y, a, walls, benches, shut: box('boarded', -LONG, 0, WAY + 2, 8, up) };
  }
  /** Where he is, measured from the middle of it. */
  private from(p: Pt) { const { x, y, a } = this.hull!, c = Math.cos(a), s = Math.sin(a); return { u: (p.x - x) * c + (p.y - y) * s, v: (p.y - y) * c - (p.x - x) * s }; }
  /** The last place of all, at the far end. */
  private get last() { const { x, y, a } = this.hull!; return turned(x, y, a, 2.5 * 88 + 34, -WIDE + 18); }

  // --- rules ---
  update(dt: number) {
    const { g, hull } = this, tide = this.water, { arena } = g;
    if (!hull || !tide) return;
    this.swing += dt; this.turning += dt; this.since += dt;
    if (!tide.up && this.stage === 0) this.count = 0;
    if (this.stage === 0 && this.count === STRUCK && this.since > SETTLE && !g.solo && counted()) { this.stage = 1; this.waited = 0; this.lit = 0; tide.hold = true; this.cues.push('answer'); }
    if (this.stage === 1 || this.stage === 2) this.wait(dt, tide);
    this.move(dt);
    if (this.stage === 3 && g.round > this.round && !tide.under) { this.stage = 4; this.cleared = false; this.begin(); }
    if (this.stage === 4) {
      arena.ebb = Math.min(1, arena.ebb + dt / RUN);
      const n = Math.floor(arena.ebb * STEPS);
      if (n > this.step) { this.step = n; this.sweep(n / STEPS); }
      if (g.events.some((e) => e.t === 'clear')) this.cleared = true;
      if (this.cleared && arena.ebb === 1) { this.stage = 5; this.round = g.round; arena.setBlocks(arena.map.blocks.filter((b) => b !== hull.shut)); this.cues.push('loose'); }
    }
    if (this.stage === 5) { const at = this.from(g.player); if (!g.loft && Math.abs(at.v) < WIDE && at.u > -LONG + 40 && at.u < LONG) { this.stage = 6; this.cues.push('links'); desk.reach('landing'); } }
    if (this.stage === 5 || this.stage === 6) {
      tide.skip = this.stage === 5 && g.round < this.round + STAYS;
      if (arena.tide > 0.92) this.close();
    }
  }
  /** The two steps that wait for him. */
  private wait(dt: number, tide: Tide) {
    const { g } = this;
    this.waited += dt;
    if (this.waited > PATIENCE) tide.hold = false;
    if (this.stage === 1) {
      if (!g.lit && g.arena.tide > 0.9) { this.stage = 2; this.gather(); }
      else if (!tide.up) this.spoil(tide);
      return;
    }
    this.lit = g.lit ? this.lit + dt : 0;
    const p = g.ground(g.player), hit = g.events.some((e) => (e.t === 'shot' && this.along(p, e.a)) || (e.t === 'swing' && this.figures.some((f) => f.up > 0.5 && Math.hypot(f.x - p.x, f.y - p.y) < 58)));
    if (this.lit > 0.25 || hit) { this.wake(p); this.spoil(tide); }
    // The next water to come finds nobody waiting.
    else if (tide.under && !tide.up) this.spent = true;
    else if (this.spent && tide.under) this.spoil(tide);
  }
  private along(p: Pt, a: number) {
    if (this.g.loft) return false;
    const far = Math.min(420, this.g.arena.ray(p.x, p.y, a, 420)), c = Math.cos(a), s = Math.sin(a);
    return this.figures.some((f) => { const u = (f.x - p.x) * c + (f.y - p.y) * s; return f.up > 0.5 && u > 0 && u < far && Math.abs((f.y - p.y) * c - (f.x - p.x) * s) < 13; });
  }
  /** Back to the start, to be tried again another time. */
  private spoil(tide: Tide) { this.stage = 0; this.count = -1; this.spent = false; tide.hold = false; }
  /** Finds places for all of them. */
  private gather() {
    const { g } = this, { arena } = g, { map } = arena, t = map.terrain!, { x, y } = this.home, low = (q: Pt) => { const i = Math.floor(q.y / FIELD) * t.cols + Math.floor(q.x / FIELD); return t.flood![i] > 34 && t.hard[i] > 16; };
    this.figures = [];
    for (let r = 330, ring = 0; r < 4200; r += 92, ring++) for (let n = Math.floor(TAU * r / 58), i = 0; i < n; i++) {
      if (pick(ring * 3.1, Math.floor(i / 8)) > 0.46) continue;
      const a = i * TAU / n + ring * 0.31, k = pick(i, ring), q = { x: x + Math.cos(a) * r + (k - 0.5) * 9, y: y + Math.sin(a) * r + (pick(ring, i) - 0.5) * 9 };
      if (q.x < 40 || q.y < 40 || q.x > arena.w - 40 || q.y > (map.over?.y ?? arena.h) - 40 || !low(q)) continue;
      if (map.blocks.some((b) => Math.abs(b.x - q.x) < 260 && Math.abs(b.y - q.y) < 260 && blockDistance(b, q.x, q.y) < 20) || arena.field('walk', q.x, q.y) > -6) continue;
      // Never out of nothing: whoever is in view comes up slowly.
      this.figures.push({ ...q, a: a + Math.PI + (k - 0.5) * 0.12, k, up: g.seen(q) ? -k * 0.8 : 1 });
    }
  }
  private move(dt: number) {
    if (!this.figures.length) return;
    const stay = this.stage === 2 && this.g.arena.tide > 0.55;
    for (const f of this.figures) f.up += (stay ? dt / 3.5 : -dt / 1.6);
    for (const f of this.figures) f.up = Math.min(1, f.up);
    if (!stay) this.figures = this.figures.filter((f) => f.up > 0);
  }
  private wake(p: Pt) {
    const { g } = this, near = this.figures.filter((f) => f.up > 0.3 && Math.hypot(f.x - p.x, f.y - p.y) < NEAR).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y)).slice(0, FEW), kind = ('drowned' in INFECTED ? 'drowned' : 'shambler') as Kind;
    for (const q of near) {
      if (g.foes.length >= 24) break;
      const n = g.foes.length;
      // They come on top of whatever the round still holds.
      g.toSpawn++;
      g.spawn(kind);
      const f: Foe | undefined = g.foes[n];
      if (!f) { g.toSpawn--; continue; }
      Object.assign(f, { x: q.x, y: q.y, sx: q.x, sy: q.y, a: q.a, vx: 0, vy: 0, stagger: 0.8 + q.k * 0.5, elite: undefined, stuck: 0 });
      this.figures.splice(this.figures.indexOf(q), 1);
      g.emit({ t: 'rise', x: q.x, y: q.y, kind });
    }
    if (near.length) this.cues.push('stir');
  }

  /** The change starts. */
  private begin() {
    const { arena } = this.g, { map } = arena, hull = this.hull!;
    this.step = 0;
    this.bed!.keep();
    // Foam goes with the water that made it.
    for (const d of map.decor) if (d.kind === 'rapid' && this.bed!.near(d)) { this.hidden.push({ d, r: d.r }); d.r = 0; }
    arena.setBlocks([...map.blocks, ...hull.walls, ...hull.benches, hull.shut]);
  }
  private sweep(k: number) { this.g.arena.rechart(this.bed!.drain(k)); this.fresh = true; }
  /** Everything goes back to how it was, once nobody is in the way. */
  private close() {
    const { g, bed, hull } = this, { arena } = g, on = (q: Pt) => bed!.dry(q.x, q.y);
    if (!g.loft && on(g.player) || g.foes.some((f) => on(f) && g.seen(f))) return;
    const gone = new Set([...hull!.walls, ...hull!.benches, hull!.shut]);
    arena.setBlocks(arena.map.blocks.filter((b) => !gone.has(b)));
    arena.rechart(bed!.restore());
    arena.ebb = 0;
    for (const { d, r } of this.hidden.splice(0)) d.r = r;
    // Anyone left out there is carried off to begin again somewhere else.
    for (const f of g.foes) if (!f.boss && arena.field('hard', f.x, f.y) < 0) { const at = g.hidden(INFECTED[f.kind].radius); if (at) Object.assign(f, at, { vx: 0, vy: 0, stuck: 0 }); }
    this.fresh = true;
    this.stage = this.stage === 6 ? 7 : 0;
    this.count = -1;
  }

  use(): Use | undefined {
    const { g, bell, wheel, hull } = this, p = g.player, tide = this.water;
    if (g.load || g.aboard) return;
    if (bell && blockDistance(bell, p.x, p.y) < 24) return { label: 'Ring the bell', act: () => this.strike() };
    if (!hull || !tide) return;
    if (wheel && !g.loft && this.stage < 3 && blockDistance(wheel, p.x, p.y) < 30) return this.stage === 2 ? { label: 'Open the sluice', act: () => { this.stage = 3; this.round = g.round; this.spent = false; this.turning = 0; tide.skip = true; tide.fall(); this.cues.push('wheel'); g.makeNoise(200); } } : { label: 'The wheel won’t turn', blocked: true, act() {} };
    if (this.stage >= 5 && this.stage < 7 && !g.loft && Math.hypot(this.last.x - p.x, this.last.y - p.y) < 46) return { label: 'Look closer', act: () => desk.look('berth') };
  }
  private strike() {
    if (this.swing < 0.5) return;
    this.swing = 0; this.since = 0;
    this.cues.push('rung');
    this.g.makeNoise(460);
    if (this.stage === 0 && this.water?.up && this.count >= 0) this.count = this.count >= STRUCK ? -1 : this.count + 1;
  }

  // --- sound and pictures ---
  sounds(sound: Sound, dt: number) {
    const { g } = this, p = g.ground(g.player), side = (q: Pt) => Math.max(-1, Math.min(1, (q.x - p.x) / 300));
    for (const cue of this.cues.splice(0)) {
      if (cue === 'rung') { toll(sound, 1.5); sound.tone('triangle', 98, 97, 2.6, 0.2); }
      else if (cue === 'answer') { this.calls = STRUCK; this.next = 0.6; }
      else if (cue === 'wheel') { sound.tone('sawtooth', 84, 132, 1.5, 0.12, 0, 800); for (let i = 0; i < 6; i++) sound.burst('bandpass', 1300, 0.05, 0.4, 0, 700, i * 0.24); sound.burst('lowpass', 260, 5, 0.7, 0, 520, 1.2, true); }
      else if (cue === 'stir') { sound.burst('lowpass', 700, 0.7, 0.7, 0, 180); sound.tone('sine', 92, 41, 1.6, 0.4); }
      else if (cue === 'loose') { const s = side(this.hull!), near = Math.max(0.25, 1 - Math.hypot(this.hull!.x - p.x, this.hull!.y - p.y) / 1600); sound.burst('bandpass', 900, 0.2, 0.8 * near, s, 300); sound.burst('lowpass', 420, 0.5, near, s, 90, 0.24); sound.tone('sawtooth', 70, 48, 1.3, 0.16 * near, s, 500); }
      else for (let i = 0; i < 30; i++) sound.burst('bandpass', 2600 + Math.random() * 1500, 0.04, 0.05 + 0.1 * Math.random(), (i % 2 ? 1 : -1) * 0.7, 1800, i * 0.07);
    }
    if (this.calls > 0 && (this.next -= dt) <= 0) { this.calls--; this.next = 2.7; toll(sound, 0.42, side(this.home)); }
    if (this.stage === 4 && (this.drip -= dt) <= 0) { this.drip = 0.5; const { y } = river(g), near = Math.max(0, 1 - Math.abs(y - p.y) / 1700); if (near > 0) sound.burst('lowpass', 300, 1.1, 0.5 * near * (1 - 0.7 * g.arena.ebb), Math.random() - 0.5, 130, 0, true); }
  }

  below({ gfx, cam, time }: Canvas) {
    const { g, bell, wheel, hull } = this, put = (art: Art, q: Pt, a: number, z: number, look = {}) => { const x = q.x - cam.x, y = q.y - cam.y; if (x > -90 && y > -90 && x < gfx.width + 90 && y < gfx.height + 90) place(gfx, art, x, y, a, z, look); };
    if (this.fresh) { this.fresh = false; const [from, rows] = this.bed!.rows; gfx.freshLand(from, rows); }
    if (bell) { const t = this.swing, sway = 3.4 * Math.exp(-t * 0.8) * Math.sin(t * 6.4); put('bell', { x: bell.x + sway, y: bell.y }, 0, 2, { sx: 0.95 }); }
    if (wheel) put('handwheel', wheel, 0.4 + (this.turning < 1.6 ? this.turning * 3 : this.stage >= 3 ? 4.8 : 0), 34, { sx: Math.min(1, Math.min(wheel.hw, wheel.hh) / 21) });
    for (const f of this.figures) if (f.up > 0) {
      const u = f.up * f.up * (3 - 2 * f.up), v = 0.25 + 0.75 * u, bob = Math.sin(time * 1.1 + f.k * 9) * 0.6;
      put((['figure0', 'figure1', 'figure2'] as const)[Math.floor(f.k * 3)], { x: f.x, y: f.y + bob }, f.a, 0, { sx: (0.5 + 0.5 * u) * (0.78 + 0.1 * f.k), tint: [v, v, v], tall: u, gloss: 1.5 });
    }
    if (!hull || !g.arena.ebb) return;
    const { x, y, a } = hull, dry = (q: Pt) => this.bed!.dry(q.x, q.y);
    if (Math.hypot(x - cam.x - gfx.width / 2, y - cam.y - gfx.height / 2) > LONG + gfx.width) return;
    for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) { const q = turned(x, y, a, (i - 2.5) * 92, (j - 1) * 52); if (dry(q)) put(pick(i, j) < 0.5 ? 'bottom0' : 'bottom1', q, a, 0); }
    hull.benches.forEach((b, i) => { if (dry(b)) put(i === 5 ? 'bench2' : i % 2 ? 'bench1' : 'bench0', turned(b.x, b.y, b.a!, 0, 3), b.a!, 2); });
    if (this.stage < 5) { if (dry(hull.shut)) put('boarded', hull.shut, hull.shut.a!, 30); }
    else put('boarded', turned(x, y, a, -LONG - 34, 26), a + 1.1, 1);
  }
  above({ gfx, cam }: Canvas) {
    const { hull } = this;
    if (!hull || !this.g.arena.ebb) return;
    for (const b of hull.walls) for (let n = Math.max(1, Math.round(b.hw * 2 / 66)), i = 0; i < n; i++) {
      const q = turned(b.x, b.y, b.a!, (i * 2 + 1 - n) * b.hw / n, 0), sx = q.x - cam.x, sy = q.y - cam.y;
      if (sx > -90 && sy > -90 && sx < gfx.width + 90 && sy < gfx.height + 90 && this.bed!.dry(q.x, q.y)) place(gfx, i % 2 ? 'strake0' : 'strake1', sx, sy, b.a!, 48, { sx: b.hw / n / 34, sy: 0.95 });
    }
  }
}
/** The strip of land along the river, which can be changed from the bank outward and put back again. */
class Bed {
  private readonly cols: number;
  /** The first row of the strip, and how many there are. */
  readonly rows: readonly [number, number];
  /** How far out from the bank each cell of the river is, in steps. 0 is not river at all, and nothing below 0 ever runs dry. */
  private readonly far: Float32Array;
  private readonly deepest: number;
  private level = -1;
  private saved?: { walk: Float32Array; hard: Float32Array; wet: Float32Array; pixels: Uint8Array };
  constructor(private g: Game) {
    const { map } = g.arena, t = map.terrain!, { y, out } = river(g), all = Math.floor((map.over?.y ?? map.h) / FIELD), n = Math.ceil(DEEP / FIELD) + 24;
    this.cols = t.cols;
    this.rows = out > 0 ? [all - n, n] : [0, n];
    const [from, rows] = this.rows, wet = new Uint8Array(t.cols * rows), edge = y / FIELD;
    for (let i = 0; i < wet.length; i++) {
      const row = from + Math.floor(i / t.cols) + 0.5, off = Math.abs(edge - row) * FIELD;
      wet[i] = Number(off < DEEP && t.pixels[(from * t.cols + i) * 4 + 1] > 200 && t.hard[from * t.cols + i] < 0);
    }
    this.far = signedDistance(wet, t.cols, rows);
    let deepest = 1;
    for (let i = 0; i < wet.length; i++) {
      const off = Math.abs(edge - from - Math.floor(i / t.cols) - 0.5) * FIELD;
      if (!wet[i]) this.far[i] = 0;
      // A thread of it is left along the edge of the map.
      else if (off < LEFT + 18 * Math.sin((i % t.cols) * 0.09)) this.far[i] = -1;
      else deepest = Math.max(deepest, this.far[i]);
    }
    this.deepest = deepest;
  }
  private at(x: number, y: number) { const row = Math.floor(y / FIELD) - this.rows[0], col = Math.floor(x / FIELD); return row < 0 || row >= this.rows[1] || col < 0 || col >= this.cols ? 0 : this.far[row * this.cols + col]; }
  /** Whether this will be dry in the end. */
  takes(x: number, y: number) { return x > 30 && x < this.g.arena.w - 30 && this.at(x, y) > 0; }
  /** Whether it is dry now. */
  dry(x: number, y: number) { const d = this.at(x, y); return d > 0 && d <= this.level; }
  near(q: Pt) { const row = Math.floor(q.y / FIELD); return row >= this.rows[0] && row < this.rows[0] + this.rows[1] && this.at(q.x, q.y) !== 0; }
  keep() { const { walk, hard, wet, pixels } = this.g.arena.map.terrain!, [from, rows] = this.rows, i = from * this.cols, j = (from + rows) * this.cols; this.saved = { walk: walk.slice(i, j), hard: hard.slice(i, j), wet: wet.slice(i, j), pixels: pixels.slice(i * 4, j * 4) }; }
  private get cells() {
    const [from, rows] = this.rows, { cols } = this.g.arena, out: number[] = [];
    for (let y = Math.floor(from * FIELD / CELL); y < (from + rows) * FIELD / CELL; y++) for (let x = 0; x < cols; x++) out.push(y * cols + x);
    return out;
  }
  /** Runs it dry this far, from 0 to 1. Returns every cell to work out again. */
  drain(k: number) {
    const { cols, far, saved } = this, t = this.g.arena.map.terrain!, [from, rows] = this.rows, base = from * cols, s = saved!;
    this.level = k * this.deepest;
    // Ground that had been cut off by water is joined to what is laid bare.
    const open = (f: Float32Array) => {
      const mask = new Uint8Array(far.length);
      for (let i = 0; i < mask.length; i++) mask[i] = Number(f[i] > 0 || (far[i] > 0 && far[i] <= this.level));
      return signedDistance(mask, cols, rows);
    };
    const inland = from === 0 ? rows - 1 : 0;
    for (const [name, was] of [['walk', s.walk], ['hard', s.hard]] as const) {
      const now = open(was);
      // Past the edge of the strip nothing is known, so nothing near it is taken to be wider than it was.
      for (let i = 0; i < now.length; i++) t[name][base + i] = Math.max(was[i], Math.min(now[i], Math.abs(Math.floor(i / cols) - inland)) * FIELD);
    }
    for (let i = 0; i < far.length; i++) if (far[i] > 0 && far[i] <= this.level) {
      const x = i % cols, y = Math.floor(i / cols), q = base + i, left = Math.max(0, pick(Math.floor(x / 7), Math.floor(y / 5)) - 0.72) * Math.sin((x % 7 + 0.5) / 7 * Math.PI) * Math.sin((y % 5 + 0.5) / 5 * Math.PI);
      t.wet[q] = left * 0.5;
      t.pixels[q * 4] = 40 + 60 * pick(x, y);
      // Wet mud, with a little water lying in the hollows of it.
      t.pixels[q * 4 + 1] = 12 + left * 220;
      t.pixels[q * 4 + 2] = 0;
      t.pixels[q * 4 + 3] = 40 * pick(y, x);
    }
    return this.cells;
  }
  restore() {
    const t = this.g.arena.map.terrain!, s = this.saved!, i = this.rows[0] * this.cols;
    t.walk.set(s.walk, i); t.hard.set(s.hard, i); t.wet.set(s.wet, i); t.pixels.set(s.pixels, i * 4);
    this.level = -1;
    return this.cells;
  }
}
