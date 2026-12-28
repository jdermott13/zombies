import type { Rng } from '../core/math';
import type { StationId } from '../game/shop';
import { FRONTED, blockDistance } from './world';
import type { Block, Decor, Lamp, Paint, Pt } from './world';

export type Side = 'n' | 's' | 'e' | 'w';
type Doorway = [side: Side, at: number, wide: number, shut?: 'shut'];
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
  /** What things here are made of: for each kind, and for `floor`, what it is drawn as instead. */
  looks: Record<string, string> = {};
  /** Draws the floor above, round the same middle. */
  above?: (p: Plan) => void;
  /** Doorways: the middle of each, how wide, and which way is indoors. */
  private doors: { x: number; y: number; wide: number; into: Side }[] = [];
  constructor(readonly rng: Rng, /** Clear ground left around everything. */ public margin = 78) {}

  box(kind: string, x: number, y: number, hw: number, hh: number, a = 0, more: Partial<Block> = {}) { this.blocks.push({ kind, x, y, r: 0, hw, hh, a, ...more }); return this; }
  round(kind: string, x: number, y: number, r: number, more: Partial<Block> = {}) { this.blocks.push({ kind, x, y, r, hw: 0, hh: 0, ...more }); return this; }
  /** A log or trunk lying on the ground. */
  log(kind: string, x: number, y: number, half: number, r: number, a = 0, more: Partial<Block> = {}) { this.blocks.push({ kind, x, y, r, hw: half, hh: 0, a, ...more }); return this; }
  wall(x1: number, y1: number, x2: number, y2: number, kind = 'wall', thick = 6, more: Partial<Block> = {}) {
    return this.box(kind, (x1 + x2) / 2, (y1 + y2) / 2, Math.hypot(x2 - x1, y2 - y1) / 2 + thick * 0.5, thick, Math.atan2(y2 - y1, x2 - x1), more);
  }
  /** Four walls around a centre, with doorways: a side, how far along it from its middle, and how wide. One marked shut has a whole door in it, and blocks the way. */
  room(x: number, y: number, w: number, h: number, doors: Doorway[], kind = 'wall', floor: Rgb | null = BOARDS) {
    const hw = w / 2, hh = h / 2, more = kind === 'fence' ? { low: true } : {};
    for (const side of ['n', 's', 'e', 'w'] as const) {
      const flat = side === 'n' || side === 's', half = flat ? hw : hh, o = side === 'n' ? -hh : side === 's' ? hh : side === 'e' ? hw : -hw;
      let from = -half;
      const run = (a: number, b: number) => { if (b - a > 8) flat ? this.wall(x + a, y + o, x + b, y + o, kind, 6, more) : this.wall(x + o, y + a, x + o, y + b, kind, 6, more); };
      for (const [, at, wide, shut] of doors.filter((d) => d[0] === side).sort((a, b) => a[1] - b[1])) {
        run(from, at - wide / 2); from = at + wide / 2;
        if (shut) this.box('doorShut', x + (flat ? at : o), y + (flat ? o : at), wide / 2, 7, flat ? 0 : Math.PI / 2);
        else if (kind === 'wall') this.door(x + (flat ? at : o), y + (flat ? o : at), wide, ({ n: 's', s: 'n', e: 'w', w: 'e' } as const)[side]);
      }
      run(from, half);
    }
    const n = this.paint.length;
    if (floor) this.floor(x, y, w, h, floor);
    return kind === 'wall' ? this.roofed(n) : this;
  }
  /** A doorway in a wall. What is left of its door is worked out once everything else is in place. */
  door(x: number, y: number, wide: number, into: Side) {
    // Two rooms sharing a doorway share its door.
    if (!this.doors.some((d) => Math.hypot(d.x - x, d.y - y) < 30)) this.doors.push({ x, y, wide, into });
    return this;
  }
  /**
   * Leaves every doorway with a broken door: knocked flat, hanging off one hinge, or snapped with a stub still on
   * its post. Wide openings had a pair. A door never narrows the way through.
   */
  finish() {
    const { rng } = this, solid = [...this.blocks], doors = this.doors.splice(0);
    for (const d of doors) {
      const [ix, iy] = ({ n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] } as const)[d.into], ax = Math.abs(iy), ay = Math.abs(ix), wall = Math.atan2(ay, ax);
      this.dress('sill', d.x, d.y, d.wide / 2 * 1.07, wall);
      const pair = d.wide > 105, leaf = pair ? d.wide / 2 : d.wide, first = rng.chance(0.5) ? 1 : -1;
      for (const end of pair ? [first, -first] : [first]) {
        const hx = d.x + ax * end * d.wide / 2, hy = d.y + ay * end * d.wide / 2;
        const crowd = (side: number) => this.spots.some((o) => Math.hypot(o.x - hx - ix * side * 20, o.y - hy - iy * side * 20) < 70), way = rng.chance(0.7) !== crowd(1) ? 1 : -1;
        const hung = () => {
          for (const side of [way, -way]) {
            // Swung right back, almost against the wall beside it.
            const off = rng.range(0.3, 0.6), dx = ax * end * Math.cos(off) + ix * side * Math.sin(off), dy = ay * end * Math.cos(off) + iy * side * Math.sin(off);
            const b: Block = { kind: 'door', x: hx + dx * leaf / 2, y: hy + dy * leaf / 2, r: 0, hw: leaf / 2, hh: 7, a: Math.atan2(dy, dx) }, tip = { x: hx + dx * leaf, y: hy + dy * leaf };
            const clear = [0.3, 0.6, 1].every((t) => solid.every((o) => o.kind === 'wall' || blockDistance(o, hx + dx * leaf * t, hy + dy * leaf * t) > 52))
              && solid.every((o) => o.kind !== 'wall' || blockDistance(o, tip.x, tip.y) > 8) && doors.every((o) => o === d || Math.hypot(o.x - tip.x, o.y - tip.y) > o.wide / 2 + 34)
              && this.spots.every((o) => Math.hypot(o.x - b.x, o.y - b.y) > leaf / 2 + 74);
            if (clear) { this.blocks.push(b); return true; }
          }
          return false;
        };
        const flat = () => {
          for (const side of [way, -way]) for (const far of [62, 78]) {
            const slip = rng.range(-10, 10), q = { x: d.x + (pair ? ax * end * leaf / 2 : 0) + ix * side * far + ax * slip, y: d.y + (pair ? ay * end * leaf / 2 : 0) + iy * side * far + ay * slip };
            if (solid.some((o) => blockDistance(o, q.x, q.y) < 36) || this.spots.some((o) => Math.hypot(o.x - q.x, o.y - q.y) < 86)) continue;
            this.dress(rng.chance(0.5) ? 'doorDown' : 'doorSplit', q.x, q.y, 54, Math.atan2(iy * side, ix * side) + rng.range(-0.5, 0.5) + (rng.chance(0.5) ? Math.PI : 0));
            return true;
          }
          return false;
        };
        const roll = rng.next();
        if (roll < 0.4 ? flat() || hung() : roll < 0.78 && (hung() || flat())) continue;
        const l = Math.min(24, leaf * 0.32), lean = rng.range(0.9, 1.3), dx = ax * end * Math.cos(lean) + ix * way * Math.sin(lean), dy = ay * end * Math.cos(lean) + iy * way * Math.sin(lean);
        this.box('doorStub', hx + dx * l / 2, hy + dy * l / 2, l / 2 + 2, 6, Math.atan2(dy, dx));
        this.dress('shards', d.x + ix * way * 44 + ax * rng.range(-14, 14), d.y + iy * way * 44 + ay * rng.range(-14, 14), 34, rng.range(0, 6.2));
      }
    }
    return this;
  }
  /** Boards laid along the longer side, each a slightly different shade. */
  floor(x: number, y: number, w: number, h: number, c: Rgb = BOARDS, a = 0, closed?: boolean) {
    const n = Math.max(1, Math.round(h / 13)), cos = Math.cos(a), sin = Math.sin(a);
    for (let i = 0; i < n; i++) {
      const o = (i + 0.5) / n * h - h / 2, k = this.rng.range(0.8, 1.15), trim = this.rng.range(0, 5);
      this.paint.push({ x: x - sin * o, y: y + cos * o, hw: w / 2 - trim, hh: h / n / 2 - 0.8, a, c: [c[0] * k, c[1] * k, c[2] * k], boards: true, closed });
    }
    return this;
  }
  /** Puts a roof over the floors laid so far, or over those since the nth board. */
  roofed(from = 0) { for (const f of this.paint.slice(from)) f.roof = true; return this; }
  /** Moves everything so far, to put a lopsided place back in the middle of its ground. */
  shift(dx: number, dy: number) {
    for (const list of [this.blocks, this.paint, this.lamps, this.decor, this.clearings, this.spots, this.doors]) for (const o of list) { o.x += dx; o.y += dy; }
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
      if (at.some((p) => Math.hypot(p.x - x, p.y - y) < apart) || this.spots.some((p) => Math.hypot(p.x - x, p.y - y) < 100) || !free(x, y)) continue;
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
      if (b.wild) continue;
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
    const turned = <T extends Pt & { a?: number }>(o: T): T => ({ ...at(o), a: a + (o.a ?? 0) * m + (flip && FRONTED.has((o as { kind?: string }).kind ?? '') ? Math.PI : 0) });
    const worn = <T extends { look?: string }>(o: T, kind: string): T => { const look = o.look ?? this.looks[kind]; return look ? { ...o, look } : o; };
    return { blocks: this.blocks.map((b) => worn(turned(b), b.kind)), paint: this.paint.map((f) => worn(turned(f), 'floor')), lamps: this.lamps.map(at), decor: this.decor.map(turned), clearings: this.clearings.map(at), spots: this.spots.map(turned) };
  }
}
