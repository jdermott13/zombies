import type { Air, AirKind, Piece } from '../core/air';
import type { Light, Renderer } from '../core/renderer';
import { TAU, angleTo } from '../core/math';
import { place, type Art } from './art';
import { GUN_HOLDS } from './holds';
import { type Cloud, type Patch, type Path } from './arsenal';
import type { Event, Foe, Game } from './game';

type Rgb = readonly [number, number, number];
type Spot = { x: number; y: number };
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T>(of: readonly T[]) => of[Math.floor(Math.random() * of.length)];

const POWDER: Rgb = [0.92, 0.9, 0.86], SOOT: Rgb = [0.13, 0.115, 0.1], DUST: Rgb = [0.42, 0.35, 0.27], EARTH: Rgb = [0.8, 0.68, 0.54], SPORE: Rgb = [0.27, 0.29, 0.14], MIST: Rgb = [0.13, 0.014, 0.012], GORE: Rgb = [0.17, 0.008, 0.008];
const EMBER: Rgb = [1, 0.55, 0.16], STEEL: Rgb = [0.95, 1, 1.05], LAMP: Rgb = [1, 0.62, 0.2], WHITE: Rgb = [1, 0.86, 0.55];

/** Most loose bits in the air at once. New ones give way when it is full, except those that say what hit where. */
const MOST = 260;
/** Most lights the weapons may add. Each one costs every pixel on screen a little. */
export const GLOWS = 4;
/** How long the pale edge of an echoed cut takes to pass and fade. */
const GHOST = 0.16;
/** Which side a saw throws what it cuts. */
const p90 = (a: number) => a + Math.PI * 0.62;
/** Whether the saw's chain has caught in someone it has just killed. It bites every tenth of a second otherwise. A heavy one tears through instead, and has to be raised again. */
export const stuck = (g: Game) => g.weapon === 'hatchet' && g.arsenal.blade.form === 'saw' && !g.arsenal.bladeGear.wind && g.arsenal.cool > 0.11 / g.arsenal.blade.rate;
/** The height of dust that rolls along the ground, round people's feet and never over them. */
const LOW = 4;
const SHARDS: readonly Art[] = ['shard0', 'shard1', 'shard2'];

/** Something small and short-lived: a puff, a spark, an ember, or a solid bit when it has `art`. */
interface Bit extends Spot {
  kind: AirKind; vx: number; vy: number; life: number; max: number; hw: number; hh: number; grow: number; drag: number; rot: number; spin: number;
  c: Rgb; alpha: number; own: number; z: number; seed: number; layer: 0 | 1 | 2; art?: Art;
  /** Left on the ground once it has landed. */
  stays?: boolean;
}
/** The mark a shot leaves in the air, which outlasts the shot itself. */
interface Trail { kind: Path['kind']; pts: number[]; age: number; seed: number; long: number }

/** How everything the weapons do looks. It reads what happened and never changes it, so every mix of upgrades shows by itself. */
export class Effects {
  private bits: Bit[] = [];
  private trails: Trail[] = [];
  private seen = new WeakSet<Path>();
  /** A number for each lasting thing, so it keeps its own shape from frame to frame. */
  private seeds = new WeakMap<object, number>();
  private burning: { q: Patch; x: number; y: number; r: number }[] = [];
  private barbs = new Map<Foe, number>();
  private flare = { t: 0, a: 0, kick: 0, seed: 0 };
  /** Until the lever throws out the spent case. */
  private eject = 0;
  private lamp = 0;
  /** Cuts that land without the hatchet itself being there, such as the Second Edge on its way back. */
  private ghosts: { a: number; round: boolean; side: number; age: number }[] = [];
  private echoes = 0;
  private cut = { a: 0, round: false };
  /** How long the hatchet has been primed by a kill for, as last seen, and how many swings it had made. */
  private primed = 0;
  private swings = 0;
  /** Above zero while a swing that carries a kill's strength is passing, and the same for a charge's weight. */
  private heavy = 0;
  private weight = 0;
  private charge = 0;
  private caught = false;
  /** The middle of the hatchet's head, or of the saw's bar. */
  private head: Spot = { x: 0, y: 0 };

  constructor(private g: Game, private mark: (art: Art, x: number, y: number, a: number, size: number, dark?: number) => void) {}

  /** Where the end of the barrel is, measured from the middle of the player. */
  private get muzzle() { return GUN_HOLDS[this.g.arsenal.kit.gun].muzzle; }
  private get nails() { return this.g.arsenal.kit.gun === 'nailGun'; }
  private seed(of: object) { let s = this.seeds.get(of); if (s === undefined) this.seeds.set(of, s = Math.random()); return s; }
  private bit(b: Partial<Bit> & Spot & { kind: AirKind; life: number; c: Rgb }, sure = false) {
    if (this.bits.length >= MOST) { if (!sure) return; this.bits.shift(); }
    this.bits.push({ vx: 0, vy: 0, max: b.life, hw: 2, hh: 2, grow: 0, drag: 3, rot: 0, spin: 0, alpha: 1, own: 0, z: 34, seed: Math.random(), layer: 1, ...b });
  }
  private puff(x: number, y: number, a: number, v: number, size: number, life: number, c: Rgb, alpha: number, grow = 1.4, z = 36) {
    this.bit({ kind: 'puff', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, hw: size, hh: size, grow, life, c, alpha, layer: 0, z });
  }
  private spark(x: number, y: number, a: number, v: number, life: number, c: Rgb = EMBER) {
    this.bit({ kind: 'streak', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, hw: 5, hh: 0.8, life, c, own: 1, drag: 4.5, layer: 2 });
  }
  private drop(x: number, y: number, a: number, v: number, size = 1) {
    this.bit({ kind: 'streak', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, hw: 6 * size, hh: 0.95 * size, life: rand(0.12, 0.24), c: GORE, drag: 3.5, alpha: 0.95 });
  }
  /** A shot stopped by something hard. */
  private strike(x: number, y: number, a: number, hot = 1) {
    const back = a + Math.PI;
    for (let i = 0; i < 5 * hot; i++) this.spark(x, y, back + rand(-1.1, 1.1), rand(90, 300), rand(0.1, 0.28));
    for (let i = 0; i < 2; i++) this.puff(x, y, back + rand(-0.7, 0.7), rand(12, 46), rand(5, 8), rand(0.45, 0.8), DUST, 0.5);
  }

  react(e: Event) {
    const { g } = this, p = g.player, gun = g.arsenal.gun;
    this.spend();
    if (e.t === 'shot' && this.nails) {
      // No fire, only a breath of cold air from the nose and more of it from the vent.
      const tip = this.at(this.muzzle, e.a), vent = this.at(24, e.a);
      for (let i = 0; i < 4; i++) this.puff(tip.x, tip.y, e.a + rand(-0.6, 0.6), rand(30, 110), rand(3, 5) * (1 + e.kick * 0.1), rand(0.25, 0.5), POWDER, 0.3);
      for (const s of [-1, 1]) this.puff(vent.x, vent.y, e.a + s * rand(1.4, 1.9), rand(50, 100), rand(2.5, 4), rand(0.3, 0.55), POWDER, 0.28);
      for (let i = 0; i < 2 + e.kick; i++) this.spark(tip.x, tip.y, e.a + rand(-0.3, 0.3), rand(120, 260), rand(0.05, 0.1), WHITE);
    } else if (e.t === 'shot') {
      this.flare = { t: 0.075, a: e.a, kick: e.kick, seed: Math.random() };
      this.eject = 0.2 / gun.rate;
      const big = 1 + Math.min(4, e.kick) * 0.14, tip = this.at(this.muzzle - 2, e.a);
      for (let i = 0; i < 5; i++) this.puff(tip.x, tip.y, e.a + rand(-0.5, 0.5), 20 + i * 38 + rand(0, 20), rand(4, 7) * big, rand(0.5, 1.05), POWDER, 0.42);
      for (let i = 0; i < 6 + e.kick; i++) this.spark(tip.x, tip.y, e.a + rand(-0.35, 0.35), rand(160, 420), rand(0.07, 0.2));
    } else if (e.t === 'wound') {
      const blade = g.weapon === 'hatchet', n = (e.heavy ? 8 : 5) + (blade && this.heavy > 0 ? 5 : 0);
      for (let i = 0; i < n; i++) this.drop(e.x, e.y, e.a + rand(-0.5, 0.5) * (blade ? 1.4 : 0.8), rand(130, 380), rand(0.7, 1.25));
      for (let i = 0; i < (e.heavy ? 3 : 2); i++) this.puff(e.x, e.y, e.a + rand(-0.4, 0.4), rand(40, 120), rand(3.5, 6), rand(0.25, 0.45), MIST, 0.5);
      if (blade && g.arsenal.blade.spark) for (let i = 0; i < 7; i++) this.spark(e.x, e.y, e.a + rand(-1.2, 1.2), rand(80, 300), rand(0.15, 0.4));
    } else if (e.t === 'swing') {
      this.cut = { a: p.a, round: g.arsenal.spinning > 0 };
      if (g.arsenal.blade.form === 'rush') this.land();
    }
    else if (e.t === 'fx') this.fx(e.name, e.x, e.y, e.a ?? p.a);
  }
  private fx(name: string, x: number, y: number, a: number) {
    const { g } = this;
    if (name === 'spray') {
      // A sheet of blood carried on past the cut, as wide and as long as what it cuts.
      const far = 58 + 12 * Math.min(4, g.arsenal.blade.spray);
      for (let i = 0; i < 9; i++) this.drop(x, y, a + (i / 8 - 0.5) * 1.35 + rand(-0.08, 0.08), far * rand(4.2, 6.4), rand(0.9, 1.5));
      for (let i = 0; i < 2; i++) this.puff(x, y, a + rand(-0.4, 0.4), far * 2.6, rand(5, 8), 0.34, MIST, 0.5);
    } else if (name === 'shatter') {
      for (let i = 0; i < 4; i++) this.puff(x, y, rand(0, TAU), rand(30, 90), rand(7, 11), rand(0.35, 0.6), MIST, 0.6);
      for (let i = 0; i < 9; i++) this.drop(x, y, rand(0, TAU), rand(120, 330));
    } else if (name === 'ignite') {
      for (let i = 0; i < 9; i++) this.spark(x, y, rand(0, TAU), rand(50, 190), rand(0.2, 0.45));
      this.puff(x, y, -Math.PI / 2, 20, 9, 0.8, SOOT, 0.6);
    } else if (name === 'breath') {
      const tip = this.at(this.muzzle - 6, a);
      for (let i = 0; i < 4; i++) this.puff(tip.x, tip.y, a + rand(-0.5, 0.5), rand(60, 190), rand(5, 9), rand(0.4, 0.7), SPORE, 0.5);
      for (let i = 0; i < 5; i++) this.mote(tip.x, tip.y, a + rand(-0.5, 0.5), rand(60, 200));
    } else if (name === 'rush') {
      const { player: p } = g;
      this.mark('skid', p.x + Math.cos(p.a) * 6, p.y + Math.sin(p.a) * 6, p.a, 0.95);
      for (let i = 0; i < 5; i++) this.clod(p.x, p.y, p.a + Math.PI + rand(-0.6, 0.6));
    } else if (name === 'grind') {
      // The chain throws what it cuts back along the bar, to one side.
      const side = p90(a), { x: hx, y: hy } = this.head;
      for (let i = 0; i < 3; i++) this.drop(hx, hy, side + rand(-0.5, 0.35), rand(150, 380), rand(0.8, 1.3));
      this.puff(hx, hy, side, rand(30, 80), rand(4, 6), 0.35, MIST, 0.5);
      if (Math.random() < 0.5) this.spark(hx, hy, side + rand(-0.4, 0.4), rand(150, 320), rand(0.1, 0.25));
    } else if (name === 'saw') {
      if (Math.random() < 0.4) { const back = this.at(14); this.puff(back.x, back.y, a + Math.PI * 0.6, rand(14, 34), rand(3, 5), 0.7, SOOT, 0.5); }
    } else if (name === 'beam') this.lamp = 0.14;
  }
  /** Notices a swing that uses up a kill's strength, whichever form it takes. */
  private spend() {
    const w = this.g.arsenal;
    if (w.tally.swings > this.swings && this.primed > 0) this.heavy = 0.26;
    this.swings = w.tally.swings;
    this.primed = w.harvest;
  }
  /** A charge ends all at once: its weight goes into the ground, and the dust rolls on ahead. */
  private land() {
    const { player: p } = this.g;
    this.weight = 0.26;
    this.mark('skid', p.x, p.y, p.a, 1.15);
    for (let i = 0; i < 9; i++) { const a = p.a + (i / 8 - 0.5) * 2.6; this.puff(p.x + Math.cos(a) * 16, p.y + Math.sin(a) * 16, a, rand(90, 190), rand(5, 9), rand(0.5, 0.95), EARTH, 0.75, 1.4, LOW); }
    for (let i = 0; i < 9; i++) this.clod(p.x, p.y, p.a + rand(-1, 1));
  }
  /** A lump of earth. */
  private clod(x: number, y: number, a: number) { this.bit({ kind: 'streak', x: x + Math.cos(a) * 9, y: y + Math.sin(a) * 9, vx: Math.cos(a) * rand(70, 210), vy: Math.sin(a) * rand(70, 210), hw: 2, hh: 1.4, life: rand(0.18, 0.36), c: [0.2, 0.14, 0.09], drag: 4 }); }
  /** What the hatchet does between its events: charging, catching, and holding a kill's strength. */
  private wield(dt: number) {
    const { g } = this, p = g.player, w = g.arsenal, { head } = this;
    this.heavy = Math.max(0, this.heavy - dt);
    this.weight = Math.max(0, this.weight - dt);
    this.spend();
    if (g.weapon !== 'hatchet') { this.caught = false; return; }
    if (p.rush > 0) {
      const back = p.rushA + Math.PI;
      if ((this.charge -= dt) <= 0) { this.charge = 0.022; for (const s of [-1, 1]) this.puff(p.x + Math.cos(back + s) * 10, p.y + Math.sin(back + s) * 10, back + s * 0.5, rand(20, 60), rand(5, 8), rand(0.45, 0.8), EARTH, 0.8, 1.4, LOW); this.clod(p.x, p.y, back + rand(-0.7, 0.7)); }
    }
    const caught = stuck(g);
    if (caught && Math.random() < dt * 16) this.puff(head.x, head.y, rand(0, TAU), rand(6, 22), rand(2, 3.5), rand(0.5, 0.8), POWDER, 0.26);
    if (this.caught && !caught) {
      // It tears free, and everything that had wound into it goes with it.
      const side = p90(p.a);
      for (let i = 0; i < 7; i++) this.drop(head.x, head.y, side + rand(-0.8, 0.8), rand(160, 380), rand(0.8, 1.3));
      for (let i = 0; i < 5; i++) this.spark(head.x, head.y, side + rand(-0.6, 0.6), rand(140, 340), rand(0.12, 0.3));
    }
    this.caught = caught;
    // A primed blade is hot with what it has drunk: it steams and drips.
    if (w.harvest > 0) {
      if (Math.random() < dt * 9) this.puff(head.x, head.y, -Math.PI / 2 + rand(-0.5, 0.5), rand(12, 26), rand(2, 3), 0.6, POWDER, 0.24);
      if (Math.random() < dt * 5) this.mark(pick(['pool0', 'pool1'] as const), head.x + rand(-3, 3), head.y + rand(-3, 3), rand(0, TAU), 0.07);
    }
  }
  /** A single spore, pale and drifting. */
  private mote(x: number, y: number, a: number, v: number) { this.bit({ kind: 'shine', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, hw: 2.2, hh: 2.2, life: rand(0.5, 1.1), c: [0.5, 0.62, 0.3], alpha: 0.75, own: 0.5, layer: 1 }); }
  private at(d: number, a = this.g.player.a) { const p = this.g.player; return { x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d }; }

  /** `head` is where the hatchet's head is in the world. */
  update(dt: number, head: Spot = this.at(46)) {
    const { g } = this, w = g.arsenal;
    this.head = head;
    this.wield(dt);
    this.flare.t -= dt;
    for (; this.echoes < w.tally.echoes; this.echoes++) this.ghosts.push({ ...this.cut, side: this.echoes % 2 ? w.swingSide : -w.swingSide, age: 0 });
    for (const q of this.ghosts) q.age += dt;
    this.ghosts = this.ghosts.filter((q) => q.age < GHOST);
    this.lamp = Math.max(0, this.lamp - dt);
    if (this.eject > 0 && (this.eject -= dt) <= 0 && g.weapon === 'rifle') {
      const p = g.player, a = p.a + Math.PI / 2 + rand(-0.35, 0.35), at = this.at(20), v = rand(70, 115);
      this.bit({ kind: 'puff', art: 'casing', x: at.x, y: at.y, vx: Math.cos(a) * v + p.vx, vy: Math.sin(a) * v + p.vy, rot: rand(0, TAU), spin: rand(-22, 22), life: 0.42, c: WHITE, hw: 0.75, z: 30, drag: 2, stays: true }, true);
    }
    for (const path of w.paths) if (!this.seen.has(path)) { this.seen.add(path); this.fly(path); }
    for (const t of this.trails) t.age += dt;
    this.trails = this.trails.filter((t) => t.age < this.lasts(t));
    for (const c of w.clouds) if (Math.random() < dt * 9) { const a = rand(0, TAU), d = c.r * Math.sqrt(Math.random()); this.mote(c.x + Math.cos(a) * d, c.y + Math.sin(a) * d, a + 1.6, rand(6, 24)); }
    for (const q of w.patches) {
      if (!this.burning.some((b) => b.q === q)) this.burning.push({ q, x: q.x, y: q.y, r: q.r });
      if (Math.random() < dt * 5) this.ember(q.x + rand(-q.r, q.r) * 0.7, q.y + rand(-q.r, q.r) * 0.7);
      if (Math.random() < dt * 2.2) this.puff(q.x + rand(-9, 9), q.y - 8, -Math.PI / 2 + rand(-0.4, 0.4), 22, 8, 1.1, SOOT, 0.5);
    }
    // Where pitch has burned out, the ground stays black.
    this.burning = this.burning.filter((b) => { b.r = Math.max(b.r, b.q.r); if (w.patches.includes(b.q)) return true; this.mark('scorch', b.x, b.y, this.seed(b.q) * TAU, b.r / 30); return false; });
    for (const f of g.foes) if (f.burn + f.scorch > 0) {
      const hot = this.heat(f);
      if (Math.random() < dt * 7 * hot) this.ember(f.x + rand(-9, 9), f.y + rand(-9, 5));
      if (Math.random() < dt * 3 * hot) this.puff(f.x, f.y - 12, -Math.PI / 2 + rand(-0.4, 0.4), 26, 8, 0.9, SOOT, 0.5);
    }
    this.tear();
    for (const b of this.bits) {
      const k = Math.max(0, 1 - b.drag * dt);
      b.x += b.vx * dt; b.y += b.vy * dt; b.vx *= k; b.vy *= k; b.rot += b.spin * dt;
      if ((b.life -= dt) <= 0 && b.stays && b.art) this.mark(b.art, b.x, b.y, b.rot, b.hw, 0.8);
    }
    this.bits = this.bits.filter((b) => b.life > 0);
  }
  private ember(x: number, y: number) { this.bit({ kind: 'streak', x, y, vx: rand(-14, 14), vy: rand(-46, -18), hw: 1.7, hh: 1, life: rand(0.5, 1.1), c: EMBER, own: 1, drag: 0.6, layer: 2, z: 60 }); }
  /** Barbs torn out fly back toward the hand that pulled them. */
  private tear() {
    const p = this.g.player, now = new Map<Foe, number>();
    for (const f of this.g.foes) if (f.barbs >= 0.5) now.set(f, f.barbs);
    for (const [f, n] of this.barbs) if (!now.has(f) && this.g.weapon === 'hatchet') {
      const a = Math.atan2(p.y - f.y, p.x - f.x);
      for (let i = 0; i < Math.min(5, n); i++) { const o = a + rand(-0.45, 0.45), v = rand(170, 330); this.bit({ kind: 'puff', art: 'quill', x: f.x, y: f.y, vx: Math.cos(o) * v, vy: Math.sin(o) * v, rot: o + Math.PI, spin: rand(-6, 6), life: rand(0.24, 0.36), c: WHITE, hw: 0.8, z: 34, stays: true }); this.drop(f.x, f.y, o, v); }
    }
    this.barbs = now;
  }

  /** Works out what a new shot did along its way: where it glanced, and what it ended in. */
  private fly(path: Path) {
    const { g } = this, { pts, kind } = path, gun = g.arsenal.gun, n = pts.length;
    const shown = this.fromMuzzle(pts);
    let long = 0;
    for (let i = 0; i + 3 < shown.length; i += 2) long += Math.hypot(shown[i + 2] - shown[i], shown[i + 3] - shown[i + 1]);
    this.trails.push({ kind, pts: shown, age: 0, seed: Math.random(), long });
    if (this.trails.length > 48) this.trails.shift();
    const hard = (x: number, y: number, a: number) => g.arena.ray(x - Math.cos(a) * 3, y - Math.sin(a) * 3, a, 9) < 8.9, hot = kind === 'beam' ? 0.4 : kind === 'bullet' ? 1 : 0.4;
    for (let i = 2; i + 3 < n; i += 2) {
      const a = Math.atan2(pts[i + 1] - pts[i - 1], pts[i] - pts[i - 2]), b = Math.atan2(pts[i + 3] - pts[i + 1], pts[i + 2] - pts[i]);
      if (Math.abs(angleTo(a, b)) > 0.5) for (let k = 0; k < 5 * hot; k++) this.spark(pts[i], pts[i + 1], b + rand(-0.8, 0.8), rand(120, 340), rand(0.08, 0.22), WHITE);
      else if (gun.homing && kind === 'bullet' && i % 6 === 0) this.mote(pts[i], pts[i + 1], b + rand(1, 2) * (Math.random() < 0.5 ? 1 : -1), rand(5, 22));
    }
    const x = pts[n - 2], y = pts[n - 1], a = Math.atan2(y - pts[n - 3], x - pts[n - 4]);
    if (kind === 'beam') { if (Math.random() < 0.5) this.spark(x, y, a + Math.PI + rand(-1.3, 1.3), rand(60, 220), rand(0.12, 0.3)); if (Math.random() < 0.2) this.puff(x, y, -Math.PI / 2, 22, 6, 0.7, SOOT, 0.45); }
    else if (hard(x, y, a)) {
      this.strike(x, y, a, hot);
      if (kind === 'bullet' && this.nails) this.mark('nail', x - Math.cos(a) * 3, y - Math.sin(a) * 3, a, 0.7);
      else if (kind === 'bullet') this.mark('scar', x + Math.cos(a) * 2, y + Math.sin(a) * 2, rand(0, TAU), rand(0.7, 1));
    } else if (kind === 'shard' || kind === 'tooth') this.mark(kind === 'tooth' ? 'tooth' : pick(SHARDS), x, y, a + rand(-0.5, 0.5), 0.75, 0.75);
  }
  /** Shots are worked out from the middle of the player. What is seen of them leaves the end of the barrel and joins that line a little way on. */
  private fromMuzzle(pts: number[]) {
    const p = this.g.player;
    if (Math.hypot(pts[0] - p.x, pts[1] - p.y) > 8) return pts;
    let left = this.muzzle + 26, i = 0;
    for (; i + 3 < pts.length; i += 2) { const l = Math.hypot(pts[i + 2] - pts[i], pts[i + 3] - pts[i + 1]); if (l >= left) break; left -= l; }
    const tip = this.at(this.muzzle);
    // Whatever it hit was closer than that.
    if (i + 3 >= pts.length) { const x = pts[pts.length - 2], y = pts[pts.length - 1]; return Math.hypot(x - p.x, y - p.y) > this.muzzle ? [tip.x, tip.y, x, y] : [x, y]; }
    const a = Math.atan2(pts[i + 3] - pts[i + 1], pts[i + 2] - pts[i]);
    return [tip.x, tip.y, pts[i] + Math.cos(a) * left, pts[i + 1] + Math.sin(a) * left, ...pts.slice(i + 2)];
  }
  /** How long a nail can be seen on its way. It has already landed, so this has to be short. */
  private flight(t: Trail) { return Math.min(0.08, t.long / 3600); }
  private lasts(t: Trail) { return t.kind === 'beam' ? 0.13 : t.kind === 'bullet' ? 0.42 : 0.1 + t.long / 2600; }
  private heat(f: Foe) { return f.scorch > 0 || f.heat > 0.5 ? 1 : 0.45; }

  /** On the ground, under everyone. */
  ground(gfx: Renderer, cam: Spot) {
    for (const q of this.g.arsenal.patches) {
      const s = this.seed(q), k = Math.min(1, q.life * 1.5) * Math.min(1, (3.05 - q.life) * 8 + 0.35);
      place(gfx, s < 0.5 ? 'pitch0' : 'pitch1', q.x - cam.x, q.y - cam.y, s * TAU, 0, { sx: q.r / 25 * (0.55 + 0.45 * k), tall: 0.3 });
    }
  }
  /** Solid things in flight. */
  solids(gfx: Renderer, cam: Spot) {
    for (const b of this.bits) if (b.art) place(gfx, b.art, b.x - cam.x, b.y - cam.y, b.rot, 4 + 14 * Math.sin(Math.PI * Math.min(1, b.life / b.max)), { sx: b.hw });
    if (this.nails) for (const t of this.trails) if (t.kind === 'bullet' && t.age < this.flight(t)) {
      const p = this.along(t.pts, t.long * t.age / this.flight(t));
      place(gfx, 'nail', p.x - cam.x, p.y - cam.y, p.a, 12, { sx: 0.9, tint: [1.4, 1.4, 1.35] });
    }
    for (const t of this.trails) if (t.kind === 'tooth' || t.kind === 'shard') {
      const p = this.along(t.pts, t.long * Math.min(1, t.age / this.lasts(t)));
      place(gfx, t.kind === 'tooth' ? 'tooth' : SHARDS[Math.floor(t.seed * 3)], p.x - cam.x, p.y - cam.y, p.a, 9, { sx: 0.9, tint: [1.3, 1.25, 1.15] });
    }
  }
  private along(pts: number[], d: number) {
    let x = pts[0], y = pts[1], a = 0;
    for (let i = 0; i + 3 < pts.length; i += 2) {
      const l = Math.hypot(pts[i + 2] - pts[i], pts[i + 3] - pts[i + 1]);
      if (l < 0.01) continue;
      a = Math.atan2(pts[i + 3] - pts[i + 1], pts[i + 2] - pts[i]);
      if (d <= l) return { x: pts[i] + Math.cos(a) * d, y: pts[i + 1] + Math.sin(a) * d, a };
      d -= l; x = pts[i + 2]; y = pts[i + 3];
    }
    return { x, y, a };
  }
  /** Lays a ribbon along a stretch of a bent line. */
  private ribbon(air: Air, cam: Spot, pts: number[], from: number, to: number, piece: (at: number) => Omit<Piece, 'x' | 'y' | 'hw' | 'rot' | 'shift'>, kind: AirKind) {
    let run = 0;
    for (let i = 0; i + 3 < pts.length; i += 2) {
      const dx = pts[i + 2] - pts[i], dy = pts[i + 3] - pts[i + 1], l = Math.hypot(dx, dy), s = Math.max(0, from - run), e = Math.min(l, to - run);
      if (l > 0.01 && e - s > 0.3) {
        const n = Math.ceil((e - s) / 90), step = (e - s) / n, rot = Math.atan2(dy, dx);
        for (let k = 0; k < n; k++) { const d = s + step * (k + 0.5); air.add(kind, { ...piece(run + d), x: pts[i] + dx / l * d - cam.x, y: pts[i + 1] + dy / l * d - cam.y, hw: step / 2 + 0.25, rot, shift: run + d }); }
      }
      run += l;
    }
  }

  /** Everything see-through, and the light it gives off. `trail` is where the hatchet's head has just been. */
  draw(air: Air, cam: Spot, lights: Light[], most: number, trail: readonly (Spot & { age: number })[]) {
    const { g } = this, w = g.arsenal, p = g.player, glows: Light[] = [];
    const glow = (x: number, y: number, radius: number, r: number, gr: number, b: number) => {
      // Fires side by side burn as one.
      const near = glows.find((q) => Math.hypot(q.x + cam.x - x, q.y + cam.y - y) < 46);
      if (near) { near.r = Math.min(1.7, Math.max(near.r, r) + 0.06); near.g = Math.min(0.95, Math.max(near.g, gr) + 0.03); near.radius = Math.min(150, Math.max(near.radius, radius) + 5); } else glows.push({ x: x - cam.x, y: y - cam.y, radius, r, g: gr, b });
    };
    this.clouds(air, cam, glow);
    for (const q of w.patches) {
      const s = this.seed(q), fade = Math.min(1, q.life * 1.4), n = w.patches.length > 5 ? 4 : 6;
      for (let i = 0; i < n; i++) {
        // The tallest burn in the middle, with low flames licking round the edge.
        const a = i * 2.4 + s * 20, d = q.r * 0.8 * Math.sqrt(i / n), beat = 0.8 + 0.2 * Math.sin(g.time * (6 + i) + s * 30 + i * 2);
        const x = q.x + Math.cos(a) * d, y = q.y + Math.sin(a) * d;
        // Low round anyone's feet, so the fire never hides who is standing in it.
        const low = g.foes.reduce((k, f) => Math.abs(f.x - x) < 15 && f.y - y < 8 && y - f.y < 26 ? Math.min(k, f.windup > 0 || f.lunge > 0 ? 0.32 : 0.5) : k, 1);
        this.flame(air, x - cam.x, y - cam.y, (17 - i * 1.7) * low * beat * (0.5 + 0.5 * fade), i * 0.17 + s, 1 - fade, 12);
      }
      glow(q.x, q.y, q.r * 3, (0.95 + 0.12 * Math.sin(g.time * 13 + s * 9)) * fade, 0.44 * fade, 0.11 * fade);
    }
    for (const f of g.foes) if (f.burn + f.scorch > 0) {
      const hot = this.heat(f), n = hot > 0.9 ? 3 : 2, calm = f.windup > 0 || f.lunge > 0 ? 0.5 : 1, s = f.trait * 9, fade = Math.min(1, (f.burn + f.scorch) * 3);
      for (let i = 0; i < n; i++) { const a = i * 2.4 + s; this.flame(air, f.x + Math.cos(a) * (8 + i * 2) - cam.x, f.y + Math.sin(a) * (8 + i * 2) - cam.y, (hot > 0.9 ? 11.5 - i * 1.7 : 8 - i * 2) * calm * (0.85 + 0.15 * Math.sin(g.time * 9 + i * 2 + s)), i * 0.23 + s, 1 - fade, 34); }
      glow(f.x, f.y, hot > 0.9 ? 85 : 48, hot * fade, 0.46 * hot * fade, 0.12);
    }
    for (const t of this.trails) this.trail(air, cam, t, glow);
    for (const b of this.bits) if (!b.art) {
      const age = 1 - b.life / b.max, grown = 1 + b.grow * (1 - (1 - age) ** 2), v = Math.hypot(b.vx, b.vy);
      // Sparks and drops stretch with their speed, and shrink to points as they slow.
      if (b.kind === 'streak') air.add('streak', { x: b.x - cam.x, y: b.y - cam.y, hw: Math.max(1.2, Math.min(b.hw * 1.6, v * 0.022)), hh: b.hh, rot: Math.atan2(b.vy, b.vx), c: b.c, alpha: b.alpha * Math.min(1, (1 - age) * 2), own: b.own, z: b.z, layer: b.layer });
      else air.add(b.kind, { x: b.x - cam.x, y: b.y - cam.y, hw: b.hw * grown, hh: b.hh * grown, rot: b.rot, c: b.c, alpha: b.kind === 'shine' ? b.alpha * Math.sin(Math.PI * Math.min(1, 1.1 - age)) : b.alpha, age, own: b.own, z: b.z, seed: b.seed, layer: b.layer });
    }
    if (this.flare.t > 0 && g.weapon === 'rifle') {
      const { a, kick, seed, t } = this.flare, big = 1 + Math.min(5, kick) * 0.12, k = 1 - t / 0.075, n = w.gun.pellets, long = 24 * big * (1 - k * 0.2);
      for (let i = 0; i < n; i++) {
        const o = a + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.13, size = i ? 0.75 : 1, tip = this.at(this.muzzle, o);
        air.add('blast', { x: tip.x + Math.cos(o) * long * size - cam.x, y: tip.y + Math.sin(o) * long * size - cam.y, hw: long * size, hh: 22 * big * size, rot: o, c: WHITE, alpha: 1, own: 1, age: k, seed: seed + i * 0.31, z: 50, layer: 2 });
      }
    }
    if (this.lamp > 0 && g.weapon === 'rifle') { const tip = this.at(this.muzzle - 2), r = 17 + 3 * Math.sin(g.time * 47); air.add('shine', { x: tip.x - cam.x, y: tip.y - cam.y, hw: r, hh: r, c: LAMP, alpha: 0.9, own: 1, z: 60, layer: 2 }); glow(tip.x, tip.y, 120, 1.1, 0.72, 0.32); }
    this.smear(air, p.x - cam.x, p.y - cam.y, trail);
    if (g.weapon === 'hatchet' && w.harvest > 0) {
      // It beats like a heart, faster as it runs out. Gold, because it is the player's own strength.
      const beat = Math.sin(g.time * (w.harvest < 1.2 ? 17 : 8)) ** 2, r = 7 + 2.5 * beat;
      air.add('shine', { x: this.head.x - cam.x, y: this.head.y - cam.y, hw: r, hh: r, c: [1, 0.66, 0.22], alpha: 0.38 + 0.3 * beat, own: 1, z: 60, layer: 2 });
    }
    if (g.weapon === 'hatchet') { this.echo(air, p.x - cam.x, p.y - cam.y); this.sinew(air, cam, trail); }
    for (const q of glows.sort((a, b) => b.r * b.radius - a.r * a.radius).slice(0, GLOWS)) if (lights.length < most) lights.push(q);
  }
  private flame(air: Air, x: number, y: number, size: number, seed: number, age: number, z: number) {
    // Seen from above, flames still lean up the screen, so their feet stay on what is burning.
    const lean = -Math.PI / 2 + 0.22 * Math.sin(this.g.time * 3 + seed * 20);
    air.add('flame', { x: x + Math.cos(lean) * size * 0.75, y: y + Math.sin(lean) * size * 0.75, hw: size * 1.1, hh: size * 0.72, rot: lean, c: [1, 1, 1], alpha: 0.95, own: 1, age: age * 0.6, seed, z, layer: 1 });
  }
  private clouds(air: Air, cam: Spot, glow: (x: number, y: number, radius: number, r: number, g: number, b: number) => void) {
    const { g } = this, { clouds } = g.arsenal;
    // Many clouds together thin out, so whoever stands inside them can still be seen.
    const thin = 1 / (1 + Math.max(0, clouds.length - 3) * 0.09), warn = g.foes.filter((f) => f.windup > 0 || f.lunge > 0);
    for (const c of clouds as Cloud[]) {
      const s = this.seed(c), fade = Math.min(1, c.life * 1.4), n = clouds.length > 7 ? 5 : 8;
      for (let i = 0; i < n; i++) {
        const a = i * 2.4 + s * 9 + g.time * (0.16 + (i % 3) * 0.09) * (i % 2 ? 1 : -1), size = c.r * (0.56 + 0.07 * Math.sin(g.time * 1.3 + i * 1.7)), d = (c.r - size * 0.72) * Math.sqrt((i + 0.4) / n) * 1.12, x = c.x + Math.cos(a) * d, y = c.y + Math.sin(a) * d;
        const clear = warn.some((f) => Math.hypot(f.x - x, f.y - y) < size + 14) ? 0.35 : 1;
        air.add('puff', { x: x - cam.x, y: y - cam.y, hw: size, hh: size, c: i % 3 ? SPORE : [0.23, 0.19, 0.09], alpha: 0.62 * thin * clear, age: 0.55 * (1 - fade), own: 0.12, seed: s + i * 0.13, z: 34, layer: 0 });
      }
      glow(c.x, c.y, c.r * 1.7, 0.15 * fade, 0.19 * fade, 0.07 * fade);
    }
  }
  private trail(air: Air, cam: Spot, t: Trail, glow: (x: number, y: number, radius: number, r: number, g: number, b: number) => void) {
    const { kind, pts, age, seed, long } = t, { gun } = this.g.arsenal;
    if (kind === 'beam') {
      const k = Math.max(0, 1 - age / 0.13), half = Math.min(9, 6.5 + gun.add * 0.35);
      this.ribbon(air, cam, pts, 0, long, () => ({ hh: half, c: LAMP, alpha: 0.35 + 0.65 * k, own: 1, seed, z: 40, layer: 2 }), 'beam');
      const n = pts.length, x = pts[n - 2], y = pts[n - 1];
      air.add('shine', { x: pts[0] - cam.x, y: pts[1] - cam.y, hw: 11, hh: 11, c: LAMP, alpha: 0.7 * k, own: 1, z: 60, layer: 2 });
      air.add('shine', { x: x - cam.x, y: y - cam.y, hw: 15, hh: 15, c: LAMP, alpha: 0.75 * k, own: 1, z: 60, layer: 2 });
      glow(x, y, 100, 1.35 * k, 0.88 * k, 0.4 * k);
      return;
    }
    if (kind === 'bullet') {
      // The shot itself is only there for an instant. What stays is the smoke it drew behind it.
      if (age < 0.06 && !this.nails) this.ribbon(air, cam, pts, Math.max(0, long * (age / 0.06 - 0.45)), long, (d) => ({ hh: 5, c: WHITE, alpha: (1 - age / 0.06) * (0.35 + 0.65 * d / long), own: 1, seed, z: 40, layer: 2 }), 'beam');
      const old = age / 0.42;
      this.ribbon(air, cam, pts, 0, long, () => ({ hh: this.nails ? 1.2 + 2 * old : 2 + 5 * old, c: gun.homing ? [0.62, 0.72, 0.45] : POWDER, alpha: this.nails ? 0.5 : 0.85, age: old, own: 0.06, seed, z: 38, layer: 0 }), 'wisp');
      return;
    }
    // Teeth and bone trail a thread of spit and blood.
    const d = long * Math.min(1, age / this.lasts(t));
    this.ribbon(air, cam, pts, Math.max(0, d - 34), d, () => ({ hh: 1.6, c: kind === 'tooth' ? [0.55, 0.42, 0.36] : GORE, alpha: 0.75, own: 0.1, seed, z: 32, layer: 1 }), 'wisp');
  }
  /** The edge of an echoed cut runs through exactly the ground it covers, dimmer than the blade that made it. */
  private echo(air: Air, x: number, y: number) {
    const { bladeGear, reach } = this.g.arsenal;
    for (const { a, round, side, age } of this.ghosts) {
      const wide = round ? TAU : bladeGear.arc * 2, n = Math.ceil(wide / 0.17), step = wide / n, head = age / GHOST * 1.7;
      for (let i = 0; i < n; i++) {
        // Each part shows as the edge reaches it, then dies away behind it.
        const past = (k: number) => (head - k / n) * 1.5, from = past(i + 1), to = past(i);
        if (to <= 0 || from >= 1) continue;
        const o = a + side * (step * (i + 0.5) - wide / 2), f = Math.max(0, from), t = Math.max(0, to);
        air.add('smear', { x: x + Math.cos(o) * (reach - 6), y: y + Math.sin(o) * (reach - 6), hw: step * reach / 2 + 0.6, hh: 7, rot: o - Math.PI / 2, c: [0.72, 0.62, 0.58], alpha: 0.7, own: 0.3, age: side > 0 ? f : t, shift: side > 0 ? t : f, z: 44, seed: 0.7, layer: 1 });
      }
    }
  }
  /** A wet cord from the hook to whoever it has caught, while the swing drags them. */
  private sinew(air: Air, cam: Spot, trail: readonly Spot[]) {
    const { g } = this, p = g.player, last = trail[trail.length - 1];
    if (!last) return;
    const from = { x: p.x + last.x, y: p.y + last.y };
    let strands = 0;
    for (const f of g.foes) if (f.hooked > 0.72 && Math.hypot(f.x - p.x, f.y - p.y) > 40 && strands++ < 4) {
      const k = (f.hooked - 0.72) / 0.28, dx = f.x - from.x, dy = f.y - from.y, l = Math.hypot(dx, dy) || 1, sag = 7 * (1 - k) * (f.trait > 0.5 ? 1 : -1);
      const pts = [from.x, from.y, from.x + dx * 0.33 - dy / l * sag, from.y + dy * 0.33 + dx / l * sag, from.x + dx * 0.66 - dy / l * sag, from.y + dy * 0.66 + dx / l * sag, f.x, f.y];
      this.ribbon(air, cam, pts, 0, 999, () => ({ hh: 0.95, c: [0.36, 0.15, 0.12], alpha: 0.9, own: 0.12, seed: f.trait, z: 40, layer: 1 }), 'cord');
    }
  }
  /** A blade in motion always leaves a visible edge, even outside the flashlight. It follows exactly where the head has been. */
  private smear(air: Air, x: number, y: number, trail: readonly (Spot & { age: number })[]) {
    for (let i = 0; i + 1 < trail.length; i++) {
      const q = trail[i], r = trail[i + 1], a0 = Math.atan2(q.y, q.x), sweep = angleTo(a0, Math.atan2(r.y, r.x)), r0 = Math.hypot(q.x, q.y), grow = Math.hypot(r.x, r.y) - r0, n = Math.max(1, Math.ceil(Math.abs(sweep) / 0.16)), side = sweep < 0 ? -1 : 1;
      for (let j = 0; j < n; j++) {
        const a = a0 + sweep * (j + 0.5) / n, d = r0 + grow * (j + 0.5) / n, deep = this.heavy > 0 ? 15 : this.weight > 0 ? 13 : 8;
        const old = (k: number) => (q.age + (r.age - q.age) * k) / 0.075;
        // A strip runs against the clock, so its front end is on the left when the swing goes the other way.
        const from = old(j / n), to = old((j + 1) / n);
        air.add('smear', { x: x + Math.cos(a) * (d + 4 - deep), y: y + Math.sin(a) * (d + 4 - deep), hw: Math.abs(sweep) * (d + 4) / n / 2 + 0.6, hh: deep, rot: a - Math.PI / 2, c: this.heavy > 0 ? [1.1, 0.82, 0.42] : STEEL, alpha: 0.95, own: this.heavy > 0 ? 0.75 : 0.42, age: side > 0 ? to : from, shift: side > 0 ? from : to, z: 44, seed: 0.3, layer: 1 });
      }
    }
  }
}
