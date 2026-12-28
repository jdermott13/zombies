import { CELL, Arena } from './arena';
import { gap, signedDistance } from './shape';
import { FIELD, blockDistance, type Block, type Line, type Loft, type Pt, type Stairs, type Upper, type WorldMap } from './world';

/** Bare space kept between one upper floor and the next, and above and below them all, so no two are ever on screen together. */
const APART = 920, MARGIN = 320;
/** Half of a flight of stairs, along and across, and how far past each end there has to be room to stand. */
export const FLIGHT = { hw: 46, hh: 30 }, STEP_OFF = 68;
/** The shortest and longest a line may be. */
const SPAN = [380, 2300];
const RAIL = 2;

/** Where a point is on a flight: how far up it, and how far to one side. */
export const along = (s: Stairs, x: number, y: number) => { const c = Math.cos(s.a), n = Math.sin(s.a), dx = x - s.x, dy = y - s.y; return { u: dx * c + dy * n, v: dy * c - dx * n }; };
export const onFlight = ({ u, v }: { u: number; v: number }) => Math.abs(u) < FLIGHT.hw && Math.abs(v) < FLIGHT.hh;
const up = (s: Pt & { a?: number }, u: number, v = 0): Pt => { const c = Math.cos(s.a ?? 0), n = Math.sin(s.a ?? 0); return { x: s.x + u * c - v * n, y: s.y + u * n + v * c }; };
const box = (p: { x: number; y: number; hw: number; hh: number; a?: number }): Block => ({ kind: '', x: p.x, y: p.y, hw: p.hw, hh: p.hh, a: p.a, r: 0 });

/**
 * Lays the upper floors of a finished map out past its bottom edge, on the same sheet, and joins them to it with
 * stairs and lines. Each is only ever shifted, never turned, so it still lies exactly over the building it belongs to.
 * Returns nothing if any of it can't be walked to.
 */
export function raise(map: WorldMap, uppers: Upper[]): WorldMap | undefined {
  const old = map.terrain!, top = map.h, ground = map.blocks.filter((b) => b.kind !== 'stairs' && b.kind !== 'anchor'), low = map.blocks.filter((b) => b.kind === 'anchor');
  const flights = map.blocks.filter((b) => b.kind === 'stairs');
  // Where each one goes.
  let edge = 60, tall = 0;
  const bounds = uppers.map(({ paint }) => {
    const b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    for (const p of paint) { const c = Math.abs(Math.cos(p.a)), s = Math.abs(Math.sin(p.a)), rx = p.hw * c + p.hh * s, ry = p.hw * s + p.hh * c; b.x0 = Math.min(b.x0, p.x - rx); b.x1 = Math.max(b.x1, p.x + rx); b.y0 = Math.min(b.y0, p.y - ry); b.y1 = Math.max(b.y1, p.y + ry); }
    tall = Math.max(tall, b.y1 - b.y0);
    return b;
  });
  const depth = Math.ceil((tall + MARGIN * 2) / CELL) * CELL, floors: Loft[] = uppers.map((o, i) => {
    const b = bounds[i], dx = Math.ceil((edge - b.x0) / CELL) * CELL, dy = Math.ceil((top + MARGIN - b.y0) / CELL) * CELL;
    edge = b.x1 + dx + APART;
    return { id: o.id, dx, dy, x0: b.x0 + dx - APART / 2, x1: b.x1 + dx + APART / 2 };
  });
  if (edge - APART > map.w - 60) return;

  const blocks = [...ground], decor = [...map.decor], paint = [...map.paint], lamps = [...map.lamps], stairs: Stairs[] = [], highs: { at: Pt; loft: number }[] = [];
  const cols = old.cols, rows = depth / FIELD, mask = new Uint8Array(cols * rows);
  const cover = (b: Block) => { const r = b.hw + b.hh; for (let j = Math.max(0, Math.floor((b.y - top - r) / FIELD)); j <= Math.min(rows - 1, (b.y - top + r) / FIELD); j++) for (let i = Math.max(0, Math.floor((b.x - r) / FIELD)); i <= Math.min(cols - 1, (b.x + r) / FIELD); i++) if (blockDistance(b, (i + 0.5) * FIELD, top + (j + 0.5) * FIELD) <= 1) mask[j * cols + i] = 1; };
  const rail = (s: Pt & { a: number }, u: number, v: number, hw: number, hh: number) => blocks.push({ kind: 'rail', ...up(s, u, v), r: 0, hw, hh, a: s.a, low: true });
  uppers.forEach((o, i) => {
    const { dx, dy } = floors[i], lift = <T extends Pt>(q: T): T => ({ ...q, x: q.x + dx, y: q.y + dy });
    for (const b of o.blocks) if (b.kind === 'anchor') highs.push({ at: { x: b.x + dx, y: b.y + dy }, loft: i }); else blocks.push(lift(b));
    for (const p of o.paint) { const q = lift(p); paint.push(q); cover(box({ ...q, hw: q.hw + 6 })); }
    lamps.push(...o.lamps.map(lift)); decor.push(...o.decor.map(lift));
  });
  for (const f of flights) {
    // Each flight belongs to the floor it comes up through.
    const loft = uppers.findIndex((o) => o.paint.some((p) => blockDistance(box(p), up(f, STEP_OFF).x, up(f, STEP_OFF).y) < 14));
    if (loft < 0) return;
    const s: Stairs = { x: f.x, y: f.y, a: f.a ?? 0, loft }, over = { ...s, x: s.x + floors[loft].dx, y: s.y + floors[loft].dy };
    stairs.push(s);
    cover(box({ ...over, ...FLIGHT }));
    for (const [q, shut] of [[s, 1], [over, -1]] as const) {
      for (const v of [-1, 1]) rail(q, 0, v * (FLIGHT.hh - RAIL), FLIGHT.hw, RAIL);
      rail(q, shut * (FLIGHT.hw - RAIL), 0, RAIL, FLIGHT.hh);
      decor.push({ kind: shut > 0 ? 'stepsUp' : 'stepsDown', x: q.x, y: q.y, r: FLIGHT.hw, a: s.a });
    }
  }
  const n = cols * rows, walk = signedDistance(mask, cols, rows).map((d) => d * FIELD);
  const join = <A extends Float32Array | Uint8Array>(a: A, fill: number, more = n): A => { const out = new (a.constructor as new (n: number) => A)(a.length + more).fill(fill) as A; out.set(a); return out; };
  const floorwise = (a: Float32Array) => { const out = join(a, 0); out.set(walk, a.length); return out; };
  const made: WorldMap = {
    ...map, h: top + depth, blocks, decor, paint, lamps,
    terrain: { cols, rows: old.rows + rows, walk: floorwise(old.walk), hard: floorwise(old.hard), wet: join(old.wet, 0), pixels: join(old.pixels, 0, n * 4), tracks: join(old.tracks, 0, n * 2), flood: old.flood && join(old.flood, -100), raft: old.raft && join(old.raft, -100) },
    over: { y: top, floors, stairs, lines: [] },
  };

  // Everywhere a man can walk, up every flight, once each blockage is cleared.
  const reached = tread(made), can = (p: Pt) => reached.has(cellOf(made, p)) && blocks.every((b) => Math.abs(b.x - p.x) > 400 || Math.abs(b.y - p.y) > 400 || b.gate || blockDistance(b, p.x, p.y) > 12);
  for (const s of stairs) { const { dx, dy } = floors[s.loft], foot = up(s, -STEP_OFF), head = up(s, STEP_OFF); if (!can(foot) || !can({ x: head.x + dx, y: head.y + dy })) return; }
  /** Somewhere to stand beside a post, as near as can be to the side facing a point. */
  const beside = (p: Pt, to: Pt) => { const a = Math.atan2(to.y - p.y, to.x - p.x); for (const d of [32, 40]) for (let k = 0; k < 12; k++) { const t = a + Math.ceil(k / 2) * (k % 2 ? 1 : -1) * 0.52, q = { x: p.x + Math.cos(t) * d, y: p.y + Math.sin(t) * d }; if (can(q)) return q; } };
  const used = new Set<Block>();
  for (const { at, loft } of highs) {
    const { dx, dy, id } = floors[loft], from = { x: at.x - dx, y: at.y - dy };
    const ends = low.filter((b) => gap(b, from) > SPAN[0] && gap(b, from) < SPAN[1]).map((b) => ({ b, place: map.places.reduce((p, q) => gap(q, b) < gap(p, b) ? q : p) })).filter((e) => e.place.id !== id)
      .sort((p, q) => Number(used.has(p.b)) - Number(used.has(q.b)) || gap(p.b, from) - gap(q.b, from));
    for (const { b, place } of ends) {
      const stand = beside(at, at), land = beside(b, from);
      if (!stand || !land) continue;
      used.add(b);
      const line: Line = { from, high: at, to: { x: b.x, y: b.y }, stand, land, name: place.name };
      made.over!.lines.push(line);
      blocks.push({ kind: 'anchor', ...at, r: 9, hw: 0, hh: 0 });
      break;
    }
  }
  if (floors.some((_, i) => !highs.some((h) => h.loft === i && made.over!.lines.some((l) => l.high === h.at)))) return;
  for (const b of used) blocks.push(b);
  return made;
}
const cellOf = (map: WorldMap, p: Pt) => Math.floor(p.y / CELL) * Math.ceil(map.w / CELL) + Math.floor(p.x / CELL);
/** Every cell a man could walk to from the start, by stairs too, with each blockage cleared. */
export function tread(map: WorldMap) {
  const arena = new Arena(map), { free } = arena.footprint(), from = cellOf(map, map.start), out = new Set([from]);
  for (const c of out) for (const o of [c - 1, c + 1, c - arena.cols, c + arena.cols, arena.across(c)]) if (o !== undefined && free[o]) out.add(o);
  return out;
}
