import type { Renderer } from '../core/renderer';
import { FIELD, type Block, type Decor, type Paint, type WorldMap } from '../map/world';
import { cut, half, place, type Art, type Look, type Tint } from './art';

/** A number from 0 to 1 that is always the same for the same spot. */
const pick = (x: number, y: number) => { const v = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return v - Math.floor(v); };
const oneOf = <T extends Art>(of: readonly T[], k: number): Art => of[Math.min(of.length - 1, Math.floor(k * of.length))];
/** Places a piece from the middle of a thing, along its own length. */
type Put = (art: Art, fx: number, fy: number, z: number, look?: Look) => void;
type Draw = (put: Put, b: Block, t: number) => void;
const ROCKS = ['rock0', 'rock1', 'rock2'] as const, BOARDS = ['board0', 'board1', 'board2', 'board3'] as const, HALF = Math.PI / 2;

/** One log, beam or drift, end to end, however long it is. */
const timber = (put: Put, half: number, r: number, y: number, z: number, seed: number, art: 'bark' | 'beam', x = 0, tone = 1) => {
  const n = Math.max(1, Math.round(half / 40)), l = half * 2 / n, tint: Tint = [tone, tone, tone];
  for (let i = 0; i < n; i++) put(art === 'beam' ? 'beam' : pick(seed + i, r) < 0.5 ? 'trunk0' : 'trunk1', x - half + (i + 0.5) * l, y, z, { sx: l / 75.4, sy: r / 10, rot: pick(seed, i) < 0.5 ? 0 : Math.PI, tint });
  if (art === 'bark') for (const s of [-1, 1]) put('logEnd', x + s * half, y, z + r * 0.2, { sx: r / 12.5, sy: r / 11, rot: s < 0 ? Math.PI : 0, tint });
};
/** Something round, sized to the circle it blocks. */
const round = (of: readonly Art[], size: number, z = 0, tall = 1): Draw => (put, b) => put(oneOf(of, pick(b.x, b.y)), 0, 0, z, { sx: b.r / size, rot: pick(b.y, b.x) * 6.28, tall });
/** Something boxy, stretched to fit the box it blocks. */
const boxed = (art: Art, hw: number, hh: number, z = 0, tall = 1): Draw => (put, b) => put(art, 0, 0, z, { sx: b.hw / hw, sy: b.hh / hh, tall });
/** Boards laid side by side, a little ragged at the ends. */
const stacked = (put: Put, b: Block, z: number, layers: number) => {
  const n = Math.max(2, Math.round(b.hh / 5)), w = b.hh / n;
  for (let k = 0; k < layers; k++) for (let i = 0; i < n; i++) { const q = pick(b.x + i, b.y + k); put(oneOf(BOARDS, q), (q - 0.5) * 5, (i * 2 + 1 - n) * w * (1 - k * 0.12), z + k * 5, { sx: b.hw / 36.2 * (1 - k * 0.05), sy: w / half('board0').h * 1.19, rot: (q - 0.5) * 0.05 * (k + 1), tint: [0.75 + 0.25 * k, 0.75 + 0.25 * k, 0.75 + 0.25 * k] }); }
};
/** One drawing laid end to end along a line, each length stretched a little so they meet. */
const run = (put: Put, half: number, of: readonly Art[], unit: number, z: number, look: Look = {}, seed = 0) => { const n = Math.max(1, Math.round(half * 2 / unit)); for (let i = 0; i < n; i++) put(oneOf(of, pick(seed + i * 3.7, half)), (i * 2 + 1 - n) * half / n, 0, z, { ...look, sx: half * 2 / n / unit }); };
/** A wall of some other make than logs, with a post at each end. */
const walled = (of: readonly Art[], unit: number, thick: number, post: Art, size: number): Draw => (put, b) => { run(put, b.hw, of, unit, 58, { sy: b.hh / thick }, b.x + b.y); for (const s of [-1, 1]) put(post, s * b.hw, 0, 60, { sx: size }); };
/** How each solid thing is drawn. Sizes follow the solid shape, so what you see is what you bump into. */
const SOLID: Record<string, Draw> = {
  gapTrestle: (put) => put('gapTrestle', 0, 0, 0),
  wall: (put, b) => {
    const n = Math.max(1, Math.round(b.hw * 2 / 66)), l = b.hw * 2 / n;
    for (let i = 0; i < n; i++) put(oneOf(['log0', 'log1', 'log2'], pick(b.x + i * 7, b.y)), -b.hw + (i + 0.5) * l, 0, 58, { sx: l / 67, sy: 0.86, rot: pick(b.x, b.y + i) < 0.5 ? 0 : Math.PI });
    for (const s of [-1, 1]) put('logEnd', s * b.hw, 0, 60, { sx: 0.78, rot: pick(b.x + s, b.y) * 6 });
  },
  fence: (put, b) => { const n = Math.max(1, Math.round(b.hw / 20)); for (let i = 0; i < n; i++) put('mesh', (i * 2 + 1 - n) * b.hw / n, 0, 6, { sx: b.hw / n / 20, rot: pick(b.x + i, b.y) < 0.5 ? 0 : Math.PI, tall: 1.7 }); },
  bars: (put, b) => put('gate', 0, 0, 4, { sx: b.hw / 57, sy: 1, tall: 1.8 }),
  bunk: (put, b) => put(oneOf(['bunk0', 'bunk1', 'bunk2'], pick(b.x, b.y)), 0, 0, 0, { sx: b.hw / 28.5 }),
  // Anything deep enough has a bench down each side.
  table: (put, b) => {
    const seats = b.hh > 28, hh = seats ? b.hh * 0.56 : b.hh, n = Math.max(1, Math.round(b.hw / 38));
    if (seats) for (const s of [-1, 1]) for (let i = 0, m = Math.max(1, Math.round(b.hw / 45)); i < m; i++) put(oneOf(BOARDS, pick(b.x + i, b.y + s)), (i + 0.5) * b.hw * 2 / m - b.hw + (pick(b.x, s) - 0.5) * 8, s * b.hh * 0.86, 5, { sx: b.hw / m / 37, sy: 0.72 });
    for (let i = 0; i < n; i++) put('table', (i + 0.5) * b.hw * 2 / n - b.hw, 0, 5, { sx: b.hw / n / 30.5, sy: hh / 14, rot: pick(b.x + i, b.y) < 0.5 ? 0 : Math.PI });
  },
  chest: (put, b) => put('chest', 0, 0, 0, { sx: b.hw / 18 }),
  stove: (put, b) => { if (b.r) put('stove', 0, 0, 0, { sx: b.r / 14.6, rot: pick(b.x, b.y) * 6 }); else if (b.hh > b.hw) put('range', 0, 0, 10, { sx: b.hh / 34, sy: b.hw / 13, rot: HALF }); else put('range', 0, 0, 10, { sx: b.hw / 34, sy: b.hh / 13 }); },
  logs: (put, b) => {
    const hh = b.hh + b.r, n = Math.max(1, Math.round(hh / 9)), r = hh / n, hw = b.hw + b.r - r * 0.5;
    for (let i = 0; i < n; i++) timber(put, hw - 4, r * 1.04, (i * 2 + 1 - n) * r, 36, b.x + i, 'bark', (i % 2) * 6 - 3, 0.8);
    for (let i = 0; i < n - 1; i++) timber(put, hw - 7, r, (i * 2 + 2 - n) * r, 46, b.y + i, 'bark', (i % 2) * -7 + 3, 1);
  },
  planks: (put, b) => stacked(put, b, 14, 3),
  ramp: (put, b) => stacked(put, b, 26, 1),
  float: (put, b) => timber(put, b.hw, b.r, 0, 0, b.x, 'bark', 0, 0.62),
  jam: (put, b) => timber(put, b.hw, b.r, 0, 14, b.x, 'bark'),
  seat: (put, b) => timber(put, b.hw, b.r, 0, 2, b.x, 'bark'),
  beam: (put, b) => timber(put, b.hw + b.r * 0.6, b.r, 0, 22, b.x, 'beam', 0, 0.85),
  // A fallen tree keeps its broken branches.
  fallen: (put, b) => {
    for (let i = 0, n = Math.max(3, Math.round(b.hw / 18)); i < n; i++) { const side = i % 2 ? 1 : -1, k = pick(b.x + i, b.y), size = 0.62 + k * 0.4, a = side * (0.7 + k * 0.6); put(oneOf(['branch0', 'branch1'], k), (i / (n - 1) - 0.5) * b.hw * 1.7 + Math.cos(a) * 26 * size, side * b.r * 0.7 + Math.sin(a) * 26 * size, 10, { rot: a, sx: size }); }
    timber(put, b.hw - 6, b.r, 0, 14, b.x, 'bark', 0, 0.9);
    put('splinter', b.hw, 0, 15, { sx: b.r / 10 });
  },
  firepit: (put, b) => put('firepit', 0, 0, 0, { sx: b.r / 19.5, rot: pick(b.x, b.y) * 6 }),
  barrel: round(['barrel'], 11, 4, 1.3),
  crate: (put, b) => put('crate', 0, 0, 6, { sx: b.hw / 17, sy: b.hh / 17, rot: pick(b.x, b.y) < 0.5 ? 0 : Math.PI }),
  woodpile: (put, b) => { const long = b.hw >= b.hh, l = Math.max(b.hw, b.hh), w = Math.min(b.hw, b.hh), n = Math.max(1, Math.round(l / 31)); for (let i = 0; i < n; i++) { const o = (i * 2 + 1 - n) * l / n; put('woodpile', long ? o : 0, long ? 0 : o, 10, { sx: l / n / 30, sy: w / 14, rot: (long ? 0 : HALF) + (pick(b.x + i, b.y) < 0.5 ? 0 : Math.PI) }); } },
  machine: boxed('engine', 37, 22.5, 6, 1.3),
  wreckage: boxed('wreck', 40, 34, 10, 1.2),
  rock: round(ROCKS, 28, 0, 1.5),
  boulder: round(ROCKS, 28, 0, 1.2),
  stone: (put, b) => { const unit = Math.min(30, b.hw, b.hh), nx = Math.round(b.hw / unit), ny = Math.round(b.hh / unit); for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) put('masonry', (i * 2 + 1 - nx) * b.hw / nx, (j * 2 + 1 - ny) * b.hh / ny, b.low ? 0 : 74, { sx: b.hw / nx / 32, sy: b.hh / ny / 32 }); },
  post: round(['post'], 9, 50),
  leg: (put, b) => put('post', 0, 0, 62, { sx: b.hw / 8 }),
  concrete: (put, b) => put('concrete', 0, 0, 14, { sx: b.hh / 41, sy: b.hw / 9.6, rot: HALF }),
  gateleaf: (put, b) => put('gateLeaf', 0, 0, 4, { sx: b.hw / 42, sy: 1, tall: 1.6 }),
  gatepost: (put, b) => put('gatePost', 0, 0, 0, { sx: b.hw / 11, tall: 1.6 }),
  stump: round(['stump'], 20),
  well: round(['well'], 23.5, 4),
  sawtable: boxed('sawbench', 60, 25, 4),
  trailer: (put, b) => {
    const k = b.hh / 50, at = b.hw - 58 * k, n = Math.max(1, Math.round(b.hw / 50));
    for (let i = 0; i < n; i++) put('rails', (i * 2 + 1 - n) * b.hw / n, 0, 2, { sx: b.hw / n / 51, sy: k });
    for (const s of [-1, 1]) put('bed', s * at, 0, 2, { sx: k });
    // The load, butt ends ragged, laid up between the stakes.
    for (let row = 0; row < 3; row++) for (let i = 0, m = 4 - row; i < m; i++) timber(put, b.hw - 7 - pick(row, i) * 9, 10.6 * k, (i * 2 + 1 - m) * 10.8 * k, 26 + row * 10, row * 5 + i, 'bark', (pick(i, row) - 0.5) * 9, 0.72 + row * 0.14);
    for (const x of [-0.72, -0.1, 0.55]) put('binder', x * b.hw, 0, 8, { sy: k * 0.92 });
  },
  cab: boxed('cab', 69, 52, 4),
  door: boxed('doorHung', 43, 8, 6),
  doorShut: boxed('doorFast', 42, 7, 8),
  doorStub: boxed('doorStub', 14, 6, 6),
  doghouse: boxed('doghouse', 29, 24, 2),
  cart: (put, b) => put('cart', 0, 0, 6, { sx: b.hw / 29, sy: b.hh / 17.6 }),
  wheel: round(['wheel'], 10.4, 1),
  tent: boxed('tent', 34, 23, 4),
  crane: round(['crane'], 27, 34, 1.2),
  growth: (put, b, t) => { const s = 1 + 0.03 * Math.sin(t * 1.7 + b.x), k = pick(b.x, b.y); put(k < 0.5 ? 'growth0' : 'growth1', 0, 0, 8, { sx: b.r / 24 * s, sy: b.r / 24 * (2 - s), rot: k * 6.28, tall: 1.6, tint: [0.78, 0.78, 0.78] }); },
  washout: round(['washout'], 31),
  belt: boxed('belt', 63, 11.6, 6),
  trough: boxed('trough', 34, 9.6),
  // Tree tops reach well past the trunks that block the way.
  tree: (put, b) => { const k = pick(b.x, b.y), dead = k < 0.07; put(dead ? 'snag' : oneOf(['pine0', 'pine1', 'pine2'], pick(b.y, b.x)), 0, 0, dead ? 74 : 84, { sx: b.r * 3.3 / 33 * (dead ? 1.05 : 1), rot: k * 90, tint: [0.75 + k * 0.35, 0.78 + k * 0.3, 0.75 + k * 0.3] }); },
  hatch: (put) => put('hatch', 0, 0, 0, { sx: 1, tall: 0.8 }),
  hatchOpen: (put) => put('hatchOpen', 0, 0, 0, { sx: 1, tall: 0.8 }),
  shaft: (put) => put('shaft', 0, 0, 0, { sx: 1, tall: 0.7 }),
  shaftOpen: (put) => put('shaft', 0, 0, 0, { sx: 1, tall: 0.7, tint: [1.2, 1.22, 1.25] }),
  pitpost: round(['pitpost'], 8.4),
  tub: boxed('tub', 28.5, 18, 2),
  // It swells and settles, very slightly and very slowly.
  taproot: (put, b, t) => { const s = b.r / 52 * (1 + 0.008 * Math.sin(t * 0.9)); put('taproot', 0, 0, 0, { sx: s, sy: b.r / 52 * (1 + 0.008 * Math.sin(t * 0.9 + 1.4)) }); },
  // The side of a stair, or what keeps people back from a drop.
  rail: (put, b) => run(put, b.hw, ['handrail'], 43, 0),
  // The post a line is made fast to.
  anchor: (put, b) => put('lineMast', 0, 0, 8, { rot: pick(b.x, b.y) * 6.28 }),
  // The rock underground is drawn with the ground.
  face: () => {},
  // Drawn by whatever moves it.
  bell: () => {},
  cabin: walled(['bulkhead0', 'bulkhead1', 'bulkhead2'], 68, 7.4, 'cabinPost', 0.92),
  dockCrane: round(['craneRing'], 44.6, 4),
  freight: (put, b) => put(oneOf(['freight0', 'freight1', 'freight2', 'freight3', 'freight0'], pick(b.x, b.y)), 0, 0, 14, { sx: b.hw / 21.8, rot: Math.floor(pick(b.y, b.x) * 4) * HALF }),
  pile: (put, b) => put(oneOf(['pile0', 'pile1'], pick(b.x, b.y)), 0, 0, 50, { sx: Math.max(b.hw, b.r) / 11 }),
  // The barge that can be cut loose. All of it is drawn with its deck, so in the river there is nothing more to draw.
  scow: () => {},
  deckhouse: boxed('bgCabin', 42, 39, 60),
  // The straight sides of a hull, a post at each end. Its curved ends are one drawing on the deck, so nothing is drawn where they stop people.
  bulwark: (put, b) => { run(put, b.hw, ['bulwark'], 116, 0); for (const s of [-1, 1]) put('gangPost', s * (b.hw - 5), 0, 1); },
  hullSide: () => {},
  manrope: boxed('manrope', 48, 2.5),
  hold: boxed('hold', 118, 62),
  windlass: boxed('windlass', 15, 42),
  mast: round(['mast'], 14.4, 20),
  bitts: (put, b) => put(pick(b.x, b.y) < 0.5 ? 'bgBits' : 'bgBitsTied', 0, 0, 1, { sx: b.hw / 20 }),
  rudder: boxed('rudder', 30, 5),
  tiller: boxed('tiller', 30, 5, 6),
  brick: walled(['brick0', 'brick1'], 68, 8, 'brickPost', 0.92),
  clapLime: walled(['clapLime', 'clapLime1'], 68, 8, 'clapPostLime', 1),
  clapBlue: walled(['clapBlue'], 68, 8, 'clapPostBlue', 1),
  clapRed: walled(['clapRed'], 68, 8, 'clapPostRed', 1),
  fieldstone: walled(['fieldstone0', 'fieldstone1'], 68, 8, 'stonePost', 0.86),
  // Shelving is laid along whichever way is longer.
  rack: (put, b) => { const long = b.hw >= b.hh, l = Math.max(b.hw, b.hh), n = Math.max(1, Math.round(l / 20)); for (let i = 0; i < n; i++) { const o = (i * 2 + 1 - n) * l / n; put(oneOf(['rack0', 'rack1', 'rack2'], pick(b.x + i * 3, b.y)), long ? o : 0, long ? 0 : o, 0, { sx: l / n / 20.8, sy: Math.min(b.hw, b.hh) / 20.5, rot: (long ? 0 : HALF) + (pick(b.y + i, b.x) < 0.5 ? 0 : Math.PI) }); } },
  pump: (put, b) => put('pump', 0, 0, 4, b.hw >= b.hh ? { sx: b.hw / 60, sy: b.hh / 32 } : { sx: b.hh / 60, sy: b.hw / 32, rot: HALF }),
  abutment: boxed('abutment', 60, 30, 20),
  rib: boxed('ribHead', 9.6, 12.5, 24),
  ribFar: (put, b) => put('ribHead', 0, 0, 24, { sx: b.hw / 9.6, sy: b.hh / 12.5, rot: Math.PI }),
  skiff: (put, b) => put(oneOf(['skiff0', 'skiff1', 'skiff2'], pick(b.x, b.y)), 0, 0, 0, { sx: (b.hw + b.r) / 101, sy: b.r / 29 }),
  stack: (put, b) => put(oneOf(['stack0', 'stack1', 'stack2'], pick(b.x, b.y)), 0, 0, 8, { sx: b.hw / 58, sy: b.hh / 24 }),
  pew: (put, b) => put(pick(b.x, b.y) < 0.6 ? 'pew0' : 'pew1', 0, 0, 2, { sx: b.hw / 34, sy: b.hh / 12 }),
  grave: (put, b) => put(oneOf(['grave0', 'grave1', 'grave2'], pick(b.x, b.y)), 0, 0, 0, { sx: b.hw / 14 }),
  // Giants are too tall for their tops to be seen: only the trunk and its roots.
  giant: round(['giant'], 41, 62),
};
/**
 * What stands taller than a man, and so is drawn over anyone beside it. People are drawn on top of everything else,
 * whether or not it stops a bullet. That goes for a giant too: the trunk keeps people off, so all they ever stand on is its roots. An infected climbing over something is then seen on it, too.
 */
export const TALL: ReadonlySet<string> = new Set(['wall', 'stone', 'tree', 'leg', 'post', 'crane', 'cab', 'trailer', 'door', 'doorShut', 'pitpost', 'deckhouse']);
/** Whether a solid thing is drawn above people's heads. */
export const overhead = (b: Pick<Block, 'kind' | 'low'>) => !b.low && TALL.has(b.kind);
/** Things dropped on the floor, and how wide each piece really is. */
/** Both halves of an end of a hull, of which only the one toward -y is on the sheet, with a pixel to spare past the keel. */
const hull = (art: Art, size: number, each: (fy: number, look: Look) => void) => { for (const flip of [false, true]) each((half(art).h - 1) * size * (flip ? 1 : -1), { sx: size, flip }); };
const HALVED: ReadonlySet<Art> = new Set(['bgBow', 'bgStern']);
const LYING: Record<string, Art> = { rug: 'rug', litter: 'litter', shoes: 'boots', stain: 'pool0', smear: 'burst0', broken: 'broken', shards: 'shards', sill: 'sill', doorDown: 'doorDown', doorSplit: 'doorSplit', tether: 'tether', hullBow: 'bgBow', hullStern: 'bgStern', gangplank: 'gangplank', foresteps: 'bgSteps', deckbeam: 'deckbeam' };
/** Everything else that stands or grows without being solid. `over` goes above people's heads. */
const LOOSE: Record<string, { over?: boolean; /** Sits on something solid, still below people. */ atop?: boolean; draw(put: Put, d: Decor, t: number): void }> = {
  lantern: { draw: (put) => put('lantern', 0, 0, 16) },
  bush: { draw(put, d) { const k = pick(d.x, d.y), fern = k < 0.34, art = fern ? oneOf(['fern0', 'fern1', 'fern2'], k / 0.34) : oneOf(['bush0', 'bush1', 'bush2'], (k - 0.34) / 0.66), v = 0.72 + 0.3 * pick(d.y, d.x); put(art, 0, 0, fern ? 2 : 4, { sx: d.r * (fern ? 1.25 / 17 : 1.12 / 20), tint: [v, v, v] }); } },
  crag: { draw: (put, d) => put(oneOf(ROCKS, pick(d.x, d.y)), 0, 0, 0, { sx: d.r * 1.12 / 28, tall: 1.8, tint: [0.9, 0.9, 0.9] }) },
  bank: { draw: (put, d) => put(oneOf(ROCKS, pick(d.x, d.y)), 0, 0, 0, { sx: d.r * 1.1 / 28, tall: 1.6, tint: [1.25, 1.27, 1.3], gloss: 1 }) },
  // Foam sliding downstream, brightest in the middle of its run.
  rapid: { draw(put, d, t) { const run = (t * 1.7 + d.x * 0.013) % 1, k = Math.sin(run * Math.PI); for (const [x, y, s] of [[0, 0, 1], [-9, 6, 0.7]] as const) put('foam', (run - 0.5) * 42 + x, y, 0, { sx: d.r * (0.6 + 0.6 * k) * s / 24, sy: 0.25 + 0.55 * k * s, tint: [0.35 + 0.65 * k, 0.35 + 0.65 * k, 0.35 + 0.65 * k] }); } },
  straw: { draw: (put, d) => put('straw', 0, 0, 0, { sx: d.r * 1.25 / 21 }) },
  track: { draw: (put, d) => put('track', 0, 0, 0, { sx: d.r / 16 }) },
  root: { draw: (put, d) => { const k = pick(d.x, d.y); put(k < 0.6 ? 'creeper0' : 'creeper1', d.r * 0.55, 0, 1, { sx: d.r / 48, flip: k * 10 % 1 < 0.5 }); } },
  // Drawn over people but kept low, or it would throw a shadow like a wall.
  lintel: { over: true, draw: (put, d) => { const n = Math.max(1, Math.round(d.r / 32)); for (let i = 0; i < n; i++) put('lintel', (i * 2 + 1 - n) * d.r / n, 0, 3, { sx: d.r / n / 33, tall: 0.25, rot: pick(d.x + i, d.y) < 0.5 ? 0 : Math.PI }); } },
  pitlamp: { over: true, draw: (put) => put('pitlamp', 0, 0, 12, { tall: 0.6 }) },
  saw: { atop: true, draw(put, d, t) { put('blade', Math.sin(t * 90) * 0.5, 0, 24, { sx: d.r / 34 }); } },
  // A flight of stairs, from the floor it leaves and from the one it comes out on. It is framed like part of the building, and its far half is always in the dark under the floor.
  stepsUp: { draw: (put, d) => put('stairUp', 0, 0, 0, { sx: d.r / 46 }) },
  stepsDown: { draw: (put, d) => put('stairDown', 0, 0, 0, { sx: d.r / 46 }) },
  tower: { over: true, draw: (put, d) => put('tower', 0, 0, 78, { sx: d.r / 62 }) },
  // The river side of these is toward -y.
  // The barge that can be cut loose: its ends, and its straight sides.
  escBow: { draw: (put, d) => hull('escBow', d.r / 92.5, (y, look) => put('escBow', 0, y, 0, look)) },
  escStern: { draw: (put, d) => hull('escStern', d.r / 55, (y, look) => put('escStern', 0, y, 0, look)) },
  escSteps: { atop: true, draw: (put, d) => put('escSteps', 0, 0, 0, { sx: d.r / 20 }) },
  escBeam: { atop: true, draw: (put, d) => put('deckbeam', 0, 0, 0, { sx: d.r / 31 }) },
  hatchCover: { draw: (put, d) => put('bgHatch', 0, 0, 0, { sx: d.r / 62, tall: 0.4 }) },
  gunwale: { draw: (put, d) => run(put, d.r, ['escSide'], 116, 0) },
  // Where one lies until the map is laid out.
  mooring: { draw: () => {} },
  tyre: { draw: (put) => put('bgTire', 0, 0, 0) },
  anchorIron: { draw: (put, d) => put('anchorIron', 0, 0, 0, { sx: d.r / 34 }) },
  derrick: { over: true, draw: (put, d) => put('derrick', 0, 0, 70, { sx: d.r / 100, tall: 0.6 }) },
  coil: { draw: (put, d) => put('bgRope', 0, 0, 0, { sx: d.r / 19 }) },
  // Boards on posts, pointing the way along +x. They would throw shadows like walls if they stood their full height.
  signBench: { draw: (put) => put('signBench', 0, 0, 6, { tall: 0.15 }) },
  signWheel: { draw: (put) => put('signWheel', 0, 0, 6, { tall: 0.15 }) },
  // A doorway past boarding up: the wreck of its frame, and what is left of the posts.
  frameSmashed: { draw: (put, d) => put('frameSmashed', 0, 0, 0, { sx: d.r / 1.07 / 42, sy: 1 }) },
  postSmashed: { over: true, draw: (put) => put('postSmashed', 0, 0, 0) },
  nameboard: { draw: (put) => put('nameboard', 0, 0, 8) },
  breach: { draw: (put, d) => put('breach', 0, 0, 0, { sx: d.r / 42 }) },
  silt: { draw: (put, d) => put(oneOf(['silt0', 'silt1'], pick(d.x, d.y)), 0, 0, 0, { sx: d.r / 42 }) },
  dockEdge: { draw: (put, d) => run(put, d.r, ['dockEdge0', 'dockEdge1'], 77, 0, {}, d.x) },
  pilehead: { draw: (put, d) => put(oneOf(['pile0', 'pile1'], pick(d.x, d.y)), 0, 0, 0, { sx: d.r / 14, rot: pick(d.y, d.x) * 6.28 }) },
  cleat: { draw: (put) => put('cleat', 0, 0, 10) },
  net: { draw: (put, d) => put('cargoNet', 0, 0, 0, { sx: d.r / 54 }) },
  stormLamp: { draw: (put) => put('stormLamp', 0, 0, 2) },
  handTruck: { draw: (put, d) => put('handTruck', 0, 0, 0, { sx: d.r / 33 }) },
  lockLeaf: { draw: (put, d) => put('lockLeaf', 0, 0, 0, { sx: d.r / 32, sy: 1 }) },
  floorTimber: { draw: (put, d) => run(put, d.r, ['floorTimber'], 52, 0) },
  strake: { draw: (put, d) => put('strake', 0, 0, 0, { sx: d.r / 46 }) },
  ribband: { draw: (put, d) => run(put, d.r, ['strake'], 92, 0, { sy: 0.5 }) },
  oars: { draw: (put, d) => put('oars', 0, 0, 0, { sx: d.r / 72 }) },
  tarPot: { draw: (put, d) => put('tarPot', 0, 0, 0, { sx: d.r / 26 }) },
  mound: { draw: (put, d) => put('barrow', 0, 0, 0, { sx: d.r / 38 }) },
  aisle: { draw: (put, d) => run(put, d.r, ['aisle'], 80, 0) },
  chain: { draw: (put, d) => run(put, d.r, ['chain'], 40, 4) },
  flotsam: { draw: (put, d) => put(pick(d.x, d.y) < 0.5 ? 'flotsam0' : 'flotsam1', 0, 0, 0, { sx: d.r / 38 }) },
  // The frame that holds up a stage overhead, seen from below it.
  trestle: { over: true, draw: (put, d) => timber(put, d.r, 5.5, 0, 56, d.x, 'beam', 0, 0.8) },
  // A dock crane's jib and the house that turns with it, out to where its hook hangs.
  jib: { over: true, draw(put, d) {
    put('craneHouse', -4, 0, 60, {});
    const from = 34, to = d.r - 14, n = Math.max(1, Math.round((to - from) / 42)), w = (k: number) => 1 - 0.45 * k;
    for (let i = 0; i < n; i++) put('jib', from + (i + 0.5) * (to - from) / n, -8 + 8 * (i + 0.5) / n, 84, { sx: (to - from) / n / 41, sy: w((i + 0.5) / n), rot: 8 / (to - from) });
    put('jibHead', d.r, 0, 84, { sy: 0.62 });
  } },
  boom: { over: true, draw: (put, d) => put('boom', d.r * 0.5, 0, 80, { sx: d.r * 0.55 / 66, sy: 1 }) },
};

/** What lies about on the ground, by what the ground is. Each spot always gets the same thing. */
const LITTER: Record<'woods' | 'open' | 'trail' | 'stony' | 'pit', readonly (readonly [Art, number])[]> = {
  woods: [['leaves0', 5], ['leaves1', 5], ['twigs0', 3], ['twigs1', 2], ['fern0', 2], ['fern2', 2], ['shrooms', 1.4], ['grass1', 2]],
  open: [['grass0', 5], ['grass1', 5], ['leaves0', 3], ['leaves1', 2], ['twigs0', 2], ['pebbles', 1.5]],
  trail: [['pebbles', 4], ['leaves1', 2], ['twigs0', 1], ['grass0', 1]],
  pit: [['pebbles', 1]],
  stony: [['pebbles', 6], ['grass0', 1.5], ['twigs0', 1]],
};
const CELL = 36;
/** Man-made edges, each lying along its own length. */
const EDGES: ReadonlySet<string> = new Set(['dockEdge', 'bulwark', 'hullSide']);
/** Boards of other makes. Each drawing is the size of a floorboard. */
const FLOORS: Record<string, readonly Art[]> = { plain: ['board0', 'board1', 'board2', 'board3'], deck: ['deck0', 'deck1', 'deck2', 'deck3'], flag: ['flag0', 'flag1', 'flag2'], pier: [...Array.from({ length: 5 }, () => ['pier0', 'pier2', 'pier3'] as const).flat(), 'pier1'] };

/** Draws the scenery in view. Things on the ground go under whoever walks past, and treetops go over them. */
export class Scenery {
  private decor = new Map<number, Decor[]>();
  private boards: Paint[];
  /** Ground under a floor, where nothing grows or blows in. */
  private indoors = new Set<number>();
  constructor(private map: WorldMap) {
    this.boards = map.paint.filter((p) => p.boards);
    const laid = new Set<number>();
    for (const p of this.boards) for (let u = -p.hw; u <= p.hw; u += 5) for (const v of [-p.hh, 0, p.hh]) { const k = this.patch(p.x + Math.cos(p.a) * u - Math.sin(p.a) * v, p.y + Math.sin(p.a) * u + Math.cos(p.a) * v); this.indoors.add(k); if (p.look) laid.add(k); }
    // Where something has been built to the water's edge no loose rock lies on it.
    const built = [...map.decor.filter((d) => EDGES.has(d.kind)), ...map.blocks.filter((b) => EDGES.has(b.kind)).map((b) => ({ x: b.x, y: b.y, a: b.a ?? 0, r: b.hw }))], onEdge = (d: Decor) => (d.kind === 'bank' || d.kind === 'crag') && ([[0, 0], [14, 0], [-14, 0], [0, 14], [0, -14]].some(([x, y]) => laid.has(this.patch(d.x + x, d.y + y))) || built.some((e) => { const c = Math.cos(e.a), n = Math.sin(e.a), dx = d.x - e.x, dy = d.y - e.y; return Math.abs(dx * c + dy * n) < e.r + d.r && Math.abs(dy * c - dx * n) < d.r + 16; }));
    for (const d of map.decor) { if (onEdge(d)) continue; const k = this.key(d.x, d.y), at = this.decor.get(k); if (at) at.push(d); else this.decor.set(k, [d]); }
  }
  private patch(x: number, y: number) { return Math.floor(y / 8) * 10000 + Math.floor(x / 8); }
  private key(x: number, y: number) { return Math.floor(y / 256) * 1000 + Math.floor(x / 256); }
  private near(cam: { x: number; y: number }, w: number, h: number, fn: (d: Decor) => void) {
    for (let y = cam.y - 40; y < cam.y + h + 296; y += 256) for (let x = cam.x - 40; x < cam.x + w + 296; x += 256) this.decor.get(this.key(x, y))?.forEach(fn);
  }
  /** What lies flat: boards, then whatever has been dropped on them. Blood goes over all of it. */
  floor(gfx: Renderer, cam: { x: number; y: number }, /** An upper floor, with no ground of its own. */ bare = false) {
    if (!bare) this.scatter(gfx, cam);
    for (const p of this.boards) {
      if (p.look === 'none') continue;
      const c = Math.cos(p.a), s = Math.sin(p.a), L = 72.4, reach = p.hw + p.hh;
      if (p.x < cam.x - reach || p.y < cam.y - reach || p.x > cam.x + gfx.width + reach || p.y > cam.y + gfx.height + reach) continue;
      gfx.shape(1, p.x - cam.x, p.y - cam.y, p.hw, p.hh + 1, p.a, 0, 0.035, 0.028, 0.022);
      // Rows start at different points, so the joints never line up.
      for (let at = -p.hw - pick(p.x, p.y) * L, i = 0; at < p.hw; at += L, i++) {
        const from = Math.max(at, -p.hw), to = Math.min(at + L, p.hw), k = pick(p.x + i * 3.1, p.y);
        if (to - from < 2) continue;
        const mid = (from + to) / 2, tone = 0.6 + 0.4 * pick(p.y, p.x + i), tint: Tint = [tone, tone * 0.97, tone * 0.92];
        cut(gfx, oneOf(FLOORS[p.look ?? 'plain'], k), p.x + c * mid - cam.x, p.y + s * mid - cam.y, p.a + (k * FLOORS[p.look ?? 'plain'].length * 2 % 1 < 0.5 ? 0 : Math.PI), (to - from) / 2 + 0.7, p.hh * 1.19, (to - from) / L, tint);
      }
    }
    // The ends of a hull are deck themselves, so they go under whatever else lies there.
    for (const under of [true, false]) this.near(cam, gfx.width, gfx.height, (d) => {
      const art = LYING[d.kind], x = d.x - cam.x, y = d.y - cam.y;
      if (!art || HALVED.has(art) !== under) return;
      const size = d.r / half(art).w;
      if (under) hull(art, size, (fy, look) => place(gfx, art, x - Math.sin(d.a) * fy, y + Math.cos(d.a) * fy, d.a, 0, look));
      else place(gfx, art, x, y, d.a, 0, { sx: size });
    });
  }
  /** Leaves, stones and small growth. Worked out as it comes into view, so a map of any size costs nothing extra. */
  private scatter(gfx: Renderer, cam: { x: number; y: number }) {
    const land = this.map.terrain;
    if (!land) return;
    for (let j = Math.floor(cam.y / CELL) - 1; j <= (cam.y + gfx.height) / CELL + 1; j++) for (let i = Math.floor(cam.x / CELL) - 1; i <= (cam.x + gfx.width) / CELL + 1; i++) {
      const k = pick(i, j), x = (i + pick(j, i)) * CELL, y = (j + pick(i + 0.5, j)) * CELL, at = (Math.floor(y / FIELD) * land.cols + Math.floor(x / FIELD)) * 4;
      if (x < 0 || y < 0 || x >= this.map.w || y >= this.map.h || this.indoors.has(this.patch(x, y))) continue;
      const worn = land.pixels[at] / 255, wet = land.pixels[at + 1] / 255, wild = land.pixels[at + 2] / 255, rock = land.pixels[at + 3] / 255;
      if (wet > 0.02) continue;
      const pit = this.map.below !== undefined && y > this.map.below.y;
      if (pit && wild > 0.4) continue;
      const of = pit ? 'pit' : rock > 0.4 ? 'stony' : wild > 0.5 ? 'woods' : worn > 0.45 ? 'trail' : 'open';
      if (k > (of === 'trail' || pit ? 0.3 : 0.62)) continue;
      const list = LITTER[of];
      let n = pick(i * 1.7, j * 2.3) * list.reduce((sum, q) => sum + q[1], 0), art = list[0][0];
      for (const [a, w] of list) { art = a; if ((n -= w) < 0) break; }
      const v = 0.62 + 0.3 * pick(j * 3.1, i);
      place(gfx, art, x - cam.x, y - cam.y, k * 90, 0, { sx: 0.6 + 0.45 * pick(i, j * 1.9), tint: [v, v, v], tall: 0.7 });
    }
  }
  draw(gfx: Renderer, cam: { x: number; y: number }, t: number, over: boolean) {
    const putter = (x: number, y: number, a: number): Put => {
      const c = Math.cos(a), s = Math.sin(a), px = x - cam.x, py = y - cam.y;
      return (art, fx, fy, z, look = {}) => place(gfx, art, px + fx * c - fy * s, py + fx * s + fy * c, a + (look.rot ?? 0), z, look);
    };
    const loose = (atop = false) => this.near(cam, gfx.width, gfx.height, (d) => { const it = LOOSE[d.kind]; if (it && (it.over ?? false) === over && (it.atop ?? false) === atop) it.draw(putter(d.x, d.y, d.a), d, t); });
    if (!over) loose();
    for (const b of this.map.blocks) {
      const r = b.hw + b.hh + b.r + 46;
      if (b.x < cam.x - r || b.y < cam.y - r || b.x > cam.x + gfx.width + r || b.y > cam.y + gfx.height + r) continue;
      if (overhead(b) !== over) continue;
      SOLID[b.look ?? b.kind]?.(putter(b.x, b.y, b.a ?? 0), b, t);
      if (b.kind === 'firepit') for (let i = 0; i < 5; i++) gfx.shape(0, b.x - cam.x + Math.cos(i * 1.3) * 5, b.y - cam.y + Math.sin(i * 1.3) * 5, 2 + Math.sin(t * 9 + i * 2), 2.4 + Math.sin(t * 13 + i), 0, 8, 2.2, 0.8 + 0.3 * Math.sin(t * 7 + i), 0.15);
    }
    // The pits of a washout run together into one gully.
    if (!over) this.map.blocks.forEach((b, i, all) => {
      const p = all[i - 1];
      if (b.kind !== 'washout' || p?.gate !== b.gate || p?.kind !== b.kind) return;
      const x = (p.x + b.x) / 2, y = (p.y + b.y) / 2, r = (p.r + b.r) / 2;
      putter(x, y, Math.atan2(b.y - p.y, b.x - p.x))('gully', 0, 0, 1, { sx: Math.hypot(b.x - p.x, b.y - p.y) / 74, sy: r / 34, rot: pick(x, y) < 0.5 ? 0 : Math.PI });
    });
    loose(!over);
  }
}
/** Whether something on a map has art of its own. */
export const drawn = (kind: string) => kind in SOLID || kind in LOOSE || kind in LYING;
