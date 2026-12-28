// The river landing's dead: the Drowned, the Hooker-on and the Bloat. Forward is +x, and the right hand is +y.
import { Clay, Dice, clamp, dim, fbm, hex, mix, noise, smooth, type Fill, type Rgb } from './clay.ts';
import { barefoot, bone, boot, cloth, colony, leather, looseLeg, lyingLegs, meat, threads, trouser, tube } from './figures.ts';

const TAU = Math.PI * 2;
/** Skin after weeks in a river: waxy, bled white, mottled where the blood settled. */
const soaked = (pale: Rgb, dark: Rgb, vein: Rgb): Fill => (x, y, t) => {
  const v = Math.abs(Math.sin((x * 0.22 + fbm(x * 0.2 + 7, y * 0.3) * 8 + y * 0.6) * 1.2)), blot = smooth(0.46, 0.74, fbm(x * 0.17 + 21, y * 0.17 + 4));
  return dim(mix(mix(pale, dark, blot * 0.85), vein, (1 - smooth(0.02, 0.13, v)) * 0.55), 0.78 + t.dome * 0.3 + (noise(x * 1.8, y * 1.8) - 0.5) * 0.12);
};
const wax = soaked(hex('5f6654'), hex('333e38'), hex('18211f'));
/** Peels a surface back to raw flesh inside a ragged oval. */
const wound = (q: Clay, cx: number, cy: number, rx: number, ry: number, deep: number, seed = 0) => q.all((i, x, y) => {
  if (q.z[i] < 0) return;
  const h = Math.hypot((x - cx) / rx, (y - cy) / ry) + (fbm(x * 0.6 + seed, y * 0.6) - 0.5) * 0.7;
  if (h < 0.88) { q.z[i] -= deep * (1 - h) + 0.5; q.rgb.set(meat(x, y, { along: 0, across: 0, dome: 0.6 - h * 0.35 }), i * 3); q.gloss[i] = 0.85; q.id[i] = 7; }
  else if (h < 1.02) q.z[i] += 0.6;
  else if (h < 1.45) { const k = (1 - smooth(1.02, 1.45, h)) * 0.7; for (let e = 0; e < 3; e++) q.rgb[i * 3 + e] = q.rgb[i * 3 + e] * (1 - k) + [0.15, 0.035, 0.035][e] * k; }
});
/** River weed, plastered down in long wet ribbons that follow whatever they lie on. */
const weed = (q: Clay, d: Dice, x: number, y: number, a: number, long: number, wide = 1) => {
  let h = 0, off = 0;
  for (let s = 0; s < long; s += 1.6) {
    const j = q.cols * Math.floor((y + q.h / 2) * 4) + Math.floor((x + q.w / 2) * 4), z = q.z[j];
    h = z >= 0 ? z : Math.max(0.4, h - 1.6);
    const nx = x + Math.cos(a) * 1.8, ny = y + Math.sin(a) * 1.8, w = wide * (1 - 0.7 * s / long) * d.in(0.8, 1.2);
    q.limb(x, y, w, h + 0.1, nx, ny, w * 0.9, h, (px, py, t) => dim(mix(hex('10180d'), hex('343f1c'), smooth(0.2, 0.9, t.dome) * 0.7), 0.7 + noise(px * 2, py * 2) * 0.5), { gloss: 0.4, id: 9, round: 0.5 });
    if (z < 0 && ++off > 2) return;
    x = nx; y = ny; a += d.in(-0.34, 0.34);
  }
};
/** Freshwater mussels, crowded together and half open. */
const mussels = (q: Clay, d: Dice, x: number, y: number, n: number, z: number, wide = 4) => {
  for (let i = 0; i < n; i++) {
    const a = d.in(0, TAU), r = wide * Math.sqrt(d.next()), cx = x + Math.cos(a) * r, cy = y + Math.sin(a) * r, t = d.in(0, TAU), s = d.in(1.4, 2.2);
    q.blob(cx, cy, s, s * 0.55, z, 1.9, (px, py) => { const k = Math.hypot(px - cx, py - cy) / s; return dim(mix(hex('3a3d4c'), hex('15161d'), Math.sin(k * 16) * 0.35 + 0.4), 1); }, { gloss: 0.45, id: 10 }, t);
    if (i % 3 === 0) q.limb(cx - Math.cos(t) * s * 0.6, cy - Math.sin(t) * s * 0.6, 0.28, z + 1.8, cx + Math.cos(t) * s * 0.6, cy + Math.sin(t) * s * 0.6, 0.28, z + 1.8, hex('8d7d64'), { gloss: 0.22 });
  }
};
/** Pale fungus that grew under water: soft fingers, swaying one way, with a cold bead at each tip. */
const fingers = (q: Clay, d: Dice, x: number, y: number, n: number, z: number, wide: number, a: number) => {
  for (let i = 0; i < n; i++) {
    const o = d.in(0, TAU), r = wide * Math.sqrt(d.next()), bx = x + Math.cos(o) * r, by = y + Math.sin(o) * r, l = d.in(2.4, 5), b = a + d.in(-0.5, 0.5), ex = bx + Math.cos(b) * l, ey = by + Math.sin(b) * l;
    q.path([[bx, by, 1.15, z], [(bx + ex) / 2, (by + ey) / 2, 1, z + 1.8], [ex, ey, 0.85, z + 1.6]], (_x, _y, t) => mix(hex('4a412f'), hex('94896a'), t.along * 0.9 * t.dome + 0.1), { gloss: 0.5, id: 8 });
    q.blob(ex, ey, 0.9, 0.9, z + 1.9, 0.9, hex('b3b698'), { gloss: 0.5, id: 8 });
  }
};
const strands = (q: Clay, d: Dice, n: number, c1: Rgb, c2: Rgb, from: number, to: number, long: number, rx: number, ry: number, top: number, back = 0) => {
  for (let i = 0; i < n; i++) {
    const a = d.in(from, to), r = d.in(0.5, 0.95), x = Math.cos(a) * r * rx, y = Math.sin(a) * r * ry, l = long * d.in(0.5, 1.1), b = a + Math.atan2(Math.sin(Math.PI - a), Math.cos(Math.PI - a)) * back + d.in(-0.3, 0.3), z = 1 + top * Math.sqrt(Math.max(0, 1 - r * r));
    q.path([[x, y, 0.6, z + 0.4], [x + Math.cos(b) * l * 0.5, y + Math.sin(b) * l * 0.5, 0.5, Math.max(0.6, z - l * 0.4)], [x + Math.cos(b + 0.15) * l, y + Math.sin(b + 0.15) * l, 0.22, Math.max(0.4, z - l)]], dim(mix(c1, c2, d.next()), d.in(0.7, 1.15)), { gloss: 0.35, id: 2 });
  }
};
/** A hand at the end of an arm: palm at 14, fingers reaching to about `long` past it. */
const hand = (q: Clay, skin: Fill, wide: number, long: number, tip: Fill) => {
  q.blob(14, 0, 3.7 * wide, 3.4 * wide, 0.8, 2.7, skin, { id: 5, gloss: 0.22 });
  for (let i = 0; i < 4; i++) { const y = (-2.4 + i * 1.6) * wide, s = (i - 1.5) * 0.6, l = long - Math.abs(i - 1.4) * 0.8; q.path([[15.6, y, 1.1 * wide, 2.2], [16 + l * 0.55, y + s, 1 * wide, 2.9], [16 + l, y + s * 0.9, 0.75 * wide, 1.4]], skin, { id: 5, gloss: 0.22 }); q.blob(16.3 + l, y + s * 0.9, 0.7, 0.55, 1.4, 0.7, tip, { gloss: 0.26 }); }
  q.path([[12.6, -2.4 * wide, 1.2 * wide, 2], [15.4, -4.7 * wide, 1 * wide, 1.8], [18, -5 * wide, 0.6, 0.9]], skin, { id: 5, gloss: 0.22 });
};
/** Mud and slime, thicker low down. */
const slime = (q: Clay, seed: number, much: number) => q.paint((x, y, c) => mix(c, hex('27301f'), smooth(0.46, 0.72, fbm(x * 0.24 + seed, y * 0.24)) * much));

// --- the Drowned ---
const SODDEN = hex('252c30');
const rag: Fill = (x, y, t) => dim(mix(hex('4c4636'), hex('231f19'), smooth(0.35, 0.7, fbm(x * 0.18 + 3, y * 0.18 + 9))), 0.7 + fbm(x * 0.55, y * 0.55) * 0.45 + t.dome * 0.12);
const DROWNED = { c: SODDEN, pants: cloth(SODDEN, hex('3f473f')), shoe: wax, bare: true };
export function drownedTorso() {
  const q = new Clay(60, 62), d = new Dice(201);
  // Heavy and slack: shoulders sloped forward, the undershirt hanging off one of them.
  tube(q, [[-18, 0, 9.6, 0], [-9, 0, 11.4, 0], [1, 0, 11.6, 1]], wax, { id: 5, rough: 1, round: 0.78, gloss: 0.22 });
  q.limb(1, -13, 6.8, 1.8, 0, 13, 7, 1.2, wax, { id: 5, rough: 0.7, gloss: 0.22 });
  for (const s of [-1, 1]) q.blob(-1.5, s * 7, 7.4, 4.6, 5, 3.6, wax, { id: 5, gloss: 0.22 }, s * -0.45);
  for (let i = 0; i < 9; i++) q.blob(-17 + i * 2.6, Math.sin(i * 0.9) * 0.5, 1.2, 1.7, 7 + Math.sin(i / 8 * Math.PI) * 1.8, 1.4, wax, { id: 5, gloss: 0.45 });
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) q.crease(-12 + i * 2.8, s * 2.4, -10 + i * 2.8, s * 9.5, 0.75, -0.9, 5);
  q.all((i, x, y) => {
    if (q.z[i] < 0) return;
    const edge = y + 1.5 + Math.sin(x * 0.55) * 1.6 + (noise(x * 0.8, y * 0.8) - 0.5) * 3 - Math.max(0, x + 2) * 0.55;
    if (edge > 0 || x < -14 + noise(y, 3) * 3) { q.z[i] += 0.9; q.rgb.set(rag(x, y, { along: 0, across: 0, dome: 0.5 }), i * 3); q.gloss[i] = 0.45; q.id[i] = 1; }
  });
  for (let i = 0; i < 9; i++) q.crease(-16 + d.in(-1, 2), 1 + i * 1.5, 0 + d.in(-3, 4), 1.5 + i * 1.35, 0.7, i % 2 ? 1 : -1.1, 1);
  for (let i = 0; i < 16; i++) { const x = d.in(-15, 7), y = -1.5 - Math.sin(x * 0.55) * 1.6 + Math.max(0, x + 2) * 0.55; q.limb(x, y + 1, 0.8, 9, x + d.in(-2, 1), y - d.in(1.5, 4), 0.22, 8.4, rag, { id: 1, gloss: 0.22 }); }
  q.path([[-20, 0, 9, 0], [-16, 0, 10, 0.3]], DROWNED.pants, { id: 3, round: 0.75, rough: 0.6, gloss: 0.3 });
  // Something in the river has been at its back.
  wound(q, -5.5, -7, 6, 3.8, 2.4, 5);
  for (let i = 0; i < 3; i++) q.path([[-9.4 + i * 3, -4.4, 0.8, 7.2], [-9 + i * 3, -7.4, 0.9, 7.4], [-8 + i * 3, -10, 0.6, 5]], bone, { id: 6, gloss: 0.22 });
  mussels(q, d, 1, 13, 17, 7, 5); mussels(q, d, -13, 6, 8, 6.4, 3);
  fingers(q, d, -4, 5, 13, 8.6, 4, 2.6); fingers(q, d, 4, -10, 7, 6.6, 3, -2.4);
  weed(q, d, 5, 7, 2.9, 30, 1.2); weed(q, d, 6, 3, 3.3, 24, 1); weed(q, d, 3, -14, 2.4, 18, 0.9); weed(q, d, -2, 16, 2.8, 14, 0.9);
  q.blob(8, 0, 5, 5.2, 5.8, 2.6, wax, { id: 5, gloss: 0.22 });
  slime(q, 4, 0.5);
  return q;
}
export function drownedChest() {
  const q = new Clay(50, 52), d = new Dice(203);
  tube(q, [[-15, 0, 9.8, -1], [-6, 0, 12, -1.4], [3, 0, 12, -0.8]], wax, { id: 5, rough: 0.9, round: 0.72, gloss: 0.22 }); q.limb(6, -12, 6.8, 0.8, 6, 12, 6.8, 0.8, wax, { id: 5, rough: 0.6, gloss: 0.22 });
  for (const s of [-1, 1]) q.blob(2.5, s * 5.6, 6, 5, 4, 2.8, wax, { id: 5, gloss: 0.22 });
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) q.crease(-2 - i * 2.6, s * 2, -5 - i * 2.4, s * 8, 0.7, -0.9, 5);
  q.path([[-20, 0, 8.8, -0.4], [-16, 0, 9.8, -0.4]], DROWNED.pants, { id: 3, round: 0.75, gloss: 0.3 });
  q.all((i, x, y) => { if (q.z[i] < 0 || q.id[i] === 3) return; const e = -y - 2 + Math.sin(x * 0.5) * 1.8 + (noise(x * 0.8, y * 0.8) - 0.5) * 3; if (e > 0) { q.z[i] += 0.8; q.rgb.set(rag(x, y, { along: 0, across: 0, dome: 0.5 }), i * 3); q.gloss[i] = 0.4; q.id[i] = 1; } });
  // The belly has given way, and the river has cleaned it out.
  wound(q, -8, 4, 6, 5, 3.4, 9); for (let i = 0; i < 3; i++) q.path([[-5 + i * 2.6, 2, 0.8, 6], [-5.6 + i * 2.6, 5.4, 0.85, 6.4], [-5 + i * 2.6, 8.4, 0.5, 4.6]], bone, { id: 6, gloss: 0.22 });
  mussels(q, d, -8, 4.4, 8, 3.6, 3.4); mussels(q, d, 8, -13, 9, 5.4, 3.6); fingers(q, d, 7, 8, 10, 5.4, 4, 0.8);
  weed(q, d, 12, 4, 3.4, 26, 1.1); weed(q, d, 11, -6, 2.8, 24, 1.1); weed(q, d, 2, 12, 2.2, 12, 0.8);
  q.blob(13.4, 0, 5, 5, 1.8, 3, wax, { id: 5, gloss: 0.22 }); slime(q, 8, 0.5);
  return q;
}
export function drownedHead() {
  const q = new Clay(38, 30), d = new Dice(205);
  // Chin on its chest, jaw hanging, all of it swollen smooth.
  q.blob(6.6, 0, 4, 4.8, 0.4, 2.8, wax, { id: 1, gloss: 0.26 }); q.blob(8.8, 0, 2.6, 3, 0.4, 1.5, hex('0e1210'), { gloss: 0.9 });
  q.blob(0, 0, 8.2, 7.3, 1, 7.8, wax, { id: 1, gloss: 0.5, rough: 0.4 }); q.limb(6.4, -3, 1.3, 4, 6.4, 3, 1.3, 4, wax, { id: 1, gloss: 0.26 }); q.limb(6.8, 0, 1.2, 3.4, 8.8, 0, 0.9, 2.8, wax, { id: 1, gloss: 0.26 });
  for (const s of [-1, 1]) { q.blob(0.4, s * 7.4, 1.6, 1.1, 2.6, 1.4, wax, { id: 1, gloss: 0.22 }); q.blob(7.6, s * 2.2, 0.95, 0.95, 3.6, 0.8, hex('c9cdb4'), { gloss: 1, glow: 0.1 }); }
  strands(q, d, 150, hex('0e100d'), hex('2f3122'), 0.95, 5.35, 8, 7.6, 6.8, 7.8, 0.72);
  weed(q, d, -3, 2, 3, 14, 0.9); weed(q, d, 1, -4, 3.7, 12, 0.8);
  fingers(q, d, -2.4, -2.6, 8, 7.4, 2.6, -2.6); mussels(q, d, -4, 3.6, 5, 6.2, 2);
  return q;
}
export function drownedFace() {
  const q = new Clay(34, 30), d = new Dice(207);
  strands(q, d, 90, hex('0e100d'), hex('2f3122'), -1.9, 1.9, 9, 6.4, 6, 5);
  q.blob(1, 0, 8, 7, 1, 6.4, wax, { id: 1, gloss: 0.5, rough: 0.4 }); q.limb(-3, 0, 5.2, 1.2, -6.4, 0, 3.5, 1, wax, { id: 1, gloss: 0.26 });
  // Wide open, and white all the way across.
  for (const s of [-1, 1]) { q.crease(1, s * 1.4, 2.2, s * 4.4, 1.5, -1.8, 1, hex('1d2622')); q.blob(1.6, s * 2.8, 1.35, 1.2, 5, 1, hex('c9cdb4'), { gloss: 1 }); q.limb(3.6, s * 1.2, 0.8, 6.4, 3.3, s * 4.6, 0.7, 5.4, wax, { id: 1, gloss: 0.22 }); }
  q.limb(2.2, 0, 0.8, 6.8, -1, 0, 1.2, 7, wax, { id: 1, gloss: 0.26 });
  q.all((i, x, y) => { if (q.z[i] < 0) return; const e = Math.hypot((x + 4.8) / 2.6, y / 2.5); if (e < 1) { q.z[i] -= 3 * (1 - e * e); q.rgb.set(hex('0c100e'), i * 3); q.gloss[i] = 0.95; q.id[i] = 7; } });
  weed(q, d, -4.8, 0.4, 2.6, 10, 0.8); fingers(q, d, 6, 3.6, 7, 4.6, 2.4, 0.6);
  return q;
}
export function drownedArm() {
  const q = new Clay(68, 24), d = new Dice(209);
  tube(q, [[-22, 0, 5.6, 1], [-13, 0, 5.4, 1], [-4, 0, 4.4, 1], [3, 0, 4.4, 1], [11, 0, 3.2, 1]], wax, { id: 5, gloss: 0.22, rough: 0.5 });
  q.crease(-18, 1.4, -6, 1.8, 0.8, -0.7, 5); q.crease(-1, -1, 9, -0.8, 0.7, -0.6, 5);
  // The skin of the hands has come loose, like a wet glove.
  hand(q, (x, y, t) => dim(mix(hex('7d7d66'), hex('434d40'), smooth(0.45, 0.8, fbm(x * 0.8, y * 0.8))), 0.75 + t.dome * 0.35), 1.1, 6.4, hex('20261f'));
  for (let i = 0; i < 9; i++) { const y = d.in(-3.6, 3.6); q.limb(9.6, y, 0.9, 3.4 - Math.abs(y) * 0.3, d.in(5, 8.5), y * 1.15, 0.25, 3.6 - Math.abs(y) * 0.3, hex('74735c'), { gloss: 0.22 }); }
  wound(q, -1, 1.6, 3.4, 1.8, 1.4, 3); mussels(q, d, -13, 2.4, 6, 4.4, 2.6); weed(q, d, -10, -3, 0.2, 16, 0.8); weed(q, d, -19, 2, 0.1, 12, 0.8);
  return q;
}

// --- the Hooker-on: a dockhand, broad and thick, with his hand grown round his hook ---
const JERSEY = hex('26303a');
const wool: Fill = (x, y, t) => { const rib = Math.sin((x + Math.sin(y * 0.2) * 1.5) * 3.4) * 0.09; return dim(mix(mix(JERSEY, hex('47525a'), smooth(0.55, 0.8, fbm(x * 0.35 + 6, y * 0.35)) * 0.6), hex('2a2019'), smooth(0.56, 0.78, fbm(x * 0.17, y * 0.17 + 5)) * 0.75), 0.78 + rib + t.dome * 0.24 + (noise(x * 3, y * 3) - 0.5) * 0.18); };
const HIDE = hex('5b3a20');
const weathered: Fill = (x, y, t) => { const v = Math.abs(Math.sin((x * 0.3 + fbm(x * 0.25 + 5, y * 0.4) * 7 + y * 0.7) * 1.3)); return dim(mix(mix(hex('6d5640'), hex('4b4338'), smooth(0.45, 0.78, fbm(x * 0.28, y * 0.28 + 3))), hex('2f2320'), (1 - smooth(0.03, 0.15, v)) * 0.55), 0.8 + t.dome * 0.28); };
/** Laid rope: strands winding round it as it runs. */
const hemp: Fill = (x, y, t) => dim(mix(hex('33281a'), hex('836c42'), 0.5 + 0.5 * Math.sin(t.along * 70 + t.across * 2.4)), 0.5 + t.dome * 0.42);
const DOCKER = { c: hex('33302a'), pants: cloth(hex('33302a'), hex('5a513f')), shoe: leather(hex('2c2018')) };
export function hookerTorso() {
  const q = new Clay(64, 66), d = new Dice(211);
  q.blob(-6, 0, 13, 15, 0, 8.4, wool, { id: 1, rough: 1.2 }); q.limb(-0.5, -14.5, 8.4, 2.4, -0.5, 14.5, 8.8, 2.4, wool, { id: 1, rough: 0.9 }); q.blob(1.5, 0, 10.5, 14, 2, 9.6, wool, { id: 1, rough: 0.8 });
  for (let i = 0; i < 9; i++) q.crease(-18, -11 + i * 2.8 + d.in(-1, 1), -7, -9 + i * 2.3, 0.8, i % 2 ? 1.2 : -1.1, 1);
  // Load pad: thick leather over the shoulder he carried on, polished by years of sacks.
  q.all((i, x, y) => {
    if (q.z[i] < 0) return;
    const e = Math.max(Math.abs((x + 0.5) / 9), Math.abs((y - 12) / 9.4)) ** 1 + (Math.hypot((x + 0.5) / 9, (y - 12) / 9.4) - 1) * 0.55;
    if (e < 0.84) { const c = leather(HIDE)(x, y, { along: 0, across: 0, dome: 0.75 }); q.z[i] += 1.9 * smooth(0.86, 0.7, e); q.rgb.set(e > 0.76 ? dim(c, 0.55) : mix(c, hex('8a6338'), smooth(0.5, 0.1, e) * 0.5), i * 3); q.gloss[i] = 0.45; q.id[i] = 4; if (e > 0.68 && e < 0.73 && Math.sin((x + y) * 4) > 0) q.rgb.set(hex('b09a6a'), i * 3); }
  });
  // A coil of rope worn across the body, from the left shoulder to the right hip.
  for (let k = 0; k < 4; k++) tube(q, [[8 - k * 0.6, -5 - k * 2.7, 1.15, 8.4 - k * 0.6], [1.5 - k * 0.8, -7.6 - k * 2.5, 1.2, 11.6 - k * 0.8], [-5.4 - k * 2.3, -2.6 - k * 1.6, 1.2, 11 - k * 0.5], [-9.6 - k * 2.4, 5 - k * 0.6, 1.2, 9.6 - k * 0.8], [-11 - k * 2.4, 12.6 + k * 0.2, 1.1, 6.6 - k * 0.8]].map((p) => p as unknown as [number, number, number, number]), hemp, { id: 11, gloss: 0.08 });
  q.path([[-13, 1, 1.2, 10], [-12.4, 5.4, 1.2, 9.6], [-15.6, 6.6, 1.1, 8.2]], hemp, { id: 11 });
  // Shelves of growth have come up through the wool, thickest down the throwing arm.
  colony(q, [[4, 17, 3.8], [-4, 19, 3.2], [7.4, 11, 2.7], [-9, -10, 2.8]], 8.6, d); threads(q, 3, 8, 5, 13, 0, d, hex('6e211b'));
  for (let i = 0; i < 8; i++) { const a = d.in(0, TAU); q.blob(2 + Math.cos(a) * 6, 15 + Math.sin(a) * 4, 0.75, 0.75, 10.8, 1, mix(hex('8a6a2a'), hex('e8d897'), d.next()), { gloss: 0.22 }); }
  // A thick bare neck in a rolled collar.
  q.blob(7, 0, 6, 7, 6.4, 3, weathered, { id: 5, gloss: 0.15 });
  for (let i = 0; i < 24; i++) { const a = 0.9 + i * 0.19; q.limb(5.6 + Math.cos(a) * 6, Math.sin(a) * 6.8, 1.5, 7.4, 5.6 + Math.cos(a + 0.2) * 6, Math.sin(a + 0.2) * 6.8, 1.5, 7.4, dim(hex('36424c'), i % 2 ? 0.75 : 1.1), { id: 3 }); }
  slime(q, 13, 0.35);
  return q;
}
export function hookerChest() {
  const q = new Clay(54, 58), d = new Dice(213);
  q.path([[-15, 0, 12, -1], [-4, 0, 14, -1.6]], wool, { id: 1, rough: 1, round: 0.7 }); q.limb(6, -13, 8, 0.8, 6, 13, 8, 0.8, wool, { id: 1, rough: 0.8 }); q.blob(1, 0, 13.6, 15.5, 1, 7.6, wool, { id: 1, rough: 0.8 });
  // A docker's apron, slashed open.
  q.slab(-8, 0, 13, 9.5, 5.2, 3, 2.4, leather(hex('46301d')), { id: 4, gloss: 0.3, rough: 0.8 });
  for (const s of [-1, 1]) q.path([[3, s * 8, 1.1, 8], [9, s * 7.4, 1.1, 7.6], [13, s * 6, 1, 5]], leather(hex('38250f')), { id: 4, gloss: 0.3 });
  wound(q, -7, -3, 6.4, 3.4, 2.6, 12); for (let i = 0; i < 3; i++) q.path([[-9 + i * 2.8, 0, 0.8, 7.6], [-9.2 + i * 2.8, -3, 0.85, 8], [-8.4 + i * 2.8, -6, 0.5, 6.6]], bone, { id: 6, gloss: 0.3 });
  for (let k = 0; k < 3; k++) q.path([[9 + k * 0.6, 9 + k * 1.7, 1.35, 7 - k * 0.6], [1, 5.6 + k * 1.8, 1.4, 9], [-7, -8 + k * 1.9, 1.4, 8.6], [-13, -13 + k * 1.7, 1.3, 3.4]], hemp, { id: 11 });
  colony(q, [[8, -13, 3.8], [3, -16, 3], [12, -7, 2.4]], 5.8, d); threads(q, 6, -8, 5, 12, 0, d, hex('6e211b'));
  q.blob(14, 0, 6, 6.2, 1.8, 3.4, weathered, { id: 5, gloss: 0.12 });
  return q;
}
export function hookerHead() {
  const q = new Clay(32, 30), d = new Dice(215), tweed: Fill = (x, y, t) => dim(mix(hex('3b3529'), hex('665b42'), 0.5 + 0.3 * Math.sin((x + y) * 2.6) + 0.3 * Math.sin((x - y) * 2.6)), 0.62 + t.dome * 0.42 + (noise(x * 2.6, y * 2.6) - 0.5) * 0.25);
  // Jaw and beard under a flat cap with its peak pulled low.
  for (let i = 0; i < 90; i++) { const a = d.in(-1.3, 1.3), r = d.in(6.6, 10); q.limb(Math.cos(a) * 5.6, Math.sin(a) * 6, 0.9, 1.4, Math.cos(a) * r, Math.sin(a) * r * 0.86, 0.35, 0.4, dim(mix(hex('241a12'), hex('5a452d'), d.next()), d.in(0.7, 1.1)), { id: 2 }); }
  q.blob(5, 0, 4.4, 5.6, 1.6, 2.6, weathered, { id: 5, gloss: 0.15 }); for (const s of [-1, 1]) { q.blob(8.3, s * 2.3, 0.85, 0.85, 3, 0.8, hex('d9c98e'), { gloss: 1, glow: 0.12 }); q.blob(-0.4, s * 7.8, 1.7, 1.2, 2.2, 1.5, weathered, { id: 5 }); }
  q.blob(5.4, 0, 4.4, 5.4, 4.2, 1.5, (x, y, t) => dim(tweed(x, y, t), 0.72), { id: 4 });
  q.blob(-1.4, 0, 8.4, 8.2, 2.4, 6.6, tweed, { id: 1, rough: 0.7 });
  for (let i = 0; i < 8; i++) { const a = i * TAU / 8 + 0.2; q.crease(-1.4, 0, -1.4 + Math.cos(a) * 8, Math.sin(a) * 8, 0.35, -0.6, 1, hex('211c14')); }
  q.blob(-1.4, 0, 1.2, 1.2, 8.4, 0.9, tweed, { id: 1 });
  // It has split at the back, and what is under it with it.
  wound(q, -5, 3.2, 3.6, 2.8, 2, 17); colony(q, [[-5.4, 3.6, 2.8], [-3, 5.6, 2.2]], 6.4, d);
  return q;
}
export function hookerFace() {
  const q = new Clay(30, 28), d = new Dice(217);
  q.blob(5.6, 0, 4.6, 7.6, 1, 4, cloth(hex('3b3529'), hex('665b42')), { id: 4, rough: 0.6 });
  q.blob(1, 0, 7.8, 7.2, 1, 6.6, weathered, { id: 1, gloss: 0.15, rough: 0.5 });
  for (const s of [-1, 1]) { q.crease(1, s * 1.4, 2.2, s * 4.4, 1.5, -2, 1, hex('1c1210')); q.blob(1.6, s * 2.8, 0.95, 0.9, 5, 0.8, hex('b9b08a'), { gloss: 1 }); q.limb(3.6, s * 1, 1, 6.6, 3.3, s * 4.6, 0.8, 5.6, hex('2f2318'), { id: 2 }); }
  q.limb(2.4, 0, 0.9, 6.8, -1.2, 0.3, 1.5, 7, weathered, { id: 1 });
  for (let i = 0; i < 130; i++) { const a = Math.PI + d.in(-1.35, 1.35), r = d.in(3, 6.6), x = 0.4 + Math.cos(a) * r, y = Math.sin(a) * r, l = d.in(1.6, 3.4); q.limb(x, y, 0.7, 5.2 - r * 0.4, x + Math.cos(a) * l, y + Math.sin(a) * l, 0.25, 2.4, dim(mix(hex('241a12'), hex('5a452d'), d.next()), d.in(0.7, 1.1)), { id: 2 }); }
  q.blob(-3.6, 0, 1.5, 2.4, 5.6, 0.7, hex('1c0607'), { gloss: 0.9 }); for (let i = 0; i < 5; i++) q.blob(-2.9, -1.6 + i * 0.8, 0.4, 0.36, 6.2, 0.5, hex('a3946c'), { gloss: 0.22 });
  colony(q, [[4, -5.6, 2.6], [1, -7, 2]], 4.4, d);
  return q;
}
export function hookerArm() {
  const q = new Clay(66, 26), d = new Dice(219);
  tube(q, [[-22, 0, 6.6, 1], [-13, 0, 6.2, 1], [-5, 0, 5.3, 1], [2, 0, 5.4, 1], [11, 0, 3.8, 1]], weathered, { id: 5, gloss: 0.18, rough: 0.5 });
  tube(q, [[-23, 0, 7.2, 1], [-14, 0, 6.8, 1], [-5, 0, 6.2, 1]], wool, { id: 1, rough: 0.8 });
  // Sleeve rolled above the elbow.
  for (let i = 0; i < 3; i++) q.limb(-4.6 + i * 1.3, -5.2, 1.2, 2.6, -4.6 + i * 1.3, 5.2, 1.2, 2.6, dim(hex('36424c'), 0.7 + i * 0.16), { id: 1 });
  for (const y of [2.6, -2.2]) q.crease(-21, y, -7, y * 0.7, 0.9, y > 0 ? 0.8 : -0.9, 1);
  q.crease(1, -1.4, 10, -1, 0.8, -0.7, 5); q.crease(0, 2, 9, 1.6, 0.7, -0.6, 5);
  hand(q, weathered, 1.22, 4.8, hex('241812'));
  // Tarred twine round the wrist.
  for (let i = 0; i < 4; i++) q.limb(8.6 + i * 0.85, -3.3, 0.55, 2.6, 8.4 + i * 0.85, 3.3, 0.55, 2.6, dim(hex('4a3a22'), i % 2 ? 0.75 : 1.15), {});
  colony(q, [[4, 3, 1.9], [0, 4, 1.7]], 4, d); threads(q, 4, 0, 5, 9, 0, d, hex('6e211b'), 0.6);
  return q;
}
/** A cargo hook: a wooden cross-grip, a steel shank and a deep bright curve. The rope is made fast at the grip, at -11. */
export function cargoHook() {
  const q = new Clay(32, 22), iron: Fill = (x, y, t) => dim(mix(hex('545a5e'), hex('6b3f25'), smooth(0.5, 0.74, fbm(x * 0.7 + 3, y * 0.7)) * 0.75), 0.62 + t.dome * 0.62), pts: [number, number, number, number][] = [[-10, 0, 1.35, 1.4], [-2, 0, 1.4, 1.4]];
  for (let i = 0; i <= 14; i++) { const a = -Math.PI / 2 + i / 14 * 3.9; pts.push([4 + Math.cos(a) * 6.4, 6.4 + Math.sin(a) * 6.4 - 0.0, 1.55 - i * 0.075, 1.4]); }
  q.path(pts.map(([x, y, r, z]) => [x, y - 3, r, z] as [number, number, number, number]), iron, { id: 2, gloss: 0.85 });
  q.limb(-10, -7.6, 1.8, 1.6, -10, 1.8, 1.8, 1.6, (x, y, t) => dim(hex('6a4524'), 0.7 + noise(x * 3, y * 0.6) * 0.35 + t.dome * 0.25), { id: 1, gloss: 0.3 });
  // Bright where it bites, and not clean.
  q.paint((x, y, c, _z, id) => { if (id !== 2) return; const p = Math.hypot(x + 0.6, y - 5.8); return mix(mix(c, hex('c8cdd0'), smooth(5, 1, p) * 0.7), hex('4a0f0e'), smooth(0.5, 0.62, fbm(x * 0.5 + 9, y * 0.5)) * smooth(-2, 6, x + y) * 0.8); });
  return q;
}
/** A length of the same rope, drawn end to end as often as it takes. */
export function hemprope() {
  const q = new Clay(28, 6);
  q.limb(-14, 0, 1.45, 0.8, 14, 0, 1.45, 0.8, (x, y, t) => dim(mix(hex('33281a'), hex('836c42'), 0.5 + 0.5 * Math.sin(x * TAU / 2.8 + t.across * 2.2)), 0.66 + t.dome * 0.45), { id: 1, rough: 0.2 });
  return q;
}

// --- the Bloat: a big man, drowned in the hold and blown up tight ---
const TIGHT = soaked(hex('686247'), hex('3f4034'), hex('2a1c2b'));
const taut: Fill = (x, y, t) => {
  // Stretched thin at the top, where what is inside shows through.
  const c = TIGHT(x, y, t), web = Math.abs(Math.sin((x * 0.16 + fbm(x * 0.13 + 2, y * 0.13) * 9 - y * 0.2) * 1.4));
  return mix(mix(c, hex('84703f'), smooth(0.72, 1, t.dome) * 0.45), hex('452a45'), (1 - smooth(0.02, 0.12, web)) * 0.6);
};
const shirt: Fill = (x, y, t) => dim(mix(hex('4e4434'), hex('2f2d26'), smooth(0.4, 0.7, fbm(x * 0.2 + 7, y * 0.2))), 0.68 + fbm(x * 0.6, y * 0.6) * 0.42 + t.dome * 0.14 + (Math.abs(Math.sin(y * 1.5)) < 0.16 ? 0.12 : 0));
const BIG = { c: hex('2f2c25'), pants: cloth(hex('2f2c25'), hex('4f4838')), shoe: leather(hex('29201a')) };
const blisters = (q: Clay, d: Dice, n: number, cx: number, cy: number, rx: number, ry: number) => { for (let i = 0; i < n; i++) { const a = d.in(0, TAU), k = Math.sqrt(d.next()), x = cx + Math.cos(a) * rx * k, y = cy + Math.sin(a) * ry * k, j = q.cols * Math.floor((y + q.h / 2) * 4) + Math.floor((x + q.w / 2) * 4), r = d.in(0.9, 2.5); if (!(q.z[j] > 1)) continue; q.blob(x, y, r, r * 0.9, q.z[j] - 0.4, r * 0.8, (_x, _y, t) => mix(hex('43242a'), hex('8a7a48'), t.dome), { gloss: 0.5, id: 12 }); } };
export function bloatTorso() {
  const q = new Clay(74, 74), d = new Dice(221);
  // The whole back is one drum, and the shoulders are only what sticks out of it.
  q.limb(2, -15.5, 8.4, 1.4, 2, 15.5, 8.4, 1.4, taut, { id: 5, gloss: 0.26 }); q.blob(-5, 0, 20, 20.5, 0, 17, taut, { id: 5, gloss: 0.3, rough: 1.1, grain: 0.2 });
  for (const s of [-1, 1]) q.blob(-9, s * 9.6, 11, 9.4, 5.6, 8.4, taut, { id: 5, gloss: 0.3 }, s * 0.3);
  // His shirt has split from the collar down and hangs on at the sides.
  q.all((i, x, y) => { if (q.z[i] < 0) return; const w = 9 + 3.6 * Math.sin(x * 0.16 + 1) + (noise(x * 0.5, y * 0.5) - 0.5) * 5, k = Math.abs(y - 1) - w; if (k > 0 && x < 9) { q.z[i] += 0.9; q.rgb.set(shirt(x, y, { along: 0, across: 0, dome: 0.5 }), i * 3); q.gloss[i] = 0.25; q.id[i] = 1; } else if (k > -0.9 && x < 9) { q.z[i] -= 0.5; for (let e = 0; e < 3; e++) q.rgb[i * 3 + e] *= 0.55; } });
  for (let i = 0; i < 12; i++) { const s = i % 2 ? 1 : -1, x = d.in(-20, 6); q.crease(x, s * 11, x + d.in(-3, 3), s * 19, 0.8, i % 3 ? -1 : 1, 1); }
  for (let i = 0; i < 18; i++) { const s = i % 2 ? 1 : -1, x = d.in(-20, 7), w = 9 + 3.6 * Math.sin(x * 0.16 + 1); q.limb(x, 1 + s * (w + 0.8), 0.9, 13, x + d.in(-2, 2), 1 + s * (w - d.in(2, 4.5)), 0.2, 14, shirt, { id: 1 }); }
  // Braces, cutting in like wire round a sack.
  for (const s of [-1, 1]) { const line: [number, number][] = [[-23, s * 5], [-14, s * 6.6], [-4, s * 8.4], [6, s * 8.6], [11, s * 7]]; for (let i = 0; i + 1 < line.length; i++) q.crease(...line[i], ...line[i + 1], 2.4, -2.6); for (let i = 0; i + 1 < line.length; i++) { const z = (p: [number, number]) => Math.max(0.5, q.z[q.cols * Math.floor((p[1] + q.h / 2) * 4) + Math.floor((p[0] + q.w / 2) * 4)]); q.limb(...line[i], 1.15, z(line[i]) - 0.3, ...line[i + 1], 1.15, z(line[i + 1]) - 0.3, leather(hex('4a331e')), { id: 4, gloss: 0.3 }); } }
  q.path([[-20, 0, 11.5, -1], [-14, 0, 14, -1]], BIG.pants, { id: 3, round: 0.7 });
  // Splits already starting, wet inside.
  for (const [x1, y1, x2, y2] of [[-13, -3, -3, -1], [-7, 3, 1, 5.4], [-17, 2, -11, 4]] as const) { q.crease(x1, y1, x2, y2, 1.5, -2.2, 5, hex('4d0f12'), 1); q.crease(x1, y1 + 0.5, x2, y2 + 0.5, 0.6, -0.8, 5, hex('9c3329'), 0.8); }
  blisters(q, d, 20, -7, 1, 15, 11);
  colony(q, [[1, -14, 4.2], [-6, -18, 3.4], [6, -9, 2.8]], 11, d); fingers(q, d, -14, 9, 9, 12, 4, 2.6); weed(q, d, 6, 10, 2.8, 26, 1.2); weed(q, d, 0, -8, 3.6, 18, 1);
  q.blob(10, 0, 6, 8, 8, 3.4, TIGHT, { id: 5, gloss: 0.45 });
  slime(q, 19, 0.3);
  return q;
}
export function bloatChest() {
  const q = new Clay(70, 70), d = new Dice(223);
  q.limb(8, -16, 8.4, 0.6, 8, 16, 8.4, 0.6, taut, { id: 5, gloss: 0.26 }); q.blob(-3, 0, 20, 20, 0, 17, taut, { id: 5, gloss: 0.6, rough: 1, grain: 0.2 }); q.path([[-19, 0, 11.5, -1], [-12, 0, 14, -1]], BIG.pants, { id: 3, round: 0.7 });
  q.all((i, x, y) => { if (q.z[i] < 0 || q.id[i] === 3) return; const w = 10 + 3 * Math.sin(x * 0.18) + (noise(x * 0.5, y * 0.5) - 0.5) * 5, k = Math.abs(y) - w; if (k > 0 && x < 13) { q.z[i] += 0.9; q.rgb.set(shirt(x, y, { along: 0, across: 0, dome: 0.5 }), i * 3); q.gloss[i] = 0.2; q.id[i] = 1; } });
  q.crease(-6.4, 0.2, -4.6, 0.2, 1.6, -2.4, 5, hex('2a1a1c'), 1);
  for (const [x1, y1, x2, y2] of [[-14, -5, -7, -4], [-2, 3, 7, 5], [-12, 5, -7, 7]] as const) { q.crease(x1, y1, x2, y2, 1.5, -2.2, 5, hex('4d0f12'), 1); q.crease(x1, y1 + 0.5, x2, y2 + 0.5, 0.6, -0.8, 5, hex('9c3329'), 0.8); }
  blisters(q, d, 18, -3, 0, 15, 11); colony(q, [[10, 12, 3.8], [5, 16, 3]], 7, d); weed(q, d, 12, -6, 2.9, 26, 1.2);
  q.blob(15, 0, 6, 7, 2, 4, TIGHT, { id: 5, gloss: 0.22 });
  return q;
}
/** What is left once it has gone off: a rind lying open, ribs sprung outward. */
export function bloatHusk() {
  const q = new Clay(78, 78), d = new Dice(225);
  q.limb(10, -14, 6, 0.2, 10, 14, 6, 0.2, TIGHT, { id: 5, gloss: 0.22 }); q.path([[-20, 0, 9.6, -1], [-14, 0, 11, -1]], BIG.pants, { id: 3, round: 0.6 });
  for (let i = 0; i < 15; i++) { const a = i * TAU / 15 + d.in(-0.14, 0.14), r = d.in(17, 25), w = d.in(3, 5); q.path([[-3 + Math.cos(a) * 9, Math.sin(a) * 9, w + 1, 1.6], [-3 + Math.cos(a) * r * 0.75, Math.sin(a) * r * 0.75, w, 2.6], [-3 + Math.cos(a + d.in(-0.15, 0.15)) * r, Math.sin(a) * r, w * 0.35, 0.6]], (x, y, t) => i % 4 === 1 ? shirt(x, y, t) : mix(meat(x, y, t), taut(x, y, t), smooth(0.35, 0.8, t.along)), { id: 5, gloss: 0.6, rough: 0.9, round: 0.55 }); }
  q.blob(-3, 0, 14, 13.5, 0.6, 3, meat, { id: 7, gloss: 0.95, rough: 2.4, grain: 0.7 });
  q.shape((x, y, z, id) => id === 7 ? z - 1.4 * Math.sqrt(Math.max(0, 1 - Math.hypot((x + 3) / 13, y / 12.5))) : z);
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) { const x = -10 + i * 3.8; q.path([[x, s * 1.6, 1.1, 2.8], [x + d.in(-1, 1), s * 8, 1.15, 6.4], [x + d.in(-2, 2), s * d.in(12, 15), 0.6, 9]], bone, { id: 6, gloss: 0.22 }); }
  for (let i = 0; i < 8; i++) q.blob(-14 + i * 3.2, d.in(-0.5, 0.5), 1.6, 1.9, 2.4, 1.9, bone, { id: 6, gloss: 0.3 });
  tube(q, [[-12, 4, 1.7, 2.6], [-6, 8, 1.8, 3.2], [-1, 3.4, 1.7, 3.4], [-6, -4, 1.8, 3], [1, -7.6, 1.6, 3], [6, -3, 1.4, 2.6]], (x, y, t) => dim(mix(hex('6d2a2a'), hex('a37a5e'), t.dome * 0.6), 0.8 + noise(x, y) * 0.3), { id: 8, gloss: 1 });
  threads(q, -3, 0, 9, 20, 0, d); q.blob(15, 0, 5.6, 6, 1, 3.6, TIGHT, { id: 5, gloss: 0.22 });
  return q;
}
export function bloatHead() {
  const q = new Clay(32, 30), d = new Dice(227);
  // Sunk in a collar of its own neck, features squeezed to nothing.
  q.blob(-1, 0, 9, 9.4, 0.4, 6.4, TIGHT, { id: 1, gloss: 0.26 }); q.blob(3.4, 0, 7, 7.6, 1.4, 5.6, TIGHT, { id: 1, gloss: 0.26 });
  for (const s of [-1, 1]) { q.blob(5.4, s * 4.2, 4, 3.6, 2, 4.4, TIGHT, { id: 1, gloss: 0.3 }); q.crease(7, s * 1.4, 8.4, s * 3.8, 1, -1.8, 1, hex('2b1a22')); q.blob(8.2, s * 2.4, 0.7, 0.8, 4.2, 0.7, hex('d8d0a0'), { gloss: 1, glow: 0.12 }); }
  q.blob(10, 0, 1.8, 2.6, 1.6, 1.6, hex('24090d'), { gloss: 0.95 }); q.limb(9.6, 0, 1.4, 1.6, 12.8, 0.8, 1.2, 1.2, hex('51283a'), { gloss: 1 });
  for (let i = 0; i < 90; i++) { const a = d.in(1.1, 5.2), r = d.in(1, 7), x = Math.cos(a) * r - 1, y = Math.sin(a) * r, l = d.in(2, 4), b = a + d.in(-0.4, 0.4), z = 0.8 + 7 * Math.sqrt(Math.max(0, 1 - (r / 8.6) ** 2)); q.limb(x, y, 0.4, z + 0.3, x + Math.cos(b) * l, y + Math.sin(b) * l, 0.2, Math.max(0.5, z - l * 0.5), dim(mix(hex('1d1812'), hex('4b402c'), d.next()), d.in(0.7, 1.1)), { gloss: 0.6, id: 2 }); }
  blisters(q, d, 5, -1, 0, 7, 7); weed(q, d, -1, 3, 2.8, 12, 0.9);
  return q;
}
export function bloatFace() {
  const q = new Clay(32, 32), d = new Dice(229);
  q.blob(0, 0, 9.4, 9.6, 0.6, 6.6, TIGHT, { id: 1, gloss: 0.26 }); for (const s of [-1, 1]) { q.blob(-1.4, s * 4.4, 4.6, 4.2, 3, 5, TIGHT, { id: 1, gloss: 0.3 }); q.crease(2, s * 1.2, 2.8, s * 4.8, 1.2, -2, 1, hex('2b1a22')); q.blob(2.4, s * 3, 0.7, 1.1, 6, 0.7, hex('cfc79a'), { gloss: 1 }); }
  q.limb(2.4, 0, 0.9, 6.6, -0.8, 0, 1.5, 7, TIGHT, { id: 1, gloss: 0.26 }); q.blob(-4.6, 0, 1.8, 2.8, 6, 1, hex('24090d'), { gloss: 0.95 }); q.limb(-4.6, 0.2, 1.3, 7, -8, 1.4, 1.2, 5.6, hex('51283a'), { gloss: 1 });
  blisters(q, d, 5, 1, 0, 7, 7); for (let i = 0; i < 50; i++) { const a = d.in(-1.6, 1.6), x = Math.cos(a) * 8, y = Math.sin(a) * 8.4, l = d.in(1.5, 3.4); q.limb(x, y, 0.5, 2.4, x + Math.cos(a) * l, y + Math.sin(a) * l, 0.2, 0.6, dim(hex('342b1d'), d.in(0.6, 1.3)), { gloss: 0.26 }); }
  return q;
}
export function bloatArm() {
  const q = new Clay(68, 28), d = new Dice(231);
  tube(q, [[-22, 0, 7.8, 1], [-13, 0, 7.4, 1], [-4.5, 0, 5.6, 1], [3, 0, 6.6, 1], [11, 0, 4.6, 1]], taut, { id: 5, gloss: 0.5, rough: 0.4 });
  tube(q, [[-23, 0, 8.2, 1], [-15, 0, 7.8, 1]], shirt, { id: 1, rough: 0.8 }); for (let i = 0; i < 12; i++) { const y = d.in(-6, 6); q.limb(-14, y, 0.9, 7 - Math.abs(y) * 0.6, d.in(-12, -8), y * 0.9, 0.25, 6.4 - Math.abs(y) * 0.6, shirt, { id: 1 }); }
  // Swollen past the cuff that is still buttoned round the wrist.
  q.limb(9.4, -4, 1, 2.4, 9.4, 4, 1, 2.4, shirt, { id: 1 });
  hand(q, TIGHT, 1.4, 4, hex('30242c')); blisters(q, d, 6, -2, 0, 12, 4); q.crease(-3, -2, 5, 1, 1.2, -1.6, 5, hex('4d0f12'), 1);
  return q;
}
export { clamp };
export const pieces: Record<string, Clay> = {
  dwBody: drownedTorso(), dwChest: drownedChest(), dwHead: drownedHead(), dwFace: drownedFace(), dwArm: drownedArm(), dwLeg: looseLeg(DROWNED), dwThigh: trouser(SODDEN, 21), dwFoot: barefoot(DROWNED, 22), dwLegs0: lyingLegs(0, 0, DROWNED), dwLegs1: lyingLegs(1, 0, DROWNED), dwOneLeg: lyingLegs(0, 1, DROWNED), dwNoLegs: lyingLegs(0, 2, DROWNED),
  hkBody: hookerTorso(), hkChest: hookerChest(), hkHead: hookerHead(), hkFace: hookerFace(), hkArm: hookerArm(), hkLeg: looseLeg(DOCKER), hkThigh: trouser(DOCKER.c, 23, 1.1), hkBoot: boot(DOCKER.c, hex('2c2018'), 24), hkLegs0: lyingLegs(1, 0, DOCKER), hkLegs1: lyingLegs(2, 0, DOCKER), hkOneLeg: lyingLegs(0, 1, DOCKER), hkNoLegs: lyingLegs(0, 2, DOCKER), hkHook: cargoHook(), hkRope: hemprope(),
  blBody: bloatTorso(), blChest: bloatChest(), blHusk: bloatHusk(), blHead: bloatHead(), blFace: bloatFace(), blArm: bloatArm(), blLeg: looseLeg(BIG), blThigh: trouser(BIG.c, 25, 1.25), blBoot: boot(BIG.c, hex('29201a'), 26), blLegs0: lyingLegs(0, 0, BIG), blLegs1: lyingLegs(2, 0, BIG), blOneLeg: lyingLegs(0, 1, BIG), blNoLegs: lyingLegs(0, 2, BIG),
};
