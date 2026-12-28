import { clamp } from '../core/math';
import { FIELD, FORD, SURGE, blockDistance, loftAt, type Block, type Gate, type WorldMap } from './world';

export const CELL = 20;
const FAR = 0xffff;
const BUCKET = 160;
/** What it costs an infected to cross a cell, in steps. Trails are quickest, so that is mostly how they come. */
const OPEN = 1, WADE = 2, PUSH = 3, BOARDED = 9, STEPS = 10;
/** Wading slows everyone. Undergrowth slows infected, and the player can't enter it. */
const WADING = 0.62, PUSHING = 0.6;
/** How fast the player gets out when high water has closed over where he stood. */
const CAUGHT = 0.5;

/** A map in play: what is solid, what can be seen past, and the way to the player. */
export class Arena {
  readonly w: number;
  readonly h: number;
  readonly cols: number;
  readonly rows: number;
  private readonly bw: number;
  private buckets: Block[][] = [];
  private spin = new Map<Block, [number, number]>();
  /** 0 is solid; anything else is the cost of crossing. */
  private cost: Uint8Array;
  private dist: Uint16Array;
  private queues: Int32Array[];
  /** From 0 to 1, how high a flood stands. */
  private level = 0;
  private rising = false;
  /** Whether loose logs are up and can be walked on. */
  private afloat = false;
  /** From 0 to 1. Above 0 the river can't be relied on to be deep water. */
  ebb = 0;

  constructor(readonly map: WorldMap) {
    this.w = map.w;
    this.h = map.h;
    this.cols = Math.ceil(map.w / CELL);
    this.rows = Math.ceil(map.h / CELL);
    this.bw = Math.ceil(map.w / BUCKET);
    const n = this.cols * this.rows;
    this.cost = new Uint8Array(n);
    this.dist = new Uint16Array(n).fill(FAR);
    this.queues = Array.from({ length: STEPS }, () => new Int32Array(n * 2));
    this.index();
    this.climbs();
  }
  get blocks(): readonly Block[] { return this.map.blocks; }
  get stations() { return this.map.stations; }
  get gates(): readonly Gate[] { return this.map.gates; }
  /** Replaces everything solid. */
  setBlocks(blocks: Block[]) { this.map.blocks = blocks; this.index(); }
  open(gate: Gate) {
    this.map.gates.splice(this.map.gates.indexOf(gate), 1);
    this.setBlocks(this.map.blocks.filter((b) => b.gate !== gate));
  }

  private index() {
    this.buckets = Array.from({ length: this.bw * Math.ceil(this.h / BUCKET) }, () => []);
    this.spin.clear();
    for (const b of this.map.blocks) { this.spin.set(b, [Math.cos(b.a ?? 0), Math.sin(b.a ?? 0)]); for (const at of this.within(b)) at.push(b); }
    this.chart();
  }
  /** The buckets a block is found in. */
  private within(b: Block) {
    const r = Math.hypot(b.hw, b.hh) + b.r + 26, out: Block[][] = [];
    for (let y = Math.max(0, Math.floor((b.y - r) / BUCKET)); y <= Math.min(Math.ceil(this.h / BUCKET) - 1, Math.floor((b.y + r) / BUCKET)); y++)
      for (let x = Math.max(0, Math.floor((b.x - r) / BUCKET)); x <= Math.min(this.bw - 1, Math.floor((b.x + r) / BUCKET)); x++) out.push(this.buckets[y * this.bw + x]);
    return out;
  }
  /** Works out again only the cells one block can touch. */
  private chartBy(b: Block) {
    const r = Math.hypot(b.hw, b.hh) + b.r + CELL, cells: number[] = [];
    for (let y = Math.max(0, Math.floor((b.y - r) / CELL)); y <= Math.min(this.rows - 1, (b.y + r) / CELL); y++) for (let x = Math.max(0, Math.floor((b.x - r) / CELL)); x <= Math.min(this.cols - 1, (b.x + r) / CELL); x++) cells.push(y * this.cols + x);
    this.chart(cells);
  }
  /** Adds or takes away one solid thing, without going over the whole map. */
  raise(b: Block) {
    if (this.spin.has(b)) return;
    this.map.blocks.push(b);
    this.spin.set(b, [Math.cos(b.a ?? 0), Math.sin(b.a ?? 0)]);
    for (const at of this.within(b)) at.push(b);
    this.chartBy(b);
  }
  drop(b: Block) {
    if (!this.spin.delete(b)) return;
    this.map.blocks.splice(this.map.blocks.indexOf(b), 1);
    for (const at of this.within(b)) at.splice(at.indexOf(b), 1);
    this.chartBy(b);
  }
  /** Stairs: from each cell of a flight to the same spot on its other floor, and which way to walk to get there. */
  private links = new Map<number, { to: number; a: number }>();
  private climbs() {
    const { over } = this.map;
    if (!over) return;
    for (const s of over.stairs) {
      const { dx, dy } = over.floors[s.loft], c = Math.cos(s.a), n = Math.sin(s.a);
      for (let y = Math.floor((s.y - 60) / CELL); y <= (s.y + 60) / CELL; y++) for (let x = Math.floor((s.x - 60) / CELL); x <= (s.x + 60) / CELL; x++) {
        const px = (x + 0.5) * CELL - s.x, py = (y + 0.5) * CELL - s.y;
        if (Math.abs(px * c + py * n) > 40 || Math.abs(py * c - px * n) > 24) continue;
        const from = y * this.cols + x, to = from + dy / CELL * this.cols + dx / CELL;
        this.links.set(from, { to, a: s.a });
        this.links.set(to, { to: from, a: s.a + Math.PI });
      }
    }
  }
  /** The same spot on the other floor, from a cell on the stairs. */
  across(cell: number) { return this.links.get(cell)?.to; }
  /** Cells whose cost a flood can change. */
  private shore?: number[];
  /** Works out what each cell costs to cross, or only the ones listed. */
  private chart(only?: readonly number[]) {
    for (let k = 0, n = only?.length ?? this.cost.length; k < n; k++) {
      const i = only ? only[k] : k;
      const x = (i % this.cols + 0.5) * CELL, y = (Math.floor(i / this.cols) + 0.5) * CELL;
      let c = this.field('wet', x, y) > 0.15 ? WADE : this.field('walk', x, y) < 0 ? PUSH : OPEN;
      if (x < 9 || y < 9 || x > this.w - 9 || y > this.h - 9 || this.field('hard', x, y) < 9) c = 0;
      else for (const b of this.around(x, y)) {
        const d = blockDistance(b, x, y);
        if (b.gate && !b.gate.shut) { if (d < 8) c = Math.max(c, PUSH); } else if (b.boards) { if (d < 9) c = BOARDED; } else if (d < 9) { c = 0; break; }
      }
      this.cost[i] = c;
    }
  }
  /** Works out these cells again, after the land under them has changed. */
  rechart(cells: readonly number[]) { this.chart(cells); }
  private around(x: number, y: number) {
    return this.buckets[clamp(Math.floor(y / BUCKET), 0, Math.ceil(this.h / BUCKET) - 1) * this.bw + clamp(Math.floor(x / BUCKET), 0, this.bw - 1)];
  }
  /** Reads the land between its samples. Open ground where a map has no terrain. */
  field(name: 'walk' | 'hard' | 'wet', x: number, y: number) {
    const t = this.map.terrain;
    if (!t) return name === 'wet' ? 0 : 999;
    if (this.level > 0 && t.flood) return this.tidal(name, x, y);
    return this.read(t[name], x, y);
  }
  private read(f: Float32Array, x: number, y: number) {
    const t = this.map.terrain!, u = clamp(x / FIELD - 0.5, 0, t.cols - 1.001), v = clamp(y / FIELD - 0.5, 0, t.rows - 1.001);
    const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * t.cols + i;
    return (f[k] * (1 - a) + f[k + 1] * a) * (1 - b) + (f[k + t.cols] * (1 - a) + f[k + t.cols + 1] * a) * b;
  }
  /**
   * The land with a flood on it. Shallow stretches of it can be waded, and only the deep middle stops the player.
   * Infected wade through all of it, so high water never makes anywhere safe. `hard` only changes where logs float up.
   */
  private tidal(name: 'walk' | 'hard' | 'wet', x: number, y: number) {
    const t = this.map.terrain!, plain = this.read(t[name], x, y);
    const raft = this.afloat && t.raft ? this.read(t.raft, x, y) : -999;
    if (name === 'hard') return Math.max(plain, raft);
    if (raft > 0 && name === 'wet') return 0;
    const deep = this.read(t.flood!, x, y) - (1 - this.level) * SURGE;
    return name === 'walk' ? Math.max(Math.min(plain, FORD - deep), raft) : Math.max(plain, clamp((deep + 26) / 60, 0, 1));
  }
  get tide() { return this.level; }
  /** Raises or lowers a flood. Logs float up near its height, and stay up afterwards for as long as anyone is standing on them. */
  setTide(level: number, standing: readonly { x: number; y: number }[] = []) {
    const t = this.map.terrain, was = this.wading, up = this.afloat;
    if (!t?.flood) return;
    this.rising = level > this.level;
    this.level = clamp(level, 0, 1);
    this.afloat = this.level > 0.85 || (this.afloat && this.level > 0 && !!t.raft && standing.some((q) => this.read(t.raft!, q.x, q.y) > -14 && this.read(t.hard, q.x, q.y) < 16));
    if (was !== this.wading || up !== this.afloat) {
      this.shore ??= [...this.cost.keys()].filter((i) => { const x = (i % this.cols + 0.5) * CELL, y = (Math.floor(i / this.cols) + 0.5) * CELL; return this.read(t.flood!, x, y) > -30 || (!!t.raft && this.read(t.raft, x, y) > -30); });
      this.chart(this.shore);
    }
  }
  /** Whether the infected should take the low ground for water. */
  private get wading() { return this.level > 0.5; }
  get rafting() { return this.afloat; }
  /** How much the ground here slows a body. */
  footing(x: number, y: number, foe = false) {
    if (!foe && this.level > 0 && this.field('wet', x, y) > 0.5 && this.field('walk', x, y) < 0) return CAUGHT;
    return (this.field('wet', x, y) > 0.15 ? WADING : 1) * (foe && this.field('walk', x, y) < 0 ? PUSHING : 1);
  }

  /** Whoever the water rose around with nowhere to back away to. They can struggle out through it, but nobody can wade in. */
  private caught = new WeakSet<object>();
  private land(o: { x: number; y: number }, r: number) {
    if (!(this.level > 0) || !this.map.terrain!.flood || loftAt(this.map, o)) { this.caught.delete(o); return (x: number, y: number) => this.field('walk', x, y); }
    const d = this.field('walk', o.x, o.y), low = this.read(this.map.terrain!.walk, o.x, o.y) > 0;
    // Someone who steps off the edge of dry ground is only turned back.
    if (d < (this.rising ? 0 : -14) && low) this.caught.add(o); else if (d >= r) this.caught.delete(o);
    return this.caught.has(o) ? (x: number, y: number) => this.read(this.map.terrain!.walk, x, y) : (x: number, y: number) => this.field('walk', x, y);
  }
  /** Moves a round body out of anything solid to it. Infected that are climbing go over whatever is low, and one that wades walks along the bottom of deep water. */
  push(o: { x: number; y: number }, r: number, foe = false, climbing = false, wades = false) {
    const x = o.x, y = o.y, tidal = !foe && this.level > 0 && !loftAt(this.map, o);
    const held = this.press(o, r, foe, climbing, tidal, wades);
    if (!tidal || !this.rising || this.caught.has(o)) return;
    // Squeezed against something by the water: better to stand in it than to be forced through a wall, or shut in behind one.
    if (held && this.field('walk', o.x, o.y) < r - 0.5) this.caught.add(o);
    if (Math.hypot(o.x - x, o.y - y) > 14 && this.field('walk', x, y) < r) {
      this.caught.add(o);
      o.x = x; o.y = y;
      this.press(o, r, foe, climbing, tidal);
    }
  }
  /** Says whether a block stood in the way. */
  private press(o: { x: number; y: number }, r: number, foe: boolean, climbing: boolean, tidal: boolean, wades = false) {
    const x = o.x, y = o.y;
    if (this.map.terrain) {
      const at = foe ? (x: number, y: number) => this.field('hard', x, y) : this.land(o, r);
      for (let i = 0; i < 3; i++) {
        const d = at(o.x, o.y);
        if (d >= r) break;
        const gx = at(o.x + 6, o.y) - at(o.x - 6, o.y), gy = at(o.x, o.y + 6) - at(o.x, o.y - 6), g = Math.hypot(gx, gy);
        if (g < 0.01) break;
        // Solid here, but it is only the river's edge.
        if (wades && (this.deep(o.x, o.y) || this.deep(o.x - gx / g * (d + 26), o.y - gy / g * (d + 26)))) break;
        o.x += gx / g * (r - d);
        o.y += gy / g * (r - d);
      }
    }
    // Rising water nudges, too gently to force him through a gap. It never throws.
    if (tidal) { const d = Math.hypot(o.x - x, o.y - y), k = Math.min(1, (this.rising ? 3 : 10) / (d || 1)); o.x = x + (o.x - x) * k; o.y = y + (o.y - y) * k; }
    let held = false;
    for (const b of this.around(o.x, o.y)) {
      if (foe && (b.gate ? !b.gate.shut : climbing && b.low)) continue;
      const [c, s] = this.spin.get(b)!, wx = o.x - b.x, wy = o.y - b.y, lx = wx * c + wy * s, ly = wy * c - wx * s;
      const nx = clamp(lx, -b.hw, b.hw), ny = clamp(ly, -b.hh, b.hh), min = r + b.r;
      let dx = lx - nx, dy = ly - ny;
      const d = Math.hypot(dx, dy);
      if (d >= min) continue;
      held = true;
      if (d > 0.001) { dx = dx / d * min + nx; dy = dy / d * min + ny; }
      // Right inside a box: out through the nearest side.
      else if (b.hw - Math.abs(lx) < b.hh - Math.abs(ly)) { dx = (lx < 0 ? -1 : 1) * (b.hw + min); dy = ly; }
      else { dx = lx; dy = (ly < 0 ? -1 : 1) * (b.hh + min); }
      o.x = b.x + dx * c - dy * s;
      o.y = b.y + dx * s + dy * c;
    }
    o.x = clamp(o.x, r, this.w - r);
    o.y = clamp(o.y, r, this.h - r);
    return held;
  }

  /** Distance along a ray to the first thing that stops a bullet, up to max. */
  ray(x: number, y: number, a: number, max: number) {
    const ux = Math.cos(a), uy = Math.sin(a);
    // Nothing flies from one floor to another.
    const { over } = this.map, loft = loftAt(this.map, { x, y }), x0 = loft?.x0 ?? 0, x1 = loft?.x1 ?? this.w, deck = over?.deck, y0 = loft ? loft === deck ? deck.y : over!.y : 0, y1 = loft ? loft !== deck && deck ? deck.y : this.h : over?.y ?? this.h;
    let best = Math.min(max, ux > 0 ? (x1 - x) / ux : ux < 0 ? (x0 - x) / ux : max, uy > 0 ? (y1 - y) / uy : uy < 0 ? (y0 - y) / uy : max);
    // Visit only the buckets the ray passes through.
    let bx = Math.floor(x / BUCKET), by = Math.floor(y / BUCKET);
    const sx = ux > 0 ? 1 : -1, sy = uy > 0 ? 1 : -1, stepX = Math.abs(BUCKET / ux), stepY = Math.abs(BUCKET / uy);
    let tx = ux ? ((bx + (sx > 0 ? 1 : 0)) * BUCKET - x) / ux : Infinity, ty = uy ? ((by + (sy > 0 ? 1 : 0)) * BUCKET - y) / uy : Infinity;
    for (let at = 0; at <= best;) {
      for (const b of this.buckets[by * this.bw + bx] ?? []) {
        if (b.low) continue;
        const wx = b.x - x, wy = b.y - y;
        if (!b.hw && !b.hh) {
          const t = wx * ux + wy * uy, side = wx * uy - wy * ux;
          if (t > 0 && Math.abs(side) < b.r) best = Math.min(best, Math.max(0, t - Math.sqrt(b.r * b.r - side * side)));
          continue;
        }
        const [c, s] = this.spin.get(b)!, dx = wx * c + wy * s, dy = wy * c - wx * s, vx = ux * c + uy * s, vy = uy * c - ux * s, hw = b.hw + b.r, hh = b.hh + b.r;
        const x1 = (dx - hw) / vx, x2 = (dx + hw) / vx, y1 = (dy - hh) / vy, y2 = (dy + hh) / vy;
        const near = Math.max(Math.min(x1, x2), Math.min(y1, y2)), far = Math.min(Math.max(x1, x2), Math.max(y1, y2));
        if (near <= far && far > 0) best = Math.min(best, Math.max(0, near));
      }
      if (tx < ty) { at = tx; tx += stepX; bx += sx; if (bx < 0 || bx >= this.bw) break; } else { at = ty; ty += stepY; by += sy; if (by < 0) break; }
    }
    return best;
  }
  /** Which way the nearest solid surface faces, for bouncing off it. */
  normal(x: number, y: number) {
    let best = Infinity, nx = 0, ny = 0;
    const take = (d: number, ax: number, ay: number) => { if (d < best) { best = d; nx = ax; ny = ay; } };
    take(x, 1, 0); take(this.w - x, -1, 0); take(y, 0, 1); take(this.h - y, 0, -1);
    for (const b of this.around(x, y)) {
      if (b.low) continue;
      const [c, s] = this.spin.get(b)!, wx = x - b.x, wy = y - b.y, d = Math.abs(blockDistance(b, x, y));
      if (!b.hw && !b.hh) { const l = Math.hypot(wx, wy) || 1; take(d, wx / l, wy / l); continue; }
      const dx = wx * c + wy * s, dy = wy * c - wx * s;
      if (Math.abs(dx) - b.hw > Math.abs(dy) - b.hh) { const q = Math.sign(dx) || 1; take(d, q * c, q * s); }
      else { const q = Math.sign(dy) || 1; take(d, -q * s, q * c); }
    }
    return { x: nx, y: ny };
  }
  /** Whether a bullet could fly between two points. */
  clear(x: number, y: number, tx: number, ty: number) {
    const d = Math.hypot(tx - x, ty - y);
    return this.ray(x, y, Math.atan2(ty - y, tx - x), d) >= d;
  }
  /** Whether an infected could walk straight between two points. Far off, it also has to be open ground. */
  path(x: number, y: number, tx: number, ty: number) {
    const d = Math.hypot(tx - x, ty - y), n = Math.ceil(d / 10);
    for (let i = 1; i < n; i++) {
      const px = x + (tx - x) * i / n, py = y + (ty - y) * i / n;
      // Up close it is measured exactly, so pressing against a wall is never a way to be left alone.
      if (d > 160 ? this.cost[this.cell(px, py)] !== OPEN : this.blocked(px, py)) return false;
    }
    return true;
  }
  /** Whether a spot is deep water, and not rock or the edge of the world. */
  deep(x: number, y: number) { return this.field('hard', x, y) < 0 && this.field('wet', x, y) > 0.5; }
  /** The same as `path`, for something that can walk along the bottom of the river. */
  ford(x: number, y: number, tx: number, ty: number) {
    const n = Math.ceil(Math.hypot(tx - x, ty - y) / 10);
    for (let i = 1; i < n; i++) if (this.blocked(x + (tx - x) * i / n, y + (ty - y) * i / n, true)) return false;
    return true;
  }
  /** Whether something too tall to climb stands between two nearby points. */
  private walled(x: number, y: number, tx: number, ty: number) {
    const n = Math.ceil(Math.hypot(tx - x, ty - y) / 6);
    for (let i = 1; i <= n; i++) {
      const px = x + (tx - x) * i / n, py = y + (ty - y) * i / n;
      if (this.field('hard', px, py) < 0 || this.around(px, py).some((b) => !b.low && !b.gate && blockDistance(b, px, py) < 0)) return true;
    }
    return false;
  }
  private blocked(x: number, y: number, wades = false) {
    return (this.field('hard', x, y) < 0 && !(wades && this.deep(x, y))) || this.around(x, y).some((b) => (!b.gate || b.gate.shut) && blockDistance(b, x, y) < 0);
  }

  private cell(x: number, y: number) {
    return clamp(Math.floor(y / CELL), 0, this.rows - 1) * this.cols + clamp(Math.floor(x / CELL), 0, this.cols - 1);
  }
  /** Floods outward from the target so every infected can follow the same field to it. */
  flood(x: number, y: number) {
    // Someone knocked into a gap too tight to path through would otherwise be somewhere nothing can come for them.
    if (this.spread(x, y, 0) < 80) this.spread(x, y, 3);
  }
  /** Floods from a point and every open cell within so many of it. Returns how many cells it reached. */
  private spread(x: number, y: number, reach: number) {
    const { dist, queues, cols, rows, cost, links } = this, tail = new Array<number>(STEPS).fill(0);
    let count = 0;
    dist.fill(FAR);
    for (let oy = -reach; oy <= reach; oy++) for (let ox = -reach; ox <= reach; ox++) {
      const c = this.cell(x + ox * CELL, y + oy * CELL);
      if (dist[c] === 0 || (!cost[c] && (ox || oy))) continue;
      dist[c] = 0;
      queues[0][tail[0]++] = c;
    }
    for (let d = 0, idle = 0; idle < STEPS; d++) {
      const s = d % STEPS, q = queues[s], n = tail[s];
      tail[s] = 0;
      idle = n ? 0 : idle + 1;
      for (let i = 0; i < n; i++) {
        const c = q[i], cx = c % cols;
        if (dist[c] !== d) continue;
        count++;
        const visit = (o: number) => {
          const nd = d + cost[o];
          if (cost[o] && dist[o] > nd) { dist[o] = nd; const k = nd % STEPS; queues[k][tail[k]++] = o; }
        };
        if (cx > 0) visit(c - 1);
        if (cx < cols - 1) visit(c + 1);
        if (c >= cols) visit(c - cols);
        if (c < cols * (rows - 1)) visit(c + cols);
        const over = links.size && links.get(c);
        if (over) visit(over.to);
      }
    }
    return count;
  }
  reachable(x: number, y: number) { return this.dist[this.cell(x, y)] !== FAR; }
  /** Steps left to walk to the flooded target. */
  steps(x: number, y: number) {
    const c = this.cell(x, y);
    if (this.cost[c]) return this.dist[c];
    // A body squeezed against a tree or a wall can be standing in a cell that counts as solid, so ask the ones around it.
    let best = FAR;
    for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) best = Math.min(best, this.dist[this.cell(x + ox * CELL, y + oy * CELL)]);
    return best;
  }
  /** Direction to walk from here to reach the flooded target. */
  heading(x: number, y: number) {
    const cx = clamp(Math.floor(x / CELL), 0, this.cols - 1), cy = clamp(Math.floor(y / CELL), 0, this.rows - 1);
    let best = FAR, a = 0;
    const stairs = this.links.get(cy * this.cols + cx);
    if (stairs && this.dist[stairs.to] < this.dist[cy * this.cols + cx]) return stairs.a;
    // Wedged somewhere tight: make for the best open cell nearby that isn't on the far side of a wall.
    if (!this.cost[cy * this.cols + cx]) {
      for (let oy = -2; oy <= 2; oy++) for (let ox = -2; ox <= 2; ox++) {
        const tx = (cx + ox + 0.5) * CELL, ty = (cy + oy + 0.5) * CELL, d = this.dist[this.cell(tx, ty)];
        if (d >= best || this.walled(x, y, tx, ty)) continue;
        best = d;
        a = Math.atan2(ty - y, tx - x);
      }
      if (best < FAR) return a;
    }
    for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
      const nx = cx + ox, ny = cy + oy;
      if ((!ox && !oy) || nx < 0 || ny < 0 || nx >= this.cols || ny >= this.rows) continue;
      // Never cut a corner diagonally through something solid.
      if (ox && oy && (!this.cost[cy * this.cols + nx] || !this.cost[ny * this.cols + cx])) continue;
      const d = this.dist[ny * this.cols + nx];
      if (d < best) { best = d; a = Math.atan2((ny + 0.5) * CELL - y, (nx + 0.5) * CELL - x); }
    }
    return a;
  }

  /** Marks where the player can stand, and which closed blockage covers a cell, for the map checks. */
  footprint() {
    const free = new Uint8Array(this.cost.length), gate: (Gate | undefined)[] = new Array(this.cost.length);
    for (let i = 0; i < free.length; i++) {
      const x = (i % this.cols + 0.5) * CELL, y = (Math.floor(i / this.cols) + 0.5) * CELL;
      if (this.field('walk', x, y) < 10 || x < 12 || y < 12 || x > this.w - 12 || y > this.h - 12) continue;
      free[i] = 1;
      for (const b of this.around(x, y)) if (blockDistance(b, x, y) < 12) {
        if (b.gate) gate[i] = b.gate; else { free[i] = 0; break; }
      }
    }
    return { free, gate };
  }
}
