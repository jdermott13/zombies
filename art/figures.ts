// The player and the infected, as parts seen from above. Forward is +x, and the right hand is +y.
import { Clay, Dice, clamp, dim, fbm, hex, mix, noise, smooth, type Fill, type Rgb } from './clay.ts';

const TAU = Math.PI * 2;
// --- materials ---
const cloth = (c: Rgb, worn: Rgb, scale = 1): Fill => (x, y, t) => {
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
const meat: Fill = (x, y, t) => {
  const k = noise(x * 1.7, y * 1.7), s = Math.sin(x * 2.2 + y * 1.1 + fbm(x * 0.5, y * 0.5) * 6);
  return dim(mix(mix(GORE, FLESH, k), hex('9c3329'), smooth(0.5, 1, s) * 0.5 * t.dome), 0.85 + 0.35 * t.dome);
};
const bone: Fill = (x, y, t) => dim(mix(hex('4a3420'), BONE, smooth(0.1, 0.75, t.dome)), 0.8 + noise(x * 2, y * 2) * 0.35);
const leather = (c: Rgb): Fill => (x, y, t) => dim(mix(c, dim(c, 1.8), smooth(0.7, 1, t.dome) * 0.35), 0.8 + fbm(x * 0.7, y * 0.7) * 0.45);
const steel = (c: Rgb = hex('5c6268')): Fill => (x, y, t) => dim(mix(c, hex('6b4a30'), smooth(0.56, 0.8, fbm(x * 0.6 + 5, y * 1.2)) * 0.6), 0.75 + t.dome * 0.45);
const wood = (c: Rgb, along: 'x' | 'y' = 'x'): Fill => (x, y, t) => {
  const u = along === 'x' ? x : y, v = along === 'x' ? y : x, g = Math.sin(v * 3.6 + fbm(u * 0.08, v * 0.6) * 14);
  return dim(c, 0.72 + 0.16 * g + 0.3 * t.dome + noise(u * 0.4, v * 3) * 0.2);
};

/** A bracket fungus: ringed shelves, dark at the root and pale at the lip. */
function shelf(q: Clay, x: number, y: number, r: number, a: number, z: number, d: Dice, dark = 0) {
  const squash = d.in(0.62, 0.85);
  q.blob(x, y, r, r * squash, z, r * 0.42, (px, py) => {
    const dx = px - x + Math.cos(a) * r * 0.7, dy = py - y + Math.sin(a) * r * 0.7, k = Math.hypot(dx, dy) / (r * 1.7), ring = Math.sin(k * 21 + noise(px, py) * 1.6);
    const c = mix(hex('3d220d'), hex('8f6722'), smooth(0.2, 0.75, k));
    return dim(mix(mix(c, hex('bba258'), smooth(0.82, 0.97, k)), hex('2c1b0e'), smooth(0.45, 1, ring) * 0.45 * (1 - smooth(0.85, 0.95, k))), 1 - dark);
  }, { gloss: 0.12, id: 9, rough: 0.5 }, a);
}
/** A clump of shelves crowding outward along a line. */
function colony(q: Clay, pts: [number, number, number][], z: number, d: Dice) {
  for (const [x, y, r] of pts) for (let i = 0; i < 3; i++) { const a = d.in(0, TAU), o = r * 0.55 * i / 2; shelf(q, x + Math.cos(a) * o, y + Math.sin(a) * o, r * (1 - i * 0.24), a, z + i * 1.2, d, 0.24 - i * 0.12); }
}
function threads(q: Clay, x: number, y: number, n: number, reach: number, z: number, d: Dice, fill: Fill = hex('8c3a2a'), gloss = 0.5) {
  for (let i = 0; i < n; i++) {
    let a = d.in(0, TAU), px = x, py = y, r = d.in(0.45, 0.85);
    for (let k = 0; k < 6; k++) { const l = reach / 6 * d.in(0.6, 1.3), nx = px + Math.cos(a) * l, ny = py + Math.sin(a) * l; const j = q.cols * Math.floor((py + q.h / 2) * 4) + Math.floor((px + q.w / 2) * 4), h = q.z[j]; if (!(h >= 0)) break; q.limb(px, py, r, h - 0.1, nx, ny, r * 0.8, h - 0.1, fill, { gloss, id: 8 }); px = nx; py = ny; r *= 0.82; a += d.in(-0.8, 0.8); }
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
  // Creases crowd where the elbow bends and thin out either side.
  for (let i = 0; i < 9; i++) { const x = -4 + (i - 4) * (1.3 + Math.abs(i - 4) * 0.35); q.crease(x + d.in(-0.6, 0.6), -5.2, x + d.in(-1.2, 1.2), 5.2, 0.5, (i % 2 ? 0.55 : -0.6) * (1.2 - Math.abs(i - 4) * 0.13), 1); }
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
export function boot(pants: Rgb, c: Rgb, seed: number, torn = false) {
  const q = new Clay(30, 14), d = new Dice(seed);
  q.limb(-11, 0, 4.9, 0.5, -2.5, 0, 4.2, 0.5, cloth(pants, dim(pants, 1.7)), { id: 1, rough: 0.8 });
  for (let i = 0; i < 5; i++) q.crease(-11 + i * 2, -5, -10 + i * 2, 5, 0.6, i % 2 ? 0.8 : -0.7, 1);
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
  for (let i = 0; i < 6; i++) q.crease(-20 + i * 2.4, -5.5, -20 + i * 2.4 + d.in(-1, 1), 5.5, 0.6, i % 2 ? 0.7 : -0.7, 1);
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
/** A whole leg for the fallen, straight: hip at -20, knee at 0, ankle at 19, toe past 28. */
export function shamblerLeg() {
  const q = new Clay(64, 18), d = new Dice(35), pants = hex('24262a'), boot = leather(hex('332417')), wool = cloth(pants, dim(pants, 1.7));
  q.path([[-22, 0, 6.2, 1], [-10, 0, 5.6, 1], [0, 0, 5, 1.2], [9, 0, 4.7, 1], [15, 0, 4.2, 0.8]], wool, { id: 1, rough: 0.8 });
  for (let i = 0; i < 9; i++) { const x = (i - 4) * (1.5 + Math.abs(i - 4) * 0.4); q.crease(x, -5.4, x + d.in(-1.5, 1.5), 5.4, 0.6, i % 2 ? 0.7 : -0.7, 1); }
  q.path([[13, 0, 3.7, 0.6], [20, 0, 3.6, 0.8], [27, 0.5, 3.1, 0.2]], boot, { id: 2, gloss: 0.25 });
  q.blob(20.5, 0, 3.4, 3.5, 1.4, 3, boot, { id: 2, gloss: 0.25 }); q.crease(24, -4, 24, 4, 0.4, -0.7, 2, hex('130d08'));
  for (let i = 0; i < 14; i++) { const y = d.in(-4, 4); q.limb(14.6, y, 0.7, 4.4 - Math.abs(y) * 0.5, d.in(16, 18.5), y + d.in(-0.8, 0.8), 0.2, 3.6 - Math.abs(y) * 0.4, dim(pants, d.in(0.7, 1.4)), { id: 1 }); }
  q.paint((x, y, c) => mix(c, hex('3b2f22'), smooth(0.5, 0.75, fbm(x * 0.35 + 3, y * 0.35)) * 0.6));
  return q;
}
/** Waist and seat of the trousers, which only show on a body lying down. The head is toward +x. */
export function shamblerHips() {
  const q = new Clay(32, 32), pants = hex('24262a'), wool = cloth(pants, dim(pants, 1.7)), d = new Dice(37);
  q.blob(1, 0, 13, 11, 1, 6, wool, { id: 1, rough: 0.9 }); for (const s of [-1, 1]) q.limb(-3, s * 5.4, 6.3, 1.5, -9, s * 5.8, 6, 1, wool, { id: 1, rough: 0.8 });
  for (let i = 0; i < 7; i++) q.crease(d.in(-8, 2), d.in(-9, 9), d.in(-10, 4), d.in(-9, 9), 0.6, i % 2 ? 0.8 : -0.8, 1);
  q.crease(5, 0, -13, 0, 0.6, -1.6, 1, hex('0f1012')); q.limb(6, -10, 1.3, 4.6, 6, 10, 1.3, 4.6, leather(hex('3a2716')), { id: 2, gloss: 0.3 });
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
export function trouser(c: Rgb, seed: number) {
  const q = new Clay(34, 14), d = new Dice(seed);
  q.path([[-15, 0, 5.6, 1], [0, 0, 4.9, 1.2], [15, 0, 4.2, 0.8]], cloth(c, dim(c, 1.7)), { id: 1, rough: 0.8 });
  for (let i = 0; i < 7; i++) { const x = (i - 3) * (2 + Math.abs(i - 3) * 0.5); q.crease(x, -5, x + d.in(-1.5, 1.5), 5, 0.6, i % 2 ? 0.7 : -0.7, 1); }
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
  const q = new Clay(38, 12), d = new Dice(57);
  q.path([[-15, 0, 3.9, 1], [-7, 0, 3, 1], [1, 0, 1.9, 1], [10, 0, 1.6, 0.8]], (x, y, t) => dim(fur(x, y, t), 1.25), { id: 1, rough: 0.5 }); q.blob(12.6, 0, 2.8, 2.3, 0.3, 2, fur, { id: 1 });
  for (let i = 0; i < 3; i++) q.limb(14, -1.3 + i * 1.3, 0.6, 1.2, 16.4, -1.5 + i * 1.5, 0.2, 0.4, hex('17120e'), { gloss: 0.5 });
  q.crease(-9, -1, -2, 1, 0.7, -1, 1, hex('5d1512')); void d;
  return q;
}
export function houndTail() {
  const q = new Clay(30, 10), d = new Dice(59);
  q.path([[-12, 0, 1.9, 1.4], [0, 0, 1.5, 1.4], [11, 0, 0.7, 1.2]], fur, { id: 1 });
  for (let i = 0; i < 34; i++) { const x = d.in(-10, 10), s = d.next() < 0.5 ? -1 : 1; q.limb(x, s * 1, 0.4, 1.8, x + d.in(1, 3), s * d.in(1.8, 3), 0.15, 1, dim(hex('3b2f22'), d.in(0.6, 1.3))); }
  return q;
}
