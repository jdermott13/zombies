// The player and the infected, as parts seen from above. Forward is +x, and the right hand is +y.
import { Clay, Dice, clamp, dim, fbm, hex, mix, noise, smooth, type Fill, type Rgb } from './clay.ts';

const TAU = Math.PI * 2;
// --- materials ---
export const cloth = (c: Rgb, worn: Rgb, scale = 1): Fill => (x, y, t) => {
  const weave = ((Math.floor(x * 4) + Math.floor(y * 4)) & 1) * 0.05, k = fbm(x * 0.22 * scale + 9, y * 0.22 * scale), g = 0.82 + k * 0.36 + weave;
  return dim(mix(c, worn, smooth(0.52, 0.8, fbm(x * 0.5 + 3, y * 0.5 + 8)) * 0.55 + (1 - t.dome) * 0.1), g);
};
const FLESH = hex('6b1a16'), GORE = hex('3f0b0c'), FAT = hex('b98a5a'), BONE = hex('a3946c'), SKIN = hex('5b5f4a'), BRUISE = hex('4a3d4a');
const deadSkin: Fill = (x, y, t) => {
  // Wood grain runs through it.
  const g = Math.sin((x * 0.35 + fbm(x * 0.14, y * 0.5) * 9 + y * 0.9) * 2.4), k = fbm(x * 0.3 + 40, y * 0.3);
  let c = mix(SKIN, BRUISE, smooth(0.5, 0.78, k) * 0.75);
  c = mix(c, hex('4a4433'), smooth(0.72, 0.98, g) * 0.55);
  return dim(c, 0.86 + t.dome * 0.2);
};
export const meat: Fill = (x, y, t) => {
  const k = noise(x * 1.7, y * 1.7), s = Math.sin(x * 2.2 + y * 1.1 + fbm(x * 0.5, y * 0.5) * 6);
  return dim(mix(mix(GORE, FLESH, k), hex('9c3329'), smooth(0.5, 1, s) * 0.5 * t.dome), 0.85 + 0.35 * t.dome);
};
export const bone: Fill = (x, y, t) => dim(mix(hex('4a3420'), BONE, smooth(0.1, 0.75, t.dome)), 0.8 + noise(x * 2, y * 2) * 0.35);
export const leather = (c: Rgb): Fill => (x, y, t) => dim(mix(c, dim(c, 1.8), smooth(0.7, 1, t.dome) * 0.35), 0.8 + fbm(x * 0.7, y * 0.7) * 0.45);
const steel = (c: Rgb = hex('5c6268')): Fill => (x, y, t) => dim(mix(c, hex('6b4a30'), smooth(0.56, 0.8, fbm(x * 0.6 + 5, y * 1.2)) * 0.6), 0.75 + t.dome * 0.45);
const wood = (c: Rgb, along: 'x' | 'y' = 'x'): Fill => (x, y, t) => {
  const u = along === 'x' ? x : y, v = along === 'x' ? y : x, g = Math.sin(v * 3.6 + fbm(u * 0.08, v * 0.6) * 14);
  return dim(c, 0.72 + 0.16 * g + 0.3 * t.dome + noise(u * 0.4, v * 3) * 0.2);
};

/** A bracket fungus: ringed shelves, dark at the root and pale at the lip. */
export function shelf(q: Clay, x: number, y: number, r: number, a: number, z: number, d: Dice, dark = 0) {
  const squash = d.in(0.62, 0.85);
  q.blob(x, y, r, r * squash, z, r * 0.42, (px, py) => {
    const dx = px - x + Math.cos(a) * r * 0.7, dy = py - y + Math.sin(a) * r * 0.7, k = Math.hypot(dx, dy) / (r * 1.7), ring = Math.sin(k * 21 + noise(px, py) * 1.6);
    const c = mix(hex('3d220d'), hex('8f6722'), smooth(0.2, 0.75, k));
    return dim(mix(mix(c, hex('bba258'), smooth(0.82, 0.97, k)), hex('2c1b0e'), smooth(0.45, 1, ring) * 0.45 * (1 - smooth(0.85, 0.95, k))), 1 - dark);
  }, { gloss: 0.12, id: 9, rough: 0.5 }, a);
}
/** A clump of shelves crowding outward along a line. */
export function colony(q: Clay, pts: [number, number, number][], z: number, d: Dice) {
  for (const [x, y, r] of pts) for (let i = 0; i < 3; i++) { const a = d.in(0, TAU), o = r * 0.55 * i / 2; shelf(q, x + Math.cos(a) * o, y + Math.sin(a) * o, r * (1 - i * 0.24), a, z + i * 1.2, d, 0.24 - i * 0.12); }
}
export function threads(q: Clay, x: number, y: number, n: number, reach: number, z: number, d: Dice, fill: Fill = hex('8c3a2a'), gloss = 0.5) {
  for (let i = 0; i < n; i++) {
    let a = d.in(0, TAU), px = x, py = y, r = d.in(0.45, 0.85);
    for (let k = 0; k < 6; k++) { const l = reach / 6 * d.in(0.6, 1.3), nx = px + Math.cos(a) * l, ny = py + Math.sin(a) * l; const j = q.cols * Math.floor((py + q.h / 2) * 4) + Math.floor((px + q.w / 2) * 4), h = q.z[j]; if (!(h >= 0)) break; const to = q.z[q.cols * Math.floor((ny + q.h / 2) * 4) + Math.floor((nx + q.w / 2) * 4)]; if (!(to >= 0.8)) break; q.limb(px, py, r, h - 0.1, nx, ny, r * 0.8, h - 0.1, fill, { gloss, id: 8 }); px = nx; py = ny; r *= 0.82; a += d.in(-0.8, 0.8); }
  }
  void z;
}
/** Cloth creases that gather toward a point. */
function gather(q: Clay, x: number, y: number, n: number, from: number, to: number, spread: [number, number], id: number, dz: number, d: Dice) {
  for (let i = 0; i < n; i++) { const a = spread[0] + (spread[1] - spread[0]) * (i + d.in(0.1, 0.9)) / n, r1 = from * d.in(0.8, 1.3), r2 = to * d.in(0.6, 1.1); q.crease(x + Math.cos(a) * r1, y + Math.sin(a) * r1, x + Math.cos(a + d.in(-0.25, 0.25)) * r2, y + Math.sin(a + d.in(-0.25, 0.25)) * r2, d.in(0.5, 1), dz * d.in(0.6, 1.3) * (i % 2 ? 1 : -0.7), id); }
}

// --- the player ---
const COAT = hex('352f22'), COATWORN = hex('6e5b39'), PELT = hex('8f8263');
export function playerTorso() {
  const q = new Clay(52, 56), d = new Dice(4), coat = cloth(COAT, COATWORN);
  // Skirt of the coat, back, shoulders.
  q.blob(-5, 0, 12.5, 14.5, 0, 7, coat, { id: 1, rough: 1.2 });
  q.limb(-1.5, -11.5, 8.2, 2, -1.5, 11.5, 8.2, 2, coat, { id: 1, rough: 0.9 });
  q.blob(1.5, 0, 9.5, 13, 2, 8.5, coat, { id: 1, rough: 0.7 });
  gather(q, -2, -14, 6, 2, 10, [1.6, 4], 1, 1.1, d); gather(q, -2, 14, 6, 2, 10, [2.3, 4.7], 1, 1.1, d);
  for (let i = 0; i < 7; i++) q.crease(-16, -9 + i * 3 + d.in(-1, 1), -7, -7 + i * 2.4, 0.8, i % 2 ? 1.1 : -1, 1);
  q.crease(0, -19, -9, -15, 0.35, -0.7, 1, hex('241d14')); q.crease(0, 19, -9, 15, 0.35, -0.7, 1, hex('241d14'));
  q.crease(-3, 0, -17, 0, 0.35, -0.8, 1, hex('241d14'));
  // Shoulder yoke, a darker second skin of waxed canvas with stitching.
  q.paint((x, y, c, _z, id) => { if (id !== 1) return; const e = Math.abs(y) / 19, l = -4.5 - 2 * e * e; if (x > l) return mix(c, dim(hex('23261f'), 0.8 + fbm(x * 0.5, y * 0.5) * 0.5), 0.62); if (x > l - 0.55) return dim(c, 0.45); if (x > l - 1.1 && Math.sin(y * 5) > 0) return hex('a08e62'); return; });
  // Bedroll and small pack, buckled down.
  q.slab(-12.5, 0, 6, 9.5, 5, 5.5, 3.2, leather(hex('3d3327')), { id: 2, rough: 0.8, gloss: 0.1 });
  q.crease(-12.5, -9, -12.5, 9, 0.4, -0.8, 2, hex('1b1510'));
  q.limb(-18, -10.5, 3.7, 6.5, -18, 10.5, 3.7, 6.5, (x, y, t) => { const s = Math.sin(y * 1.1 + x) * 0.08; return dim(mix(hex('3d4339'), hex('272b25'), fbm(x * 0.8, y * 0.3)), 0.95 + s + t.dome * 0.15); }, { id: 3, rough: 0.6 });
  for (const s of [-1, 1]) q.blob(-18, s * 11.4, 2.1, 3, 6.5, 2.7, (x, y) => { const r = Math.hypot(x + 18, (y - s * 11.4)); return dim(hex('474d3f'), Math.sin(r * 4.4) > 0 ? 1 : 0.55); }, { id: 3 });
  for (const s of [-1, 1]) { q.limb(-22, s * 5.2, 0.85, 10, -8, s * 5.2, 0.85, 10.6, leather(hex('46301b')), { id: 4, gloss: 0.3 }); q.slab(-9, s * 5.2, 1.3, 1.5, 11, 1, 0.4, hex('a99a6a'), { gloss: 0.9 }); }
  // Pack straps over the shoulders.
  for (const s of [-1, 1]) q.path([[-9, s * 7.5, 1.2, 9.3], [-3, s * 8.8, 1.2, 10.4], [4, s * 7.8, 1.2, 9.4], [9, s * 6.6, 1.1, 5]], leather(hex('3d2917')), { id: 4, gloss: 0.25 });
  // Shearling collar.
  for (let i = 0; i < 150; i++) { const a = d.in(0.5, TAU - 0.5), r = d.in(6.3, 9), x = -0.5 + Math.cos(a) * r * 0.86, y = Math.sin(a) * r; q.blob(x, y, d.in(0.9, 1.7), d.in(0.9, 1.7), 9.8 + d.in(0, 1), 1.6, dim(mix(PELT, hex('6f6248'), d.next() * 0.7), d.in(0.75, 1.1)), { id: 5 }); }
  // The red root, running from under the collar down the right sleeve.
  q.path([[3, 6, 0.7, 11.5], [0.5, 10.5, 0.75, 10.9], [2, 14, 0.8, 10.2], [0.5, 17.5, 0.7, 8.2]], hex('5c1715'), { gloss: 0.8, id: 8 });
  q.path([[0.5, 10.5, 0.4, 10.8], [-2.5, 13, 0.35, 10]], hex('5c1715'), { gloss: 0.8, id: 8 });
  return q;
}
export function playerHead() {
  const q = new Clay(26, 26), d = new Dice(11);
  // Face tipped forward under a knitted cap: only brow, nose and beard show.
  for (let i = 0; i < 60; i++) { const a = d.in(-1.25, 1.25), r = d.in(6.2, 9); q.limb(Math.cos(a) * 5.6, Math.sin(a) * 5.6, 0.8, 1, Math.cos(a) * r, Math.sin(a) * r * 0.86, 0.35, 0.4, dim(mix(hex('3a2a1c'), hex('6b563c'), d.next()), d.in(0.7, 1.1)), { id: 2 }); }
  q.blob(4.4, 0, 3.6, 4.9, 1.6, 2.4, (x, y) => dim(hex('a47a5c'), 0.8 + fbm(x, y) * 0.35), { id: 3 });
  q.limb(5.8, 0, 1.2, 3.2, 8.3, 0, 0.9, 2.8, hex('b0835f'), { id: 3, gloss: 0.1 });
  const knit: Fill = (x, y, t) => { const a = Math.atan2(y, x + 0.8), r = Math.hypot(x + 0.8, y), rib = Math.abs(Math.sin(a * 7)), row = Math.sin(r * 6.5 + (Math.floor(a * 30 / Math.PI) & 1) * 2); return dim(mix(hex('1d2723'), hex('5f6d5c'), rib * 0.5 + row * 0.14), 0.66 + t.dome * 0.25 + (noise(x * 3, y * 3) - 0.5) * 0.25); };
  q.blob(-0.8, 0, 7.7, 7.2, 1, 8.2, knit, { id: 1 });
  // Rolled brim and ribs that stand up.
  q.shape((x, y, z, id) => id === 1 ? z + Math.abs(Math.sin(Math.atan2(y, x + 0.8) * 7)) * 0.5 * smooth(0.5, 3, Math.hypot(x + 0.8, y)) : z);
  for (let i = 0; i < 40; i++) { const a = i / 40 * TAU; q.limb(-0.8 + Math.cos(a) * 6.9, Math.sin(a) * 6.5, 1.2, 2.6, -0.8 + Math.cos(a + 0.12) * 6.9, Math.sin(a + 0.12) * 6.5, 1.2, 2.6, dim(hex('4b584d'), i % 4 < 2 ? 1.05 : 0.55), { id: 4 }); }
  q.blob(-0.8, 0, 1.3, 1.3, 8.6, 1.1, hex('56645a'), { id: 4, rough: 0.8, grain: 2 });
  // A tear, stitched.
  q.crease(-4, -3.5, 0, -4.6, 0.35, -0.6, 1, hex('161a17')); for (let i = 0; i < 4; i++) q.limb(-3.7 + i * 1.1, -2.9 - i * 0.3, 0.22, 7.4, -3.4 + i * 1.1, -4.7 - i * 0.2, 0.22, 6.6, hex('b8a878'));
  return q;
}
/** A whole arm, straight: shoulder at -21, elbow about -4, palm at 14. The game bends it. */
export function playerArm() {
  const q = new Clay(58, 16), d = new Dice(6), coat = cloth(COAT, COATWORN), glove = leather(hex('4a3420'));
  q.path([[-23, 0, 5.6, 1], [-12, 0, 5, 1], [-3, 0.1, 4.8, 1], [7.5, 0, 3.7, 1.2]], coat, { id: 1, rough: 0.6 });
  // Long folds, pulled a little slantwise where the elbow bends. Never rings.
  for (const [y, dz] of [[2.2, 0.5], [-1.8, -0.6]] as const) q.crease(-21, y, 5, y * 0.6, 0.8, dz, 1);
  q.crease(-7, -4, -2.5, 0.5, 0.7, -0.6, 1); q.crease(-1.5, -3.6, -5, 0.8, 0.6, 0.4, 1);
  q.limb(7.8, -3, 1, 2.1, 7.8, 3, 1, 2.1, dim(COATWORN, 0.62), { id: 1 });
  // A closed hand: the back of the glove, with the fingers curling under.
  q.blob(12.6, 0, 4.7, 3.7, 1.2, 3.4, glove, { id: 3, gloss: 0.2 });
  for (let i = 0; i < 4; i++) q.limb(14.4, -2.5 + i * 1.65, 1, 2.8, 17.2 - Math.abs(i - 1.3) * 0.5, -2.2 + i * 1.45, 0.95, 1.5, glove, { id: 3, gloss: 0.2 });
  q.limb(11, -2.8, 1.2, 2, 15.6, -3.9, 1, 1.6, glove, { id: 3, gloss: 0.2 });
  for (let i = 0; i < 4; i++) q.blob(14.5, -2.4 + i * 1.6, 0.75, 0.65, 3.9, 0.5, hex('6d5233'), { id: 3 });
  q.path([[-22, 0.8, 0.6, 6.2], [-15, -1.3, 0.65, 6], [-8, 1, 0.65, 5.9], [-1, -0.8, 0.6, 5.8], [6, 0.7, 0.5, 5]], hex('5c1715'), { gloss: 0.8, id: 8 });
  return q;
}
/** Fingers closed over a handle, drawn on top of whatever is held. */
export function fist() {
  const q = new Clay(12, 12), glove = leather(hex('4a3420'));
  for (let i = 0; i < 4; i++) q.path([[-2.7 + i * 1.7, 2.6, 0.95, 0.6], [-2.6 + i * 1.7, 0, 1, 1.6], [-2.6 + i * 1.7, -2.4, 0.9, 0.8]], glove, { id: 1, gloss: 0.2 });
  return q;
}
/** A bare foot under a trouser hem, toes at +x. */
export function barefoot(w: Wear, seed: number) {
  const q = new Clay(30, 14), d = new Dice(seed);
  q.path([[-3, 0, 3, 0.4], [4, 0, 3, 0.2], [8, 0.3, 3.5, 0]], w.shoe, { id: 2, gloss: 0.12, rough: 0.4 });
  for (let i = 0; i < 5; i++) q.limb(9, -2.6 + i * 1.35, 1, 0.8, 12.6 - Math.abs(i - 1) * 0.6, -2.9 + i * 1.45, 0.75, 0.5, w.shoe, { id: 2 });
  q.limb(-11, 0, 4.7, 0.5, -3, 0, 4.1, 0.5, w.pants, { id: 1, rough: 0.8 });
  for (let i = 0; i < 12; i++) { const y = d.in(-4, 4); q.limb(-3.6, y, 0.8, 2.8, d.in(-1.5, 2.5), y + d.in(-1, 1), 0.2, 1.6, dim(w.c, d.in(0.7, 1.4)), { id: 1 }); }
  return q;
}
export function boot(pants: Rgb, c: Rgb, seed: number, torn = false) {
  const q = new Clay(30, 14), d = new Dice(seed);
  q.limb(-11, 0, 4.9, 0.5, -2.5, 0, 4.2, 0.5, cloth(pants, dim(pants, 1.7)), { id: 1, rough: 0.8 });
  for (const [y, dz] of [[2, 0.5], [-1.6, -0.7]] as const) q.crease(-14, y, -3, y * 0.7, 0.8, dz, 1);
  q.limb(-3, 0, 4.1, 0.2, 5.8, 0, 3.8, -0.4, leather(c), { id: 2, gloss: 0.25, rough: 0.4 });
  q.blob(7.5, 0, 4, 3.9, 0, 3.1, leather(dim(c, 1.15)), { id: 2, gloss: 0.35 });
  q.crease(5, -4, 5, 4, 0.4, -0.7, 2, dim(c, 0.35));
  for (let i = 0; i < 5; i++) q.limb(-2 + i * 1.4, -1.8, 0.33, 4, -1.2 + i * 1.4, 1.8, 0.33, 4, hex('8c7a55'), { id: 3 });
  if (torn) for (let i = 0; i < 12; i++) { const y = d.in(-4.4, 4.4); q.limb(-3.4, y, 0.7, 2.6, d.in(-2, 0.4), y + d.in(-1, 1), 0.2, 1.5, dim(pants, d.in(0.7, 1.4)), { id: 1 }); }
  q.paint((x, y, c2) => mix(c2, hex('4b3e2c'), smooth(0.5, 0.75, fbm(x * 0.4 + seed, y * 0.4)) * 0.55));
  return q;
}
export function rifle() {
  const q = new Clay(62, 14), stock = wood(hex('5c3419'));
  // Stock, wrist, receiver, barrel over tube, fore-end.
  q.path([[-28, 0.6, 2.9, 1], [-20, 0.3, 2.6, 1.2], [-13, 0, 1.6, 1.8], [-9, 0, 1.7, 2]], stock, { id: 1, gloss: 0.35 });
  q.slab(-29.3, 0.7, 1, 2.8, 1, 2.4, 0.5, hex('2a2624'), { gloss: 0.4 });
  q.slab(-4.5, 0, 6, 1.9, 1.5, 3, 0.8, (x, y, t) => dim(mix(hex('8a6d36'), hex('4a3a20'), smooth(0.4, 0.75, fbm(x * 0.7, y * 0.7))), 0.8 + t.dome * 0.4), { id: 2, gloss: 0.8 });
  q.crease(-8, 0.4, 0, 0.4, 0.25, -0.5, 2, hex('2b2212'));
  q.limb(1, 0, 1.6, 2.6, 29.5, 0, 1.4, 2.6, steel(hex('33383e')), { id: 3, gloss: 0.9 });
  q.path([[1.5, 0, 1.95, 1.1], [14, 0, 1.8, 1.1]], stock, { id: 1, gloss: 0.35 });
  q.limb(2, 0, 0.85, 3.2, 29.5, 0, 0.8, 3.1, steel(hex('43494f')), { id: 3, gloss: 1 });
  for (const x of [14.6, 24]) q.slab(x, 0, 0.8, 1.7, 2.4, 1.9, 0.4, hex('33373b'), { gloss: 0.7 });
  q.blob(28.6, 0, 0.7, 0.45, 4, 1, hex('b0a070'), { gloss: 1 }); q.slab(-11.2, 0, 1.1, 0.7, 3.6, 1.2, 0.4, hex('2c2f33'), { gloss: 0.8 });
  // Cloth wrapped round the wrist of the stock, and the first bud of growth by the action.
  for (let i = 0; i < 5; i++) q.limb(-16.5 + i * 0.95, -2.1, 0.6, 2.6, -16 + i * 0.95, 2.1, 0.6, 2.6, dim(hex('8a8068'), i % 2 ? 0.8 : 1.05), { id: 4 });
  q.path([[-8, 2, 0.6, 2.6], [-4, 1.7, 0.6, 3.6], [0.5, 2, 0.5, 2.8], [5, 1.4, 0.4, 2.9]], hex('8a231d'), { gloss: 0.8 });
  q.blob(-2, 2.2, 1.5, 1.2, 2.8, 1.5, hex('9c7a34'), { gloss: 0.5 }); q.blob(-3.6, 2.4, 1, 0.9, 2.6, 1.2, hex('c9ab5c'), { gloss: 0.5 });
  return q;
}
export function hatchet() {
  const q = new Clay(42, 20);
  q.path([[-19, 0, 1.55, 1], [-10, 0.5, 1.35, 1.1], [2, -0.2, 1.25, 1.2], [14, 0, 1.4, 1.2]], wood(hex('6a4524')), { id: 1, gloss: 0.3 });
  for (let i = 0; i < 6; i++) q.limb(-18 + i * 1.2, -1.6, 0.65, 1.5, -17.5 + i * 1.2, 1.7, 0.65, 1.5, dim(hex('5a4028'), i % 2 ? 0.75 : 1.1), { gloss: 0.2 });
  // Head: poll one side, flared bit the other, ground bright along the edge.
  q.each(8, -9, 20, 9, (i, x, y) => {
    const v = (y + 3.2) / 11, flare = 2.6 + 3.1 * smooth(0.35, 1, v) ** 1.4, u = (x - 14) / flare;
    if (v < 0 || v > 1 || Math.abs(u) > 1 || y > 7.2 - 1.7 * u * u) return;
    const edge = smooth(4, 6.3, y + 1.4 * u * u), z = 4.4 - 2.9 * smooth(0.25, 1, v) - Math.abs(u) ** 4 * 0.6;
    if (z < q.z[i]) return;
    const c = mix(dim(steel()(x, y, { along: 0, across: 0, dome: 0.5 }), 0.85), hex('c5ccd0'), edge * 0.9);
    q.z[i] = z; q.rgb.set(c, i * 3); q.gloss[i] = 0.55 + 0.45 * edge; q.id[i] = 2;
  });
  q.slab(14, -0.4, 1.7, 1.5, 3.6, 1.2, 0.5, wood(hex('6d4826')), { id: 1 });
  q.paint((x, y, c, _z, id) => id === 2 && fbm(x * 0.55 + 2, y * 0.55) > 0.56 ? mix(c, hex('4a0f0e'), 0.75) : undefined);
  q.path([[-9, 1.5, 0.45, 2.2], [-3, -1.2, 0.5, 2.3], [4, 1.1, 0.5, 2.3], [11, -0.8, 0.45, 3]], hex('8a231d'), { gloss: 0.8 });
  return q;
}

// --- the shambler: a camp worker in early infection ---
const PLAID = (x: number, y: number, t: { dome: number }): Rgb => {
  const u = x * 0.95 + Math.sin(y * 0.3) * 0.8, v = y * 0.95 + Math.sin(x * 0.35) * 0.8, a = Math.sin(u * 0.95) > 0 ? 1 : 0, b = Math.sin(v * 0.95) > 0 ? 1 : 0;
  let c = mix(hex('171d1a'), hex('6b4526'), (a + b) / 2);
  if (Math.abs(Math.sin(u * 0.475 + 0.8)) < 0.13 || Math.abs(Math.sin(v * 0.475 + 0.8)) < 0.13) c = mix(c, hex('a89a70'), 0.5);
  return dim(c, 0.72 + fbm(x * 0.35, y * 0.35) * 0.42 + t.dome * 0.12);
};
export function shamblerTorso() {
  const q = new Clay(56, 60), d = new Dice(21), shirt: Fill = (x, y, t) => mix(PLAID(x, y, t), hex('2a211a'), smooth(0.54, 0.76, fbm(x * 0.2 + 5, y * 0.2 + 2)) * 0.7);
  // Hunched: a broad back, one shoulder dropped.
  q.blob(-6, 0.5, 11.5, 13.5, 0, 8, shirt, { id: 1, rough: 1.4 });
  q.limb(-2, -12.5, 7.6, 3, -0.5, 13, 7.2, 1, shirt, { id: 1, rough: 1 });
  q.blob(1, 0, 9.6, 12.5, 2, 9.4, shirt, { id: 1, rough: 0.9 });
  gather(q, -2, -15, 7, 2, 11, [1.4, 4.2], 1, 1.3, d); gather(q, -1, 15, 7, 2, 11, [2.1, 4.9], 1, 1.3, d);
  for (let i = 0; i < 8; i++) q.crease(-17, -10 + i * 2.8 + d.in(-1, 1), -8, -8 + i * 2.2, 0.8, i % 2 ? 1.3 : -1.1, 1);
  // One brace still holds, the other has snapped.
  q.path([[-16, 5.5, 1.1, 5.2], [-8, 6.2, 1.1, 8.6], [1, 7.2, 1.1, 9.8], [8, 6.4, 1, 6]], leather(hex('5a4026')), { id: 4, gloss: 0.2 });
  q.path([[-16, -5, 1.1, 5.2], [-12, -6.6, 1.1, 7.4], [-9.5, -9.6, 1, 7.6]], leather(hex('5a4026')), { id: 4, gloss: 0.2 });
  // The back has burst: wet muscle, a run of spine and ribs like split kindling.
  const hole = (x: number, y: number) => { const u = (x + 4.5) / 9.6, v = (y + 3.4) / 7.2; return Math.hypot(u, v) + (fbm(x * 0.55 + 3, y * 0.55) - 0.5) * 0.75; };
  q.all((i, x, y) => {
    if (q.z[i] < 0) return;
    const h = hole(x, y);
    if (h < 0.86) { const c = meat(x, y, { along: 0, across: 0, dome: 0.6 - h * 0.4 }); q.z[i] -= 2.6 * (1 - smooth(0.5, 0.86, h)) + 0.8 + noise(x * 1.8, y * 1.8) * 0.7; q.rgb.set(c, i * 3); q.gloss[i] = 0.85; q.id[i] = 7; }
    else if (h < 1.02) { q.z[i] += 0.8; q.rgb.set(mix(hex('2a0c0b'), hex('3f2016'), smooth(0.86, 1.02, h)), i * 3); q.gloss[i] = 0.4; }
    else if (h < 1.5) { const k = (1 - smooth(1.02, 1.5, h)) * 0.75; for (let c = 0; c < 3; c++) q.rgb[i * 3 + c] = q.rgb[i * 3 + c] * (1 - k) + [0.17, 0.035, 0.03][c] * k; q.gloss[i] = Math.max(q.gloss[i], k * 0.7); }
  });
  for (let i = 0; i < 3; i++) { const x = -10 + i * 4.6, bend = d.in(-0.6, 0.6); for (const side of [-1, 1]) { const l = side < 0 ? d.in(5.4, 7) : d.in(3, 4.6); q.path([[x, -2.6, 1.05, 8.4], [x - 1, -2.6 + side * l * 0.55, 1, 9.2], [x + bend - 0.4, -2.6 + side * l, 0.6, 7]], bone, { id: 6, gloss: 0.3 }); } }
  for (let i = 0; i < 6; i++) q.blob(-12.6 + i * 2.9, -2.6 + Math.sin(i) * 0.3, 1.5, 1.9, 8.2, 2.1, bone, { id: 6, gloss: 0.3 });
  threads(q, -6, 4, 4, 12, 0, d); threads(q, -2, -10, 3, 11, 0, d);
  // Shirt hanging in strips over the wound.
  for (let i = 0; i < 5; i++) { const a = d.in(0, TAU), x = -4.5 + Math.cos(a) * 9.3, y = -3.4 + Math.sin(a) * 7.1; q.limb(x, y, 1, 9.2, x - Math.cos(a) * d.in(2, 4.5), y - Math.sin(a) * d.in(1.6, 3.6), 0.3, 8.6, shirt, { id: 1 }); }
  // Shelf fungus climbs from the wound over the dropped shoulder to the neck.
  colony(q, [[-10.5, 5.6, 3.2], [-4.6, 8, 4.6], [1.4, 11.6, 4.9], [-3.4, 14, 3], [4, 6.6, 2.7], [-0.4, -11.4, 2.8]], 9.2, d);
  for (let i = 0; i < 9; i++) { const a = d.in(0, TAU), r = d.in(4, 7); q.blob(-3 + Math.cos(a) * r * 1.4, 8 + Math.sin(a) * r, 0.75, 0.75, 9.6, 1, mix(hex('8a6a2a'), hex('e8d897'), d.next()), { gloss: 0.4 }); }
  // Ragged neck of the undershirt.
  q.blob(6.5, 0, 5, 6, 6.8, 2.2, deadSkin, { id: 5, gloss: 0.12 });
  for (let i = 0; i < 16; i++) { const a = -1.9 + i * 0.25; q.limb(6.5 + Math.cos(a) * -4.8, Math.sin(a) * 6.2, 1.1, 8, 6.5 + Math.cos(a) * -3.6, Math.sin(a) * 4.8, 0.5, 8.4, dim(hex('77725c'), d.in(0.6, 1)), { id: 3 }); }
  return q;
}
/** The growth when it opens: petals of raw flesh round a pale, faintly glowing throat. */
export function bloom() {
  const q = new Clay(34, 34), d = new Dice(5);
  for (let i = 0; i < 9; i++) { const a = i * TAU / 9 + d.in(-0.15, 0.15), r = d.in(10.5, 14.5); q.path([[Math.cos(a) * 3, Math.sin(a) * 3, 2.7, 2], [Math.cos(a) * r * 0.65, Math.sin(a) * r * 0.65, 3, 4], [Math.cos(a + 0.12) * r, Math.sin(a + 0.12) * r, 0.9, 5.4]], (x, y, t) => mix(meat(x, y, t), hex('cbb679'), smooth(0.6, 1, t.along) * 0.8), { gloss: 0.8, id: 1, rough: 0.7 }); }
  for (let i = 0; i < 9; i++) { const a = i * TAU / 9; q.crease(Math.cos(a) * 3, Math.sin(a) * 3, Math.cos(a) * 12, Math.sin(a) * 12, 0.5, -1.4, 1, hex('240606')); }
  q.blob(0, 0, 5.2, 5.2, 1, 2.4, (x, y) => mix(hex('49604a'), hex('c4e6c2'), noise(x * 1.4, y * 1.4)), { gloss: 0.6, glow: 0.62, rough: 1.5, grain: 1.2 });
  for (let i = 0; i < 30; i++) { const a = d.in(0, TAU), r = d.in(1, 6); q.blob(Math.cos(a) * r, Math.sin(a) * r, 0.8, 0.8, 3, 1.4, mix(hex('8fae8c'), hex('eaffe0'), d.next()), { gloss: 0.5, glow: 0.85 }); }
  return q;
}
export function shamblerHead() {
  const q = new Clay(30, 28), d = new Dice(9);
  q.blob(6.6, 0, 3.6, 4.2, 0.4, 2.5, deadSkin, { id: 1, gloss: 0.15 });
  // Jaw hangs open, seen past the brow.
  q.blob(8.6, 0.4, 2.7, 3, 0.2, 1.4, hex('260708'), { gloss: 0.8 });
  for (let i = 0; i < 7; i++) q.blob(10.4 - Math.abs(i - 3) * 0.35, -2 + i * 0.75, 0.42, 0.36, 1.2, 0.9, BONE, { gloss: 0.4 });
  q.blob(0, 0, 7.9, 6.9, 1, 8, deadSkin, { id: 1, gloss: 0.15, rough: 0.5 });
  q.limb(6.6, -2.8, 1.25, 4, 6.9, 2.8, 1.2, 4, deadSkin, { id: 1 }); q.limb(7, 0, 1.15, 3.2, 9.2, 0.1, 0.8, 2.6, deadSkin, { id: 1 });
  for (const s of [-1, 1]) { q.blob(0.4, s * 7, 1.6, 1.1, 2.6, 1.4, deadSkin, { id: 1 }); q.blob(7.5, s * 2, 0.75, 0.75, 3.4, 0.7, hex('d9d3a8'), { gloss: 1, glow: 0.12 }); }
  // Thin hair, stuck down wet.
  for (let i = 0; i < 90; i++) { const a = d.in(1, 5.3), r = d.in(1.5, 6.6), x = Math.cos(a) * r * 1.1 - 0.4, y = Math.sin(a) * r * 0.96, l = d.in(2, 4.4), b = a + d.in(-0.5, 0.5), z = 1 + 8 * Math.sqrt(Math.max(0, 1 - (x / 8.2) ** 2 - (y / 7.2) ** 2)); q.limb(x, y, 0.38, z + 0.25, x + Math.cos(b) * l * 0.75, y + Math.sin(b) * l * 0.75, 0.2, Math.max(0.5, z - l * 0.75), dim(mix(hex('1d1812'), hex('55452f'), d.next()), d.in(0.7, 1.1)), { gloss: 0.25 }); }
  // The skull has split along the grain, and a shelf pushes out through the gap.
  q.all((i, x, y) => {
    if (q.z[i] < 0) return;
    const c = -1.6 + Math.sin(x * 0.7) * 0.8 + (noise(x * 1.2, 4) - 0.5) * 1.5, w = 2.6 * Math.sqrt(Math.max(0, 1 - ((x + 0.6) / 6.6) ** 2)), k = Math.abs(y - c) / (w || 1e-3);
    if (k < 0.75) { q.z[i] -= 2.2 * (1 - k); q.rgb.set(meat(x, y, { along: 0, across: 0, dome: 0.5 }), i * 3); q.gloss[i] = 0.9; q.id[i] = 7; } else if (k < 1.15) { q.z[i] += 0.5; q.rgb.set(dim(BONE, 0.7 + noise(x * 2, y * 2) * 0.3), i * 3); q.gloss[i] = 0.3; }
  });
  colony(q, [[-3.6, -1.8, 3.2], [0.6, -2.4, 3.3], [-5.8, 1, 1.8]], 6.4, d);
  for (let i = 0; i < 4; i++) q.blob(d.in(-6, 4), d.in(-4.5, 0.8), 0.6, 0.6, 8.6, 0.9, mix(hex('8a6a2a'), hex('d8c382'), d.next()), { gloss: 0.4 });
  threads(q, 1, 2, 5, 7, 0, d, hex('4c2b2a'), 0.3);
  return q;
}
/** A whole arm, straight: shoulder at -21, elbow about -4, palm at 15. */
export function shamblerArm() {
  const q = new Clay(66, 22), d = new Dice(31), shirt: Fill = (x, y, t) => mix(PLAID(x, y, t), hex('2a211a'), smooth(0.5, 0.75, fbm(x * 0.3, y * 0.3 + 9)) * 0.6);
  q.path([[-22, 0, 5, 1], [-12, 0, 4.4, 1], [-4, 0.2, 3.7, 1], [2, 0.2, 3.3, 1], [11, -0.1, 2.3, 1]], deadSkin, { id: 5, gloss: 0.13, rough: 0.6 });
  q.path([[-23, 0, 5.6, 1], [-14, 0, 5.1, 1], [-7.5, 0.1, 4.7, 1]], shirt, { id: 1, rough: 0.9 });
  for (const [y, dz] of [[2, 0.7], [-1.6, -0.8]] as const) q.crease(-22, y, -8, y * 0.7, 0.8, dz, 1);
  for (let i = 0; i < 18; i++) { const y = d.in(-4.5, 4.5); q.limb(-8, y, 0.8, 4.8 - Math.abs(y) * 0.5, d.in(-6, -2.5), y * 0.82 + d.in(-0.6, 0.6), 0.25, 4 - Math.abs(y) * 0.42, PLAID, { id: 1 }); }
  // Hand: long fingers, slightly hooked, worn through to bone at the tips.
  q.blob(14, 0, 3.7, 3.3, 0.8, 2.6, deadSkin, { id: 5, gloss: 0.14 });
  for (let i = 0; i < 4; i++) { const y = -2.4 + i * 1.6, s = (i - 1.5) * 0.55, l = 6 - Math.abs(i - 1.4) * 0.9; q.path([[15.6, y, 1.05, 2.2], [16 + l * 0.55, y + s, 0.9, 2.9], [16 + l, y + s * 0.9, 0.68, 1.5]], deadSkin, { id: 5, gloss: 0.14 }); q.limb(16 + l, y + s * 0.9, 0.6, 1.6, 17.7 + l, y + s * 0.8, 0.2, 0.7, bone, { id: 6, gloss: 0.4 }); }
  q.path([[12.6, -2.4, 1.15, 2], [15.4, -4.6, 0.9, 1.8], [18, -4.9, 0.45, 0.9]], deadSkin, { id: 5 });
  q.paint((x, y, c) => { const k = smooth(5, 15, x + (fbm(x * 0.6, y * 0.6) - 0.5) * 9); return k > 0 ? mix(c, hex('3a0c0b'), k * 0.85) : undefined; });
  q.crease(0, -0.8, 6.5, 0.9, 0.9, -1.5, 5, hex('5d1512'), 1);
  colony(q, [[1, 2.2, 1.5], [3.6, 2.4, 1.1]], 3, d);
  return q;
}
/** A smooth tube through a few points, each x, y, thickness and height, so nothing shows where a limb changes direction. */
export const tube = (q: Clay, pts: readonly Pin[], fill: Fill, s: Stuff) => {
  const at = (i: number) => pts[clamp(i, 0, pts.length - 1)], out: Pin[] = [];
  for (let i = 0; i + 1 < pts.length; i++) for (let k = 0; k < 6; k++) {
    const t = k / 6, [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    out.push([0, 1, 2, 3].map((e) => 0.5 * (2 * b[e] + (c[e] - a[e]) * t + (2 * a[e] - 5 * b[e] + 4 * c[e] - d[e]) * t * t + (3 * b[e] - a[e] - 3 * c[e] + d[e]) * t ** 3)) as unknown as Pin);
  }
  return q.path([...out, pts[pts.length - 1]], fill, s);
};
type Pin = readonly [number, number, number, number];
/** What someone wears below the waist. */
interface Wear { c: Rgb; pants: Fill; shoe: Fill; /** Bare feet have toes. */ bare?: boolean; thin?: number }
const wear = (c: Rgb, shoe: Fill, more: Partial<Wear> = {}): Wear => ({ c, pants: cloth(c, dim(c, 1.6)), shoe, ...more });
/** Skin that was alive last week: grey-pink, with the veins gone dark. */
const freshSkin: Fill = (x, y, t) => { const v = Math.abs(Math.sin((x * 0.3 + fbm(x * 0.25 + 3, y * 0.4) * 7 + y * 0.8) * 1.3)); return dim(mix(mix(hex('654f3f'), hex('48393b'), smooth(0.5, 0.8, fbm(x * 0.3 + 11, y * 0.3)) * 0.8), hex('33222e'), (1 - smooth(0.03, 0.16, v)) * 0.7), 0.82 + t.dome * 0.25); };
/** Skin gone to bark. */
const barkSkin: Fill = (x, y, t) => { const g = Math.sin((y * 1.5 + fbm(x * 0.12, y * 0.5) * 10) * 1.6), k = fbm(x * 0.35 + 20, y * 0.35); return dim(mix(mix(hex('6b6350'), hex('3c3529'), smooth(0.2, 0.9, g) * 0.8), hex('7f7a62'), smooth(0.6, 0.8, k) * 0.6), 0.75 + t.dome * 0.3); };
export const WORKER = wear(hex('24262a'), leather(hex('332417')));
export const FRESH = wear(hex('43331f'), freshSkin, { bare: true });
export const GROWN = wear(hex('2b2d28'), barkSkin, { bare: true, thin: 0.84 });
/** Raw flesh and bone where a limb was taken off, facing `a`. */
export const raw = (q: Clay, x: number, y: number, r: number, a: number, z: number) => {
  q.blob(x, y, r * 0.55, r * 0.95, z, r * 0.8, meat, { id: 7, gloss: 0.9, rough: 1.2 }, a);
  q.blob(x + Math.cos(a) * r * 0.3, y + Math.sin(a) * r * 0.3, r * 0.34, r * 0.34, z + r * 0.6, 1.2, bone, { id: 6, gloss: 0.4 });
};
/** One trouser leg and its boot, hanging from a waist it shares with the other. Cloth folds run down it, never around it. */
const trouserLeg = (q: Clay, d: Dice, hip: Pt, thigh: Pt, knee: Pt, ankle: Pt, out: number, cut: boolean, w: Wear) => {
  const k = w.thin ?? 1;
  if (cut) {
    const a = Math.atan2(thigh[1] - hip[1], thigh[0] - hip[0]), end: Pt = [thigh[0] + Math.cos(a) * 5, thigh[1] + Math.sin(a) * 5];
    tube(q, [[...hip, 7.4 * k, 1], [...thigh, 6.9 * k, 1], [...end, 6.2 * k, 1]], w.pants, { id: 1, rough: 0.5 });
    raw(q, end[0] + Math.cos(a) * 4, end[1] + Math.sin(a) * 4, 5.4 * k, a, 1.2);
    for (let i = 0; i < 9; i++) { const y = d.in(-5, 5); q.limb(end[0] + Math.cos(a) * 2 - Math.sin(a) * y, end[1] + Math.sin(a) * 2 + Math.cos(a) * y, 0.9, 6 - Math.abs(y) * 0.5, end[0] + Math.cos(a) * d.in(4, 7.5) - Math.sin(a) * y, end[1] + Math.sin(a) * d.in(4, 7.5) + Math.cos(a) * y, 0.25, 5 - Math.abs(y) * 0.5, dim(w.c, d.in(0.6, 1.2)), { id: 1 }); }
    return;
  }
  const a = Math.atan2(ankle[1] - knee[1], ankle[0] - knee[0]), b = a + out, foot: Pt = [ankle[0] + Math.cos(b) * 10.5, ankle[1] + Math.sin(b) * 10.5], heel: Pt = [ankle[0] - Math.cos(a) * 2, ankle[1] - Math.sin(a) * 2];
  q.path([[...heel, 3.7, 0.6], [ankle[0] + Math.cos(b) * 3, ankle[1] + Math.sin(b) * 3, 3.7, 1], [...foot, 3.1, 0.5]], w.shoe, { id: 2, gloss: w.bare ? 0.12 : 0.25 });
  if (w.bare) for (let i = 0; i < 5; i++) q.limb(foot[0] + Math.sin(b) * (i - 2) * 1.3, foot[1] - Math.cos(b) * (i - 2) * 1.3, 0.9, 1.4, foot[0] + Math.cos(b) * (4 - Math.abs(i - 1) * 0.5) + Math.sin(b) * (i - 2) * 1.4, foot[1] + Math.sin(b) * (4 - Math.abs(i - 1) * 0.5) - Math.cos(b) * (i - 2) * 1.4, 0.6, 1, w.shoe, { id: 2 });
  else   q.crease(foot[0] - Math.cos(b) * 3 - Math.sin(b) * 4, foot[1] - Math.sin(b) * 3 + Math.cos(b) * 4, foot[0] - Math.cos(b) * 3 + Math.sin(b) * 4, foot[1] - Math.sin(b) * 3 - Math.cos(b) * 4, 0.4, -0.7, 2, hex('130d08'));
  tube(q, [[...hip, 7.4 * k, 1], [...thigh, 6.9 * k, 1.1], [...knee, 5.5 * k, 1.5], [...ankle, 4.6 * k, 1]], w.pants, { id: 1, rough: 0.5 });
  // Long folds pulled from hip to knee and knee to hem, a little slack gathered at the knee.
  const along = (from: Pt, to: Pt, off: number, dz: number, u = 0.1, v = 0.9) => { const n = Math.hypot(to[0] - from[0], to[1] - from[1]), nx = -(to[1] - from[1]) / n, ny = (to[0] - from[0]) / n; q.crease(from[0] + (to[0] - from[0]) * u + nx * off, from[1] + (to[1] - from[1]) * u + ny * off, from[0] + (to[0] - from[0]) * v + nx * off * 0.6, from[1] + (to[1] - from[1]) * v + ny * off * 0.6, 0.9, dz, 1); };
  along(hip, knee, 2.6, 0.6, 0.3); along(hip, knee, -2.4, -0.7, 0.25); along(knee, ankle, 1.8, -0.6); along(knee, ankle, -1.6, 0.5, 0.2);
  for (const s of [-1, 1]) q.crease(knee[0] + 1.6 * s, knee[1] - 3, knee[0] + 0.4 * s, knee[1] + 1.4, 0.7, -0.5, 1);
};
type Pt = readonly [number, number];
/** Both legs and the seat of someone lying down, cut from one cloth. The waist is at +34 and the feet point toward -x. The left leg, at -y, can be gone, or both. */
export function lyingLegs(pose: number, gone: 0 | 1 | 2 = 0, w = WORKER) {
  const q = new Clay(80, 52), d = new Dice(35 + pose + gone * 7), o = 42;
  const [knee, ankle, knee2, ankle2] = ([
    [[-39, 9.5], [-58, 12], [-39, -7.5], [-59, -9]],
    [[-39, 8.5], [-59, 8], [-32, -17], [-49, -11]],
    [[-37, 13], [-55, 17.5], [-39, -6], [-58, -4]],
  ] as const)[pose].map(([x, y]) => [x + o, y] as Pt);
  q.limb(-10 + o, -4, 7, 0.8, -10 + o, 4, 7, 0.8, w.pants, { id: 1, rough: 0.5 });
  trouserLeg(q, d, [-10 + o, -4.4], [-23 + o, -6.2], knee2, ankle2, 0.45, gone > 0, w);
  trouserLeg(q, d, [-10 + o, 4.4], [-23 + o, 6.2], knee, ankle, -0.45, gone > 1, w);
  q.crease(-9 + o, 0, -27 + o, 0, 0.6, -1.3, 1, hex('0f1012'));
  for (const s of [-1, 1]) q.crease(-19 + o, s * 1.5, -25 + o, s * 6, 0.8, -0.6, 1);
  q.paint((x, y, c) => mix(c, hex('3b2f22'), smooth(0.5, 0.75, fbm(x * 0.2 + 3 + pose, y * 0.2)) * 0.55));
  return q;
}
/** A single leg off someone, thigh at -x, with the raw end showing. */
export function looseLeg(w = WORKER) {
  const q = new Clay(66, 20), d = new Dice(35);
  trouserLeg(q, d, [-20, 0], [-11, 0], [1, 0.6], [17, 0], 0.1, false, w); raw(q, -26.5, 0, 6, Math.PI, 1);
  return q;
}
/** The front of the torso, for a body on its back. The head is toward +x. */
export function shamblerChest() {
  const q = new Clay(46, 46), d = new Dice(43), shirt: Fill = (x, y, t) => mix(PLAID(x, y, t), hex('2a211a'), smooth(0.52, 0.76, fbm(x * 0.2 + 15, y * 0.2)) * 0.65);
  q.path([[-14, 0, 11, -1], [-4, 0, 12.4, -1.5]], shirt, { id: 1, rough: 1, round: 0.72 }); q.limb(7, -10.4, 7.2, 1, 7, 10.4, 7.2, 1, shirt, { id: 1, rough: 0.8 }); q.blob(1, 0, 12.5, 14, 1, 7.4, shirt, { id: 1, rough: 0.8 });
  // Shirt torn open down the middle over a stained undershirt.
  q.all((i, x, y) => { if (q.z[i] < 0) return; const w = 2.4 + 2.8 * smooth(-14, 9, x) + (noise(x * 0.8, 3) - 0.5) * 2.4, k = Math.abs(y - 0.6) / w; if (k < 1) { q.z[i] -= 0.9; q.rgb.set(dim(mix(hex('6b6652'), hex('45160f'), smooth(0.36, 0.62, fbm(x * 0.22, y * 0.22 + 4))), 0.8 + noise(x * 3, y * 3) * 0.25), i * 3); q.id[i] = 3; } else if (k < 1.25) q.z[i] += 0.7; });
  for (const s of [-1, 1]) q.path([[-17, s * 6, 1.1, 5.4], [-4, s * 6.8, 1.1, 8], [7, s * 7.4, 1.1, 8], [12, s * 7.6, 1, 5]], leather(hex('3d2917')), { id: 4, gloss: 0.2 });
  for (let i = 0; i < 8; i++) q.crease(d.in(-16, 8), d.in(-13, 13), d.in(-16, 8), d.in(-13, 13), 0.7, i % 2 ? 0.9 : -0.9, 1);
  // Opened under the ribs.
  q.all((i, x, y) => { if (q.z[i] < 0) return; const h = Math.hypot((x + 7) / 5.6, (y + 5.4) / 4.8) + (fbm(x * 0.6, y * 0.6) - 0.5) * 0.7; if (h < 0.9) { q.z[i] -= 2 * (1 - h) + 0.5; q.rgb.set(meat(x, y, { along: 0, across: 0, dome: 0.55 - h * 0.35 }), i * 3); q.gloss[i] = 0.85; q.id[i] = 7; } else if (h < 1.5) { const k = (1 - smooth(0.9, 1.5, h)) * 0.8; for (let e = 0; e < 3; e++) q.rgb[i * 3 + e] = q.rgb[i * 3 + e] * (1 - k) + [0.16, 0.03, 0.025][e] * k; } });
  for (let i = 0; i < 3; i++) q.path([[-8.6 + i * 2.7, -1.6, 0.75, 6], [-9 + i * 2.7, -5, 0.8, 6.6], [-8 + i * 2.7, -8.2, 0.5, 5.2]], bone, { id: 6, gloss: 0.3 });
  q.blob(14, 0, 5.4, 5, 2, 3, deadSkin, { id: 5, gloss: 0.12 });
  colony(q, [[8, 9.6, 3.9], [4, 12.4, 2.8], [11.5, 6, 2.4]], 6, d); threads(q, 4, 6, 4, 11, 0, d);
  return q;
}
/** Its face, looking straight up. The crown is toward +x. */
export function shamblerFace() {
  const q = new Clay(26, 24), d = new Dice(45);
  for (let i = 0; i < 40; i++) { const a = d.in(-1.7, 1.7), x = 1 + Math.cos(a) * 6.6, y = Math.sin(a) * 6.2, l = d.in(1.5, 3.6); q.limb(x, y, 0.5, 2, x + Math.cos(a) * l, y + Math.sin(a) * l, 0.2, 0.8, dim(mix(hex('1d1812'), hex('55452f'), d.next()), d.in(0.7, 1.1)), { gloss: 0.25 }); }
  q.blob(1, 0, 8, 6.7, 1, 6.6, deadSkin, { id: 1, gloss: 0.15, rough: 0.5 }); q.limb(-3, 0, 5, 1.2, -6.4, 0, 3.2, 1, deadSkin, { id: 1, gloss: 0.15 });
  // Sockets, nose, and a jaw dropped open.
  for (const s of [-1, 1]) { q.paint((x, y, c) => { const e = Math.hypot((x - 1.6) / 1.8, (y - s * 2.7) / 2); return e < 1.2 ? mix(hex('160b0b'), c, smooth(0.6, 1.2, e)) : undefined; }); q.crease(0.8, s * 1.4, 2.2, s * 4.2, 1.5, -2, 1); q.blob(1.6, s * 2.7, 0.95, 0.95, 5, 0.9, hex('a8a27e'), { gloss: 1 }); q.limb(3.5, s * 1.2, 0.8, 6.6, 3.2, s * 4.4, 0.7, 5.4, deadSkin, { id: 1 }); }
  q.limb(2.2, 0, 0.75, 7, -1, 0, 1.15, 7.2, deadSkin, { id: 1, gloss: 0.15 });
  q.all((i, x, y) => { if (q.z[i] < 0) return; const e = Math.hypot((x + 4.6) / 2.1, y / 2.3); if (e < 1) { q.z[i] -= 2.6 * (1 - e * e); q.rgb.set(hex('220607'), i * 3); q.gloss[i] = 0.9; q.id[i] = 7; } else if (e < 1.35) q.rgb.set(hex('45211c'), i * 3); });
  for (let i = 0; i < 5; i++) q.blob(-3.2 + Math.abs(i - 2) * -0.35, -1.5 + i * 0.75, 0.4, 0.34, 4.6, 0.7, BONE, { gloss: 0.4 });
  colony(q, [[6, 3, 2.7], [4.6, 5.2, 2], [7.6, 0, 1.6]], 4.6, d);
  q.paint((x, y, c) => mix(c, hex('350a09'), smooth(0.5, 0.72, fbm(x * 0.4 + 2, y * 0.4)) * smooth(2, -6, x) * 0.8));
  return q;
}
/** A torn end, for wherever something has come off. */
export function stub() {
  const q = new Clay(14, 14), d = new Dice(41);
  q.blob(-0.5, 0, 4.6, 4.6, 0.5, 3.2, meat, { gloss: 0.95, rough: 1.6, grain: 1.3 });
  q.limb(-1, 0, 1.7, 2.6, 3.6, 0.4, 1.3, 2.6, bone, { gloss: 0.4 }); q.blob(3.9, 0.4, 0.8, 0.8, 3.2, 0.4, hex('5c1613'), { gloss: 0.8 });
  for (let i = 0; i < 10; i++) { const a = d.in(-1.4, 1.4); q.limb(Math.cos(a) * 3, Math.sin(a) * 3.6, 0.6, 2, Math.cos(a) * d.in(4.6, 6.4), Math.sin(a) * d.in(4, 5.6), 0.2, 0.7, meat, { gloss: 0.9 }); }
  return q;
}
export function chunk(seed: number) {
  const q = new Clay(12, 12), d = new Dice(seed);
  for (let i = 0; i < 5; i++) q.blob(d.in(-2, 2), d.in(-2, 2), d.in(1.4, 3), d.in(1, 2.2), 0.3, d.in(1.2, 2.4), i === 3 ? FAT : meat, { gloss: 0.9, rough: 1.2, grain: 1.5 }, d.in(0, 3));
  if (seed % 2) q.limb(-3, d.in(-1, 1), 0.7, 1.6, 3.4, d.in(-1, 1), 0.5, 1.6, bone, { gloss: 0.4 });
  return q;
}
export { clamp };

/** A trouser leg seen from above, hip at -14 to ankle at 14. Shows between the coat and the boot as someone walks. */
export function trouser(c: Rgb, seed: number, thin = 1) {
  const q = new Clay(36, 16), d = new Dice(seed);
  tube(q, [[-16, 0, 6.6 * thin, 1], [-5, 0, 6 * thin, 1.2], [5, 0, 5.2 * thin, 1.2], [15, 0, 4.6 * thin, 0.8]], cloth(c, dim(c, 1.6)), { id: 1, rough: 0.5 });
  for (const [y, dz] of [[2.6, 0.5], [-2.2, -0.7], [0.6, 0.4]] as const) q.crease(d.in(-14, -10), y, d.in(8, 14), y * 0.6, 0.9, dz, 1);
  return q;
}

// --- the hound: a yard dog, starved and burst along the back ---
const fur: Fill = (x, y, t) => {
  const lie = noise(x * 0.5, y * 2.6) * 0.5 + noise(x * 1.1 + 5, y * 4.5) * 0.5, mange = smooth(0.56, 0.68, fbm(x * 0.2 + 11, y * 0.2));
  return dim(mix(mix(hex('1f1914'), hex('54442f'), lie), hex('5d4540'), mange * 0.8), 0.8 + t.dome * 0.25);
};
/** Rump at -19, chest at 13. The game bends it as the spine flexes. */
export function houndBody() {
  const q = new Clay(56, 28), d = new Dice(51);
  q.path([[-19, 0, 6.6, 2], [-10, 0, 5.4, 3], [-2, 0, 6, 3.2], [8, 0, 8, 3], [15, 0, 7, 3]], fur, { id: 1, rough: 1 });
  q.path([[14, 0, 6, 4], [21, 0, 4.8, 5]], fur, { id: 1, rough: 0.8 });
  // Haunches and shoulder blades stand out through the skin.
  for (const s of [-1, 1]) { q.blob(-16, s * 5, 6.4, 3.9, 3, 5, fur, { id: 1, rough: 0.6 }, s * 0.2); q.blob(9.5, s * 5.6, 5.8, 3.5, 4.5, 4.6, fur, { id: 1, rough: 0.6 }, -s * 0.35); }
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) q.crease(-7 + i * 2.6, s * 2, -8.4 + i * 2.6, s * 7.4, 0.55, i % 2 ? 1 : -1.2, 1);
  // The back has opened from hips to shoulders.
  q.all((i, x, y) => { if (q.z[i] < 0) return; const h = Math.hypot((x + 1) / 13.5, (y + 0.4) / 3.4) + (fbm(x * 0.6 + 6, y * 0.6) - 0.5) * 0.7; if (h < 0.86) { q.z[i] -= 1.5 * (1 - h) + 0.4; q.rgb.set(meat(x, y, { along: 0, across: 0, dome: 0.55 - h * 0.3 }), i * 3); q.gloss[i] = 0.85; q.id[i] = 7; } else if (h < 1.3) { const k = (1 - smooth(0.86, 1.3, h)) * 0.8; for (let e = 0; e < 3; e++) q.rgb[i * 3 + e] = q.rgb[i * 3 + e] * (1 - k) + [0.17, 0.03, 0.025][e] * k; } });
  for (let i = 0; i < 9; i++) q.limb(-12 + i * 2.7, -0.3, 0.95, 9.2 + Math.sin(i * 0.5), -13.4 + i * 2.7, 0, 0.45, 11.2 + Math.sin(i * 0.5) * 1.4, bone, { id: 6, gloss: 0.3 });
  colony(q, [[6, 4.6, 2.5], [10.5, 3.2, 2], [-9, -4.4, 1.9]], 8.6, d); threads(q, 0, 3, 4, 9, 0, d);
  for (let i = 0; i < 60; i++) { const x = d.in(-24, 18), s = d.next() < 0.5 ? -1 : 1, w = 5.5 + 1.8 * smooth(0, 9, x); q.limb(x, s * w, 0.45, 4, x - d.in(1.5, 3), s * (w + d.in(0.4, 1.4)), 0.15, 2.5, dim(hex('3b2f22'), d.in(0.6, 1.3))); }
  return q;
}
/** The top of the skull, ears back. Its jaws are separate, so they can split. */
export function houndHead() {
  const q = new Clay(28, 22), d = new Dice(53);
  q.blob(-2, 0, 6.6, 5.4, 1, 5.6, fur, { id: 1, rough: 0.6 }); q.limb(-7, 0, 5, 1, -2, 0, 5, 1, fur, { id: 1 });
  for (const s of [-1, 1]) { q.path([[-4, s * 4, 1.9, 5], [-7.5, s * 6.6, 1.5, 6.5], [-10, s * 7.6, 0.4, 5]], (x, y, t) => dim(fur(x, y, t), 0.7), { id: 2 }); q.blob(2, s * 3.1, 0.9, 0.8, 4.6, 0.8, hex('c9c391'), { gloss: 1, glow: 0.15 }); q.limb(-1, s * 2.4, 1, 5.6, 3, s * 2.2, 0.8, 4.6, fur, { id: 1 }); }
  colony(q, [[-3.4, 1.2, 2.3], [-6, -1.4, 1.8]], 6, d); threads(q, -1, 0, 4, 5, 0, d);
  return q;
}
/** The closed top of the muzzle, nose at +8. */
export function houndSnout() {
  const q = new Clay(24, 12);
  q.path([[-7, 0, 4.3, 2.4], [0, 0, 3.3, 2.4], [6.5, 0, 2.5, 2.2]], fur, { id: 1, rough: 0.5 });
  q.limb(-6, 0, 1.2, 5, 5, 0, 0.8, 3.6, (x, y, t) => dim(fur(x, y, t), 1.15), { id: 1 });
  q.blob(8, 0, 1.7, 2, 3, 1.4, hex('0f0c0b'), { gloss: 0.8 });
  for (const s of [-1, 1]) q.crease(-4, s * 2.9, 6, s * 2, 0.6, -1, 1, hex('5a1613'));
  return q;
}
/** One side of the muzzle, hinged at -7. The other side is its mirror. */
export function houndJaw() {
  const q = new Clay(22, 12), d = new Dice(55);
  q.path([[-7, 1.6, 2.5, 1], [1, 1.5, 2.2, 1.2], [7, 1.2, 1.7, 1]], (x, y, t) => dim(fur(x, y, t), 0.8), { id: 1, rough: 0.4 });
  q.limb(-6, -0.6, 1.2, 1.6, 7, -0.2, 0.7, 1.8, hex('6d1f1c'), { gloss: 0.9, id: 7 });
  q.blob(8, 0.8, 1.3, 1.3, 2, 1.1, hex('120e0d'), { gloss: 0.8 });
  for (let i = 0; i < 6; i++) q.limb(-4 + i * 2.1, -0.6, 0.55, 2.6, -3.8 + i * 2.1, -2.5 - d.in(0, 0.7), 0.15, 2.4, BONE, { gloss: 0.5 });
  return q;
}
/** Hip at -14, paw at 12. */
export function houndLeg() {
  const q = new Clay(38, 14), d = new Dice(57);
  q.path([[-14, 0, 5, 1], [-7, 0, 4.2, 1], [1, 0, 2.7, 1], [10, 0, 2.2, 0.8]], (x, y, t) => dim(fur(x, y, t), 1.25), { id: 1, rough: 0.5 }); q.blob(12.6, 0, 3.4, 2.9, 0.3, 2.2, fur, { id: 1 });
  for (let i = 0; i < 3; i++) q.limb(14, -1.3 + i * 1.3, 0.6, 1.2, 16.4, -1.5 + i * 1.5, 0.2, 0.4, hex('17120e'), { gloss: 0.5 });
  q.crease(-9, -1, -2, 1, 0.7, -1, 1, hex('5d1512')); void d;
  return q;
}
export function houndTail() {
  const q = new Clay(32, 14), d = new Dice(59);
  q.path([[-13, 0, 3.1, 1.2], [-3, 0, 2.9, 1.2], [6, 0, 2.3, 1], [12, 0, 1, 1]], fur, { id: 1, rough: 0.6 });
  for (let i = 0; i < 90; i++) { const x = d.in(-12, 11), s = d.next() < 0.5 ? -1 : 1, w = 2.8 - Math.max(0, x) * 0.13; q.limb(x, s * w * 0.6, 0.5, 2, x + d.in(1.5, 3.4), s * (w + d.in(0.2, 1.6)), 0.15, 1, dim(hex('3b2f22'), d.in(0.6, 1.4)), { id: 1 }); }
  return q;
}

// A dead dog lies on its side, so it is seen in profile: spine toward -y, legs toward +y, nose toward +x.
const HAIR = hex('3b2f22');
/** Bristles along an edge, from one point to another. */
const bristle = (q: Clay, d: Dice, n: number, x1: number, y1: number, x2: number, y2: number, lean: number) => { for (let i = 0; i < n; i++) { const t = d.next(), x = x1 + (x2 - x1) * t, y = y1 + (y2 - y1) * t; q.limb(x, y, 0.5, 2.6, x - d.in(1.2, 2.6), y + lean * d.in(0.6, 1.8), 0.15, 1.4, dim(HAIR, d.in(0.6, 1.4)), { id: 1 }); } };
/** Hips at -18, neck at +26. */
export function houndSide() {
  const q = new Clay(66, 36), d = new Dice(61);
  tube(q, [[-20, 0, 6.8, 1], [-9, -1.4, 6, 1], [2, 0, 8.8, 1], [12, -0.6, 8, 1], [20, -3, 5.8, 1], [27, -5, 4.9, 1]], fur, { id: 1, rough: 0.8 });
  // Starved ribs, curving down from the spine.
  for (let i = 0; i < 7; i++) { const x = -5 + i * 2.7; q.crease(x + 1.4, -5.6, x - 0.8, 0.5, 0.6, i % 2 ? 0.9 : -1, 1); q.crease(x - 0.8, 0.5, x + 0.8, 6.4, 0.6, i % 2 ? 0.8 : -0.9, 1); }
  // The split along the back, and a belly that has torn open.
  q.all((i, x, y) => { if (q.z[i] < 0) return; const n = (fbm(x * 0.6 + 6, y * 0.6) - 0.5) * 0.7, h = Math.min(Math.hypot((x + 1) / 14, (y + 7.6) / 3) + n, Math.hypot((x + 7.5) / 5.4, (y - 3.4) / 3) + n); if (h < 0.88) { q.z[i] -= 1.4 * (1 - h) + 0.4; q.rgb.set(meat(x, y, { along: 0, across: 0, dome: 0.55 - h * 0.3 }), i * 3); q.gloss[i] = 0.85; q.id[i] = 7; } else if (h < 1.35) { const k = (1 - smooth(0.88, 1.35, h)) * 0.8; for (let e = 0; e < 3; e++) q.rgb[i * 3 + e] = q.rgb[i * 3 + e] * (1 - k) + [0.17, 0.03, 0.025][e] * k; } });
  for (let i = 0; i < 9; i++) q.limb(-12 + i * 2.7, -6.4, 0.9, 4.5, -13.2 + i * 2.7, -8.2 - Math.sin(i * 0.4), 0.4, 3.6, bone, { id: 6, gloss: 0.3 });
  colony(q, [[8, -4.6, 2.5], [12.5, -5.4, 2], [-13, -4, 1.9]], 6, d); threads(q, 0, -3, 4, 9, 0, d);
  bristle(q, d, 26, -4, 8, 14, 7, 1); bristle(q, d, 16, 14, -7.4, 27, -9, -1);
  return q;
}
/** Pieces of a leg seen from the side, hip or shoulder at (0, -15). A lost one ends in a stump. */
const profileLeg = (seed: number, cut: boolean, pts: readonly Pin[], muscle: Pin) => {
  const q = new Clay(32, 52), d = new Dice(seed), skin: Fill = (x, y, t) => dim(fur(x, y, t), 1.12);
  if (cut) { tube(q, [pts[0], pts[1]], skin, { id: 1, rough: 0.6 }); q.blob(muscle[0], muscle[1], muscle[2], muscle[3], 1.4, 6, skin, { id: 1, rough: 0.6 }); raw(q, pts[1][0], pts[1][1] + 5, 4.8, Math.PI / 2, 1.6); return q; }
  const [x, y] = pts[pts.length - 1];
  q.blob(x + 2.2, y + 0.6, 4, 2.7, 0.4, 2.6, skin, { id: 1, rough: 0.4 }, 0.15);
  for (let i = 0; i < 3; i++) q.limb(x + 4.6, y - 0.9 + i * 1.3, 0.65, 1.6, x + 7, y - 0.4 + i * 1.4, 0.2, 0.5, hex('17120e'), { gloss: 0.5 });
  tube(q, pts, skin, { id: 1, rough: 0.6 });
  q.blob(muscle[0], muscle[1], muscle[2], muscle[3], 1.4, 6, skin, { id: 1, rough: 0.6 });
  // Tendons stand out down the shin, and the joint is rubbed bare.
  q.crease(pts[1][0], pts[1][1], pts[2][0], pts[2][1], 0.7, -0.8, 1); q.crease(pts[2][0] + 0.7, pts[2][1], x + 0.7, y - 1, 0.5, 0.6, 1);
  q.crease(pts[1][0] + 2, pts[1][1] - 3, pts[1][0] - 2, pts[1][1] + 1, 1, -0.7, 1, hex('5d1512'));
  bristle(q, d, 12, pts[0][0] - 5, pts[0][1] + 3, pts[2][0] - 2, pts[2][1] - 1, 0.6);
  return q;
};
export const houndHind = (cut = false) => profileLeg(63, cut, [[0, -15, 6.6, 1], [4, -5, 5.2, 1.2], [-3.5, 6, 3.1, 1], [-1, 17, 2.7, 0.8]], [0.5, -12, 7.4, 8]);
export const houndFore = (cut = false) => profileLeg(65, cut, [[0, -15, 5.6, 1], [-3, -5, 4.6, 1.2], [0, 6, 3.1, 1], [1, 16, 2.7, 0.8]], [-0.5, -13, 5.8, 7]);
/** The head from the side, jaw hanging open. The neck joins at (-9, 0). */
export function houndProfile() {
  const q = new Clay(42, 30), d = new Dice(67);
  q.path([[-2, 4, 2.8, 0.6], [10, 8.6, 1.7, 0.6]], (x, y, t) => dim(fur(x, y, t), 0.85), { id: 1 });
  q.path([[-1, 2.6, 2.6, 0.4], [9, 5.4, 1.9, 0.4]], hex('3a0d0d'), { id: 7, gloss: 0.7 });
  q.path([[0, 3.6, 1.6, 1.6], [7, 6.4, 1.5, 1.6], [9, 10, 1.2, 1]], hex('6d2a2a'), { id: 7, gloss: 0.9 });
  tube(q, [[-11, 0, 5.2, 1], [-4, -0.6, 6.6, 1.2], [3, 0, 4.4, 1.6], [12, 0.4, 2.7, 1.6]], fur, { id: 1, rough: 0.6 });
  q.blob(13.6, -0.8, 1.9, 1.7, 2.6, 1.5, hex('0f0c0b'), { gloss: 0.8 });
  for (let i = 0; i < 5; i++) { q.limb(4 + i * 2, 2.6 - i * 0.1, 0.65, 2.6, 4.2 + i * 2, 5 - (i % 3) * 0.6, 0.15, 2, BONE, { gloss: 0.5 }); if (i < 4) q.limb(3 + i * 2, 6 + i * 0.8, 0.55, 2.4, 3.4 + i * 2, 4 + i * 0.8, 0.15, 2, BONE, { gloss: 0.5 }); }
  q.path([[-5, -3.6, 2.6, 5], [-10, -7.4, 2, 5], [-14, -9, 0.5, 3]], (x, y, t) => dim(fur(x, y, t), 0.7), { id: 2 });
  q.blob(1.2, -1.8, 1.4, 1, 5, 0.6, hex('0d0a09'), {}); q.blob(1.4, -1.8, 0.8, 0.6, 5.6, 0.5, hex('8d8a6c'), { gloss: 1 });
  q.crease(-1, -4, 4, -2.6, 0.7, 0.8, 1);
  colony(q, [[-6, 1.6, 2.2], [-8, 4, 1.7]], 5, d); threads(q, -3, 2, 3, 6, 0, d);
  bristle(q, d, 10, -14, 4, -6, 5.6, 1);
  return q;
}

// --- the runner: turned within the week, and still built like a person ---
const SHIRT = (x: number, y: number): Rgb => dim(mix(hex('77715a'), hex('4a4132'), smooth(0.4, 0.75, fbm(x * 0.16 + 3, y * 0.16))), 0.75 + fbm(x * 0.5, y * 0.5) * 0.4);
const wet: Fill = (x, y, t) => dim(SHIRT(x, y), 0.85 + t.dome * 0.2);
/** Blood soaking through, spreading from a point. */
const stain = (q: Clay, cx: number, cy: number, r: number, much: number) => q.all((i, x, y) => { if (q.z[i] < 0) return; const k = (1 - smooth(0.5, 1, Math.hypot(x - cx, y - cy) / r + (fbm(x * 0.4, y * 0.4) - 0.5) * 0.7)) * much; if (k > 0) { for (let e = 0; e < 3; e++) q.rgb[i * 3 + e] += ([0.2, 0.03, 0.03][e] - q.rgb[i * 3 + e]) * k; q.gloss[i] = Math.max(q.gloss[i], k * 0.6); } });
export function runnerTorso() {
  const q = new Clay(54, 54), d = new Dice(71);
  // Lean and pitched forward: bare shoulders, a sweated undershirt, the spine showing through it.
  tube(q, [[-15, 0, 9, 0], [-7, 0, 9.6, 0.5], [2, 0, 10.4, 1.4]], wet, { id: 1, rough: 0.8, round: 0.8 });
  q.limb(2, -11.5, 6, 2.4, 2, 11.5, 6, 2.4, freshSkin, { id: 5, gloss: 0.18, rough: 0.5 });
  q.path([[-4, -5, 6, 3], [5, -4.4, 4.4, 4]], wet, { id: 1, rough: 0.5 }); q.path([[-4, 5, 6, 3], [5, 4.4, 4.4, 4]], wet, { id: 1, rough: 0.5 });
  // Trouser waist, belt, and the shirt tail pulled loose over them.
  q.path([[-20, 0, 8.4, 0.2], [-15, 0, 9.4, 0.6]], FRESH.pants, { id: 3, round: 0.8, rough: 0.6 }); q.limb(-15.6, -8.8, 1.3, 4.6, -15.6, 8.8, 1.3, 4.6, leather(hex('2e2013')), { id: 4, gloss: 0.3 });
  for (let i = 0; i < 9; i++) { const y = -7 + i * 1.8; q.limb(-11, y, 1.7, 5.6 - Math.abs(y) * 0.3, -15.5 - d.in(0, 4), y * 1.05 + d.in(-0.8, 0.8), 0.7, 5.2 - Math.abs(y) * 0.35, wet, { id: 1 }); }
  for (let i = 0; i < 7; i++) q.crease(-13, -7 + i * 2.3 + d.in(-1, 1), -3, -5 + i * 1.7, 0.8, i % 2 ? 1 : -1.1, 1);
  for (const s of [-1, 1]) q.blob(0.5, s * 7.4, 5.4, 3, 6, 3.4, s > 0 ? freshSkin : wet, { id: s > 0 ? 5 : 1, gloss: 0.15 }, s * -0.5);
  for (let i = 0; i < 8; i++) q.blob(-15 + i * 2.8, Math.sin(i * 0.8) * 0.4, 1.2, 1.5, 8.6, 1.5, wet, { id: 1 });
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) q.crease(-13 + i * 3, s * 2, -11.4 + i * 3, s * 8, 0.7, -0.8, 1);
  // One brace slipped off the shoulder and trailing.
  q.path([[-16, 4.6, 1, 5], [-8, 6.6, 1, 8.4], [-1, 8, 1, 9]], leather(hex('4b3520')), { id: 4, gloss: 0.2 });
  q.path([[-16, -4.6, 1, 5], [-13, -9, 1, 5.4], [-17, -12.6, 0.9, 2]], leather(hex('4b3520')), { id: 4, gloss: 0.2 });
  stain(q, 3, -6, 11, 0.85);
  // The first growth has torn out beside the neck, raw and red.
  q.all((i, x, y) => { if (q.z[i] < 0) return; const h = Math.hypot((x - 3.5) / 6, (y + 7) / 4.6) + (fbm(x * 0.7, y * 0.7) - 0.5) * 0.7; if (h < 0.85) { q.z[i] -= 1.6 * (1 - h); q.rgb.set(meat(x, y, { along: 0, across: 0, dome: 0.7 - h * 0.4 }), i * 3); q.gloss[i] = 0.9; q.id[i] = 7; } else if (h < 1) q.z[i] += 0.7; });
  for (let i = 0; i < 9; i++) { const a = d.in(0, TAU), r = d.in(1, 4.6); q.blob(3.5 + Math.cos(a) * r * 1.2, -7 + Math.sin(a) * r, d.in(1, 1.9), d.in(1, 1.7), 8.4, 1.8, mix(hex('7c241d'), hex('b98a5a'), d.next() * 0.6), { gloss: 0.8, id: 8 }); }
  threads(q, 2, -7, 8, 15, 0, d, hex('461311'));
  q.blob(8.5, 0, 4.8, 5, 6, 2.6, freshSkin, { id: 5, gloss: 0.15 });
  return q;
}
export function runnerChest() {
  const q = new Clay(46, 46), d = new Dice(73);
  tube(q, [[-15, 0, 9.4, -1], [-6, 0, 10, -1], [3, 0, 11, -0.6]], wet, { id: 1, rough: 0.8, round: 0.72 });
  q.limb(6, -10.6, 6.2, 1, 6, 10.6, 6.2, 1, freshSkin, { id: 5, gloss: 0.15 }); q.path([[-3, -5.4, 5.6, 1.4], [6, -5, 4, 2]], wet, { id: 1 }); q.path([[-3, 5.4, 5.6, 1.4], [6, 5, 4, 2]], wet, { id: 1 });
  q.path([[-20, 0, 8.4, -0.4], [-16, 0, 9.2, -0.4]], FRESH.pants, { id: 3, round: 0.75 }); q.limb(-15.8, -8.4, 1.2, 4.4, -15.8, 8.4, 1.2, 4.4, leather(hex('2e2013')), { id: 4, gloss: 0.3 });
  for (let i = 0; i < 3; i++) q.blob(-1 + i * 2.6, 0, 0.6, 0.6, 7.4, 0.6, hex('9d9676'), { gloss: 0.6 });
  for (let i = 0; i < 6; i++) q.crease(d.in(-15, 2), d.in(-7, 7), d.in(-13, 5), d.in(-7, 7), 0.8, i % 2 ? 0.8 : -0.8, 1);
  stain(q, 5, 4, 14, 0.9); q.blob(12.6, 0, 4.8, 4.8, 2, 3, freshSkin, { id: 5 });
  for (let i = 0; i < 10; i++) { const a = d.in(0, TAU), r = d.in(1, 5); q.blob(7 + Math.cos(a) * r, 7 + Math.sin(a) * r, d.in(1, 2), d.in(1, 1.8), 6, 1.9, mix(hex('7c241d'), hex('b98a5a'), d.next() * 0.6), { gloss: 0.8, id: 8 }); }
  threads(q, 6, 6, 7, 14, 0, d, hex('461311'));
  return q;
}
const hair = (q: Clay, d: Dice, n: number, c1: Rgb, c2: Rgb, from: number, to: number) => { for (let i = 0; i < n; i++) { const a = d.in(from, to), r = d.in(0.8, 6), x = Math.cos(a) * r * 1.1 - 0.6, y = Math.sin(a) * r, l = d.in(2, 4.6), b = a + d.in(-0.5, 0.5), z = 1 + 8 * Math.sqrt(Math.max(0, 1 - (x / 8) ** 2 - (y / 7) ** 2)); q.limb(x, y, 0.55, z + 0.4, x + Math.cos(b) * l * 0.7, y + Math.sin(b) * l * 0.7, 0.2, Math.max(0.5, z - l * 0.6), dim(mix(c1, c2, d.next()), d.in(0.7, 1.15)), { gloss: 0.3, id: 2 }); } };
export function runnerHead() {
  const q = new Clay(30, 26), d = new Dice(75);
  // Thrown forward, mouth torn wide by what is pushing out of it.
  q.blob(6.4, 0, 3.8, 4.4, 0.6, 3, freshSkin, { id: 1, gloss: 0.18 }); q.blob(8.8, 0, 2.9, 3.4, 0.6, 1.4, hex('2a0708'), { gloss: 0.9 });
  for (let i = 0; i < 7; i++) q.blob(d.in(8, 12), d.in(-2.6, 2.6), d.in(0.9, 1.6), d.in(0.8, 1.3), 1.4, 1.4, mix(hex('8a231d'), hex('b98a5a'), d.next() * 0.5), { gloss: 0.9 });
  q.blob(0, 0, 7.6, 6.6, 1, 8, freshSkin, { id: 1, gloss: 0.15, rough: 0.4 });
  q.limb(6.4, -2.7, 1.2, 4.2, 6.4, 2.7, 1.2, 4.2, freshSkin, { id: 1 });
  for (const s of [-1, 1]) { q.blob(0.4, s * 6.8, 1.6, 1.1, 2.8, 1.4, freshSkin, { id: 1 }); q.blob(7.4, s * 2, 0.8, 0.8, 3.8, 0.7, hex('d8c9b0'), { gloss: 1, glow: 0.1 }); }
  hair(q, d, 190, hex('1c120b'), hex('4d3018'), 0.75, 5.5);
  threads(q, 4, -3, 4, 7, 0, d, hex('461311'));
  return q;
}
export function runnerFace() {
  const q = new Clay(26, 24), d = new Dice(77);
  for (let i = 0; i < 70; i++) { const a = d.in(-1.9, 1.9), x = 1 + Math.cos(a) * 6, y = Math.sin(a) * 5.9, l = d.in(1.5, 4); q.limb(x, y, 0.6, 3, x + Math.cos(a) * l, y + Math.sin(a) * l, 0.2, 0.8, dim(mix(hex('1c120b'), hex('4d3018'), d.next()), d.in(0.7, 1.1)), { gloss: 0.3 }); }
  q.blob(1, 0, 7.4, 6.2, 1, 6.6, freshSkin, { id: 1, gloss: 0.15 }); q.limb(-3, 0, 4.8, 1.2, -6.2, 0, 3.1, 1, freshSkin, { id: 1, gloss: 0.15 });
  for (const s of [-1, 1]) { q.crease(1, s * 1.4, 2, s * 4, 1.3, -1.8, 1, hex('2a1418')); q.blob(1.6, s * 2.6, 1, 0.9, 5.2, 0.9, hex('c4b8a0'), { gloss: 1 }); q.blob(1.7, s * 2.6, 0.4, 0.4, 6, 0.3, hex('100c0c'), { gloss: 1 }); q.limb(3.3, s * 1.2, 0.7, 6.6, 3.1, s * 4, 0.6, 5.6, hex('3a2415'), {}); }
  q.limb(2.2, 0, 0.75, 7, -1, 0, 1.1, 7.2, freshSkin, { id: 1 });
  q.blob(-4.4, 0, 2.6, 3, 5, 0.6, hex('2a0708'), { gloss: 0.9 });
  for (let i = 0; i < 9; i++) q.blob(-4.4 + d.in(-2.4, 2), d.in(-2.6, 2.6), d.in(0.8, 1.6), d.in(0.8, 1.4), 5.4, 1.8, mix(hex('8a231d'), hex('b98a5a'), d.next() * 0.5), { gloss: 0.9 });
  return q;
}
/** Bare from the shoulder, corded, and clawing. */
export function runnerArm() {
  const q = new Clay(66, 22), d = new Dice(79);
  tube(q, [[-22, 0, 5, 1], [-13, 0, 4.7, 1], [-4, 0, 3.6, 1], [2, 0, 3.8, 1], [11, 0, 2.6, 1]], freshSkin, { id: 5, gloss: 0.18, rough: 0.4 });
  q.crease(-18, 1.4, -6, 1.8, 0.8, -0.7, 5); q.crease(-1, -1, 9, -0.8, 0.7, -0.6, 5);
  q.blob(14, 0, 3.6, 3.3, 0.8, 2.6, freshSkin, { id: 5, gloss: 0.15 });
  for (let i = 0; i < 4; i++) { const y = -2.4 + i * 1.6, s = (i - 1.5) * 0.7; q.path([[15.6, y, 1.05, 2.2], [18.6, y + s, 0.95, 3.2], [20.6 - Math.abs(i - 1.4) * 0.7, y + s * 0.8, 0.7, 1.4]], freshSkin, { id: 5 }); q.blob(21 - Math.abs(i - 1.4) * 0.7, y + s * 0.8, 0.5, 0.45, 1.6, 0.5, hex('2a1512'), { gloss: 0.4 }); }
  q.path([[12.6, -2.4, 1.15, 2], [15.4, -4.6, 0.95, 1.8], [18, -5, 0.6, 0.9]], freshSkin, { id: 5 });
  q.paint((x, y, c) => { const k = smooth(7, 16, x + (fbm(x * 0.6, y * 0.6) - 0.5) * 9); return k > 0 ? mix(c, hex('400d0c'), k * 0.8) : undefined; });
  q.crease(-10, -2, -4, 1.4, 1, -1.4, 5, hex('5d1512'), 1);
  threads(q, -14, 0, 6, 16, 0, d, hex('3a1614'), 0.3);
  return q;
}

// --- the listener: its face has grown over, and it has grown ears instead ---
export function listenerTorso() {
  const q = new Clay(60, 60), d = new Dice(81), rag: Fill = (x, y, t) => dim(mix(hex('2b3031'), hex('4d4a3c'), smooth(0.5, 0.8, fbm(x * 0.2 + 8, y * 0.2)) * 0.6), 0.75 + fbm(x * 0.6, y * 0.6) * 0.4 + t.dome * 0.1);
  // Starved to a frame: hips, a ridge of spine, ribs, and shoulders like a yoke.
  tube(q, [[-17, 0, 7.6, 0], [-8, 0, 7.4, 0.6], [1, 0, 9.4, 1.6]], barkSkin, { id: 5, rough: 0.9, round: 0.85 });
  q.limb(1, -13.5, 5.6, 3, 1, 13.5, 5.6, 3, barkSkin, { id: 5, rough: 0.9 });
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) q.path([[-10 + i * 2.5, s * 1.6, 0.9, 7], [-9 + i * 2.5, s * 5, 1, 7.2], [-7.4 + i * 2.5, s * 8.4, 0.8, 4]], barkSkin, { id: 5 });
  for (let i = 0; i < 10; i++) q.blob(-17 + i * 2.5, Math.sin(i) * 0.4, 1.4, 1.9, 7.6 + i * 0.12, 2.2, bone, { id: 6, gloss: 0.25 });
  // What is left of a waistcoat.
  for (const s of [-1, 1]) { q.path([[-18, s * 6, 3.6, 2.4], [-9, s * 7, 3, 4.6], [0, s * 9.4, 3.4, 6.6], [6, s * 7.4, 2.4, 6]], rag, { id: 1, rough: 1 }); for (let i = 0; i < 9; i++) { const x = d.in(-19, 4); q.limb(x, s * 6, 1, 6, x + d.in(-3, 3), s * d.in(1.8, 4), 0.25, 7.6, rag, { id: 1 }); } }
  colony(q, [[-3, -9.5, 4], [2, -13, 3.6], [-9, -6, 3], [3, 9.5, 4.4], [-3, 12.6, 3.2], [-13, 5, 2.6], [7, 4, 2.6], [7, -5, 2.8]], 8.6, d);
  threads(q, -4, 0, 7, 14, 0, d, hex('6b5a35'));
  q.blob(8, 0, 4.4, 4.4, 6, 3, barkSkin, { id: 5 });
  return q;
}
export function listenerChest() {
  const q = new Clay(48, 50), d = new Dice(83);
  tube(q, [[-15, 0, 7.8, -0.5], [-6, 0, 7.4, -0.5], [3, 0, 10, 0]], barkSkin, { id: 5, rough: 0.9, round: 0.75 }); q.limb(6, -12.5, 5.6, 1.4, 6, 12.5, 5.6, 1.4, barkSkin, { id: 5, rough: 0.8 });
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) q.path([[7 - i * 2.8, s * 1.4, 0.9, 6.4], [6 - i * 2.8, s * 5, 1, 6], [3.6 - i * 2.8, s * 8.4, 0.7, 3]], barkSkin, { id: 5 });
  q.all((i, x, y) => { if (q.z[i] < 0) return; const h = Math.hypot((x + 9) / 5, y / 4) + (fbm(x * 0.6, y * 0.6) - 0.5) * 0.7; if (h < 0.9) { q.z[i] -= 2 * (1 - h) + 0.4; q.rgb.set(meat(x, y, { along: 0, across: 0, dome: 0.5 }), i * 3); q.gloss[i] = 0.85; q.id[i] = 7; } });
  colony(q, [[7, 9, 4.4], [2, 12, 3.2], [9, -8, 4], [4, -12.4, 3.2], [-2, 6, 2.6], [11, 2, 2.6]], 5.6, d); threads(q, 0, 0, 7, 12, 0, d, hex('6b5a35')); q.blob(13, 0, 4.2, 4.2, 2, 3, barkSkin, { id: 5 });
  return q;
}
/** Where a face was, plates of fungus closed like a fist. Two great cups stand where the ears were. */
export function listenerHead(up = false) {
  const q = new Clay(36, 40), d = new Dice(85);
  q.blob(-1, 0, 7.4, 6.6, 1, 7, barkSkin, { id: 1, rough: 0.8 });
  for (const s of [-1, 1]) {
    q.blob(-1.5, s * 11, 5.4, 6.2, 2.4, 5, (x, y, t) => mix(hex('8a6a36'), hex('bda468'), t.dome * 0.4 + 0.3 * Math.sin(Math.hypot(x + 1.5, y - s * 11) * 3)), { id: 9, rough: 0.6 }, s * 0.3);
    q.all((i, x, y) => { if (q.id[i] !== 9 || Math.sign(y) !== s) return; const e = Math.hypot((x + 0.5) / 3.9, (y - s * 11.4) / 4.6); if (e < 1) { q.z[i] -= 4.4 * (1 - e * e); q.rgb.set(mix(hex('140807'), hex('5b2c22'), e ** 2), i * 3); q.gloss[i] = 0.5; } });
    for (let i = 0; i < 7; i++) { const a = i * 0.9; q.limb(-0.5 + Math.cos(a) * 3.4, s * 11.4 + Math.sin(a) * 4, 0.3, 4, -0.5 + Math.cos(a) * 1.2, s * 11.4 + Math.sin(a) * 1.5, 0.25, 2.6, hex('a4776a'), { gloss: 0.4 }); }
  }
  const cx = up ? -1 : 3;
  for (let ring = 0; ring < 3; ring++) for (let i = 0, n = 9 - ring * 2; i < n; i++) { const a = i * TAU / n + ring * 0.5, r = 6.4 - ring * 2.2; shelf(q, cx + Math.cos(a) * r, Math.sin(a) * r * 0.92, 4 - ring * 0.5, a, 5 + ring * 2.2, d, 0.42 - ring * 0.11); }
  // A slit where it breathes.
  q.crease(cx - 2.4, -0.4, cx + 2.6, 0.5, 0.9, -2.4, undefined, hex('2a0708'), 1);
  for (let i = 0; i < 12; i++) q.blob(d.in(-7, 6), d.in(-6, 6), 0.6, 0.6, 10, 1, mix(hex('8a6a2a'), hex('e8d897'), d.next()), { gloss: 0.4 });
  return q;
}
/** Too long, and mostly fingers. */
export function listenerArm() {
  const q = new Clay(72, 24), d = new Dice(87);
  tube(q, [[-22, 0, 4.4, 1], [-12, 0, 3.4, 1], [-4, 0, 3.3, 1.2], [3, 0, 2.7, 1], [12, 0, 2, 1]], barkSkin, { id: 5, rough: 0.8 });
  q.path([[-23, 0, 5, 1], [-15, 0.2, 4.2, 1]], (x, y, t) => dim(hex('2f3433'), 0.75 + fbm(x * 0.6, y * 0.6) * 0.4 + t.dome * 0.1), { id: 1, rough: 0.9 });
  for (let i = 0; i < 12; i++) { const y = d.in(-3.6, 3.6); q.limb(-15, y, 0.8, 4, d.in(-13, -9), y * 0.8, 0.2, 3.4, dim(hex('2f3433'), d.in(0.7, 1.4)), { id: 1 }); }
  q.blob(14, 0, 3.1, 2.8, 0.8, 2.2, barkSkin, { id: 5 });
  for (let i = 0; i < 4; i++) { const y = -2 + i * 1.35, s = (i - 1.5) * 1.1, l = 11 - Math.abs(i - 1.4) * 1.4; q.path([[15, y, 0.95, 2], [15 + l * 0.45, y + s * 0.8, 0.8, 3], [15 + l * 0.8, y + s, 0.65, 2], [16 + l, y + s, 0.25, 0.8]], barkSkin, { id: 5 }); q.blob(15 + l * 0.45, y + s * 0.8, 1, 1, 3, 0.8, barkSkin, { id: 5 }); }
  q.path([[12.6, -2, 0.9, 2], [16, -4.8, 0.7, 2], [20, -5.8, 0.25, 0.8]], barkSkin, { id: 5 });
  colony(q, [[-6, 2.4, 2], [1, -2, 1.6], [-13, -3, 2.2]], 3, d); threads(q, -8, 0, 5, 16, 0, d, hex('6b5a35'));
  return q;
}
