import type { Sound } from '../core/audio';
import { angleTo, clamp, Rng } from '../core/math';
import { blockDistance, type Block, type Pt } from '../map/world';
import type { Renderer } from '../core/renderer';
import { place, type Art } from './art';
import type { Game } from './game';
import type { Canvas, Part, Use } from './parts';

/** The way out: when it opens, what it costs, and how long the engine needs. */
export const ESCAPE = { round: 15, price: 5000, warm: 120, idle: 90 };
/** While the engine warms, the infected come in surges with a breather after each. */
const SURGE = 45, BREATHER = 15;
/** Most alive at once in each surge. */
const CROWD = [19, 24];
const REACH = 46;
/** Pulling away: how hard, how fast, and how sharply the wheels turn. */
const PULL = 95, TOP = 340, LOCK = 1 / 190, LOOK = 260;
/** How long the drive goes on past the edge of the map, and when in that it starts to fade. */
const AFTER = 4.6, FADE = 2.4;
/** How far the road and the woods beside it run on past the edge: further than the truck gets. */
const BEYOND = 2700;

/** `dead` until the round comes, `waiting` to be paid for, `warming`, `ready` to board, `leaving`, then `gone`. */
type Phase = 'dead' | 'waiting' | 'warming' | 'ready' | 'leaving' | 'gone';
type Cue = 'horn' | 'start' | 'ready' | 'stall' | 'door' | 'crash' | 'thud' | 'whistle';
interface Shoved { b: Block; vx: number; vy: number; spin: number }
/** One leaf of the gate, swinging on its hinge. `way` is which way it opens, and `turn` how far it has. */
interface Leaf { b: Block; x: number; y: number; from: number; way: number; turn: number; speed: number }
/** How far a leaf can swing before its hinges stop it. */
const SWUNG = 1.85;
interface Puff { x: number; y: number; vx: number; vy: number; age: number; life: number; size: number; shade: number }

/** The truck on the road out. Its size and place come from the map's `cab` and `trailer`, so any map can have one. */
export class Escape implements Part {
  phase: Phase = 'dead';
  /** Seconds since this phase began. */
  clock = 0;
  speed = 0;
  /** Everything the truck has knocked out of its way. */
  readonly shoved: Shoved[] = [];
  /** The leaves of a gate across the road, if the map has one. */
  readonly leaves: Leaf[] = [];
  burst = false;
  readonly cab?: Block;
  private readonly trailer?: Block;
  private readonly road: Pt[] = [];
  private readonly home: { cab: Pt; trailer: Pt } | undefined;
  /** Where the trailer hooks on, and how far behind it the trailer's wheels are. */
  private hitch = { x: 0, y: 0, cab: 0, trailer: 0, axle: 0 };
  private cues: Cue[] = [];
  private puffs: Puff[] = [];
  /** The woods past the edge of the map, drawn only for the drive out. */
  private readonly verge: { art: Art; x: number; y: number; a: number; z: number; size: number; tint: number; tree: boolean }[] = [];
  private smoke = 0;
  private beat = 0;

  constructor(private g: Game) {
    const { map } = g.arena;
    this.cab = map.blocks.find((b) => b.kind === 'cab');
    this.trailer = map.blocks.find((b) => b.kind === 'trailer');
    if (!this.cab || !this.trailer) return;
    const { cab, trailer } = this, a = Math.atan2(cab.y - trailer.y, cab.x - trailer.x), gap = Math.hypot(cab.x - trailer.x, cab.y - trailer.y);
    cab.a = trailer.a = a;
    this.home = { cab: { x: cab.x, y: cab.y }, trailer: { x: trailer.x, y: trailer.y } };
    const back = cab.hw + Math.max(0, gap - cab.hw - trailer.hw) / 2;
    this.hitch = { x: cab.x - Math.cos(a) * back, y: cab.y - Math.sin(a) * back, cab: back, trailer: gap - back, axle: gap - back + trailer.hw * 0.7 };
    this.road = [...(map.road ?? [cab, { x: cab.x + Math.cos(a) * 99, y: cab.y + Math.sin(a) * 99 }])];
    this.hang(a);
    this.extend(a);
  }

  /** Takes the road on past the edge of the map, with woods on both sides, so there is something to drive through. */
  private extend(a: number) {
    const { w, h } = this.g.arena, { road } = this, inside = (q: Pt) => q.x > 0 && q.y > 0 && q.x < w && q.y < h;
    while (road.length > 1 && !inside(road[road.length - 1])) road.pop();
    // The ground outside repeats the last strip of the map, so the road has to leave squarely to stay on it.
    const end = road[road.length - 1], prev = road[Math.max(0, road.length - 6)], dx = end.x - prev.x || Math.cos(a), dy = end.y - prev.y || Math.sin(a);
    const flat = Math.abs(dx) > Math.abs(dy), ux = flat ? Math.sign(dx) : 0, uy = flat ? 0 : Math.sign(dy);
    for (let d = 14; d < BEYOND; d += 14) road.push({ x: end.x + ux * d, y: end.y + uy * d });
    const rng = new Rng(7), edge = flat ? (ux > 0 ? w - end.x : end.x) : uy > 0 ? h - end.y : end.y;
    for (let d = edge + 8; d < BEYOND; d += 62) for (const side of [-1, 1]) for (let o = 112; o < 620; o += 88) {
      const put = (along: number, off: number, tree: boolean) => {
        const v = rng.range(0.72, 1.05), kinds: Art[] = tree ? ['pine0', 'pine1', 'pine2'] : ['bush0', 'bush1', 'fern0', 'fern1'];
        this.verge.push({ art: kinds[Math.floor(rng.next() * kinds.length)], x: end.x + ux * along - uy * off * side, y: end.y + uy * along + ux * off * side, a: rng.range(0, 6.28), z: tree ? 84 : 4, size: tree ? rng.range(1, 1.6) : rng.range(0.5, 0.85), tint: v, tree });
      };
      if (rng.chance(0.42)) put(d + rng.range(0, 60), o + rng.range(0, 60), true);
      if (rng.chance(0.4)) put(d + rng.range(0, 60), o - 22 + rng.range(0, 60), false);
    }
  }
  private go(phase: Phase, cue?: Cue) { this.phase = phase; this.clock = 0; if (cue) this.cues.push(cue); }
  private get running() { return this.phase === 'warming' || this.phase === 'ready' || this.phase === 'leaving' || this.phase === 'gone'; }

  // --- rules ---
  use(): Use | undefined {
    const { g, cab, phase } = this;
    if (!cab || g.aboard || blockDistance(cab, g.player.x, g.player.y) > REACH) return undefined;
    if (phase === 'dead') return { label: `Log truck: dead until round ${ESCAPE.round}`, blocked: true, act() {} };
    if (phase === 'waiting') return { label: `Start the log truck: ${ESCAPE.price} scrip`, blocked: g.scrip < ESCAPE.price, act: () => this.start() };
    if (phase === 'warming') return { label: 'The engine is still cold', blocked: true, act() {} };
    return phase === 'ready' ? { label: 'Climb in', act: () => this.board() } : undefined;
  }
  status() {
    const left = (total: number) => { const s = Math.max(0, Math.ceil(total - this.clock)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
    if (this.phase === 'warming') return `Engine warm in ${left(ESCAPE.warm)}`;
    if (this.phase === 'ready') return `Get to the truck: ${left(ESCAPE.idle)}`;
    return this.g.aboard ? ' ' : undefined;
  }
  private start() {
    if (this.phase !== 'waiting' || this.g.scrip < ESCAPE.price) return;
    this.g.scrip -= ESCAPE.price;
    // Whatever was still to come this round joins the crowd the engine brings.
    this.crowd(0);
    this.go('warming', 'start');
  }
  private board() {
    if (this.phase !== 'ready') return;
    this.g.aboard = true;
    this.go('leaving', 'door');
  }

  update(dt: number) {
    const { g, cab } = this;
    if (!cab) return;
    this.clock += dt;
    if (this.phase === 'dead' && g.round >= ESCAPE.round && g.rest <= 0) this.go('waiting', 'horn');
    else if (this.phase === 'warming') {
      const lap = SURGE + BREATHER;
      this.crowd(this.clock % lap < SURGE ? CROWD[Math.min(CROWD.length - 1, Math.floor(this.clock / lap))] : 0);
      if (this.clock >= ESCAPE.warm) this.go('ready', 'ready');
    } else if (this.phase === 'ready') {
      this.crowd(CROWD[CROWD.length - 1]);
      // It burns through what it has, and then the round can end like any other.
      if (this.clock >= ESCAPE.idle) { g.rest = g.toSpawn = 0; g.siege = false; this.go('waiting', 'stall'); this.settle(); }
    } else if (this.phase === 'leaving' || this.phase === 'gone') this.drive(dt);
    if (this.phase === 'warming' || this.phase === 'ready') {
      // An idling engine never sits quite still, and anything that hunts by ear goes to it.
      const o = Math.sin(this.clock * 61) * 0.45, a = cab.a! + Math.PI / 2;
      cab.x = this.home!.cab.x + Math.cos(a) * o; cab.y = this.home!.cab.y + Math.sin(a) * o;
      if (g.noise.age > 1) Object.assign(g.noise, { x: cab.x, y: cab.y, loud: 480, age: 0 });
    }
  }
  /** Holds the rounds still, and lets infected in only while there are fewer than this. */
  private crowd(most: number) {
    const { g } = this, room = g.foes.length < most;
    g.siege = true;
    g.rest = room ? 0 : 1;
    g.toSpawn = room ? 1 : 0;
  }
  private settle() { Object.assign(this.cab!, this.home!.cab); Object.assign(this.trailer!, this.home!.trailer); }

  private drive(dt: number) {
    const { g, hitch } = this, cab = this.cab!, trailer = this.trailer!, p = g.player;
    this.crowd(0);
    if (this.clock > 0.9 || this.phase === 'gone') this.speed = Math.min(TOP, this.speed + PULL * dt);
    // The cab heads for a point further down the road, and the trailer is dragged round after it.
    let i = 0, best = Infinity;
    this.road.forEach((q, k) => { const d = Math.hypot(q.x - hitch.x, q.y - hitch.y); if (d < best) { best = d; i = k; } });
    const aim = this.road[Math.min(this.road.length - 1, i + Math.round(LOOK / 14))];
    const off = angleTo(cab.a!, Math.atan2(aim.y - hitch.y, aim.x - hitch.x));
    cab.a! += clamp(2 * Math.sin(off) / LOOK, -LOCK, LOCK) * this.speed * dt;
    hitch.x += Math.cos(cab.a!) * this.speed * dt;
    hitch.y += Math.sin(cab.a!) * this.speed * dt;
    trailer.a! += Math.sin(cab.a! - trailer.a!) * this.speed / hitch.axle * dt;
    // The solid shapes themselves are moved, so what is drawn is always what hits.
    cab.x = hitch.x + Math.cos(cab.a!) * hitch.cab; cab.y = hitch.y + Math.sin(cab.a!) * hitch.cab;
    trailer.x = hitch.x - Math.cos(trailer.a!) * hitch.trailer; trailer.y = hitch.y - Math.sin(trailer.a!) * hitch.trailer;
    this.ram(dt);
    // Whoever is driving goes with it, out of reach.
    Object.assign(p, { x: cab.x + Math.cos(cab.a!) * cab.hw * 0.5, y: cab.y + Math.sin(cab.a!) * cab.hw * 0.5, vx: 0, vy: 0, a: cab.a!, safe: 1, dodge: 0.1, dodgeCool: 1 });
    const { w, h } = g.arena, far = cab.hw;
    if (this.phase === 'leaving' && (cab.x < -far || cab.y < -far || cab.x > w + far || cab.y > h + far)) this.go('gone');
    if (this.phase === 'gone') {
      if (this.clock >= 1.6 && this.clock - dt < 1.6) this.cues.push('whistle');
      g.dim = clamp((this.clock - FADE) / (AFTER - FADE - 0.3), 0, 1);
      if (this.clock >= AFTER) g.escape();
    }
  }
  /** Finds the gate, and works out which end of each leaf hangs from a post and which way is out. */
  private hang(a: number) {
    const { blocks } = this.g.arena, posts = blocks.filter((b) => b.kind === 'gatepost');
    for (const b of blocks) if (b.kind === 'gateleaf') {
      const ends = [-1, 1].map((k) => ({ x: b.x + Math.cos(b.a!) * b.hw * k, y: b.y + Math.sin(b.a!) * b.hw * k })), off = (q: Pt) => Math.min(...posts.map((o) => Math.hypot(o.x - q.x, o.y - q.y)));
      const hinge = off(ends[0]) < off(ends[1]) ? ends[0] : ends[1], from = Math.atan2(b.y - hinge.y, b.x - hinge.x);
      this.leaves.push({ b, ...hinge, from, way: Math.sign(angleTo(from, a)) || 1, turn: 0, speed: 0 });
    }
  }
  /** The leaves fly open ahead of the truck, crash against their stops and swing back a little. */
  private swing(dt: number) {
    for (const f of this.leaves) {
      f.turn += f.speed * dt;
      if (f.turn > SWUNG) { f.turn = SWUNG; f.speed *= -0.22; }
      f.speed *= Math.exp(-1.1 * dt);
      // Bent back on their hinges, they stay clear of whatever is still rolling through.
      if (f.speed < 0 && f.turn < 1.62) f.speed = 0;
      const a = f.from + f.way * f.turn;
      f.b.x = f.x + Math.cos(a) * f.b.hw; f.b.y = f.y + Math.sin(a) * f.b.hw; f.b.a = a;
    }
  }
  private ram(dt: number) {
    const { g } = this, cab = this.cab!, trailer = this.trailer!, c = Math.cos(cab.a!), s = Math.sin(cab.a!);
    if (this.speed > 60) for (const f of [...g.foes]) {
      const under = blockDistance(cab, f.x, f.y) < 9;
      if (!under && blockDistance(trailer, f.x, f.y) > 5) continue;
      const side = Math.sign((f.y - cab.y) * c - (f.x - cab.x) * s) || 1;
      g.damage(f, { n: 1e4, a: cab.a! + side * 0.5, zone: g.rng.chance(0.5) ? 'leg' : 'body', side, blade: false, push: 320, cut: true });
      if (under) this.cues.push('thud');
    }
    // Anything standing in the road is thrown aside, turning as it goes.
    for (const b of g.arena.blocks) {
      if (b === cab || b === trailer || (this.burst && b.kind === 'gateleaf') || Math.hypot(b.x - cab.x, b.y - cab.y) > 220 || this.shoved.some((o) => o.b === b)) continue;
      const hit = [-1, -0.5, 0, 0.5, 1].some((k) => blockDistance(b, cab.x + c * cab.hw - s * cab.hh * k, cab.y + s * cab.hw + c * cab.hh * k) < 0);
      if (!hit) continue;
      if (b.kind === 'gateleaf') {
        // One chain holds both leaves, so they go together.
        this.burst = true;
        for (const f of this.leaves) f.speed = this.speed / 26;
        this.speed *= 0.82;
        this.cues.push('crash');
        continue;
      }
      const side = Math.sign((b.y - cab.y) * c - (b.x - cab.x) * s) || 1, v = this.speed;
      this.shoved.push({ b, vx: c * v * 1.05 - s * side * v * 0.75, vy: s * v * 1.05 + c * side * v * 0.75, spin: side * 5 });
      this.speed *= 0.86;
      this.cues.push('crash');
    }
    this.swing(dt);
    for (const o of this.shoved) {
      o.b.x += o.vx * dt; o.b.y += o.vy * dt; o.b.a = (o.b.a ?? 0) + o.spin * dt;
      const k = Math.exp(-2.6 * dt);
      o.vx *= k; o.vy *= k; o.spin *= k;
    }
  }

  // --- sound ---
  sounds(sound: Sound, dt: number) {
    const { g, cab } = this;
    if (!cab) return;
    this.fume(dt);
    const d = Math.hypot(cab.x - g.player.x, cab.y - g.player.y), pan = clamp((cab.x - g.player.x) / 300, -1, 1), gone = 1 - g.dim;
    const near = g.aboard ? 0.8 * gone : Math.max(0.05, 1 - d / 900) ** 1.5;
    for (const cue of this.cues.splice(0)) this.play(cue, sound, pan, near);
    if (!this.running) return;
    // Overlapping beats make the engine. Cold, it is slow and misses some of them.
    if ((this.beat -= dt) > 0) return;
    const heat = this.phase === 'warming' ? this.clock / ESCAPE.warm : 1, rev = this.speed / TOP;
    if (this.phase === 'warming' && this.clock < 1.6) return;
    this.beat = 0.17 - 0.05 * heat - 0.055 * rev;
    if (this.phase === 'warming' && Math.random() < 0.22 * (1 - heat)) return;
    const f = 34 + 9 * heat + 34 * rev;
    sound.tone('sawtooth', f * 1.06, f, 0.2, 0.34 * near, pan, 240 + 500 * near + 300 * rev);
    sound.burst('lowpass', 260 + 160 * rev, 0.11, 0.4 * near, pan, 90);
  }
  private play(cue: Cue, sound: Sound, pan: number, near: number) {
    const loud = Math.max(0.22, near);
    // A horn with nobody at the wheel carries across the whole map.
    if (cue === 'horn' || cue === 'ready') for (const f of [174, 220]) sound.tone('sawtooth', f, f * 0.97, cue === 'horn' ? 2.4 : 1.3, 0.2 * loud, pan, 500 + 900 * near);
    else if (cue === 'start') { for (let i = 0; i < 6; i++) sound.burst('bandpass', 420 + i * 20, 0.16, 0.9 * loud, pan, 260, i * 0.21); sound.burst('lowpass', 700, 0.9, 1.1 * loud, pan, 80, 1.3); }
    else if (cue === 'stall') for (let i = 0; i < 4; i++) sound.burst('lowpass', 420 - i * 70, 0.22, 0.9 * loud, pan, 60, i * 0.24 + i * i * 0.05);
    else if (cue === 'door') { sound.burst('lowpass', 800, 0.13, 1, 0, 140); sound.burst('bandpass', 1500, 0.05, 0.6, 0, 1100, 0.03); }
    else if (cue === 'crash') { sound.burst('lowpass', 1500, 0.5, 1.2, 0, 120); sound.tone('triangle', 120, 34, 0.4, 0.7); for (let i = 0; i < 4; i++) sound.burst('bandpass', 1900 - i * 260, 0.08, 0.6, 0, 700, 0.07 + i * 0.08); }
    else if (cue === 'thud') { sound.burst('lowpass', 700, 0.16, 1, 0, 110); sound.tone('sine', 105, 40, 0.18, 0.7); }
    else if (cue === 'whistle') { sound.tone('triangle', 520, 505, 1.9, 0.05, 0, 900); sound.tone('triangle', 655, 632, 1.9, 0.04, 0, 900); }
  }

  // --- looks ---
  below({ gfx, cam }: Canvas) { this.woods(gfx, cam, false); }
  above({ gfx, cam, time, lights }: Canvas) {
    this.chain(gfx, cam);
    this.woods(gfx, cam, true);
    const { cab } = this;
    if (!cab) return;
    const x = cab.x - cam.x, y = cab.y - cam.y, far = 420;
    if (x < -far || y < -far || x > gfx.width + far || y > gfx.height + far) return;
    const c = Math.cos(cab.a!), s = Math.sin(cab.a!);
    if (this.phase === 'dead') return;
    // Lit before anyone starts it, but only just. Running, the beams reach well down the road.
    const dim = this.phase === 'waiting', heat = this.phase === 'warming' ? 0.5 + 0.5 * this.clock / ESCAPE.warm : 1;
    const k = dim ? 0.42 * (Math.sin(time * 2.3) + Math.sin(time * 7.1) > -1.1 ? 1 : 0.25) : heat * (0.94 + 0.06 * Math.sin(time * 31));
    for (const side of [-1, 1]) {
      const at = (d: number, o: number) => ({ x: x + c * d - s * o * side, y: y + s * d + c * o * side });
      const lamp = at(cab.hw + 2, cab.hh * 0.6);
      gfx.shape(0, lamp.x, lamp.y, 2, 3.4, cab.a!, 14, 1.6 * k + 0.2, 1.4 * k + 0.2, 0.9 * k + 0.1);
      lights.push({ ...at(cab.hw + (dim ? 34 : 62), cab.hh * 0.7), radius: dim ? 85 : 135, r: 1.1 * k, g: 0.95 * k, b: 0.62 * k });
    }
    if (!dim) lights.push({ x: x + c * (cab.hw + 170), y: y + s * (cab.hw + 170), radius: 190, r: 0.95 * k, g: 0.84 * k, b: 0.56 * k });
    // Smoke is a scatter of soot, thinning as it spreads, so the ground shows through it.
    for (const q of this.puffs) {
      const t = q.age / q.life, r = q.size * (0.7 + t * 2.6), v = q.shade * (1 - t * 0.5), n = Math.ceil(11 * (1 - t));
      for (let i = 0; i < n; i++) { const a = i * 2.4 + q.life * 40 + t, d = r * Math.sqrt((i + 0.5) / 11); gfx.shape(1, q.x - cam.x + Math.cos(a) * d, q.y - cam.y + Math.sin(a) * d, 0.8, 0.8, 0, 60, v, v * 1.02, v * 1.05); }
    }
  }
  private woods(gfx: Renderer, cam: Pt, trees: boolean) {
    if (!this.g.aboard) return;
    for (const q of this.verge) {
      const x = q.x - cam.x, y = q.y - cam.y;
      if (q.tree === trees && x > -90 && y > -90 && x < gfx.width + 90 && y < gfx.height + 90) place(gfx, q.art, x, y, q.a, q.z, { sx: q.size, tint: [q.tint, q.tint, q.tint] });
    }
  }
  /** Wound round the middle of the gate, until the truck takes it along. */
  private chain(gfx: Renderer, cam: Pt) {
    const [f, g] = this.leaves;
    if (!f || !g || this.burst) return;
    const tip = (q: Leaf) => ({ x: q.b.x * 2 - q.x, y: q.b.y * 2 - q.y }), p = tip(f), q = tip(g), x = (p.x + q.x) / 2 - cam.x, y = (p.y + q.y) / 2 - cam.y;
    if (x > -40 && y > -40 && x < gfx.width + 40 && y < gfx.height + 40) place(gfx, 'gateChain', x, y, f.from + (f.way > 0 ? 0 : Math.PI), 16);
  }
  /** Smoke from the stack behind the cab. Kept apart from the rules, so a run plays the same whether it is drawn or not. */
  private fume(dt: number) {
    const { cab } = this;
    if (!cab) return;
    for (const q of this.puffs) { q.age += dt; q.x += q.vx * dt; q.y += q.vy * dt; }
    this.puffs = this.puffs.filter((q) => q.age < q.life);
    if (!this.running || (this.smoke -= dt) > 0) return;
    const heat = this.phase === 'warming' ? this.clock / ESCAPE.warm : 1, c = Math.cos(cab.a!), s = Math.sin(cab.a!), fx = -cab.hw * 0.9, fy = cab.hh * 0.65 * (Math.random() < 0.5 ? 1 : -1), a = Math.random() * 6.28;
    this.smoke = 0.05 + 0.05 * Math.random();
    this.puffs.push({ x: cab.x + c * fx - s * fy, y: cab.y + s * fx + c * fy, vx: 16 + Math.cos(a) * 9, vy: -13 + Math.sin(a) * 9, age: 0, life: 0.9 + Math.random() * 1.1, size: 3 + Math.random() * 2.6, shade: 0.3 + 0.25 * heat * Math.random() });
  }
}
export const truck = (g: Game): Part => new Escape(g);
