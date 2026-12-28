import { Rng } from '../core/math';
import { Plan } from '../map/plan';
import { makeNoise, signedDistance } from '../map/shape';
import { FIELD, type Terrain, type WorldMap } from '../map/world';

/** Where everything stands. The yard never changes, so each spot can be named and used by other files. */
export const STATION = {
  w: 1960, h: 1440,
  yard: { x1: 210, y1: 170, x2: 1750, y2: 1150 },
  road: 690, half: 78,
  office: { x: 695, y: 365, w: 870, h: 290, divide: 640 },
  truck: { x: 420, y: 690 }, deck: { x: 1030, y: 690 }, barrier: { x: 1750, y: 690 },
  rack: { x: 735, y: 262 }, survey: { x: 906, y: 264 }, notices: { x: 1044, y: 258 }, desk: { x: 865, y: 388 }, beam: { x: 1010, y: 480 }, window: { x: 1010, y: 510 },
  cot: { x: 324, y: 262 }, mount: { x: 408, y: 240 }, shelf: { x: 505, y: 246 }, stove: { x: 470, y: 345 }, radio: { x: 575, y: 474 }, hook: { x: 503, y: 480 },
  range: { line: 1230, rail: { x: 1450, y: 368 }, far: 1625 },
  wallLamp: { x: 818, y: 252 },
  /** Lamps on iron arms. `a` is the way the arm points, from the wall or pole that holds it. */
  lamps: [
    { x: 690, y: 556, r: 250, a: Math.PI / 2 }, { x: 1072, y: 560, r: 280, a: Math.PI / 2 }, { x: 400, y: 560, r: 250, a: Math.PI / 2 },
    { x: 1660, y: 578, r: 270, a: Math.PI, pole: true }, { x: 1530, y: 232, r: 300, a: Math.PI / 2, pole: true }, { x: 1252, y: 480, r: 250, a: Math.PI, pole: true }, { x: 1030, y: 824, r: 250, a: 0, pole: true }, { x: 420, y: 880, r: 240, a: Math.PI, pole: true },
  ] as readonly { x: number; y: number; r: number; a: number; pole?: boolean }[],
  parked: [{ x: 880, y: 930, a: -1.6 }, { x: 1030, y: 922, a: -1.54 }, { x: 1180, y: 934, a: -1.59 }],
  spare: [{ x: 1330, y: 928, a: -1.55 }, { x: 730, y: 932, a: -1.57 }, { x: 1480, y: 936, a: -1.62 }, { x: 580, y: 926, a: -1.53 }, ...[1105, 955, 1255, 805, 1405, 655, 1555, 505].map((x, i) => ({ x, y: 1250 + (i % 3) * 5, a: -1.57 + (i % 4 - 1.5) * 0.03 }))],
  /** Things to use, and where to stand for them. */
  lever: { x: 684, y: 498 }, spike: { x: 1047, y: 478 }, sill: { x: 976, y: 503 }, bench: { x: 1222, y: 262 }, hatch: { x: 1030, y: 790 }, step: { x: 236, y: 412 }, tin: { x: 566, y: 246 }, dish: { x: 512, y: 318 }, sign: { x: 1664, y: 548 },
} as const;

/** Where a lamp's arm is fixed. */
export const mount = ({ x, y, a }: { x: number; y: number; a: number }) => ({ x: x - Math.cos(a) * 44, y: y - Math.sin(a) * 44 });

/** The base: one yard, one building, one road through. Laid out by hand, the same every time. */
export function station(rng = new Rng(7), extra = 0): WorldMap {
  const { w, h, yard, road, half, office: o, truck, barrier, range } = STATION, p = new Plan(rng), LOW = { low: true };
  // Two rooms: one to live in, one to work in.
  const west = o.x - o.w / 2, left = o.divide - west, right = o.w - left;
  p.room(west + left / 2, o.y, left, o.h, [['w', 45, 80], ['e', 40, 84]], 'siding');
  p.room(o.divide + right / 2, o.y, right, o.h, [['w', 40, 84], ['s', 760 - (o.divide + right / 2), 88]], 'siding');
  const seen = new Set<string>();
  p.blocks = p.blocks.filter((b) => { const k = `${Math.round(b.x)},${Math.round(b.y)}`; if (seen.has(k)) return false; seen.add(k); return true; });
  const flat = (kind: string, at: { x: number; y: number }, hw: number, hh: number) => p.box(kind, at.x, at.y, hw, hh, 0, LOW);
  flat('armsLocker', STATION.rack, 72, 25); flat('surveyWall', STATION.survey, 74, 28); flat('noticeBoard', STATION.notices, 45, 22); flat('payDesk', STATION.desk, 54, 25); flat('weighBeam', STATION.beam, 46, 12);
  flat('cot', STATION.cot, 48, 22); flat('findShelf', STATION.shelf, 62, 14); p.round('stove', STATION.stove.x, STATION.stove.y, 15); flat('bareTable', STATION.radio, 38, 15);
  p.box('chest', 322, 476, 18, 11, 0, LOW).box('woodpile', 440, 482, 30, 13, 0, LOW);
  p.dress('rug', 408, 392, 56, 0.05).dress('shoes', 372, 300, 12, 1.1).dress('sill', west, o.y + 45, 43, Math.PI / 2).dress('sill', o.divide, o.y + 40, 45, Math.PI / 2).dress('sill', 760, o.y + o.h / 2, 47, 0);
  // The truck to leave in, and the parked ones.
  p.box('trailer', truck.x, truck.y, 150, 50).box('cab', truck.x + 224, truck.y, 66, 52);
  for (const q of [...STATION.parked, ...STATION.spare.slice(0, extra)]) p.box('cab', q.x, q.y, 66, 52, q.a).box('hitch', q.x - Math.cos(q.a) * 118, q.y - Math.sin(q.a) * 118, 57, 47, q.a, LOW);
  for (const q of STATION.lamps) if (q.pole) { const at = mount(q); p.round('lampPole', at.x, at.y, 8); }
  // The range: a rail to stand things on, dummies, and a bank of logs that stops whatever misses.
  p.log('seat', range.rail.x, range.rail.y, 92, 10, Math.PI / 2, LOW);
  for (const y of [272, 370, 464]) p.box('dummy', range.far - 25, y, 8, 22, 0, LOW);
  for (const y of [282, 440]) p.box('logs', range.far + 52, y, 74, 26, Math.PI / 2);
  p.box('crate', range.line - 8, 262, 20, 20, 0.12, LOW).log('seat', range.line, 372, 60, 7, Math.PI / 2, LOW);
  // What a working yard leaves lying about.
  for (const [x, y] of [[300, 900], [334, 916], [306, 936]] as const) p.round('barrel', x, y, 16);
  p.box('crate', 436, 1000, 22, 22, 0.2).box('crate', 480, 1006, 18, 18, -0.15).round('wheel', 262, 1010, 20, LOW).round('wheel', 300, 1030, 20, LOW).box('logs', 1650, 930, 104, 36, 1.6).round('stump', 1590, 1034, 20, LOW).round('barrel', 1130, 560, 16);
  // The fence, with the road let through it: gates where trucks came in, a barrier where they went out.
  const { x1, y1, x2, y2 } = yard, run = (ax: number, ay: number, bx: number, by: number) => {
    const n = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / 150));
    let px = ax, py = ay;
    for (let i = 1; i <= n; i++) { const k = i / n, off = i === n ? 0 : rng.range(-7, 7), nx = ax + (bx - ax) * k + (ax === bx ? off : 0), ny = ay + (by - ay) * k + (ay === by ? off : 0); p.wall(px, py, nx, ny, 'fence', 6, LOW); px = nx; py = ny; }
  };
  run(x1, y1, x2, y1); run(x1, y2, x2, y2);
  for (const x of [x1, x2]) { const g = half + 26; run(x, y1, x, road - g); run(x, road + g, x, y2); for (const s of [-1, 1]) p.box('gatepost', x, road + s * (half + 14), 11, 11); }
  for (const s of [-1, 1]) p.box('gateleaf', x1, road + s * (half / 2 + 1), half / 2 - 1, 5, -s * Math.PI / 2, LOW);
  p.box('barrier', barrier.x, barrier.y + 8, 96, 5, Math.PI / 2, LOW);

  p.lamp(STATION.stove.x, STATION.stove.y, 250, [1.25, 0.46, 0.15]).lamp(STATION.desk.x + 38, STATION.desk.y - 10, 250, [0.95, 0.61, 0.3]).lamp(STATION.hook.x, STATION.hook.y - 16, 190, [0.95, 0.58, 0.26]).lamp(STATION.wallLamp.x, STATION.wallLamp.y + 16, 270, [1.1, 0.72, 0.36]);
  for (const q of STATION.lamps) p.lamp(q.x, q.y, q.r, [1.0, 0.66, 0.32]);

  // The land: worn bare in the yard, rutted along the road, and grown over beyond the fence.
  const cols = Math.ceil(w / FIELD), rows = Math.ceil(h / FIELD), n = cols * rows, mask = new Uint8Array(n), noise = makeNoise(rng), pixels = new Uint8Array(n * 4), tracks = new Uint8Array(n * 2);
  // Past the edge the ground repeats the last strip of the map, so the road runs dead straight by the time it gets there.
  const middle = (x: number) => road + 5 * Math.sin(x * 0.006 + 1) * Math.max(0, Math.min(1, (w - 60 - x) / 300));
  for (let i = 0; i < n; i++) { const x = (i % cols + 0.5) * FIELD, y = (Math.floor(i / cols) + 0.5) * FIELD; mask[i] = Number(x > x1 && x < x2 && y > y1 && y < y2); }
  const walk = signedDistance(mask, cols, rows).map((d) => d * FIELD);
  for (let i = 0; i < n; i++) {
    const x = (i % cols + 0.5) * FIELD, y = (Math.floor(i / cols) + 0.5) * FIELD, off = y - middle(x), on = Math.max(0, Math.min(1, (92 - Math.abs(off)) / 26));
    pixels[i * 4] = 255 * Math.max(on * 0.95, walk[i] > 0 ? Math.min(1, walk[i] / 80) * (0.35 + 0.5 * noise(x * 0.006, y * 0.006)) : 0);
    pixels[i * 4 + 2] = 255 * Math.max(0, Math.min(1, 0.42 - walk[i] / 60)) * (1 - on);
    tracks[i * 2] = Math.max(0, Math.min(255, 128 + off * 1.4)); tracks[i * 2 + 1] = Math.max(0, Math.min(1, (78 - Math.abs(off)) / 22)) * 255;
  }
  const terrain: Terrain = { cols, rows, walk, hard: walk, wet: new Float32Array(n), pixels, tracks };
  for (let tries = 0, trees: { x: number; y: number }[] = []; tries < 4000; tries++) {
    const x = rng.range(-20, w + 20), y = rng.range(-20, h + 20), d = Math.max(x1 - x, x - x2, y1 - y, y - y2);
    if (d < 46 || Math.abs(y - road) < 120 || STATION.spare.some((q) => Math.abs(q.x - x) < 76 && y > q.y - 92 && y < q.y + 200) || trees.some((t) => Math.hypot(t.x - x, t.y - y) < 62)) continue;
    trees.push({ x, y }); p.round('tree', x, y, rng.range(15, 23), { wild: true });
    if (rng.chance(0.6)) p.dress('bush', x + rng.range(-46, 46), y + rng.range(-46, 46), rng.range(13, 22), rng.range(0, 6));
  }
  for (let i = 0; i < 90; i++) { const top = rng.chance(0.5), side = rng.chance(0.4), x = side ? (top ? x1 - rng.range(8, 40) : x2 + rng.range(8, 40)) : rng.range(x1, x2), y = side ? rng.range(y1, y2) : top ? y1 - rng.range(8, 40) : y2 + rng.range(8, 40); if (Math.abs(y - road) > 104) p.dress('bush', x, y, rng.range(10, 19), rng.range(0, 6)); }
  return {
    w, h, start: { x: 664, y: 606 }, blocks: p.blocks, stations: [], gates: [], decor: p.decor, paint: p.paint, lamps: p.lamps, terrain, art: 'station',
    places: [{ id: 'station', name: 'Weigh station', x: (x1 + x2) / 2, y: (y1 + y2) / 2, rx: 1200, ry: 1200, fog: 0.22 }],
  };
}
