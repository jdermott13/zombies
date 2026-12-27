// The gate across the road out: two steel leaves on heavy timber posts, chained in the middle.
import { Clay, Dice, dim, fbm, hex, mix, noise, smooth, type Fill } from './clay.ts';
import { iron, soak } from './room.ts';

const TAU = Math.PI * 2;
const tube = iron(hex('6f7572')), rust: Fill = (x, y, t) => dim(mix(hex('5a3a26'), hex('3b2a20'), fbm(x * 0.5, y * 0.5)), 0.7 + t.dome * 0.45);
const pipe: Fill = (x, y, t) => fbm(x * 0.16 + 5, y * 0.16) > 0.52 ? rust(x, y, t) : tube(x, y, t);

/** One leaf, hung from its left end. */
function leaf() {
  const q = new Clay(92, 34), d = new Dice(611);
  for (let k = 0; k < 24; k++) { const x = -37 + k * 3.1; q.limb(x, -7, 0.35, 11, x + 3.1, 7, 0.35, 15, tube, { gloss: 0.6 }); q.limb(x, 7, 0.35, 11, x + 3.1, -7, 0.35, 15, tube, { gloss: 0.6 }); }
  q.limb(-38, 7.5, 1.3, 15, 38, -7.5, 1.3, 15, pipe, { gloss: 0.5 });
  for (const y of [-8, 8]) q.limb(-39, y, 1.9, 18, 39, y, 1.9, 18, pipe, { gloss: 0.6, id: 1 });
  for (const x of [-39, 0, 39]) q.limb(x, -8, 1.7, 18, x, 8, 1.7, 18, pipe, { gloss: 0.6, id: 1 });
  // A board that used to say something, striped along its foot.
  q.slab(-19, 0, 13, 6, 20, 1.6, 0.6, (x, y) => dim(y > 2.4 ? (Math.sin((x + y) * 0.9) > 0 ? hex('86641f') : hex('262421')) : mix(hex('8c8a7c'), hex('5a4130'), smooth(0.42, 0.62, fbm(x * 0.3 + 2, y * 0.3))), 0.6 + noise(x, y) * 0.4), { id: 2, gloss: 0.3 });
  for (const s of [-1, 1]) q.blob(-19 + s * 11.6, -4.4, 0.8, 0.8, 21.6, 0.6, tube, { gloss: 0.9 });
  for (const y of [-8, 8]) q.slab(-42, y, 3, 2.6, 17, 5, 0.8, rust, { gloss: 0.5 });
  for (let i = 0; i < 9; i++) { const x = d.in(-36, 36), a = d.in(0, TAU); q.limb(x, 8, 0.4, 12, x + Math.cos(a) * 5, 8 + Math.sin(a) * 4, 0.2, 9, hex('454527')); }
  soak(q, 24, 3, 6, 0.75, 6);
  return q;
}
/** A whole trunk set deep, sawn flat and banded with iron where the hinges bite. */
function post() {
  const q = new Clay(40, 40);
  q.blob(0, 0, 17, 17, 0, 3, (x, y) => dim(hex('3a3126'), 0.6 + fbm(x * 0.4, y * 0.4) * 0.7), { rough: 2 });
  q.all((i, x, y) => {
    const r = Math.hypot(x, y), a = Math.atan2(y, x), rim = 11.6 + (fbm(Math.cos(a) * 2 + 4, Math.sin(a) * 2) - 0.5) * 1.6;
    if (r > rim) return;
    const bark = r > rim - 1.9, c = bark ? dim(hex('33271b'), 0.6 + noise(a * 9, r) * 0.7) : dim(mix(hex('75593a'), hex('4b3823'), smooth(0.2, 0.9, 0.5 + 0.5 * Math.sin(r * 2.6 + fbm(x * 0.3, y * 0.3) * 5))), 0.7 + fbm(x * 0.7, y * 0.7) * 0.4);
    q.z[i] = bark ? 39 : 41 - r * 0.05; q.gloss[i] = 0.1;
    for (let e = 0; e < 3; e++) q.rgb[i * 3 + e] = c[e];
  });
  for (const a of [0.4, 2.3, 4.1]) q.crease(0, 0, Math.cos(a) * 9, Math.sin(a) * 9, 0.5, -2.4, undefined, hex('17100a'), 0.9);
  for (let k = 0; k < 30; k++) { const a = k * TAU / 30; q.slab(Math.cos(a) * 12.4, Math.sin(a) * 12.4, 0.8, 1.5, 29, 6, 0.3, rust, { gloss: 0.6 }, a); }
  return q;
}
/** Far more chain than one gate needs, wound round and padlocked. */
function chain() {
  const q = new Clay(34, 38);
  for (let turn = 0; turn < 3; turn++) for (let i = 0; i < 13; i++) {
    const a = i * TAU / 13 + turn, y = (turn - 1) * 7.6;
    q.blob(Math.cos(a) * 9, y + Math.sin(a) * 3.6, 2, 1.2, 25 + Math.sin(a + turn) * 1.6, 1.8, tube, { gloss: 1 }, i % 2 ? a + 1.57 : a);
  }
  q.limb(-2.4, 6, 0.8, 29, -2.4, 10, 0.8, 29, tube, { gloss: 1 }); q.limb(2.4, 6, 0.8, 29, 2.4, 10, 0.8, 29, tube, { gloss: 1 });
  q.slab(0, 12.4, 4.6, 3.9, 27, 5, 1.2, iron(hex('8a7034')), { gloss: 0.9 }); q.blob(0, 12.6, 0.9, 1.4, 32, 0.2, hex('0b0a08'));
  return q;
}
export const pieces: Record<string, Clay> = { gateLeaf: leaf(), gatePost: post(), gateChain: chain() };
