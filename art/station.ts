// The weigh station: a company building and its yard, seen from straight above.
import { Clay, Dice, dim, fbm, hex, mix, noise, smooth, type Fill, type Rgb } from './clay.ts';
import { grain, iron, wool } from './room.ts';
import { pieces as small } from './yard.ts';

const TAU = Math.PI * 2;
const steel = iron(hex('5c6265')), brass: Fill = (x, y, t) => dim(mix(hex('8d7234'), hex('4d3f25'), fbm(x * 0.5, y * 0.5) * 0.8), 0.65 + t.dome * 0.55);
const paper = (c: Rgb): Fill => (x, y) => dim(c, 0.74 + fbm(x * 0.35, y * 0.35) * 0.4);
const rust = hex('5e3a22');
/** Old company paint: dull green, flaking to grey wood. */
export const painted = (seed: number, c = hex('39483c')): Fill => (x, y, t) => { const bare = smooth(0.52, 0.6, fbm(x * 0.12 + seed * 7, y * 0.45 + seed)); return dim(mix(c, hex('5d5546'), bare), 0.72 + noise(x * 0.5, y * 3 + seed) * 0.28 + t.dome * 0.12); };
const pin = (q: Clay, x: number, y: number, z: number, c = hex('7c2620')) => q.blob(x, y, 0.8, 0.8, z, 1, c, { gloss: 0.8 });

/** Letters for painted signs, five wide and seven high. */
const LETTERS: Record<string, string> = {
  M: '10001110111010110101100011000110001', D: '11110100011000110001100011000111110', L: '10000100001000010000100001000011111', V: '10001100011000110001100010101000100',
  A: '01110100011000111111100011000110001', C: '01110100011000010000100001000101110', E: '11111100001000011110100001000011111', G: '01110100011000010111100011000101110', H: '10001100011000111111100011000110001', I: '11111001000010000100001000010011111',
  N: '10001110011010110011100011000110001', O: '01110100011000110001100011000101110', R: '11110100011000111110101001001010001', S: '01111100001000001110000010000111110', T: '11111001000010000100001000010000100', W: '10001100011000110101101011101110001', '.': '00000000000000000000000000110001100',
};
export const write = (q: Clay, text: string, cx: number, cy: number, size: number, c: Rgb) => {
  const step = size * 6, x0 = cx - (text.length * step - size) / 2;
  q.paint((x, y, was) => {
    const n = Math.floor((x - x0) / step), u = Math.floor((x - x0 - n * step) / size), v = Math.floor((y - cy + size * 3.5) / size), glyph = LETTERS[text[n] ?? ''];
    if (!glyph || u < 0 || u > 4 || v < 0 || v > 6 || glyph[v * 5 + u] !== '1') return;
    return mix(was, c, 0.88 - smooth(0.5, 0.66, fbm(x * 0.4 + 3, y * 0.4)) * 0.75);
  });
};

/** The top of a framed wall, with tin over it to keep the wet out. Repeats end to end. */
function siding(seed: number) {
  const q = new Clay(68, 18), d = new Dice(900 + seed);
  q.slab(0, 0, 34, 7.6, 0, 7, 0.8, painted(seed), { id: 1 });
  q.slab(0, 0, 34.4, 4.6, 7, 3, 0.9, (x, y, t) => dim(mix(hex('50565a'), rust, smooth(0.46, 0.66, fbm(x * 0.14 + seed * 5, y * 0.3))), 0.62 + noise(x * 0.7, y) * 0.25 + t.dome * 0.3), { id: 2, gloss: 0.35 });
  q.shape((x, y, z, id) => id === 2 ? z - Math.max(0, 0.8 - Math.abs(y)) * 1.4 : z);
  for (let x = -30; x < 34; x += 12) for (const s of [-1, 1]) q.blob(x + d.in(-0.6, 0.6), s * 3.4, 0.7, 0.7, 9.6, 0.8, hex('8a8d8c'), { gloss: 0.8 });
  for (let k = 0; k < 3; k++) { const x = d.in(-28, 28); q.crease(x, -4, x + d.in(-2, 2), 4, 0.4, -0.7, 2, hex('1d1a18')); }
  return q;
}
function corner() {
  const q = new Clay(24, 24);
  q.slab(0, 0, 9.4, 9.4, 0, 10, 1, painted(4), { id: 1 }); q.slab(0, 0, 7.4, 7.4, 10, 2, 1, (x, y, t) => dim(mix(hex('50565a'), rust, smooth(0.45, 0.65, fbm(x * 0.3, y * 0.3))), 0.7 + t.dome * 0.3), { gloss: 0.4 });
  for (const x of [-5, 5]) for (const y of [-5, 5]) q.blob(x, y, 0.8, 0.8, 11.6, 0.9, hex('8a8d8c'), { gloss: 0.8 });
  return q;
}
/** The company's name, up over the door. */
function sign() {
  const q = new Clay(184, 48);
  for (let i = 0; i < 4; i++) q.slab(0, -16.5 + i * 11, 88, 5.3, 1, 3.4, 0.6, painted(11 + i, hex('2a3830')), { id: 1, rough: 0.5 });
  write(q, 'HARROW CO.', 0, -9, 2, hex('c4b98f')); write(q, 'WEIGH STATION', 0, 10, 2, hex('c4b98f'));
  for (const x of [-83, 83]) for (const y of [-17, 17]) { q.paint((px, py, c) => mix(c, rust, 0.8 * (1 - smooth(0.6, 3.4, Math.hypot(px - x, (py - y) * 0.6)))), [x - 4, y - 6, x + 4, y + 6]); q.blob(x, y, 1.1, 1.1, 4, 1, steel, { gloss: 0.9 }); }
  return q;
}
/** The one rule of the road, by the way out. */
function roadSign() {
  const q = new Clay(150, 34);
  for (const x of [-60, 60]) q.slab(x, 0, 2.4, 16, 0, 5, 0.6, grain(hex('4b3725'), x)); for (let i = 0; i < 2; i++) q.slab(0, -7 + i * 14, 73, 6.7, 5, 3, 0.6, painted(21 + i, hex('6e6a58')), { id: 1, rough: 0.5 });
  write(q, 'NO LOAD', 0, -7, 1.45, hex('231a14')); write(q, 'LEAVES LIGHT', 0, 7, 1.45, hex('231a14'));
  return q;
}
/** Half of the weighing deck: chequered steel between timber kerbs, dished where wheels have run. Laid twice, turned about. */
function deck() {
  const q = new Clay(236, 148), d = new Dice(921);
  q.slab(0, 0, 117, 73, 0, 1, 1, (x, y) => dim(hex('0d0c0b'), 0.7 + noise(x, y) * 0.5));
  for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) q.slab(-86.5 + i * 57.7, -31.5 + j * 63, 28.2, 30.8, 1, 2.6, 0.7, (x, y, t) => {
    const u = ((x + y) % 7 + 7) % 7, v = ((x - y) % 7 + 7) % 7, bar = (Math.floor((x + y) / 7) + Math.floor((x - y) / 7)) & 1 ? u > 2.6 && u < 4.4 && v > 0.8 && v < 6.2 : v > 2.6 && v < 4.4 && u > 0.8 && u < 6.2;
    const worn = Math.exp(-(((Math.abs(y) - 40) / 13) ** 2)), c = mix(hex('474c4d'), mix(rust, hex('3a2a1e'), noise(x * 0.4, y * 0.4)), smooth(0.4, 0.62, fbm(x * 0.05 + i, y * 0.06 + j * 3)) * (1 - worn * 0.7));
    return dim(mix(c, hex('7d8486'), (bar ? 0.4 : 0) + worn * 0.18), 0.64 + noise(x * 0.8, y * 0.8) * 0.26 + t.dome * 0.12);
  }, { id: 2 + i + j * 4, gloss: 0.42 });
  q.shape((x, y, z, id) => { if (id < 2) return z; const u = ((x + y) % 7 + 7) % 7, v = ((x - y) % 7 + 7) % 7, bar = (Math.floor((x + y) / 7) + Math.floor((x - y) / 7)) & 1 ? u > 2.6 && u < 4.4 && v > 0.8 && v < 6.2 : v > 2.6 && v < 4.4 && u > 0.8 && u < 6.2; return z + (bar ? 0.55 : 0); });
  for (let i = 0; i < 4; i++) for (const y of [-58, -5, 5, 58]) for (const s of [-1, 1]) q.blob(-86.5 + i * 57.7 + s * 25, y, 1.4, 1.4, 3.4, 0.9, steel, { gloss: 0.8 });
  for (const s of [-1, 1]) for (let i = 0; i < 2; i++) q.slab(-58 + i * 116, s * 69, 57.6, 4.6, 1, 7, 1.2, grain(hex('56432c'), 30 + i + s), { id: 20, rough: 0.8 });
  // Mud off the tyres, oil, and needles blown into the seams.
  q.paint((x, y, c, _z, id) => id === 20 ? undefined : mix(c, hex('32271c'), smooth(0.48, 0.7, fbm(x * 0.045 + 9, y * 0.09)) * (0.35 + 0.5 * Math.exp(-(((Math.abs(y) - 40) / 20) ** 2)))));
  q.all((i, x, y) => { const o = smooth(0.62, 0.7, fbm(x * 0.05 + 31, y * 0.05)); if (o > 0 && q.id[i] !== 20) { for (let e = 0; e < 3; e++) q.rgb[i * 3 + e] *= 1 - o * 0.55; q.gloss[i] = Math.max(q.gloss[i], o * 0.9); } });
  for (let i = 0; i < 90; i++) { const x = d.in(-112, 112), y = d.in(-62, 62), a = d.in(0, TAU); q.limb(x, y, 0.35, 3.8, x + Math.cos(a) * 4, y + Math.sin(a) * 4, 0.2, 3.8, dim(hex('5a4022'), d.in(0.6, 1.1))); }
  return q;
}
/** A long striped pole, hung from the weighted box at its left end. */
function barrier() {
  const q = new Clay(216, 34);
  q.limb(-78, 0, 3.8, 24, 104, 0, 2.6, 24, (x, y, t) => dim(((x - y * 0.7) % 26 + 26) % 26 < 13 ? hex('7e2219') : mix(hex('a59f8a'), rust, smooth(0.52, 0.66, fbm(x * 0.12, y * 0.4 + 7))), 0.6 + t.dome * 0.5 + noise(x, y) * 0.12), { id: 1, gloss: 0.4 });
  q.slab(-90, 0, 14, 11, 0, 30, 1.6, (x, y, t) => dim(mix(hex('6c5a26'), rust, smooth(0.4, 0.6, fbm(x * 0.2, y * 0.2))), 0.65 + t.dome * 0.4), { id: 2, gloss: 0.4 });
  q.slab(-98, 0, 6, 13, 30, 8, 1.6, steel, { id: 3, gloss: 0.6 }); q.blob(-80, 0, 3.4, 3.4, 30, 4, steel, { gloss: 0.8 });
  for (const x of [20, 74]) { q.slab(x, 0, 1.4, 4.4, 26, 3, 0.5, steel, { gloss: 0.7 }); q.blob(x, 0, 2, 2, 29, 2, hex('7c1a12'), { gloss: 1 }); }
  return q;
}
/** A steel locker for whatever there is to carry: four shut doors, so it looks the same however much is in it. */
function locker() {
  const q = new Clay(152, 56), d = new Dice(931);
  q.slab(0, 0, 73, 25, 0, 14, 1.6, painted(24, hex('2f3b36')), { id: 1, gloss: 0.4 });
  for (let i = 0; i < 4; i++) {
    const x = -53.4 + i * 35.6;
    q.slab(x, 1, 16.4, 21.4, 14, 3, 1, (px, py, t) => dim(mix(hex('43534a'), rust, smooth(0.54, 0.68, fbm(px * 0.1 + i * 3, py * 0.14 + 5))), 0.68 + noise(px * 0.6, py * 0.6) * 0.18 + t.dome * 0.16), { id: 2, gloss: 0.45 });
    for (let k = 0; k < 4; k++) q.crease(x - 8, -16 + k * 3, x + 8, -16 + k * 3, 0.7, -1.4, 2, hex('0f1412'), 0.9);
    // Hinges on one side, a latch on the other, and the paint worn off round it.
    const s = i % 2 ? 1 : -1; for (const y of [-14, 15]) q.slab(x + s * 15.6, y, 1.4, 3.4, 16, 2.4, 0.5, steel, { gloss: 0.8 });
    q.paint((px, py, c, _z, id) => id === 2 ? mix(c, hex('7f8684'), 0.6 * (1 - smooth(1.5, 5, Math.hypot(px - x + s * 12, (py - 13) * 0.8)))) : undefined, [x - 17, 5, x + 17, 21]);
    q.limb(x - s * 12, 11, 1.2, 19, x - s * 12, 16, 1.2, 19, steel, { gloss: 1 });
  }
  write(q, 'ARMS', 0, 1, 1.9, hex('b3aa86'));
  q.slab(0, -24.4, 74, 2.4, 13, 6, 0.8, painted(25, hex('2f3b36')), { id: 3, gloss: 0.4 });
  for (let i = 0; i < 6; i++) { const x = d.in(-64, 64), y = d.in(-10, 18); q.crease(x, y, x + d.in(-7, 7), y + d.in(-3, 3), 0.4, -0.4, 2, hex('8a8f8b'), 0.5); }
  return q;
}
/** A bare table: three boards and nothing else. */
function bareTable() {
  const q = new Clay(82, 36), d = new Dice(937);
  for (const x of [-33, 33]) q.slab(x, 0, 2.4, 13, 0, 12, 0.6, grain(hex('46331f'), x));
  for (let i = 0; i < 3; i++) q.slab(0, -9.6 + i * 9.6, 37.6, 4.6, 12, 4, 0.7, grain(mix(hex('553b25'), hex('644a30'), d.next()), 140 + i), { id: 1, rough: 0.3 });
  for (const x of [-33, 33]) for (let i = 0; i < 3; i++) q.blob(x, -9.6 + i * 9.6, 0.8, 0.8, 15.6, 0.8, steel, { gloss: 0.8 });
  return q;
}
/** What a tractor pulls with: the bare frame behind the cab, two driven axles, and the greased plate a trailer locks onto. Faces right, like the cab. */
function hitch() {
  const q = new Clay(124, 112), d = new Dice(939), tyre: Fill = (x, y) => dim(hex('191a1b'), 0.7 + 0.45 * Math.abs(Math.sin(x * 1.05)) + noise(x, y) * 0.1), frame = iron(hex('3a3b3a')), plate: Fill = (x, y, t) => dim(hex('34383a'), 0.72 + fbm(x * 0.3, y * 0.3) * 0.25 + t.dome * 0.2);
  for (const x of [8, -31]) {
    q.limb(x, -34, 4.6, 6, x, 34, 4.6, 6, frame, { id: 1, gloss: 0.4 }); q.blob(x, 0, 9, 8, 3, 12, frame, { id: 1, gloss: 0.5 });
    // Two tyres to a side.
    for (const s of [-1, 1]) for (const y of [26.5, 41.5]) { q.slab(x, s * y, 18, 7, 0, 22, 3.4, tyre, { id: 2 }); for (const g of [-3, 0, 3]) q.crease(x - 16, s * y + g, x + 16, s * y + g, 0.5, -1.2, 2, hex('08090a')); }
  }
  for (const s of [-1, 1]) { q.slab(0, s * 14, 58, 3.4, 9, 9, 0.8, frame, { id: 3, gloss: 0.45 }); for (let x = -52; x < 56; x += 9) q.blob(x, s * 14, 0.9, 0.9, 18, 0.8, steel, { gloss: 0.8 }); }
  for (const x of [-56, -12, 28, 48]) q.slab(x, 0, 2.6, 13, 9, 7, 0.6, frame, { id: 3, gloss: 0.4 });
  // Flaps behind the last wheels, and a lamp by each.
  for (const s of [-1, 1]) { q.slab(-54, s * 34, 1.6, 13, 4, 16, 0.6, hex('141413'), { id: 4 }); q.slab(-57, s * 34, 1.6, 12, 14, 4, 0.6, frame, { gloss: 0.4 }); q.blob(-58, s * 25, 1.6, 2.6, 16, 3, hex('6d1712'), { gloss: 1 }); }
  // The plate, on its two feet, with the slot that guides a pin in from behind.
  for (const s of [-1, 1]) q.slab(-10, s * 17, 8, 4, 16, 5, 0.8, steel, { gloss: 0.6 });
  q.slab(-8, 0, 17, 20, 20, 4, 4, plate, { id: 5, gloss: 0.55 }); for (const s of [-1, 1]) q.slab(-29, s * 11.5, 8, 6.5, 19, 4, 3, plate, { id: 5, gloss: 0.55 }, s * 0.16);
  q.paint((x, y, c, _z, id) => id === 5 && (Math.hypot(x + 6, y) < 4 || (x < -6 && Math.abs(y) < 3 + Math.max(0, -16 - x) * 0.3)) ? hex('050505') : id === 5 && Math.abs(Math.hypot(x + 6, y) - 11) < 1.6 ? mix(c, hex('5d6365'), 0.6) : undefined);
  // Hoses for a trailer's brakes, hooked up behind the cab.
  for (const [y, c] of [[-6, '6a1f18'], [0, '26323a'], [6, '2a2a28']] as const) q.path([[56, y, 1.3, 22], [44, y * 1.7, 1.3, 25], [36, y * 0.6, 1.3, 22], [46, y * 0.2, 1.3, 27]], hex(c), { gloss: 0.6 });
  q.paint((x, y, c, _z, id) => id === 2 || id === 3 ? mix(c, hex('3b2d1f'), 0.6 * smooth(0.45, 0.66, fbm(x * 0.09 + 21, y * 0.09))) : undefined);
  for (let i = 0; i < 26; i++) { const x = d.in(-50, 52), y = d.in(-16, 16), a = d.in(0, TAU); q.limb(x, y, 0.35, 18, x + Math.cos(a) * 4, y + Math.sin(a) * 4, 0.2, 18, dim(hex('5a4022'), d.in(0.6, 1.1))); }
  return q;
}
/** Boards on the wall with the company's sheets pinned over one another, and room left for more. */
function survey() {
  const q = new Clay(152, 60), d = new Dice(941);
  for (let i = 0; i < 5; i++) q.slab(0, -20 + i * 10, 72, 4.8, 6 + (4 - i) * 1.6, 2, 0.6, grain(hex('3f3325'), 70 + i), { id: 1, rough: 0.3 });
  for (const y of [-26, 26]) q.slab(0, y, 74, 2.2, 8 + (y < 0 ? 5 : 0), 4, 0.6, painted(6), { id: 2 }); for (const x of [-73, 73]) q.slab(x, 0, 2.2, 27, 9, 5, 0.6, painted(8), { id: 2 });
  // The one place that has been drawn: contours, water, a road and its buildings.
  q.slab(-40, 0, 28, 20.5, 14, 0.9, 0.4, (x, y) => {
    const h = fbm(x * 0.055 + 3, y * 0.055 + 8) * 11, line = Math.abs(h - Math.round(h)) < 0.09, creek = Math.abs(y - 6 + Math.sin(x * 0.17) * 5) < 1, road = Math.abs(y + 5 - Math.sin(x * 0.11 + 1) * 4) < 0.6 && Math.floor(x * 0.7) % 3 !== 0;
    const base = dim(hex('97895f'), 0.72 + fbm(x * 0.2, y * 0.2) * 0.45); return creek ? mix(base, hex('2b4650'), 0.8) : road ? hex('3a2318') : line ? mix(base, hex('5b4527'), 0.6) : base;
  }, { id: 3, rough: 0.3 }, -0.025);
  for (const [x, y, w] of [[-52, -9, 2.4], [-46, -12, 1.8], [-30, 1, 2.2], [-22, -8, 2.6], [-38, 12, 1.8]] as const) q.slab(x, y, w, 1.5, 15, 0.5, 0.2, hex('2e211a'), { id: 4 });
  // Beside it, sheets nobody has filled in yet.
  for (const [x, y, w, h, a, c] of [[14, -6, 17, 14, 0.05, '6f6b5b'], [47, 3, 18, 15, -0.07, '686556'], [24, 13, 13, 8, -0.1, '7b765f']] as const) q.slab(x, y, w, h, 14, 0.8, 0.4, (px, py) => dim(hex(c), 0.7 + fbm(px * 0.15 + x, py * 0.15) * 0.5 - (Math.abs(((px - x) % 8 + 8) % 8) < 0.3 || Math.abs(((py - y) % 8 + 8) % 8) < 0.3 ? 0.1 : 0)), { id: 5, rough: 0.4 }, a);
  for (const [x, y] of [[-66, -18], [-14, -19], [-65, 18], [-14, 18], [0, -17], [28, -17], [32, -8], [63, -9], [47, 16], [24, 7]] as const) pin(q, x, y, 15.6);
  // Red thread from the drawn sheet to the blank ones.
  q.path([[-24, -8, 0.35, 16.6], [6, -9, 0.35, 16.4], [47, -5, 0.35, 16.6]], hex('8a231c')); pin(q, -24, -8, 16); pin(q, 47, -5, 16);
  for (let i = 0; i < 4; i++) q.crease(d.in(-64, -20), d.in(-16, 16), d.in(-64, -20), d.in(-16, 16), 0.4, -0.35, 3, hex('5f5438'), 0.5);
  return q;
}
/** A clerk's desk, a big ledger open on it, a stamp and its pad. */
function desk() {
  const q = new Clay(116, 60), d = new Dice(951);
  for (let i = 0; i < 5; i++) q.slab(0, -20 + i * 10, 54, 4.85, 12, 6, 0.6, grain(mix(hex('4a3220'), hex('57402a'), d.next()), 82 + i), { id: 1, rough: 0.3 });
  q.slab(-4, 0, 34, 20, 18, 0.7, 0.8, (x, y) => dim(hex('263029'), 0.7 + fbm(x * 0.3, y * 0.3) * 0.5), { id: 2 });
  q.slab(-4, 1, 25, 16.6, 18, 2.2, 0.8, hex('35150f'), { id: 3, gloss: 0.3 });
  for (const s of [-1, 1]) q.slab(-4 + s * 12, 1, 11.6, 15.2, 20, 2.4, 2.4, (x, y) => {
    const u = x + 4 - s * 12, row = Math.floor((y + 15) / 2.3), rule = ((y + 15) % 2.3) < 0.4, ink = !rule && row > 1 && row < (s < 0 ? 12 : 7) && noise(x * 1.7 + row * 9, row * 3) > 0.42 && Math.abs(u) < 9.4 && Math.abs(u - 4) > 0.8;
    return dim(ink ? hex('3a3028') : rule ? hex('86806a') : Math.abs(u - 4.4) < 0.3 ? hex('8a4038') : hex('a49a7c'), 0.8 + fbm(x * 0.3, y * 0.3) * 0.25);
  }, { id: 4 });
  for (const [x, y] of [[-8.6, -6], [-8.4, 1], [15, -4]] as const) q.paint((px, py, c) => { const r = Math.hypot(px - x, (py - y) * 1.3); return (r < 3.6 && r > 2.6) || Math.abs(py - y) < 0.5 && r < 2.6 ? mix(c, hex('7a1d18'), 0.75) : undefined; }, [x - 4, y - 4, x + 4, y + 4]);
  q.crease(-4, -14, -4, 16, 1, -2, 4, hex('4a3f30'));
  q.limb(12, 12, 0.7, 23, 26, 5, 0.5, 23, hex('1b1714'), { gloss: 0.6 });
  q.slab(39, -12, 7, 4.6, 18, 2, 0.6, steel, { gloss: 0.6 }); q.slab(39, -12, 5.4, 3.2, 20, 0.4, 0.4, hex('4a1512'), { gloss: 0.4 }); q.limb(-44, 6, 2.6, 20, -44, 13, 2.6, 20, grain(hex('6a4524'), 5), { gloss: 0.4 }); q.slab(-44, 3, 4, 2, 18, 5, 0.6, steel, { gloss: 0.7 });
  for (let i = 0; i < 5; i++) q.slab(-43 + d.in(-1, 1), -11 + d.in(-1, 1), 7, 5, 18 + i * 0.8, 0.8, 0.3, paper(hex('8c8467')), { id: 6 }, d.in(-0.2, 0.2));
  return q;
}
/** A narrow board of slips. */
function notices() {
  const q = new Clay(92, 46), d = new Dice(961);
  q.slab(0, 0, 43, 20, 6, 3, 0.7, (x, y) => dim(hex('4d3d29'), 0.6 + noise(x * 1.4, y * 1.4) * 0.6), { id: 1, rough: 0.6 });
  for (const y of [-20.5, 20.5]) q.slab(0, y, 45, 2, 7, 5, 0.6, painted(13), { id: 2 }); for (const x of [-44, 44]) q.slab(x, 0, 2, 21, 7, 5, 0.6, painted(14), { id: 2 });
  for (const [x, y, w, h] of [[-27, -4, 11, 12], [-2, 1, 11.5, 13], [25, -3, 12, 11.5]] as const) {
    const a = d.in(-0.08, 0.08), c = mix(hex('9a8f6e'), hex('857552'), d.next());
    q.slab(x, y, w, h, 9.4, 0.8, 0.4, (px, py) => { const v = py - y + h, row = Math.floor(v / 2.6), head = v > 2.6 && v < 6, text = v > 8 && v < h * 2 - 3 && v % 2.6 > 1.4 && noise(px * 1.5, row * 7 + x) > 0.4; return dim((head && Math.abs(px - x) < w * 0.7 && noise(px * 0.9, x) > 0.25) || (text && Math.abs(px - x) < w - 2.4) ? hex('3b2c20') : c, 0.78 + fbm(px * 0.2, py * 0.2) * 0.35); }, { id: 3, rough: 0.4 }, a);
    pin(q, x, y - h + 1.6, 10.2, hex('8d8a80'));
  }
  return q;
}
/** Shelves with a few plain things on them and a lot of empty board. */
function shelf() {
  const q = new Clay(132, 36), d = new Dice(971);
  for (let i = 0; i < 3; i++) q.slab(0, -9 + i * 9, 62, 4.3, 14, 5, 0.6, grain(hex('55402a'), 90 + i), { id: 1, rough: 0.4 });
  for (const x of [-60, -20, 20, 60]) q.slab(x, 0, 1.4, 14, 16, 7, 0.5, grain(hex('46331f'), x), { id: 2 });
  q.paint((x, y, c, _z, id) => id === 1 ? mix(c, hex('6a6556'), 0.25 * smooth(0.45, 0.7, fbm(x * 0.2, y * 0.2 + 4))) : undefined);
  for (const [x, y, r, c] of [[-51, -3, 4.4, '5d6a63'], [-41, 3, 3.8, '6d4a28'], [-31, -2, 4.6, '4e5557']] as const) { q.blob(x, y, r, r, 19, 7, (px, py, t) => dim(hex(c), 0.6 + t.dome * 0.5 + noise(px, py) * 0.1), { gloss: 0.8, id: 3 }); q.blob(x, y, r * 0.72, r * 0.72, 25.4, 0.8, steel, { gloss: 0.8 }); }
  for (let i = 0; i < 5; i++) q.slab(-12 + i * 3.4, -1 + d.in(-1, 1), 1.5, 7.4, 19, d.in(5, 8), 0.5, dim([hex('5b2b22'), hex('3a4438'), hex('54492f')][i % 3], 0.9), { id: 4 }, d.in(-0.05, 0.05));
  return q;
}
function radio() {
  const q = new Clay(48, 34);
  q.slab(0, 0, 21, 12.6, 4, 14, 2.6, grain(hex('5e3c20'), 101, 0.8), { id: 1, gloss: 0.5 });
  q.slab(-7, 6.6, 9.6, 4.8, 17, 1.4, 0.8, (x) => dim(hex('6d6144'), Math.sin(x * 4) > 0 ? 1 : 0.5), { id: 2 });
  q.slab(11, 6, 6, 3.4, 17.4, 1.4, 0.8, (x) => mix([1, 0.72, 0.32], [0.4, 0.2, 0.08], Math.abs(x - 11) < 0.4 ? 1 : 0.15), { id: 3, glow: 0.55, gloss: 1 });
  for (const x of [7, 15]) q.blob(x, 11.4, 1.8, 1.6, 16, 3, brass, { gloss: 1 });
  q.path([[-16, -9, 0.6, 19], [-19, -13, 0.45, 26], [-22, -15.6, 0.3, 30]], steel, { gloss: 1 });
  return q;
}
/** The case of the weighing beam, by the window, with a notch where the arm should come to rest. Its arm is drawn apart, because it moves. */
function beam() {
  const q = new Clay(100, 32);
  q.slab(0, 0, 46, 12, 4, 14, 1.2, iron(hex('2c3a33')), { id: 1, gloss: 0.4 }); q.slab(0, 1, 42, 8, 18, 0.3, 0.3, hex('100f0d'));
  for (const x of [-43, 43]) q.slab(x, 1, 1.4, 9, 18, 5, 0.4, brass, { gloss: 1 }); q.slab(43, 1, 1.6, 0.8, 23, 0.6, 0.2, hex('120f0a'));
  return q;
}
/** A hatch through the wall, with a counter under it and bars across. */
function window() {
  const q = new Clay(92, 36);
  q.slab(0, 0, 42, 13, 0, 8, 0.8, grain(hex('5b442b'), 121), { id: 1, rough: 0.3 }); for (const s of [-1, 1]) q.slab(s * 42, 0, 2.6, 14, 4, 10, 0.6, painted(17), { id: 2 });
  for (let x = -35; x <= 35; x += 7) q.blob(x, 0, 1.2, 1.2, 8, 9, steel, { gloss: 0.9 }); q.slab(0, 0, 40, 1.2, 17, 2, 0.5, steel, { gloss: 0.8 });
  return q;
}
/** A lamp hung from the end of an iron arm. The hood is the middle of the drawing, and what holds the arm is at -44. */
function yardLamp() {
  const q = new Clay(112, 30);
  // The arm, with a brace under it, a collar at the wall end, and the wire clipped along its side.
  q.limb(-45, 0, 1.9, 46, 4, 0, 1.5, 50, steel, { gloss: 0.7 }); q.limb(-44, 7, 1.2, 38, -16, 0.6, 1.2, 46, steel, { gloss: 0.6 }); q.limb(-44, -7, 1.2, 38, -16, -0.6, 1.2, 46, steel, { gloss: 0.6 });
  q.slab(-45, 0, 2, 9, 32, 16, 0.6, iron(hex('3f4442')), { gloss: 0.6 }); q.path([[-44, -2.6, 0.6, 50], [-24, -3, 0.6, 50.4], [-4, -2.2, 0.6, 51]], hex('15130f'), { gloss: 0.4 });
  for (const x of [-34, -14]) q.slab(x, -1, 0.9, 3, 49, 2, 0.4, brass, { gloss: 0.8 });
  q.blob(5, 0, 8.4, 8.4, 40, 1, [1, 0.62, 0.26], { glow: 0.5 }); q.blob(5, 0, 7.4, 7.4, 41, 7, (x, y, t) => dim(mix(hex('4b534c'), rust, smooth(0.45, 0.6, fbm(x * 0.3, y * 0.3))), 0.7 + t.dome * 0.4), { id: 2, gloss: 0.6 }); q.blob(5, 0, 2.2, 2.2, 48, 4, steel, { gloss: 0.8 });
  return q;
}
/** A tarred pole from straight above, with a crosspiece near the top for the wires. */
function lampPole() {
  const q = new Clay(30, 64), wood = grain(hex('46331f'), 151);
  q.blob(0, 0, 9.4, 9.4, 0, 5, (x, y) => dim(hex('2b2219'), 0.6 + fbm(x * 0.4, y * 0.4) * 0.6), { rough: 2 }); q.blob(0, 0, 6.8, 6.8, 2, 54, wood, { id: 1 });
  q.slab(0, 0, 3, 28, 50, 5, 0.8, wood, { id: 2, rough: 0.4 }); for (const y of [-23, 23]) { q.blob(0, y, 2.6, 2.6, 55, 4.4, hex('5f7a72'), { gloss: 1 }); q.blob(0, y, 1.2, 1.2, 59, 1, steel, { gloss: 0.9 }); }
  q.blob(0, 0, 5.8, 5.8, 55, 3, (x, y) => { const r = Math.hypot(x, y); return dim(hex('6b5334'), 0.6 + 0.4 * Math.abs(Math.sin(r * 2.6))); }, { id: 3 }); q.crease(-4, 1, 4, -2, 0.5, -1.4, 3, hex('1b140d'));
  return q;
}
/** A short bracket for a lantern, its plate against the wall at the left. */
function hanger() { const q = new Clay(40, 18); q.slab(-16, 0, 1.8, 7, 14, 12, 0.6, iron(hex('3f4442')), { gloss: 0.6 }); for (const y of [-4.4, 4.4]) q.blob(-15, y, 0.9, 0.9, 25, 1, steel, { gloss: 0.9 }); q.limb(-16, 0, 1.4, 24, 14, 0, 1.2, 25, steel, { gloss: 0.8 }); q.limb(-15, 4, 0.9, 17, -2, 0.4, 0.9, 24, steel, { gloss: 0.6 }); return q; }
function wire() { const q = new Clay(84, 8); q.limb(-40, 0, 0.85, 4, 40, 0, 0.85, 4, hex('17140f'), { gloss: 0.5 }); return q; }
/** Something to shoot at: a stuffed coat on a crosspiece with a bucket for a head, painted with a ring and well holed. */
function dummy() {
  const q = new Clay(52, 76), d = new Dice(981), sack: Fill = (x, y, t) => dim(hex('6f6146'), 0.5 + fbm(x * 0.35, y * 0.35) * 0.45 + ((Math.floor(x * 3) + Math.floor(y * 3)) & 1) * 0.06 + t.dome * 0.25);
  q.slab(0, 0, 2.2, 36, 10, 4, 0.8, grain(hex('5a4429'), 9));
  for (const s of [-1, 1]) { q.limb(0, s * 9, 7, 12, 0, s * 26, 5, 12, sack, { id: 1, rough: 2 }); q.limb(-4, s * 25.5, 0.7, 17, 4, s * 25.5, 0.7, 17, hex('3c2f1c')); for (let i = 0; i < 13; i++) { const a = d.in(-0.7, 0.7); q.limb(Math.sin(a) * 2, s * 27, 0.5, 14, Math.sin(a) * 7, s * (28 + Math.cos(a) * 7), 0.2, 11, dim(hex('9a8344'), d.in(0.7, 1.1))); } }
  q.blob(1, 0, 13, 17, 10, 13, sack, { id: 1, rough: 2.4 });
  q.paint((x, y, c, _z, id) => { const r = Math.hypot(x - 7, y); return id === 1 && ((r > 6.8 && r < 8.6) || r < 2.6) ? mix(c, hex('8a2018'), 0.75) : undefined; });
  q.blob(-3, 0, 8, 8, 20, 11, iron(hex('666b69')), { id: 2, gloss: 0.6 }); q.blob(-3, 0, 6, 6, 29, 2.4, iron(hex('4d5250')), { id: 3, gloss: 0.6 });
  for (const [x, y] of [[10, -5], [8, 8], [11, 2], [4, -12], [0, 3]] as const) { q.blob(x, y, 1.3, 1.2, 24, 9, hex('0d0a07')); for (let i = 0; i < 5; i++) { const a = d.in(0, TAU); q.limb(x, y, 0.35, 32, x + Math.cos(a) * 3.4, y + Math.sin(a) * 3.4, 0.2, 30, hex('a08748')); } }
  return q;
}
function bottle(c: string) { const q = new Clay(12, 12), g = hex(c); q.blob(0, 0, 3.6, 3.6, 0, 9, (x, y, t) => dim(g, 0.45 + t.dome * 0.8), { gloss: 1 }); q.blob(0, 0, 1.5, 1.5, 9, 4, dim(g, 1.5), { gloss: 1 }); q.blob(0, 0, 0.8, 0.8, 13, 0.3, hex('050606')); return q; }
function can() { const q = new Clay(12, 12); q.blob(0, 0, 3.8, 3.8, 0, 8, (x, y, t) => dim(mix(hex('7a7e7c'), rust, smooth(0.45, 0.6, fbm(x * 0.6, y * 0.6))), 0.6 + t.dome * 0.5), { gloss: 0.9 }); q.blob(0, 0, 2.9, 2.9, 7.6, 0.6, hex('2a2320'), { gloss: 0.4 }); q.limb(1, -2, 0.6, 9, 5, -4, 0.5, 11, hex('8a8d8a'), { gloss: 1 }); return q; }
/** An iron cot with a wool blanket. */
function cot() {
  const q = new Clay(104, 52), d = new Dice(991);
  for (const s of [-1, 1]) { q.limb(-46, s * 20, 1.8, 8, 46, s * 20, 1.8, 8, steel, { gloss: 0.6 }); q.limb(s * 47, -20, 2, 13, s * 47, 20, 2, 13, steel, { gloss: 0.7 }); }
  q.slab(0, 0, 45, 18.6, 6, 7, 4, (x, y, t) => dim(Math.abs(Math.sin(y * 0.9)) < 0.22 ? hex('5b6470') : hex('847d66'), 0.72 + fbm(x * 0.2, y * 0.2) * 0.35 + t.dome * 0.08), { id: 1, rough: 1.4, grain: 0.2 });
  q.slab(-32, 0, 9, 14, 12, 5, 5, (x, y, t) => dim(hex('8b8570'), 0.7 + fbm(x * 0.4, y * 0.4) * 0.3 + t.dome * 0.15), { id: 2, rough: 1 }, 0.05);
  q.slab(14, 0, 31, 20, 12, 3.4, 3, wool(hex('5a2f28'), hex('a89a72'), [34, 38, -9]), { id: 3, rough: 1.6, grain: 0.2 }); q.slab(-14, 0.5, 5, 19.6, 13, 4, 3, wool(hex('6b3a31')), { id: 3, rough: 1 }, 0.03);
  for (let i = 0; i < 8; i++) { const x = -6 + i * 6.4; q.crease(x, d.in(-18, -4), x + d.in(-5, 5), d.in(4, 18), d.in(1.4, 2.4), i % 2 ? 0.7 : -0.7, 3); };
  for (const x of [-47, 47]) for (const y of [-20, 20]) q.blob(x, y, 3, 3, 13, 4, brass, { gloss: 0.9 });
  return q;
}
export const pieces: Record<string, Clay> = {
  siding0: siding(0), siding1: siding(1), siding2: siding(2), sidingEnd: corner(), stationSign: sign(), scaleDeck: deck(), barrier: barrier(), armsLocker: locker(), bareTable: bareTable(), hitch: hitch(), surveyWall: survey(), payDesk: desk(), noticeBoard: notices(), findShelf: shelf(), radio: radio(), weighBeam: beam(), weighWindow: window(), yardLamp: yardLamp(), lampPole: lampPole(), hanger: hanger(), wire: wire(), dummy: dummy(), bottle0: bottle('2f4a34'), bottle1: bottle('4d3116'), can: can(), cot: cot(), roadSign: roadSign(), ...small,
};
