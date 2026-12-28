import { gap, signedDistance } from './shape';
import { ESCAPE_HULL, SIDE, halfWidth } from '../maps/landing/hull';
import { FIELD, type Block, type Deck, type Decor, type Lamp, type Paint, type Pt, type WorldMap } from './world';

/** Clear water kept above and below the deck on the sheet, so whoever swims up to it starts on its own row. */
const ROOM = 420;
/** The least water left between its side and the bank, and how near its middle may come to the edge of the map to keep it. */
export const CLEAR = 14, BRINK = 36;
/** How far the river is carried on past the edge of the map, so that the picture can follow the barge there. */
export const BRIM = 160;

/** Half its length and half its width, out to the water. */
export const HULL = { long: ESCAPE_HULL.length / 2 + SIDE.out, wide: ESCAPE_HULL.half + SIDE.out };
/** Half the width of the hull so far along it, from its middle toward the bow. Nothing past either end. */
export function beam(u: number) {
  const { length, half, bow, stern } = ESCAPE_HULL, end = length / 2;
  return Math.abs(u) > HULL.long ? 0 : halfWidth(Math.max(-end, Math.min(end, u)), length, half, bow, stern) + SIDE.out;
}
/** Whether a spot on it, measured from its middle toward the bow, is inside the bulwark. */
export const onDeck = (u: number, v: number) => Math.abs(u) < ESCAPE_HULL.length / 2 - SIDE.thick && Math.abs(v) < beam(u) - SIDE.out - SIDE.thick;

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
  const b = HULL.wide, half = HULL.long;
  // It lies where the quay wants it, or further out if the bank or a string of logs is in the way.
  const wall = out > 0 ? over.y : 0, logs = (map.rafts ?? []).flat().filter((p) => Math.abs(p.x - mark.x) < half + 30);
  let far = Math.abs(wall - mark.y);
  for (let u = -half; u <= half; u += 20) far = Math.min(far, channel(map, mark.x + u, out) - b - CLEAR);
  for (const p of logs) far = Math.min(far, Math.abs(wall - p.y) - 34 - CLEAR - b);
  const at = { x: mark.x, y: Math.round(wall - out * Math.max(BRINK, far)) };

  const top = map.h, depth = Math.ceil((b + ROOM) / FIELD) * FIELD * 2, cx = map.w / 2, cy = top + depth / 2;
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
  // The two ends are each one drawing, and planks run the length of it between them.
  const { length, half: side, bow, stern } = ESCAPE_HULL, fore = length / 2 - bow, aft = stern - length / 2, rows = 15, w = side * 2 / rows;
  for (let i = 0; i < rows; i++) { const k = 0.86 + 0.28 * ((i * 0.618) % 1); paint.push({ ...put((fore + aft) / 2, (i + 0.5) * w - side), hw: (fore - aft) / 2, hh: w / 2 - 0.4, a: 0, c: [0.15 * k, 0.13 * k, 0.11 * k], boards: true, look: 'deck' }); }
  const cols = old.cols, more = depth / FIELD, mask = new Uint8Array(cols * more);
  for (let j = 0; j < more; j++) for (let i = 0; i < cols; i++) if (onDeck(((i + 0.5) * FIELD - cx) * way, top + (j + 0.5) * FIELD - cy)) mask[j * cols + i] = 1;
  const walk = signedDistance(mask, cols, more).map((d) => d * FIELD), n = mask.length;
  const join = <A extends Float32Array | Uint8Array>(f: A, fill: number, size = n): A => { const all = new (f.constructor as new (n: number) => A)(f.length + size).fill(fill) as A; all.set(f); return all; };
  const floorwise = (f: Float32Array) => { const all = join(f, 0); all.set(walk, f.length); return all; };
  const pixels = join(old.pixels, 0, n * 4);
  // Nothing upstairs is laid out this close to the edge, so there is room for it to go on being river. Past the top it does so by itself.
  if (out > 0) { const foot = over.y / FIELD, last = old.pixels.slice((foot - 1) * cols * 4, foot * cols * 4); for (let j = 0; j < BRIM / FIELD; j++) pixels.set(last, (foot + j) * cols * 4); }
  return {
    ...map, h: top + depth,
    blocks: [...map.blocks, { kind: 'scow', ...at, r: 0, hw: half, hh: b, low: true }, ...blocks],
    // White water runs the way the barge will go.
    decor: [...map.decor.filter((d) => d !== mark).map((d) => d.kind === 'rapid' && Math.abs(Math.cos(d.a)) > 0.8 && Math.cos(d.a) * way < 0 ? { ...d, a: d.a + Math.PI } : d), ...decor], paint: [...map.paint, ...paint], lamps: [...map.lamps, ...lamps],
    terrain: { cols, rows: old.rows + more, walk: floorwise(old.walk), hard: floorwise(old.hard), wet: join(old.wet, 0), pixels, tracks: join(old.tracks, 0, n * 2), flood: old.flood && join(old.flood, -100), raft: old.raft && join(old.raft, -100) },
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
  const { length, half, bow, stern } = ESCAPE_HULL, fore = length / 2 - bow, aft = stern - length / 2, low = { low: true };
  dress('escBow', fore + (bow + 21) / 2, 0, (bow + 25) / 2); dress('escStern', aft - (stern + 21) / 2, 0, (stern + 25) / 2, Math.PI);
  // Two treads up to the raised foredeck, and a beam over the joint at the stern.
  dress('escSteps', fore + 17, 0, 20); for (const s of [-1, 1]) dress('escBeam', aft, s * 41, 41, Math.PI / 2);
  for (const s of [-1, 1]) { edge('gunwale', (fore + aft) / 2, s * half, (fore - aft) / 2, s < 0 ? 0 : Math.PI); for (const u of [-150, 10, 120]) edge('tyre', u, s * 114, 15, s < 0 ? 0 : Math.PI); }
  box('rudder', -length / 2 - 42, 0, 30, 5, 0, low); box('tiller', 28 - length / 2, 0, 28, 5, 0, low);
  box('deckhouse', -166, 0, 42, 39);
  // Freight against alternate sides: something to put your back to, and nowhere to be walled in.
  for (const u of [-52, -8]) box('crate', u, -67, 22, 22, 0, { look: 'freight' });
  box('crate', 104, 67, 22, 22, 0, { look: 'freight' }); round('barrel', 143, 73, 15);
  dress('hatchCover', 20, 0, 62); round('mast', 98, 0, 14);
  // The windlass and the bitts beside it fill the bow from side to side, so nobody is ever shut in past them.
  box('windlass', 262, 0, 15, 42, 0, low);
  for (const s of [-1, 1]) { box('bitts', 256, s * 57, 20, 9, s * -0.42, low); box('bitts', -280, s * 68, 20, 9, s * 0.3, low); }
  dress('anchorIron', 292, 4, 30, 0.4); dress('coil', 206, -34, 17); dress('coil', -96, 52, 15);
  lamp(-108, -14, 190); lamp(214, 26, 200);
}
