import { Rng, TAU, clamp } from '../core/math';
import type { Station, StationId } from './shop';

export interface Block { kind: 'tree' | 'logs' | StationId; x: number; y: number; r: number; hw: number; hh: number }
export const CELL = 20;
const FAR = 0xffff;

/** Solid scenery plus path-finding. A test clearing for now; the map generator will produce these later. */
export class Arena {
  readonly w = 1600;
  readonly h = 1000;
  readonly blocks: Block[] = [];
  readonly stations: Station[] = [];
  readonly cols = this.w / CELL;
  readonly rows = this.h / CELL;
  private solid = new Uint8Array(this.cols * this.rows);
  private dist = new Uint16Array(this.cols * this.rows).fill(FAR);
  private queue = new Int32Array(this.cols * this.rows);

  constructor(rng: Rng) {
    const first = rng.range(0, TAU);
    (['bench', 'grindstone', 'locker', 'aid'] as const).forEach((id, i) => {
      const a = first + i * TAU / 4 + rng.range(-0.3, 0.3), d = rng.range(200, 290), x = this.w / 2 + Math.cos(a) * d, y = this.h / 2 + Math.sin(a) * d;
      this.stations.push({ id, x, y });
      this.blocks.push({ kind: id, x, y, r: 0, hw: id === 'bench' ? 34 : id === 'locker' ? 30 : 18, hh: id === 'grindstone' ? 18 : 13 });
    });
    for (let tries = 0; this.blocks.length < 34 && tries < 3000; tries++) {
      const tree = this.blocks.length > 11, r = tree ? rng.range(14, 24) : 0;
      const hw = tree ? r : rng.range(45, 85), hh = tree ? r : 16;
      const x = rng.range(70, this.w - 70), y = rng.range(70, this.h - 70);
      const room = Math.hypot(x - this.w / 2, y - this.h / 2) > 140 + hw
        && this.blocks.every((b) => Math.abs(x - b.x) > hw + b.hw + 44 || Math.abs(y - b.y) > hh + b.hh + 44);
      if (room) this.blocks.push({ kind: tree ? 'tree' : 'logs', x, y, r, hw, hh });
    }
    for (let i = 0; i < this.solid.length; i++) {
      const p = { x: (i % this.cols + 0.5) * CELL, y: (Math.floor(i / this.cols) + 0.5) * CELL }, q = { ...p };
      this.push(q, 11);
      if (Math.hypot(p.x - q.x, p.y - q.y) > 2) this.solid[i] = 1;
    }
  }

  /** Moves a round body out of anything solid. */
  push(o: { x: number; y: number }, r: number) {
    for (const b of this.blocks) {
      const tree = b.kind === 'tree';
      const nx = tree ? b.x : clamp(o.x, b.x - b.hw, b.x + b.hw), ny = tree ? b.y : clamp(o.y, b.y - b.hh, b.y + b.hh);
      const dx = o.x - nx, dy = o.y - ny, d = Math.hypot(dx, dy), min = r + b.r;
      if (d >= min) continue;
      if (d > 0.001) { o.x = nx + dx / d * min; o.y = ny + dy / d * min; }
      else o.y = b.y + (o.y < b.y ? -1 : 1) * (b.hh + r);
    }
    o.x = clamp(o.x, r, this.w - r);
    o.y = clamp(o.y, r, this.h - r);
  }

  /** Distance along a ray to the first solid thing, up to max. */
  ray(x: number, y: number, a: number, max: number) {
    const ux = Math.cos(a), uy = Math.sin(a);
    let best = Math.min(max, ux > 0 ? (this.w - x) / ux : ux < 0 ? -x / ux : max, uy > 0 ? (this.h - y) / uy : uy < 0 ? -y / uy : max);
    for (const b of this.blocks) {
      const dx = b.x - x, dy = b.y - y;
      if (b.kind === 'tree') {
        const t = dx * ux + dy * uy, side = dx * uy - dy * ux;
        if (t > 0 && Math.abs(side) < b.r) best = Math.min(best, Math.max(0, t - Math.sqrt(b.r * b.r - side * side)));
      } else {
        const x1 = (dx - b.hw) / ux, x2 = (dx + b.hw) / ux, y1 = (dy - b.hh) / uy, y2 = (dy + b.hh) / uy;
        const near = Math.max(Math.min(x1, x2), Math.min(y1, y2)), far = Math.min(Math.max(x1, x2), Math.max(y1, y2));
        if (near <= far && far > 0) best = Math.min(best, Math.max(0, near));
      }
    }
    return best;
  }
  /** Which way the nearest solid surface faces, for bouncing off it. */
  normal(x: number, y: number) {
    let best = Infinity, nx = 0, ny = 0;
    const take = (d: number, ax: number, ay: number) => { if (d < best) { best = d; nx = ax; ny = ay; } };
    take(x, 1, 0); take(this.w - x, -1, 0); take(y, 0, 1); take(this.h - y, 0, -1);
    for (const b of this.blocks) {
      const dx = x - b.x, dy = y - b.y;
      if (b.kind === 'tree') { const d = Math.hypot(dx, dy) || 1; take(Math.abs(d - b.r), dx / d, dy / d); continue; }
      const ox = Math.abs(dx) - b.hw, oy = Math.abs(dy) - b.hh;
      if (ox > oy) take(Math.hypot(Math.max(0, ox), Math.max(0, oy)) + (ox < 0 ? -ox : 0), Math.sign(dx) || 1, 0);
      else take(Math.hypot(Math.max(0, ox), Math.max(0, oy)) + (oy < 0 ? -oy : 0), 0, Math.sign(dy) || 1);
    }
    return { x: nx, y: ny };
  }
  clear(x: number, y: number, tx: number, ty: number) {
    const d = Math.hypot(tx - x, ty - y);
    return this.ray(x, y, Math.atan2(ty - y, tx - x), d) >= d;
  }

  private cell(x: number, y: number) {
    return clamp(Math.floor(y / CELL), 0, this.rows - 1) * this.cols + clamp(Math.floor(x / CELL), 0, this.cols - 1);
  }
  /** Floods outward from the target so every infected can follow the same field to it. */
  flood(x: number, y: number) {
    const { dist, queue, cols, rows, solid } = this;
    dist.fill(FAR);
    let head = 0, tail = 0;
    const start = this.cell(x, y);
    dist[start] = 0;
    queue[tail++] = start;
    while (head < tail) {
      const c = queue[head++], cx = c % cols, d = dist[c] + 1;
      const visit = (n: number) => { if (!solid[n] && dist[n] > d) { dist[n] = d; queue[tail++] = n; } };
      if (cx > 0) visit(c - 1);
      if (cx < cols - 1) visit(c + 1);
      if (c >= cols) visit(c - cols);
      if (c < cols * (rows - 1)) visit(c + cols);
    }
  }
  reachable(x: number, y: number) { return this.dist[this.cell(x, y)] !== FAR; }
  /** Direction to walk from here to reach the flooded target. */
  heading(x: number, y: number) {
    const cx = clamp(Math.floor(x / CELL), 0, this.cols - 1), cy = clamp(Math.floor(y / CELL), 0, this.rows - 1);
    let best = FAR, a = 0;
    for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
      const nx = cx + ox, ny = cy + oy;
      if ((!ox && !oy) || nx < 0 || ny < 0 || nx >= this.cols || ny >= this.rows) continue;
      // Never cut a corner diagonally through something solid.
      if (ox && oy && (this.solid[cy * this.cols + nx] || this.solid[ny * this.cols + cx])) continue;
      const d = this.dist[ny * this.cols + nx];
      if (d < best) { best = d; a = Math.atan2((ny + 0.5) * CELL - y, (nx + 0.5) * CELL - x); }
    }
    return a;
  }
}
