import type { Plan } from '../../map/plan';

/** Each version is drawn by hand around its own centre, front toward +y. Walkways are at least 70 wide. */
export type Version = (p: Plan) => void;
const LOW = { low: true };
const COLD: [number, number, number] = [0.5, 0.62, 0.72];

const bunk = (p: Plan, x: number, y: number, a = 0) => p.box('bunk', x, y, 26, 13, a, LOW);
const crates = (p: Plan, x: number, y: number) => p.box('crate', x, y, 17, 17, 0.2).box('crate', x + 33, y + 5, 14, 14, -0.15);

export const bunkhouse: Version[] = [
  // One long cabin with bunks down both sides.
  (p) => {
    p.room(0, 0, 580, 210, [['s', -150, 84], ['s', 170, 84], ['n', 20, 84], ['e', 10, 78]]);
    for (const x of [-240, -85, -25, 35, 95]) bunk(p, x, 78);
    for (const x of [-240, -180, -120, -60, 110, 170, 230]) bunk(p, x, -78);
    p.round('stove', -20, 0, 15).box('table', 150, 0, 30, 14, 0.1, LOW).lamp(-20, 6).lamp(210, 10, 170);
    p.box('woodpile', -90, -165, 60, 14).round('barrel', 330, 90, 11).round('barrel', 352, 74, 11).box('crate', -330, 40, 15, 15, 0.4);
    p.spot(-215, 0, 0).spot(80, 160, 0);
  },
  // Two wings meeting at a corner, with a sheltered yard between them.
  (p) => {
    p.room(-90, -95, 440, 170, [['s', -120, 80], ['n', 90, 84], ['w', 10, 76], ['s', 160, 100]]);
    p.room(130, 75, 190, 170, [['w', 10, 80], ['s', 20, 80], ['n', -60, 100]]);
    for (const x of [-270, -210, -150, -90, 10]) bunk(p, x, -158);
    bunk(p, 205, 20, 1.57); bunk(p, 205, 100, 1.57); bunk(p, -30, -32);
    p.round('stove', -90, -92, 15).lamp(-90, -84).lamp(150, 90, 170);
    p.round('firepit', -120, 90, 17, LOW).log('seat', -178, 84, 20, 8, 1.4, LOW).log('seat', -112, 142, 22, 8, 0.1, LOW).lamp(-120, 90, 190, [1.3, 0.62, 0.22]);
    p.spot(-250, -88, 0).spot(-40, 40, 0);
  },
  // Three small huts around a fire.
  (p) => {
    p.room(-210, -70, 210, 160, [['e', 20, 78], ['s', -20, 78]]);
    p.room(70, -125, 230, 150, [['s', -40, 80], ['w', 10, 74]]);
    p.room(220, 95, 180, 170, [['w', -20, 80], ['n', 20, 78]]);
    bunk(p, -280, -128); bunk(p, -215, -128); bunk(p, 20, -178); bunk(p, 80, -178); bunk(p, 140, -178); bunk(p, 288, 70, 1.57); bunk(p, 288, 130, 1.57);
    p.round('firepit', 10, 60, 18, LOW).log('seat', -50, 70, 24, 8, 1.3, LOW).log('seat', 30, 116, 24, 8, -0.3, LOW).lamp(10, 60, 230, [1.3, 0.62, 0.22]).lamp(-215, -60, 160).lamp(90, -110, 150);
    p.box('woodpile', -120, 120, 50, 14, 0.2).round('barrel', 330, -20, 11);
    p.spot(-245, -40, 0).spot(110, -108, 0);
  },
];

export const mess: Version[] = [
  // A dining hall with the kitchen built onto its side.
  (p) => {
    p.room(-50, 0, 420, 220, [['s', -110, 84], ['s', 90, 84], ['n', -60, 80], ['e', 20, 80]]);
    p.room(230, 20, 140, 150, [['w', 0, 80], ['e', 20, 76], ['s', 0, 74]]);
    for (const [x, y] of [[-190, -48], [-190, 38], [-60, -8], [70, -48], [70, 40]]) p.box('table', x, y, 34, 12, 0.03 * x % 0.2, LOW);
    p.box('stove', 235, -34, 34, 13).lamp(-110, 0).lamp(100, 0, 170).lamp(235, 10, 150);
    p.round('barrel', 330, -80, 11).box('crate', -300, 60, 16, 16, 0.3);
    p.spot(-130, 72, 0, 'aid').spot(255, 60, 0, 'aid').spot(130, -84, 0);
  },
  // An open-sided eating shelter beside a cookhouse.
  (p) => {
    for (const x of [-250, -130, -10]) for (const y of [-90, 90]) p.round('post', x, y, 8);
    p.wall(-250, -90, -130, -90).wall(-10, 20, -10, 90).floor(-130, 0, 260, 190);
    for (const y of [-44, 10, 62]) p.box('table', -130, y, 74, 11, 0, LOW);
    p.room(150, -20, 180, 190, [['w', 30, 80], ['s', 20, 78], ['n', -20, 74]]);
    p.box('stove', 215, -50, 13, 34).lamp(-130, 8).lamp(150, 0);
    p.round('barrel', 60, -150, 11).round('barrel', 84, -160, 11).box('woodpile', 285, 60, 14, 46);
    p.spot(110, -78, 0, 'aid').spot(-200, 125, 0, 'aid').spot(200, 45, 0);
  },
  // A hall with its roof fallen in: ragged walls and beams to weave through.
  (p) => {
    p.floor(0, 0, 440, 250).wall(-220, -125, -90, -125).wall(10, -125, 220, -125).wall(-220, -125, -220, -30).wall(-220, 55, -220, 125)
      .wall(-220, 125, -130, 125).wall(-40, 125, 90, 125).wall(180, 125, 220, 125).wall(220, -125, 220, -60).wall(220, 30, 220, 125);
    p.log('beam', -90, -20, 70, 9, 0.7).log('beam', 100, 30, 62, 9, -0.5).log('beam', 60, -66, 44, 7, 0.2, LOW);
    p.box('table', -150, 72, 34, 12, 0.4, LOW).box('table', 150, -80, 30, 12, -0.3, LOW).box('stove', 185, 84, 14, 26);
    p.lamp(-160, -70).lamp(170, 60);
    p.spot(-170, -88, 0, 'aid').spot(10, 85, 0, 'aid').spot(-10, -170, 0);
  },
];

const cage = (p: Plan, x: number, y: number, w: number, h: number, open: 'n' | 's' | 'e' | 'w' | null) => {
  p.room(x, y, w, h, open ? [[open, 0, Math.min(w, h) - 8]] : [], 'fence', null);
  p.dress('straw', x, y, 24);
};
export const kennels: Version[] = [
  // Two rows of cages facing each other across a run.
  (p) => {
    p.margin = 72;
    for (let i = 0; i < 4; i++) { cage(p, -165 + i * 110, -98, 84, 80, i === 2 ? 's' : i % 2 ? null : 's'); cage(p, -165 + i * 110, 72, 84, 80, i === 1 ? 'n' : i === 3 ? 'n' : null); }
    p.wall(-285, -30, -285, 30, 'fence').box('crate', 262, -100, 16, 20).round('barrel', 268, 90, 11).lamp(-20, -12, 210, COLD);
    p.spot(312, -10, 1.57).spot(-150, 160, 0);
  },
  // Cages around a yard, with a feeding shed.
  (p) => {
    p.margin = 72;
    cage(p, -190, -60, 80, 110, 'e'); cage(p, -190, 90, 80, 90, null); cage(p, -60, -140, 100, 76, 's'); cage(p, 70, -140, 80, 76, null); cage(p, 200, 40, 84, 110, 'w'); cage(p, 60, 140, 110, 80, 'n');
    p.room(205, -110, 110, 100, [['w', 0, 74], ['s', 0, 60]]).box('trough', 0, 10, 34, 9, 0.3, LOW).lamp(200, -100, 170).lamp(0, 20, 180, COLD);
    p.spot(-60, 60, 0).spot(-100, 170, 0);
  },
  // Blocks of cages set askew, so the way through zigzags.
  (p) => {
    p.margin = 72;
    for (const [x, y, a] of [[-210, -40, 0], [-60, -110, 0], [-70, 70, 0], [85, -20, 0], [220, 60, 0], [225, -105, 0]]) { cage(p, x, y, 112, 76, a ? null : x === -60 ? 'n' : x === 220 ? 's' : x === -210 ? 'w' : null); }
    p.wall(-140, 150, 20, 160, 'fence').round('barrel', -150, -130, 11).lamp(0, 30, 180, COLD).lamp(150, -60, 140, COLD);
    p.spot(120, 130, 0).spot(-190, 80, 0);
  },
];

export const lookout: Version[] = [
  // A timber tower over a small hut, with boulders along the edge.
  (p) => {
    for (const x of [-46, 46]) for (const y of [-46, 46]) p.box('leg', x, y, 9, 9);
    p.dress('tower', 0, 0, 62).room(170, 40, 150, 130, [['w', 0, 76], ['s', 0, 70]]).box('table', 205, 0, 20, 12, 0, LOW);
    p.round('rock', -165, -60, 34).round('rock', -120, -120, 22).round('rock', 40, -150, 28).round('rock', -140, 110, 24);
    p.lamp(0, 0, 230, [0.85, 0.92, 1.05], 190).lamp(170, 50, 150);
    p.spot(190, 70, 0).spot(-60, 130, 0);
  },
  // A stone base with steps, and stores stacked around it.
  (p) => {
    p.box('stone', 0, -20, 58, 58, 0.785).dress('tower', 0, -20, 60).round('rock', 170, -90, 36).round('rock', 215, -40, 20).round('rock', -180, 60, 30);
    p.box('stone', 0, 78, 24, 14, 0, LOW).room(-150, -90, 130, 110, [['e', 0, 72], ['s', -10, 70]]);
    crates(p, 130, 80);
    p.lamp(0, -20, 230, [0.85, 0.92, 1.05], 200).lamp(-150, -80, 140);
    p.spot(-175, -108, 0).spot(60, 140, 0);
  },
  // The tower has come down across the ridge. Its light still turns where it fell.
  (p) => {
    p.log('beam', -70, -40, 120, 10, 0.35).log('beam', -50, 0, 110, 10, 0.35).log('beam', -150, 40, 40, 8, 1.9, LOW).box('wreckage', 95, 42, 40, 34, 0.35);
    p.round('rock', 190, -80, 32).round('rock', 120, -130, 24).round('rock', -200, 110, 26).round('rock', -230, -70, 34).round('rock', 20, 160, 22);
    p.lamp(95, 42, 230, [0.85, 0.92, 1.05], 150);
    p.spot(150, 130, 0).spot(-80, 100, 0);
  },
];

/** Open floor beneath the giants, so the grove is one place and not a string of pockets. */
const under = (p: Plan) => p.open(0, 0, 230).open(-250, 20, 190).open(250, -20, 190);
const giants = (p: Plan, n: number, w: number, h: number, free?: (x: number, y: number) => boolean) => p.scatter(n, w, h, 150, (x, y) => p.round('giant', x, y, p.rng.range(27, 42)), free);
export const oldgrowth: Version[] = [
  // A ring of giants around a hollow.
  (p) => {
    p.margin = 66;
    for (let i = 0; i < 9; i++) { const a = i * 0.698 + 0.2, d = 1 + 0.12 * Math.sin(i * 2.3); p.round('giant', Math.cos(a) * 250 * d, Math.sin(a) * 175 * d, 30 + (i * 7) % 13); }
    giants(p, 7, 470, 230, (x, y) => Math.hypot(x / 380, y / 290) > 1).round('stump', 0, 0, 40, LOW); under(p);
    p.spot(70, 40, 0).spot(-90, -30, 0);
  },
  // Giants in loose ranks, with one down across the middle.
  (p) => {
    p.margin = 66;
    p.log('fallen', -40, 20, 170, 24, -0.25).round('giant', 190, 10, 40);
    giants(p, 14, 480, 260); under(p);
    p.spot(-60, 110, 0).spot(150, -90, 0);
  },
  // Close-set trunks and a boulder fall.
  (p) => {
    p.margin = 66;
    p.round('rock', 40, -20, 46).round('rock', 110, 30, 30).round('rock', -30, 60, 26);
    giants(p, 17, 450, 270); under(p);
    p.spot(-70, -60, 0).spot(60, 120, 0);
  },
];

const drift = (p: Plan, x: number, y: number, a: number, half = 60) => p.log('float', x, y, half, 11, a, LOW);
export const pond: Version[] = [
  // Logs drifting loose.
  (p) => {
    p.margin = 60;
    for (const [x, y, a] of [[-190, -40, 0.3], [-60, -110, -0.2], [-20, 30, 0.9], [130, -40, 0.1], [90, 100, -0.4], [230, 40, 1.2], [-150, 110, -0.1]]) drift(p, x, y, a);
    p.spot(0, -238, 0).spot(-120, 236, 0);
  },
  // A boom chained across the water, with two ways through it.
  (p) => {
    p.margin = 60;
    for (const [x, y] of [[-240, 30], [-20, -20], [215, -60]]) drift(p, x, y, -0.2, 58);
    p.round('post', -130, 10, 8).round('post', 90, -40, 8);
    drift(p, -80, 120, 0.7); drift(p, 150, 90, -0.3); drift(p, 20, -130, 0.2);
    p.spot(0, 236, 0).spot(120, -232, 0);
  },
  // A sunken shed leaning out of the middle.
  (p) => {
    p.margin = 60;
    p.wall(-70, -60, 60, -60).wall(-70, -60, -70, 10).wall(80, 0, 80, 70).wall(-10, 70, 80, 70).log('beam', 10, 10, 50, 7, 0.6, LOW);
    drift(p, -220, 60, 0.5); drift(p, 210, -70, -0.6); drift(p, 190, 90, 0.2); drift(p, -170, -90, -0.2);
    p.spot(0, 238, 0).spot(-60, -236, 0);
  },
];

const saw = (p: Plan, x: number, y: number, r: number) => p.box('sawtable', x, y, r * 1.7, r * 0.75, 0, LOW).dress('saw', x, y, r);
export const sawmill: Version[] = [
  // One long shed open at both ends, with the saw line down its middle.
  (p) => {
    p.room(0, 0, 640, 230, [['w', 0, 150], ['e', 0, 150], ['n', -120, 84], ['s', 130, 110], ['s', -190, 80]]);
    saw(p, -30, 0, 34); p.log('logs', -170, 0, 62, 15, 0, LOW).box('planks', 150, -4, 56, 16, 0.02, LOW).box('machine', 60, -84, 34, 18).box('planks', -250, -88, 40, 13);
    p.lamp(-30, 6, 240).lamp(200, 20, 180).lamp(-220, 0, 150).floor(130, 190, 90, 150);
    p.spot(-120, 82, 0).spot(270, 82, 0).spot(0, -170, 0);
  },
  // Two sheds joined by a conveyor.
  (p) => {
    p.room(-190, -40, 280, 200, [['e', 30, 100], ['w', 0, 84], ['s', 40, 84]]).room(190, 40, 290, 190, [['w', -20, 90], ['e', 10, 84], ['n', 50, 84], ['s', -40, 100]]);
    p.box('belt', 0, -30, 62, 11, 0.25, LOW);
    saw(p, 180, 30, 36); saw(p, -200, -60, 28); p.box('planks', 270, 105, 40, 14).box('machine', -290, -110, 24, 16);
    p.lamp(-190, -30).lamp(190, 40, 240).floor(150, 190, 100, 120);
    p.spot(-250, 30, 0).spot(90, 105, 0).spot(10, -130, 0);
  },
  // Half the mill has slumped into the water.
  (p) => {
    p.floor(-60, -20, 480, 220).wall(-300, -130, -110, -130).wall(-20, -130, 180, -130).wall(-300, -130, -300, -60).wall(-300, 30, -300, 90).wall(-300, 90, -200, 90).wall(-110, 90, 0, 90).wall(180, -130, 180, -70);
    saw(p, -110, -20, 38); p.log('beam', 120, 20, 90, 10, 0.8).log('beam', 210, 60, 60, 9, -0.4, LOW).box('machine', 60, -90, 40, 16).box('planks', -240, -96, 34, 13).log('logs', -210, 0, 40, 14, 0.1, LOW);
    p.lamp(-110, -14, 240).lamp(90, -60, 170).box('wreckage', 250, -40, 30, 40, 0.4);
    p.spot(-60, 60, 0).spot(-270, 140, 0).spot(10, -90, 0);
  },
];

const stumps = (p: Plan, n: number, w: number, h: number, free?: (x: number, y: number) => boolean) => p.scatter(n, w, h, 135, (x, y) => p.round('stump', x, y, p.rng.range(12, 21), LOW), free);
export const stumpfield: Version[] = [
  (p) => { p.open(0, 0, 330).open(-190, 40, 250).open(210, -30, 250); stumps(p, 26, 470, 280); p.spot(-40, 70, 0).spot(240, -90, 0); },
  // Bent around a tongue of woods.
  (p) => { p.open(-230, -90, 230).open(-60, 30, 230).open(130, 80, 220).open(280, -40, 200); stumps(p, 24, 460, 270, (x, y) => y > -150 + Math.abs(x - 60) * -0.4 || Math.abs(x - 40) > 170); p.spot(-200, -60, 0).spot(170, 120, 0); },
  // A log hauler abandoned where it bogged down.
  (p) => {
    p.box('machine', 20, -10, 46, 26, 0.4).log('logs', -72, -50, 52, 14, 0.4).open(-40, 0, 300).open(190, 110, 210).open(-240, -90, 210).open(140, -130, 190).lamp(66, 12, 150, [0.7, 0.72, 0.6]);
    stumps(p, 23, 440, 290); p.spot(-130, 90, 0).spot(200, 40, 0);
  },
];

const stack = (p: Plan, x: number, y: number, a = 0, half = 78) => p.box('logs', x, y, half, 24, a);
export const logyard: Version[] = [
  // Long rows laid like bricks.
  (p) => {
    for (const [y, xs] of [[-150, [-250, -10, 230]], [-25, [-330, -110, 120, 340]], [100, [-230, 10, 240]]] as const) for (const x of xs) stack(p, x, y, p.rng.range(-0.05, 0.05));
    p.box('machine', -420, 90, 34, 24, 0.5).lamp(-110, -88, 190).lamp(240, 38, 190);
    p.spot(-120, 160, 0).spot(350, 100, 0).spot(-360, -110, 0);
  },
  // Stacks fanned out from a loading crane.
  (p) => {
    p.round('crane', 0, 150, 26).dress('boom', 0, 150, 120, -1.2);
    for (const [d, n] of [[190, 3], [320, 5]] as const) for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + (i - (n - 1) / 2) * (n === 3 ? 0.95 : 0.62); stack(p, Math.cos(a) * d * 1.25, 150 + Math.sin(a) * d, a, d === 190 ? 58 : 64); }
    p.lamp(0, 110, 230).lamp(-230, -40, 160).lamp(230, -40, 160);
    p.spot(-130, 175, 0).spot(150, 180, 0);
  },
  // A slumped yard: herringbone rows with one pile spilled between them.
  (p) => {
    for (const x of [-330, -180, 170, 320]) { stack(p, x, -95, x < 0 ? 0.75 : -0.75, 62); stack(p, x, 75, x < 0 ? -0.75 : 0.75, 62); }
    p.log('logs', -20, -30, 58, 13, 0.4).log('logs', 20, 60, 54, 13, -0.7, LOW).log('logs', -50, 110, 40, 13, 1.4, LOW).log('logs', 10, -130, 50, 13, 0.1);
    p.lamp(-20, 20, 220).lamp(-250, -10, 160).lamp(250, -10, 160);
    p.spot(70, 0, 1.57).spot(-90, 170, 0);
  },
];

const truck = (p: Plan, x: number, y: number, a = 0) => {
  const c = Math.cos(a), s = Math.sin(a);
  p.box('trailer', x - 45 * c, y - 45 * s, 92, 27, a).box('cab', x + 88 * c, y + 88 * s, 30, 26, a).lamp(x + 165 * c, y + 165 * s, 150, [1, 0.9, 0.65]);
};
const roadblock = (p: Plan) => p.box('concrete', 360, -48, 10, 40, 0.05).box('concrete', 364, 44, 10, 42, -0.08);
export const loading: Version[] = [
  // The truck stands beside a loading ramp.
  (p) => { truck(p, 0, -46); p.box('ramp', -40, -130, 80, 22).lamp(-60, -70, 200); crates(p, -210, -90); crates(p, 170, 90); roadblock(p); p.spot(60, -165, 0).spot(-170, 110, 0); },
  // It slid half off the road.
  (p) => { truck(p, 20, 60, 0.28); stack(p, -150, -110, 0.05, 66); p.log('logs', -190, 70, 48, 12, 0.9, LOW).lamp(-60, -30, 200); roadblock(p); p.spot(40, -120, 0).spot(-120, 130, 0); },
  // Parked outside a weigh hut.
  (p) => { truck(p, -20, 52); p.room(40, -110, 190, 120, [['s', -20, 78], ['w', 0, 72]]).lamp(40, -100, 160).lamp(-120, 0, 190).round('barrel', -170, -90, 11); crates(p, 200, -80); roadblock(p); p.spot(80, -130, 0).spot(-190, 110, 0); },
];

/** Small unnamed finds in clearings along the trails. */
export const finds: Version[] = [
  (p) => { p.box('cart', 0, 0, 30, 17, 0.4).round('wheel', 34, 26, 10, LOW).open(0, 0, 105); },
  (p) => { p.round('firepit', 0, 10, 14, LOW).log('seat', -36, 6, 18, 7, 1.3, LOW).box('tent', 26, -44, 34, 22, 0.3).lamp(0, 10, 90, [0.5, 0.2, 0.08]).open(0, 0, 105); },
  (p) => { p.round('well', 0, 0, 22).open(0, 0, 100); },
  (p) => { p.log('fallen', 0, -10, 56, 15, 0.5).round('stump', 62, 40, 16, LOW).open(0, 0, 110); },
  (p) => { p.box('machine', 0, 0, 28, 20, -0.5).round('barrel', -44, 22, 11).round('barrel', -34, 44, 11, LOW).open(0, 0, 105); },
  (p) => { p.room(0, 0, 96, 96, [['s', 0, 66]]).round('barrel', 26, -26, 11).open(0, 20, 120); },
  (p) => { p.round('rock', -10, 0, 34).round('rock', 34, 22, 18).open(0, 0, 110); },
];
