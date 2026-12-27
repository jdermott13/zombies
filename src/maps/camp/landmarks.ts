import type { Plan } from '../../map/plan';

/**
 * Each version is drawn by hand around its own centre, front toward +y. Everything is sized against a man, who is
 * about 33 across the shoulders and 90 long lying down. Walkways between things are at least 50 wide, and there are
 * always two ways round anything big, so nobody is trapped by the furniture.
 */
export type Version = (p: Plan) => void;
const LOW = { low: true };
const COLD: [number, number, number] = [0.5, 0.62, 0.72];
const UP = Math.PI / 2;

const bunk = (p: Plan, x: number, y: number, a = 0) => p.box('bunk', x, y, 46, 20, a, LOW);
/** A long table with a bench down each side. */
const dining = (p: Plan, x: number, y: number, half: number, a = 0) => p.box('table', x, y, half, 34, a, LOW);
const barrel = (p: Plan, x: number, y: number) => p.round('barrel', x, y, 16);
const crates = (p: Plan, x: number, y: number) => p.box('crate', x, y, 22, 22, 0.2).box('crate', x + 43, y + 6, 18, 18, -0.15);
const fire = (p: Plan, x: number, y: number) => p.round('firepit', x, y, 24, LOW).lamp(x, y, 230, [1.3, 0.62, 0.22]);
const seat = (p: Plan, x: number, y: number, a: number) => p.log('seat', x, y, 32, 10, a, LOW);

/** The far room of the bunkhouse, behind the one door that still shuts. Walls are given for the sides it does not share. */
const wing = (p: Plan, x: number, y: number, w: number, h: number, walls: [number, number, number, number][], bunks: [number, number, number?][]) => {
  for (const q of walls) p.wall(...q);
  p.floor(x, y, w, h, undefined, 0, true);
  for (const [bx, by, a] of bunks) bunk(p, bx, by, a);
};
export const bunkhouse: Version[] = [
  // One long cabin with bunks end to end down both sides, and a second behind it.
  (p) => {
    p.room(0, 0, 690, 270, [['s', -170, 84], ['s', 200, 84], ['n', 240, 84], ['n', -60, 84, 'shut'], ['e', 10, 80]]);
    for (const x of [-288, -188, 40, 140]) bunk(p, x, -109);
    for (const x of [-288, -76, 24]) bunk(p, x, 109);
    p.round('stove', -50, 0, 21).box('chest', 118, 114, 22, 14, 0, LOW).lamp(-50, 6, 230).lamp(230, 10, 190);
    dining(p, 110, 4, 50, 0.05);
    p.box('woodpile', -430, -80, 18, 70); barrel(p, 395, 110); barrel(p, 428, 88); p.box('crate', -395, 40, 22, 22, 0.4);
    p.spot(-235, 0, 0).spot(60, 195, 0);
    wing(p, -117, -235, 456, 200, [[-345, -135, -345, -335], [-345, -335, 111, -335], [111, -335, 111, -135]], [[-292, -309], [-185, -309], [-78, -309], [29, -309], [-292, -161], [-185, -161], [85, -238, UP]]);
    p.shift(0, 100);
  },
  // Two wings meeting at a corner, with a sheltered yard between them and a third at the back.
  (p) => {
    p.room(-110, -125, 500, 240, [['s', -140, 84], ['n', 100, 84], ['w', 10, 80], ['s', 170, 100], ['e', 20, 84, 'shut']]);
    p.room(150, 100, 230, 210, [['w', 20, 84], ['s', 0, 84], ['n', -90, 100]]);
    for (const x of [-306, -206, -106, 86]) bunk(p, x, -219);
    bunk(p, -152, -31); bunk(p, -50, -31); bunk(p, 239, 50, UP); bunk(p, 239, 152, UP);
    p.round('stove', -110, -125, 21).lamp(-110, -115, 230).lamp(150, 110, 180);
    fire(p, -130, 115); seat(p, -205, 105, 1.4); seat(p, -118, 190, 0.1);
    p.spot(-215, -125, 0).spot(-50, 26, 0);
    wing(p, 300, -125, 320, 240, [[140, -245, 460, -245], [460, -245, 460, -5], [265, -5, 460, -5]], [[216, -219], [312, -219], [408, -219], [216, -31], [312, -31], [408, -31], [434, -125, UP]]);
    p.shift(-50, 15);
  },
  // Three small huts around a fire, each turned toward it. One goes further back than the rest.
  (p) => {
    p.room(-245, -80, 240, 190, [['e', 20, 80], ['s', -20, 80]]);
    p.room(75, -160, 270, 180, [['s', -40, 84], ['w', 10, 78], ['e', 20, 84, 'shut']]);
    p.room(260, 130, 220, 210, [['w', -20, 84], ['n', 20, 80]]);
    bunk(p, -310, -149); bunk(p, -205, -149); bunk(p, -5, -224); bunk(p, 95, -224); bunk(p, 344, 82, UP); bunk(p, 344, 182, UP);
    fire(p, 0, 80); seat(p, -80, 95, 1.3); seat(p, 25, 158, -0.3); p.lamp(-250, -70, 170).lamp(90, -140, 170).lamp(250, 130, 150);
    p.box('woodpile', -170, 150, 62, 18, 0.2); barrel(p, 420, 60);
    p.spot(-315, -30, 0).spot(125, -92, 0);
    wing(p, 375, -177, 330, 215, [[210, -285, 210, -250], [210, -285, 540, -285], [540, -285, 540, -70], [210, -70, 540, -70]], [[286, -259], [382, -259], [478, -259], [296, -96], [392, -96], [488, -96], [514, -177, UP]]);
    p.shift(-88, 25);
  },
];

export const mess: Version[] = [
  // A dining hall with the kitchen built onto its end.
  (p) => {
    p.room(-60, 0, 520, 290, [['s', -140, 84], ['s', 110, 84], ['n', -70, 84], ['e', 20, 84]]);
    p.room(290, 20, 180, 190, [['w', 0, 84], ['e', 20, 80], ['s', 0, 78]]);
    for (const [x, y, a] of [[-238, -72, 0.03], [-228, 46, -0.05], [-70, -4, 0.02], [88, -76, -0.03], [94, 48, 0.12]]) dining(p, x, y, 50, a);
    p.box('stove', 300, -49, 48, 20).lamp(-140, 0, 230).lamp(100, 0, 200).lamp(290, 10, 170);
    barrel(p, 415, -60); p.box('crate', -365, 70, 22, 22, 0.3);
    p.spot(-75, 122, 0, 'aid').spot(352, 98, 0, 'aid').spot(60, -172, 0);
  },
  // An open-sided eating shelter beside a cookhouse.
  (p) => {
    for (const x of [-300, -150, 0]) for (const y of [-115, 115]) p.round('post', x, y, 10);
    p.wall(-300, -115, -150, -115).wall(0, 30, 0, 115).floor(-150, 0, 310, 240);
    dining(p, -150, -56, 88); dining(p, -156, 62, 88, 0.04);
    p.room(180, -20, 230, 230, [['w', 30, 84], ['s', 10, 84], ['n', -30, 80]]);
    p.box('stove', 266, -78, 20, 48).lamp(-150, 6, 230).lamp(180, 0, 200);
    barrel(p, 70, -185); barrel(p, 105, -198); p.box('woodpile', 332, 60, 18, 56);
    p.spot(95, 76, 0, 'aid').spot(-230, 160, 0, 'aid').spot(272, 44, UP);
  },
  // A hall with its roof fallen in: ragged walls and beams to weave through.
  (p) => {
    p.floor(0, 0, 540, 310).wall(-270, -155, -105, -155).wall(5, -155, 270, -155).wall(-270, -155, -270, -40).wall(-270, 60, -270, 155)
      .wall(-270, 155, -165, 155).wall(-65, 155, 105, 155).wall(200, 155, 270, 155).wall(270, -155, 270, -70).wall(270, 35, 270, 155);
    p.door(-50, -155, 110, 's').door(-270, 10, 100, 'e').door(-115, 155, 100, 'n').door(152, 155, 95, 'n').door(270, -17, 105, 'w');
    p.log('beam', -110, -30, 88, 11, 0.7).log('beam', 112, 40, 76, 11, -0.5).log('beam', 50, -90, 54, 9, 0.2, LOW);
    dining(p, -205, 98, 44, 0.5); dining(p, 190, -100, 44, -0.3); p.box('stove', 242, 98, 20, 44);
    p.lamp(-190, -80, 220).lamp(200, 60, 220);
    p.spot(-230, -128, 0, 'aid').spot(20, 130, 0, 'aid').spot(90, -183, 0);
  },
];

/** A run of wire on posts, with one end torn open. Whatever is in it was meant to have room to turn round. */
const pen = (p: Plan, x: number, y: number, w: number, h: number, open: boolean, a = 0) => {
  const c = Math.cos(a), s = Math.sin(a), at = (u: number, v: number) => [x + u * c - v * s, y + u * s + v * c] as const, hw = w / 2, hh = h / 2, gap = 78;
  const run = (u1: number, v1: number, u2: number, v2: number) => p.wall(...at(u1, v1), ...at(u2, v2), 'fence', 6, LOW);
  run(-hw, -hh, hw, -hh); run(-hw, -hh, -hw, hh); run(hw, -hh, hw, hh);
  if (open) {
    if (hw - gap / 2 > 8) { run(-hw, hh, -gap / 2, hh); run(gap / 2, hh, hw, hh); }
    // The gate hangs back from its post.
    run(-gap / 2, hh, -gap / 2 - Math.cos(1.1) * 62, hh + Math.sin(1.1) * 62);
  } else run(-hw, hh, hw, hh);
  const [hx, hy] = at(w * 0.12, -hh + 36);
  p.box('doghouse', hx, hy, 27, 23, a + UP, LOW).dress('straw', ...at(-w * 0.1, h * 0.12), 34, a);
};
/** A dog's own house, with the chain it was kept on. They stand a chain's length apart, so no two could tangle. */
const tied = (p: Plan, x: number, y: number, a: number) => p.box('doghouse', x, y, 27, 23, a, LOW).dress('tether', x + Math.cos(a) * 52, y + Math.sin(a) * 52, 34, a).dress('straw', x + Math.cos(a) * 34, y + Math.sin(a) * 34, 22, a);
export const kennels: Version[] = [
  // Three runs along the back, and a yard of dogs on chains in front.
  (p) => {
    p.margin = 72;
    pen(p, -290, -120, 130, 180, true, 0.04); pen(p, -50, -140, 130, 180, false, -0.03); pen(p, 190, -120, 130, 180, true, -0.06);
    tied(p, -300, 130, -0.5); tied(p, -140, 70, 0.9); tied(p, 10, 160, -2.4); tied(p, 125, 120, 2.8);
    p.room(330, 110, 160, 150, [['w', 10, 80], ['n', 0, 78]]).box('trough', -60, 180, 40, 12, 0.3, LOW).lamp(330, 110, 170).box('crate', 280, 160, 20, 20, 0.1).lamp(-60, 30, 240, COLD);
    p.spot(360, 162, 0).spot(-190, 215, 0);
  },
  // One big run for letting them out together, torn open at both ends, with the pens and feed shed standing off from it.
  (p) => {
    p.margin = 72;
    const w = 6; p.wall(-130, -90, 150, -110, 'fence', w, LOW).wall(150, -110, 170, -30, 'fence', w, LOW).wall(180, 70, 170, 130, 'fence', w, LOW).wall(170, 130, -110, 120, 'fence', w, LOW).wall(-110, 120, -118, 50, 'fence', w, LOW).wall(-126, -40, -130, -90, 'fence', w, LOW);
    p.box('trough', 30, 20, 40, 12, 0.5, LOW).dress('straw', -40, -40, 34).dress('straw', 100, 70, 30);
    pen(p, -310, -60, 120, 170, true, -1.2); pen(p, -230, 190, 120, 150, false, 0.2); pen(p, 330, 110, 120, 170, true, 1.75);
    p.room(310, -140, 180, 150, [['w', 10, 80], ['s', -10, 78]]).box('crate', 246, -190, 18, 18, 0.2); tied(p, 60, 225, -0.4); tied(p, -30, -205, 0.5);
    p.lamp(310, -130, 180).lamp(20, 10, 230, COLD);
    p.spot(345, -192, 0).spot(-150, -170, 0);
  },
  // Pens fanned round the slope, all looking down on the yard where the dogs were fed.
  (p) => {
    p.margin = 72;
    pen(p, -330, -20, 124, 170, true, -0.95); pen(p, -140, -170, 124, 170, false, -0.35); pen(p, 95, -180, 124, 170, true, 0.2); pen(p, 310, -60, 124, 170, true, 0.8);
    tied(p, -150, 60, 0.4); tied(p, 40, 40, 2.2); tied(p, 170, 130, -2.9); tied(p, -20, 190, -0.8);
    p.box('trough', -240, 180, 40, 12, -0.4, LOW); barrel(p, 290, 90); barrel(p, 318, 112); p.lamp(-20, 80, 240, COLD).lamp(300, 40, 160, COLD);
    p.spot(110, 225, 0).spot(-350, 160, 0);
  },
];

export const lookout: Version[] = [
  // A timber tower over open ground, a small hut beside it, and boulders along the edge.
  (p) => {
    for (const x of [-80, 80]) for (const y of [-80, 80]) p.box('leg', x, y, 12, 12);
    p.dress('tower', 0, 0, 106).room(270, 50, 190, 180, [['w', 0, 80], ['s', -10, 80]]).box('table', 316, -12, 30, 18, 0, LOW);
    p.round('rock', -225, -80, 46).round('rock', -165, -150, 30).round('rock', 70, -205, 38).round('rock', -195, 150, 32);
    p.lamp(0, 0, 250, [0.85, 0.92, 1.05], 210).lamp(270, 60, 170);
    p.spot(340, 82, UP).spot(-80, 185, 0);
  },
  // A stone base with steps, and stores stacked around it.
  (p) => {
    p.box('stone', 0, -20, 86, 86, 0.785).dress('tower', 0, -20, 98).round('rock', 235, -120, 46).round('rock', 296, -56, 26).round('rock', -245, 110, 38);
    p.box('stone', 0, 122, 34, 20, 0, LOW).room(-270, -110, 190, 170, [['e', 0, 80], ['s', -10, 80]]);
    crates(p, 180, 115); bunk(p, -339, -90, UP);
    p.lamp(0, -20, 260, [0.85, 0.92, 1.05], 220).lamp(-270, -100, 160);
    p.spot(-310, -170, 0).spot(100, 205, 0);
  },
  // The tower has come down across the ridge. Its light still turns where it fell.
  (p) => {
    p.log('beam', -100, -56, 150, 12, 0.35, LOW).log('beam', -66, 8, 140, 12, 0.35, LOW).log('beam', -210, 60, 52, 10, 1.9, LOW).box('wreckage', 130, 58, 60, 50, 0.35);
    p.round('rock', 260, -90, 42).round('rock', 160, -160, 32).round('rock', -260, 150, 34).round('rock', -310, -80, 44).round('rock', 20, 205, 28);
    p.lamp(130, 58, 250, [0.85, 0.92, 1.05], 170);
    p.spot(210, 170, 0).spot(-110, 130, 0);
  },
];

/** Open floor beneath the giants, so the grove is one place and not a string of pockets. */
const under = (p: Plan) => p.open(0, 0, 250).open(-260, 20, 200).open(260, -20, 200);
const giants = (p: Plan, n: number, w: number, h: number, free?: (x: number, y: number) => boolean) => p.scatter(n, w, h, 172, (x, y) => p.round('giant', x, y, p.rng.range(34, 52)), free);
export const oldgrowth: Version[] = [
  // A ring of giants around a hollow.
  (p) => {
    p.margin = 66;
    for (let i = 0; i < 8; i++) { const a = i * 0.785 + 0.2, d = 1 + 0.12 * Math.sin(i * 2.3); p.round('giant', Math.cos(a) * 290 * d, Math.sin(a) * 200 * d, 36 + (i * 7) % 15); }
    p.spot(100, 50, 0).spot(-110, -40, 0);
    giants(p, 5, 500, 240, (x, y) => Math.hypot(x / 440, y / 320) > 1).round('stump', 0, 0, 50, LOW); under(p);
  },
  // Giants in loose ranks, with one down across the middle.
  (p) => {
    p.margin = 66;
    p.log('fallen', -40, 20, 190, 32, -0.25).round('giant', 230, 10, 50);
    p.spot(-60, 130, 0).spot(140, -110, 0);
    giants(p, 12, 490, 260); under(p);
  },
  // Close-set trunks and a boulder fall.
  (p) => {
    p.margin = 66;
    p.round('rock', 40, -20, 54).round('rock', 122, 40, 36).round('rock', -40, 70, 32);
    p.spot(-90, -70, 0).spot(60, 140, 0);
    giants(p, 14, 480, 270); under(p);
  },
];

const drift = (p: Plan, x: number, y: number, a: number, half = 82) => p.log('float', x, y, half, 14, a, LOW);
export const pond: Version[] = [
  // Logs drifting loose.
  (p) => {
    p.margin = 60;
    for (const [x, y, a] of [[-200, -50, 0.4], [-40, -120, -0.2], [-20, 40, 1], [150, -40, 0.1], [90, 125, -0.5], [-170, 110, -0.3]]) drift(p, x, y, a, p.rng.range(66, 92));
    p.spot(0, -238, 0).spot(-120, 236, 0);
  },
  // A boom chained across the water, with two ways through it.
  (p) => {
    p.margin = 60;
    for (const [x, y] of [[-252, 34], [-20, -14], [212, -62]]) drift(p, x, y, -0.2, 74);
    p.round('post', -148, 12, 10).round('post', 82, -36, 10);
    drift(p, -80, 130, 0.7); drift(p, 150, 95, -0.4); drift(p, 20, -140, 0.2);
    p.spot(0, 236, 0).spot(120, -232, 0);
  },
  // A sunken shed leaning out of the middle.
  (p) => {
    p.margin = 60;
    p.wall(-100, -80, 80, -80).wall(-100, -80, -100, 10).wall(110, 0, 110, 90).wall(-10, 90, 110, 90).log('beam', 10, 12, 62, 10, 0.6, LOW);
    drift(p, -240, 60, 0.5); drift(p, 230, -80, -0.6); drift(p, -190, -100, -0.2, 64);
    p.spot(0, 238, 0).spot(-60, -236, 0);
  },
];

const saw = (p: Plan, x: number, y: number, r: number) => p.box('sawtable', x, y, r * 1.7, r * 0.75, 0, LOW).dress('saw', x, y, r);
export const sawmill: Version[] = [
  // One long shed: logs in at one end, through the saw, boards out at the other.
  (p) => {
    p.room(0, 0, 760, 300, [['w', 0, 160], ['e', 0, 160], ['n', -140, 84], ['s', 150, 110], ['s', -235, 84]]);
    saw(p, -30, 0, 42); p.log('logs', -215, 0, 72, 18, 0, LOW).box('planks', 190, -4, 74, 24, 0.02, LOW).box('machine', 70, -106, 56, 32).box('planks', -310, -122, 52, 18);
    p.lamp(-30, 6, 260).lamp(240, 20, 200).lamp(-270, 0, 180).floor(150, 215, 110, 130);
    p.spot(-90, 125, 0).spot(312, 125, 0).spot(10, -185, 0);
  },
  // Two sheds joined by a conveyor.
  (p) => {
    p.room(-225, -50, 340, 260, [['e', 20, 130], ['w', 0, 90], ['s', 50, 84]]).room(230, 60, 340, 250, [['w', -10, 130], ['e', 10, 90], ['n', 60, 84], ['s', -50, 110]]);
    p.box('belt', 4, -44, 80, 16, 0.52, LOW);
    saw(p, 225, 56, 42); saw(p, -240, -70, 34); p.box('planks', 108, -36, 40, 18).box('machine', -340, -146, 44, 26);
    p.lamp(-225, -40, 220).lamp(230, 60, 260).floor(180, 245, 120, 110);
    p.spot(-338, 54, 0).spot(300, 160, 0).spot(10, -165, 0);
  },
  // Half the mill has slumped into the water.
  (p) => {
    p.floor(-70, -20, 590, 280).wall(-365, -160, -130, -160).wall(-20, -160, 225, -160).wall(-365, -160, -365, -75).wall(-365, 35, -365, 120).wall(-365, 120, -240, 120).wall(-130, 120, 0, 120).wall(225, -160, 225, -85);
    p.door(-75, -160, 110, 's').door(-365, -20, 110, 'e').door(-185, 120, 110, 'n');
    saw(p, -130, -20, 42); p.log('beam', 140, 25, 104, 12, 0.8).log('beam', 250, 75, 70, 11, -0.4, LOW).box('machine', 80, -116, 56, 32).box('planks', -290, -124, 48, 18).log('logs', -285, -5, 46, 16, 0.1, LOW);
    p.lamp(-130, -14, 260).lamp(110, -70, 190).box('wreckage', 310, -50, 42, 56, 0.4);
    p.spot(-64, 94, 0).spot(-320, 175, 0).spot(-30, -190, 0);
  },
];

const stumps = (p: Plan, n: number, w: number, h: number, free?: (x: number, y: number) => boolean) => p.scatter(n, w, h, 150, (x, y) => p.round('stump', x, y, p.rng.range(16, 30), LOW), free);
export const stumpfield: Version[] = [
  (p) => { p.open(0, 0, 330).open(-190, 40, 250).open(210, -30, 250); p.log('fallen', 120, 130, 92, 20, 0.5, LOW).spot(-60, 70, 0).spot(240, -90, 0); stumps(p, 22, 470, 280); },
  // Bent around a tongue of woods.
  (p) => { p.open(-230, -90, 230).open(-60, 30, 230).open(130, 80, 220).open(280, -40, 200); p.spot(-200, -60, 0).spot(170, 120, 0); stumps(p, 21, 460, 270, (x, y) => y > -150 + Math.abs(x - 60) * -0.4 || Math.abs(x - 40) > 170); },
  // A log hauler abandoned where it bogged down.
  (p) => {
    p.box('machine', 40, -10, 74, 44, 0.4).log('logs', -112, -72, 74, 18, 0.4).open(-40, 0, 300).open(190, 110, 210).open(-240, -90, 210).open(140, -130, 190).lamp(112, 20, 170, [0.7, 0.72, 0.6]);
    p.spot(-130, 90, 0).spot(200, 60, 0); stumps(p, 19, 440, 290);
  },
];

/**
 * A deck of cut logs. Decks are laid with their ends to the lane the loader drives, so which way they lie
 * follows the lane, and lanes turn.
 */
const deck = (p: Plan, x: number, y: number, a = 0, half = 92) => p.box('logs', x, y, half, 36, a);
export const logyard: Version[] = [
  // A haul lane that comes in from the road and turns, with decks end-on to it all the way round.
  (p) => {
    deck(p, -215, 135, 0.05); deck(p, -235, -30, -0.09); deck(p, -205, -190, 0.62);
    deck(p, 0, -215, UP + 0.08, 76); deck(p, 170, -205, UP - 0.1, 76); deck(p, 345, -170, UP - 0.42, 76);
    // Sorted out small, and a load that was only ever tipped off.
    deck(p, 215, 45, 0.03, 80); p.log('logs', 170, 165, 66, 15, 0.7, LOW).log('logs', 262, 172, 62, 14, -0.5, LOW);
    p.box('machine', 0, 10, 60, 36, 1.1).lamp(-30, -90, 220).lamp(290, -30, 200).lamp(-60, 160, 170);
    p.spot(70, 150, 0).spot(-350, 60, 0).spot(-100, -110, 0);
  },
  // Decks fanned out from a loading crane, as far as its boom could swing.
  (p) => {
    p.round('crane', 0, 190, 44).dress('boom', 0, 190, 200, -1.2);
    for (const [d, n, turn] of [[205, 3, 1], [420, 5, 0.6]] as const) for (let i = 0; i < n; i++) { const a = -UP + (i - (n - 1) / 2) * turn; deck(p, Math.cos(a) * d * 1.08, 190 + Math.sin(a) * d, a, d === 205 ? 62 : 78); }
    p.lamp(0, 140, 250).lamp(-260, -60, 190).lamp(260, -60, 190);
    p.spot(-130, 225, 0).spot(150, 225, 0);
  },
  // A slumped yard: herringbone rows, with one deck burst across the lane between them.
  (p) => {
    for (const x of [-405, -205, 205, 405]) { deck(p, x, -120, x < 0 ? 0.75 : -0.75, 74); deck(p, x, 105, x < 0 ? -0.75 : 0.75, 74); }
    p.log('logs', -30, -40, 74, 16, 0.4).log('logs', 30, 80, 70, 16, -0.7, LOW).log('logs', -70, 140, 52, 16, 1.4, LOW).log('logs', 20, -165, 66, 16, 0.1);
    p.lamp(-20, 20, 240).lamp(-305, -10, 180).lamp(305, -10, 180);
    p.spot(95, 0, UP).spot(-100, 235, 0);
  },
];

/** Small unnamed finds in clearings along the trails. */
export const finds: Version[] = [
  (p) => { p.box('cart', 0, 0, 52, 30, 0.4).round('wheel', 58, 48, 17, LOW).open(0, 0, 120); },
  (p) => { fire(p, 0, 20); p.lamps.length = 0; p.log('seat', -58, 12, 28, 9, 1.3, LOW).box('tent', 40, -62, 60, 42, 0.3).lamp(0, 20, 100, [0.5, 0.2, 0.08]).open(0, 0, 125); },
  (p) => { p.round('well', 0, 0, 34).open(0, 0, 110); },
  (p) => { p.log('fallen', 0, -10, 84, 20, 0.5).round('stump', 74, 62, 24, LOW).open(0, 0, 125); },
  (p) => { p.box('machine', 0, 0, 56, 34, -0.5).open(0, 0, 120); barrel(p, -70, 38); p.round('barrel', -50, 70, 16, LOW); },
  (p) => { p.room(0, 0, 140, 130, [['s', 0, 74]]).open(0, 30, 130); barrel(p, 44, -38); },
  (p) => { p.round('rock', -10, 0, 42).round('rock', 48, 30, 24).open(0, 0, 120); },
];
