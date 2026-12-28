// The river landing away from the dock: warehouse, pump house, boatyard, drowned houses, chapel and drying yard.
import { Clay, Dice, dim, fbm, hex, mix, noise, smooth, type Fill, type Rgb } from './clay.ts';
import { line, rivet, steel } from './barge.ts';
import { grain, iron, soak } from './room.ts';
import { painted } from './station.ts';

const TAU = Math.PI * 2, RUST = hex('5e3a22'), DARK = hex('0b0908');
const black = iron(hex('2b2f31')), dull = iron(hex('3f4446'));
const wet = (seed: number, c: Rgb): Fill => (x, y, t) => mix(grain(c, seed * 3 + 2)(x, y, t), dim(hex('23261c'), 0.7 + noise(x * 0.8, y * 0.8) * 0.5), smooth(0.5, 0.74, fbm(x * 0.07 + seed * 4, y * 0.16 + seed)) * 0.7);
const mossy = (q: Clay, seed: number, much: number) => q.all((i, x, y) => { if (q.z[i] < 0) return; const k = smooth(1 - much, 1.12 - much, fbm(x * 0.13 + seed * 5, y * 0.13 + seed)); if (k <= 0) return; q.z[i] += k * 0.8 * noise(x * 2, y * 2); for (let e = 0; e < 3; e++) q.rgb[i * 3 + e] += (dim(hex('3a4422'), 0.6 + noise(x * 1.7, y * 1.7) * 0.7)[e] - q.rgb[i * 3 + e]) * k * 0.85; });

// --- walls, each the length of a log wall ---
/** The top of a brick wall, two bricks thick, its mortar washing out. */
function brick(seed: number) {
  const q = new Clay(68, 20), d = new Dice(1300 + seed);
  q.slab(0, 0, 34.4, 8.2, 0, 8, 0.6, dim(hex('4d463c'), 0.7), { id: 1, rough: 0.8 });
  for (let r = 0; r < 3; r++) for (let i = -1; i < 6; i++) {
    const w = r === 1 ? 5.6 : 6.4, x = -31.5 + i * 12.6 + (r % 2) * 6.3 + d.in(-0.3, 0.3), y = -5.4 + r * 5.4; if (d.next() < 0.05) continue;
    const c = mix(hex('5c2f22'), mix(hex('6d4030'), hex('3b2621'), d.next()), d.next()); q.slab(x, y, w - 0.5, 2.3, 6, d.in(3.4, 5), 0.7, (px, py) => dim(c, 0.62 + fbm(px * 0.5, py * 0.5) * 0.6), { id: 2, rough: 0.9 }, d.in(-0.03, 0.03));
  }
  q.paint((x, y, c) => mix(c, hex('17120f'), smooth(0.52, 0.76, fbm(x * 0.06 + seed * 6, y * 0.2)) * 0.6)); mossy(q, 20 + seed, 0.26);
  return q;
}
function brickPost() { const q = new Clay(26, 26), d = new Dice(1306); q.slab(0, 0, 10.4, 10.4, 0, 10, 0.8, hex('352f28')); for (const [x, y, w, h] of [[-5, -5, 5, 4.4], [5.4, -5, 4.4, 4.4], [-5.4, 5, 4.4, 4.4], [5, 5, 5, 4.4]] as const) { const c = mix(hex('5c2f22'), hex('432820'), d.next()); q.slab(x, y, w - 0.4, h, 9, 3, 0.8, (px, py) => dim(c, 0.62 + fbm(px * 0.5, py * 0.5) * 0.6), { id: 2, rough: 0.8 }); } return q; }
/** Clapboard over a frame, paint blistered off in sheets and a tide line on it. */
function clap(seed: number, c: Rgb) {
  const q = new Clay(68, 18), d = new Dice(1310 + seed);
  q.slab(0, 0, 34.4, 5, 0, 10, 1.2, wet(seed, hex('574c3b')), { id: 1, rough: 0.6 });
  const coat: Fill = (x, y, t) => mix(painted(130 + seed, c)(x, y, t), dim(hex('39332a'), 0.8 + noise(x, y) * 0.4), smooth(0.6, 0.78, fbm(x * 0.08 + seed * 3, y * 0.3 + 7)));
  for (const s of [-1, 1]) for (let k = 0; k < 2; k++) q.limb(-34.4, s * (5.2 + k * 1.9), 1.5, 8 - k * 3, 34.4, s * (5.6 + k * 1.9), 1.5, 8 - k * 3, coat, { id: 2 + k, rough: 0.5, round: 0.7 });
  for (let k = 0; k < 4; k++) { const x = d.in(-32, 20), s = d.next() < 0.5 ? -1 : 1; q.crease(x, s * 6, x + d.in(4, 12), s * 6.4, 0.7, -2, undefined, hex('17120d'), 0.7); }
  for (const x of [-17, 17]) q.blob(x, 0, 0.9, 0.9, 10, 0.8, dull, { gloss: 0.6 });
  return q;
}
function clapPost(c: Rgb) { const q = new Clay(22, 22); q.slab(0, 0, 8.6, 8.6, 0, 11, 1.2, painted(137, c), { id: 1 }); q.slab(0, 0, 6, 6, 11, 1.6, 1.4, wet(4, hex('5c5140')), { id: 2, rough: 0.6 }); return q; }
/** Rough fieldstone laid by hand: no two the same. */
function fieldstone(seed: number) {
  const q = new Clay(68, 24), d = new Dice(1320 + seed);
  q.slab(0, 0, 34.4, 8.6, 0, 7, 1, dim(hex('4a453b'), 0.6), { id: 1, rough: 1.4 });
  for (let k = 0, x = -34; x < 33; k++) { const w = d.in(4, 7.4), cut = d.in(-2, 2); for (const [y, h] of [[-5 + cut / 2, 4 + cut / 2], [4.6 + cut / 2, 4 - cut / 2]] as const) { const c = mix(mix(hex('5d5b53'), hex('48484a'), d.next()), hex('5c5140'), d.next() * 0.5); q.blob(x + w, y, w * 1.02, h * 1.12, 4, d.in(4.6, 7), (px, py, t) => dim(c, 0.55 + fbm(px * 0.4 + k, py * 0.4) * 0.5 + t.dome * 0.18), { id: 2 + (k % 5), rough: 1.6 }); } x += w * 1.86; }
  mossy(q, 30 + seed, 0.36);
  return q;
}
function stonePost() { const q = new Clay(30, 30), d = new Dice(1326); q.slab(0, 0, 11, 11, 0, 9, 3, (x, y) => dim(hex('57554e'), 0.55 + fbm(x * 0.3, y * 0.3) * 0.7), { id: 1, rough: 2 }); q.blob(-3, -2, 6.4, 5.6, 8, 5, (x, y) => dim(hex('605e56'), 0.6 + fbm(x * 0.4, y * 0.4) * 0.5), { id: 2, rough: 1.4 }); for (let k = 0; k < 4; k++) { const a = d.in(0, TAU); q.crease(Math.cos(a) * 3, Math.sin(a) * 3, Math.cos(a) * 11, Math.sin(a) * 11, 0.8, -2, 1, hex('16150f'), 0.8); } mossy(q, 36, 0.4); return q; }

// --- warehouse ---
/** A bay of shelving 40 long, taller than a man, seen past its top shelf. */
function rack(kind: number) {
  const q = new Clay(44, 48), d = new Dice(1330 + kind);
  q.slab(0, 0, 21, 20, 0, 14, 0.6, dim(hex('14110d'), 1), { id: 9 });
  for (let i = 0; i < 4; i++) q.slab(0, -14.6 + i * 9.7, 20.6, 4.5, 26, 2, 0.5, wet(50 + i, hex('54432e')), { id: 1, rough: 0.4 });
  const box = (x: number, y: number, w: number, h: number, up: number) => { const c = mix(hex('6b5534'), hex('4f3f2a'), d.next()); q.slab(x, y, w, h, 28, up, 0.8, grain(c, Math.floor(x * 3 + y)), { id: 2 + Math.floor(d.next() * 4), rough: 0.6 }, d.in(-0.12, 0.12)); q.crease(x - w, y, x + w, y, 0.5, -0.8, undefined, hex('1c150e'), 0.7); };
  if (kind === 0) for (const [x, y, w, h, up] of [[-12, -9, 7, 8, 9], [3, -11, 6, 6, 6], [14, -7, 4.4, 9, 11], [-10, 9, 8.6, 7, 7], [9, 8, 8, 8.6, 10]] as const) box(x, y, w, h, up);
  else if (kind === 1) { for (const [x, y] of [[-10.4, -9], [10, -9.6], [-10, 9], [10.6, 8.4]]) q.slab(x, y, 9.4, 7.8, 27, 8, 6, (px, py, t) => dim(mix(hex('6b6048'), hex('41392a'), smooth(0.4, 0.7, fbm(px * 0.12 + x, py * 0.12))), 0.62 + ((Math.floor(px * 2.4) + Math.floor(py * 2.4)) & 1) * 0.07 + t.dome * 0.2), { id: 3, rough: 2 }, d.in(-0.15, 0.15)); q.slab(0, 0, 9, 6.6, 34, 7, 5, (px, py, t) => dim(hex('6b6048'), 0.6 + fbm(px * 0.2, py * 0.2) * 0.3 + t.dome * 0.2), { id: 4, rough: 2 }, 0.4); }
  else {
    // Jars and tins, most of them down.
    for (let k = 0; k < 13; k++) { const x = -17 + (k % 5) * 8.4 + d.in(-1, 1), y = -13 + Math.floor(k / 5) * 12 + d.in(-1.6, 1.6), c = [hex('39483a'), hex('4d3422'), hex('5a5a52')][k % 3]; if (k % 4 === 3) { q.limb(x - 3, y, 2.6, 28, x + 4, y + 2, 2.6, 28, (px, py, t) => dim(c, 0.6 + t.dome * 0.6), { id: 5, gloss: 0.8 }); continue; } q.blob(x, y, 3.4, 3.4, 28, 7, (px, py, t) => dim(c, 0.55 + t.dome * 0.6), { id: 5, gloss: 0.8 }); q.blob(x, y, 2.5, 2.5, 34.6, 1, dull, { id: 6, gloss: 0.6 }); }
    box(11, 11, 8, 6.4, 7);
  }
  for (const x of [-20, 20]) for (const y of [-18.6, 18.6]) { q.slab(x, y, 1.9, 1.9, 0, 40, 0.5, wet(57, hex('5e4c34')), { id: 8 }); }
  q.paint((x, y, c) => mix(c, hex('8a8472'), smooth(0.62, 0.8, fbm(x * 0.14 + kind * 5, y * 0.14)) * 0.3));
  return q;
}
/** A two-wheeled hand truck, dropped on its back. */
function handTruck() { const q = new Clay(74, 34); for (const s of [-1, 1]) { q.limb(-26, s * 7, 1.7, 3, 26, s * 9, 1.7, 3, wet(60, hex('5a4329')), { id: 1 }); q.limb(26, s * 9, 1.8, 4, 33, s * 10, 1.6, 5, black, { gloss: 0.4 }); q.slab(-22, s * 13, 6, 1.8, 0, 9, 1, black, { id: 2, gloss: 0.4 }); } for (const x of [-16, -3, 10]) q.slab(x, 0, 1.7, 8.6, 3, 2, 0.5, wet(61, hex('5a4329')), { id: 3 }); q.slab(-27.6, 0, 1.6, 10, 2, 6, 0.6, dull, { gloss: 0.6 }); q.limb(-22, -13, 1.2, 5, -22, 13, 1.2, 5, steel, { gloss: 0.6 }); return q; }

// --- lock ---
/** A beam engine for the pumps: a cylinder, a rocking beam and a great spoked wheel. Fills 120 by 64. */
function pump() {
  const q = new Clay(132, 74), d = new Dice(1341), green = painted(151, hex('2c4038'));
  q.slab(0, 0, 60, 31, 0, 6, 1.4, (x, y) => dim(hex('55534c'), 0.55 + fbm(x * 0.2, y * 0.2) * 0.6), { id: 1, rough: 1.2 });
  for (const x of [-54, -18, 18, 54]) for (const y of [-26, 26]) rivet(q, x, y, 6, 1.8);
  // The wheel stands on edge in its pit, so from above it is a long rim.
  q.slab(28, 13, 30, 9, 5.8, 0.4, 0.4, DARK, { id: 9 }); q.slab(28, 13, 29, 4.4, 6, 30, 4, (x, y, t) => dim(mix(hex('3a3f41'), RUST, smooth(0.45, 0.62, fbm(x * 0.12, y * 0.3))), 0.55 + t.dome * 0.55), { id: 2, gloss: 0.45 }); q.crease(0, 13, 57, 13, 1.1, -2.6, 2, hex('0d0c0b'));
  q.limb(28, -14, 2.6, 22, 28, 26, 2.6, 22, steel, { id: 3, gloss: 0.6 }); for (const y of [2, 24]) q.slab(28, y, 6, 3, 6, 19, 1, green, { id: 4, gloss: 0.3 });
  // Cylinder and valve chest.
  q.blob(-38, -6, 17, 17, 6, 22, green, { id: 5, gloss: 0.35 }); q.blob(-38, -6, 13, 13, 26, 4, dull, { id: 6, gloss: 0.5 }); for (let k = 0; k < 10; k++) { const a = k * TAU / 10; rivet(q, -38 + Math.cos(a) * 14.6, -6 + Math.sin(a) * 14.6, 23, 1.3); } q.blob(-38, -6, 3, 3, 30, 6, steel, { gloss: 0.8 });
  q.slab(-38, 19, 12, 6, 6, 18, 1.4, green, { id: 5, gloss: 0.3 });
  q.limb(-40, -6, 4.4, 36, 30, -14, 3.4, 36, (x, y, t) => dim(mix(hex('5c1f18'), RUST, smooth(0.45, 0.65, fbm(x * 0.1, y * 0.3))), 0.6 + t.dome * 0.5), { id: 7, gloss: 0.4 }); q.slab(-6, -10, 5, 12, 6, 32, 1, dull, { id: 8, gloss: 0.4 }); q.blob(-6, -10, 4, 4, 38, 4, steel, { gloss: 0.7 }); q.blob(29, -14, 4.6, 4.6, 34, 5, dull, { gloss: 0.6 });
  q.path([[-38, 25, 3.6, 8], [-60, 27, 3.6, 7]], black, { gloss: 0.4 }); q.path([[-22, 22, 2.4, 12], [-8, 24, 2.4, 9], [-4, 32, 2.4, 6]], hex('5a4322'), { gloss: 0.5 });
  for (let k = 0; k < 5; k++) { const x = d.in(-50, 50), y = d.in(-26, 26); q.all((i, px, py) => { const r = Math.hypot(px - x, (py - y) * 1.3); if (q.id[i] === 1 && r < 7 + noise(px, py) * 3) { for (let e = 0; e < 3; e++) q.rgb[i * 3 + e] *= 0.45; q.gloss[i] = 0.9; } }); }
  return q;
}
/** Cut stone at the head of the lock, with the winding gear for its sluice. Fills 120 by 60. */
function abutment() {
  const q = new Clay(130, 70), d = new Dice(1351), c = (k: number): Fill => (x, y) => dim(mix(hex('626058'), hex('4b4a45'), k), 0.55 + fbm(x * 0.25, y * 0.25) * 0.65);
  for (const [x, y, w, h] of [[-40, -15, 19.4, 14.4], [0, -15, 19.4, 14.4], [40, -15, 19.4, 14.4], [-50, 15, 9.4, 14.4], [-20, 15, 19.4, 14.4], [20, 15, 19.4, 14.4], [50, 15, 9.4, 14.4]]) q.slab(x, y, w, h, 0, 26 + d.in(-1.4, 1.4), 2.4, c(d.next()), { id: 1, rough: 1.8 });
  q.blob(0, 0, 15, 15, 24, 5, black, { id: 2, gloss: 0.4 }); for (let k = 0; k < 22; k++) { const a = k * TAU / 22; q.slab(Math.cos(a) * 15.4, Math.sin(a) * 15.4, 1.8, 1.3, 24, 5, 0.5, dull, { gloss: 0.6 }, a); } q.blob(0, 0, 6, 6, 28, 8, dull, { id: 3, gloss: 0.5 }); q.limb(-22, 7, 1.8, 37, 22, -7, 1.8, 37, wet(66, hex('5e4c34')), { id: 4 }); q.blob(0, 0, 2.6, 2.6, 38, 2.4, steel, { gloss: 0.7 });
  for (const s of [-1, 1]) { q.blob(s * 48, -13, 5.6, 5.6, 24, 12, black, { id: 5, gloss: 0.4 }); q.blob(s * 48, -13, 6.4, 6.4, 35, 3, dull, { id: 5, gloss: 0.5 }); }
  mossy(q, 41, 0.36);
  return q;
}
/** The top edge of a lock wall. The water is toward -y. Repeats every 56. */
function coping() { const q = new Clay(60, 26), d = new Dice(1361); for (const [x, w] of [[-15, 14.4], [15, 14.6]] as const) q.slab(x, 1, w, 9.6, 0, 9 + d.in(-1, 1), 1.8, (px, py) => dim(hex('5a5850'), 0.55 + fbm(px * 0.3 + x, py * 0.3) * 0.65), { id: 1, rough: 1.4 }); for (let k = 0; k < 26; k++) { const x = d.in(-29, 29); q.limb(x, -8, 0.7, 3, x + d.in(-2, 2), -11.6, 0.2, 0.5, dim(hex('3f4a28'), d.in(0.5, 1.1))); } mossy(q, 43, 0.34); return q; }
/** A lock gate leaf from above: planked, iron-strapped, water weeping through it. Fills 60 by 14. */
function lockLeaf() { const q = new Clay(70, 26), d = new Dice(1365); q.slab(0, 0, 32, 7, 0, 22, 1.4, wet(71, hex('453a2b')), { id: 1, rough: 1 }); q.slab(0, 0, 32, 3, 22, 4, 0.8, wet(72, hex('5a4c38')), { id: 2, rough: 0.6 }); for (const x of [-26, -9, 9, 26]) { q.slab(x, 0, 2.2, 7.6, 20, 7, 0.6, dull, { id: 3, gloss: 0.4 }); rivet(q, x, -5, 26, 1); rivet(q, x, 5, 26, 1); } for (let k = 0; k < 24; k++) { const x = d.in(-30, 30), s = d.next() < 0.5 ? -1 : 1; q.limb(x, s * 6, 0.7, 6, x, s * d.in(8, 12), 0.2, 0.5, dim(hex('3f4a28'), d.in(0.6, 1.1))); } return q; }
/** The long arm that swings a lock gate. */
function balance() { const q = new Clay(168, 24); q.limb(-80, 0, 6, 10, 80, 0, 8.6, 10, wet(74, hex('5c4f3a')), { id: 1, rough: 1, round: 0.6 }); q.paint((x, y, c) => x > 58 ? mix(c, hex('8d8873'), 0.75 - smooth(0.45, 0.62, fbm(x * 0.2, y * 0.3)) * 0.6) : undefined); for (const x of [-72, -30, 40]) { q.slab(x, 0, 2.4, 8.6, 12, 4.4, 0.6, dull, { id: 2, gloss: 0.4 }); rivet(q, x, 0, 16.4, 1.4); } for (let k = 0; k < 3; k++) q.crease(-50 + k * 34, -2 + k * 2, -26 + k * 34, -1 + k, 0.6, -1.6, 1, hex('110d09'), 0.85); return q; }

// --- boatyard ---
/** The head of a hull rib where it stands up from the keel, chalked and clamped. Inboard is +y. */
function ribHead() { const q = new Clay(30, 34), d = new Dice(1371); q.slab(0, 0, 8.6, 10.4, 0, 40, 1.6, wet(80, hex('75603f')), { id: 1, rough: 0.8 }); q.slab(0, 0, 8, 9.6, 39, 1.6, 0.6, (x, y) => { const r = Math.hypot(x + 5, y - 22); return dim(mix(hex('87704a'), hex('58452c'), 0.5 + 0.5 * Math.sin(r * 2.1)), 0.75 + noise(x * 2, y * 2) * 0.25); }, { id: 2 }); q.slab(0, -11.4, 9.6, 2, 10, 24, 0.8, wet(81, hex('5b4a33')), { id: 3 }); for (const x of [-4, 4]) rivet(q, x, -11.4, 33, 1.1); q.crease(-2, -8, 3, 8, 0.6, -2, 2, hex('17100a')); for (let k = 0; k < 3; k++) q.crease(d.in(-6, 6), -5, d.in(-6, 6), 5, 0.4, 0, 2, hex('b9b4a4'), 0.6); return q; }
/** A floor timber lying across the keel. Repeats along. */
function floorTimber() { const q = new Clay(54, 18); q.slab(0, 0, 26.6, 5.4, 0, 5, 1.2, wet(84, hex('75603f')), { id: 1, rough: 0.7 }); for (const x of [-18, 18]) { q.blob(x, 0, 1.6, 1.6, 4.8, 1.2, dull, { gloss: 0.6 }); q.paint((px, py, c) => mix(c, RUST, 0.6 * (1 - smooth(0.6, 3.4, Math.hypot((px - x) / 1.6, py))))); } q.crease(-14, 1, 12, 0.4, 0.5, -1.4, 1, hex('17100a'), 0.8); return q; }
/** Planking hung on the ribs, two strakes deep. Repeats along. Outside is -y. */
function strake() { const q = new Clay(94, 18); for (const [y, z] of [[-3.4, 0], [2.4, 3]] as const) q.slab(0, y, 46.4, 3.9, z, 4, 0.9, wet(86 + z, hex('6f5a3b')), { id: 1 + z, rough: 0.6 }); for (const x of [-40, 0, 40]) for (const y of [-3.4, 2.4]) rivet(q, x, y, y > 0 ? 6.8 : 3.8, 0.9); q.paint((x, y, c) => mix(c, hex('151210'), smooth(0.55, 0.64, fbm(x * 0.05 + 2, y * 0.2)) * 0.8)); return q; }
/** A workboat turned keel up on the slip. Fills 200 by 60; `seed` says what became of it. */
function skiff(seed: number) {
  const q = new Clay(212, 70), d = new Dice(1380 + seed), c = [hex('5e6a62'), hex('5a2f22'), hex('4b4a3c')][seed % 3];
  q.all((i, x, y) => {
    const u = x / 100; if (Math.abs(u) > 1) return; const stern = u < 0, w = 29.6 * (stern ? 1 - 0.34 * (-u) ** 2.6 : Math.pow(Math.max(0, 1 - u ** 2.5), 0.62)); if (w < 1) return; const v = Math.abs(y) / w; if (v > 1) return;
    const run = v * 6.2, k = run % 1, lap = Math.floor(run), z = 4 + 27 * Math.pow(1 - v * v, 0.62) * (1 - 0.35 * Math.abs(u) ** 3) + (k < 0.16 ? -1.6 : (1 - k) * 1.2);
    const bare = smooth(0.46, 0.6, fbm(x * 0.05 + seed * 8, y * 0.14 + lap)); q.z[i] = z; q.id[i] = 1;
    q.rgb.set(dim(mix(c, grain(hex('62543f'), lap + seed * 9)(x, y, { along: 0, across: 0, dome: 0.5 }), bare), (k < 0.16 ? 0.4 : 0.8) + noise(x * 0.6, y * 2) * 0.25), i * 3); q.gloss[i] = 0.16;
  });
  q.limb(-97, 0, 3, 28, 80, 0, 3, 30, wet(90 + seed, hex('5b4a33')), { id: 2, rough: 0.6 }); q.limb(80, 0, 3, 30, 100, 0, 1.6, 8, wet(90, hex('5b4a33')), { id: 2 });
  if (seed === 1) { q.all((i, x, y) => { const r = Math.hypot((x - 26) / 24, (y + 13) / 10) + (fbm(x * 0.25, y * 0.25) - 0.5) * 0.9; if (q.z[i] < 0 || r > 1) return; if (r > 0.86) { q.rgb.set(dim(hex('8f7650'), 0.9), i * 3); return; } q.z[i] = 3; q.rgb.set(dim(DARK, 1), i * 3); q.gloss[i] = 0; }); for (let k = 0; k < 4; k++) q.limb(10 + k * 11, -4, 1.6, 6, 8 + k * 11, -24, 1.4, 6, wet(93, hex('4d3f2b')), { id: 3 }); }
  if (seed !== 1) for (let k = 0; k < 3; k++) { const x = -60 + k * 44, y = d.in(-16, 16); q.slab(x, y, d.in(5, 9), d.in(3.4, 5), 20 + (1 - Math.abs(y) / 30) * 10, 2, 0.6, (px, py) => dim(hex('6b6f6c'), 0.6 + noise(px, py) * 0.4), { gloss: 0.4 }, d.in(-0.1, 0.1)); }
  mossy(q, 50 + seed, 0.24);
  return q;
}
/** A pair of oars, laid by. */
function oars() { const q = new Clay(150, 26); for (const [y, a] of [[-5, 0.05], [5, -0.04]] as const) { const e = Math.sin(a) * 66; q.limb(-68, y - e, 1.6, 0.6, 44, y + e * 0.6, 1.9, 0.6, wet(95, hex('6d5a3c')), { id: 1 }); q.slab(56, y + e * 0.85, 16, 4.6, 0.4, 2, 1.4, wet(96, hex('6d5a3c')), { id: 2 }, a); } return q; }
/** An iron pot of tar over dead coals, spilled. */
function tarPot() { const q = new Clay(54, 46); q.all((i, x, y) => { const r = Math.hypot((x + 4) / 22, (y - 2) / 17) + (fbm(x * 0.12, y * 0.12) - 0.5) * 0.8; if (r < 0.9) { q.z[i] = 0.9; q.rgb.set(dim(hex('0b0a0a'), 1 + noise(x, y) * 0.3), i * 3); q.gloss[i] = 1; } }); q.blob(6, -3, 11, 11, 0, 10, black, { id: 1, gloss: 0.4 }); q.blob(6, -3, 9, 9, 9.4, 0.5, hex('0a0909'), { id: 2, gloss: 1 }); q.path([[-4, -5, 0.8, 10], [-14, -9, 0.8, 6], [-16, 2, 0.8, 2]], steel, { gloss: 0.6 }); return q; }

// --- chapel ---
/** One flagstone run, the size of a floorboard, worn into a dip. */
function flag(seed: number) { const q = new Clay(74, 14), d = new Dice(1400 + seed); for (let x = -36; x < 35;) { const w = Math.min(36 - x, d.in(14, 26)), c = mix(hex('56554e'), hex('444340'), d.next()); q.slab(x + w / 2, 0, w / 2 - 0.5, 6.1, 0.4, 1.8, 0.9, (px, py) => dim(c, 0.6 + fbm(px * 0.22 + seed * 5, py * 0.3) * 0.65), { id: 1, rough: 0.8 }); x += w; } if (seed) { const x = d.in(-20, 10); q.crease(x, -6, x + d.in(5, 12), 6, 0.5, -1.4, 1, hex('121210'), 0.85); } mossy(q, 60 + seed, 0.22); return q; }
/** A pew, its back along -y. Fills 68 by 24. */
function pew(seed: number) { const q = new Clay(78, 34); q.slab(0, 3, 33, 7.6, 6, 4, 1, wet(100 + seed, hex('4c321f')), { id: 1, rough: 0.4 }); q.slab(0, -8.6, 34, 2.2, 0, 24, 0.8, wet(103 + seed, hex('593c25')), { id: 2 }); for (const s of [-1, 1]) q.slab(s * 33.4, 0, 1.9, 11.4, 0, 17, 1.2, wet(105, hex('593c25')), { id: 3 }); if (seed) { q.slab(-12, 4, 4, 3, 10, 1.4, 0.5, hex('4a1714'), { id: 4 }, 0.3); q.slab(-12, 4, 3.4, 2.5, 11.2, 0.4, 0.3, hex('8d8468'), { id: 4 }, 0.3); } else soak(q, 15, 4, 8, 0.85, 3); return q; }
/** A headstone from above, leaning, with what is cut on its face just showing toward +y. Fills 28 by 14. */
function grave(seed: number) {
  const q = new Clay(44, 34), d = new Dice(1410 + seed), stone: Fill = (x, y, t) => dim(mix(hex('66645c'), hex('4a4a46'), fbm(x * 0.2 + seed * 5, y * 0.2)), 0.62 + noise(x, y) * 0.3 + t.dome * 0.12);
  if (seed === 2) { q.slab(0, 0, 3.4, 6, 0, 26, 1, stone, { id: 1, rough: 1 }); q.slab(0, -1, 14, 3.4, 14, 14, 1.4, stone, { id: 1, rough: 1 }); q.slab(0, 6, 3.4, 4, 0, 12, 1, stone, { id: 2 }); }
  else { q.all((i, x, y) => { const u = Math.abs(x) / (13.6 - (seed ? 0 : 1.2)), v = (y + 6.4) / 13; if (u > 1 || v < 0 || v > 1) return; const top = seed ? 24 : 26 - u * u * 7; q.z[i] = v < 0.38 ? top : top * (1 - (v - 0.38) * 1.35); q.rgb.set(dim(stone(x, y, { along: 0, across: 0, dome: 0.5 }), v < 0.38 ? 1.1 : 0.72), i * 3); q.id[i] = v < 0.38 ? 1 : 2; if (v > 0.5 && Math.abs(v * 13 % 2.2) < 0.7 && u < 0.7 && noise(x * 1.6, Math.floor(v * 6)) > 0.4) { q.z[i] -= 1.4; q.rgb.set(hex('1d1c19'), i * 3); } }); q.shape((x, y, z) => z + (fbm(x * 0.5, y * 0.5) - 0.5) * 1.6); if (seed === 1) q.all((i, x, y) => { if (q.z[i] >= 0 && x > 6 + Math.sin(y) * 1.6 + noise(y, 2) * 3) q.z[i] = Math.min(q.z[i], 6); }); }
  for (let k = 0; k < 26; k++) { const x = d.in(-17, 17), y = d.in(4, 11), a = d.in(0, TAU); q.limb(x, y, 0.5, 1, x + Math.cos(a) * 3, y + Math.sin(a) * 3, 0.15, 5, dim(hex('4b4c2a'), d.in(0.5, 1.1))); }
  mossy(q, 70 + seed, 0.4);
  return q;
}
/** The ground over a grave, sunk or thrown open by the wet. */
function mound(open: boolean) {
  const q = new Clay(46, 84), d = new Dice(1421);
  q.all((i, x, y) => { const m = Math.max(Math.abs(x) / 17, Math.abs(y) / 36) + (fbm(x * 0.1 + 3, y * 0.1) - 0.5) * 0.36; if (m > 1.08) return; const rim = smooth(0.62, 0.8, m), n = fbm(x * 0.25, y * 0.25);
    q.z[i] = open ? (m < 0.72 ? 0.2 : 4 * (1 - Math.abs(m - 0.88) / 0.22) + n * 2) : 3.4 * smooth(1.08, 0.6, m) + n * 2; q.rgb.set(dim(open && m < 0.78 ? mix(hex('050505'), hex('1d150e'), rim) : mix(hex('2f2519'), hex('43352a'), n), 0.95), i * 3); q.gloss[i] = open && m < 0.7 ? 0.5 : 0.12; });
  if (open) for (let k = 0; k < 4; k++) q.slab(-8 + k * 5.2, d.in(-3, 3), 2.2, d.in(16, 26), 0.6, 1.4, 0.5, dim(hex('3a2c1d'), 0.6), { id: 2 }, d.in(-0.08, 0.08));
  for (let k = 0; k < 40; k++) { const s = d.next() < 0.5 ? -1 : 1, x = s * d.in(11, 18), y = d.in(-36, 36), a = d.in(0, TAU); q.limb(x, y, 0.5, 1.4, x + Math.cos(a) * 4, y + Math.sin(a) * 4, 0.15, 4, dim(hex('4b4c2a'), d.in(0.5, 1.1))); }
  return q;
}
/** A strip of aisle carpet, gone to threads. Repeats every 80. */
function aisle() { const q = new Clay(84, 40), d = new Dice(1431); q.all((i, x, y) => { const e = Math.abs(y) - 15.4 - noise(x * 0.5, y > 0 ? 3 : 8) * 2.4; if (e > 0 || fbm(x * 0.09 + 5, y * 0.1) > 0.66) return; const band = Math.abs(Math.abs(y) - 11.6) < 1.1; q.z[i] = 1 + noise(x * 0.3, y * 0.3) * 1.2; q.rgb.set(dim(band ? hex('7a6a3e') : mix(hex('4a1c1a'), hex('2f1a17'), smooth(0.4, 0.7, fbm(x * 0.07, y * 0.14))), 0.7 + noise(x * 2, y * 2) * 0.35), i * 3); }); for (let k = 0; k < 24; k++) { const x = d.in(-40, 40), s = d.next() < 0.5 ? -1 : 1; q.limb(x, s * 15, 0.4, 0.8, x + d.in(-2, 2), s * d.in(16, 19), 0.2, 0.4, hex('4a1c1a')); } return q; }
/** The bell in its frame, hung over the tower room. */
function bell() {
  const q = new Clay(110, 70), wood = wet(110, hex('5a4730'));
  for (const s of [-1, 1]) q.slab(0, s * 25, 53, 4.4, 0, 9, 1, wood, { id: 1, rough: 0.8 }); for (const s of [-1, 1]) q.slab(s * 40, 0, 4, 30, 2, 9, 1, (x, y, t) => wood(y, x, t), { id: 2, rough: 0.8 });
  const bronze: Fill = (x, y, t) => dim(mix(hex('6d5a30'), hex('3f5a4a'), smooth(0.4, 0.62, fbm(x * 0.12 + 2, y * 0.12))), 0.5 + t.dome * 0.5 + noise(x, y) * 0.1);
  q.blob(0, 0, 23, 23, 0, 12, bronze, { id: 3, gloss: 0.5 }); q.blob(0, 0, 16, 16, 9, 12, bronze, { id: 4, gloss: 0.6 }); q.blob(0, 0, 7, 7, 20, 5, bronze, { id: 5, gloss: 0.6 }); q.limb(0, -28, 3.4, 22, 0, 28, 3.4, 22, black, { id: 6, gloss: 0.4 }); for (const s of [-1, 1]) rivet(q, 0, s * 25, 25, 2);
  line(q, [[8, 20, 20], [15, 26, 12], [20, 33, 4]], 1.2);
  return q;
}

// --- drying yard, street, boom ---
/** Boards stacked to dry on cross sticks, under tin held down with stones. Fills 116 by 48. */
function stack(seed: number) {
  const q = new Clay(128, 62), d = new Dice(1440 + seed);
  q.slab(0, 0, 55, 22, 0, 10, 1, hex('17120c'), { id: 9 }); for (const x of [-46, -16, 16, 46]) q.slab(x, 0, 2.6, 25.4, 12, 10, 0.6, wet(120, hex('4f402b')), { id: 1 });
  for (let i = 0; i < 6; i++) q.slab(d.in(-2.6, 2.6), -19 + i * 7.6, 56 + d.in(-2.4, 1), 3.5, 21, 7, 0.6, wet(121 + i, mix(hex('8a7147'), hex('6b583b'), d.next())), { id: 2 + (i % 2), rough: 0.5 }, d.in(-0.01, 0.01));
  if (seed < 2) for (const [x, w] of seed ? [[-22, 31]] : [[-26, 28], [25, 29]]) q.all((i, px, py) => { const a = seed ? 0.05 : 0, u = px - x + py * a, v = py - px * a; if (Math.abs(u) > w || Math.abs(v) > 24.4) return; q.z[i] = 31 + Math.sin(v * 1.15) * 1.3; q.rgb.set(dim(mix(hex('5a605f'), RUST, smooth(0.44, 0.62, fbm(px * 0.07 + x, py * 0.1))), 0.7 + 0.16 * Math.sin(v * 1.15 + 1) + noise(px, py) * 0.15), i * 3); q.gloss[i] = 0.35; q.id[i] = 5; });
  for (let k = 0; k < 4; k++) q.blob(-38 + k * 24 + d.in(-4, 4), d.in(-14, 14), d.in(3.4, 5), d.in(3, 4), 28, 7, (x, y, t) => dim(hex('5a5852'), 0.55 + noise(x, y) * 0.3 + t.dome * 0.25), { id: 6, rough: 1 });
  mossy(q, 80 + seed, 0.2);
  return q;
}
/** Heavy chain, repeats every 40. */
function chain() { const q = new Clay(44, 10); for (let k = 0; k < 9; k++) { const x = -20 + k * 5; if (k % 2) q.limb(x - 2.6, 0, 1.3, 1.6, x + 2.6, 0, 1.3, 1.6, (px, py, t) => dim(mix(hex('43484a'), RUST, 0.5), 0.6 + t.dome * 0.5), { gloss: 0.5, id: 2 }); else q.all((i, px, py) => { const r = Math.hypot((px - x) / 1.35, py); if (r > 1.5 && r < 3) { q.z[i] = 2.4; q.rgb.set(dim(mix(hex('4a4f51'), RUST, smooth(0.35, 0.65, noise(px * 0.4, py + k))), 0.95), i * 3); q.gloss[i] = 0.5; q.id[i] = 1; } }); } return q; }
/** What the river left behind: boards, a bottle, reeds, a drowned hat. */
function flotsam(seed: number) { const q = new Clay(84, 56), d = new Dice(1450 + seed); for (let k = 0; k < 60; k++) { const x = d.in(-34, 34), y = d.in(-18, 18) * (1 - (x / 44) ** 2), a = d.in(-0.6, 0.6), l = d.in(3, 9); q.limb(x - Math.cos(a) * l, y - Math.sin(a) * l, 0.6, 0.6, x + Math.cos(a) * l, y + Math.sin(a) * l, 0.3, 0.8, dim(k % 4 ? hex('6b6038') : hex('3f4526'), d.in(0.5, 1))); } for (let k = 0; k < 3; k++) q.slab(d.in(-24, 24), d.in(-10, 10), d.in(10, 18), d.in(2, 3.6), 1, 1.8, 0.6, wet(130 + k, hex('5d4f38')), { id: 2 + k, rough: 0.6 }, d.in(-0.7, 0.7)); if (seed) { q.blob(12, 6, 7.4, 6.4, 1, 1.4, hex('2d2a22'), { id: 6, rough: 0.6 }); q.blob(12, 6, 4, 3.4, 2, 3, hex('38342a'), { id: 7 }); } else q.limb(-12, 6, 2, 1.4, -3, 8, 1.4, 1.4, (x, y, t) => dim(hex('2f4a34'), 0.5 + t.dome * 0.8), { gloss: 1, id: 6 }); return q; }

const LIME = hex('6f6c5c'), BLUE = hex('3c4d56'), OXIDE = hex('55312a');
export const pieces: Record<string, Clay> = {
  brick0: brick(0), brick1: brick(1), brickPost: brickPost(), clapLime: clap(0, LIME), clapLime1: clap(1, LIME), clapBlue: clap(2, BLUE), clapRed: clap(4, OXIDE), clapPostLime: clapPost(LIME), clapPostBlue: clapPost(BLUE), clapPostRed: clapPost(OXIDE), fieldstone0: fieldstone(0), fieldstone1: fieldstone(1), stonePost: stonePost(),
  rack0: rack(0), rack1: rack(1), rack2: rack(2), handTruck: handTruck(), pump: pump(), abutment: abutment(), coping: coping(), lockLeaf: lockLeaf(), balance: balance(), ribHead: ribHead(), floorTimber: floorTimber(), strake: strake(), skiff0: skiff(0), skiff1: skiff(1), skiff2: skiff(2), oars: oars(), tarPot: tarPot(),
  flag0: flag(0), flag1: flag(1), flag2: flag(2), pew0: pew(0), pew1: pew(1), grave0: grave(0), grave1: grave(1), grave2: grave(2), mound: mound(false), openGrave: mound(true), aisle: aisle(), bell: bell(), stack0: stack(0), stack1: stack(1), stack2: stack(2), chain: chain(), flotsam0: flotsam(0), flotsam1: flotsam(1),
};
