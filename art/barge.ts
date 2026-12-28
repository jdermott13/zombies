// A Harrow Company river scow, in lengths that repeat: a flat tarred deck, a low riveted gunwale, and a cabin in company green.
import { Clay, Dice, dim, fbm, FINE, hex, mix, noise, smooth, type Fill, type Rgb } from './clay.ts';
import { grain, iron } from './room.ts';
import { painted, write } from './station.ts';

const TAU = Math.PI * 2, RUST = hex('5e3a22'), TARRED = hex('1b1714');
export const steel = iron(hex('5c6265'));
/** Red lead over iron, gone to rust where it has been rubbed. */
export const redLead = (seed: number): Fill => (x, y, t) => {
  const worn = smooth(0.48, 0.62, fbm(x * 0.13 + seed * 5, y * 0.2 + seed)), run = smooth(0.55, 0.8, noise(x * 0.8 + seed, 3)) * 0.35;
  return dim(mix(mix(hex('6a2a1e'), hex('3d2519'), worn), hex('24180f'), run), 0.66 + noise(x * 0.7, y * 0.9) * 0.26 + t.dome * 0.28);
};
/** Rope, laid in three strands. */
export const rope = (c: Rgb = hex('7d6c48')): Fill => (x, y, t) => dim(c, 0.5 + 0.35 * Math.abs(Math.sin(t.along * 40 + t.across * 1.6)) + t.dome * 0.3 + noise(x, y) * 0.12);
/** A length of rope along a line of points, twisted evenly however long it is. */
export const line = (q: Clay, pts: readonly (readonly [number, number, number])[], r: number, c: Rgb = hex('7d6c48'), id = 9) => {
  for (let i = 0, run = 0; i + 1 < pts.length; i++) {
    const [a, b] = [pts[i], pts[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), from = run;
    q.limb(a[0], a[1], r, a[2], b[0], b[1], r, b[2], (x, y, t) => dim(c, 0.52 + 0.36 * Math.abs(Math.sin((from + t.along * l) * 1.1 / r + t.across * 1.3)) + t.dome * 0.25 + noise(x, y) * 0.1), { id });
    run += l;
  }
};
export const rivet = (q: Clay, x: number, y: number, z: number, r = 0.95) => q.blob(x, y, r, r, z, 1, (px, py, t) => dim(mix(hex('4a3428'), hex('6f6960'), t.dome), 0.9), { gloss: 0.5 });
/** Black tar, thick in the seams and trodden thin where people walk. */
const tarred = (seed: number): Fill => (x, y, t) => {
  const wood = grain(hex('5b4732'), seed * 3 + 4)(x, y, t), tread = smooth(0.4, 0.66, fbm(x * 0.05 + seed * 3, y * 0.12 + seed)), edge = smooth(3.4, 6, Math.abs(y) + noise(x * 0.3, seed) * 1.6);
  return mix(mix(wood, dim(TARRED, 0.8 + noise(x * 0.6, y * 2) * 0.5), 0.78 - tread * 0.62), dim(TARRED, 0.7), edge * 0.85);
};

/** One deck plank, spiked down at both ends and paid with pitch. */
function deck(seed: number) {
  const q = new Clay(74, 14), d = new Dice(1100 + seed);
  q.slab(0, 0, 36, 6.4, 0.6, 1.2, 0.8, tarred(seed), { id: 1, rough: 0.6, grain: 0.4, gloss: 0.16 });
  for (let k = 0; k < 3; k++) { const x = d.in(-34, 18), y = d.in(-4, 4); q.crease(x, y, x + d.in(8, 18), y + d.in(-0.5, 0.5), 0.35, -0.8, 1, hex('0d0a08'), 0.8); }
  // Pitch that ran in the sun and set again.
  for (let k = 0; k < 4; k++) { const x = d.in(-32, 32), s = d.next() < 0.5 ? -1 : 1; q.blob(x, s * 6, d.in(1.4, 3.6), d.in(0.7, 1.5), 1, 0.9, hex('0c0b0b'), { gloss: 0.75, id: 2 }); }
  for (const x of [-33, 33]) for (const y of [-3, 3]) { q.paint((px, py, c) => mix(c, hex('3a2114'), 0.75 * (1 - smooth(0.5, 2.6, Math.hypot((px - x) / 1.4, py - y)))), [x - 5, y - 4, x + 5, y + 4]); q.blob(x, y, 1, 1, 1.5, 0.7, iron(hex('4a4a48')), { gloss: 0.7 }); }
  // Drag marks from boots, crates and hooks.
  for (let k = 0; k < 4; k++) { const x = d.in(-30, 24), y = d.in(-5, 5); q.crease(x, y, x + d.in(3, 12), y + d.in(-2, 2), 0.35, -0.25, 1, hex('8a7455'), 0.4); }
  return q;
}
/** A length of hull side: a rubbing strake outside, riveted plate, and a flat iron cap. The river is toward -y. Repeats end to end, every 58. */
function wale(seed: number) {
  const q = new Clay(62, 15), d = new Dice(1110 + seed);
  q.limb(-31, -3.6, 3, 0, 31, -3.6, 3, 0, (x, y, t) => dim(grain(hex('33271c'), seed + 7)(x, y, t), 0.55 + t.dome * 0.5), { id: 1, rough: 1, round: 0.9 });
  q.slab(0, 1.4, 31, 4.6, 0, 8, 1, redLead(seed), { id: 2, gloss: 0.3, rough: 0.5 });
  q.slab(0, 0, 31, 2.1, 8, 2.4, 0.8, (x, y, t) => dim(mix(hex('42474a'), RUST, smooth(0.4, 0.6, fbm(x * 0.12 + seed * 9, y * 0.3))), 0.6 + noise(x * 0.9, y) * 0.3 + t.dome * 0.3), { id: 3, gloss: 0.4 });
  for (let x = -26.1; x < 30; x += 5.8) rivet(q, x, 4, 7.6, 0.75);
  if (seed) q.slab(6, 1.4, 1.4, 4.6, 7.6, 1.2, 0.5, redLead(seed + 4), { id: 2, gloss: 0.3 });
  const at = d.in(-22, 14); q.crease(at, 1, at + 6, 4.6, 1.6, -1.8, 2, hex('23160e'), 0.5);
  for (let k = 0; k < 10; k++) { const x = d.in(-29, 29); q.limb(x, -5, 0.5, 1.4, x + d.in(-2, 2), -6.8, 0.2, 0.4, dim(hex('46502c'), d.in(0.5, 1))); }
  return q;
}
/** Where two sides of the hull meet: a plated corner with a fairlead through it. The corner points to -x -y. */
function hullCorner() {
  const q = new Clay(34, 34);
  q.slab(0, 0, 14.6, 14.6, 0, 9, 4, redLead(8), { id: 1, gloss: 0.4, rough: 0.5 }); q.slab(-1, -1, 12, 12, 9, 3, 3.4, (x, y, t) => dim(mix(hex('42474a'), RUST, smooth(0.42, 0.6, fbm(x * 0.2 + 4, y * 0.2))), 0.62 + t.dome * 0.4), { id: 2, gloss: 0.6 });
  q.all((i, x, y) => { const r = Math.hypot((x + 1) / 1.5, y + 1); if (q.z[i] < 0 || r > 5.4) return; if (r < 3.4) { q.z[i] = 1; q.rgb.set(hex('060606'), i * 3); q.gloss[i] = 0; } else { q.z[i] = 13.6 - Math.abs(r - 4.4); q.rgb.set(dim(hex('55585a'), 0.9), i * 3); q.gloss[i] = 0.9; q.id[i] = 3; } });
  for (let k = 0; k < 4; k++) for (const [x, y] of [[-9 + k * 6, 9.5], [9.5, -9 + k * 6]] as const) rivet(q, x, y, 11.6);
  return q;
}
/** The square end of the hull: one great timber, iron-strapped and beaten by every landing it ever made. -y is outboard. */
function headlog(seed: number) {
  const q = new Clay(76, 30), d = new Dice(1125 + seed);
  q.slab(0, 0, 38.4, 12, 0, 11, 4, (x, y, t) => dim(mix(grain(hex('4d3a28'), 21 + seed)(x, y, t), TARRED, smooth(0.45, 0.7, fbm(x * 0.08 + seed * 4, y * 0.2)) * 0.7), 0.75 + t.dome * 0.3), { id: 1, rough: 1 });
  for (let k = 0; k < 5; k++) { const x = d.in(-34, 14), y = d.in(-8, 9); q.crease(x, y, x + d.in(12, 24), y + d.in(-1, 1), 0.6, -1.8, 1, hex('100b08'), 0.85); }
  // The outer edge is crushed and hairy.
  for (let k = 0; k < 40; k++) { const x = d.in(-37, 37); q.limb(x, -10.4, 0.8, 6, x + d.in(-3, 3), -12.6 + d.in(-1.4, 1), 0.2, 3, dim(hex('8a7150'), d.in(0.5, 1))); }
  for (const x of [-19, 19]) { q.slab(x, 0, 3.6, 12.6, 8, 4, 0.8, iron(hex('3b3f41')), { id: 2, gloss: 0.4 }); for (const y of [-8.6, 0, 8.6]) rivet(q, x, y, 11.8, 1.3); }
  return q;
}
/** A pair of iron mooring bitts with a line made fast in turns round them. */
function bitts(tied: boolean) {
  const q = new Clay(52, 30);
  q.slab(0, 0, 20, 8.6, 0, 4, 1.4, redLead(14), { id: 1, gloss: 0.4 }); for (const x of [-17, 17]) for (const y of [-5.6, 5.6]) rivet(q, x, y, 4, 1.2);
  for (const x of [-9.6, 9.6]) { q.blob(x, 0, 6.2, 6.2, 3, 15, iron(hex('26292a')), { id: 2, gloss: 0.3 }); q.blob(x, 0, 6.8, 6.8, 17, 3, (px, py, t) => dim(mix(hex('34393b'), hex('4c4a45'), smooth(0.75, 1, t.dome)), 0.7 + noise(px * 0.8, py * 0.8) * 0.4), { id: 3, gloss: 0.45, rough: 0.6 }); }
  if (tied) {
    for (let k = 0; k < 3; k++) { const w = 8.2 - k * 0.7, z = 9 + k * 3.4, pts = Array.from({ length: 25 }, (_, i) => { const a = i / 24 * TAU; return [Math.sin(a) * 18.4 * (1 - k * 0.03), Math.sin(a * 2) * w, z + Math.cos(a * 2)] as const; }); line(q, pts, 1.7, k % 2 ? hex('6f6040') : hex('83724d')); }
    line(q, [[17, 4, 10], [21, 9, 4], [24, 14, 1]], 1.7);
  }
  return q;
}
/** Rope flaked down in a flat coil. */
function coil() {
  const q = new Clay(48, 46), pts: [number, number, number][] = [];
  for (let i = 0; i < 150; i++) { const a = i * 0.21, r = 18.6 - i * 0.094; pts.push([Math.cos(a) * r * 1.03, Math.sin(a) * r * 0.96, 1.4 + (i % 30 < 15 ? 0.5 : 0) + (i > 105 ? 2.4 : 0)]); }
  q.blob(0, 0, 18, 17, 0, 0.6, hex('0d0b09')); line(q, pts, 1.75); line(q, [[18.6, 0, 1.4], [20.6, 8, 1], [18, 16, 1], [22, 21, 0.6]], 1.75);
  return q;
}
/** An old tyre hung over the side, seen on edge. The river is toward -y. */
function fender() {
  const q = new Clay(40, 24);
  q.slab(0, -3, 15, 6, 0, 10, 5, (x, y) => dim(hex('1a1b1c'), 0.7 + 0.5 * Math.abs(Math.sin(x * 1.1 + Math.abs(y + 3) * 0.6)) + noise(x, y) * 0.14), { id: 1, rough: 0.6 }); q.crease(-13, -3, 13, -3, 1, -1.8, 1, hex('070707'));
  for (const s of [-1, 1]) line(q, [[s * 9, -2, 10], [s * 7.4, 3, 12.6], [s * 5, 9.6, 9]], 1.1, hex('6f6040'));
  return q;
}
/** A hatch over the hold: battened boards in a coaming, company green worn off where they are stepped on. */
function hatchCover() {
  const q = new Clay(128, 64), d = new Dice(1141);
  q.slab(0, 0, 62, 30, 0, 8, 1.4, redLead(17), { id: 1, gloss: 0.4 }); q.slab(0, 0, 59, 27, 7.4, 0.8, 0.4, hex('0c0b0a'), { id: 5 });
  for (let i = 0; i < 9; i++) q.slab(-52 + i * 13 + d.in(-0.4, 0.4), d.in(-0.7, 0.7), 6.1, 26.4, 8, 3, 0.8, (x, y, t) => mix(painted(31 + i)(y, x, t), dim(hex('5d5546'), 0.8 + noise(x, y * 0.2) * 0.4), 0.7 * Math.exp(-((x / 30) ** 2 + (y / 15) ** 2))), { id: 2, rough: 0.6 });
  for (const y of [-17, 17]) { q.slab(0, y, 60, 3.2, 11, 2.8, 0.7, painted(43), { id: 3, rough: 0.4 }); for (let i = 0; i < 9; i++) rivet(q, -52 + i * 13, y, 13.8, 1.1); }
  for (const s of [-1, 1]) { q.all((i, x, y) => { const r = Math.hypot(x - s * 46, y); if (r > 3.4 && r < 5.2) { q.z[i] = 12.6 + 1.4 * Math.sin((r - 3.4) / 1.8 * Math.PI); q.rgb.set(dim(hex('565b5b'), 0.9), i * 3); q.gloss[i] = 0.9; q.id[i] = 4; } }); q.slab(s * 46, -4.6, 1.8, 2.2, 11, 3, 0.6, steel, { gloss: 0.7 }); }
  for (let i = 0; i < 5; i++) { const x = d.in(-44, 34), y = d.in(-23, 19); q.crease(x, y, x + d.in(4, 14), y + d.in(-5, 5), 0.5, -0.6, 2, hex('8a7c62'), 0.6); }
  return q;
}
/** The top of a cabin wall, plated and capped, with a run of guttering outside it. Repeats end to end. */
function bulkhead(seed: number) {
  const q = new Clay(68, 20), d = new Dice(1150 + seed);
  q.slab(0, 0, 34.4, 8.4, 0, 7, 0.9, painted(51 + seed, hex('33443a')), { id: 1, gloss: 0.3 });
  q.slab(0, 0, 34.4, 5.4, 7, 3, 1.6, (x, y, t) => mix(painted(61 + seed, hex('3c5044'))(x, y, t), dim(RUST, 0.8 + noise(x, y) * 0.4), smooth(0.56, 0.7, fbm(x * 0.1 + seed * 7, y * 0.24 + 3))), { id: 2, gloss: 0.45, rough: 0.4 });
  for (let x = -29.6; x < 34; x += 8.4) for (const s of [-1, 1]) rivet(q, x, s * 7, 7, 0.8);
  q.slab(d.in(-14, 14), 0, 1.7, 8.6, 9, 1.8, 0.5, painted(71 + seed), { id: 3, gloss: 0.4 });
  for (let k = 0; k < 3; k++) { const x = d.in(-28, 24); q.crease(x, d.in(-4, 4), x + d.in(3, 9), d.in(-4, 4), 0.5, -0.8, 2, hex('8b8f88'), 0.5); }
  return q;
}
function cabinPost() {
  const q = new Clay(26, 26);
  q.slab(0, 0, 10, 10, 0, 11, 2.4, painted(77, hex('33443a')), { id: 1, gloss: 0.35 }); q.slab(0, 0, 7, 7, 11, 2.4, 2, (x, y, t) => dim(mix(hex('5a5f5f'), RUST, smooth(0.4, 0.6, fbm(x * 0.3 + 1, y * 0.3))), 0.65 + t.dome * 0.35), { id: 2, gloss: 0.6 });
  for (const x of [-7.6, 7.6]) for (const y of [-7.6, 7.6]) rivet(q, x, y, 10.6, 1.1);
  return q;
}
/** The company's name on a board along the side. */
function nameboard() {
  const q = new Clay(132, 18);
  q.slab(0, 0, 63, 7, 0, 3, 0.8, painted(81, hex('26332c')), { id: 1, rough: 0.4 }); write(q, 'HARROW CO.', 0, 0, 1.55, hex('c0b58c'));
  for (const x of [-59, 59]) rivet(q, x, 0, 3, 1.2);
  return q;
}
/** A hole stove in the side, seen from over it: plate curled back, ribs showing, the river standing in the hold. -y is outboard. */
function breach() {
  const q = new Clay(110, 58), d = new Dice(1171);
  const rim = (a: number) => 1 + 0.2 * Math.sin(a * 3 + 1) + 0.16 * Math.sin(a * 7 + 2) + (noise(a * 5 + 20, 3) - 0.5) * 0.35;
  q.all((i, x, y) => { const a = Math.atan2(y / 19, x / 42), r = Math.hypot(x / 42, y / 19) / rim(a); if (r > 1) return; q.z[i] = 0.3; q.rgb.set(mix(hex('05080a'), hex('1c1811'), smooth(0.6, 1, r)), i * 3); q.gloss[i] = 0.9 * (1 - smooth(0.7, 1, r)); q.id[i] = 1; });
  for (let k = 0; k < 4; k++) q.slab(-24 + k * 16, 0, 1.8, 17 - Math.abs(k - 1.5) * 3, 0.4, 2, 0.6, (x, y, t) => dim(redLead(k)(x, y, t), 0.45), { id: 2, gloss: 0.5 }, d.in(-0.1, 0.1));
  // Torn deck planks round the edge, and plate curling up.
  for (let k = 0; k < 44; k++) { const a = d.in(0, TAU), r = rim(a), x = Math.cos(a) * 42 * r, y = Math.sin(a) * 19 * r, l = d.in(4, 13), way = Math.cos(a) > 0 ? -1 : 1; q.limb(x - way * 3, y, d.in(1, 2), 1.4, x + way * l, y + d.in(-1, 1), 0.3, d.in(0.6, 3), dim(d.next() < 0.5 ? hex('8f7650') : hex('4a3826'), d.in(0.6, 1.1)), { id: 3 }); }
  return q;
}
/** River silt and weed drifted against a hull that has not moved in a long while. */
function silt(seed: number) {
  const q = new Clay(92, 40), d = new Dice(1180 + seed);
  q.all((i, x, y) => { const e = 1 - Math.hypot(x / 44, y / 17) - (fbm(x * 0.09 + seed * 6, y * 0.13) - 0.5) * 0.9; if (e < 0) return; q.z[i] = Math.min(5, e * 9) + noise(x * 0.5, y * 0.5); q.rgb.set(dim(mix(hex('3b3122'), hex('2a261b'), fbm(x * 0.2, y * 0.2)), 0.75 + noise(x * 1.3, y * 1.3) * 0.35), i * 3); q.gloss[i] = 0.35; q.id[i] = 1; });
  for (let k = 0; k < 46; k++) { const x = d.in(-36, 36), y = d.in(-11, 11), a = d.in(0, TAU), l = d.in(3, 8); q.limb(x, y, 0.5, 2.4, x + Math.cos(a) * l, y + Math.sin(a) * l, 0.15, d.in(2, 6), dim(k % 3 ? hex('4c5230') : hex('6a5f38'), d.in(0.5, 1.05))); }
  for (let k = 0; k < 7; k++) q.blob(d.in(-34, 34), d.in(-10, 10), d.in(1.4, 3), d.in(1.2, 2.4), 2, 2, (x, y, t) => dim(hex('5a5852'), 0.55 + t.dome * 0.4), { rough: 0.5 });
  return q;
}
/** Four runs of deck in one drawing, joints staggered. Repeats every 72 along and 52 across. */
function planking() {
  const q = new Clay(74, 54), rows = [2, 0, 3, 1].map(deck);
  q.slab(0, 0, 37, 27, 0, 0.3, 0.1, hex('0a0908'), { id: 8 });
  rows.forEach((from, r) => {
    const slide = [0, 26, 11, 45][r], y0 = -19.5 + r * 13;
    q.each(-37, y0 - 6.5, 37, y0 + 6.5, (i, x, y) => {
      const u = ((x + slide + 36) % 72 + 72) % 72 - 36, v = y - y0, k = Math.floor((v + from.h / 2) * FINE) * from.cols + Math.floor((u + from.w / 2) * FINE);
      if (from.z[k] < 0.35 || Math.abs(v) > 6.4) return;
      q.z[i] = from.z[k]; q.gloss[i] = from.gloss[k]; q.id[i] = from.id[k];
      for (let e = 0; e < 3; e++) q.rgb[i * 3 + e] = from.rgb[k * 3 + e];
    });
  });
  return q;
}
/** A deckhouse roof: tarred canvas over boards with a tin edge, a stovepipe and a skylight. */
function cabinRoof() {
  const q = new Clay(92, 86), d = new Dice(1191);
  q.slab(0, 0, 42, 39, 0, 30, 1.2, painted(91, hex('33443a')), { id: 1, gloss: 0.3 });
  q.all((i, x, y) => { if (Math.abs(x) > 40 || Math.abs(y) > 37) return; const seam = Math.abs(((x + 60) % 20) - 10), patch = fbm(x * 0.05 + 3, y * 0.05); q.z[i] = 32 - (y / 37) ** 2 * 5 + (seam < 1.1 ? 1.2 : 0) + (noise(x * 0.18, y * 0.18) - 0.5) * 1.6; q.rgb.set(dim(mix(hex('26302a'), hex('3d3a30'), smooth(0.45, 0.62, patch)), 0.7 + noise(x * 0.9, y * 0.9) * 0.4), i * 3); q.gloss[i] = 0.18; q.id[i] = 2; });
  for (const s of [-1, 1]) { q.slab(0, s * 38, 42, 1.8, 27, 3, 0.6, iron(hex('3b4143')), { id: 3, gloss: 0.4 }); q.slab(s * 41, 0, 1.8, 39, 29, 3, 0.6, iron(hex('3b4143')), { id: 3, gloss: 0.4 }); }
  q.slab(-14, 4, 13, 10, 31, 6, 1, painted(93, hex('3c5044')), { id: 4 }); for (const x of [-20, -8]) q.slab(x, 4, 4.8, 7.4, 36.6, 0.8, 0.4, (px, py) => dim(hex('1c282b'), 0.7 + noise(px * 0.3, py * 0.2) * 0.8), { id: 5, gloss: 0.95 });
  q.crease(-23, 0, -18, 9, 0.35, -0.6, 5, hex('7d8a8a'), 0.7);
  q.blob(22, -18, 6.6, 6.6, 31, 9, iron(hex('2b2e30')), { id: 6, gloss: 0.4 }); q.blob(22, -18, 4.4, 4.4, 40, 0.3, hex('050505'), { id: 6 });
  for (let k = 0; k < 24; k++) { const x = d.in(-36, 36), y = d.in(-34, 34); q.blob(x, y, 1.4, 0.8, 30, 2.6, dim(hex('4a3118'), d.in(0.6, 1.1)), {}, d.in(0, 3)); }
  return q;
}
/** A steering sweep: a long pole, and a plank blade at the right. */
function sweep() {
  const q = new Clay(164, 22);
  q.limb(-80, 0, 2.2, 10, 30, 0, 3, 10, grain(hex('5d4a33'), 5), { id: 1, rough: 0.6 }); q.slab(52, 0, 27, 7.4, 6, 4, 2, grain(hex('4a3b2a'), 8), { id: 2, rough: 0.8 }); q.limb(26, 0, 2.8, 9, 60, 0, 1.6, 9, grain(hex('5d4a33'), 6), { id: 1 });
  for (const x of [30, 44]) q.slab(x, 0, 1.6, 7.8, 9, 2.4, 0.5, iron(hex('3b3f41')), { gloss: 0.4 }); line(q, [[-78, 0, 12], [-66, 0, 12]], 2.6, hex('6f6040'));
  return q;
}
/** Shared by both of the company's barges. Everything the river side of faces -y. */
export const pieces: Record<string, Clay> = {
  deck0: deck(0), deck1: deck(1), deck2: deck(2), deck3: deck(3), bgDeck: planking(), bgWale: wale(0), bgWale1: wale(1), bgCorner: hullCorner(), bgHead: headlog(0), bgHead1: headlog(1),
  bgBits: bitts(false), bgBitsTied: bitts(true), bgRope: coil(), bgTire: fender(), bgHatch: hatchCover(), bgCabin: cabinRoof(), bgSweep: sweep(), bulkhead0: bulkhead(0), bulkhead1: bulkhead(1), bulkhead2: bulkhead(2), cabinPost: cabinPost(), nameboard: nameboard(), breach: breach(), silt0: silt(0), silt1: silt(1),
};
