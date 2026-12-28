import { FIELD, FORD, blockDistance, loftAt, type Block, type Decor, type Opening, type Place, type Pt, type WorldMap } from './world';

/** Cells used to tell one room from the next, and how many of them make it too big to be a room. */
const STEP = 10, VAST = 4200;
/** Far enough from a doorway to be well away from its building. */
const CLEAR = 420;
/** Narrowest and widest gap that a barricade will span, and how much clear ground there has to be in the middle of a corner. */
const SPAN = [112, 166] as const, ROOMY = 74;
/** How far out from the middle of a corner its walls can be, and how many gaps are worth closing. */
const RING = 270, MOST = 3;
/** How closed in a corner has to be before it is worth holding as it stands. */
const FAIR = 0.72;
/** What nobody can hold a corner against: it is flat, or only a few inches thick. */
const FLIMSY: ReadonlySet<string> = new Set(['fence', 'rail', 'manrope', 'signpost', 'wheel', 'tent', 'stump', 'seat', 'barrel']);

/** The ground just either side of a doorway. */
const sides = (d: { x: number; y: number; a: number }, far = 26) => [1, -1].map((s) => ({ x: d.x - Math.sin(d.a) * s * far, y: d.y + Math.cos(d.a) * s * far }));
/** Distance from a point to the line across an opening. */
export function across(o: { x: number; y: number; a: number; wide: number }, p: Pt) {
  const c = Math.cos(o.a), s = Math.sin(o.a), dx = p.x - o.x, dy = p.y - o.y, along = dx * c + dy * s, off = dy * c - dx * s;
  return { along, off, d: Math.hypot(Math.max(0, Math.abs(along) - o.wide / 2), off) };
}

/** Finds which solid things are within a short way of a point, without asking every one of them. */
class Nearby {
  private cells = new Map<number, Block[]>();
  constructor(blocks: readonly Block[], pad: number) {
    for (const b of blocks) {
      const c = Math.abs(Math.cos(b.a ?? 0)), s = Math.abs(Math.sin(b.a ?? 0)), rx = b.hw * c + b.hh * s + b.r + pad, ry = b.hw * s + b.hh * c + b.r + pad;
      for (let y = Math.floor((b.y - ry) / 64); y <= (b.y + ry) / 64; y++) for (let x = Math.floor((b.x - rx) / 64); x <= (b.x + rx) / 64; x++) { const k = y * 4096 + x, l = this.cells.get(k); if (l) l.push(b); else this.cells.set(k, [b]); }
    }
  }
  /** Whether everything is further than this from a point, for anything up to the distance it was made with. */
  clear(x: number, y: number, by: number) {
    const l = this.cells.get(Math.floor(y / 64) * 4096 + Math.floor(x / 64));
    if (l) for (const b of l) if (blockDistance(b, x, y) <= by) return false;
    return true;
  }
}

/**
 * Everything that can be boarded up: doorways, and the gaps between big things where a place has no rooms.
 * One doorway in every building has its frame smashed and never can be, so there is always a way in.
 */
export function openings(map: WorldMap): Opening[] {
  const doors = doorways(map), out = doors.filter((o) => !o.smashed).map(({ x, y, a, wide }): Opening => ({ x, y, a, wide }));
  for (const q of map.places) {
    const own = out.filter((o) => !o.gap && Math.hypot((o.x - q.x) / q.rx, (o.y - q.y) / q.ry) < 1.1);
    // A corner that is there already, if it is a good one. If not, somebody has stacked one together.
    if (own.length < 2) { const found = corner(map, q); out.push(...found.score > FAIR && found.gaps.length > 1 ? found.gaps : stacked(map, q) ?? found.gaps); }
  }
  // Something for the boards of a barricade to lie across, standing there from the start.
  for (const o of out) if (o.gap) for (const s of [1, -1]) { const u = s * (o.wide / 2 - 12); map.blocks.push({ kind: 'gapTrestle', x: o.x + Math.cos(o.a) * u, y: o.y + Math.sin(o.a) * u, r: 0, hw: 11, hh: 22, a: o.a, low: true }); }
  return out;
}

interface Doorway extends Pt { a: number; wide: number; sill: Decor; rooms: number[]; smashed?: boolean }
function doorways(map: WorldMap): Doorway[] {
  const under = Math.min(map.over?.y ?? Infinity, map.below?.y ?? Infinity);
  const doors = map.decor.filter((d) => d.kind === 'sill' && d.y < under).map((d): Doorway => ({ x: d.x, y: d.y, a: d.a, wide: d.r / 1.07 * 2, sill: d, rooms: [] }));
  // Rooms are found by filling them, with every doorway closed. Whatever a fill runs out of is not a room.
  const rooms: Set<number>[] = [], wide = Math.ceil(map.w / STEP);
  const at = (p: Pt) => Math.floor(p.y / STEP) * wide + Math.floor(p.x / STEP);
  /** Ground that is known to be out of doors. */
  const outside = new Set<number>();
  const walls = new Nearby(map.blocks.filter((b) => !b.low && !b.gate && b.kind !== 'tree'), 4), solid = new Nearby(map.blocks.filter((b) => !b.gate), 14), all = new Nearby(map.blocks, 14);
  const fill = (p: Pt) => {
    const from = at(p);
    if (outside.has(from)) return -1;
    const known = rooms.findIndex((r) => r.has(from));
    if (known >= 0) return known;
    const shut = doors.filter((d) => Math.hypot(d.x - p.x, d.y - p.y) < 1100), seen = new Set([from]), list = [from];
    for (const c of list) {
      if (list.length > VAST) { for (const o of seen) outside.add(o); return -1; }
      for (const o of [1, -1, wide, -wide]) {
        const n = c + o, q = { x: (n % wide + 0.5) * STEP, y: (Math.floor(n / wide) + 0.5) * STEP };
        if (outside.has(n)) return -1;
        if (seen.has(n) || !walls.clear(q.x, q.y, 2)
          || shut.some((d) => { const k = across(d, q); return k.d < 8; })) continue;
        seen.add(n);
        list.push(n);
      }
    }
    rooms.push(seen);
    return rooms.length - 1;
  };
  for (const d of doors) d.rooms = [...new Set(sides(d).map(fill))].filter((r) => r >= 0);
  // Rooms that share a doorway are one building.
  const building = rooms.map((_, i) => i), of = (r: number): number => building[r] === r ? r : of(building[r]);
  for (const d of doors) if (d.rooms.length > 1) building[of(d.rooms[0])] = of(d.rooms[1]);
  const smash = (d: Doorway) => { d.smashed = true; };
  const near = (d: Doorway, q: Pt | undefined, far: number) => !!q && Math.hypot(d.x - q.x, d.y - q.y) < far;
  // Whatever has to be left clear: stairs and landing places right behind it, a station standing in it, logs that float up through it.
  for (const d of doors) if (map.over?.stairs.some((s) => across(d, s).d < 84) || map.over?.lines.some((l) => near(d, l.land, 90) || near(d, l.stand, 90))
    || map.stations.some((s) => across(d, s).d < 46) || map.rafts?.some((l) => l.some((p) => across(d, p).d < 40))) smash(d);
  // A doorway with something standing in the way of it is no way in, so another has to be.
  const through = (d: Doorway) => {
    const open = (u: number, v: number) => solid.clear(d.x + u * Math.cos(d.a) - v * Math.sin(d.a), d.y + u * Math.sin(d.a) + v * Math.cos(d.a), 13);
    const seen = new Set<string>(), list: [number, number][] = [];
    for (let u = -8; u <= 8; u++) if (Math.abs(u * 10) < d.wide / 2 && open(u * 10, 0)) { list.push([u, 0]); seen.add(`${u},0`); }
    let one = false, other = false;
    for (const [u, v] of list) {
      if (v >= 9) one = true; else if (v <= -9) other = true;
      else for (const [x, y] of [[u + 1, v], [u - 1, v], [u, v + 1], [u, v - 1]] as [number, number][]) if (Math.abs(x) <= 14 && !seen.has(`${x},${y}`) && open(x * 10, y * 10)) { seen.add(`${x},${y}`); list.push([x, y]); }
    }
    return one && other;
  };
  const choked = new Set(doors.filter((d) => !through(d)));
  for (const d of choked) smash(d);
  // A boat is no house, and there is no holding it.
  const hull = map.blocks.filter((b) => b.kind === 'hullSide');
  for (const d of doors) if (hull.some((b) => near(d, b, 640))) smash(d);
  /** How far from a doorway he can walk when the water is at its highest, without going through another one. */
  const known = new Map<Doorway, number>();
  const strand = (d: Doorway) => {
    const t = map.terrain;
    if (!t?.flood) return 0;
    if (known.has(d)) return known.get(d)!;
    const others = doors.filter((o) => o !== d && Math.hypot(o.x - d.x, o.y - d.y) < CLEAR + 100);
    const dry = (p: Pt) => { const i = Math.floor(p.y / FIELD) * t.cols + Math.floor(p.x / FIELD); return Math.max(Math.min(t.walk[i], FORD - t.flood![i]), t.raft?.[i] ?? -999) >= 13; };
    const open = (p: Pt) => dry(p) && all.clear(p.x, p.y, 13) && others.every((o) => across(o, p).d > 14);
    let far = 0;
    const list = sides(d, 30).filter((p) => !rooms.some((r) => r.has(at(p)))).map((p) => ({ x: (Math.floor(p.x / FIELD) + 0.5) * FIELD, y: (Math.floor(p.y / FIELD) + 0.5) * FIELD })).filter(dry), seen = new Set(list.map((p) => `${p.x},${p.y}`));
    for (const p of list) {
      if ((far = Math.max(far, Math.hypot(p.x - d.x, p.y - d.y))) > CLEAR) break;
      for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const q = { x: p.x + u * FIELD, y: p.y + v * FIELD }, key = `${q.x},${q.y}`; if (!seen.has(key) && open(q)) { seen.add(key); list.push(q); } }
    }
    known.set(d, -far);
    return -far;
  };
  // The same doorway every time a map is made, with no pattern to it.
  const odds = (d: Doorway) => { const v = Math.sin(d.x * 12.9898 + d.y * 78.233) * 43758.5453; return v - Math.floor(v); };
  const pick = (from: Doorway[]) => (from.some((d) => !choked.has(d)) ? from.filter((d) => !choked.has(d)) : from).sort((a, b) => strand(a) - strand(b) || odds(a) - odds(b))[0];
  for (const b of new Set(rooms.map((_, i) => of(i)))) {
    const own = doors.filter((d) => d.rooms.some((r) => of(r) === b)), out = own.filter((d) => d.rooms.length === 1);
    for (const s of map.over?.stairs ?? []) if (rooms.some((r, i) => of(i) === b && r.has(at(s)))) { const d = [...out].sort((p, q) => Math.hypot(p.x - s.x, p.y - s.y) - Math.hypot(q.x - s.x, q.y - s.y))[0]; if (d) smash(d); }
    const way = pick(out.length ? out : own);
    if (map.terrain?.flood || !out.some((d) => d.smashed && !choked.has(d))) smash(way);
  }
  // Nobody can shut himself into any one room either. A way through to the next room is enough.
  rooms.forEach((_, r) => { const own = doors.filter((d) => d.rooms.includes(r)); if (!own.some((d) => d.smashed && !choked.has(d))) smash(pick(own.filter((d) => d.rooms.length > 1).length ? own.filter((d) => d.rooms.length > 1) : own)); });
  for (const d of doors) if (d.smashed) {
    d.sill.kind = 'frameSmashed';
    for (const s of [1, -1]) map.decor.push({ kind: 'postSmashed', x: d.x + Math.cos(d.a) * s * d.wide / 2, y: d.y + Math.sin(d.a) * s * d.wide / 2, r: 18, a: d.a + (s < 0 ? Math.PI : 0) });
  }
  return doors;
}

/** The nearest points of two solid things to each other. */
function between(a: Block, b: Block): [Pt, Pt] {
  const edge = (o: Block, p: Pt): Pt => {
    const c = Math.cos(o.a ?? 0), s = Math.sin(o.a ?? 0), dx = p.x - o.x, dy = p.y - o.y, u = Math.max(-o.hw, Math.min(o.hw, dx * c + dy * s)), v = Math.max(-o.hh, Math.min(o.hh, dy * c - dx * s));
    const q = { x: o.x + u * c - v * s, y: o.y + u * s + v * c }, d = Math.hypot(p.x - q.x, p.y - q.y) || 1, k = Math.min(1, o.r / d);
    return { x: q.x + (p.x - q.x) * k, y: q.y + (p.y - q.y) * k };
  };
  let p = edge(a, b), q = edge(b, p);
  for (let i = 0; i < 12; i++) { p = edge(a, q); q = edge(b, p); }
  return [p, q];
}
/** The corner of an open place most worth holding: ground with big things on most sides of it, and the gaps between them. One way in always stays open. */
function corner(map: WorldMap, place: Place): { gaps: Opening[]; score: number } {
  const { terrain: t } = map, inside = (p: Pt) => Math.hypot((p.x - place.x) / place.rx, (p.y - place.y) / place.ry) < 0.95;
  const big = map.blocks.filter((b) => !b.gate && b.r + Math.max(b.hw, b.hh) >= 20 && !FLIMSY.has(b.kind) && !b.wild && Math.hypot(b.x - place.x, b.y - place.y) < Math.max(place.rx, place.ry) + 100 && !loftAt(map, b));
  const solid = map.blocks.filter((b) => Math.abs(b.x - place.x) < place.rx + 300 && Math.abs(b.y - place.y) < place.ry + 300);
  const room = new Nearby(solid, ROOMY + 1);
  const open = (p: Pt) => !t || t.walk[Math.floor(p.y / FIELD) * t.cols + Math.floor(p.x / FIELD)] > 14;
  const dry = (p: Pt) => !t || t.wet[Math.floor(p.y / FIELD) * t.cols + Math.floor(p.x / FIELD)] < 0.3;
  // Every pair of them that a barricade could join, with nothing else in the way.
  const gaps: { o: Opening; i: number; j: number }[] = [];
  for (let i = 0; i < big.length; i++) for (let j = i + 1; j < big.length; j++) {
    const [p, q] = between(big[i], big[j]), wide = Math.hypot(q.x - p.x, q.y - p.y);
    if (wide < SPAN[0] || wide > SPAN[1]) continue;
    const line = Array.from({ length: 9 }, (_, k) => ({ x: p.x + (q.x - p.x) * (k + 1) / 10, y: p.y + (q.y - p.y) * (k + 1) / 10 }));
    if (!line.every((m) => open(m) && dry(m)) || solid.some((b) => b !== big[i] && b !== big[j] && line.some((m) => blockDistance(b, m.x, m.y) < 22))) continue;
    const o = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2, a: Math.atan2(q.y - p.y, q.x - p.x), wide, gap: true };
    if (map.stations.some((s) => across(o, s).d < 70) || map.decor.some((d) => d.kind.startsWith('sign') && across(o, d).d < 40) || map.below?.hatches.some((h) => across(o, h.top.block).d < 90 || across(o, h.top.stand).d < 60) || map.gates.some((g) => Math.hypot(g.x - o.x, g.y - o.y) < 170)) continue;
    gaps.push({ o, i, j });
  }
  const PARTS = 48, slice = (c: Pt, p: Pt) => Math.floor((Math.atan2(p.y - c.y, p.x - c.x) / (2 * Math.PI) + 1) * PARTS) % PARTS;
  let best: Opening[] = [], top = 0.5;
  for (let y = place.y - place.ry; y < place.y + place.ry; y += 30) for (let x = place.x - place.rx; x < place.x + place.rx; x += 30) {
    const c = { x, y };
    if (!inside(c) || !open(c) || !dry(c) || !room.clear(x, y, ROOMY)) continue;
    const by = big.map((b) => blockDistance(b, x, y) < RING), wall = new Uint8Array(PARTS);
    const mark = (p: Pt) => { wall[slice(c, p)] = 1; };
    big.forEach((b, i) => {
      if (!by[i]) return;
      const cos = Math.cos(b.a ?? 0), sin = Math.sin(b.a ?? 0), w = b.hw + b.r, h = b.hh + b.r;
      for (let k = -4; k <= 4; k++) for (const [u, v] of [[k / 4 * w, h], [k / 4 * w, -h], [w, k / 4 * h], [-w, k / 4 * h]]) { const m = b.hw || b.hh ? [u, v] : [u * 0.98, 0]; mark(b.hw || b.hh ? { x: b.x + m[0] * cos - m[1] * sin, y: b.y + m[0] * sin + m[1] * cos } : { x: b.x + Math.cos(k * 0.785) * b.r, y: b.y + Math.sin(k * 0.785) * b.r }); }
    });
    const bare = wall.reduce((n, k) => n + k, 0), chosen: Opening[] = [];
    // Whichever closes the most, one after another, for as long as each is worth the trouble.
    for (let n = 0; n < MOST; n++) {
      let most = 2, take: { o: Opening; s: number[] } | undefined;
      for (const { o, i, j } of gaps) {
        if (!by[i] || !by[j] || chosen.includes(o) || across(o, c).d > RING || across(o, c).d < 60) continue;
        const s = new Set<number>(); for (let k = -6; k <= 6; k++) { const m = slice(c, { x: o.x + Math.cos(o.a) * k / 12 * o.wide, y: o.y + Math.sin(o.a) * k / 12 * o.wide }); if (!wall[m]) s.add(m); }
        if (s.size > most) { most = s.size; take = { o, s: [...s] }; }
      }
      if (!take || wall.reduce((k, v) => k + v, 0) + take.s.length > PARTS * 0.88) break;
      for (const k of take.s) wall[k] = 1;
      chosen.push(take.o);
    }
    const all = wall.reduce((n, k) => n + k, 0), score = chosen.length ? all / PARTS + (all - bare) / PARTS * 0.4 - Math.hypot(x - place.x, y - place.y) / 6000 : 0;
    if (score > top) { top = score; best = chosen; }
  }
  return { gaps: best, score: top };
}
/** Three stacks round a patch of open ground: how far out they stand, half their length and half their depth, and how much room to leave outside them. */
const STACK = { out: 112, half: 56, deep: 20, round: 46 };
/** Cleared away to make room for them. */
const MOVED: ReadonlySet<string> = new Set(['stump', 'seat']);
/** Builds a corner in the open: three stacks, two gaps that can be closed, and one left as the way in. */
function stacked(map: WorldMap, place: Place): Opening[] | undefined {
  const { terrain: t } = map, far = STACK.out + STACK.deep + STACK.round, cell = (p: Pt) => Math.floor(p.y / FIELD) * t!.cols + Math.floor(p.x / FIELD);
  const near = map.blocks.filter((b) => Math.abs(b.x - place.x) < place.rx + 400 && Math.abs(b.y - place.y) < place.ry + 400 && !MOVED.has(b.kind));
  const keep = [...map.gates.map((g) => ({ ...g, r: 210 })), ...map.stations.map((s) => ({ x: s.x, y: s.y, r: far })), ...map.decor.filter((d) => d.kind === 'mooring').map((d) => ({ x: d.x, y: d.y, r: 420 })), ...map.decor.filter((d) => d.kind.startsWith('sign')).map((d) => ({ x: d.x, y: d.y, r: far + 10 })),
    ...(map.below?.hatches ?? []).map((h) => ({ x: h.top.block.x, y: h.top.block.y, r: far + 60 })),
    ...(map.over?.stairs ?? []).map((s) => ({ x: s.x, y: s.y, r: far + 60 })), ...(map.over?.lines ?? []).map((l) => ({ x: l.land.x, y: l.land.y, r: far + 60 }))];
  const close = new Nearby(near, 63);
  let best: { x: number; y: number; a: number } | undefined, least = Infinity, count = 3;
  // Where there is no room for three, two do, with thick growth at his back.
  for (const n of [3, 2]) if (!best) {
    count = n;
    for (let y = place.y - place.ry; y < place.y + place.ry; y += 20) for (let x = place.x - place.rx; x < place.x + place.rx; x += 20) {
      const off = Math.hypot(x - place.x, y - place.y);
      if (off >= least || Math.hypot((x - place.x) / place.rx, (y - place.y) / place.ry) > 1.2 || (t && (t.walk[cell({ x, y })] < 60 || t.wet[cell({ x, y })] > 0.3))) continue;
      if (keep.some((k) => Math.hypot(k.x - x, k.y - y) < k.r) || map.road?.some((p) => Math.hypot(p.x - x, p.y - y) < far + 10) || map.rafts?.some((l) => l.some((p) => Math.hypot(p.x - x, p.y - y) < far))) continue;
      if (!close.clear(x, y, 62)) continue;
      const by = near.filter((b) => Math.abs(b.x - x) < far + b.hw + b.hh + b.r && Math.abs(b.y - y) < far + b.hw + b.hh + b.r && blockDistance(b, x, y) < far);
      for (let k = 0; k < 12; k++) {
        const a = k / 12 * Math.PI * 2 / 3 + 0.13;
        const all = stacks({ x, y, a });
        if (n < 3 && t && !(t.walk[cell(all[2])] < 0 && t.wet[cell(all[2])] < 0.3)) continue;
        if (all.slice(0, n).every((s) => close.clear(s.x, s.y, STACK.deep + STACK.round - 4) && ground(s)) && all.slice(0, n).every((s) => by.every((b) => apart(s, b) > STACK.round)) && spans({ x, y, a }).slice(0, n < 3 ? 1 : 3).every((o) => by.every((b) => blockDistance(b, o.x, o.y) > 62))) { least = off; best = { x, y, a }; break; }
      }
    }
  }
  /** Firm, dry and open all the way along a stack and just past it. */
  function ground(s: Block) {
    if (!t) return true;
    for (let k = -3; k <= 3; k++) for (const side of [-1, 1]) {
      const u = k / 3 * (s.hw + 10), v = side * (s.hh + 34), i = cell({ x: s.x + u * Math.cos(s.a!) - v * Math.sin(s.a!), y: s.y + u * Math.sin(s.a!) + v * Math.cos(s.a!) });
      if (!(t.walk[i] > 8) || t.wet[i] > 0.3) return false;
    }
    return true;
  }
  if (!best) return undefined;
  const built = stacks(best).slice(0, count), c = best;
  map.blocks = map.blocks.filter((b) => !MOVED.has(b.kind) || (blockDistance(b, c.x, c.y) > STACK.out && built.every((s) => apart(s, b) > STACK.round)));
  map.blocks.push(...built.map((b) => ({ ...b, look: map.art === 'landing' ? 'planks' : 'logs' })));
  if (count < 3) return spans(best).slice(0, 1);
  // The way in is the one nearest the middle of the place, so it is the first thing anyone walking up to it sees.
  const gaps = spans(best).sort((p, q) => Math.hypot(p.x - place.x, p.y - place.y) - Math.hypot(q.x - place.x, q.y - place.y));
  return gaps.slice(1);
}
const stacks = (c: { x: number; y: number; a: number }): Block[] => [0, 1, 2].map((i) => { const a = c.a + i * Math.PI * 2 / 3; return { kind: 'stack', x: c.x + Math.cos(a) * STACK.out, y: c.y + Math.sin(a) * STACK.out, r: 0, hw: STACK.half, hh: STACK.deep, a: a + Math.PI / 2 }; });
const spans = (c: { x: number; y: number; a: number }): Opening[] => {
  const s = stacks(c);
  return s.map((b, i) => { const [p, q] = between(b, s[(i + 1) % 3]); return { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2, a: Math.atan2(q.y - p.y, q.x - p.x), wide: Math.hypot(q.x - p.x, q.y - p.y), gap: true }; });
};
/** How far apart two solid things are. */
const apart = (a: Block, b: Block) => { const [p, q] = between(a, b); return blockDistance(b, p.x, p.y) < 0 || blockDistance(a, q.x, q.y) < 0 ? -1 : Math.hypot(p.x - q.x, p.y - q.y); };
