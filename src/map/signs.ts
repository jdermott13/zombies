import type { StationId } from '../game/shop';
import { CELL, type Arena } from './arena';
import { FIELD, FORD, blockDistance, type Decor, type Gate, type Place, type Pt, type WorldMap } from './world';

/** What each board shows. */
const BOARD = { bench: 'signBench', grindstone: 'signWheel' } as const;
/** A scrip to pay is worth this long a walk around, so the cheapest way always comes first. */
const DEAR = 60;
/** How far before a blockage, and how far along from the start, a board stands. */
const BEFORE = 100, FIRST = 170;
/** Boards for the same place are never nearer to each other than this. */
const APART = 330;
/** Things flat enough on the ground for a post to stand among them. */
const SOFT: ReadonlySet<string> = new Set(['bush', 'bank', 'crag', 'leaves', 'grass', 'fern', 'silt', 'rapid']);

/** The cheapest way on foot from the start to each of these, as cells from first to last. Of two that cost the same, the shorter. */
export function ways(map: WorldMap, arena: Arena, to: readonly Pt[]) {
  const { free, gate } = arena.footprint(), { cols } = arena, n = free.length;
  const cost = new Float64Array(n).fill(Infinity), from = new Int32Array(n).fill(-1);
  const heap: [number, number][] = [];
  const push = (c: number, i: number) => { let k = heap.push([c, i]) - 1; while (k) { const up = (k - 1) >> 1; if (heap[up][0] <= heap[k][0]) break; [heap[up], heap[k]] = [heap[k], heap[up]]; k = up; } };
  const pop = () => {
    const top = heap[0], end = heap.pop()!;
    if (heap.length) { heap[0] = end; for (let k = 0; ;) { let m = k; for (const c of [2 * k + 1, 2 * k + 2]) if (c < heap.length && heap[c][0] < heap[m][0]) m = c; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } }
    return top;
  };
  /** The nearest cell to a point where he could stand and where the search has been. */
  const by = (p: Pt, ok: (i: number) => boolean) => {
    let best = -1, d = 90;
    const cx = Math.floor(p.x / CELL), cy = Math.floor(p.y / CELL);
    for (let y = cy - 4; y <= cy + 4; y++) for (let x = cx - 4; x <= cx + 4; x++) { const i = y * cols + x, e = Math.hypot((x + 0.5) * CELL - p.x, (y + 0.5) * CELL - p.y); if (x >= 0 && y >= 0 && x < cols && i < n && e < d && ok(i)) { d = e; best = i; } }
    return best;
  };
  const start = by(map.start, (i) => free[i] === 1);
  if (start < 0) return to.map(() => []);
  cost[start] = 0;
  push(0, start);
  while (heap.length) {
    const [c, i] = pop();
    if (c > cost[i]) continue;
    const x = i % cols;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const j = i + dy * cols + dx;
      if ((!dx && !dy) || x + dx < 0 || x + dx >= cols || j < 0 || j >= n || !free[j] || (dx && dy && (!free[i + dx] || !free[i + dy * cols]))) continue;
      // Paid for once, on stepping into it.
      const toll = gate[j] && gate[j] !== gate[i] ? gate[j]!.price * DEAR : 0, d = c + Math.hypot(dx, dy) * CELL + toll;
      if (d < cost[j]) { cost[j] = d; from[j] = i; push(d, j); }
    }
  }
  return to.map((p) => {
    const out: (Pt & { gate?: Gate })[] = [];
    for (let i = by(p, (k) => cost[k] < Infinity); i >= 0; i = from[i]) out.push({ x: (i % cols + 0.5) * CELL, y: (Math.floor(i / cols) + 0.5) * CELL, gate: gate[i] });
    return out.reverse();
  });
}

const inside = (q: Place, p: Pt) => Math.hypot((p.x - q.x) / q.rx, (p.y - q.y) / q.ry) < 1.05;
/** Whether a post could stand here: at the side of the way, clear of anything solid, dry unless `damp` will do, and out from under the trees. */
function fits(map: WorldMap, arena: Arena, p: Pt, damp = false) {
  const t = map.terrain;
  if (t) {
    const i = Math.floor(p.y / FIELD) * t.cols + Math.floor(p.x / FIELD);
    if (p.x < 60 || p.y < 60 || p.x > t.cols * FIELD - 60 || p.y > t.rows * FIELD - 60 || t.walk[i] < 4 || t.wet[i] > 0.1 || (t.flood && t.flood[i] > (damp ? FORD - 20 : -8))) return false;
  }
  return map.blocks.every((b) => Math.abs(b.x - p.x) > 320 || Math.abs(b.y - p.y) > 320 || blockDistance(b, p.x, p.y) > (b.kind === 'tree' ? 26 : b.gate ? 40 : 22))
    && map.decor.every((d) => SOFT.has(d.kind) || Math.hypot(d.x - p.x, d.y - p.y) > d.r + 26)
    && map.stations.every((s) => Math.hypot(s.x - p.x, s.y - p.y) > 90) && Math.hypot(map.start.x - p.x, map.start.y - p.y) > 60
    && (map.rafts ?? []).every((l) => l.every((q) => Math.hypot(q.x - p.x, q.y - p.y) > 70)) && arena.field('walk', p.x, p.y) > 0;
}
/** Boards on posts along the cheapest way to the workbench and the grindstone: where it sets out, where it leaves each place, and before each blockage to be paid for. */
export function signs(map: WorldMap, arena: Arena): Decor[] {
  const out: Decor[] = [], ids = (Object.keys(BOARD) as StationId[]).filter((id): id is keyof typeof BOARD => map.stations.some((s) => s.id === id));
  const found = ways(map, arena, ids.map((id) => map.stations.find((s) => s.id === id)!));
  ids.forEach((id, k) => {
    const way = found[k], stood: Pt[] = [];
    /** Puts one as near as it can to a point along the way, turned to where the way goes next. */
    const stand = (i: number, back = 6, damp = false): boolean => {
      if (stood.some((q) => Math.hypot(q.x - way[i].x, q.y - way[i].y) < APART)) return true;
      let best: (Pt & { a: number }) | undefined, least = Infinity;
      for (let j = Math.max(1, i - back); j <= Math.min(way.length - 2, i + 4); j++) {
        if (way[j].gate) continue;
        const p = way[j], on = way[Math.min(way.length - 1, j + 5)], a = Math.atan2(on.y - p.y, on.x - p.x);
        for (const side of [-1, 1]) for (let o = 40; o <= 130; o += 10) {
          const at = { x: p.x - Math.sin(a) * o * side, y: p.y + Math.cos(a) * o * side }, score = o + Math.abs(j - i) * 14 + (arena.field('walk', at.x, at.y) > 40 ? 30 : 0);
          if (score < least && out.every((d) => Math.hypot(d.x - at.x, d.y - at.y) > 62) && fits(map, arena, at, damp)) { least = score; best = { ...at, a }; }
        }
      }
      if (best) { stood.push(best); out.push({ kind: BOARD[id], x: best.x, y: best.y, r: 30, a: best.a }); }
      return !!best;
    };
    // Those beside blockages matter most, so they have the first pick of the ground, and stand where a flood laps if nowhere dry will do.
    way.forEach((p, i) => { if (p.gate && p.gate !== way[i - 1]?.gate) { const at = Math.max(1, i - Math.round(BEFORE / CELL)); if (!stand(at)) stand(at, 9, true); } });
    for (let i = Math.round(FIRST / CELL); i < Math.min(30, way.length - 2) && !stand(i); i += 6);
    way.forEach((p, i) => { const here = map.places.find((q) => inside(q, p)); if (here && i + 1 < way.length && !inside(here, way[i + 1])) stand(i); });
  });
  return out;
}
