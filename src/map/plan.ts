import type { Rng } from '../core/math';
import type { StationId } from '../game/shop';
import type { Block, Decor, Lamp, Paint, Pt } from './world';

export type Side = 'n' | 's' | 'e' | 'w';
type Rgb = readonly [number, number, number];
const BOARDS: Rgb = [0.2, 0.15, 0.1];

/**
 * A hand-made place, drawn around its own centre. `+y` is its front, the side the generator turns toward
 * the road or the water. The ground around it is cleared to fit whatever is in it.
 */
export class Plan {
  blocks: Block[] = [];
  paint: Paint[] = [];
  lamps: Lamp[] = [];
  decor: Decor[] = [];
  /** Extra open ground, as circles. */
  clearings: { x: number; y: number; r: number }[] = [];
  /** Where a station could stand, and which way it faces. */
  spots: (Pt & { a: number; only?: StationId })[] = [];
  constructor(readonly rng: Rng, /** Clear ground left around everything. */ public margin = 78) {}

  box(kind: string, x: number, y: number, hw: number, hh: number, a = 0, more: Partial<Block> = {}) { this.blocks.push({ kind, x, y, r: 0, hw, hh, a, ...more }); return this; }
  round(kind: string, x: number, y: number, r: number, more: Partial<Block> = {}) { this.blocks.push({ kind, x, y, r, hw: 0, hh: 0, ...more }); return this; }
  /** A log or trunk lying on the ground. */
  log(kind: string, x: number, y: number, half: number, r: number, a = 0, more: Partial<Block> = {}) { this.blocks.push({ kind, x, y, r, hw: half, hh: 0, a, ...more }); return this; }
  wall(x1: number, y1: number, x2: number, y2: number, kind = 'wall', thick = 6, more: Partial<Block> = {}) {
    return this.box(kind, (x1 + x2) / 2, (y1 + y2) / 2, Math.hypot(x2 - x1, y2 - y1) / 2 + thick * 0.5, thick, Math.atan2(y2 - y1, x2 - x1), more);
  }
  /** Four walls around a centre, with doorways: a side, how far along it from its middle, and how wide. */
  room(x: number, y: number, w: number, h: number, doors: [Side, number, number][], kind = 'wall', floor: Rgb | null = BOARDS) {
    const hw = w / 2, hh = h / 2;
    for (const side of ['n', 's', 'e', 'w'] as const) {
      const flat = side === 'n' || side === 's', half = flat ? hw : hh, o = side === 'n' ? -hh : side === 's' ? hh : side === 'e' ? hw : -hw;
      let from = -half;
      const run = (a: number, b: number) => { if (b - a > 8) flat ? this.wall(x + a, y + o, x + b, y + o, kind) : this.wall(x + o, y + a, x + o, y + b, kind); };
      for (const [, at, wide] of doors.filter((d) => d[0] === side).sort((a, b) => a[1] - b[1])) { run(from, at - wide / 2); from = at + wide / 2; }
      run(from, half);
    }
    if (floor) this.floor(x, y, w, h, floor);
    return this;
  }
  /** Boards laid along the longer side, each a slightly different shade. */
  floor(x: number, y: number, w: number, h: number, c: Rgb = BOARDS, a = 0) {
    const n = Math.max(1, Math.round(h / 13)), cos = Math.cos(a), sin = Math.sin(a);
    for (let i = 0; i < n; i++) {
      const o = (i + 0.5) / n * h - h / 2, k = this.rng.range(0.8, 1.15), trim = this.rng.range(0, 5);
      this.paint.push({ x: x - sin * o, y: y + cos * o, hw: w / 2 - trim, hh: h / n / 2 - 0.8, a, c: [c[0] * k, c[1] * k, c[2] * k], boards: true });
    }
    return this;
  }
  lamp(x: number, y: number, radius = 210, c: Rgb = [0.95, 0.62, 0.3], sweep?: number) { this.lamps.push({ x, y, radius, r: c[0], g: c[1], b: c[2], sweep }); return this; }
  spot(x: number, y: number, a = 0, only?: StationId) { this.spots.push({ x, y, a, only }); return this; }
  open(x: number, y: number, r: number) { this.clearings.push({ x, y, r }); return this; }
  dress(kind: string, x: number, y: number, r: number, a = 0) { this.decor.push({ kind, x, y, r, a }); return this; }
  /** Scatters round things apart from each other and from what is already here. */
  scatter(n: number, w: number, h: number, apart: number, put: (x: number, y: number) => void, free: (x: number, y: number) => boolean = () => true) {
    const at: Pt[] = [];
    for (let i = 0; i < n * 30 && at.length < n; i++) {
      const q = this.rng.range(0, 6.283), d = Math.sqrt(this.rng.next()), x = Math.cos(q) * d * w, y = Math.sin(q) * d * h;
      if (at.some((p) => Math.hypot(p.x - x, p.y - y) < apart) || !free(x, y)) continue;
      if (this.blocks.some((b) => Math.abs(b.x - x) < b.hw + b.r + apart * 0.6 && Math.abs(b.y - y) < b.hh + b.r + apart * 0.6)) continue;
      at.push({ x, y });
      put(x, y);
    }
    return this;
  }

  /** How far it spreads either way, including the cleared ground. */
  get size() {
    let rx = 0, ry = 0;
    for (const b of this.blocks) {
      const c = Math.abs(Math.cos(b.a ?? 0)), s = Math.abs(Math.sin(b.a ?? 0));
      rx = Math.max(rx, Math.abs(b.x) + b.hw * c + b.hh * s + b.r + this.margin);
      ry = Math.max(ry, Math.abs(b.y) + b.hw * s + b.hh * c + b.r + this.margin);
    }
    for (const o of this.clearings) { rx = Math.max(rx, Math.abs(o.x) + o.r); ry = Math.max(ry, Math.abs(o.y) + o.r); }
    return { rx, ry };
  }
  /** Moves the whole place into the world: mirrored if asked, turned, then shifted. */
  placed(x: number, y: number, a: number, flip: boolean) {
    const c = Math.cos(a), s = Math.sin(a), m = flip ? -1 : 1;
    const at = <T extends Pt>(o: T): T => ({ ...o, x: x + o.x * m * c - o.y * s, y: y + o.x * m * s + o.y * c });
    const turned = <T extends Pt & { a?: number }>(o: T): T => ({ ...at(o), a: a + (o.a ?? 0) * m });
    return { blocks: this.blocks.map(turned), paint: this.paint.map(turned), lamps: this.lamps.map(at), decor: this.decor.map(turned), clearings: this.clearings.map(at), spots: this.spots.map(turned) };
  }
}
