import { clamp, type Rng } from '../core/math';
import { Arena } from './arena';
import type { Under } from './pack';
import { fill, gap, makeNoise, nearest, signedDistance, smooth, wobble } from './shape';
import { FIELD, blockDistance, type Block, type Decor, type Hatch, type HatchEnd, type Lamp, type Pt, type WorldMap } from './world';

/** How much is added below a map, and the bare rock between the two floors. */
export const DEPTH = 1240, SEAM = 40;
/** Half widths: the main gallery, the drifts off it, the rooms round each shaft, and the large room. */
const MAIN = 68, DRIFT = 60, SHAFT = 104, ROOM = { rx: 280, ry: 205 };
/** How far a drift swings out from the main gallery, how far to each side of a shaft it rejoins, and how far two of them overlap. */
const SWING = 335, SPAN = 420, LAP = 110;
const HATCH = 26, STAND = HATCH + 19;
const COLD = [0.34, 0.44, 0.52] as const, WARM = [0.8, 0.5, 0.23] as const;
const lamp = (x: number, y: number, radius: number, [r, g, b]: readonly [number, number, number], k = 1): Lamp => ({ x, y, radius, r: r * k, g: g * k, b: b * k });

/** Digs old workings beneath a finished map: one main gallery, drifts that loop off it, and hatches up to the places above. */
export function dig(map: WorldMap, under: Under, rng: Rng): WorldMap {
  for (let i = 0; i < 60; i++) {
    const made = attempt(map, under, rng);
    if (made && sound(made)) return made;
  }
  // A map without them is still a whole map.
  return map;
}
/** Whether everything below can be reached on foot, with room to stand at it. */
export function sound(map: WorldMap) {
  const { hatches } = map.below!, arena = new Arena(map), foot = arena.footprint(), from = hatches[0].foot.stand;
  arena.flood(from.x, from.y);
  const free = (p: Pt) => arena.steps(p.x, p.y) < 60000 && arena.field('walk', p.x, p.y) > 14 && map.blocks.every((b) => Math.abs(b.x - p.x) > 200 || Math.abs(b.y - p.y) > 200 || blockDistance(b, p.x, p.y) > 13);
  const benches = map.stations.filter((s) => s.y > map.below!.y);
  return hatches.every((h) => free(h.foot.stand)) && benches.every((s) => [-1, 1].some((k) => free({ x: s.x - Math.sin(s.a ?? 0) * 40 * k, y: s.y + Math.cos(s.a ?? 0) * 40 * k })))
    // Nobody above can be walked to from here.
    && !arena.reachable(map.start.x, map.start.y) && foot.free.length > 0;
}

/** Open, dry ground near a place, with room to walk all the way round a hatch. */
function clearing(map: WorldMap, arena: Arena, id: string, rng: Rng): Pt | undefined {
  const s = map.places.find((p) => p.id === id);
  if (!s) return;
  for (let i = 0; i < 160; i++) {
    const q = rng.range(0, 6.283), d = Math.sqrt(rng.range(0.1, 0.95)), at = { x: s.x + Math.cos(q) * d * s.rx, y: s.y + Math.sin(q) * d * s.ry };
    if (arena.field('walk', at.x, at.y) < HATCH + 58 || arena.field('wet', at.x, at.y) > 0.01) continue;
    if (map.road && nearest(map.road, at).d < 130) continue;
    if (map.stations.some((o) => gap(o, at) < 135) || map.decor.some((o) => o.r > 15 && gap(o, at) < HATCH + o.r + 14)) continue;
    if (map.paint.some((f) => Math.abs(f.x - at.x) < f.hw + f.hh + 60 && Math.abs(f.y - at.y) < f.hw + f.hh + 60 && blockDistance({ kind: '', x: f.x, y: f.y, hw: f.hw, hh: f.hh, a: f.a, r: 0 }, at.x, at.y) < HATCH + 24)) continue;
    if (map.blocks.some((b) => Math.abs(b.x - at.x) < 300 && Math.abs(b.y - at.y) < 300 && blockDistance(b, at.x, at.y) < HATCH * 1.42 + 52)) continue;
    return at;
  }
}

function attempt(map: WorldMap, under: Under, rng: Rng): WorldMap | undefined {
  const old = map.terrain!, { w } = map, top = map.h, above = new Arena(map), noise = makeNoise(rng), near = SPAN + 330;
  // Which places have a hatch. Each comes down under where it stands, so they keep the order they have above.
  const chosen: { at: Pt; x: number }[] = [];
  for (const id of [...under.hatches].map((id) => ({ id, k: rng.next() })).sort((a, b) => a.k - b.k).map((q) => q.id)) {
    const at = chosen.length < 3 ? clearing(map, above, id, rng) : undefined, x = at && clamp(at.x, near, w - near);
    if (at && x !== undefined && chosen.every((c) => Math.abs(c.x - x) > SPAN * 2 + 60)) chosen.push({ at, x });
  }
  if (chosen.length < 2) return;
  chosen.sort((a, b) => a.x - b.x);

  // The lines everything is dug along.
  const mid = top + DEPTH / 2, over = map.places.find((p) => p.id === under.room)!, first = chosen[0].x, last = chosen[chosen.length - 1].x;
  const room = { x: clamp(over.x, first - SPAN, last + SPAN), y: mid + rng.range(-20, 20) };
  const from = Math.min(first, room.x) - SPAN, to = Math.max(last, room.x) + SPAN, bones: Pt[] = [];
  for (let x = from, n = Math.round((to - from) / 230), i = 0; i <= n; i++) bones.push({ x: x + (to - from) * i / n, y: mid + rng.range(-62, 62) });
  for (const b of bones) if (Math.abs(b.x - room.x) < 330) b.y = room.y;
  const main = smooth(bones, 14), on = (x: number) => main.reduce((a, b) => Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a);
  /** A way that leaves the main gallery at one place, runs beside it, and comes back at another. */
  const drift = (x0: number, x1: number, out: number) => {
    const a = on(x0), b = on(x1), y = mid + out, turn = Math.min(300, (x1 - x0) * 0.3);
    return wobble(smooth([a, { x: x0 + turn * 0.47, y: a.y + (y - a.y) * 0.55 }, { x: x0 + turn, y }, { x: x1 - turn, y }, { x: x1 - turn * 0.47, y: b.y + (y - b.y) * 0.55 }, b], 14), 16, rng.range(260, 380), rng.range(0, 6));
  };
  // Each shaft stands on one, and every one overlaps the next, so there is no single spot everybody has to pass.
  const ends = chosen.map((c): [number, number] => [c.x - SPAN, c.x + SPAN]), drifts: Pt[][] = [], fills: [number, number][] = [];
  for (let i = 0; i <= ends.length; i++) {
    const a = i ? ends[i - 1][1] : from, b = i < ends.length ? ends[i][0] : to, wide = b - a, n = Math.ceil(wide / 1000);
    if (wide <= 0) continue;
    if (wide > 480) for (let k = 0; k < n; k++) fills.push([Math.max(from, a + wide * k / n - LAP), Math.min(to, a + wide * (k + 1) / n + LAP)]);
    else if (!i) ends[0][0] = a;
    else if (i === ends.length) ends[i - 1][1] = b;
    else { ends[i - 1][1] = (a + b) / 2 + LAP; ends[i][0] = (a + b) / 2 - LAP; }
  }
  let side = rng.chance(0.5) ? 1 : -1;
  const shafts = chosen.map((c, i) => {
    const line = drift(...ends[i], side * SWING), foot = line.reduce((a, b) => Math.abs(b.x - c.x) < Math.abs(a.x - c.x) ? b : a);
    drifts.push(line);
    side = -side;
    return { ...c, foot };
  });
  for (const [a, b] of fills) { drifts.push(drift(a, b, side * (SWING - 20))); side = -side; }
  // Old headings run out past both ends and stop at a fall of rock.
  const headings = ([[main[0], -1], [main[main.length - 1], 1]] as const).flatMap(([p, way]) => {
    const long = Math.min(520, (way < 0 ? p.x : w - p.x) - 150);
    return long > 150 ? [smooth([p, { x: p.x + way * long * 0.5, y: p.y + rng.range(-90, 90) }, { x: p.x + way * long, y: p.y + rng.range(-120, 120) }], 14)] : [];
  });

  const cols = old.cols, rows = Math.ceil(DEPTH / FIELD), n = cols * rows, mask = new Uint8Array(n), wetness = new Float32Array(n), worn = new Float32Array(n);
  const each = (x: number, y: number, r: number, fn: (i: number, px: number, py: number) => void) => {
    for (let j = Math.max(0, Math.floor((y - top - r) / FIELD)); j <= Math.min(rows - 1, (y - top + r) / FIELD); j++) for (let i = Math.max(0, Math.floor((x - r) / FIELD)); i <= Math.min(cols - 1, (x + r) / FIELD); i++) fn(j * cols + i, (i + 0.5) * FIELD, top + (j + 0.5) * FIELD);
  };
  const bumpy = (x: number, y: number) => (noise(x / 58, y / 58) - 0.5) * 26 + (noise(x / 23 + 9, y / 23) - 0.5) * 12;
  const hollow = (x: number, y: number, rx: number, ry = rx) => each(x, y, Math.max(rx, ry) + 24, (i, px, py) => { const k = Math.hypot((px - x) / rx, (py - y) / ry); if ((k - 1) * Math.min(rx, ry) < bumpy(px, py)) mask[i] = 1; });
  const carve = (line: Pt[], r: number) => line.forEach((p) => { hollow(p.x, p.y, r); each(p.x, p.y, 40, (i, x, y) => { worn[i] = Math.max(worn[i], clamp((40 - Math.hypot(x - p.x, y - p.y)) / 26, 0, 1)); }); });
  carve(main, MAIN); for (const l of [...drifts, ...headings]) carve(l, DRIFT);
  for (const s of shafts) hollow(s.foot.x, s.foot.y, SHAFT);
  hollow(room.x, room.y, ROOM.rx, ROOM.ry);
  // Rock is always left round the outside, and thin pillars are opened out.
  for (let i = 0; i < n; i++) { const x = i % cols, y = Math.floor(i / cols); if (x < 9 || y < 9 || x > cols - 10 || y > rows - 10) mask[i] = 0; }
  fill(mask, new Uint8Array(n).fill(1), cols, 60);
  const walk = signedDistance(mask, cols, rows).map((d) => d * FIELD), field = (x: number, y: number) => walk[clamp(Math.floor((y - top) / FIELD), 0, rows - 1) * cols + clamp(Math.floor(x / FIELD), 0, cols - 1)];

  const blocks: Block[] = [], decor: Decor[] = [], lamps: Lamp[] = [], lines = [main, ...drifts, ...headings];
  // Water has gathered in a few low stretches.
  for (let k = 0, tries = 0; k < 5 && tries < 60; tries++) {
    const l = lines[Math.floor(rng.next() * lines.length)], p = l[Math.floor(rng.range(0.15, 0.85) * l.length)], r = rng.range(52, 84);
    if (gap(p, room) < 420 || shafts.some((s) => gap(s.foot, p) < 210)) continue;
    k++;
    each(p.x, p.y, r + 20, (i, x, y) => { wetness[i] = Math.max(wetness[i], clamp((r + bumpy(x, y) - Math.hypot(x - p.x, y - p.y)) / 44, 0, 1)); });
  }
  // The rock itself, so nothing flies through it. It is drawn with the ground.
  const tips = new Map<number, Pt[]>();
  for (let i = 0; i < n; i++) if (walk[i] < -9 && walk[i] > -28) {
    const x = (i % cols + 0.5) * FIELD, y = top + (Math.floor(i / cols) + 0.5) * FIELD, cx = Math.floor(x / 40), cy = Math.floor(y / 40);
    let clear = true;
    for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) if (tips.get((cy + v) * 1000 + cx + u)?.some((p) => Math.hypot(p.x - x, p.y - y) < 15)) clear = false;
    if (!clear) continue;
    const k = cy * 1000 + cx, at = tips.get(k);
    if (at) at.push({ x, y }); else tips.set(k, [{ x, y }]);
    blocks.push({ kind: 'face', x, y, r: Math.min(15, -walk[i] - 1), hw: 0, hh: 0 });
  }

  // Shafts, each with light falling down it.
  const hatches = shafts.map(({ at, foot }): Hatch => {
    const a = rng.range(-0.25, 0.25), b = rng.range(-0.15, 0.15);
    const end = (kind: string, p: Pt, turn: number, l: Lamp): HatchEnd => ({ block: { kind, x: p.x, y: p.y, r: 0, hw: HATCH, hh: HATCH, a: turn, low: true }, stand: { x: p.x - Math.sin(turn) * STAND, y: p.y + Math.cos(turn) * STAND }, lamp: l });
    return { price: under.price, open: false, top: end('hatch', at, a, lamp(at.x + Math.cos(a) * 33 - Math.sin(a) * -22, at.y + Math.sin(a) * 33 + Math.cos(a) * -22, 125, WARM, 0.75)), foot: end('shaft', foot, b, lamp(foot.x, foot.y + 6, 190, COLD, 0.8)) };
  });
  for (const h of hatches) { blocks.push(h.top.block, h.foot.block); lamps.push(h.top.lamp, h.foot.lamp); }
  // The large room.
  const benches = ([['bench', -165, -92], ['grindstone', 168, 92]] as const).map(([id, x, y]) => ({ id, x: room.x + x, y: room.y + y, a: 0 }));
  blocks.push({ kind: 'taproot', x: room.x, y: room.y, r: 58, hw: 0, hh: 0 }, { kind: 'bench', ...benches[0], r: 0, hw: 43, hh: 17, low: true }, { kind: 'grindstone', ...benches[1], r: 0, hw: 23, hh: 20, low: true });
  lamps.push(lamp(room.x + 10, room.y - 95, 70, [0.13, 0.25, 0.17]), lamp(room.x - 40, room.y + 88, 60, [0.11, 0.2, 0.14]));

  const busy = (p: Pt, r: number) => blocks.some((b) => b.kind !== 'face' && Math.abs(b.x - p.x) < 200 && Math.abs(b.y - p.y) < 200 && blockDistance(b, p.x, p.y) < r);
  const across = (l: Pt[], k: number) => {
    const p = l[k], q = l[k + 1] ?? l[k - 1], a = Math.atan2(q.y - p.y, q.x - p.x), nx = -Math.sin(a), ny = Math.cos(a);
    const out = [1, -1].map((s) => { for (let d = 8; d < 150; d += 4) if (field(p.x + nx * d * s, p.y + ny * d * s) < 6) return d; return 999; });
    return { p, a, nx, ny, out };
  };
  // Timber sets: a post against each wall and a cap across the top. Some still have a lantern burning.
  let since = 300;
  for (const l of lines) for (let k = 9 + Math.floor(rng.range(0, 5)); k < l.length - 6; k += Math.floor(rng.range(10, 14))) {
    const { p, a, nx, ny, out } = across(l, k), wide = out[0] + out[1], posts = [{ x: p.x + nx * (out[0] - 5), y: p.y + ny * (out[0] - 5) }, { x: p.x - nx * (out[1] - 5), y: p.y - ny * (out[1] - 5) }];
    if (wide > 185 || wide < 106 || posts.some((q) => busy(q, 52)) || busy(p, 70)) continue;
    for (const q of posts) blocks.push({ kind: 'pitpost', ...q, r: 8, hw: 0, hh: 0 });
    const c = (out[0] - out[1]) / 2;
    decor.push({ kind: 'lintel', x: p.x + nx * c, y: p.y + ny * c, r: wide / 2 + 4, a: a + Math.PI / 2 });
    if ((since += 170) < 480) continue;
    since = 0;
    const s = rng.chance(0.5) ? 0 : 1, q = { x: posts[s].x + (p.x - posts[s].x) * 0.2, y: posts[s].y + (p.y - posts[s].y) * 0.2 };
    decor.push({ kind: 'pitlamp', ...q, r: 8, a });
    lamps.push(lamp(q.x, q.y, 175, WARM, 0.85));
  }
  // Rails down the main gallery, stopping short of the large room.
  for (let k = 2; k < main.length - 3; k += 2) {
    const p = main[k], q = main[k + 2];
    if (((p.x - room.x) / ROOM.rx) ** 2 + ((p.y - room.y) / ROOM.ry) ** 2 > 0.8) decor.push({ kind: 'track', x: (p.x + q.x) / 2, y: (p.y + q.y) / 2, r: gap(p, q) / 2 + 1, a: Math.atan2(q.y - p.y, q.x - p.x) });
  }
  // What was left behind, always against one wall so there is a way past.
  const against = (l: Pt[], hw: number, hh: number, put: (p: Pt, a: number) => void) => {
    for (let i = 0; i < 40; i++) {
      const { p, a, nx, ny, out } = across(l, Math.floor(rng.range(0.08, 0.92) * (l.length - 2))), s = rng.chance(0.5) ? 0 : 1, d = out[s] - hh - 6, way = s ? -1 : 1, q = { x: p.x + nx * d * way, y: p.y + ny * d * way };
      if (out[0] + out[1] > 240 || out[0] + out[1] - hh * 2 < 80 || busy(q, hw + 44)) continue;
      put(q, a + rng.range(-0.08, 0.08));
      return;
    }
  };
  for (let i = 0; i < 4; i++) against(main, 30, 19, (p, a) => { blocks.push({ kind: 'tub', ...p, r: 0, hw: 28, hh: 18, a, low: true }); });
  for (const l of drifts) {
    const roll = rng.next();
    if (roll < 0.45) against(l, 22, 20, (p, a) => { blocks.push({ kind: 'crate', ...p, r: 0, hw: 20, hh: 20, a: a + 0.15, low: true }); });
    else if (roll < 0.75) against(l, 40, 12, (p, a) => { blocks.push({ kind: 'trough', ...p, r: 0, hw: 40, hh: 12, a, low: true }); decor.push({ kind: 'straw', x: p.x, y: p.y, r: 40, a }); });
    else against(l, 16, 16, (p, a) => { blocks.push({ kind: 'barrel', ...p, r: 16, hw: 0, hh: 0, a }); });
  }
  for (const l of headings) {
    const end = l[l.length - 1];
    for (let i = 0; i < 9; i++) { const q = rng.range(0, 6.28), d = rng.range(4, 62); decor.push({ kind: 'crag', x: end.x + Math.cos(q) * d, y: end.y + Math.sin(q) * d, r: rng.range(8, 21), a: q }); }
  }
  // Roots come in through the walls, and there are more of them the nearer the large room is.
  for (let i = 0; i < n; i++) if (walk[i] > -8 && walk[i] < 3) {
    const x = (i % cols + 0.5) * FIELD, y = top + (Math.floor(i / cols) + 0.5) * FIELD, d = gap({ x, y }, room);
    if (!rng.chance(0.012 + 0.085 * clamp(1 - d / 1100, 0, 1) ** 2)) continue;
    const slope = Math.atan2(field(x, y + 14) - field(x, y - 14), field(x + 14, y) - field(x - 14, y));
    if (!busy({ x, y }, 34)) decor.push({ kind: 'root', x, y, r: rng.range(26, 46), a: slope + rng.range(-0.8, 0.8) });
  }

  // Both floors, one above the other on the same sheet.
  const join = <A extends Float32Array | Uint8Array>(a: A, more: ArrayLike<number>): A => { const out = new (a.constructor as new (n: number) => A)(a.length + more.length); out.set(a); out.set(more, a.length); return out; };
  const pixels = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) { pixels[i * 4] = worn[i] * 255; pixels[i * 4 + 1] = wetness[i] * 0.45 * 255; pixels[i * 4 + 2] = clamp(0.5 - walk[i] / 70, 0, 1) * 255; }
  const place = (x: number, y: number, rx: number, ry: number) => ({ id: under.id, name: under.name, x, y, rx, ry, fog: 0.4 });
  return {
    ...map, h: top + DEPTH, blocks: [...map.blocks, ...blocks], decor: [...map.decor, ...decor], lamps: [...map.lamps, ...lamps], stations: [...map.stations, ...benches],
    places: [...map.places, place(room.x, room.y, ROOM.rx, ROOM.ry), ...shafts.map((s) => place(s.foot.x, s.foot.y, SHAFT, SHAFT))],
    terrain: { cols, rows: old.rows + rows, walk: join(old.walk, walk), hard: join(old.hard, walk), wet: join(old.wet, wetness), pixels: join(old.pixels, pixels), tracks: join(old.tracks, new Uint8Array(n * 2)) },
    below: { y: top, hatches, galleries: lines },
  };
}
