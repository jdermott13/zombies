// Small things about the river landing, and a few to hold up close.
import { Clay, Dice, dim, fbm, hex, mix, noise, smooth, type Fill } from './clay.ts';
import { curve, leaf, moss, pen, press, thimble, type P } from './clues.ts';
import { threads, tube } from './figures.ts';
import { boots, grain, iron, soak } from './room.ts';
import { figures, print, sign } from './yard.ts';

const TAU = Math.PI * 2;
const INK = hex('2b211a'), FADED = mix(INK, hex('5c3b22'), 0.45);
const steel = iron(hex('5c6265')), rust = iron(hex('4a3d34'));
const brass: Fill = (x, y, t) => dim(mix(hex('a8853f'), hex('3f4a35'), smooth(0.42, 0.7, fbm(x * 0.22 + 3, y * 0.22)) * 0.75), 0.55 + t.dome * 0.65);
const damp = (seed: number, c = hex('4a3826')): Fill => (x, y, t) => dim(mix(c, hex('23231a'), smooth(0.4, 0.72, fbm(x * 0.1 + seed * 5, y * 0.3 + seed)) * 0.8), 0.62 + noise(x * 0.35, y * 3.2 + seed) * 0.32 + t.dome * 0.16);
/** Wood cut not long ago. */
const pale = (seed: number): Fill => (x, y, t) => dim(mix(hex('9a7a4c'), hex('6d5231'), noise(x * 0.25 + seed, y * 1.8) * 0.8), 0.66 + t.dome * 0.35);

// --- held up close ---
/** The company's printed sheet. */
function columns(q: Clay, d: Dice, { rows, cols, top, step, size, list }: { rows: number; cols: number; top: number; step: number; size: number; list: readonly number[] }, also: (n: number, x: number, y: number) => void = () => {}) {
  const wide = 134 / cols;
  for (let c = 0; c < cols; c++) {
    const x = -67 + c * wide;
    const type = Math.min(size * 0.44, wide * 0.026);
    print(q, 'IN', x + wide * 0.41, top - 6, type, FADED, 0.7); print(q, 'OUT', x + wide * 0.66, top - 6, type, FADED, 0.7);
    for (const o of [0.38, 0.64, 0.96]) pen(q, d, [[x + wide * o, top - 7], [x + wide * o, top + rows * step - 1]], 0.2, FADED);
    for (let r = 0; r <= rows; r++) pen(q, d, [[x, top - 1 + r * step], [x + wide * 0.96, top - 1 + r * step]], 0.18, FADED);
  }
  list.forEach((n, i) => {
    const x = -67 + Math.floor(i / rows) * wide, y = top + (i % rows) * step;
    figures(q, d, `${n}`.padStart(2, ' '), x + wide * 0.08, y + (step - 1 - size * 2) / 2, size, 0.32);
    // The marks.
    const u = x + wide * 0.51, v = y + step / 2 - 0.6, s = size * 0.9;
    pen(q, d, [[u - s, v], [u - s * 0.3, v + s * 0.8], [u + s * d.in(0.9, 1.5), v - s]], 0.4);
    also(n, x + wide * 0.8, v);
  });
}
const LISTS = [
  [3, 7, 12, 15, 19, 23, 24, 28, 31, 34, 36, 38, 41, 45, 47, 50, 52, 53, 55, 58, 60, 63, 66, 70],
  [1, 4, 9, 11, 14, 18, 22, 26, 30, 33, 37, 41, 43, 46, 48, 54, 57, 61, 64, 68, 72],
  [2, 6, 10, 16, 20, 25, 29, 32, 35, 39, 41, 44, 49, 51, 56, 59, 62, 65],
] as const;
function bill(k: 0 | 1 | 2) {
  const q = new Clay(148, 104), d = new Dice(1200 + k), list = LISTS[k];
  leaf(q, 72, 50, d);
  print(q, 'HARROW CO', -64, -44, 1.05, INK); print(q, 'LANDING', -20, -44, 1.05, INK);
  print(q, 'BARGE', 20, -44, 0.8, FADED); figures(q, d, `${[7, 11, 16][k]}`, 41, -45.4, 2.6, 0.45); print(q, 'HANDS', 20, -37.5, 0.8, FADED); figures(q, d, `${list.length}`, 50, -39, 2.6, 0.45);
  columns(q, d, { rows: 8, cols: 3, top: -23, step: 7.6, size: 2.3, list });
  sign(q, d, 34, 39.5, 4, 0.36);
  if (k === 1) soak(q, -50, 34, 12, 0.5, 4); if (k === 2) soak(q, 46, -20, 10, 0.4, 5);
  return q;
}
/** A bigger one, off a wall. */
function roll() {
  const q = new Clay(150, 112), d = new Dice(1210);
  leaf(q, 73, 54, d);
  print(q, 'HARROW CO', -64, -48, 1.05, INK); print(q, 'LANDING', -20, -48, 1.05, INK); print(q, 'BUNKS', 20, -48, 1.05, FADED); figures(q, d, '60', 46, -49.5, 3, 0.5);
  columns(q, d, { rows: 10, cols: 6, top: -30, step: 7.4, size: 1.9, list: Array.from({ length: 60 }, (_, i) => i + 1) }, (n, x, y) => {
    if (n !== 41) return;
    // The odd one.
    pen(q, d, [[x - 1.6, y - 0.2], [x - 0.5, y + 1.1]], 0.62); q.paint((u, v, c) => { const r = Math.hypot(u - x + 0.4, v - y - 1.3) / 1.5; return r < 1 ? mix(INK, c, smooth(0.6, 1, r)) : undefined; }, [x - 3, y - 2, x + 3, y + 4]);
  });
  for (const x of [-68, 68]) q.blob(x, -50, 1.8, 1.8, 2, 2.2, steel, { gloss: 0.9 });
  sign(q, d, 34, 46.6, 3.4, 0.34);
  return q;
}
const hide = (seed: number): Fill => (x, y, t) => dim(mix(hex('4b3220'), hex('241812'), smooth(0.35, 0.72, fbm(x * 0.08 + seed, y * 0.08))), 0.62 + t.dome * 0.5 + noise(x * 1.6, y * 1.6) * 0.08);
/** Leather, on its side, with a tag. */
function pairs() {
  const q = new Clay(150, 104), d = new Dice(1220);
  for (const [oy, seed, z] of [[-15, 2, 0], [13, 6, 5]] as const) {
    // Shaft, foot and sole.
    tube(q, [[-66, oy - 8, 15, z], [-40, oy - 8, 16, z], [-20, oy - 5, 17, z]], hide(seed), { id: 1, gloss: 0.3, rough: 0.9 });
    tube(q, [[-22, oy - 2, 17, z], [2, oy + 4, 14, z], [22, oy + 6, 13, z]], hide(seed), { id: 1, gloss: 0.3, rough: 0.9 });
    tube(q, [[-34, oy + 13, 4, z + 5], [-12, oy + 17, 3.6, z + 5], [10, oy + 17, 3.6, z + 5], [31, oy + 12, 4, z + 5]], (x, y, t) => dim(hex('231c17'), 0.6 + t.dome * 0.5), { id: 2 });
    for (let i = 0; i < 6; i++) { const x = -30 + i * 6, y = oy - 17 + i * 1.7; q.limb(x, y, 0.8, z + 17, x + 5, y + 7, 0.8, z + 19, hex('7a6a4c')); q.blob(x, y, 1.3, 1.3, z + 16, 1.4, steel, { gloss: 0.9 }); }
    for (let i = 0; i < 9; i++) { const x = d.in(-60, 20), y = oy + d.in(-14, 8); q.crease(x, y, x + d.in(-5, 5), y + d.in(3, 9), 0.7, -0.9, 1, hex('1a110c'), 0.6); }
  }
  // The brand.
  const mark = new Dice(5); figures(q, mark, '23', -58, 0, 5.4, 0.8, hex('0f0a07'));
  const t = new Clay(66, 44), e = new Dice(1221);
  leaf(t, 31, 20, e, 0.5); t.blob(-25, 0, 2.4, 2.4, 2, 1, steel, { gloss: 0.8 }); t.blob(-25, 0, 1.2, 1.2, 3, 0.6, hex('0d0a07'));
  print(t, 'HARROW CO', -19, -16, 1, FADED); print(t, 'SIZE', -19, -7, 1.1, INK); figures(t, e, '9', 2, -8.6, 3.9, 0.5);
  print(t, 'PAIR', -19, 3, 0.8, FADED); figures(t, e, '212', -2, 1, 2.7, 0.42); print(t, 'EACH', -19, 11, 0.8, FADED); figures(t, e, '40', -2, 9.4, 2.7, 0.42); pen(t, e, [[-3, 12.6], [8, 11.6]], 0.5); figures(t, e, '25', 11, 9.4, 2.7, 0.42);
  press(q, t, 36, -12, 0.16, 22);
  q.path([[12, -16, 0.5, 26], [2, -19, 0.5, 24], [-7, -12, 0.5, 22]], hex('8c7a52'));
  return q;
}
/** A printed slip off a counter book. */
function stub() {
  const q = new Clay(136, 96), d = new Dice(1230);
  leaf(q, 65, 45, d, 0.8);
  q.all((i, x) => { if (x < -58 + (fbm(i % q.rows, 3) - 0.5) * 2) q.z[i] = -1; });
  print(q, 'HARROW CO', -50, -38, 1.7, INK); print(q, 'WEIGHT', 26, -37, 1, FADED);
  for (const y of [-25, 6, 33]) pen(q, d, [[-52, y], [58, y]], 0.32, FADED);
  print(q, 'HANDS', -50, -18, 1.7, INK); figures(q, d, '24', 2, -20.6, 6, 0.75);
  print(q, 'LB', -50, -3, 1.2, FADED); figures(q, d, '3912', -30, -5.4, 4.2, 0.55); print(q, 'AT', 12, -3, 1.2, FADED); figures(q, d, '4', 30, -5.4, 4.2, 0.55);
  print(q, 'PAID', -50, 14, 1.4, FADED); figures(q, d, '156', -16, 11, 5, 0.65); figures(q, d, '48', 14, 11, 3.6, 0.5); pen(q, d, [[14, 20], [25, 19.4]], 0.4);
  sign(q, d, 10, 35.4, 4.4, 0.4); soak(q, 48, 30, 9, 0.4, 7);
  return q;
}
/** Two planed laths, halved together and pegged. It lies along x. */
function crossed(q: Clay, x: number, y: number, a: number, z: number, k: number, seed: number) {
  const c = Math.cos(a), s = Math.sin(a), at = (u: number, v: number): readonly [number, number] => [x + (u * c - v * s) * k, y + (u * s + v * c) * k];
  q.slab(...at(0, 0), 38 * k, 4.6 * k, z, 3.4 * k, 0.9 * k, pale(seed), { id: 1, gloss: 0.1 }, a);
  q.slab(...at(16, 0), 4.4 * k, 18 * k, z + 0.5 * k, 3.6 * k, 0.9 * k, pale(seed + 3), { id: 2, gloss: 0.1 }, a);
  q.blob(...at(16, 0), 1.3 * k, 1.3 * k, z + 3.6 * k, 1 * k, hex('3a2a1a'));
}
function marks() {
  const q = new Clay(150, 112), d = new Dice(1240);
  q.slab(0, 0, 75, 56, 0, 1, 0.5, (x, y) => dim(mix(hex('2c241a'), hex('20241a'), fbm(x * 0.06, y * 0.06)), 0.55 + fbm(x * 0.2, y * 0.2) * 0.7), { rough: 2.4 });
  for (let i = 0; i < 5; i++) crossed(q, -20 + d.in(-8, 8), -34 + i * 2, Math.PI / 2 + d.in(-0.5, 0.5), 1 + i * 2, 0.8, i);
  const dates = ['12', '13', '14'];
  dates.forEach((n, i) => {
    const x = -46 + i * 46, y = 8, a = -Math.PI / 2 + [0.05, -0.03, 0.06][i], c = Math.cos(a), s = Math.sin(a);
    crossed(q, x, y, a, 13, 1.12, 9 + i);
    // Knife work.
    const hx = x + 16 * 1.12 * c, hy = y + 16 * 1.12 * s;
    figures(q, new Dice(60 + i), '9', hx - 13.6, hy - 3.2, 3.1, 0.55, hex('1d130b')); figures(q, new Dice(70 + i), n, hx + 5.4, hy - 3.2, 3.1, 0.55, hex('1d130b'));
  });
  moss(q, 3, 0.12); soak(q, 60, 44, 12, 0.4, 3);
  return q;
}
/** Linen and red thread. */
function cloth() {
  const q = new Clay(148, 108), d = new Dice(1250), red = hex('7d1f1a');
  q.slab(0, 0, 74, 54, 0, 1, 0.5, damp(4), { rough: 0.8 });
  q.each(-66, -47, 66, 47, (i, x, y) => {
    const e = Math.min(64 - Math.abs(x), 45 - Math.abs(y)) - (fbm(x * 0.2, y * 0.2) - 0.4) * 3; if (e < 0) return;
    const w = Math.sin(x * 5.2) * Math.sin(y * 5.2), fold = Math.exp(-(((x - 12 - y * 0.12) / 2.6) ** 2)) + Math.exp(-(((y + 9) / 2.4) ** 2)) * 0.8;
    q.z[i] = 2 + w * 0.16 + fold * 1.5 + noise(x * 0.06, y * 0.06) * 2; q.id[i] = 4; q.gloss[i] = 0;
    q.rgb.set(dim(mix(hex('a69c82'), hex('77694a'), smooth(0.45, 0.75, fbm(x * 0.04 + 2, y * 0.04)) * 0.6 + (1 - smooth(0, 5, e)) * 0.3), 0.84 + w * 0.09), i * 3);
  });
  for (let n = 0; n < 59; n++) {
    const x = -52 + (n % 10) * 10.4 + d.in(-0.4, 0.4), y = -34 + Math.floor(n / 10) * 12 + d.in(-0.4, 0.4), s = 2.7;
    for (const [a, b] of [[-1, -1], [1, -1]] as const) q.limb(x + a * s, y + b * s, 0.72, 5.6, x - a * s, y - b * s, 0.72, 5.8, dim(red, d.in(0.7, 1.15)), { gloss: 0.15 });
  }
  const x = -52 + 9 * 10.4, y = 26;
  q.limb(x - 2.7, y - 2.7, 0.72, 5.6, x + 2.7, y + 2.7, 0.72, 5.8, red); q.path([[x + 2.7, y + 2.7, 0.45, 6], [x + 10, y + 9, 0.4, 6], [x + 4, y + 14, 0.4, 6], [x - 10, y + 12, 0.4, 7]], red);
  q.limb(x - 10, y + 12, 0.65, 7, x - 24, y + 9, 0.3, 8, steel, { gloss: 1 });
  press(q, thimble(2.1), 46, -36, 0.7, 4);
  return q;
}
/** A drawing. */
function chart() {
  const q = new Clay(148, 104), d = new Dice(1260), blue = hex('3a4a4c');
  leaf(q, 72, 50, d);
  for (const o of [0, 1.8]) pen(q, d, [[-67 + o, -45 + o], [67 - o, -45.4 + o], [67.3 - o, 45 - o], [-67 + o, 45.2 - o], [-67 + o, -45 + o]], o ? 0.28 : 0.45);
  const land: P[] = [[-64, 38], [-52, 33], [-40, 24], [-18, 21], [6, 20], [24, 16], [36, 2], [46, -20], [54, -28], [64, -30]], ground = curve(land, 0.2, d), at = (x: number) => { const i = Math.max(0, ground.findIndex((p) => p[0] >= x)); return ground[i][1]; };
  pen(q, d, ground, 0.55); for (let i = 0; i < ground.length; i += 2) pen(q, d, [ground[i], [ground[i][0] - 2.2, ground[i][1] + 3.4]], 0.22, FADED);
  for (const [x, w] of [[-34, 6], [-19, 5.4], [-4, 6.2], [11, 5.4]] as const) { const y = at(x) + 0.4; pen(q, d, [[x - w, y], [x - w, y - 8], [x, y - 13], [x + w, y - 8], [x + w, y]], 0.46); pen(q, d, [[x - w - 1.4, y - 7.2], [x, y - 13], [x + w + 1.4, y - 7.2]], 0.42); pen(q, d, [[x - 1.4, y], [x - 1.4, y - 5], [x + 1.4, y - 5], [x + 1.4, y]], 0.3); }
  const top = at(56); pen(q, d, [[53, top], [53, top - 9], [57, top - 13], [61, top - 9], [61, top]], 0.42); pen(q, d, [[57, top - 13], [57, top - 17]], 0.3); pen(q, d, [[55.8, top - 15.6], [58.2, top - 15.6]], 0.3);
  // The two lines.
  for (let k = 0; k < 4; k++) pen(q, d, Array.from({ length: 12 }, (_, i): P => [-65 + i * 1.3, 35 + k * 2 + Math.sin(i * 1.4 + k) * 0.5]), 0.26, blue);
  for (let k = 0; k < 6; k++) pen(q, d, Array.from({ length: 60 }, (_, i): P => { const x = -63 + i * (96 + 4 - k * 1.8) / 59; return [x, -8 + k * 2.3 + Math.sin(i * 0.9 + k * 2.1) * 0.7]; }), k ? 0.24 : 0.55, blue);
  pen(q, d, [[-58, 40], [-58, -20]], 0.4); for (let i = 0; i <= 15; i++) pen(q, d, [[-58, 40 - i * 4], [i % 5 ? -56 : -54, 40 - i * 4]], 0.3);
  // The dates.
  ['3', '6', '9', '12', '15'].forEach((n, i) => { figures(q, d, n, -40 + i * 13, -35, 2.4, 0.36); pen(q, d, [[-38 + i * 13, -28], [-38 + i * 13, -11]], 0.24, FADED); pen(q, d, [[-39.4 + i * 13, -13.4], [-38 + i * 13, -10.6], [-36.6 + i * 13, -13.4]], 0.28, FADED); });
  soak(q, -52, -36, 8, 0.4, 2);
  return q;
}
/** Pen strokes for capitals, in a box one wide and two high. */
const CAPITALS: Record<string, readonly (readonly P[])[]> = {
  A: [[[0, 2], [0.5, 0], [1, 2]], [[0.2, 1.3], [0.85, 1.2]]], C: [[[0.95, 0.3], [0.5, 0], [0.05, 0.9], [0.4, 2], [1, 1.7]]], D: [[[0.1, 0], [0.05, 2], [0.8, 1.5], [0.9, 0.6], [0.05, 0]]], E: [[[0.95, 0], [0.1, 0.05], [0.05, 2], [1, 1.9]], [[0.1, 1], [0.75, 0.95]]],
  F: [[[1, 0], [0.1, 0.05], [0.05, 2.1]], [[0.1, 1], [0.8, 0.95]]], G: [[[0.95, 0.3], [0.5, 0], [0.05, 1], [0.45, 2], [0.95, 1.6], [0.95, 1.1], [0.55, 1.1]]], I: [[[0.5, 0], [0.45, 2]]], N: [[[0.05, 2], [0.1, 0], [0.9, 2], [0.95, 0]]], O: [[[0.5, 0], [0.05, 0.9], [0.45, 2], [0.95, 1.1], [0.55, 0]]],
  P: [[[0.05, 2.1], [0.1, 0], [0.9, 0.4], [0.7, 1], [0.1, 1.1]]], R: [[[0.05, 2], [0.1, 0], [0.9, 0.4], [0.1, 1.1], [1, 2]]], S: [[[0.9, 0.25], [0.45, 0], [0.1, 0.5], [0.85, 1.4], [0.45, 2], [0, 1.7]]], T: [[[0, 0.05], [1, 0]], [[0.5, 0], [0.45, 2]]], U: [[[0.05, 0], [0.1, 1.6], [0.5, 2], [0.9, 1.6], [0.95, 0]]],
  V: [[[0, 0], [0.5, 2], [1, 0]]], W: [[[0, 0], [0.25, 2], [0.5, 0.8], [0.75, 2], [1, 0]]], X: [[[0, 0], [1, 2]], [[1, 0], [0, 2]]], Y: [[[0, 0], [0.5, 1]], [[1, 0], [0.35, 2.1]]],
};
/** Three lines in a small, even hand. */
const LINES = ['TJYUZ SFDFJWFE', 'GJGUZ OJOF GFE', 'POF QVU UP TBXJOH'].map((l) => [...l].map((c) => c === ' ' ? c : String.fromCharCode(c.charCodeAt(0) - 1)).join(''));
function chain(q: Clay, x: number, y: number, a: number, n: number, d: Dice, z = 4, wander = 0.5, k = 1) {
  for (let i = 0; i < n; i++) {
    const c = Math.cos(a), s = Math.sin(a), flat = i % 2 ? 0.45 : 0.85, m = 10, pt = (j: number) => { const t = j * TAU / m, u = Math.cos(t) * 4.4 * k, v = Math.sin(t) * 2.8 * k * flat; return [x + u * c - v * s, y + u * s + v * c, 1.05 * k, z + (i % 2) * 1.4] as const; };
    for (let j = 0; j < m; j++) q.limb(...pt(j), ...pt(j + 1), rust, { gloss: 0.6 });
    x += c * 6 * k; y += s * 6 * k; a += d.in(-wander, wander);
  }
  return { x, y, a };
}
function berth() {
  const q = new Clay(150, 112), d = new Dice(1270);
  for (let i = 0; i < 6; i++) { const y = -47 + i * 18.6, worn = i === 2 || i === 3; q.slab(0, y, 75, 9, 0, worn ? 4 : 5, 0.8, worn ? (x, v, t) => dim(mix(hex('7a6242'), hex('54422c'), noise(x * 0.12, v * 2) * 0.7), 0.78 + t.dome * 0.2) : damp(i + 1), { id: worn ? 2 : 1, gloss: worn ? 0.5 : 0.15, rough: worn ? 0.2 : 1.6 }); }
  // Worn wood.
  q.shape((x, y, z, id) => id === 2 ? z - 2.4 * Math.exp(-(((x + 14) / 34) ** 2)) : z);
  for (let i = 0; i < 26; i++) { const x = d.in(-72, 72), y = d.next() < 0.5 ? d.in(-54, -24) : d.in(24, 54); q.crease(x, y, x + d.in(-9, 9), y + d.in(-2, 2), 0.5, -1.1, 1, hex('17110b'), 0.7); }
  q.slab(-58, 0, 7, 9, 4, 3, 1.2, rust, { gloss: 0.5 }); for (const y of [-6, 6]) q.blob(-58, y, 1.8, 1.8, 7, 1.6, steel, { gloss: 0.8 });
  const end = chain(q, -49, 1, 0.1, 6, d, 6, 0.35, 1.25);
  // The cut.
  q.limb(end.x + 2, end.y - 3, 1.3, 7, end.x + 6, end.y - 5, 0.9, 7, steel, { gloss: 1 }); q.limb(end.x + 3, end.y + 4, 1.3, 7, end.x + 7, end.y + 3.4, 0.9, 7, steel, { gloss: 1 });
  q.crease(end.x + 7, end.y - 13, end.x + 11, end.y + 11, 1.6, -4.5, undefined, hex('b79a68'), 0.8); q.crease(end.x + 8.4, end.y - 12, end.x + 12, end.y + 10, 0.6, -2, undefined, hex('1a120b'), 0.9);
  const far = chain(q, end.x + 14, end.y + 12, 0.5, 3, d, 6, 0.4, 1.25); for (let k = 0; k < 12; k++) { const a = 0.6 + k * (TAU - 1.1) / 12, b = a + (TAU - 1.1) / 12; q.limb(far.x + 9 + Math.cos(a) * 9.5, far.y + 5 + Math.sin(a) * 9, 2.2, 5, far.x + 9 + Math.cos(b) * 9.5, far.y + 5 + Math.sin(b) * 9, 2.2, 5, rust, { gloss: 0.7 }); }
  const t = new Clay(78, 42), e = new Dice(1271); leaf(t, 37, 19, e, 0.5);
  LINES.forEach((l, i) => [...l].forEach((ch, n) => CAPITALS[ch]?.forEach((line) => pen(t, e, line.map(([u, v]): P => [-32 + (n * 1.42 + u + (2 - v) * 0.12) * 2.65, -13.4 + i * 9.6 + v * 2.7 + Math.sin(n) * 0.25]), 0.36))));
  press(q, t, 32, -32, -0.05, 9); q.blob(32, -48.5, 1.9, 1.9, 11, 2.4, steel, { gloss: 0.9 });
  return q;
}

// --- small, for the world ---
/** A tin number. */
function plate(n: number) {
  const q = new Clay(17, 11), worn = n === 41;
  q.slab(0, 0, 8, 5, 0, 1.2, 0.8, (x, y, t) => dim(mix(hex('7c8280'), hex('5e3a22'), smooth(worn ? 0.6 : 0.42, worn ? 0.8 : 0.62, fbm(x * 0.4 + n, y * 0.4)) * 0.8), 0.6 + t.dome * 0.3), { gloss: worn ? 0.9 : 0.5 });
  figures(q, new Dice(n), `${n}`, -4.7, -3.1, 3.1, 0.62, hex('0f0c0a'));
  return q;
}
/** A printed sheet under a stone. */
function sheet() {
  const q = new Clay(34, 28), d = new Dice(1280);
  leaf(q, 13.5, 11, d, 0.25);
  for (let c = 0; c < 3; c++) { pen(q, d, [[-11 + c * 8, -6], [-11 + c * 8, 9]], 0.28); for (let r = 0; r < 6; r++) pen(q, d, [[-10 + c * 8, -5 + r * 2.4], [-6.6 + c * 8, -5 + r * 2.4]], 0.36); } pen(q, d, [[-10, -8.6], [9, -8.6]], 0.6);
  q.blob(10, 7, 4.2, 3.5, 0.6, 5, (x, y, t) => dim(hex('565750'), 0.6 + fbm(x * 0.5, y * 0.5) * 0.7 + t.dome * 0.2), { rough: 1.2, id: 3 }, 0.5);
  return q;
}
function slip() { const q = new Clay(22, 16), d = new Dice(1281); leaf(q, 9.5, 6.4, d, 0.2); pen(q, d, [[-7, -4], [5, -4]], 0.5); pen(q, d, [[-7, 0], [6, 0]], 0.34); pen(q, d, [[-7, 3], [1, 3]], 0.34); return q; }
/** A length of shelf, packed. */
function row(seed: number) {
  const q = new Clay(72, 24), d = new Dice(1290 + seed), pair = boots();
  for (let i = 0; i < 4; i++) press(q, pair, -26 + i * 17.4 + d.in(-0.8, 0.8), d.in(-0.8, 0.8), Math.PI / 2 + d.in(-0.09, 0.09), 0, 0.9);
  for (let i = 0; i < 4; i++) { const x = -26 + i * 17.4 + d.in(-2, 2), y = d.in(-3, 5); q.slab(x, y, 2.7, 1.8, 7, 0.8, 0.3, dim(hex('b9a77e'), d.in(0.8, 1.05)), {}, d.in(-0.5, 0.5)); q.limb(x - 2, y, 0.3, 7.6, x - 5, y - 2, 0.3, 6, hex('8c7a52')); }
  return q;
}
/** Seen from above it leans a little, so the arms show. */
function cross() { const q = new Clay(40, 26); crossed(q, -2, 0, 0, 4, 0.46, 2); q.blob(-17, 0, 5, 4, 0, 2.6, hex('3a2f22'), { rough: 1 }); return q; }
function stack() { const q = new Clay(50, 44), d = new Dice(1300); for (let i = 0; i < 6; i++) crossed(q, d.in(-3, 3), -8 + i * 3.4, d.in(-0.18, 0.18) + (i % 2 ? Math.PI : 0), i * 1.9, 0.5, i); return q; }
function mound() { const q = new Clay(76, 38); q.blob(0, 0, 36, 16.5, 0, 6, (x, y, t) => dim(mix(hex('33291d'), hex('2a3020'), smooth(0.45, 0.7, fbm(x * 0.15, y * 0.15))), 0.6 + t.dome * 0.35 + noise(x * 0.9, y * 0.9) * 0.2), { rough: 2.2 }); moss(q, 5, 0.3); return q; }
function linen() { const q = new Clay(30, 22), d = new Dice(1310); leaf(q, 13, 9, d, 0.2); q.paint((x, y, c) => mix(c, hex('a69c82'), 0.75)); for (let i = 0; i < 28; i++) { const x = -9.6 + (i % 7) * 3, y = -6 + Math.floor(i / 7) * 3; q.paint((_, __, c) => mix(c, hex('7d1f1a'), 0.85), [x - 0.7, y - 0.7, x + 0.7, y + 0.7]); } press(q, thimble(0.62), 8.4, 5.4, 0.5, 2); return q; }
/** Hung low in a frame, mouth down. */
function bell() {
  const q = new Clay(56, 44);
  for (const x of [-22, 22]) q.slab(x, 0, 3, 15, 0, 26, 1, damp(3)); q.slab(0, 0, 25, 3.4, 27, 5, 1, damp(7), { rough: 0.8 });
  q.blob(0, 0, 17.6, 17.6, 0, 11, brass, { gloss: 0.8 }); q.all((i, x, y) => { const r = Math.hypot(x, y); if (r > 14.6 && r < 16 && q.z[i] < 20 && q.z[i] >= 0) { q.z[i] -= 1; q.rgb.set(hex('2b2716'), i * 3); } }); q.blob(0, 0, 11, 11, 8, 13, brass, { gloss: 0.9 });
  q.slab(0, 0, 3.6, 5, 30, 4, 0.8, steel, { gloss: 0.6 });
  q.path([[8, 3, 0.9, 33], [15, 8, 0.9, 26], [18, 15, 0.9, 16], [16, 19, 1, 8]], hex('8c7a52'));
  return q;
}
/** An iron handwheel on its spindle. */
function handwheel() {
  const q = new Clay(40, 40);
  for (let k = 0; k < 5; k++) { const a = k * TAU / 5; q.limb(0, 0, 1.7, 6, Math.cos(a) * 14.5, Math.sin(a) * 14.5, 1.3, 6, rust, { gloss: 0.6 }); }
  for (let k = 0; k < 28; k++) { const a = k * TAU / 28, b = a + TAU / 28; q.limb(Math.cos(a) * 15.6, Math.sin(a) * 15.6, 2.1, 6, Math.cos(b) * 15.6, Math.sin(b) * 15.6, 2.1, 6, (x, y, t) => dim(mix(hex('6b2a20'), hex('3f3a36'), smooth(0.4, 0.6, fbm(x * 0.3, y * 0.3))), 0.6 + t.dome * 0.5), { gloss: 0.6 }); }
  q.blob(0, 0, 4, 4, 5, 6, steel, { gloss: 0.8 });
  return q;
}
/** Stands in water. Faces +x. */
function figure(seed: number) {
  const q = new Clay(46, 44), d = new Dice(1320 + seed), skin: Fill = (x, y, t) => dim(mix(hex('6d7368'), hex('39453f'), smooth(0.4, 0.72, fbm(x * 0.22 + seed * 3, y * 0.22))), 0.7 + t.dome * 0.4), shirt: Fill = (x, y, t) => dim(mix([hex('3a3a34'), hex('43302a'), hex('2d363a')][seed], hex('1b201c'), fbm(x * 0.14, y * 0.14 + seed)), 0.65 + t.dome * 0.45);
  tube(q, [[-2, -15.5, 5.6, 1], [0, -9, 8, 4], [0, 0, 9.4, 5], [0, 9, 8, 4], [-2, 15.5, 5.6, 1]], shirt, { id: 1, gloss: 0.5, rough: 0.9 });
  q.blob(6, d.in(-1.5, 1.5), 7.6, 6.6, 9, 9, skin, { id: 2, gloss: 0.6, rough: 0.6 });
  // Wet hair.
  for (let i = 0; i < 26; i++) { const a = d.in(1.7, 4.6), y = d.in(-4, 4); q.limb(4, y, 0.8, 17, 4 + Math.cos(a) * d.in(7, 13), y + Math.sin(a) * d.in(5, 10), 0.4, 9, dim(mix(hex('1c1712'), hex('28331f'), d.next()), d.in(0.7, 1.2)), { gloss: 0.7, id: 3 }); }
  threads(q, 2, 0, 8, 13, 0, d);
  return q;
}
/** An edge that repeats end to end. */
function strake(seed: number) {
  const q = new Clay(68, 20), d = new Dice(1330 + seed);
  q.slab(0, -3.4, 34, 4.6, 0, 9, 1, damp(seed, hex('3b3226')), { id: 1, rough: 1.2 }); q.slab(0, 4, 34, 3.6, 0, 6.5, 0.9, damp(seed + 4, hex('46392a')), { id: 2, rough: 1 });
  for (let x = -28; x < 34; x += 14) { q.slab(x + d.in(-1, 1), 0, 2.6, 8.6, 6, 5, 0.8, damp(seed + x), { rough: 0.8 }); q.blob(x, -5, 1, 1, 10, 1.2, rust, { gloss: 0.7 }); }
  moss(q, seed + 20, 0.42);
  return q;
}
/** Boards under silt. */
function deck(seed: number) {
  const q = new Clay(92, 54);
  for (let i = 0; i < 4; i++) q.slab(0, -20 + i * 13.4, 46, 6.5, 0, 1.8, 0.5, damp(seed * 4 + i, hex('3d3022')), { rough: 0.7, gloss: 0.45 });
  q.paint((x, y, c) => mix(c, dim(hex('4a4230'), 0.7 + noise(x, y) * 0.3), smooth(0.5, 0.68, fbm(x * 0.05 + seed * 3, y * 0.07 + seed)) * 0.75));
  return q;
}
/** Goes along the inside, and repeats. */
function bench(seed: number, last = false) {
  const q = new Clay(88, 32), d = new Dice(1340 + seed);
  q.slab(0, -6, 43.6, 8.6, 0, 9, 0.9, damp(seed + 2, hex('46382a')), { id: 1, rough: 0.9, gloss: 0.2 });
  for (let i = 0; i < 5; i++) {
    const x = -34 + i * 17, mine = last && i === 4;
    if (mine) { q.paint((u, v, c) => mix(c, hex('8a6f49'), 0.8 * (1 - smooth(0.6, 1.1, Math.hypot((u - x) / 7.6, (v + 5) / 7.4)))), [x - 9, -15, x + 9, 4]); q.shape((u, v, z, id) => id === 1 ? z - 1.8 * Math.exp(-(((u - x) / 5) ** 2 + ((v + 5) / 5) ** 2)) : z); }
    else {
      q.paint((u, v, c) => mix(c, hex('15100c'), 0.75 * (1 - smooth(0.3, 1.1, Math.hypot((u - x) / 6.6, (v + 5) / 7) + (fbm(u * 0.4, v * 0.4 + i) - 0.5)))), [x - 9, -15, x + 9, 4]);
      threads(q, x, -4, 4, 8, 9, d);
    }
    q.blob(x, -13, 1.8, 1.8, 8, 2.2, rust, { gloss: 0.6 });
    const end = chain(q, x, -10, Math.PI / 2 + d.in(-0.3, 0.3), mine ? 2 : 5, d, 8, 0.4, 0.42);
    if (!mine) for (let k = 0; k < 8; k++) { const a = end.a + 0.5 + k * 0.66, b = a + 0.66, cx = end.x + Math.cos(end.a) * 2.4, cy = end.y + Math.sin(end.a) * 2.4; q.limb(cx + Math.cos(a) * 2.8, cy + Math.sin(a) * 2.8, 0.8, 1.5, cx + Math.cos(b) * 2.8, cy + Math.sin(b) * 2.8, 0.8, 1.5, rust, { gloss: 0.7 }); }
  }
  return q;
}
/** Boards nailed over a way in. */
function boarded() { const q = new Clay(94, 22), d = new Dice(1350); for (let i = 0; i < 3; i++) q.slab(d.in(-2, 2), -5 + i * 5, 45, 3.6, i * 3, 6, 0.8, damp(i + 9), { rough: 1.1 }, d.in(-0.05, 0.05)); for (const x of [-36, 0, 36]) q.blob(x, 0, 1.5, 1.5, 12, 1.6, rust, { gloss: 0.7 }); moss(q, 31, 0.35); return q; }

export const pieces: Record<string, Clay> = {
  bill0: bill(0), bill1: bill(1), bill2: bill(2), roll: roll(), pairs: pairs(), docket: stub(), marks: marks(), cloth: cloth(), chart: chart(), berth: berth(),
  plate0: plate(38), plate1: plate(39), plate2: plate(40), plate3: plate(41), plate4: plate(42), plate5: plate(43), plate6: plate(44), sheet: sheet(), slip: slip(), row0: row(0), row1: row(1), cross: cross(), stack: stack(), mound: mound(), linen: linen(),
  bell: bell(), handwheel: handwheel(), figure0: figure(0), figure1: figure(1), figure2: figure(2), strake0: strake(0), strake1: strake(1), bottom0: deck(0), bottom1: deck(1), bench0: bench(0), bench1: bench(1), bench2: bench(2, true), boarded: boarded(),
};
