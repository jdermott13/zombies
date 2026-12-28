import type { Plan, Side } from '../../map/plan';
import { HULL, SIDE, bowLine, curve, sternLine, type End } from './hull';

/**
 * Each version is drawn by hand around its own centre. For anything along the levee road +y faces the road, so on the
 * river side the water is toward -y. Sizes and gaps follow the same rules as the camp: a man is about 33 across.
 */
export type Version = (p: Plan) => void;
const LOW = { low: true };
const UP = Math.PI / 2;
const COLD: [number, number, number] = [0.5, 0.62, 0.72];
const TAR: [number, number, number] = [0.15, 0.13, 0.11];

const bunk = (p: Plan, x: number, y: number, a = 0) => p.box('bunk', x, y, 46, 20, a, LOW);
const barrel = (p: Plan, x: number, y: number) => p.round('barrel', x, y, 16);
const crate = (p: Plan, x: number, y: number, s = 22, a = 0.1) => p.box('crate', x, y, s, s, a);
/** Freight stacked higher than a man, so it hides whatever is behind it. */
const freight = (p: Plan, x: number, y: number, a = 0, long = 3) => { for (let i = 0; i < long; i++) { const o = (i - (long - 1) / 2) * 46; p.box('crate', x + Math.cos(a) * o, y + Math.sin(a) * o, 22, 22, a); } };
/** A flight of stairs, climbing the way `a` points. It needs room to stand past both ends: the foot below, the head above. */
const stairs = (p: Plan, x: number, y: number, a = 0) => p.box('stairs', x, y, 46, 30, a, LOW);
/** The outside of an upper floor. Each opening looks out over the yard from behind a rail, unless it leads somewhere. */
const loft = (p: Plan, x: number, y: number, w: number, h: number, gaps: [side: Side, at: number, wide: number, through?: boolean][]) => {
  p.room(x, y, w, h, gaps.map(([side, at, wide]) => [side, at, wide]));
  for (const [side, at, wide, through] of gaps) if (!through) {
    const flat = side === 'n' || side === 's', o = side === 'n' ? -h / 2 : side === 's' ? h / 2 : side === 'e' ? w / 2 : -w / 2;
    p.box('rail', x + (flat ? at : o), y + (flat ? o : at), wide / 2, 2, flat ? 0 : UP, LOW);
  }
};
/** Where a line is made fast. High ends stand on upper floors, low ends on the ground. */
const anchor = (p: Plan, x: number, y: number) => p.round('anchor', x, y, 9);
/** A board walk or porch that stays above the flood. */
const walk = (p: Plan, x: number, y: number, w: number, h: number, a = 0) => p.floor(x, y, w, h, undefined, a);

/** A stretch of the barge from one point along it to another, with a gap wherever `gaps` says: which side, how far along, how wide. The bow is toward +x and the river toward -y. */
const hull = (p: Plan, from: number, to: number, gaps: [side: -1 | 1, at: number, wide: number][], ox = 0, oy = 0, a = 0) => {
  const { half, bow, stern, x0, x1 } = HULL, c = Math.cos(a), n = Math.sin(a), at = (x: number, y: number) => ({ x: ox + x * c - y * n, y: oy + x * n + y * c });
  const side = (kind: string, u: number, v: number, x: number, y: number, more = LOW) => { const q = at((u + x) / 2, (v + y) / 2); p.box(kind, q.x, q.y, Math.hypot(x - u, y - v) / 2, SIDE.thick, a + Math.atan2(y - v, x - u), more); };
  // The deck, plank by plank, cut to the lines of the hull and ragged where it has broken.
  for (let i = 0, rows = 23, w = half * 2 / rows; i < rows; i++) {
    const y = (i + 0.5) * w - half, out = Math.abs(y) / half, reach = (line: (t: number) => number) => { let t = 1; while (t > 0 && line(t) < out) t -= 0.01; return t; };
    const l = Math.max(x0 - stern * reach(sternLine), from + (from > x0 ? p.rng.range(-14, 14) : -999)), r = Math.min(x1 + bow * reach(bowLine), to + (to < x1 ? p.rng.range(-14, 14) : 999)), k = p.rng.range(0.8, 1.15), q = at((l + r) / 2, y);
    p.paint.push({ ...q, hw: (r - l) / 2, hh: w / 2 - 0.8, a, c: [0.2 * k, 0.15 * k, 0.1 * k], boards: true });
  }
  for (const s of [-1, 1] as const) {
    let u = Math.max(from, x0);
    const run = (x: number) => { if (x - u > 8) s < 0 ? side('bulwark', u, -half, x, -half) : side('bulwark', x, half, u, half); };
    for (const [, x, wide] of gaps.filter((g) => g[0] === s).sort((q, o) => q[1] - o[1])) { run(x - wide / 2); u = x + wide / 2; }
    run(Math.min(to, x1));
  }
  // Each end is drawn whole. What stops people follows the same curve in short lengths.
  const round = (end: End, x: number, way: number, length: number) => {
    const pts = curve(end, length, half, 7), q = at(x + way * (length + 21) / 2, 0);
    for (let i = 0; i + 1 < pts.length; i++) side('hullSide', x + pts[i].x * way, pts[i].y, x + pts[i + 1].x * way, pts[i + 1].y);
    p.dress(end === 'bow' ? 'hullBow' : 'hullStern', q.x, q.y, (length + 25) / 2, a + (way < 0 ? Math.PI : 0));
  };
  // The foredeck is raised, with steps right across it. A beam covers the joint at the stern, on each side of the deckhouse.
  if (to > x1) { round('bow', x1, 1, bow); const q = at(x1 + 17, 0); p.dress('foresteps', q.x, q.y, 20, a); }
  if (from < x0) { round('stern', x0, -1, stern); for (const s of [-1, 1]) { const q = at(x0, s * 108); p.dress('deckbeam', q.x, q.y, 31, a + UP); } const r = at(-532, 0), t = at(-462, -11); p.box('rudder', r.x, r.y, 30, 5, a, LOW).box('tiller', t.x, t.y, 28, 5, a - 0.36, LOW); }
  return at;
};
/** The way ashore from a gap in the barge's side, with a rope down each edge of it. The ground under it is dry, but only the planks are drawn. */
const gangplank = (p: Plan, x: number, y: number, a = 0) => {
  const n = p.paint.length, c = Math.cos(a), s = Math.sin(a);
  walk(p, x, y, 78, 110, a);
  for (const f of p.paint.slice(n)) f.look = 'none';
  for (const v of [-37, 37]) p.box('manrope', x + v * c - 4 * s, y + v * s + 4 * c, 46, 2.5, a + UP, LOW);
  p.dress('gangplank', x + 6 * s, y - 6 * c, 66, a + UP);
};
/** The crew's deckhouse: four bunks round the walls, a door toward the hold and one on the land side. */
const deckhouse = (p: Plan) => {
  p.room(-255, 0, 250, 150, [['s', -35, 80], ['e', 0, 78]]).lamp(-268, 4, 220);
  bunk(p, -284, -47); bunk(p, -184, -47); bunk(p, -198, 47); bunk(p, -354, -21, UP); p.round('stove', -356, 48, 17).box('chest', -78, -128, 22, 14, 0, LOW);
};
export const barge: Version[] = [
  // Run aground on the bank and still in one piece: deckhouse, open hold, mast and windlass, with a deck down each side.
  (p) => {
    hull(p, -490, 490, [[1, -90, 84], [1, 196, 84], [-1, -305, 100], [-1, 182, 110]]);
    deckhouse(p);
    p.box('hold', 62, 0, 118, 62, 0, LOW).round('mast', 194, 0, 14).box('windlass', 330, 0, 15, 42, 0, LOW);
    for (const s of [-1, 1]) p.box('bitts', 302, s * 124, 20, 9, 0, LOW);
    p.box('bitts', -412, 128, 20, 9, 0, LOW); barrel(p, -440, -96); crate(p, 60, 124, 17);
    gangplank(p, -90, 206); gangplank(p, 196, 206);
    p.lamp(150, 78, 190).lamp(352, 66, 170);
    p.spot(-90, -92, 0).spot(296, -78, 0);
  },
  // Its back broken amidships, and the bow half swung round toward the road.
  (p) => {
    hull(p, -490, -40, [[1, -88, 80], [-1, -305, 100]]);
    deckhouse(p);
    const at = hull(p, 12, 490, [[1, 196, 84], [-1, 168, 110]], 14, 20, 0.12), set = (kind: string, x: number, y: number, hw: number, hh: number, a = 0) => { const q = at(x, y); p.box(kind, q.x, q.y, hw, hh, 0.12 + a, LOW); };
    set('hold', 130, 0, 104, 62); set('windlass', 340, 0, 15, 42); for (const s of [-1, 1]) set('bitts', 302, s * 124, 20, 9);
    p.floor(-8, 10, 110, 118); p.box('bitts', -412, 128, 20, 9, 0, LOW); barrel(p, -440, -96);
    gangplank(p, -88, 206); const w = at(196, 206); gangplank(p, w.x, w.y, 0.12);
    const l = at(300, 72); p.lamp(l.x, l.y, 200).lamp(-70, 92, 170);
    p.spot(-90, -88, 0).spot(296, -60, 0);
  },
];

export const dock: Version[] = [
  // A broad deck over the river, freight in rows, and the crane leaning at its corner.
  (p) => {
    p.margin = 90;
    p.floor(0, -150, 760, 330, TAR);
    p.round('crane', 250, -70, 44).dress('boom', 250, -70, 200, -2.5);
    // The crane's loading stage: a deck on legs, with stairs at one end and down one side.
    stairs(p, 149, -268, 0); stairs(p, 350, -190, -UP); p.box('leg', 225, -248, 9, 9).box('leg', 290, -292, 9, 9);
    p.above = (q) => { q.floor(290, -275, 190, 80).lamp(290, -275, 170); for (const [x, y, l, a] of [[290, -315, 95, 0], [385, -275, 40, UP], [257, -235, 62, 0]]) q.box('rail', x, y, l, 2, a, LOW); anchor(q, 270, -297); };
    freight(p, -250, -60, 0.04); freight(p, -245, -215, -0.05, 4); freight(p, 20, -190, UP); freight(p, 90, -60, 0.1, 2);
    p.log('logs', -40, 90, 60, 15, 0.3, LOW); barrel(p, 230, 80); barrel(p, 262, 96);
    p.lamp(-120, -130, 240).lamp(190, -200, 210).lamp(0, 110, 180);
    p.spot(-330, 110, 0).spot(120, 130, 0);
    anchor(p, -340, -150);
    p.dress('mooring', 782, -290, 320);
  },
  // Two narrow piers with a slip of black water between them.
  (p) => {
    p.margin = 90;
    p.floor(-240, -160, 220, 380, TAR).floor(230, -160, 240, 380, TAR).floor(0, -20, 280, 120, TAR);
    p.round('crane', 0, -20, 40).dress('boom', 0, -20, 190, -1.9);
    freight(p, -290, -130, UP); freight(p, -190, -270, 0.05, 2); freight(p, 185, -80, 0.06, 2);
    stairs(p, 160, -250, -UP); stairs(p, 300, -250, -UP); p.box('leg', 230, -304, 9, 9);
    p.above = (q) => { q.floor(230, -336, 200, 80).lamp(230, -330, 170); for (const [x, y, l, a] of [[230, -376, 100, 0], [330, -336, 40, UP], [130, -336, 40, UP], [230, -296, 40, 0]]) q.box('rail', x, y, l, 2, a, LOW); anchor(q, 230, -358); };
    p.lamp(-240, -90, 230).lamp(230, -150, 230).lamp(0, 100, 180); barrel(p, 90, 110); crate(p, -110, 120);
    p.spot(-250, 120, 0).spot(230, 120, 0);
    anchor(p, -330, -320);
    p.dress('mooring', 752, -290, 320);
  },
];

export const warehouse: Version[] = [
  // Aisles between tall shelves, with a loading floor open to the road.
  (p) => {
    p.room(0, 0, 720, 400, [['s', -200, 150], ['s', 210, 84], ['n', -150, 84], ['e', -90, 90], ['w', 40, 84]]);
    for (const x of [-210, -60, 90]) p.box('planks', x, -70, 58, 20);
    for (const x of [-150, 10, 170]) p.box('planks', x, 45, 52, 18);
    stairs(p, 318, 60, UP); stairs(p, -318, -100, -UP);
    p.lamp(-200, 110, 240).lamp(80, -10, 220).lamp(280, -60, 200); barrel(p, 400, 40);
    p.spot(120, 172, 0).spot(60, -170, 0);
    p.above = (q) => {
      loft(q, 0, 0, 720, 400, [['s', 40, 100], ['n', 160, 100]]);
      freight(q, -120, 40, 0.05); freight(q, 110, -80, UP, 2); q.box('table', 0, 150, 44, 22, 0, LOW);
      q.lamp(0, 0, 260).lamp(-260, 90, 190);
      anchor(q, 160, -172); anchor(q, 40, 172);
    };
  },
  // Half its floor has dropped into the wet, and the loft still hangs over the rest.
  (p) => {
    p.room(-150, 0, 420, 380, [['s', -60, 130], ['w', -60, 84], ['e', 90, 110], ['n', 90, 84]]);
    p.wall(60, -190, 360, -190).wall(360, -190, 360, -80).wall(360, 40, 360, 190).wall(360, 190, 250, 190).wall(130, 190, 60, 190);
    p.door(360, -20, 120, 'w').door(190, 190, 120, 'n');
    p.box('planks', -240, -60, 18, 60).box('planks', -130, -70, 18, 60).box('planks', 200, -60, 56, 18, 0.2).log('beam', 210, 80, 70, 11, -0.4, LOW);
    stairs(p, -318, 70, UP); stairs(p, 18, -70, -UP);
    p.lamp(-160, 40, 250).lamp(210, 0, 210); barrel(p, 338, 168);
    p.spot(-70, 160, 0).spot(110, -168, 0);
    p.above = (q) => {
      loft(q, -150, 0, 420, 380, [['e', 60, 110], ['s', 60, 100]]);
      freight(q, -200, -50, UP); crate(q, -60, 40);
      q.lamp(-150, 0, 260);
      anchor(q, 32, 60); anchor(q, -90, 162);
    };
  },
];

/** A worker's house in the wet: a small room with a porch that stays above the flood. */
const house = (p: Plan, x: number, y: number, w: number, h: number, porch: 'n' | 's', other: 'e' | 'w') => {
  p.room(x, y, w, h, [[porch, 0, 84], [other, 0, 80]]);
  walk(p, x, y + (porch === 's' ? 1 : -1) * (h / 2 + 34), w, 62);
  p.lamp(x, y, 170);
};
export const street: Version[] = [
  // Two crooked rows facing each other, joined by plank walks.
  (p) => {
    p.margin = 72;
    house(p, -330, -170, 210, 170, 's', 'e'); house(p, -30, -205, 230, 170, 's', 'w'); house(p, 290, -160, 210, 180, 's', 'w');
    house(p, -210, 180, 220, 170, 'n', 'e'); house(p, 150, 190, 230, 170, 'n', 'w');
    walk(p, -180, -54, 130, 44, -0.18); walk(p, 130, -66, 130, 44, 0.2); walk(p, -190, 10, 44, 110, 0.05); walk(p, 180, 22, 44, 120, -0.05);
    bunk(p, -385, -220); p.box('table', -40, -240, 40, 20, 0, LOW); bunk(p, 340, -215); bunk(p, -260, 230); p.box('stove', 205, 240, 40, 18);
    anchor(p, 74, -66);
    p.spot(310, -92, 0, 'aid').spot(-10, 70, 0).spot(120, 160, 0, 'aid');
  },
  // One row bent along the old bank, with a house that has floated round on its own.
  (p) => {
    p.margin = 72;
    house(p, -390, 40, 200, 180, 's', 'e'); house(p, -120, -70, 220, 170, 's', 'w'); house(p, 160, -110, 210, 170, 's', 'e'); house(p, 400, 10, 200, 180, 's', 'w');
    house(p, 40, 190, 210, 170, 'n', 'e');
    walk(p, -260, 100, 120, 46, -0.5); walk(p, 25, 30, 130, 46, -0.1); walk(p, 285, 50, 120, 46, 0.6);
    bunk(p, -430, -15); p.box('table', -120, -115, 38, 20, 0, LOW); bunk(p, 110, -160); p.box('stove', 440, -50, 38, 18); bunk(p, 90, 240);
    anchor(p, 254, 30);
    p.spot(-70, -20, 0, 'aid').spot(-190, 215, 0).spot(420, 60, 0, 'aid');
  },
];

export const boatyard: Version[] = [
  // A half-planked hull on the slip: ribs to weave between, open at both ends.
  (p) => {
    p.floor(0, 0, 600, 250, TAR);
    for (let i = 0; i < 6; i++) { const x = -225 + i * 90, w = 78 + 26 * Math.sin((i + 0.5) / 6 * Math.PI); p.box('leg', x, -w - 10, 10, 12).box('leg', x, w - 10, 10, 12); }
    p.log('beam', -20, -10, 210, 8, 0, LOW);
    p.room(-10, 240, 300, 150, [['s', -70, 84], ['n', 60, 100]]).box('table', 100, 280, 36, 20, 0, LOW);
    p.box('planks', -340, 120, 60, 20, 0.5); p.box('planks', 310, 130, 56, 20, -0.4); barrel(p, 250, 230);
    p.lamp(0, 0, 250).lamp(-10, 240, 180); anchor(p, 280, 40);
    p.spot(-110, 200, 0).spot(-300, 220, 0).shift(0, -100);
  },
  // Three small boats keel up, and a tarring shed.
  (p) => {
    p.floor(0, -70, 660, 200, TAR);
    p.log('logs', -240, -36, 78, 30, 0.4).log('logs', -20, -110, 84, 32, -0.2).log('logs', 225, -28, 76, 30, 1.1);
    p.room(-150, 160, 260, 170, [['s', 40, 84], ['e', -20, 90]]).round('stove', -230, 130, 21).lamp(-150, 160, 190);
    p.box('planks', 130, 140, 64, 20, -0.2); barrel(p, 60, 210); barrel(p, 92, 224); p.lamp(90, 20, 240, COLD); anchor(p, 110, -130);
    p.spot(-90, 218, 0).spot(250, 200, 0).shift(0, -45);
  },
];

export const boom: Version[] = [
  // Logs packed loose from bank to bank, chained at two posts.
  (p) => {
    p.margin = 60;
    // Dry ground all the way round the water, so a trail can reach it from any side.
    p.open(-390, 0, 70).open(390, 0, 70).open(0, -270, 70).open(0, 270, 70);
    for (const [x, y, a] of [[-240, -60, 0.3], [-90, -110, -0.2], [70, -60, 0.15], [220, -100, -0.4], [-170, 60, -0.1], [0, 40, 0.5], [170, 70, -0.25], [-60, 140, 0.1]]) p.log('float', x, y, p.rng.range(62, 84), 14, a, LOW);
    p.round('post', -310, 30, 10).round('post', 300, 0, 10);
    p.spot(0, -238, 0).spot(-120, 238, 0);
  },
  // Most of it has broken up against a sunken raft.
  (p) => {
    p.margin = 60;
    // Dry ground all the way round the water, so a trail can reach it from any side.
    p.open(-390, 0, 70).open(390, 0, 70).open(0, -270, 70).open(0, 270, 70);
    walk(p, 40, 0, 170, 120, 0.2);
    for (const [x, y, a] of [[-220, -40, 1], [-130, 90, -0.3], [-70, -130, 0.2], [210, 90, 0.6], [230, -90, -0.5]]) p.log('float', x, y, p.rng.range(60, 82), 14, a, LOW);
    p.spot(110, -236, 0).spot(0, 238, 0);
  },
];

export const lock: Version[] = [
  // The pump house on one bank, the gates and their walkway across the channel.
  (p) => {
    p.floor(0, 20, 420, 110, TAR);
    p.room(-300, 10, 270, 290, [['e', 30, 90], ['s', -20, 84], ['w', -50, 80]]);
    p.box('machine', -347, -90, 60, 32).box('machine', -240, 110, 40, 24); stairs(p, -393, 50, UP); stairs(p, -207, -40, -UP);
    p.box('stone', 250, -90, 60, 30).box('stone', 250, 130, 60, 30); p.lamp(-290, 20, 230).lamp(40, 20, 230, COLD).lamp(260, 20, 180);
    p.spot(-190, 192, 0).spot(330, 20, UP); anchor(p, 340, 110);
    p.above = (q) => {
      loft(q, -300, 10, 270, 290, [['e', 45, 100], ['n', 40, 90]]);
      q.box('table', -330, -40, 34, 20, UP, LOW).lamp(-300, 20, 230);
      anchor(q, -192, 62);
    };
  },
  // Gates jammed half open, so the way over is a dog-leg.
  (p) => {
    p.floor(-60, 50, 300, 90, TAR, ).floor(90, -40, 260, 90, TAR);
    p.room(290, 0, 260, 280, [['w', -40, 90], ['s', 20, 84], ['e', 40, 80]]);
    p.box('machine', 210, 90, 32, 40); stairs(p, 262, -98, 0); stairs(p, 384, -44, -UP);
    p.box('stone', -270, 120, 50, 30).box('stone', -260, -60, 50, 30); p.lamp(290, 0, 230).lamp(0, 10, 230, COLD).lamp(-250, 40, 180);
    p.spot(-330, 40, UP).spot(300, 192, 0); anchor(p, -330, -110);
    p.above = (q) => {
      loft(q, 290, 0, 260, 280, [['w', 20, 110], ['s', 20, 90]]);
      q.box('table', 290, 40, 34, 20, 0, LOW).lamp(290, 0, 230);
      anchor(q, 187, 20);
    };
  },
];

/** Headstones in ragged ranks that slide a little further out of line the lower they stand. */
const graves = (p: Plan, x: number, y: number, n: number, rows: number) => { for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) p.box('stone', x + i * 96 + j * 22 + p.rng.range(-9, 9), y + j * 92 + p.rng.range(-9, 9), 14, 7, p.rng.range(-0.35, 0.35), LOW); };
export const chapel: Version[] = [
  // Nave and bell tower, with the graves going down the slope in front.
  (p) => {
    p.room(-40, -90, 460, 230, [['s', -120, 90], ['e', 10, 84], ['n', 100, 84], ['w', 0, 84]]);
    p.room(-360, -90, 180, 214, [['e', 0, 84], ['s', 26, 84]]);
    for (const x of [-120, 0, 110]) p.box('table', x, -140, 34, 12, UP, LOW);
    // One flight goes up inside the tower and one up its outside wall.
    stairs(p, -412, -90, -UP); stairs(p, -490, -90, -UP);
    p.lamp(-40, -80, 240).lamp(-350, -90, 170); graves(p, -180, 110, 5, 2);
    p.spot(130, -20, 0, 'aid').spot(300, 40, 0).spot(-300, 90, 0);
    p.above = (q) => {
      loft(q, -360, -90, 180, 214, [['e', 0, 100], ['s', 26, 84], ['w', -72, 64, true]]);
      q.floor(-487, -167, 78, 66).box('rail', -487, -200, 39, 2, 0, LOW).box('rail', -526, -167, 33, 2, UP, LOW);
      q.lamp(-350, -90, 210).round('bell', -294, -7, 18, LOW); anchor(q, -292, -90);
    };
  },
  // The roof is gone. Only the tower still stands whole, at the far end.
  (p) => {
    p.floor(-60, -70, 440, 240).wall(-280, -190, -120, -190).wall(20, -190, 160, -190).wall(-280, -190, -280, -110).wall(-280, 0, -280, 50).wall(-280, 50, -90, 50).wall(10, 50, 160, 50);
    p.door(-50, -190, 140, 's').door(-280, -55, 110, 'e').door(-40, 50, 100, 'n');
    p.room(260, -70, 190, 214, [['w', 0, 90], ['s', -26, 84]]);
    p.log('beam', -140, -90, 80, 11, 0.6, LOW).box('table', 40, -120, 34, 12, UP, LOW);
    stairs(p, 317, -70, -UP); stairs(p, 395, -70, -UP);
    p.lamp(-80, -60, 240).lamp(260, -70, 180); graves(p, -260, 130, 6, 2);
    p.spot(100, 14, 0, 'aid').spot(-230, -150, 0, 'aid').spot(330, 110, 0);
    p.above = (q) => {
      loft(q, 260, -70, 190, 214, [['w', 0, 100], ['s', -26, 84], ['e', -72, 64, true]]);
      q.floor(392, -147, 78, 66).box('rail', 392, -180, 39, 2, 0, LOW).box('rail', 431, -147, 33, 2, UP, LOW);
      q.lamp(250, -70, 210).round('bell', 189, 13, 18, LOW); anchor(q, 190, -70);
    };
  },
];

/** Boards stacked in the open to dry, end-on to the wind, with lanes wide enough for a barrow. */
export const drying: Version[] = [
  // Ranks of stacks that wander with the ground, around a tally hut.
  (p) => {
    p.margin = 84;
    for (const [x, y, a] of [[-360, -60, 0.2], [-215, -165, 0.12], [-225, 40, 0.16], [-60, -210, 0.02], [240, -190, -0.2], [370, -70, -0.3], [250, 60, -0.24], [-90, 170, 0.1], [110, 200, -0.1]]) p.box('planks', x, y, 58, 24, a);
    p.room(20, -40, 170, 140, [['s', 0, 80], ['w', 10, 78]]).box('table', 60, -80, 32, 17, 0, LOW).lamp(20, -40, 180).lamp(-150, -60, 200, COLD).lamp(250, -60, 200, COLD);
    anchor(p, 140, -110);
    p.spot(70, 118, 0).spot(-330, 90, 0);
  },
  // Stacks fanned round a hand crane, one of them pulled over.
  (p) => {
    p.margin = 84;
    for (let i = 0; i < 7; i++) { const a = 0.35 + i * 0.41, d = 250 + (i % 2) * 90; p.box('planks', Math.cos(a) * d * 1.2, -Math.sin(a) * d * 0.8 + 90, 60, 22, -a); }
    p.round('crane', 0, 90, 34).dress('boom', 0, 90, 150, -2.1).log('beam', -150, 180, 60, 9, 0.4, LOW).log('beam', -95, 215, 60, 9, -0.2, LOW).box('cart', 180, 190, 50, 28, 0.3);
    p.lamp(0, 60, 240).lamp(-260, -40, 190, COLD); barrel(p, 80, 140);
    anchor(p, -120, -30);
    p.spot(30, 210, 0).spot(-290, 130, 0);
  },
];

/** Small unnamed finds along the trails. */
export const finds: Version[] = [
  (p) => { p.log('logs', 0, 0, 70, 24, 0.5).open(0, 0, 120); barrel(p, -60, 60); },
  (p) => { p.box('cart', 0, 0, 52, 30, -0.3).round('wheel', 60, 44, 17, LOW).open(0, 0, 120); },
  (p) => { p.room(0, 0, 150, 130, [['s', 0, 76]]).open(0, 30, 130); crate(p, 48, -38, 18); },
  (p) => { p.round('rock', -10, 0, 42).round('rock', 48, 30, 24).open(0, 0, 120); },
  (p) => { p.round('well', 0, 0, 34).open(0, 0, 110); },
];
