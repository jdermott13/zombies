// Things lying about the camp that are worth a second look: small ones for the world, and large ones to hold up close.
import { Clay, Dice, clamp, dim, fbm, hex, mix, noise, smooth, type Fill, type Rgb } from './clay.ts';
import { WORKER, bone, cloth, colony, leather, lyingLegs, playerHead, playerTorso, rifle, shamblerChest, shamblerFace, threads, tube } from './figures.ts';
import { grain, iron, soak } from './room.ts';

const TAU = Math.PI * 2;
const PAPER = hex('b9a77e'), INK = hex('2b211a'), BRASS = hex('a8853f');
const brass: Fill = (x, y, t) => dim(mix(BRASS, hex('4d4a2c'), smooth(0.5, 0.75, fbm(x * 0.35 + 3, y * 0.35)) * 0.7), 0.62 + t.dome * 0.6);
const barky = (seed: number): Fill => (x, y, t) => dim(mix(hex('241b13'), hex('5e4a36'), smooth(0.25, 0.8, noise(x * 0.22 + seed * 9, y * 0.9 + seed) * 0.6 + noise(x * 0.6, y * 2 + seed) * 0.4)), 0.8 + t.dome * 0.25);
export const moss = (q: Clay, seed: number, much: number) => q.all((i, x, y) => {
  if (q.z[i] < 0) return;
  const k = smooth(1 - much, 1.12 - much, fbm(x * 0.13 + seed * 5, y * 0.13 + seed));
  if (k <= 0) return;
  const c = dim(hex('363c20'), 0.55 + noise(x * 1.7, y * 1.7) * 0.7);
  q.z[i] += k * 0.9 * noise(x * 2, y * 2); q.gloss[i] *= 1 - k;
  for (let e = 0; e < 3; e++) q.rgb[i * 3 + e] += (c[e] - q.rgb[i * 3 + e]) * k * 0.85;
});
/** Sets one finished piece into another, turned and lifted. */
export const press = (q: Clay, p: Clay, x: number, y: number, a = 0, lift = 0, flat = 1) => {
  const c = Math.cos(a), s = Math.sin(a), r = Math.hypot(p.w, p.h) / 2;
  q.each(x - r, y - r, x + r, y + r, (i, px, py) => {
    const dx = px - x, dy = py - y, u = Math.floor((dx * c + dy * s + p.w / 2) * 4), v = Math.floor((dy * c - dx * s + p.h / 2) * 4);
    if (u < 0 || v < 0 || u >= p.cols || v >= p.rows) return;
    const j = v * p.cols + u, z = p.z[j] * flat + lift;
    if (p.z[j] < 0 || z <= q.z[i]) return;
    q.z[i] = z; q.gloss[i] = p.gloss[j]; q.glow[i] = p.glow[j]; q.id[i] = p.id[j];
    for (let e = 0; e < 3; e++) q.rgb[i * 3 + e] = p.rgb[j * 3 + e];
  });
};

// --- small, for the world ---
/** One stroke of a knife in wood. Drawn across the grain. */
function stroke(seed: number) {
  const q = new Clay(5, 13), d = new Dice(800 + seed), lean = d.in(-0.6, 0.6);
  q.limb(-lean, -5, 1.15, 0.2, lean, 5, 0.8, 0.2, hex('a58a5e'), { round: 0.5 });
  q.limb(-lean, -4.8, 0.62, 0.9, lean, 4.7, 0.4, 0.9, hex('15100b'), { round: 0.3 });
  return q;
}
/** A door still whole, seen from above: heavy boards edge on, iron across them. */
function doorFast() {
  const q = new Clay(90, 24), d = new Dice(833);
  for (let i = 0; i < 7; i++) { const x = -36 + i * 12, tone = d.in(0.8, 1.15); q.slab(x, 0, 5.7, 6.6, 36, 6, 1.2, (u, v) => dim(mix(hex('6b5233'), hex('3a2918'), noise(u * 0.5 + i * 7, v * 2.4)), tone)); }
  for (const x of [-27, 27]) { q.slab(x, 0, 3, 7.8, 41, 3, 0.8, iron(), { gloss: 0.5 }); for (const y of [-5, 5]) q.blob(x, y, 1.3, 1.3, 44, 1.4, hex('70685a'), { gloss: 0.8 }); }
  q.slab(0, 8, 9, 1.8, 30, 5, 0.6, iron(), { gloss: 0.6 });
  return q;
}
/** Someone face down in a long coat. They have been here a good while. */
function sleeper() {
  const q = new Clay(132, 92), d = new Dice(811), coat = cloth(hex('352f22'), hex('6e5b39')), glove = leather(hex('4a3420'));
  const at = 12;
  press(q, lyingLegs(1, 0, { c: hex('2a2922'), pants: cloth(hex('2a2922'), hex('4b4636')), shoe: leather(hex('402917')) }), at - 42, 0);
  press(q, rifle(), at + 30, 27, -0.5, 0, 0.7);
  for (const [pts, hand] of [
    [[[8, 12, 5.8, 2], [18, 21, 5, 1.4], [30, 23, 3.8, 1]], [36, 23]],
    [[[8, -12, 5.8, 2], [0, -24, 5, 1.4], [-11, -27, 3.8, 1]], [-17, -28.5]],
  ] as const) {
    tube(q, pts.map(([x, y, r, z]) => [x + at, y, r, z] as const), coat, { id: 1, rough: 0.9 });
    const a = Math.atan2(hand[1] - pts[2][1], hand[0] - pts[2][0]), hx = hand[0] + at, hy = hand[1];
    q.blob(hx, hy, 4.6, 3.7, 0.8, 3, glove, { id: 3, gloss: 0.15 }, a);
    for (let i = 0; i < 4; i++) { const o = (i - 1.5) * 1.6, b = a + (i - 1.5) * 0.16; q.limb(hx + Math.cos(a) * 3 - Math.sin(a) * o, hy + Math.sin(a) * 3 + Math.cos(a) * o, 0.95, 1.6, hx + Math.cos(b) * 7.4 - Math.sin(a) * o, hy + Math.sin(b) * 7.4 + Math.cos(a) * o, 0.75, 0.8, i > 1 ? bone : glove, { id: 3, gloss: 0.15 }); }
  }
  press(q, playerTorso(), at + 2, 0, 0, 0.6, 0.85);
  press(q, playerHead(), at + 20, 2.4, 0.45, 1);
  // Damp, leaf mould and slow growth have had their time with it.
  q.paint((x, y, c) => { const g = (c[0] + c[1] + c[2]) / 3; return dim(mix(c, [g * 0.98, g, g * 0.9], 0.4), 0.72 + fbm(x * 0.15, y * 0.15) * 0.35); });
  soak(q, at + 4, 7, 11, 0.55, 6);
  moss(q, 7, 0.4);
  colony(q, [[at - 6, 13, 4.2], [at - 11, 15, 3], [at + 12, -14, 3.2]], 6, d);
  for (let i = 0; i < 16; i++) { const x = d.in(-52, 40), y = d.in(-22, 22), a = d.in(0, TAU), j = Math.floor((y + 46) * 4) * q.cols + Math.floor((x + 66) * 4), z = q.z[j]; if (z >= 0) q.blob(x, y, 2.6, 1.2, z, 0.8, dim(mix(hex('5a3d1e'), hex('3a3a1d'), d.next()), d.in(0.6, 1.1)), {}, a); }
  return q;
}
/** A worker on his back, one arm flung out with the palm up. */
function paid() {
  const q = new Clay(124, 100), d = new Dice(821), skin: Fill = (x, y, t) => dim(mix(hex('5b5f4a'), hex('4a3d4a'), smooth(0.5, 0.78, fbm(x * 0.3 + 40, y * 0.3)) * 0.7), 0.86 + t.dome * 0.2), shirt = cloth(hex('4a221c'), hex('2a1a16'));
  const at = 10;
  press(q, lyingLegs(0, 0, WORKER), at - 42, 0);
  tube(q, [[at + 8, -12, 5.6, 2], [at - 3, -21, 5, 1.4], [at - 12, -14, 4, 4], [at - 8, -5, 3.4, 8]], shirt, { id: 1, rough: 0.8 });
  q.blob(at - 6, -2, 3.8, 3.4, 8, 3, skin, { id: 5, gloss: 0.12 });
  tube(q, [[at + 8, 12, 5.6, 2], [at + 13, 23, 4.6, 1.2], [at + 17, 32, 3.4, 1]], shirt, { id: 1, rough: 0.8 });
  tube(q, [[at + 16, 30, 3.2, 1], [at + 18, 36, 2.6, 1]], skin, { id: 5 });
  // The open hand, bigger than life by a hair so it can be read from above.
  const hx = at + 19, hy = 40.5;
  q.blob(hx, hy, 4.4, 4.9, 0.8, 2.6, skin, { id: 5, gloss: 0.15 });
  for (let i = 0; i < 4; i++) { const x = hx - 3 + i * 2; q.path([[x, hy + 3.6, 1.05, 1.8], [x + (i - 1.5) * 0.5, hy + 6.4, 0.95, 2.4], [x + (i - 1.5) * 0.4, hy + 8, 0.75, 3]], skin, { id: 5, gloss: 0.15 }); }
  q.path([[hx - 3.4, hy - 1, 1.2, 1.8], [hx - 6.4, hy + 1.6, 0.9, 1.6]], skin, { id: 5 });
  q.blob(hx, hy, 2.7, 2.7, 3, 0.9, (x, y) => Math.hypot(x - hx, y - hy) > 2 ? hex('6f7a78') : hex('a9b3ae'), { gloss: 1, id: 6 });
  press(q, shamblerChest(), at, 0, 0, 1.5);
  press(q, shamblerFace(), at + 20, 1, 0.3, 2);
  soak(q, at - 4, 6, 9, 0.7, 3);
  threads(q, hx, hy - 3, 5, 9, 0, d);
  moss(q, 12, 0.3);
  return q;
}
/** A folded sheet, held down by a stone. */
function sheetSmall(seed: number) {
  const q = new Clay(34, 28), d = new Dice(830 + seed);
  leaf(q, 13.5, 10, d, 0.25);
  const n = 3 + seed;
  for (let k = 0; k < n; k++) { const y = -7 + k * 14 / n, w = d.in(1, 3); for (let x = -12; x < 11; x += 1) q.crease(x, y + Math.sin(x * 0.4 + k * 2 + seed) * w, x + 1, y + Math.sin((x + 1) * 0.4 + k * 2 + seed) * w, 0.32, 0, undefined, INK, 1); }
  q.blob(10, -6.5, 4.4, 3.6, 0.6, 5, (x, y, t) => dim(hex('565750'), 0.6 + fbm(x * 0.5, y * 0.5) * 0.7 + t.dome * 0.2), { rough: 1.2, id: 3 }, 0.5);
  return q;
}
/** On its side: a tapering dimpled cup with a rolled rim, `k` times life size. */
export function thimble(k: number) {
  const q = new Clay(18 * k, 14 * k), d = new Dice(840), fine = k > 2;
  q.all((i, px, py) => {
    const x = px / k, y = py / k, rim = -6 - 0.9 * Math.sqrt(Math.max(0, 1 - (y / 5.4) ** 2));
    const band = Math.exp(-(((x + 6) / 0.62) ** 2)) * 0.75, r = x < 1.5 ? 4.7 - (x + 6) * 0.1 + band : 3.95 * Math.sqrt(Math.max(0, 1 - ((x - 1.5) / 5.4) ** 2.4));
    if (x < rim || Math.abs(y) >= r) return;
    const round = Math.sqrt(1 - (y / r) ** 2);
    let z = r * round;
    let c = brass(px, py, { along: 0, across: 0, dome: round });
    if (fine) {
      // Rows of dimples up to a plain band, and a hole worn through near the tip.
      const v = Math.asin(clamp(y / r, -1, 1)) * 4.2, u = x + 3.4, row = Math.round(u / 0.9), off = (row & 1) * 0.45, du = u - row * 0.9, dv = v - off - Math.round((v - off) / 0.9) * 0.9, pit = u > 0 ? Math.exp(-((du * du + dv * dv) / 0.055)) : 0;
      z -= pit * 0.3; c = mix(c, hex('3a2d12'), pit * 0.75);
      const groove = Math.exp(-(((x + 4.4) / 0.13) ** 2)) + Math.exp(-(((x + 3.9) / 0.1) ** 2)); z -= groove * 0.2; c = mix(c, hex('3a2d12'), Math.min(1, groove) * 0.7);
      if (Math.hypot((x - 4.6) / 1.1, y + 1) < 0.8 + (noise(px * 0.6, py * 0.6) - 0.5) * 0.7) { z -= 1.2; c = hex('0d0a07'); }
    }
    q.z[i] = Math.max(0.1, z * k); q.rgb.set(c, i * 3); q.gloss[i] = 0.95; q.id[i] = 1;
  });
  if (fine) for (let i = 0; i < 18; i++) { const x = d.in(-5, 4) * k, y = d.in(-3, 3) * k; q.crease(x, y, x + d.in(-1.4, 1.4) * k, y + d.in(-1, 1) * k, 0.3, -0.2, 1, hex('e0c684'), 0.6); }
  return q;
}
/** A big old stump, cut clean across. */
function table() {
  const q = new Clay(124, 124), d = new Dice(851);
  for (let i = 0; i < 9; i++) { const a = i * TAU / 9 + d.in(-0.2, 0.2), b = a + d.in(-0.3, 0.3), l = d.in(48, 60), w = d.in(6, 10); tube(q, [[Math.cos(a) * 28, Math.sin(a) * 28, w + 6, 2], [Math.cos(a) * 41, Math.sin(a) * 41, w, 1], [Math.cos(b) * l, Math.sin(b) * l, w * 0.45, 0]], barky(3), { id: 1, rough: 1.4 }); }
  q.blob(0, 0, 41, 40, 3, 13, barky(6), { id: 1, rough: 2.4 });
  q.all((i, x, y) => {
    const a = Math.atan2(y, x), r = Math.hypot(x, y) / (35.5 + 1.1 * Math.sin(a * 3 + 1) + 0.6 * Math.sin(a * 7)); if (r > 1) return;
    // Its face is one even, pale surface, faintly damp and swollen toward its edge.
    const lip = smooth(0.8, 0.94, r) * (1 - smooth(0.96, 1, r)), k = fbm(x * 0.05 + 4, y * 0.05), fine = noise(x * 1.8, y * 1.8);
    q.z[i] = 16 + 2.4 * (1 - r * r) + lip * 0.9 + fine * 0.25;
    q.rgb.set(dim(mix(mix(hex('8f7350'), hex('855f49'), k), hex('4b3527'), smooth(0.9, 1, r) * 0.8), 0.86 + fine * 0.1), i * 3);
    q.gloss[i] = 0.3 + 0.25 * k; q.id[i] = 2;
  });
  colony(q, [[36, 14, 5], [31, 24, 4]], 9, d);
  return q;
}
/** A steam whistle on its pipe, seen from above. The lever is drawn apart, because it moves. */
function whistle() {
  const q = new Clay(56, 22);
  q.limb(-26, 0, 2.6, 4, 6, 0, 2.6, 4, iron(), { gloss: 0.5 });
  for (const x of [-22, -6]) q.slab(x, 0, 1.6, 4.6, 5, 4, 0.8, iron(hex('4a4335')), { gloss: 0.5 });
  q.blob(10, 0, 8.4, 8.4, 4, 8, brass, { id: 1, gloss: 0.9 }); q.blob(10, 0, 5.6, 5.6, 12, 4, brass, { id: 2, gloss: 1 }); q.blob(10, 0, 1.6, 1.6, 16, 2, brass, { gloss: 1 });
  q.all((i, x, y) => { const r = Math.hypot(x - 10, y); if (q.z[i] >= 0 && r > 5.9 && r < 6.9) { q.z[i] -= 2; q.rgb.set(hex('120f0a'), i * 3); } });
  return q;
}
function lever() {
  const q = new Clay(34, 12);
  q.limb(-15, 0, 1.5, 8, 14, 0, 1.1, 8, iron(hex('565b5c')), { gloss: 0.7 });
  q.blob(-15, 0, 2.6, 2.6, 8, 3, brass, { gloss: 0.9 });
  q.path([[13, -2, 0.6, 9], [15, 0, 0.6, 9.6], [13, 2, 0.6, 9]], hex('8c7a52'), {});
  return q;
}
/** The end of the rope, with a turned handle worn pale by hands. */
function pull() {
  const q = new Clay(22, 12);
  const rope: Fill = (x, y, t) => dim(hex('8c7a52'), 0.6 + 0.3 * Math.sin((x + y) * 3.2) + t.dome * 0.3);
  q.path([[-9, 1, 0.9, 6], [-6, -0.6, 0.9, 5], [-3, 0, 0.9, 4.4]], rope);
  q.limb(0, -4, 1.7, 3, 0, 4, 1.7, 3, grain(hex('86663e'), 3), { gloss: 0.45 }); q.blob(0, 0, 2.2, 2.2, 3, 2.4, rope);
  return q;
}
/** A ring in the floor, a short chain and an open cuff. */
function shackle() {
  const q = new Clay(44, 26), d = new Dice(861), rust = iron(hex('43413c'));
  q.slab(-15, 0, 5, 5, 0.4, 1.6, 0.8, rust, { gloss: 0.4 });
  const ring = (cx: number, cy: number, r: number, w: number, z: number, from = 0, to = TAU, squash = 1, a0 = 0) => { const n = 14, pt = (k: number) => { const a = from + (to - from) * k / n, u = Math.cos(a) * r, v = Math.sin(a) * r * squash; return [cx + u * Math.cos(a0) - v * Math.sin(a0), cy + u * Math.sin(a0) + v * Math.cos(a0), w, z] as const; }; for (let k = 0; k < n; k++) q.limb(...pt(k), ...pt(k + 1), rust, { gloss: 0.6 }); };
  ring(-15, 0, 3.1, 0.8, 2);
  let x = -11.5, y = 0, a = 0.3;
  for (let i = 0; i < 7; i++) { ring(x + Math.cos(a) * 1.7, y + Math.sin(a) * 1.7, 1.9, 0.5, 1 + (i % 2), 0, TAU, i % 2 ? 0.3 : 0.7, a); x += Math.cos(a) * 3; y += Math.sin(a) * 3; a += d.in(-0.9, 0.7); }
  ring(x + 5, y, 4.6, 1.3, 1.4, 0.5, TAU - 0.7, 0.94, Math.PI * 0.2);
  return q;
}
/** A horse collar, straw coming out of its seams. */
function collar() {
  const q = new Clay(34, 26), hide = leather(hex('4a2f1c')), d = new Dice(871), pts = Array.from({ length: 15 }, (_, k) => { const a = 0.35 + k * (TAU - 0.7) / 14; return [Math.cos(a) * 11.5, Math.sin(a) * 8.6, 3 - 0.7 * Math.cos(a), 1.5] as const; });
  tube(q, pts, hide, { id: 1, gloss: 0.35, rough: 0.6 });
  tube(q, pts.map(([x, y]) => [x * 0.99, y * 0.99, 0.7, 5.2] as const), iron(hex('6a6250')), { gloss: 0.8 });
  for (let i = 0; i < 14; i++) { const x = d.in(-12, -8), y = d.in(-5, 4); q.limb(x, y, 0.35, 3.4, x + d.in(-4, 1), y + d.in(-3, 3), 0.2, 1.5, hex('a08a4c')); }
  return q;
}

// --- held up close ---
/** Old paper: creased from folding, foxed, gnawed along its edges. */
export function leaf(q: Clay, hw: number, hh: number, d: Dice, k = 1) {
  const o = d.in(0, 50);
  q.each(-hw, -hh, hw, hh, (i, x, y) => {
    const e = Math.min(hw - Math.abs(x), hh - Math.abs(y)) - (fbm(x * 0.16 / k + o, y * 0.16 / k) - 0.3) * 3.4 * k; if (e < 0) return;
    const stain = fbm(x * 0.035 / k + o, y * 0.035 / k + 9), ring = Math.abs(stain - 0.52), fox = smooth(0.74, 0.82, noise(x * 0.4 + o, y * 0.4));
    let c: Rgb = mix(PAPER, hex('6d5531'), smooth(0.52, 0.72, stain) * 0.55 + (1 - smooth(0.006, 0.02, ring)) * 0.3);
    c = mix(c, hex('5a3c1f'), fox * 0.35 + (1 - smooth(0, 4 * k, e)) * 0.45);
    q.z[i] = 0.7 + noise(x * 0.09 / k, y * 0.09 / k) * 1.6 * k; q.rgb.set(dim(c, 0.9 + noise(x * 2.4, y * 2.4) * 0.12), i * 3); q.id[i] = 1;
  });
  for (const x of [-hw / 3, hw / 3]) q.crease(x, -hh, x + d.in(-1, 1) * k, hh, 0.7 * k, d.next() < 0.5 ? 0.9 * k : -0.9 * k, 1, hex('7a6540'), 0.55);
  q.crease(-hw, d.in(-1, 1), hw, d.in(-1, 1), 0.7 * k, -0.9 * k, 1, hex('7a6540'), 0.55);
}
export type P = readonly [number, number];
/** A pen that skips and swells. */
export const pen = (q: Clay, d: Dice, pts: readonly P[], w = 0.42, c: Rgb = INK) => {
  for (let i = 0; i + 1 < pts.length; i++) {
    const [a, b] = [pts[i], pts[i + 1]], r = w * d.in(0.75, 1.25), dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy || 1e-6;
    q.paint((x, y, k) => { const t = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / l), e = Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t) / r; return e < 1.6 ? mix(c, k, smooth(0.7, 1.6, e) * 0.9 + 0.08) : undefined; }, [Math.min(a[0], b[0]) - 1.5, Math.min(a[1], b[1]) - 1.5, Math.max(a[0], b[0]) + 1.5, Math.max(a[1], b[1]) + 1.5]);
  }
};
export const curve = (pts: readonly P[], wob: number, d: Dice): P[] => {
  const out: P[] = [], g = (i: number) => pts[clamp(i, 0, pts.length - 1)];
  for (let i = 0; i + 1 < pts.length; i++) for (let k = 0; k < 10; k++) { const t = k / 10, m = [0, 1].map((e) => 0.5 * (2 * g(i)[e] + (g(i + 1)[e] - g(i - 1)[e]) * t + (2 * g(i - 1)[e] - 5 * g(i)[e] + 4 * g(i + 1)[e] - g(i + 2)[e]) * t * t + (3 * g(i)[e] - g(i - 1)[e] - 3 * g(i + 1)[e] + g(i + 2)[e]) * t ** 3)); out.push([m[0] + d.in(-wob, wob), m[1] + d.in(-wob, wob)]); }
  return [...out, pts[pts.length - 1]];
};
/** How each of the surveyor's sheets draws the place: ridge, creek, pond, road and roofs. */
const SURVEYS = [
  { hill: [-42, -22, 19, 12], pond: [40, 12, 13, 9], creek: [[14, -30], [26, -14], [33, 4]], out: [[50, 18], [66, 26]], road: [[-66, 30], [-30, 26], [8, 33], [38, 30], [66, 36]], huts: [[-44, 17, 0.1], [-8, 22, -0.1], [22, 22, 0.2], [27, 14, 0.7]], ticks: 7 },
  { hill: [38, 20, 17, 13], pond: [-38, -14, 12, 10], creek: [[-4, -34], [-22, -31], [-34, -24]], out: [[-46, -6], [-56, 14], [-66, 20]], road: [[66, -30], [40, -30], [8, -26], [-14, -8], [-30, 22], [-66, 34]], huts: [[52, -37, 0.1], [22, -36, -0.1], [-20, 29, 0.6], [-46, 38, 0.2]], ticks: 11 },
  { hill: [-40, 20, 21, 12], pond: [30, -26, 14, 8], creek: [[24, 6], [36, -4], [34, -17]], out: [[43, -30], [66, -34]], road: [[-20, -46], [-26, -24], [-52, -8], [-66, -4]], huts: [[-34, -32, 1.3], [-14, -36, 1.5], [-46, -20, 0.7], [44, 22, 0.1]], ticks: 9 },
] as const;
/** The part that every sheet shares, in the same place on the paper. */
const SAME: P = [4, 3];
function survey(k: 0 | 1 | 2) {
  const q = new Clay(148, 104), d = new Dice(880 + k), s = SURVEYS[k], faded = mix(INK, hex('5c3b22'), 0.45);
  leaf(q, 72, 50, d);
  // A ruled frame, and a scale nobody finished.
  for (const o of [0, 1.8]) pen(q, d, [[-67 + o, -45 + o], [67 - o, -45.4 + o], [67.3 - o, 45 - o], [-67 + o, 45.2 - o], [-67 + o, -45 + o]], o ? 0.28 : 0.45);
  for (let i = 0; i <= s.ticks; i++) pen(q, d, [[-60 + i * 4, 41], [-60 + i * 4, i % 5 ? 39.6 : 38]], 0.3); pen(q, d, [[-60, 41], [-60 + s.ticks * 4, 41]], 0.35);
  const [hx, hy, hw, hh] = s.hill;
  for (let r = 1; r > 0.2; r -= 0.2) pen(q, d, Array.from({ length: 34 }, (_, i): P => { const a = i * TAU / 33, w = r * (1 + 0.2 * (noise(Math.cos(a) * 1.4 + 9 + k, Math.sin(a) * 1.4 + 9) - 0.5)); return [hx + Math.cos(a) * hw * w, hy + Math.sin(a) * hh * w]; }), 0.3, faded);
  for (let i = 0; i < 34; i++) { const a = i * TAU / 34; pen(q, d, [[hx + Math.cos(a) * hw * 1.05, hy + Math.sin(a) * hh * 1.05], [hx + Math.cos(a) * hw * 1.2, hy + Math.sin(a) * hh * 1.22]], 0.24, faded); }
  const [px, py, pw, ph] = s.pond, blue = hex('3a4a4c');
  for (let r = 1; r > 0.3; r -= 0.23) pen(q, d, Array.from({ length: 28 }, (_, i): P => { const a = i * TAU / 27; return [px + Math.cos(a) * pw * r * (1 + 0.1 * Math.sin(a * 3 + k)), py + Math.sin(a) * ph * r]; }), r === 1 ? 0.45 : 0.24, blue);
  for (const o of [-0.7, 0.7]) { pen(q, d, curve(s.creek.map(([x, y]): P => [x + o, y + o * 0.5]), 0.25, d), 0.3, blue); pen(q, d, curve([[px, py + o] as P, ...s.out.map(([x, y]): P => [x, y + o])].slice(1), 0.25, d), 0.3, blue); }
  for (const o of [-1.3, 1.3]) { const c = curve(s.road.map(([x, y]): P => [x, y + o]), 0.12, d); for (let i = 0; i + 2 < c.length; i += 3) pen(q, d, c.slice(i, i + 3), 0.3); }
  for (const [x, y, a] of s.huts) { const c = Math.cos(a), n = Math.sin(a), at = (u: number, v: number): P => [x + u * c - v * n, y + u * n + v * c]; pen(q, d, [at(-3.6, -2), at(3.6, -2), at(3.6, 2), at(-3.6, 2), at(-3.6, -2)], 0.42); for (let i = -3; i < 3; i++) pen(q, d, [at(i, 2), at(i + 1, -2)], 0.2); }
  // Woods, sketched in wherever there was room.
  for (let i = 0; i < 150; i++) { const x = d.in(-63, 63), y = d.in(-41, 36); if (Math.hypot((x - hx) / hw, (y - hy) / hh) < 1.45 || Math.hypot((x - px) / pw, (y - py) / ph) < 1.35 || Math.hypot(x - SAME[0], y - SAME[1]) < 19 || s.huts.some((h) => Math.hypot(h[0] - x, h[1] - y) < 7) || [s.road, s.creek, s.out].some((l) => l.some((p, j) => { const n = l[j + 1]; if (!n) return false; const dx = n[0] - p[0], dy = n[1] - p[1], t = clamp(((x - p[0]) * dx + (y - p[1]) * dy) / (dx * dx + dy * dy)); return Math.hypot(x - p[0] - dx * t, y - p[1] - dy * t) < 5; }))) continue; pen(q, d, [[x - 1.2, y + 1], [x, y - 1.6], [x + 1.2, y + 1]], 0.26, faded); }
  const ring = new Dice(9);
  for (let i = 0; i < 9; i++) { const a = i * TAU / 9 + ring.in(-0.15, 0.15), r = ring.in(11, 14), x = SAME[0] + Math.cos(a) * r, y = SAME[1] + Math.sin(a) * r * 0.86, w = ring.in(1.6, 2.6); pen(q, d, Array.from({ length: 12 }, (_, j): P => [x + Math.cos(j * TAU / 11) * w, y + Math.sin(j * TAU / 11) * w]), 0.36); }
  const [mx, my] = SAME, hand = [0.4, 1.1, 0.75][k];
  for (const o of [0, 0.5]) { pen(q, d, [[mx - 2.4, my - 2 + o], [mx + 2.3, my + 2.2]], 0.5); pen(q, d, [[mx + 2.4, my - 2.2], [mx - 2.2, my + 2 - o]], 0.5); }
  // A few lines gone over again and again, then struck out.
  const sx = [40, -58, 44][k], sy = [-36, 24, 34][k];
  for (let l = 0; l < 3; l++) { const c: P[] = []; for (let i = 0; i < 26 - l * 7; i++) c.push([sx + i * 0.8, sy + l * 2.6 + (noise(i * 0.9 + l * 7, k * 3 + 1) - 0.5) * 2.6]); pen(q, d, c, 0.26, faded); }
  pen(q, d, [[sx - 1, sy + hand], [sx + 20, sy + 3 - hand]], 0.4);
  if (k === 1) soak(q, 58, 34, 9, 0.6, 3);
  return q;
}
/** An open hand, seen the way you would see it kneeling. */
function palm() {
  const q = new Clay(124, 100), d = new Dice(891);
  const skin: Fill = (x, y, t) => { const g = Math.sin((x * 0.16 + fbm(x * 0.05, y * 0.12) * 9 + y * 0.35) * 2), k = fbm(x * 0.09 + 40, y * 0.09); return dim(mix(mix(hex('6a6a53'), hex('4c3f49'), smooth(0.48, 0.76, k) * 0.7), hex('4a4433'), smooth(0.72, 0.98, g) * 0.4), 0.8 + t.dome * 0.25); };
  const s = { id: 5, gloss: 0.16, rough: 0.7, grain: 0.3 }, cx = 2, cy = 4;
  tube(q, [[-62, 6, 15, 0], [-40, 5, 13.5, 0], [-24, 4, 15, 0]], skin, s);
  q.blob(-4, 3, 27, 25, 0, 15, skin, s); q.blob(-10, -14, 17, 11, 3, 13, skin, s, 0.5); q.blob(-10, 18, 17, 10, 2, 11, skin, s, -0.2); for (let i = 0; i < 4; i++) q.blob(17, -13 + i * 10.6, 8.4, 6.4, 3, 12, skin, s);
  // The hollow of the hand, and its lines.
  q.shape((x, y, z) => z - 6 * Math.exp(-(((x - cx) / 15) ** 2 + ((y - cy) / 12) ** 2)));
  for (const [y, l, b, w] of [[-14, 25, 5, 5.6], [-3.4, 29, 2, 5.9], [7.4, 27, -2, 5.6], [18, 21, -6, 4.8]] as const) {
    tube(q, [[18, y, w + 0.8, 3], [20 + l * 0.42, y - b * 0.2, w, 7], [20 + l * 0.8, y - b * 0.5, w * 0.92, 9], [20 + l, y - b * 0.4, w * 0.74, 12]], skin, s);
    for (const u of [0.36, 0.72]) for (const o of [-0.8, 0.8]) q.crease(20 + l * u + o, y - w, 20 + l * u + o * 0.4, y + w * 0.9, 0.5, -1.3, 5, hex('2b2320'), 0.7);
    q.blob(20 + l + 3, y - b * 0.4, 3, w * 0.5, 13, 2.4, dim(hex('8f8763'), 0.8), { gloss: 0.4, id: 6 });
  }
  tube(q, [[-16, -16, 8.4, 4], [-4, -30, 7, 5], [10, -36, 5.8, 6], [19, -37, 4, 7]], skin, s);
  for (const o of [-0.8, 0.8]) q.crease(-1 + o, -36, 3 + o, -25, 0.5, -1.2, 5, hex('2b2320'), 0.7);
  for (const [a, b, c, e] of [[-20, -8, 2, -11], [-18, 14, 16, -8], [-14, 20, 18, 9], [-24, -2, -8, 20]] as const) q.crease(a, b, c, e, 0.9, -1.6, 5, hex('2b2320'), 0.6);
  // The company's coin, and the skin that has come up over its rim.
  const r0 = 11.4;
  q.all((i, x, y) => {
    const dx = x - cx, dy = y - cy, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx), over = r0 - 0.6 - 3 * Math.max(0, Math.sin(a * 2 + 0.6)) ** 3 - (noise(Math.cos(a) * 5 + 9, Math.sin(a) * 5 + 9) - 0.5) * 1.6;
    if (r < over) {
      const milled = r > r0 - 2.4, sign = Math.max(Math.abs(dx), Math.abs(dy)), bar = Math.abs(dx) < 1.1 && Math.abs(dy) < 5.4 || Math.abs(dy) < 1 && Math.abs(dx) < 4 || Math.abs(Math.abs(dx) - 4) < 0.9 && Math.abs(dy) < 5.4;
      q.z[i] = 13 + (milled ? 1.2 : 0) + (bar && sign < 6 ? 0.9 : 0) - Math.exp(-((over - r) ** 2)) * 1.6;
      q.rgb.set(dim(mix(hex('8f9a94'), hex('4d4638'), smooth(0.5, 0.75, fbm(x * 0.4, y * 0.4)) * 0.7), bar || milled ? 1.05 : 0.8), i * 3); q.gloss[i] = 0.95; q.id[i] = 6;
    } else if (r < 21) {
      const k = 1 - smooth(over, 21, r), ridge = Math.sin(a * 23 + noise(r * 0.3, a * 2) * 5);
      q.z[i] = Math.max(q.z[i], 9) + Math.exp(-(((r - over - 1.6) / 1.8) ** 2)) * 4.4 + ridge * 0.7 * k;
      const c = mix(hex('74573f'), hex('5e2a22'), smooth(0.3, 0.9, ridge * 0.5 + 0.5));
      for (let e = 0; e < 3; e++) q.rgb[i * 3 + e] += (c[e] - q.rgb[i * 3 + e]) * k * 0.85;
      q.gloss[i] = 0.2 + k * 0.4;
    }
  });
  for (let i = 0; i < 9; i++) { const a = i * TAU / 9 + d.in(-0.3, 0.3), l = d.in(17, 27), at = (r: number, o: number): readonly [number, number] => [cx + Math.cos(a + o) * r, cy + Math.sin(a + o) * r], z = (p: readonly [number, number]) => { const j = Math.floor((p[1] + 50) * 4) * q.cols + Math.floor((p[0] + 62) * 4); return Math.max(0, q.z[j] ?? 0); }; let last = at(12, 0); for (let k = 1; k <= 5; k++) { const n = at(12 + (l - 12) * k / 5, d.in(-0.12, 0.12)); if (z(n) < 1) break; q.limb(...last, 0.9 - k * 0.1, z(last) - 0.3, ...n, 0.8 - k * 0.1, z(n) - 0.3, hex('7a2f24'), { gloss: 0.7, id: 8 }); last = n; } }
  soak(q, -52, 10, 13, 0.7, 2);
  return q;
}

export const pieces: Record<string, Clay> = {
  stroke0: stroke(0), stroke1: stroke(1), stroke2: stroke(2), sleeper: sleeper(), doorFast: doorFast(), paid: paid(), paper0: sheetSmall(0), paper1: sheetSmall(1), paper2: sheetSmall(2), thimble: thimble(0.7), clearcut: table(),
  whistle: whistle(), lever: lever(), pull: pull(), shackle: shackle(), collar: collar(),
  survey0: survey(0), survey1: survey(1), survey2: survey(2), palm: palm(), thimbleBig: thimble(6),
};
