// The bunkhouse: everything in it, seen from above.
import { Clay, Dice, clamp, dim, fbm, hex, mix, noise, smooth, type Fill, type Rgb } from './clay.ts';

const TAU = Math.PI * 2;
export const grain = (c: Rgb, seed: number, tight = 1): Fill => (x, y, t) => {
  const g = Math.sin((y * 2.1 + fbm(x * 0.045 + seed, y * 0.35 + seed) * 13) * tight), fine = noise(x * 0.35 + seed, y * 5), k = fbm(x * 0.09 + seed, y * 0.4);
  return dim(mix(c, dim(c, 0.5), smooth(0.45, 1, g) * 0.6), 0.72 + fine * 0.28 + k * 0.25 + t.dome * 0.06);
};
export const iron = (c: Rgb = hex('34383b')): Fill => (x, y, t) => dim(mix(c, hex('5e3a22'), smooth(0.52, 0.76, fbm(x * 0.35 + 4, y * 0.35)) * 0.75), 0.7 + t.dome * 0.5);
export const wool = (c: Rgb, stripe?: Rgb, at: number[] = []): Fill => (x, y, t) => { const s = stripe && at.some((v) => Math.abs(x - v) < 1.5), w = ((Math.floor(x * 4) + Math.floor(y * 4)) & 1) * 0.06; return dim(s ? stripe : c, 0.72 + fbm(x * 0.4, y * 0.4) * 0.5 + w + t.dome * 0.05); };
export const soak = (q: Clay, cx: number, cy: number, r: number, much = 0.85, seed = 0) => q.all((i, x, y) => {
  if (q.z[i] < 0) return;
  const d = Math.hypot(x - cx, y - cy) / r + (fbm(x * 0.35 + seed, y * 0.35 + seed) - 0.5) * 0.9, k = (1 - smooth(0.6, 0.95, d)) * much;
  if (k <= 0) return;
  const c = mix(hex('1c0505'), hex('3a0b0a'), smooth(0.45, 0.85, d));
  for (let e = 0; e < 3; e++) q.rgb[i * 3 + e] = q.rgb[i * 3 + e] * (1 - k) + c[e] * k;
  q.gloss[i] = Math.max(q.gloss[i], k * 0.55);
});

/** One floorboard. Laid end to end in staggered rows, with a dark gap between. */
export function board(seed: number) {
  const q = new Clay(74, 14), d = new Dice(seed + 70), c = mix(hex('453423'), hex('584631'), d.next()), cup = d.in(-0.5, 0.5);
  q.slab(0, 0, 36, 6.3, 0.6, 1.1, 0.7, grain(c, seed * 7), { id: 1, rough: 0.5, grain: 0.5 });
  q.shape((_x, y, z) => z + cup * (y / 6) ** 2);
  // Knots, with the grain bent round them.
  for (let k = 0; k < seed % 3; k++) { const x = d.in(-30, 30), y = d.in(-3, 3), r = d.in(1.2, 2.2); q.paint((px, py, col) => { const e = Math.hypot((px - x) / 1.5, py - y) / r; if (e > 2.4) return; return mix(col, mix(hex('2a1c11'), hex('47331f'), 0.5 + 0.5 * Math.sin(e * 9)), 1 - smooth(0.9, 2.4, e)); }, [x - 9, y - 6, x + 9, y + 6]); }
  // Splits, scuffs from boots, and nails that have bled rust.
  for (let k = 0; k < 3; k++) { const x = d.in(-34, 20), y = d.in(-5, 5); q.crease(x, y, x + d.in(6, 16), y + d.in(-0.6, 0.6), 0.3, -0.8, 1, hex('1a120b'), 0.8); }
  for (let k = 0; k < 5; k++) { const x = d.in(-32, 32), y = d.in(-5, 5); q.crease(x, y, x + d.in(-4, 4), y + d.in(-3, 3), 0.35, -0.2, 1, hex('9b8562'), 0.45); }
  for (const x of [-33.4, 33.4]) for (const y of [-3.4, 3.2]) { q.paint((px, py, col) => mix(col, hex('2c1a10'), 0.7 * (1 - smooth(0.4, 2.2, Math.hypot((px - x) / 1.3, py - y)))), [x - 4, y - 4, x + 4, y + 4]); q.blob(x, y, 0.7, 0.7, 1.4, 0.7, hex('77706a'), { gloss: 0.8 }); }
  q.paint((x, y, col) => mix(col, hex('2a231b'), smooth(0.5, 0.8, fbm(x * 0.06 + seed * 3, y * 0.16)) * 0.55));
  return q;
}
/** Snapped short, with a hole down to the dark. */
export function brokenBoard() {
  const q = board(9), d = new Dice(3);
  q.all((i, x, y) => { const e = x - 4 - Math.sin(y * 1.9) * 3 - (noise(y * 1.6, 2) - 0.5) * 9, f = x - 21 - Math.sin(y * 2.3 + 1) * 3 - (noise(y * 1.7, 8) - 0.5) * 8; if (e > 0 && f < 0) { q.z[i] = 0.02; q.rgb.set([0.02, 0.017, 0.015], i * 3); q.gloss[i] = 0; } else if ((e > -2 && e <= 0) || (f >= 0 && f < 2)) q.rgb.set(dim(hex('a68a5c'), 0.7 + noise(x, y * 4) * 0.4), i * 3); });
  for (let k = 0; k < 6; k++) { const y = d.in(-5, 5); q.limb(3, y, 0.6, 1.2, d.in(6, 11), y + d.in(-0.6, 0.6), 0.15, 1.4, hex('8f7548')); }
  return q;
}
/** The top of a log wall, bark still on in places. Repeats end to end. */
export function log(seed: number) {
  const q = new Clay(68, 20), d = new Dice(seed + 5);
  q.limb(-34, 0, 8.2, 0, 34, 0, 8.2, 0, grain(hex('5a452f'), seed * 5, 0.8), { id: 1, rough: 0.9, grain: 0.35, round: 1.05 });
  q.shape((x, y, z) => { const a = Math.floor((x + Math.sin(y) * 1.2 + noise(x * 0.1, seed) * 8) / 5.5); return z - Math.abs(Math.sin(a * 12.9)) * 0.7; });
  // Strips of bark.
  q.all((i, x, y) => { if (q.z[i] < 0) return; const b = fbm(x * 0.07 + seed * 4, y * 0.3 + seed); if (b > 0.52) { const f = noise(x * 0.4, y * 1.9 + seed), e = smooth(0.52, 0.55, b); q.z[i] += e * (0.9 + f * 1.1); q.rgb.set(mix([q.rgb[i * 3], q.rgb[i * 3 + 1], q.rgb[i * 3 + 2]], dim(mix(hex('2a2119'), hex('544636'), f), 1), e), i * 3); } });
  // Chinking of clay and moss along both sides.
  for (const s of [-1, 1]) for (let k = 0; k < 40; k++) { const x = -34 + k * 1.75, moss = noise(x * 0.12, seed + s) > 0.5; q.blob(x, s * 8.1, d.in(1.2, 2.2), d.in(0.9, 1.6), 0.4, d.in(1, 2), dim(moss ? hex('48522b') : hex('7a705c'), d.in(0.7, 1.15)), { rough: 0.6, grain: 1.5 }); }
  q.crease(d.in(-28, -8), d.in(-3, 3), d.in(4, 28), d.in(-3, 3), 0.45, -1.4, 1, hex('17100a'), 0.8);
  return q;
}
/** The cut end of a log, where walls meet or a doorway stops one. */
export function logEnd() {
  const q = new Clay(24, 24);
  q.blob(0, 0, 9.6, 9.6, 1, 7.6, (x, y) => { const r = Math.hypot(x, y) + (fbm(x * 0.3, y * 0.3) - 0.5) * 2; return dim(mix(hex('8c6c45'), hex('5b4129'), 0.5 + 0.5 * Math.sin(r * 3.4)), r > 8 ? 0.4 : 0.95); }, { id: 1, rough: 0.6 });
  for (const a of [0.4, 2.3, 4.4]) q.crease(0, 0, Math.cos(a) * 8.6, Math.sin(a) * 8.6, 0.35, -1, 1, hex('20150c'), 0.8);
  return q;
}
export function bunk(kind: 0 | 1 | 2) {
  const q = new Clay(64, 38), d = new Dice(50 + kind), pole = grain(hex('5e4429'), 3 + kind);
  q.slab(0, 0, 27, 13.6, 2, 4, 1, grain(hex('3b2c1d'), 6), { id: 1 });
  // Straw tick, lumpy, with the ticking showing.
  q.slab(1, 0, 24.4, 11.8, 5, 4.2, 3, (x, y, t) => dim(Math.abs(Math.sin(y * 1.15)) < 0.28 ? hex('5b6470') : hex('7b745e'), 0.75 + fbm(x * 0.25, y * 0.25) * 0.4 + t.dome * 0.05), { id: 2, rough: 2.4, grain: 0.22 });
  for (let i = 0; i < 9; i++) q.crease(d.in(-20, 22), -11, d.in(-20, 22), 11, 0.8, -0.8, 2);
  q.slab(-17.5, d.in(-1, 1), 5.4, 8.6, 8, 3.8, 3.4, (x, y, t) => dim(hex('857e69'), 0.7 + fbm(x * 0.5, y * 0.5) * 0.35 + t.dome * 0.12), { id: 3, rough: 1.2, grain: 0.4 }, d.in(-0.12, 0.12));
  q.blob(-17.5, 0, 3, 4.2, 9.6, 0.1, hex('8b846f')); q.crease(-20, -5, -15, 5, 1.6, -1.4, 3);
  // Blankets: tucked, thrown back, or dragged half off.
  const c = [hex('4a5040'), hex('5a3f35'), hex('3f4a54')][kind], stripe = [hex('b7a983'), hex('b7a983'), hex('8f6a3a')][kind];
  if (kind === 0) q.slab(8, 0, 17.4, 13.2, 8.4, 3.2, 2.6, wool(c, stripe, [-5, -1, 20]), { id: 4, rough: 1.4, grain: 0.25 }, 0.02);
  else {
    q.slab(13, kind === 1 ? 2 : 5, 12.6, 11, 8.4, 3.6, 2.8, wool(c, stripe, [18, 21.5]), { id: 4, rough: 2.4, grain: 0.3 }, kind === 1 ? -0.16 : 0.3);
    q.path(kind === 1 ? [[-1, -9, 2.7, 9.2], [1.5, -2, 3.2, 10], [0.5, 5, 3, 9.6], [2, 11.5, 2.4, 8.8]] : [[2, -4, 2.8, 9.4], [0, 4, 3.4, 10], [3, 11, 3, 8], [8, 16.5, 2.2, 3]], wool(dim(c, 1.1)), { id: 4, rough: 1 });
  }
  for (let i = 0; i < 9; i++) q.crease(d.in(0, 26), -12, d.in(-2, 26), 12, d.in(0.7, 1.4), i % 2 ? 1.2 : -1.2, 4);
  if (kind === 1) { soak(q, 1, -1, 9, 0.95, 4); soak(q, 14, 6, 4, 0.8, 8); }
  if (kind === 2) soak(q, -12, 5, 4.5, 0.75, 2);
  // Rails and corner posts over everything.
  for (const s of [-1, 1]) q.limb(-28, s * 14.4, 1.9, 7, 28, s * 14.4, 1.8, 7, pole, { id: 5 });
  for (const s of [-1, 1]) q.limb(s * 28.4, -14, 1.9, 8, s * 28.4, 14, 1.9, 8, pole, { id: 5 });
  for (const x of [-28.4, 28.4]) for (const y of [-14.4, 14.4]) q.blob(x, y, 2.9, 2.9, 9, 4.5, (px, py) => dim(mix(hex('8d6c44'), hex('5b4129'), 0.5 + 0.5 * Math.sin(Math.hypot(px - x, py - y) * 4)), 0.95), { id: 6 });
  return q;
}
export function stove() {
  const q = new Clay(48, 48), d = new Dice(8);
  // Hearth of flat stones, ash and cinders.
  for (let i = 0; i < 17; i++) { const a = i * 2.4, r = 4.6 * Math.sqrt(i) + 1; q.slab(Math.cos(a) * r, Math.sin(a) * r, d.in(4, 5.6), d.in(3.4, 5), 0.6, 1.4, 1.2, (x, y) => dim(hex('55534e'), 0.6 + fbm(x * 0.3 + i, y * 0.3) * 0.7), { rough: 0.8, grain: 0.4 }, d.in(0, 3)); }
  q.paint((x, y, c) => mix(c, hex('8b857a'), smooth(0.5, 0.72, fbm(x * 0.22 + 7, y * 0.22)) * 0.6));
  q.blob(0, 0, 14, 14, 4, 13, iron(), { id: 1, gloss: 0.45 });
  q.blob(0, 0, 10.6, 10.6, 17, 1.6, iron(hex('3e4346')), { id: 2, gloss: 0.5 });
  // Lid rings with fire showing at the seams.
  q.all((i, x, y) => { const r = Math.hypot(x, y), a = Math.atan2(y, x); if (q.z[i] < 0) return; if (Math.abs(r - 6.6) < 0.62 || (r > 11 && r < 12.8 && Math.abs(Math.sin(a * 5)) > 0.55)) { const h = 0.6 + noise(x * 1.5, y * 1.5) * 0.4; q.rgb.set([1, 0.36 * h, 0.07], i * 3); q.glow[i] = 0.9 * h; q.z[i] -= 1; } });
  q.limb(-3, 0, 0.8, 19, 3, 0, 0.8, 19, hex('6b6f70'), { gloss: 0.8 });
  for (let i = 0; i < 6; i++) { const a = i * TAU / 6 + 0.5; q.blob(Math.cos(a) * 9.2, Math.sin(a) * 9.2, 0.8, 0.8, 17.6, 0.9, hex('5a5d5e'), { gloss: 0.8 }); }
  // Pipe up through the roof, and a pot left on the heat.
  q.blob(-8.6, 7.4, 4.8, 4.8, 24, 3, iron(hex('2b2e30')), { id: 3, gloss: 0.4 }); q.blob(-8.6, 7.4, 3.4, 3.4, 27.2, 0.2, hex('060606'), { id: 3 });
  q.blob(6, -5, 5.2, 5.2, 18, 5, iron(hex('474b4c')), { id: 4, gloss: 0.6 }); q.blob(6, -5, 4, 4, 23, 0.2, (x, y) => mix(hex('1d1511'), hex('47352a'), noise(x, y)), { id: 4, gloss: 0.8 });
  q.path([[10.6, -7.4, 0.6, 21], [13.4, -9.4, 0.65, 21.4], [16.4, -11, 0.6, 21]], hex('6e7274'), { gloss: 0.8 });
  return q;
}
export function table() {
  const q = new Clay(72, 40), d = new Dice(14);
  for (let i = 0; i < 4; i++) q.slab(d.in(-0.8, 0.8), -10.5 + i * 7, 30.5, 3.35, 9, 2.4, 0.6, grain(mix(hex('54391f'), hex('452f1b'), d.next()), 20 + i), { id: 1, rough: 0.4 });
  for (let i = 0; i < 14; i++) { const x = d.in(-28, 28), y = d.in(-12, 12); q.crease(x, y, x + d.in(-6, 6), y + d.in(-4, 4), 0.3, -0.5, 1, hex('2a1c10'), 0.7); }
  const plate = (x: number, y: number, r: number, food: boolean) => { q.blob(x, y, r, r, 11, 1.5, (px, py) => { const e = Math.hypot(px - x, py - y) / r; return dim(hex('70746f'), e > 0.68 ? 1 : 0.75 + noise(px, py) * 0.15); }, { gloss: 0.75, id: 2 }); if (food) for (let i = 0; i < 9; i++) q.blob(x + d.in(-2.4, 2.4), y + d.in(-2.4, 2.4), d.in(0.9, 1.7), d.in(0.7, 1.3), 12.2, 0.9, mix(hex('4a3a22'), hex('6f7a3c'), d.next()), { gloss: 0.3 }); };
  plate(-19, -6, 5.2, true); plate(17, 7.4, 5.2, false);
  q.limb(-12.6, -9, 0.55, 11.5, -11.4, -2, 0.4, 11.6, hex('a4a8a4'), { gloss: 1 }); q.blob(-12.8, -9.6, 1.1, 1.5, 11.4, 0.7, hex('a4a8a4'), { gloss: 1 });
  // A knife stood in the wood, cards mid-hand, a tin mug, a bottle on its side.
  for (let i = 0; i < 7; i++) q.slab(1 + i * 2.1 + d.in(-1, 1), -6.4 + d.in(-1.6, 1.6), 1.6, 2.3, 11.2 + i * 0.05, 0.3, 0.3, (x) => Math.sin(x * 3 + i) > 0.86 ? hex('6b1b18') : dim(hex('968d72'), 0.9), {}, d.in(-0.7, 0.7));
  for (let i = 0; i < 3; i++) q.slab(-15 + i * 2.2, 7.6 + i * 0.4, 1.6, 2.3, 11.2, 0.3, 0.3, dim(hex('7a2f28'), 0.9), {}, -0.3 + i * 0.35);
  q.blob(27, -6.6, 2.7, 2.7, 11, 4, iron(hex('6f7471')), { gloss: 0.7 }); q.blob(27, -6.6, 1.9, 1.9, 15, 0.2, hex('1c130d'), { gloss: 1 }); q.path([[29.2, -7.6, 0.45, 13], [31, -6.6, 0.45, 13], [29.4, -5.2, 0.45, 13]], hex('80857f'), { gloss: 0.7 });
  q.limb(3, 9, 2, 11.4, 9.5, 7.6, 2, 11.4, (x, y, t) => dim(hex('3f5a37'), 0.7 + t.dome * 0.5), { gloss: 1 }); q.limb(9.5, 7.6, 1.8, 11.4, 13.4, 6.8, 0.8, 11.8, hex('4b6741'), { gloss: 1 });
  soak(q, -24, 9, 6, 0.8, 12);
  return q;
}
export function lantern() {
  const q = new Clay(20, 20);
  q.blob(0, 0, 5.6, 5.6, 1, 2.4, iron(hex('4a4335')), { gloss: 0.6 });
  q.blob(0, 0, 4.4, 4.4, 3, 5.5, (x, y) => mix([1, 0.86, 0.5], [1, 0.52, 0.16], smooth(0.6, 4, Math.hypot(x, y))), { gloss: 1, glow: 1 });
  q.blob(0, 0, 2.3, 2.3, 8, 1.6, iron(hex('5a5140')), { gloss: 0.7 });
  for (const a of [0.78, 2.36, 3.93, 5.5]) q.limb(Math.cos(a) * 2, Math.sin(a) * 2, 0.45, 8.8, Math.cos(a) * 5.2, Math.sin(a) * 5.2, 0.45, 5, hex('5c5444'), { gloss: 0.7 });
  q.path([[-5.6, 0, 0.45, 5], [-6.8, -3.4, 0.45, 6], [-4, -6.6, 0.45, 6]], hex('6d6450'), { gloss: 0.7 });
  return q;
}
export function rug() {
  const q = new Clay(104, 66), d = new Dice(61);
  // Rag rug, worn through by the stove.
  q.each(-50, -31, 50, 31, (i, x, y) => {
    const r = Math.hypot(x / 48, y / 29.5) + (noise(x * 0.3, y * 0.3) - 0.5) * 0.05; if (r > 1) return;
    const ring = Math.max(0, Math.floor(r * 9.5)), a = Math.atan2(y / 29.5, x / 48), twist = Math.sin(a * 62 * Math.max(0.3, r) + ring * 2.4);
    const c = [hex('5a3a2c'), hex('77694c'), hex('333c39'), hex('6a5232'), hex('463330')][ring % 5];
    q.z[i] = 1.2 + 1.1 * Math.abs(Math.sin(r * 9.5 * Math.PI)) + twist * 0.3; q.rgb.set(dim(c, 0.72 + twist * 0.14 + fbm(x * 0.12, y * 0.12) * 0.5), i * 3); q.id[i] = 1;
  });
  for (let i = 0; i < 60; i++) { const a = d.in(0, TAU); q.limb(Math.cos(a) * 47, Math.sin(a) * 28.8, 0.6, 1.2, Math.cos(a) * d.in(48.5, 51), Math.sin(a) * d.in(29.8, 32), 0.25, 0.8, dim(hex('77694c'), d.in(0.6, 1.1))); }
  soak(q, 24, 8, 15, 0.9, 5);
  return q;
}
export function chest() {
  const q = new Clay(44, 30), d = new Dice(77);
  for (let i = 0; i < 3; i++) q.slab(0, -7.2 + i * 7.2, 18, 3.5, 6, 6, 0.8, grain(mix(hex('4d3a26'), hex('5c4730'), d.next()), 31 + i), { id: 1 });
  for (const x of [-12, 12]) q.slab(x, 0, 1.7, 11.6, 8, 5, 0.6, iron(), { gloss: 0.5 }); q.slab(0, 11, 2.6, 2, 9, 4, 0.6, hex('8a7648'), { gloss: 0.8 });
  for (const x of [-12, 12]) for (const y of [-9, -3, 3, 9]) q.blob(x, y, 0.75, 0.75, 13, 0.7, hex('80837f'), { gloss: 0.9 });
  q.slab(-3, -3, 6.4, 5, 12, 2.2, 1.4, wool(hex('6b5c42')), { rough: 1.4, id: 3 }, 0.3); q.crease(-9, -4, 3, -1, 0.7, -1, 3);
  return q;
}
export function boots() {
  const q = new Clay(26, 24), c: Fill = (x, y, t) => dim(hex('3f2c1c'), 0.6 + fbm(x * 0.6, y * 0.6) * 0.6 + t.dome * 0.2);
  for (const [y, a] of [[-4.4, -0.08], [5, 0.5]] as const) { const s = Math.sin(a), k = Math.cos(a); q.limb(-5 * k, y - 5 * s, 3.2, 1, 5 * k, y + 5 * s, 3.4, 0.6, c, { gloss: 0.3, id: 1 }); q.blob(-4.6 * k, y - 4.6 * s, 3.2, 3.2, 5, 1.4, c, { id: 1 }); q.blob(-4.6 * k, y - 4.6 * s, 2.1, 2.1, 6.2, 0.4, hex('0c0906')); }
  return q;
}
/** Papers, a spilled tin and playing cards, trodden into the floor. */
export function litter() {
  const q = new Clay(46, 40), d = new Dice(19);
  for (let i = 0; i < 6; i++) q.slab(d.in(-15, 15), d.in(-12, 12), d.in(3, 5), d.in(2.4, 3.8), 0.4 + i * 0.1, 0.35, 0.3, (x, y) => Math.sin(y * 4.4) > 0.55 && noise(x * 1.4, Math.floor(y * 0.7)) > 0.4 ? hex('5d564a') : dim(hex('7a715a'), 0.75 + fbm(x * 0.4, y * 0.4) * 0.35), { rough: 0.3 }, d.in(0, 3));
  for (let i = 0; i < 26; i++) q.blob(d.in(-19, 19), d.in(-15, 15), 0.6, 0.5, 0.4, 0.8, dim(hex('8c6d3c'), d.in(0.6, 1.2)));
  q.limb(6, 3, 2.6, 0.6, 11, 5, 2.6, 0.6, iron(hex('6f7471')), { gloss: 0.8 });
  soak(q, -8, 4, 7, 0.85, 6);
  return q;
}
/** Blood where it has landed: a wet pool with a skin on it, or a burst flung one way. */
export function splat(kind: number) {
  const q = new Clay(kind < 2 ? 60 : 72, kind < 2 ? 60 : 40), d = new Dice(100 + kind * 7);
  const red: Fill = (x, y) => mix(hex('1f0404'), hex('3a0807'), smooth(0.35, 0.75, fbm(x * 0.25, y * 0.25)));
  if (kind < 2) {
    q.all((i, x, y) => { const a = Math.atan2(y, x), r = Math.hypot(x, y) / (17 + 6 * noise(Math.cos(a) * 1.7 + kind * 9, Math.sin(a) * 1.7 + 4)) + (fbm(x * 0.3, y * 0.3 + kind * 5) - 0.5) * 0.28; if (r > 1) return; q.z[i] = 0.2 + 0.7 * Math.sqrt(1 - r); q.rgb.set(red(x, y, { along: 0, across: 0, dome: 0 }), i * 3); q.gloss[i] = 0.95; });
    for (let i = 0; i < 26; i++) { const a = d.in(0, TAU), r = d.in(18, 28), s = d.in(0.5, 1.9); q.blob(Math.cos(a) * r, Math.sin(a) * r, s, s * d.in(0.6, 1), 0.1, s * 0.4, red, { gloss: 0.95 }, a); }
  } else for (let i = 0; i < 70; i++) { const t = d.next() ** 0.8, x = -27 + t * 60, s = d.in(0.5, 2.6) * Math.min(1, 0.45 + t * 3) * (1.15 - t), y = d.in(-1, 1) * (1.5 + t * 16); q.blob(x, y, s * d.in(1.2, 3.2), s, 0.1, s * 0.4, red, { gloss: 0.95 }, Math.atan2(y, x + 44)); }
  return q;
}
export function flash() {
  const q = new Clay(56, 40), d = new Dice(3);
  const hot: Fill = (x, y) => mix([1, 0.97, 0.8], [1, 0.5, 0.14], smooth(3, 22, Math.hypot(x + 22, y * 1.6)));
  for (let i = 0; i < 7; i++) { const a = d.in(-0.5, 0.5) * (i ? 1 : 0), l = i ? d.in(14, 34) : 46; q.limb(-23, 0, 3.4, 2, -23 + Math.cos(a) * l, Math.sin(a) * l, 0.3, 1, hot, { glow: 1 }); }
  for (const s of [-1, 1]) q.limb(-20, 0, 2.6, 2, -13, s * 13, 0.3, 1, hot, { glow: 1 });
  return q;
}
export { clamp };
