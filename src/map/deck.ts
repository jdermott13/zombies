import { gap, signedDistance } from './shape';
import { FIELD, type Block, type Deck, type Decor, type Lamp, type Paint, type Pt, type WorldMap } from './world';

/** The barge that can be cut loose: how long and wide, and how much of each end is curved. */
export const HULL = { long: 640, wide: 190, bow: 160, stern: 85 };
/** How thick the low side is, all the way round. Everything inside it is deck. */
export const SIDE = 12;
/** Clear water kept above and below the deck on the sheet, so whoever swims up to it starts on its own row. */
const ROOM = 420;
/** The least water left between its side and the bank, and between it and the edge of the map. */
export const CLEAR = 18, BRINK = 90;

/** Half the width of the hull so far along it, from the stern at -1 half length to the bow at +1. Nothing past either end. */
export function beam(u: number) {
  const half = HULL.long / 2, b = HULL.wide / 2;
  if (Math.abs(u) >= half) return 0;
  const bow = (u - half + HULL.bow) / HULL.bow, stern = (HULL.stern - half - u) / HULL.stern, t = Math.max(bow, stern);
  if (t <= 0) return b;
  const w = b * (bow > 0 ? Math.max(0.08, 1 - bow ** 2.4) : 1 - 0.22 * stern ** 2), round = Math.max(0, (t - 0.9) / 0.1);
  return w * Math.sqrt(1 - round * round * 0.75);
}
/** Whether a spot on it, measured from its middle toward the bow, is inside the low side. */
export const onDeck = (u: number, v: number) => Math.abs(u) < HULL.long / 2 - SIDE && Math.abs(v) < beam(u) - SIDE;

/** How far a column of the map is water, measured in from the edge the river runs along. Decks built over it count as land. */
export function channel(map: WorldMap, x: number, out: number) {
  const t = map.terrain!, foot = map.over?.y ?? map.h, i = Math.max(0, Math.min(t.cols - 1, Math.floor(x / FIELD)));
  for (let d = 5; d < foot / 2; d += FIELD) if (t.hard[Math.floor((out > 0 ? foot - d : d) / FIELD) * t.cols + i] > 0) return d - 5;
  return foot / 2;
}

/**
 * Lays the deck of a moored barge out on a row of its own under everything else on the sheet, and leaves the barge itself
 * in the river as something solid. A map whose landmarks name nowhere to moor one comes back as it was.
 */
export function berth(map: WorldMap): WorldMap {
  const mark = map.decor.find((d) => d.kind === 'mooring'), { over, terrain: old } = map;
  if (!mark || !over || !old) return map;
  const quay = map.places.reduce((p, q) => gap(q, mark) < gap(p, mark) ? q : p), way = mark.x > quay.x ? 1 : -1, out = mark.y > over.y / 2 ? 1 : -1;
  const b = HULL.wide / 2, half = HULL.long / 2;
  // It lies where the quay wants it, or further out if the bank or a string of logs is in the way.
  const wall = out > 0 ? over.y : 0, logs = (map.rafts ?? []).flat().filter((p) => Math.abs(p.x - mark.x) < half + 30);
  let far = Math.abs(wall - mark.y);
  for (let u = -half; u <= half; u += 20) far = Math.min(far, channel(map, mark.x + u, out) - b - CLEAR);
  for (const p of logs) far = Math.min(far, Math.abs(wall - p.y) - 34 - CLEAR - b);
  const at = { x: mark.x, y: Math.round(wall - out * Math.max(BRINK, far)) };

  const top = map.h, depth = HULL.wide + ROOM * 2 + (FIELD * 2 - (HULL.wide + ROOM * 2) % (FIELD * 2)) % (FIELD * 2), cx = map.w / 2, cy = top + depth / 2;
  const deck: Deck = { id: 'deck', x0: 0, x1: map.w, y: top, cx, cy, dx: Math.round(cx - at.x), dy: Math.round(cy - at.y), way, out, held: 0, dark: 0 };
  /** From its own measure, with u toward the bow and v toward the open river, to the sheet. */
  const put = (u: number, v: number): Pt => ({ x: cx + u * way, y: cy + v * out }), a = (turn: number) => Math.atan2(Math.sin(turn) * out, Math.cos(turn) * way);
  const blocks: Block[] = [], decor: Decor[] = [], paint: Paint[] = [], lamps: Lamp[] = [];
  fit({
    box: (kind, u, v, hw, hh, turn = 0, more = {}) => { blocks.push({ kind, ...put(u, v), r: 0, hw, hh, a: a(turn), ...more }); },
    round: (kind, u, v, r) => { blocks.push({ kind, ...put(u, v), r, hw: 0, hh: 0 }); },
    dress: (kind, u, v, r, turn = 0) => { decor.push({ kind, ...put(u, v), r, a: a(turn) }); },
    // Reflected once, a piece with an outer side would face inward.
    edge: (kind, u, v, r, turn) => { decor.push({ kind, ...put(u, v), r, a: a(turn) + (way * out < 0 ? Math.PI : 0) }); },
    lamp: (u, v, radius) => { lamps.push({ ...put(u, v), radius, r: 0.95, g: 0.62, b: 0.3 }); decor.push({ kind: 'stormLamp', ...put(u, v), r: 9, a: 0 }); },
  });
  // Planks run the length of it, each as long as the hull is at that width.
  const rows = 14, w = b * 2 / rows;
  for (let i = 0; i < rows; i++) {
    const v = (i + 0.5) * w - b, wide = Math.max(Math.abs(v) + w * 0.3, 0), k = 0.86 + 0.28 * ((i * 0.618) % 1);
    let from = -half, to = half;
    while (from < 0 && beam(from) < wide) from += 2;
    while (to > 0 && beam(to) < wide) to -= 2;
    paint.push({ ...put((from + to) / 2, v), hw: (to - from) / 2, hh: w / 2 - 0.4, a: 0, c: [0.15 * k, 0.13 * k, 0.11 * k], boards: true, look: 'deck' });
  }
  const cols = old.cols, more = depth / FIELD, mask = new Uint8Array(cols * more);
  for (let j = 0; j < more; j++) for (let i = 0; i < cols; i++) if (onDeck(((i + 0.5) * FIELD - cx) * way, top + (j + 0.5) * FIELD - cy)) mask[j * cols + i] = 1;
  const walk = signedDistance(mask, cols, more).map((d) => d * FIELD), n = mask.length;
  const join = <A extends Float32Array | Uint8Array>(f: A, fill: number, size = n): A => { const all = new (f.constructor as new (n: number) => A)(f.length + size).fill(fill) as A; all.set(f); return all; };
  const floorwise = (f: Float32Array) => { const all = join(f, 0); all.set(walk, f.length); return all; };
  return {
    ...map, h: top + depth,
    blocks: [...map.blocks, { kind: 'scow', ...at, r: 0, hw: half, hh: b, low: true }, ...blocks],
    decor: [...map.decor.filter((d) => d !== mark), ...decor], paint: [...map.paint, ...paint], lamps: [...map.lamps, ...lamps],
    terrain: { cols, rows: old.rows + more, walk: floorwise(old.walk), hard: floorwise(old.hard), wet: join(old.wet, 0), pixels: join(old.pixels, 0, n * 4), tracks: join(old.tracks, 0, n * 2), flood: old.flood && join(old.flood, -100), raft: old.raft && join(old.raft, -100) },
    over: { ...over, deck },
  };
}

interface Fitting {
  box(kind: string, u: number, v: number, hw: number, hh: number, turn?: number, more?: Partial<Block>): void;
  round(kind: string, u: number, v: number, r: number): void;
  dress(kind: string, u: number, v: number, r: number, turn?: number): void;
  /** Something with an outer side, which is to the left of the way it runs. */
  edge(kind: string, u: number, v: number, r: number, turn: number): void;
  lamp(u: number, v: number, radius: number): void;
}
/** What stands on it. Between any two things, or a thing and the side, there is either no gap at all or room for two to pass. */
function fit({ box, round, dress, edge, lamp }: Fitting) {
  const half = HULL.long / 2, UP = Math.PI / 2;
  box('deckhouse', -198, 0, 42, 39);
  // Freight against alternate sides: something to put your back to, and nowhere to be walled in.
  box('crate', -66, -61, 22, 22, 0, { look: 'freight' }); box('crate', -22, -61, 22, 22, 0, { look: 'freight' });
  box('crate', 92, 61, 22, 22, 0, { look: 'freight' });
  round('barrel', 131, 67, 15);
  dress('hatchCover', 34, 0, 62);
  // The low side, in short lengths that follow the curve of the hull. Its outer face is toward -y.
  for (const s of [-1, 1]) {
    const pts: [number, number][] = [];
    for (let u = -half + 3; u <= half - 3; u += Math.abs(u) > half - 34 ? 8 : u > half - HULL.bow - 10 || u < HULL.stern - half + 10 ? 20 : 58) pts.push([u, s * (beam(u) - SIDE / 2)]);
    pts.push([half - 3, s * (beam(half - 3) - SIDE / 2)]);
    for (let i = 0; i + 1 < pts.length; i++) { const [p, q] = s < 0 ? [pts[i], pts[i + 1]] : [pts[i + 1], pts[i]]; edge('gunwale', (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, Math.hypot(q[0] - p[0], q[1] - p[1]) / 2, Math.atan2(q[1] - p[1], q[0] - p[0])); }
    dress('bitts', -132, s * 76, 14); dress('bitts', 158, s * 72, 14);
    for (const u of [-170, 0, 130]) edge('tyre', u, s * 100, 15, s < 0 ? 0 : Math.PI);
  }
  edge('transom', 3 - half, 0, beam(3 - half) - 2, -UP);
  dress('coil', 214, 8, 17); dress('coil', -118, 38, 15);
  dress('sweep', -half - 24, 0, 80, Math.PI);
  lamp(-140, 0, 190); lamp(232, 0, 200);
}
