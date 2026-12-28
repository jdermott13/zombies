import { Rng, clamp } from '../core/math';
import { Arena } from './arena';
import { BARRIERS } from './barriers';
import { audit } from './audit';
import { berth } from './deck';
import { dig } from './dig';
import { raise } from './lofts';
import { openings } from './holds';
import { signs } from './signs';
import type { Land, MapPack, Site } from './pack';
import { Plan } from './plan';
import { fill, gap, makeNoise, nearest, route, signedDistance, smooth, straightest, wobble, type Noise } from './shape';
import { FIELD, SWELL, FORD, blockDistance, type Block, type Decor, type Gate, type Lamp, type Paint, type Pt, type Station, type Terrain, type Upper, type WorldMap, sided } from './world';

export interface Link { a: string; b: string; pts: Pt[]; /** From middle to middle, before trimming. */ whole?: Pt[]; r: number; road: boolean; open: boolean; gate?: Gate }
/** Everything known about a map while it is being made, for the checks to look at. */
export interface Draft { pack: MapPack; land: Land; sites: Site[]; links: Link[]; map: WorldMap; arena: Arena; /** What stands over the places, before `raise` lays it out. */ uppers: Upper[] }

const TRAIL = 54;       // half the width of a trail
const COARSE = 40;      // grid used to find routes
const STEP = 14;        // spacing of points along trails and roads
const EDGE = 170;       // woods left around the outside
/** A river wider than this from its middle is never bridged. */
const WIDE = 90;
/** Half the width of a string of floating logs. */
const RAFT = 34;
const PRICES = [500, 750, 1000, 1250, 1500];
/** The most that opening the way to both the workbench and the grindstone should cost. */
const REACH = 1250;

export class Reject extends Error {}
const need = (ok: unknown, why: string) => { if (!ok) throw new Reject(why); };

/** Makes maps from a seed until one passes every check. The same seed always gives the same map. */
export function generate(pack: MapPack, rng: Rng, onReject?: (why: string) => void): Draft {
  for (let i = 0; i < 400; i++) {
    try {
      const draft = attempt(pack, new Rng((rng.next() * 2 ** 31) | 0));
      const faults = audit(draft);
      if (!faults.length) {
        if (draft.uppers.length) {
          const map = raise(draft.map, draft.uppers);
          if (!map) { onReject?.('no way upstairs'); continue; }
          const afloat = berth(map);
          afloat.openings = openings(afloat);
          return { ...draft, map: afloat, arena: new Arena(afloat) };
        }
        const under = pack.under?.();
        const map = under ? dig(draft.map, under, rng) : draft.map;
        // Last of all, once it is known what else needs room or has to stay open.
        map.openings = openings(map);
        return { ...draft, map, arena: new Arena(map) };
      }
      onReject?.(faults[0]);
    } catch (e) {
      if (!(e instanceof Reject)) throw e;
      onReject?.(e.message);
    }
  }
  throw new Error(`No playable ${pack.name} could be made.`);
}

export function attempt(pack: MapPack, rng: Rng): Draft {
  const noise = makeNoise(rng), land = pack.land(rng, noise), sites = settle(pack, land, rng);
  const links = connect(pack, land, sites, rng, noise);
  const built = build(pack, land, sites, links, rng, noise);
  return { pack, land, sites, links, ...built };
}

// --- landmarks ---
/** How far a site reaches toward a point. */
function reach(s: Site, p: Pt) {
  const a = Math.atan2(p.y - s.y, p.x - s.x) - s.a, c = Math.abs(Math.cos(a)), n = Math.abs(Math.sin(a));
  return 0.5 * (Math.min(s.rx / (c || 1e-6), s.ry / (n || 1e-6)) + 1 / Math.hypot(c / s.rx, n / s.ry));
}
function settle(pack: MapPack, land: Land, rng: Rng) {
  const sites: Site[] = [], marks = pack.landmarks;
  for (const [id, mark] of Object.entries(pack.landmarks)) {
    let done = false;
    // Chosen once, so awkward versions turn up as often as easy ones.
    const plan = new Plan(rng);
    mark.versions[Math.floor(rng.next() * mark.versions.length)](plan);
    plan.finish();
    const { rx, ry } = plan.size;
    for (let i = 0; i < 120 && !done; i++) {
      const at = mark.place(land, rng, { rx, ry }), s: Site = { id, name: mark.name, plan, ...at, flip: !mark.upright && rng.chance(0.5), rx, ry };
      // Along the road, each place needs its own stretch, with space between for a blockage.
      const spot = mark.road && nearest(land.road, s).i, own = Math.min(rx * 0.6, 260);
      const stretch = !mark.road || sites.every((o) => !marks[o.id].road || Math.abs(nearest(land.road, o).i - Number(spot)) * STEP > own + Math.min(o.rx * 0.6, 260) + 190);
      const inside = s.x - rx * 0.8 > EDGE && s.y - ry > EDGE * 0.8 && s.x + rx * 0.8 < pack.w - EDGE && s.y + ry < pack.h - EDGE * 0.8;
      const room = sites.every((o) => mark.shore === o.id || gap(s, o) > reach(s, o) + reach(o, s) + 120)
        // Never three in a row or a column.
        && !aligned([...sites, s]);
      const dry = land.streams.every((q) => mark.shore || !q.pts.some((p, k) => k % 4 === 0 && gap(p, s) < reach(s, p) + 40)) || id in land.fixed;
      const off = mark.road === 'end' || !land.road.some((p, k) => k % 4 === 0 && gap(p, s) < reach(s, p) + land.roadWidth + (mark.road ? -22 : 40));
      if (inside && stretch && room && dry && off) { sites.push(s); done = true; }
    }
    need(done, `no room for ${id}`);
  }
  const by = (id: string) => sites.find((s) => s.id === id)!;
  need(gap(by(pack.start), by(pack.exit.id)) > pack.exit.distance, 'exit too close');
  return sites;
}
export function aligned(sites: readonly Pt[]) {
  for (const k of ['x', 'y'] as const) {
    const v = sites.map((s) => s[k]).sort((a, b) => a - b);
    for (let i = 2; i < v.length; i++) if (v[i] - v[i - 2] < 56) return true;
  }
  return false;
}

/** Whether two joined places are nearly the same size and shape. */
export function alike(l: Link, sites: readonly Site[]) {
  if (l.a === l.b) return false;
  const [p, q] = [l.a, l.b].map((id) => sites.find((s) => s.id === id)!);
  return Math.abs(Math.log(p.rx * p.ry / (q.rx * q.ry))) < 0.03 && Math.abs(Math.log(p.rx / p.ry / (q.rx / q.ry))) < 0.03;
}

// --- trails ---
const crosses = (a: Pt, b: Pt, c: Pt, d: Pt) => {
  const o = (p: Pt, q: Pt, r: Pt) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x) > 0;
  return o(a, b, c) !== o(a, b, d) && o(c, d, a) !== o(c, d, b);
};
/** Which places are joined, before any trail is found: near neighbours first, then enough extra to leave loops. */
function connect(pack: MapPack, land: Land, sites: Site[], rng: Rng, noise: Noise) {
  const links: Link[] = [], marks = pack.landmarks;
  // The road joins whatever stands along it.
  const along = sites.filter((s) => marks[s.id].road).map((s) => ({ s, i: nearest(land.road, s).i })).sort((a, b) => a.i - b.i);
  need(along[0].s.id === pack.start && along[along.length - 1].s.id === pack.exit.id, 'road out of order');
  for (let k = 0; k + 1 < along.length; k++) {
    const a = along[k], b = along[k + 1];
    links.push({ a: a.s.id, b: b.s.id, pts: land.road.slice(k ? a.i : 0, b.i + 1), r: land.roadWidth, road: true, open: [a, b].every((o) => o.s.id === pack.start || pack.free.includes(o.s.id)) });
  }
  // Two short drives off the road to each place beside it, so neither is a dead end.
  for (const { s, i } of along) if (marks[s.id].road === 'beside') {
    const room = Math.round(Math.min(s.rx * 0.6, 260) / 14);
    for (const k of [clamp(i - room, 2, land.road.length - 2), clamp(i + room, 2, land.road.length - 2)]) {
      const p = land.road[k], d = gap(p, s), t = Math.min(1, reach(s, p) * 0.55 / d);
      links.push({ a: s.id, b: s.id, pts: smooth([p, { x: s.x + (p.x - s.x) * t, y: s.y + (p.y - s.y) * t }], 14, 0), r: TRAIL + 10, road: false, open: true });
    }
  }
  const joined = (a: string, b: string) => links.some((l) => (l.a === a && l.b === b) || (l.a === b && l.b === a)) || marks[a].shore === b || marks[b].shore === a;
  const pairs = sites.flatMap((a, i) => sites.slice(i + 1).map((b) => ({ a, b, d: gap(a, b) - (reach(a, b) + reach(b, a)) * 0.6, close: true })));
  for (const p of pairs) p.close = !sites.some((c) => c !== p.a && c !== p.b && Math.max(gap(p.a, c), gap(p.b, c)) < gap(p.a, p.b) * 0.96);
  pairs.sort((p, q) => Number(q.close) - Number(p.close) || p.d - q.d);
  const cost = terrainCost(pack, land, noise), cols = Math.ceil(pack.w / COARSE), worn = new Uint8Array(cost.length);
  /** How far outside each place every cell is. */
  const out = new Map(sites.map((s) => [s, Float32Array.from(cost, (_, i) => { const p = middle(i, cols); return gap(s, p) - reach(s, p); })]));
  const lines: [Pt, Pt, string, string][] = [];
  const lay = (a: Site, b: Site) => {
    if (joined(a.id, b.id) || lines.some(([p, q, x, y]) => x !== a.id && x !== b.id && y !== a.id && y !== b.id && crosses(p, q, a, b))) return;
    const found = trail(cost, cols, out, worn, a, b, rng);
    if (!found) return;
    found.pts.forEach((q, k) => {
      const r = Math.ceil((TRAIL * 2 + 80) / COARSE), cx = Math.floor(q.x / COARSE), cy = Math.floor(q.y / COARSE);
      if (k % 3 === 0) for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) if (x >= 0 && x < cols && worn[y * cols + x] === 0 && gap(middle(y * cols + x, cols), q) < TRAIL * 2 + 80) worn[y * cols + x] = 1;
    });
    links.push({ a: a.id, b: b.id, ...found, r: TRAIL + rng.range(-4, 8), road: false, open: false });
    lines.push([a, b, a.id, b.id]);
  };
  for (const p of pairs) if (p.close) lay(p.a, p.b);
  // Every place needs two ways in, so wherever losing one link would cut the map in two, join the halves again.
  for (let i = 0; i < 6; i++) {
    const half = severed(links, sites, joined);
    if (!half) break;
    const before = links.length;
    for (const p of pairs) if (half.has(p.a.id) !== half.has(p.b.id) && links.length === before) lay(p.a, p.b);
    need(links.length > before, 'a dead end');
  }
  need(!severed(links, sites, joined), 'a dead end');
  for (const p of pairs) if (links.filter((l) => !l.open).length < 11 && p.d < 1300) lay(p.a, p.b);
  for (const l of links) if (!l.road && !l.open) need(straightest(l.pts, 13) < 470, 'trail too straight');
  need(!links.some((l) => alike(l, sites)), 'neighbours alike');
  return links;
}
/** The places cut off from the start if some one link were lost, or undefined if there is always another way. */
function severed(links: Link[], sites: Site[], joined: (a: string, b: string) => boolean) {
  const real = links.filter((l) => l.a !== l.b), pair = (l: Link, a: string, b: string) => (l.a === a && l.b === b) || (l.a === b && l.b === a);
  for (const lost of [undefined, ...real]) {
    const seen = new Set([sites[0].id]);
    for (const at of seen) for (const s of sites) if (!seen.has(s.id) && joined(at, s.id) && !(lost && pair(lost, at, s.id))) seen.add(s.id);
    if (seen.size < sites.length) return seen;
  }
  return undefined;
}
function terrainCost(pack: MapPack, land: Land, noise: Noise) {
  const cols = Math.ceil(pack.w / COARSE), rows = Math.ceil(pack.h / COARSE), cost = new Float32Array(cols * rows);
  for (let i = 0; i < cost.length; i++) {
    const p = { x: (i % cols + 0.5) * COARSE, y: (Math.floor(i / cols) + 0.5) * COARSE };
    let c = 1 + 5 * Math.max(0, noise(p.x / 210, p.y / 210) - 0.35) + 2 * noise(p.x / 90 + 7, p.y / 90);
    for (const r of land.ridges) { const e = oval(r, p, noise); if (Math.abs(e) < 70) c += 5; }
    if (p.x < EDGE || p.y < EDGE || p.x > pack.w - EDGE || p.y > pack.h - EDGE) c = 0;
    for (const o of land.pools) if (oval(o, p, noise) < 90) c = 0;
    cost[i] = c;
  }
  const paint = (pts: Pt[], r: number, set: (c: number) => number) => {
    for (let k = 0; k < pts.length; k += 2) for (let y = Math.floor((pts[k].y - r) / COARSE); y <= (pts[k].y + r) / COARSE; y++) for (let x = Math.floor((pts[k].x - r) / COARSE); x <= (pts[k].x + r) / COARSE; x++) {
      if (x < 0 || y < 0 || x >= cols || y >= rows || Math.hypot((x + 0.5) * COARSE - pts[k].x, (y + 0.5) * COARSE - pts[k].y) > r) continue;
      cost[y * cols + x] = set(cost[y * cols + x]);
    }
  };
  // Creeks are crossed squarely or not at all, and the road never.
  for (const s of land.streams) if (s.r > WIDE) paint(s.pts, s.r + 60, () => 0); else paint(s.pts, 55, (c) => c && Math.max(c, 16));
  paint(land.road, land.roadWidth + 90, () => 0);
  return cost;
}
const middle = (i: number, cols: number) => ({ x: (i % cols + 0.5) * COARSE, y: (Math.floor(i / cols) + 0.5) * COARSE });
function trail(base: Float32Array, cols: number, outside: Map<Site, Float32Array>, worn: Uint8Array, a: Site, b: Site, rng: Rng) {
  const cost = base.slice(), da = outside.get(a)!, db = outside.get(b)!;
  const within = (s: Site, p: Pt, pad: number) => gap(s, p) < reach(s, p) + pad;
  for (const [s, d] of outside) if (s !== a && s !== b) for (let i = 0; i < cost.length; i++) if (d[i] < 110) cost[i] = 0;
  for (let i = 0; i < cost.length; i++) {
    if (da[i] < -20 || db[i] < -20) cost[i] = 1;
    // Trails keep apart, except where they set out from the same place.
    else if (cost[i] && worn[i]) cost[i] = da[i] < 130 || db[i] < 130 ? cost[i] + 9 : 0;
  }
  const cell = (s: Pt) => Math.floor(s.y / COARSE) * cols + Math.floor(s.x / COARSE), way = route(cost, cols, cell(a), cell(b));
  if (!way || way.length > 85) return undefined;
  const pts = way.filter((_, i) => i % 3 === 0 || i === way.length - 1).map((c) => middle(c, cols));
  const line = wobble(smooth(pts, 14), 21, rng.range(300, 420), rng.range(0, 6.28));
  // Keep only what lies outside both places, reaching just inside each edge.
  const from = line.findIndex((p) => !within(a, p, -50)), to = line.findIndex((p, i) => i > from && within(b, p, -50));
  const out = line.slice(Math.max(0, from), to < 0 ? line.length : to + 1);
  return out.length * STEP > 190 ? { pts: out, whole: line } : undefined;
}
/** Roughly how far outside an oval a point is, with a ragged edge. */
function oval(o: { x: number; y: number; rx: number; ry: number; a: number }, p: Pt, noise: Noise) {
  const c = Math.cos(o.a), s = Math.sin(o.a), dx = p.x - o.x, dy = p.y - o.y, u = (dx * c + dy * s) / o.rx, v = (dy * c - dx * s) / o.ry, k = Math.hypot(u, v);
  const t = Math.atan2(v, u), rag = 1 + 0.26 * (noise(Math.cos(t) * 1.6 + 20, Math.sin(t) * 1.6 + 20 + o.rx * 0.01) - 0.5);
  return (k - rag) * Math.min(o.rx, o.ry);
}

// --- the ground itself ---
function build(pack: MapPack, land: Land, sites: Site[], links: Link[], rng: Rng, noise: Noise): { map: WorldMap; arena: Arena; uppers: Upper[] } {
  const cols = Math.ceil(pack.w / FIELD), rows = Math.ceil(pack.h / FIELD), n = cols * rows;
  const walk = new Uint8Array(n), hard = new Uint8Array(n).fill(1), wet = new Float32Array(n), worn = new Float32Array(n), rock = new Float32Array(n), swift = new Uint8Array(n);
  const each = (x: number, y: number, rx: number, ry: number, fn: (i: number, px: number, py: number) => void) => {
    for (let j = Math.max(0, Math.floor((y - ry) / FIELD)); j <= Math.min(rows - 1, (y + ry) / FIELD); j++) for (let i = Math.max(0, Math.floor((x - rx) / FIELD)); i <= Math.min(cols - 1, (x + rx) / FIELD); i++) fn(j * cols + i, (i + 0.5) * FIELD, (j + 0.5) * FIELD);
  };
  const dry = pack.low && new Uint8Array(n);
  const blocks: Block[] = [], paint: Paint[] = [], lamps: Lamp[] = [], decor: Decor[] = [], gates: Gate[] = [];
  const bumpy = (x: number, y: number) => (noise(x / 62 + 11, y / 62) - 0.5) * 34 + (noise(x / 27, y / 27 + 31) - 0.5) * 12;

  // Creeks and drops first, so trails can cut through them.
  for (const s of land.streams) for (let k = 0; k < s.pts.length; k++) {
    const p = s.pts[k], r = s.r + 7 * Math.sin(k * 0.21);
    each(p.x, p.y, r + 12, r + 12, (i, x, y) => { if (swift[i] && wet[i] === 1) return; const d = Math.hypot(x - p.x, y - p.y); if (d < r) { hard[i] = 0; swift[i] = 1; } if (d < r + 8) wet[i] = Math.max(wet[i], clamp((r + 8 - d) / 16, 0, 1)); });
  }
  for (const o of land.ridges) each(o.x, o.y, o.rx * 1.3, o.rx * 1.3, (i, x, y) => {
    const e = oval(o, { x, y }, noise);
    if (e < 0) rock[i] = 0.45;
    // Infected scramble up where the drop has crumbled. Undergrowth still stops the player there.
    if (Math.abs(e) < 17) { hard[i] = Number(noise(x / 105 + 41, y / 105) > 0.52); rock[i] = 1; }
  });
  const marsh = new Uint8Array(n);
  for (const o of land.pools) each(o.x, o.y, o.rx * 1.35, o.rx * 1.35, (i, x, y) => {
    const e = oval(o, { x, y }, noise);
    if (e < 12) { hard[i] = 1; swift[i] = 0; wet[i] = clamp((12 - e) / 40, 0, 1); walk[i] = 1; marsh[i] = 1; }
    else if (e < 66 + bumpy(x, y)) walk[i] = 1;
  });

  // Places, cleared to fit what stands in them.
  const placed = sites.map((s) => ({ s, at: s.plan.placed(s.x, s.y, s.a, s.flip), margin: s.plan.margin }));
  // Upper floors have a chance of their own, so drawing one never changes the ground.
  const uppers = sites.flatMap((s): Upper[] => {
    if (!s.plan.above) return [];
    const q = new Plan(new Rng(Math.floor(s.x * 7 + s.y * 13)));
    s.plan.above(q);
    const { blocks, paint, lamps, decor } = q.placed(s.x, s.y, s.a, s.flip);
    return [{ id: s.id, blocks, paint, lamps, decor }];
  });
  const level = (at: ReturnType<Plan['placed']>, margin: number, x: number, y: number, rx: number, ry: number) => {
    const r = Math.max(rx, ry) + 30;
    each(x, y, r, r, (i, px, py) => {
      const m = margin + bumpy(px, py) + 6;
      if (at.blocks.some((b) => !b.wild && Math.abs(b.x - px) < b.hw + b.hh + b.r + m && Math.abs(b.y - py) < b.hw + b.hh + b.r + m && blockDistance(b, px, py) < m)
        || at.clearings.some((o) => Math.hypot(o.x - px, o.y - py) < o.r + bumpy(px, py) * 1.6)) { walk[i] = 1; worn[i] = Math.max(worn[i], 0.3); if (!wet[i]) hard[i] = 1; }
    });
    // Boards keep feet dry, and nothing grows up through them.
    for (const f of at.paint) { const b: Block = { kind: '', x: f.x, y: f.y, hw: f.hw, hh: f.hh, a: f.a, r: 6 }; each(f.x, f.y, f.hw + f.hh, f.hw + f.hh, (i, px, py) => { if (blockDistance(b, px, py) < 0) { wet[i] = 0; swift[i] = 0; hard[i] = 1; walk[i] = 1; if (dry) dry[i] = 1; } }); }
    blocks.push(...at.blocks); paint.push(...at.paint); lamps.push(...at.lamps); decor.push(...at.decor);
  };
  for (const { s, at, margin } of placed) level(at, margin, s.x, s.y, s.rx, s.ry);

  // Trails and the road, with bridges over quick water.
  const carve = (pts: Pt[], r: number, wear: number) => pts.forEach((p, k) => {
    const w = r + (noise(p.x / 120 + 3, p.y / 120) - 0.5) * 18;
    each(p.x, p.y, w + 14, w + 14, (i, x, y) => {
      const d = Math.hypot(x - p.x, y - p.y) - bumpy(x, y) * 0.35;
      if (d < w) { walk[i] = 1; if (!wet[i]) { hard[i] = 1; rock[i] = Math.min(rock[i], 0.45); } }
      worn[i] = Math.max(worn[i], wear * clamp((w * 0.95 - d) / (w * 0.7), 0, 1));
    });
    const q = pts[Math.min(k + 1, pts.length - 1)], o = pts[Math.max(0, k - 1)], a = Math.atan2(q.y - o.y, q.x - o.x);
    if (land.streams.some((s) => nearest(s.pts, p).d < s.r + 26) && !land.pools.some((l) => oval(l, p, noise) < 20)) {
      const c = [0.24 + rng.range(-0.03, 0.03), 0.18, 0.12] as const;
      if (!pack.planks) paint.push({ x: p.x, y: p.y, hw: 6.2, hh: 47, a, c });
      // Laid first, so it passes under any deck it meets.
      else paint.unshift({ x: p.x, y: p.y, hw: 47, hh: 6.2, a: a + Math.PI / 2, c, boards: true, look: pack.planks });
      each(p.x, p.y, 50, 50, (i, x, y) => { if (Math.hypot(x - p.x, y - p.y) < 46) { hard[i] = 1; wet[i] = 0; swift[i] = 0; walk[i] = 1; if (dry) dry[i] = 1; } });
    }
  });
  // Each trail starts exactly where the ground cleared around one place ends, and stops where the next begins.
  const by = (id: string) => sites.find((s) => s.id === id)!, open = walk.slice();
  for (const l of links) if (l.whole) {
    const inside = (p: Pt, s: Site) => gap(p, s) < reach(s, p) + 60 && open[Math.floor(p.y / FIELD) * cols + Math.floor(p.x / FIELD)] === 1;
    const a = l.whole.findLastIndex((p) => inside(p, by(l.a))), b = l.whole.findIndex((p, i) => i > a && inside(p, by(l.b)));
    need(a >= 0 && b - a > 11, 'places too close');
    l.pts = l.whole.slice(Math.max(0, a - 2), b + 3);
  }
  for (const l of links) carve(l.pts, l.r, l.road ? 1 : 0.72);
  if (dry) for (const l of links) if (l.road || l.a === l.b) for (const p of l.pts) each(p.x, p.y, l.r + 8, l.r + 8, (i, x, y) => { if (Math.hypot(x - p.x, y - p.y) < l.r + 8) dry[i] = 1; });

  // Pockets off the trails, each with something in it.
  const pockets = links.filter((l) => !l.open && !l.road).flatMap((l) => [0.22, 0.78].map((t) => ({ l, k: Math.floor(l.pts.length * t) }))).filter(() => rng.chance(0.42));
  for (const { l, k } of pockets.slice(0, 7)) {
    const p = l.pts[k], q = l.pts[k + 1], g = gap(p, q), side = rng.chance(0.5) ? 1 : -1, at = { x: p.x - (q.y - p.y) / g * 118 * side, y: p.y + (q.x - p.x) / g * 118 * side };
    const crowded = at.x < EDGE || at.y < EDGE || at.x > pack.w - EDGE || at.y > pack.h - EDGE || sites.some((s) => gap(s, at) < reach(s, at) + 170)
      || links.some((o) => o !== l && nearest(o.pts, at).d < 230) || land.streams.some((s) => nearest(s.pts, at).d < 170) || land.ridges.some((o) => Math.abs(oval(o, at, noise)) < 130);
    if (crowded) continue;
    const plan = new Plan(rng);
    pack.finds[Math.floor(rng.next() * pack.finds.length)](plan);
    plan.finish();
    level(plan.placed(at.x, at.y, rng.range(0, 6.28), false), 40, at.x, at.y, 130, 130);
  }
  // The road runs on past the end of the walkable ground, so the way out can be seen.
  land.road.forEach((p) => each(p.x, p.y, 78, 78, (i, x, y) => { worn[i] = Math.max(worn[i], clamp((62 + (noise(x / 46 + 9, y / 46) - 0.5) * 30 - Math.hypot(x - p.x, y - p.y)) / 30, 0, 1)); }));
  const tracks = ruts(land.road, wet, each);
  // Whatever looks like road can be walked on, as far as the road is open. Past that it only looks like one.
  const cell = (p: Pt) => clamp(Math.floor(p.y / FIELD), 0, rows - 1) * cols + clamp(Math.floor(p.x / FIELD), 0, cols - 1);
  const shutAt = land.road.findIndex((p, i) => i > 20 && !walk[cell(p)]), drive = shutAt < 0 ? land.road : land.road.slice(0, Math.max(1, shutAt - 8)), bare = new Uint8Array(n);
  drive.forEach((p) => each(p.x, p.y, 78, 78, (i, x, y) => { if (worn[i] > 0.3 && hard[i] && !swift[i] && Math.hypot(x - p.x, y - p.y) < 78) walk[i] = 1; }));
  if (shutAt >= 0) land.road.slice(shutAt).forEach((p) => each(p.x, p.y, 90, 90, (i) => { bare[i] = 1; }));
  // Where the road gives out, a tree has come down across it.
  const head = land.road[0], on = land.road[3], back = Math.atan2(head.y - on.y, head.x - on.x), stop = { x: head.x + Math.cos(back) * 62, y: head.y + Math.sin(back) * 62 };
  if (!blocks.some((b) => blockDistance(b, stop.x, stop.y) < 100)) blocks.push({ kind: 'fallen', ...stop, r: 15, hw: 84, hh: 0, a: back + Math.PI / 2 + 0.16, low: true });

  // Quick water shows it: white streaks along the current, and broken rock down both banks and across the pond's mouth.
  const isSwift = (x: number, y: number) => swift[clamp(Math.floor(y / FIELD), 0, rows - 1) * cols + clamp(Math.floor(x / FIELD), 0, cols - 1)] === 1;
  for (const s of land.streams) for (let k = 1; k + 1 < s.pts.length; k++) {
    const p = s.pts[k], a = Math.atan2(s.pts[k + 1].y - s.pts[k - 1].y, s.pts[k + 1].x - s.pts[k - 1].x);
    if (!isSwift(p.x, p.y)) continue;
    const at = (o: number) => ({ x: p.x - Math.sin(a) * o, y: p.y + Math.cos(a) * o });
    if (k % 2 === 0) decor.push({ kind: 'rapid', ...at(rng.range(-0.6, 0.6) * s.r), r: rng.range(9, 17), a });
    for (const side of [-1, 1]) if (rng.chance(0.5)) { const q = at(side * (s.r + rng.range(5, 13))); if (!isSwift(q.x, q.y)) decor.push({ kind: 'bank', ...q, r: rng.range(6, 12), a: rng.range(0, 6) }); }
    const mouth = [s.pts[k - 1], s.pts[k + 1]].some((q) => !isSwift(q.x, q.y) && land.pools.some((o) => oval(o, q, noise) < 16));
    if (mouth) for (let o = -s.r - 6; o <= s.r + 6; o += 9) decor.push({ kind: 'bank', ...at(o), r: rng.range(7, 11), a: rng.range(0, 6) });
  }

  // None of it lies on a deck built out over the water.
  if (dry) decor.splice(0, decor.length, ...decor.filter((d) => (d.kind !== 'bank' && d.kind !== 'rapid') || !dry[cell(d)]));

  for (let i = 0; i < n; i++) {
    const x = i % cols, y = Math.floor(i / cols);
    if (!hard[i] || x < 4 || y < 4 || x > cols - 5 || y > rows - 5) walk[i] = 0;
  }
  trim(walk, hard, cols, rows);
  fill(walk, hard, cols);
  const terrain: Terrain = { cols, rows, walk: scaled(signedDistance(walk, cols, rows)), hard: scaled(signedDistance(hard, cols, rows)), wet, pixels: new Uint8Array(n * 4), tracks };
  const rafts = pack.rafts?.(land, sites);
  if (dry) soak(terrain, pack, land, sites, dry, swift, noise, rafts ?? []);

  // A fence that runs off into the woods has to reach them, not stop in the middle of a clearing.
  const wild = blocks.filter((b) => b.wild), joined = (b: Block) => wild.filter((o) => o !== b && gap(o, b) < o.hw + b.hw + 14).length;
  need(wild.every((b) => joined(b) > 1 || sample(terrain, terrain.walk, b.x, b.y) < 0), 'fence ends in the open');

  // Blockages, dearer the further they are from the start.
  const depth = distances(pack, links);
  for (const l of links) if (!l.open) {
    const kind = pack.barrier({ a: l.a, b: l.b, road: l.road, bridge: l.pts.some((p) => land.streams.some((s) => nearest(s.pts, p).d < 24)), ridge: l.pts.some((p) => land.ridges.some((o) => Math.abs(oval(o, p, noise)) < 20)) }, rng);
    const at = choke(l, terrain, blocks, land, kind === 'logjam', kind === 'rockfall' ? (p) => land.ridges.some((o) => Math.abs(oval(o, p, noise)) < 60) : undefined);
    need(at, 'nowhere to block a trail');
    const step = Math.min(depth.get(l.a) ?? 9, depth.get(l.b) ?? 9), gate: Gate = { kind, x: at!.x, y: at!.y, a: at!.a, span: at!.span, price: PRICES[clamp(step, 0, 4)], blocks: [], shut: BARRIERS[kind].shut };
    gate.blocks = BARRIERS[kind].build(gate, rng).map((b) => ({ ...b, gate }));
    l.gate = gate;
    gates.push(gate);
    blocks.push(...gate.blocks);
  }

  const map: WorldMap = {
    w: pack.w, h: pack.h, start: { x: 0, y: 0 }, blocks, stations: [], gates, decor, paint, lamps, terrain, road: land.road.map((p) => ({ ...p })), rafts, cast: pack.cast, weather: pack.weather, art: pack.art,
    places: sites.map((s) => ({ id: s.id, name: s.name, x: s.x, y: s.y, rx: s.rx, ry: s.ry, fog: pack.landmarks[s.id].fog ?? 1 })),
  };
  map.stations = stock(pack, placed.map((p) => ({ id: p.s.id, spots: p.at.spots })), depth, tolls(pack, links), rng, (x, y) => blocks.reduce((d, b) => Math.abs(b.x - x) < 200 && Math.abs(b.y - y) < 200 ? Math.min(d, blockDistance(b, x, y)) : d, sample(terrain, terrain.walk, x, y)));
  for (const s of map.stations) {
    const wide = s.id === 'bench' ? [43, 17] : s.id === 'grindstone' ? [23, 20] : s.id === 'still' ? [48, 27] : [21, 14];
    blocks.push({ kind: s.id, x: s.x, y: s.y, r: 0, hw: wide[0], hh: wide[1], a: s.a ?? 0, low: true });
  }
  // The run begins outside the front door.
  const home = sites.find((s) => s.id === pack.start)!, first = nearest(land.road, home);
  map.start = { ...land.road[Math.min(first.i + 4, land.road.length - 1)] };

  const built = blocks.length;
  grow(map, rng, noise, bare);
  // Nothing grows where the logs come up.
  if (terrain.raft) {
    const { raft } = terrain, clear = (b: Block) => sample(terrain, raft, b.x, b.y) < 17 - b.r;
    // A tree in their way stands back to the edge of them, so growth that stops anyone still has one in it.
    for (const b of blocks.slice(built)) for (let k = 0; k < 12 && b.kind === 'tree' && !clear(b); k++) {
      const dx = sample(terrain, raft, b.x + 9, b.y) - sample(terrain, raft, b.x - 9, b.y), dy = sample(terrain, raft, b.x, b.y + 9) - sample(terrain, raft, b.x, b.y - 9), d = Math.hypot(dx, dy) || 1;
      b.x -= dx / d * 6; b.y -= dy / d * 6;
    }
    blocks.splice(0, blocks.length, ...blocks.filter((b, i) => (i < built && b.kind !== 'rock') || (clear(b) && (b.kind !== 'tree' || sample(terrain, terrain.walk, b.x, b.y) < -b.r - 2))));
    // Growth left bare by that gets a slim one of its own, deep in it if there is room.
    const trees = blocks.filter((b) => b.kind === 'tree');
    for (const edge of [-28, -13]) for (let i = 0; i < raft.length; i++) {
      const d = terrain.walk[i], x = (i % terrain.cols + 0.5) * FIELD, y = (Math.floor(i / terrain.cols) + 0.5) * FIELD;
      if (raft[i] > 7 || raft[i] < -140 || d > edge || d < -60 || terrain.hard[i] < 24 || bare[i] || trees.some((b) => Math.hypot(b.x - x, b.y - y) < 86)) continue;
      const tree: Block = { kind: 'tree', x, y, r: 9, hw: 0, hh: 0, a: rng.range(0, 6) };
      trees.push(tree); blocks.push(tree);
    }
    need(rafts!.every((l) => l.every((p) => blocks.every((b) => b.gate || Math.abs(b.x - p.x) > 400 || Math.abs(b.y - p.y) > 400 || blockDistance(b, p.x, p.y) > 12.5))), 'logs run into something');
  }
  if (terrain.flood) { shoal(map, true); shoal(map, false); }
  drawGround(terrain, wet, swift, worn, rock, bare);
  mirror(map, rng.chance(0.5), rng.chance(0.5), sites, links, uppers);
  const arena = new Arena(map);
  // After the flip, so no arrow points the wrong way.
  map.decor.push(...signs(map, arena));
  return { map, uppers, arena };
}
/**
 * Opens the thin tongues and scraps of growth that stick out over open ground. Too narrow for a tree, they looked like
 * something to walk over. A narrow strip that keeps two places apart stays, and `grow` puts trees along it.
 */
function trim(walk: Uint8Array, hard: Uint8Array, cols: number, rows: number, narrow = 5) {
  const deep = signedDistance(walk, cols, rows), core = new Uint8Array(walk.length);
  for (let i = 0; i < core.length; i++) core[i] = Number(!walk[i] && deep[i] <= -narrow);
  const reach = signedDistance(core, cols, rows), thin = (i: number) => !walk[i] && hard[i] === 1 && reach[i] < -narrow - 0.5, seen = new Uint8Array(walk.length);
  const edge = (i: number) => { const x = i % cols, y = Math.floor(i / cols); return x < 8 || y < 8 || x > cols - 9 || y > rows - 9; };
  const around = [-1, 1, -cols, cols, -cols - 1, 1 - cols, cols - 1, cols + 1];
  for (let s = 0; s < walk.length; s++) if (!seen[s] && !edge(s) && thin(s)) {
    const cells = [s], held = new Set<number>();
    let framed = false;
    seen[s] = 1;
    for (const c of cells) for (const o of around) {
      const q = c + o;
      if (edge(q)) framed = true;
      else if (thin(q)) { if (!seen[q]) { seen[q] = 1; cells.push(q); } }
      else if (!walk[q]) held.add(q);
    }
    // Held in one place it is a tongue. Held in two it is a strip with something on either side.
    let ends = 0;
    for (const h of held) {
      ends++;
      const run = [h];
      held.delete(h);
      for (const c of run) for (const o of around) if (held.delete(c + o)) run.push(c + o);
    }
    if (!framed && ends < 2) for (const c of cells) walk[c] = 1;
  }
}
/** Works out what a flood covers: the low ground and every river, less whatever stands above it. */
function soak(t: Terrain, pack: MapPack, land: Land, sites: Site[], dry: Uint8Array, swift: Uint8Array, noise: Noise, rafts: Pt[][]) {
  const n = t.cols * t.rows, under = new Uint8Array(n), wide = land.streams.filter((s) => s.r > WIDE), afloat = new Uint8Array(n);
  // How far from a wide river still matters, and the box around each place, so most cells need no measuring.
  const banks = wide.map((s) => ({ s, top: Math.min(...s.pts.map((p) => p.y)) - s.r - 500 })), around = sites.map((s) => ({ s, far: Math.hypot(s.rx, s.ry) + 30 }));
  for (let i = 0; i < n; i++) {
    const x = (i % t.cols + 0.5) * FIELD, y = (Math.floor(i / t.cols) + 0.5) * FIELD;
    if (dry[i]) continue;
    if (swift[i]) { under[i] = 1; continue; }
    let river = Infinity;
    // Neighbouring points along a river are close together, so every sixth is near enough.
    for (const { s, top } of banks) if (y > top) for (let k = 0; k < s.pts.length; k += 6) river = Math.min(river, Math.hypot(s.pts[k].x - x, s.pts[k].y - y) - s.r);
    const place = around.find(({ s, far }) => Math.abs(s.x - x) < far && Math.abs(s.y - y) < far && gap(s, { x, y }) < reach(s, { x, y }) + 30)?.s.id;
    if (!pack.low!({ river, place, noise: noise(x / 190 + 5, y / 190 + 90) })) continue;
    under[i] = 1;
    if (pack.pools && t.walk[i] > 0) t.wet[i] = Math.max(t.wet[i], pack.pools({ place, noise: noise(x / 120 + 33, y / 120 + 7) * 0.8 + noise(x / 40, y / 40 + 60) * 0.2 }));
  }
  t.flood = scaled(signedDistance(under, t.cols, t.rows));
  for (let i = 0; i < n; i++) t.flood[i] = Math.min(SWELL, t.flood[i]);
  for (const line of rafts) for (const p of line) for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) {
    const cx = Math.floor(p.x / FIELD) + x, cy = Math.floor(p.y / FIELD) + y;
    if (cx >= 0 && cy >= 0 && cx < t.cols && cy < t.rows && Math.hypot((cx + 0.5) * FIELD - p.x, (cy + 0.5) * FIELD - p.y) < RAFT) afloat[cy * t.cols + cx] = 1;
  }
  if (rafts.length) t.raft = scaled(signedDistance(afloat, t.cols, t.rows));
}
/**
 * Lays shoals through deep floodwater, so high water never cuts anyone off on a patch of dry ground. Every place that stays
 * dry or shallow can be waded to from the rest, first as things stand with each blockage shut, then with them all cleared.
 */
function shoal(map: WorldMap, shut: boolean) {
  const t = map.terrain!, { cols, rows } = t, n = cols * rows, flood = t.flood!, body = 12, open = new Uint8Array(n);
  for (let i = 0; i < n; i++) open[i] = t.walk[i] >= body ? 1 : 0;
  for (const b of map.blocks) {
    if (b.gate && !shut) continue;
    const far = Math.hypot(b.hw, b.hh) + b.r + body, x1 = Math.min(cols - 1, Math.floor((b.x + far) / FIELD)), y1 = Math.min(rows - 1, Math.floor((b.y + far) / FIELD));
    for (let y = Math.max(0, Math.floor((b.y - far) / FIELD)); y <= y1; y++) for (let x = Math.max(0, Math.floor((b.x - far) / FIELD)); x <= x1; x++) if (blockDistance(b, (x + 0.5) * FIELD, (y + 0.5) * FIELD) < body) open[y * cols + x] = 0;
  }
  const near = [-1, 1, -cols, cols], shallow = (i: number) => flood[i] <= FORD - body;
  const spread = (from: number, seen: Uint8Array, ok: (i: number) => boolean) => { const out = [from]; seen[from] = 1; for (const c of out) for (const d of near) { const o = c + d; if (o >= 0 && o < n && !seen[o] && open[o] && ok(o)) { seen[o] = 1; out.push(o); } } return out; };
  const done = new Uint8Array(n), dry = new Uint8Array(n), joined = new Uint8Array(n), from = new Int32Array(n).fill(-1);
  for (let s = 0; s < n; s++) {
    if (done[s] || !open[s]) continue;
    const all = spread(s, done, () => true);
    let best: number[] = [], parts = 0;
    for (const i of all) if (!dry[i] && shallow(i)) { const part = spread(i, dry, shallow); parts++; if (part.length > best.length) best = part; }
    if (parts < 2) continue;
    for (const i of best) joined[i] = 1;
    // Outward from the largest, crossing as little deep water as it can.
    let ring = best;
    const met = new Uint8Array(n);
    while (ring.length) {
      const next: number[] = [];
      for (const c of ring) {
        if (met[c]) continue;
        met[c] = 1;
        for (const d of near) { const o = c + d; if (o < 0 || o >= n || met[o] || joined[o] || !open[o]) continue; if (shallow(o)) { from[o] = c; ring.push(o); } else if (from[o] < 0) { from[o] = c; next.push(o); } }
      }
      ring = next;
    }
    for (const i of all) if (!joined[i] && shallow(i)) for (let c = i; c >= 0 && !joined[c]; c = from[c]) {
      joined[c] = 1;
      if (flood[c] <= FORD - body - 6) continue;
      const cx = c % cols, cy = Math.floor(c / cols);
      for (let y = Math.max(0, cy - 6); y <= Math.min(rows - 1, cy + 6); y++) for (let x = Math.max(0, cx - 6); x <= Math.min(cols - 1, cx + 6); x++) { const k = y * cols + x; flood[k] = Math.min(flood[k], FORD - body - 8 + Math.max(0, Math.hypot(x - cx, y - cy) * FIELD - 10)); }
    }
  }
}
const scaled = (f: Float32Array) => { for (let i = 0; i < f.length; i++) f[i] *= FIELD; return f; };

/** How many blockages stand between the start and each place. */
function distances(pack: MapPack, links: Link[]) { return spreadOut(pack, links, () => 1); }
/** What it costs at the least to open the way to each place, once every blockage has its price. */
const tolls = (pack: MapPack, links: Link[]) => spreadOut(pack, links, (l) => l.gate!.price);
function spreadOut(pack: MapPack, links: Link[], step: (l: Link) => number) {
  const out = new Map<string, number>([[pack.start, 0], ...pack.free.map((id) => [id, 0] as [string, number])]);
  for (let changed = true; changed;) {
    changed = false;
    const relax = (a: string, b: string, d: number) => { const v = (out.get(a) ?? Infinity) + d; if (v < (out.get(b) ?? Infinity)) { out.set(b, v); changed = true; } };
    for (const l of links) { const d = l.open ? 0 : step(l); relax(l.a, l.b, d); relax(l.b, l.a, d); }
    for (const [id, m] of Object.entries(pack.landmarks)) if (m.shore) { relax(id, m.shore, 0); relax(m.shore, id, 0); }
  }
  return out;
}

const sample = (t: Terrain, f: Float32Array, x: number, y: number) => f[clamp(Math.floor(y / FIELD), 0, t.rows - 1) * t.cols + clamp(Math.floor(x / FIELD), 0, t.cols - 1)];
/** The best place along a link for a blockage: narrow, clear of buildings and away from both ends. */
function choke(l: Link, t: Terrain, blocks: Block[], land: Land, bridge: boolean, want?: (p: Pt) => boolean) {
  let best: { x: number; y: number; a: number; span: number; score: number } | undefined;
  for (let i = 5; i < l.pts.length - 5; i++) {
    const p = l.pts[i], a = Math.atan2(l.pts[i + 2].y - l.pts[i - 2].y, l.pts[i + 2].x - l.pts[i - 2].x), nx = -Math.sin(a), ny = Math.cos(a);
    const out = [1, -1].map((s) => { for (let d = 10; d < 170; d += 6) if (sample(t, t.walk, p.x + nx * d * s, p.y + ny * d * s) < -14) return d; return 999; });
    if (out[0] + out[1] > 235) continue;
    if (blocks.some((b) => blockDistance(b, p.x, p.y) < 95)) continue;
    const wet = land.streams.some((s) => nearest(s.pts, p).d < 60), mid = Math.abs(i / l.pts.length - 0.5);
    if (wet !== bridge && !(bridge && best === undefined)) continue;
    const o = (out[0] - out[1]) / 2, score = mid * 160 + out[0] + out[1] + (want && !want(p) ? 400 : 0) + (wet !== bridge ? 900 : 0);
    if (!best || score < best.score) best = { x: p.x + nx * o, y: p.y + ny * o, a, span: (out[0] + out[1]) / 2, score };
  }
  return best;
}

/** One station within a single blockage, the other further out, first aid wherever the map keeps it, and the still far from all of them. */
function stock(pack: MapPack, places: { id: string; spots: (Pt & { a: number; only?: string })[] }[], depth: Map<string, number>, toll: Map<string, number>, rng: Rng, space: (x: number, y: number) => number): Station[] {
  const pick = <T,>(v: T[]) => v[Math.floor(rng.next() * v.length)], out: Station[] = [];
  const spots = (ok: (id: string) => boolean, only?: string) => places.filter((p) => ok(p.id)).flatMap((p) => p.spots.filter((s) => s.only === only).map((s) => ({ ...s, place: p.id })));
  const upgrades = rng.chance(0.5) ? ['bench', 'grindstone'] as const : ['grindstone', 'bench'] as const;
  const close = spots((id) => depth.get(id) === 1), beyond = spots((id) => (depth.get(id) ?? 0) >= 2 && id !== pack.exit.id);
  // The second is never dearer to reach than it has to be, so both can be had early. Where nothing is near enough, the cheapest will do.
  const most = Math.max(REACH, Math.min(...beyond.map((q) => toll.get(q.place)!))), far = beyond.filter((q) => toll.get(q.place)! <= most);
  need(close.length && far.length, 'no spot for a station');
  // Places first, then a spot there, so a place with many spots isn't chosen more often.
  const spread = (v: typeof close) => { const place = pick([...new Set(v.map((q) => q.place))]); return pick(v.filter((q) => q.place === place)); };
  const a = spread(close), b = spread(far), aid = pick(spots(() => true, 'aid'));
  out.push({ id: upgrades[0], x: a.x, y: a.y, a: a.a }, { id: upgrades[1], x: b.x, y: b.y, a: b.a }, { id: 'aid', x: aid.x, y: aid.y, a: aid.a });
  // Chosen last, so everything else stays where it was. It wants a place to itself far out, then any place to itself, then any free spot.
  // It is deeper than a bench, so there must be room to stand and to pass along the whole of at least one side.
  const side = (q: Pt & { a: number }, k: number) => [-34, 0, 34].every((u) => space(q.x + Math.cos(q.a) * u - Math.sin(q.a) * 53 * k, q.y + Math.sin(q.a) * u + Math.cos(q.a) * 53 * k) > 25);
  const open = [...far, ...close].filter((q) => out.every((s) => Math.hypot(s.x - q.x, s.y - q.y) > 170) && (side(q, 1) || side(q, -1)) && space(q.x, q.y) > 24), alone = open.filter((q) => q.place !== a.place && q.place !== b.place);
  const still = [alone.filter((q) => far.includes(q)), alone, open].find((v) => v.length);
  if (still) { const s = spread(still); out.push({ id: 'still', x: s.x, y: s.y, a: s.a }); }
  return out;
}

/** Fills everything between with trees, undergrowth and rocks. */
function grow(map: WorldMap, rng: Rng, noise: Noise, bare: Uint8Array) {
  const t = map.terrain!, size = 90, cols = Math.ceil(map.w / size), grid: Pt[][] = Array.from({ length: cols * Math.ceil(map.h / size) }, () => []);
  const spaced = (x: number, y: number, d: number) => {
    const cx = Math.floor(x / size), cy = Math.floor(y / size);
    for (let j = cy - 1; j <= cy + 1; j++) for (let i = cx - 1; i <= cx + 1; i++) for (const p of (i < 0 || i >= cols ? undefined : grid[j * cols + i]) ?? []) if (Math.hypot(p.x - x, p.y - y) < d) return false;
    return true;
  };
  /** Nothing takes root in the road, even past where anyone can walk. */
  const road = (x: number, y: number) => bare[Math.floor(y / FIELD) * t.cols + Math.floor(x / FIELD)] === 1;
  for (let i = 0; i < map.w * map.h / 2050; i++) {
    const x = rng.range(10, map.w - 10), y = rng.range(10, map.h - 10), d = sample(t, t.walk, x, y);
    if (d > -28 || sample(t, t.hard, x, y) < 24 || !spaced(x, y, 78 + 95 * Math.max(0, noise(x / 230, y / 230) - 0.35)) || road(x, y)) continue;
    grid[Math.floor(y / size) * cols + Math.floor(x / size)].push({ x, y });
    map.blocks.push({ kind: 'tree', x, y, r: rng.range(10, 16), hw: 0, hh: 0, a: rng.range(0, 6) });
  }
  // A stretch of growth with no tree near its edge reads as ground to walk on, so none is left without one.
  for (let j = 4; j < t.rows - 4; j++) for (let i = 4; i < t.cols - 4; i++) {
    const c = j * t.cols + i, d = t.walk[c], x = (i + 0.5) * FIELD + rng.range(-4, 4), y = (j + 0.5) * FIELD + rng.range(-4, 4);
    if (d > -14 || d < -60 || t.hard[c] < 24 || road(x, y)) continue;
    // In a strip too thin for a full tree, a slim one stands along the middle.
    const middle = [-2, -1, 1, 2].every((o) => t.walk[c + o] >= d && t.walk[c + o * t.cols] >= d);
    if ((d > -28 && !middle) || !spaced(x, y, 86)) continue;
    grid[Math.floor(y / size) * cols + Math.floor(x / size)].push({ x, y });
    map.blocks.push({ kind: 'tree', x, y, r: d > -28 ? rng.range(9, 11) : rng.range(10, 15), hw: 0, hh: 0, a: rng.range(0, 6) });
  }
  for (let i = 0; i < map.w * map.h / 900; i++) {
    const x = rng.range(0, map.w), y = rng.range(0, map.h), d = sample(t, t.walk, x, y), h = sample(t, t.hard, x, y);
    if (h < 8) { if (h > -14 && sample(t, t.wet, x, y) < 0.1 && x > 40 && y > 40 && x < map.w - 40 && y < map.h - 40) map.decor.push({ kind: 'crag', x, y, r: rng.range(8, 19), a: rng.range(0, 6) }); continue; }
    // Thickest right along the edge, where it has to read as a barrier.
    if (d < -4 && d > -170 && rng.chance(d > -34 ? 1 : 0.22) && !road(x, y)) map.decor.push({ kind: 'bush', x, y, r: rng.range(7, 15), a: rng.range(0, 6) });
  }
}
function drawGround(t: Terrain, wet: Float32Array, swift: Uint8Array, worn: Float32Array, rock: Float32Array, bare: Uint8Array) {
  for (let i = 0; i < wet.length; i++) {
    t.pixels[i * 4] = worn[i] * 255;
    // Water to wade fills the lower half of the range, and water to stay out of the upper half.
    t.pixels[i * 4 + 1] = (swift[i] ? 1 : clamp(wet[i], 0, 1) * 0.45) * 255;
    // Growth covers wherever nobody walks, so an edge can always be seen. Only the road past the gate is kept bare.
    t.pixels[i * 4 + 2] = clamp(0.5 - t.walk[i] / 70, 0, 1) * (bare[i] ? 1 - worn[i] : 1) * 255;
    t.pixels[i * 4 + 3] = rock[i] * 255;
  }
}
/** Where the wheels have run: each cell near the road learns how far it lies to one side of the middle. */
function ruts(road: Pt[], wet: Float32Array, each: (x: number, y: number, rx: number, ry: number, fn: (i: number, px: number, py: number) => void) => void) {
  const tracks = new Uint8Array(wet.length * 2), near = new Float32Array(wet.length).fill(Infinity);
  road.forEach((p, k) => {
    const a = road[Math.max(0, k - 1)], b = road[Math.min(road.length - 1, k + 1)], l = gap(a, b) || 1;
    each(p.x, p.y, 90, 90, (i, x, y) => {
      const d = Math.hypot(x - p.x, y - p.y);
      if (d >= near[i] || d > 90) return;
      near[i] = d;
      tracks[i * 2] = clamp(128 + ((x - p.x) * (a.y - b.y) + (y - p.y) * (b.x - a.x)) / l * 1.4, 0, 255);
      tracks[i * 2 + 1] = wet[i] > 0.02 ? 0 : clamp((78 - d) / 22, 0, 1) * 255;
    });
  });
  return tracks;
}
/** Flips the finished map, so the same bones never sit the same way round every run. */
function mirror(map: WorldMap, fx: boolean, fy: boolean, sites: Site[], links: Link[], uppers: Upper[]) {
  if (!fx && !fy) return;
  const seen = new Set<object>(), m = (fx ? -1 : 1) * (fy ? -1 : 1);
  const turn = (o: Pt & { a?: number }, facing = false) => {
    if (seen.has(o)) return;
    seen.add(o);
    if (fx) o.x = map.w - o.x;
    if (fy) o.y = map.h - o.y;
    if (o.a !== undefined) o.a = o.a * m + (facing && fy ? Math.PI : 0);
  };
  for (const list of [map.blocks, map.stations, map.gates, map.decor, map.paint, map.lamps, map.places, map.road ?? [], ...(map.rafts ?? []), [map.start]]) for (const o of list) turn(o);
  for (const g of map.gates) g.blocks.forEach((b) => turn(b));
  for (const u of uppers) for (const list of [u.blocks, u.paint, u.lamps, u.decor]) for (const o of list) turn(o);
  // Whatever has a front has to be turned round too, or a mirrored truck faces backwards.
  if (fx) for (const d of [...map.decor, ...map.blocks, ...uppers.flatMap((u) => [...u.blocks, ...u.decor])]) if (d.a !== undefined && !sided(d)) d.a += Math.PI;
  if (fy) for (const d of [...map.decor, ...map.blocks, ...uppers.flatMap((u) => [...u.blocks, ...u.decor])]) if (d.a !== undefined && sided(d)) d.a += Math.PI;
  for (const l of links) l.pts = l.pts.map((p) => ({ x: fx ? map.w - p.x : p.x, y: fy ? map.h - p.y : p.y }));
  for (const s of sites) turn(s);
  const t = map.terrain!, flip = <A extends Float32Array | Uint8Array>(f: A, wide: number) => {
    const out = f.slice() as A;
    for (let y = 0; y < t.rows; y++) for (let x = 0; x < t.cols; x++) for (let k = 0; k < wide; k++) out[(y * t.cols + x) * wide + k] = f[((fy ? t.rows - 1 - y : y) * t.cols + (fx ? t.cols - 1 - x : x)) * wide + k];
    return out;
  };
  t.walk = flip(t.walk, 1); t.hard = flip(t.hard, 1); t.wet = flip(t.wet, 1); t.pixels = flip(t.pixels, 4); t.tracks = flip(t.tracks, 2);
  if (t.flood) t.flood = flip(t.flood, 1);
  if (t.raft) t.raft = flip(t.raft, 1);
}
