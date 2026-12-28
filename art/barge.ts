// A Harrow Company river scow, in lengths that repeat: a flat tarred deck, a low riveted gunwale, and a cabin in company green.
import { Clay, Dice, dim, fbm, FINE, hex, mix, noise, smooth, type Fill, type Rgb } from './clay.ts';
import { grain, iron } from './room.ts';
import { painted, write } from './station.ts';
import { curve, ESCAPE_HULL, HULL, SIDE, type End } from '../src/maps/landing/hull.ts';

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
  for (let i = 0; i < 9; i++) q.slab(-52 + i * 13 + d.in(-0.4, 0.4), d.in(-0.7, 0.7), 6.1, 26.4, 8, 3, 0.8, (x, y, t) => mix(painted(31 + i, RED)(y, x, t), dim(hex('5d5546'), 0.8 + noise(x, y * 0.2) * 0.4), 0.7 * Math.exp(-((x / 30) ** 2 + (y / 15) ** 2))), { id: 2, rough: 0.6 });
  for (const y of [-17, 17]) { q.slab(0, y, 60, 3.2, 11, 2.8, 0.7, painted(43, dim(RED, 0.8)), { id: 3, rough: 0.4 }); for (let i = 0; i < 9; i++) rivet(q, -52 + i * 13, y, 13.8, 1.1); }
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
  q.slab(0, 0, 42, 39, 0, 30, 1.2, painted(91, RED), { id: 1, gloss: 0.3 });
  q.all((i, x, y) => { if (Math.abs(x) > 40 || Math.abs(y) > 37) return; const seam = Math.abs(((x + 60) % 20) - 10), patch = fbm(x * 0.05 + 3, y * 0.05); q.z[i] = 32 - (y / 37) ** 2 * 5 + (seam < 1.1 ? 1.2 : 0) + (noise(x * 0.18, y * 0.18) - 0.5) * 1.6; q.rgb.set(dim(mix(dim(RED, 0.72), hex('352f28'), smooth(0.45, 0.62, patch)), 0.7 + noise(x * 0.9, y * 0.9) * 0.4), i * 3); q.gloss[i] = 0.18; q.id[i] = 2; });
  for (const s of [-1, 1]) { q.slab(0, s * 38, 42, 1.8, 27, 3, 0.6, iron(hex('3b4143')), { id: 3, gloss: 0.4 }); q.slab(s * 41, 0, 1.8, 39, 29, 3, 0.6, iron(hex('3b4143')), { id: 3, gloss: 0.4 }); }
  q.slab(-14, 4, 13, 10, 31, 6, 1, painted(93, dim(RED, 1.15)), { id: 4 }); for (const x of [-20, -8]) q.slab(x, 4, 4.8, 7.4, 36.6, 0.8, 0.4, (px, py) => dim(hex('1c282b'), 0.7 + noise(px * 0.3, py * 0.2) * 0.8), { id: 5, gloss: 0.95 });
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

/** Deck planks running fore and aft over any width, drawn from the four single ones. */
const planks = [0, 1, 2, 3].map(deck);
const decking = (x: number, y: number) => {
  const r = Math.floor(y / 13), slide = noise(r * 7.3, 5) * 72, u0 = x + slide, n = Math.floor(u0 / 72), from = planks[Math.floor(noise(r * 3.1 + 2, n * 5.7) * 3.999)], u = u0 - n * 72 - 36, v = y - r * 13 - 6.5;
  const k = Math.floor((v + from.h / 2) * FINE) * from.cols + Math.floor((u + from.w / 2) * FINE), tone = 0.78 + 0.42 * noise(r * 5.1, n * 9.3);
  return Math.abs(v) > 6.3 || from.z[k] < 0.35 ? { z: 0.2, c: hex('0a0908'), gloss: 0 } : { z: from.z[k], c: dim([from.rgb[k * 3], from.rgb[k * 3 + 1], from.rgb[k * 3 + 2]], tone), gloss: from.gloss[k] };
};
/**
 * The side of a hull across its thickness: `d` is how far in from its outermost edge, and `s` how far along.
 * Plating that falls away to the river, a rubbing strake, a stripe, a broad cap rail, and knees down to a gutter along the deck.
 */
/** The paint on each barge's rails and fittings: company green, faded, and the red of the one that still floats. */
const GREEN = hex('35493d'), RED = hex('762c20');
const WALE = { cap: 19.5, deck: 26 };
const sheer = (d: number, s: number, paint: Rgb): { z: number; c: Rgb; gloss: number; id: number } => {
  const t = { along: 0, across: 0, dome: 0.6 }, chip = fbm(s * 0.09, d * 0.3 + 40);
  if (d < 4) return { z: 1 + d * 1.1, c: dim(redLead(3)(s, d, t), 0.62 + d * 0.06), gloss: 0.35, id: 1 };
  if (d < 8.6) { const k = 1 - ((d - 6.3) / 2.3) ** 2; return { z: 6 + 3.4 * Math.sqrt(Math.max(0, k)) - (s % 61 < 0.8 ? 1.5 : 0), c: dim(grain(hex('3b2d20'), 12)(s, d, t), 0.6 + 0.5 * k), gloss: 0.12, id: 2 }; }
  if (d < 10.4) return { z: 11, c: mix(dim(hex('b9b196'), 0.78 + noise(s * 0.7, d) * 0.25), dim(RUST, 0.9), smooth(0.5, 0.62, chip)), gloss: 0.25, id: 3 };
  if (d < WALE.cap) {
    const e = Math.min(d - 10.4, WALE.cap - d), joint = ((s % 116) + 116) % 116, bolt = Math.hypot(((s % 14.5) + 14.5) % 14.5 - 7.2, d - 15) < 1.1, worn = smooth(0.52, 0.68, fbm(s * 0.05 + 9, d * 0.22));
    return { z: 14 + Math.min(1, e / 1.6) * 2 - (joint < 0.9 ? 2 : 0) + (bolt ? 0.7 : 0) + (noise(s * 0.5, d * 1.6) - 0.5) * 0.7, c: joint < 0.9 ? hex('120d09') : bolt ? hex('5f5a50') : mix(painted(33, paint)(s, d, t), dim(grain(hex('6f5b3e'), 3)(s, d, t), 0.9), worn * 0.8), gloss: 0.2, id: 4 };
  }
  const knee = Math.abs(((s % 29) + 29) % 29 - 14.5) < 2.1;
  return knee ? { z: 13 - (d - WALE.cap) * 1.5, c: dim(redLead(5)(s, d, t), 1), gloss: 0.3, id: 5 } : { z: 1.4, c: dim(TARRED, 0.55 + noise(s * 0.4, d) * 0.3), gloss: 0.55, id: 6 };
};
/** A straight length of side, the river toward -y. Repeats every 116, with the middle of the bulwark along its own middle. */
function bulwark(paint: Rgb) {
  const q = new Clay(118, 40);
  q.all((i, x, y) => { const d = y + SIDE.out; if (d < 0 || d > WALE.deck) return; const v = sheer(d, x + 300, paint); q.z[i] = v.z; q.rgb.set(v.c, i * 3); q.gloss[i] = v.gloss; q.id[i] = v.id; });
  return q;
}
/** One whole end of a hull, deck and all, pointing to +x. Its straight edge is 2 in from the left of the drawing, and its width is that of the bulwark's middle line. */
export function hullEnd(end: End, length: number, half: number, paint: Rgb) {
  const w = length + SIDE.out + 12, h = (half + SIDE.out + 3) * 2, q = new Clay(w, h), left = -w / 2 + 2, pts = curve(end, length, half);
  let run = 0;
  const segs = pts.slice(1).map((b, i) => { const a = pts[i], l = Math.hypot(b.x - a.x, b.y - a.y), from = run; run += l; return { a, dx: b.x - a.x, dy: b.y - a.y, l, from }; });
  q.all((i, px, y) => {
    const x = px - left;
    let best = Infinity, s = 0, out = 1;
    // The sides go on straight behind the curve.
    for (const [k, g] of segs.entries()) { let u = ((x - g.a.x) * g.dx + (y - g.a.y) * g.dy) / (g.l * g.l); u = Math.max(k === 0 ? -1e3 : 0, Math.min(k === segs.length - 1 ? 1e3 : 1, u)); const ex = x - g.a.x - g.dx * u, ey = y - g.a.y - g.dy * u, d = ex * ex + ey * ey; if (d < best) { best = d; s = g.from + u * g.l; out = g.dx * ey - g.dy * ex > 0 ? -1 : 1; } }
    const d = SIDE.out - Math.sqrt(best) * out;
    if (d < 0 || x < -2) return;
    if (d < WALE.deck) { const v = sheer(d, s + 300, paint); q.z[i] = v.z; q.rgb.set(v.c, i * 3); q.gloss[i] = v.gloss; q.id[i] = v.id; return; }
    // A margin board follows the curve, and the planks are cut to it.
    const plank = d < WALE.deck + 9 ? { z: d < WALE.deck + 8 ? 2.1 : 0.2, c: d < WALE.deck + 8 && s % 58 > 0.8 ? dim(grain(hex('574430'), 9)(s, d * 1.4, { along: 0, across: 0, dome: 0.5 }), 0.8) : hex('0a0908'), gloss: 0.15 } : decking(x, y);
    q.z[i] = plank.z; q.rgb.set(plank.c, i * 3); q.gloss[i] = plank.gloss; q.id[i] = 7;
  });
  const tip = left + length, iron2 = (x: number, y: number, t: { dome: number }) => dim(mix(hex('42474a'), RUST, smooth(0.42, 0.62, fbm(x * 0.16 + 4, y * 0.16))), 0.62 + t.dome * 0.4);
  if (end === 'bow') {
    // The stem, plated where it meets the bank, and a plate tying the two sides together behind it.
    const k = half / 150;
    q.slab(tip + 4, 0, 9, 9 * k + 2, 0, 20, 5, iron2, { id: 8, gloss: 0.5 });
    q.all((i, px, y) => { const x = px - tip; if (q.id[i] !== 7 || x < -58 * k) return; q.z[i] = 3.4; q.rgb.set(iron2(px, y, { dome: 0.55 }), i * 3); q.gloss[i] = 0.45; q.id[i] = 9; });
    for (let y = -half; y <= half; y += 9) { const at = Math.floor((y + h / 2) * FINE) * q.cols + Math.floor((tip - 55 * k + w / 2) * FINE); if (q.id[at] === 9) rivet(q, tip - 55 * k, y, 3.4, 1.1); }
    for (const s of [-1, 1]) { const y = s * 17 * k, x = tip - 26 * k; q.each(x - 9, y - 7, x + 9, y + 7, (i, px, py) => { const r = Math.hypot((px - x) / 1.4, py - y); if (r > 5 || q.id[i] !== 9) return; q.z[i] = r < 3 ? 0.4 : 6.5 - Math.abs(r - 4); q.rgb.set(r < 3 ? hex('050505') : hex('4c4f50'), i * 3); q.gloss[i] = r < 3 ? 0 : 0.8; q.id[i] = 10; }); }
  } else {
    q.slab(tip + 5, 0, 7, 8, 0, 19, 3, iron2, { id: 8, gloss: 0.5 }); rivet(q, tip + 5, -4.5, 19, 1.3); rivet(q, tip + 5, 4.5, 19, 1.3);
  }
  // Old water stains the planks nearest the side, and weed has taken hold outside.
  const d = new Dice(end === 'bow' ? 1301 : 1302);
  for (let k = 0; k < 90; k++) { const g = segs[Math.floor(d.next() * segs.length)], u = d.next(), nx = g.dy / g.l, ny = -g.dx / g.l, x = left + g.a.x + g.dx * u + nx * (SIDE.out - 2), y = g.a.y + g.dy * u + ny * (SIDE.out - 2); q.limb(x, y, 0.8, 1, x + nx * 2.4, y + ny * 2.4, 0.3, 0.4, dim(hex('46502c'), d.in(0.5, 1)), { id: 11 }); }
  return q;
}
/** Only the upper half of something the same on both sides of its keel, and a pixel more. The game draws it twice, once turned over. */
function halved(whole: Clay) {
  const q = new Clay(whole.w, whole.h / 2 + 1), n = q.cols * q.rows * 3;
  // Lit as a whole first, or the cut would be shaded as an edge.
  q.fire = () => { const { cols, color, form, extra } = whole.fire(); return { cols, rows: q.rows, color: color.slice(0, n), form: form.slice(0, n), extra: extra.slice(0, n) }; };
  return q;
}
/** The post at each side of a gap in the bulwark. */
function gangPost() {
  const q = new Clay(24, 32);
  q.slab(0, 0, 7, 11, 0, 19, 2, (x, y, t) => mix(painted(37, hex('35493d'))(x, y, t), grain(hex('8a7350'), 6)(x, y, t), smooth(0.45, 0.6, fbm(x * 0.2, y * 0.2 + 7))), { id: 1, rough: 0.5 }); q.slab(0, 0, 8.4, 3, 17, 3.4, 0.8, iron(hex('43484a')), { id: 2, gloss: 0.5 });
  for (const x of [-5, 5]) rivet(q, x, 0, 20.2, 1.1);
  return q;
}
/** The open hold: a riveted coaming round a black drop, a few boards still over one end, freight and river water at the bottom. */
function hold() {
  const q = new Clay(244, 132), d = new Dice(1311), W = 118, H = 62, rim = 9;
  q.slab(0, 0, W, H, 0, 13, 1.2, redLead(21), { id: 1, gloss: 0.4 });
  q.slab(0, 0, W - 1, H - 1, 13, 1.6, 0.8, (x, y, t) => mix(painted(39, hex('35493d'))(x, y, t), dim(RUST, 0.9 + noise(x, y) * 0.3), smooth(0.48, 0.62, fbm(x * 0.07 + 3, y * 0.07))), { id: 2, gloss: 0.4 });
  for (let x = -W + 7; x < W; x += 9.4) for (const s of [-1, 1]) rivet(q, x, s * (H - 4.6), 14.4, 1); for (let y = -H + 14; y < H - 8; y += 9.4) for (const s of [-1, 1]) rivet(q, s * (W - 4.6), y, 14.4, 1);
  // Down inside. Deeper is darker, since nothing can be lower than the deck.
  q.each(-W + rim, -H + rim, W - rim, H - rim, (i, x, y) => {
    const e = Math.min(W - rim - Math.abs(x), H - rim - Math.abs(y)), wall = e < 9, ribs = Math.abs(((x % 24) + 24) % 24 - 12) < 1.8 && H - rim - Math.abs(y) < 15, ripple = Math.sin(x * 0.12 + noise(x * 0.05, y * 0.08) * 7 + y * 0.3);
    q.z[i] = 1; q.id[i] = 3; q.gloss[i] = wall ? 0.2 : 0.95;
    q.rgb.set(ribs ? dim(redLead(2)(x, y, { along: 0, across: 0, dome: 0.4 }), 0.55 - e * 0.02) : wall ? dim(hex('2a1c14'), 0.75 - e * 0.06) : mix(hex('07090a'), hex('181d1c'), smooth(0.7, 1, ripple) * 0.8), i * 3);
  });
  // Freight sunk to its shoulders.
  for (const [x, y, s, a] of [[-62, -20, 17, 0.2], [-30, 16, 15, -0.35], [14, -14, 18, 0.1]] as const) { q.slab(x, y, s, s, 1.2, 4, 1, (px, py, t) => dim(grain(hex('54432e'), 14)(px, py, t), 0.5), { id: 4, rough: 0.6 }, a); const c = Math.cos(a), n = Math.sin(a); for (const o of [-1, 1]) q.slab(x - n * o * s * 0.7, y + c * o * s * 0.7, s, 2.6, 4, 2.4, 0.6, dim(hex('4b3c29'), 0.6), { id: 5 }, a); }
  for (let k = 0; k < 7; k++) { const x = d.in(-90, 40), y = d.in(-36, 36), a = d.in(0, 3); q.slab(x, y, d.in(5, 13), 1.8, 1.4, 1.2, 0.4, dim(hex('5b4a33'), 0.6), { id: 6 }, a); }
  // What is left of the hatch boards, one slipped in.
  for (let i = 0; i < 4; i++) { const x = 104 - i * 13.4; q.slab(x, d.in(-1, 1), 6.2, H - 5, 14.4, 3.2, 0.9, (px, py, t) => mix(painted(51 + i, hex('35493d'))(py, px, t), dim(grain(hex('6d5a40'), i)(py, px, t), 0.9), smooth(0.42, 0.6, fbm(px * 0.1 + i, py * 0.04))), { id: 7, rough: 0.6 }); for (const s of [-1, 1]) { q.slab(x, s * 34, 5.6, 2, 17, 1.4, 0.5, iron(hex('3b3f41')), { id: 8, gloss: 0.4 }); } }
  q.slab(44, 9, 6.2, 54, 9, 4, 0.9, (px, py, t) => dim(grain(hex('6d5a40'), 22)(py, px, t), 0.75), { id: 9, rough: 0.6 }, 0.38);
  return q;
}
/** The anchor windlass: a barrel wound with chain between two iron cheeks, long across the deck. */
function windlass() {
  const q = new Clay(56, 96);
  for (const s of [-1, 1]) { q.slab(0, s * 34, 15, 4.6, 0, 20, 2, iron(hex('33383a')), { id: 1, gloss: 0.4 }); q.blob(0, s * 34, 6.4, 6.4, 19, 5, steel, { id: 2, gloss: 0.7 }); q.limb(0, s * 38, 4.4, 9, 0, s * 44, 4.4, 9, grain(hex('4a3928'), 4), { id: 3 }); }
  q.limb(0, -31, 9, 6, 0, 31, 9, 6, grain(hex('5a4631'), 8), { id: 3, rough: 1 }); for (const y of [-25, 25]) q.limb(0, y - 1.6, 11, 6, 0, y + 1.6, 11, 6, iron(hex('3d4244')), { id: 4, gloss: 0.5 });
  for (let k = 0; k < 9; k++) for (let j = -4; j <= 4; j++) { const y = -16 + k * 4.1 + (j & 1 ? 0.8 : -0.8), x = j * 2.4; q.blob(x, y, 1.9, j & 1 ? 1.1 : 1.9, 5 + Math.sqrt(Math.max(0, 110 - x * x)), 1.6, (px, py, t) => dim(mix(hex('4a3426'), hex('6a6a66'), t.dome * 0.6), 0.8), { id: 5, gloss: 0.5 }); }
  q.limb(2, 30, 1.5, 19, 22, 40, 1.3, 14, steel, { id: 6, gloss: 0.7 });
  return q;
}
/** The company's spare anchor, stowed flat. */
function anchorIron() {
  const q = new Clay(76, 58), c = iron(hex('363c3e'));
  q.limb(-30, 0, 2.6, 3, 24, 0, 3.4, 3, c, { id: 1, gloss: 0.5 }); q.path([[10, -23, 1.6, 3], [20, -14, 3, 3], [27, 0, 3.8, 3], [20, 14, 3, 3], [10, 23, 1.6, 3]], c, { id: 1, gloss: 0.5 });
  for (const s of [-1, 1]) q.slab(12, s * 19, 6.4, 4.4, 3, 3.6, 1.6, c, { id: 2, gloss: 0.5 }, s * 0.7);
  q.limb(-24, -15, 2.4, 6, -24, 15, 2.4, 6, grain(hex('54412c'), 5), { id: 3 });
  q.all((i, x, y) => { const r = Math.hypot(x + 32, y); if (r > 2.4 && r < 4.6) { q.z[i] = 6; q.rgb.set(hex('4b4f50'), i * 3); q.gloss[i] = 0.7; q.id[i] = 4; } });
  return q;
}
/** Tiller and rudder in one, pointing back to -x: iron stock at the middle, the blade outside, the bar inboard at the right. */
function rudder() {
  const q = new Clay(66, 26);
  q.slab(0, 0, 30, 5, 0, 12, 3, (x, y, t) => dim(mix(grain(hex('4a3a29'), 15)(x, y, t), TARRED, smooth(0.45, 0.65, fbm(x * 0.1, y * 0.2)) * 0.6), 0.8 + t.dome * 0.2), { id: 1, rough: 0.8 });
  for (const x of [-22, -4, 14]) { q.slab(x, 0, 2.2, 6.4, 9, 4.6, 0.8, iron(hex('43484a')), { id: 2, gloss: 0.5 }); for (const s of [-1, 1]) rivet(q, x, s * 4, 13, 0.9); }
  q.blob(27, 0, 7, 7, 4, 13, iron(hex('43484a')), { id: 3, gloss: 0.6 });
  return q;
}
function tiller() {
  const q = new Clay(70, 18);
  q.limb(-30, 0, 5.4, 9, 30, 0, 3, 9, grain(hex('6b5539'), 18), { id: 1, rough: 0.7 }); q.slab(-26, 0, 7, 6.6, 8, 8, 1.4, iron(hex('43484a')), { id: 2, gloss: 0.5 }); line(q, [[17, 0, 12], [30, 0, 12]], 3.7, hex('6f6040'));
  return q;
}
/** A cargo mast from above: an iron-banded pole in its step, with pins and turns of rope round it. */
function mast() {
  const q = new Clay(38, 38);
  q.slab(0, 0, 14.4, 14.4, 0, 5, 1.4, iron(hex('3d4244')), { id: 1, gloss: 0.4 }); for (const x of [-11, 11]) for (const y of [-11, 11]) rivet(q, x, y, 5, 1.4);
  const ring = (r: number, z: number, wide: number, c: Rgb) => { const pts = Array.from({ length: 21 }, (_, i) => [Math.cos(i / 20 * TAU) * r, Math.sin(i / 20 * TAU) * r, z] as const); line(q, pts, wide, c); };
  ring(11, 8, 1.8, hex('7d6c48')); ring(10.4, 11, 1.8, hex('6c5c3c')); q.blob(0, 0, 9.4, 9.4, 26, 5, (x, y, t) => { const r = Math.hypot(x, y); return dim(mix(hex('6a5338'), hex('3b2c1d'), 0.5 + 0.5 * Math.sin(r * 3 + noise(x * 0.4, y * 0.4) * 3)), 0.55 + t.dome * 0.5); }, { id: 2 });
  q.all((i, x, y) => { const r = Math.hypot(x, y); if (r > 7.4 && r < 9.6) { q.z[i] = 32; q.rgb.set(dim(hex('565b5c'), 0.7 + noise(x, y) * 0.4), i * 3); q.gloss[i] = 0.7; q.id[i] = 3; } });
  return q;
}
/** The mast's cargo boom, from its foot at the left to the block at its end. */
function derrick() {
  const q = new Clay(206, 30);
  q.limb(-98, 0, 4.2, 6, 90, 0, 3, 6, grain(hex('64503a'), 26), { id: 1, rough: 0.6 }); for (const x of [-94, -40, 20, 74]) q.limb(x - 1.5, 0, 5, 6, x + 1.5, 0, 5, 6, iron(hex('43484a')), { id: 2, gloss: 0.6 });
  for (const s of [-1, 1]) line(q, [[-96, s * 9, 14], [-20, s * 7, 13], [80, s * 2, 12]], 1.1, hex('6f6040')); q.slab(92, 0, 8, 6, 6, 8, 2, iron(hex('4a4f50')), { id: 3, gloss: 0.6 }); q.blob(94, 0, 3.4, 3.4, 13, 3, steel, { id: 4, gloss: 0.8 });
  return q;
}
/**
 * The way ashore: long planks on two bearers, cleated across for grip. It hooks over the sill of the barge at the left, where it
 * lies highest, and slopes down to a pair of iron-shod feet in the mud at the right. Fills 132 by 74.
 */
function gangplank() {
  const q = new Clay(148, 88), d = new Dice(1321), slope = (x: number) => 15 * (1 - smooth(-58, 62, x)) + 1.5, wood = [0, 1, 2, 3, 4].map((k) => grain(mix(hex('8a7250'), hex('6b563a'), d.next()), 61 + k));
  // The dark under it, deepest where it stands clear of the ground.
  q.slab(-4, 0, 60, 35, 0, 0.4, 0.2, hex('060505'), { id: 1 });
  for (const s of [-1, 1]) q.slab(0, s * 34, 64, 3.4, 0, 7, 1, grain(hex('4f3d2a'), 70 + s), { id: 2, rough: 0.7 });
  // Five planks, none quite the same length, with daylight between.
  for (let k = 0; k < 5; k++) { const y = -25.6 + k * 12.8, l = d.in(-3, 2.4); q.slab(l / 2, y, 63 + l / 2, 5.7, 3, 4, 1, (x, py, t) => mix(wood[k](x, py, t), hex('a39070'), Math.exp(-((py / 17) ** 2)) * 0.32), { id: 3 + k, rough: 0.7 }); for (let j = 0; j < 2; j++) { const x = d.in(-50, 30), v = y + d.in(-3, 3); q.crease(x, v, x + d.in(10, 26), v + d.in(-1, 1), 0.45, -1.2, 3 + k, hex('1b130c'), 0.8); } }
  // Cleats nailed across, one of them gone but for its nails.
  for (let i = 0; i < 8; i++) {
    const x = -47 + i * 14, gone = i === 5;
    if (gone) q.paint((px, py, c) => Math.abs(px - x) < 2.6 && Math.abs(py) < 31 ? mix(c, hex('b09a74'), 0.4) : undefined, [x - 3, -32, x + 3, 32]);
    else q.slab(x + d.in(-0.6, 0.6), 0, 2.5, 32, 6.6, 3.2, 0.9, (px, py, t) => dim(mix(hex('5a4630'), hex('8c7652'), Math.exp(-((py / 15) ** 2)) * 0.8), 0.7 + noise(px * 1.4, py * 0.4) * 0.35 + t.dome * 0.15), { id: 9, rough: 0.4 }, d.in(-0.02, 0.02));
    for (let k = 0; k < 5; k++) rivet(q, x, -25.6 + k * 12.8, gone ? 7 : 9.8, 0.9);
  }
  // Mud carried up it, thinning toward the deck.
  q.paint((x, y, c) => mix(c, hex('2a2218'), smooth(0.42, 0.62, fbm(x * 0.09 + 3, y * 0.13)) * smooth(-30, 62, x) * 0.8));
  q.shape((x, _y, z, id) => id === 1 ? z : z + slope(x));
  // Hooks over the sill, and the iron the feet stand on.
  for (const s of [-1, 1]) { q.path([[-46, s * 21, 2.4, 22], [-62, s * 21, 2.4, 23], [-69, s * 21, 2.8, 20], [-71, s * 21, 2.4, 12]], iron(hex('4b5152')), { id: 10, gloss: 0.6 }); for (const x of [-49, -56]) rivet(q, x, s * 21, 25, 1.2); q.slab(64, s * 27, 4.6, 7.4, 0, 6, 1.4, iron(hex('43484a')), { id: 11, gloss: 0.5 }); }
  return q;
}
/** A man-rope along the side of a gangplank, slack between three iron stanchions. Fills 92 by 5. */
function manrope() {
  const q = new Clay(104, 18);
  for (const x of [-44, 0, 44]) { q.slab(x, 0, 3.6, 3.4, 0, 5, 0.8, iron(hex('3d4244')), { id: 1, gloss: 0.4 }); q.blob(x, 0, 2.5, 2.5, 5, 21, iron(hex('565c5d')), { id: 2, gloss: 0.6 }); }
  for (const s of [-1, 1]) line(q, Array.from({ length: 13 }, (_, i) => { const u = i / 12; return [s * 44 * u, 2.6 * Math.sin(u * Math.PI) - 0.4, 24 - 7 * Math.sin(u * Math.PI)] as const; }), 1.9, hex('9a8759'));
  for (const x of [-44, 0, 44]) q.blob(x, 0, 3.1, 3.1, 24, 3, steel, { id: 3, gloss: 0.8 });
  line(q, [[44, 0, 22], [48, 3, 12], [50, 6, 1]], 1.4, hex('9a8759'));
  return q;
}
/** Two shallow treads up to a raised foredeck, right across it, the lower deck toward -x. `half` is that of the bulwark's middle line. */
function foresteps(half: number, seed: number) {
  const l = half - SIDE.out, q = new Clay(40, l * 2 + 4), d = new Dice(seed), foot = (y: number) => Math.exp(-(((Math.abs(y) - half * 0.6) / 21) ** 2));
  // The dark each tread throws on what is below it.
  q.slab(0, 0, 18.5, l, 0, 0.5, 0.2, hex('060505'), { id: 1 });
  for (const [k, x] of [-8.6, 5.4].entries()) {
    const z = 3 + k * 4;
    for (let y = -l, n = 0; y < l - 1; n++) {
      const to = l - y < 88 ? l : y + d.in(48, 74), wood = grain(dim(mix(hex('5c472f'), hex('756145'), d.next()), 0.66 + k * 0.3), 80 + seed % 7 + k * 9 + n), mid = (y + to) / 2;
      q.slab(x, mid, 5.7, (to - y) / 2 - 0.5, 0, z, 0.9, (px, py, t) => mix(wood(py, px, t), hex('a8946f'), foot(py) * (0.16 + k * 0.12)), { id: 2 + k, rough: 0.6 });
      for (const e of [y + 5, to - 5]) rivet(q, x + 2, e, z, 0.9);
      y = to;
    }
    // An iron nosing, rubbed bright where boots land.
    q.slab(x - 5.4, 0, 1.5, l - 1, 0, z + 1.4, 0.5, (px, py, t) => mix(iron(hex('43494b'))(px, py, t), hex('a9afac'), foot(py) * 0.75), { id: 5 + k, gloss: 0.55 });
  }
  // The edge of the upper deck.
  q.slab(15.2, 0, 3.2, l, 0, 10.5, 0.8, grain(hex('76603f'), 91), { id: 8, rough: 0.5 });
  q.slab(12.6, 0, 1.4, l - 1, 0, 11.8, 0.5, (px, py, t) => mix(iron(hex('43494b'))(px, py, t), hex('a9afac'), foot(py) * 0.75), { id: 9, gloss: 0.55 });
  for (const s of [-1, 1]) q.slab(1, s * (l - 1.6), 17, 1.8, 0, 11, 0.6, grain(hex('4b3a28'), 93), { id: 10 });
  return q;
}
/** A deck beam over the joint where one run of planks meets another. It runs along x. 60 long and 9 across. */
function deckbeam() {
  const q = new Clay(62, 14);
  q.slab(0, 0, 30, 4.6, 0, 3.4, 0.9, grain(hex('5f4b34'), 97), { id: 1, rough: 0.6 });
  for (const x of [-24, 0, 24]) { q.slab(x, 0, 3, 5, 0, 4.4, 0.5, iron(hex('43494b')), { id: 2, gloss: 0.5 }); for (const y of [-2.6, 2.6]) rivet(q, x, y, 4.4, 0.8); }
  return q;
}
/** Shared by both of the company's barges. Everything the river side of faces -y. */
export const pieces: Record<string, Clay> = {
  deck0: deck(0), deck1: deck(1), deck2: deck(2), deck3: deck(3), bgDeck: planking(),
  bgBits: bitts(false), bgBitsTied: bitts(true), bgRope: coil(), bgTire: fender(), bgHatch: hatchCover(), bgCabin: cabinRoof(), bgSweep: sweep(), bulkhead0: bulkhead(0), bulkhead1: bulkhead(1), bulkhead2: bulkhead(2), cabinPost: cabinPost(), nameboard: nameboard(), breach: breach(), silt0: silt(0), silt1: silt(1),
  bgSteps: foresteps(HULL.half, 1341), escSteps: foresteps(ESCAPE_HULL.half, 1342), deckbeam: deckbeam(),
  bgBow: halved(hullEnd('bow', HULL.bow, HULL.half, GREEN)), bgStern: halved(hullEnd('stern', HULL.stern, HULL.half, GREEN)), escBow: halved(hullEnd('bow', ESCAPE_HULL.bow, ESCAPE_HULL.half, RED)), escStern: halved(hullEnd('stern', ESCAPE_HULL.stern, ESCAPE_HULL.half, RED)), bulwark: bulwark(GREEN), escSide: bulwark(RED), gangPost: gangPost(), gangplank: gangplank(), manrope: manrope(), hold: hold(), windlass: windlass(), anchorIron: anchorIron(), rudder: rudder(), tiller: tiller(), mast: mast(), derrick: derrick(),
};
