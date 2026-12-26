import type { Arena } from './arena';
import { CELL } from './arena';
import type { Draft } from './generate';
import { alike, aligned } from './generate';
import { gap, nearest, straightest } from './shape';
import { blockDistance, type Gate, type Pt } from './world';

/** Which parts of the map can be walked between, given which blockages are still closed. */
function regions(a: Arena, foot: ReturnType<Arena['footprint']>, shut: (g: Gate) => boolean, off?: Pt) {
  const out = new Int32Array(foot.free.length), stack: number[] = [], seen = new Uint8Array(out.length);
  let id = 0;
  const free = (i: number) => foot.free[i] && !(foot.gate[i] && shut(foot.gate[i]!)) && !(off && Math.hypot((i % a.cols + 0.5) * CELL - off.x, (Math.floor(i / a.cols) + 0.5) * CELL - off.y) < 88);
  for (let s = 0; s < out.length; s++) {
    if (out[s] || seen[s] || !free(s)) continue;
    const cells = [s];
    out[s] = ++id;
    stack.push(s);
    while (stack.length) {
      const c = stack.pop()!;
      for (const n of [c - 1, c + 1, c - a.cols, c + a.cols]) if (n >= 0 && n < out.length && !out[n] && free(n)) { out[n] = id; stack.push(n); cells.push(n); }
    }
    // The inside of a shut cage or a gap behind a stove is not a place anyone could be.
    if (cells.length < 40) for (const c of cells) { out[c] = 0; seen[c] = 1; }
  }
  return out;
}

/** Everything that would make a map unfair or broken. An empty list means it is ready to play. */
export function audit(d: Draft): string[] {
  const { arena: a, map, sites, links, pack } = d, bad: string[] = [], foot = a.footprint();
  /** The nearest cell to a point where the player could stand. */
  const stand = (r: Int32Array, p: Pt, within = 60) => {
    let best = Infinity, id = -1;
    const n = Math.ceil(within / CELL), cx = Math.floor(p.x / CELL), cy = Math.floor(p.y / CELL);
    for (let y = cy - n; y <= cy + n; y++) for (let x = cx - n; x <= cx + n; x++) {
      const i = y * a.cols + x, e = Math.hypot(x - cx, y - cy);
      if (x >= 0 && y >= 0 && x < a.cols && y < a.rows && r[i] && e < best) { best = e; id = i; }
    }
    return id;
  };
  const at = (r: Int32Array, p: Pt, within?: number) => { const i = stand(r, p, within); return i < 0 ? 0 : r[i]; };
  const start = sites.find((s) => s.id === pack.start)!, exit = sites.find((s) => s.id === pack.exit.id)!;

  // Shape.
  if (gap(start, exit) < pack.exit.distance) bad.push('exit too close');
  if (aligned(sites)) bad.push('landmarks line up');
  if (links.some((l) => alike(l, sites))) bad.push('neighbours alike');
  for (const l of links) if (!l.open && !l.road && straightest(l.pts, 13) >= 470) bad.push('trail too straight');

  // Getting about, with everything cleared.
  const all = regions(a, foot, () => false), home = at(all, map.start, 30);
  if (!home) bad.push('start is blocked');
  for (const s of sites) if (at(all, s, 120) !== home) bad.push(`${s.id} is cut off`);
  for (const s of map.stations) if (at(all, s) !== home) bad.push(`${s.id} is out of reach`);
  if (bad.length) return bad;

  // Two ways into everywhere: lose any one link and nothing is cut off.
  for (const l of links) {
    const mid = l.gate ?? l.pts[Math.floor(l.pts.length / 2)], r = regions(a, foot, () => false, mid);
    const base = at(r, map.start) || at(r, start, 200);
    for (const s of sites) if (gap(s, mid) > 200 && at(r, s, 120) !== base) { bad.push(`${s.id} has one way in`); return bad; }
  }

  // Blockages: each must hold something back, and nothing beyond the free places opens without paying.
  const shut = regions(a, foot, () => true), first = at(shut, map.start, 30);
  for (const s of sites) {
    const free = at(shut, s, 120) === first;
    if (free !== (s.id === pack.start || pack.free.includes(s.id))) bad.push(free ? `${s.id} opens for nothing` : `${s.id} should be open`);
  }
  const reachedBy = new Map<Gate, Set<number>>();
  for (const l of links) if (l.gate) {
    const i = nearest(l.pts, l.gate).i, step = Math.max(6, Math.ceil(70 / 14));
    const sides = [l.pts[Math.max(0, i - step)], l.pts[Math.min(l.pts.length - 1, i + step)]].map((p) => at(shut, p, 40));
    if (!sides[0] || !sides[1] || sides[0] === sides[1]) bad.push('a blockage can be walked around');
    reachedBy.set(l.gate, new Set(sides));
  }
  const near = new Set([first]);
  for (const s of reachedBy.values()) if (s.has(first)) for (const r of s) near.add(r);
  if (![...reachedBy.values()].some((s) => s.has(first))) bad.push('nothing to open');
  if (!map.stations.some((s) => s.id !== 'aid' && near.has(at(shut, s)))) bad.push('no upgrade station nearby');
  if (bad.length) return bad;

  // Wide enough to slip past a small group.
  for (const l of links) for (let i = 4; i < l.pts.length - 4; i += 3) {
    const p = l.pts[i], q = l.pts[i + 1], g = gap(p, q), nx = -(q.y - p.y) / g, ny = (q.x - p.x) / g;
    const free = (x: number, y: number) => a.field('walk', x, y) > 0 && !map.blocks.some((b) => !b.gate && Math.abs(b.x - x) < 200 && blockDistance(b, x, y) < 0);
    let run = 0, best = 0;
    for (let o = -130; o <= 130; o += 8) { run = free(p.x + nx * o, p.y + ny * o) ? run + 8 : 0; best = Math.max(best, run); }
    if (best < 80) { bad.push('trail too narrow'); return bad; }
  }

  // Infected can come from most directions wherever the player stands, with nothing paid for yet.
  for (const p of [map.start, ...sites, ...links.map((l) => l.pts[Math.floor(l.pts.length / 2)])]) {
    const cell = stand(all, p, 120);
    a.flood((cell % a.cols + 0.5) * CELL, (Math.floor(cell / a.cols) + 0.5) * CELL);
    let open = 0;
    for (let k = 0; k < 8; k++) for (let e = 500; e < 760; e += 60) {
      const x = p.x + Math.cos(k * 0.785) * e, y = p.y + Math.sin(k * 0.785) * e;
      if (x > 24 && y > 24 && x < map.w - 24 && y < map.h - 24 && a.steps(x, y) < 110) { open++; break; }
    }
    if (open < 4) { bad.push('infected can’t get in'); return bad; }
  }
  return bad;
}
