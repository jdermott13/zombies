// The river landing's animals: the Heron and the Rats. Forward is +x, and the right side is +y.
import { Clay, Dice, clamp, dim, fbm, hex, mix, noise, smooth, type Fill, type Rgb } from './clay.ts';
import { bone, colony, meat, shelf, threads } from './figures.ts';

const TAU = Math.PI * 2;
const SLATE = hex('2f3535'), PALE = hex('7c796a'), NIGHT = hex('0f1113'), SHANK = hex('4b4634'), HORN = hex('8d6f36');
/** Peels a surface back to raw flesh inside a ragged oval. */
const wound = (q: Clay, cx: number, cy: number, rx: number, ry: number, deep: number, seed = 0) => q.all((i, x, y) => {
  if (q.z[i] < 0) return;
  const h = Math.hypot((x - cx) / rx, (y - cy) / ry) + (fbm(x * 0.6 + seed, y * 0.6) - 0.5) * 0.7;
  if (h < 0.88) { q.z[i] -= deep * (1 - h) + 0.4; q.rgb.set(meat(x, y, { along: 0, across: 0, dome: 0.6 - h * 0.35 }), i * 3); q.gloss[i] = 0.8; q.id[i] = 7; }
  else if (h < 1.4) { const k = (1 - smooth(0.88, 1.4, h)) * 0.75; for (let e = 0; e < 3; e++) q.rgb[i * 3 + e] = q.rgb[i * 3 + e] * (1 - k) + [0.13, 0.03, 0.03][e] * k; }
});
/** One feather, from its root to its tip: a dark shaft with a paler edge, sagging toward the tip. */
const feather = (q: Clay, x: number, y: number, a: number, long: number, wide: number, z: number, c: Rgb, edge: Rgb, drop = 1.2) => {
  const ux = Math.cos(a), uy = Math.sin(a);
  q.path([[x, y, wide * 0.7, z], [x + ux * long * 0.55, y + uy * long * 0.55, wide, z - drop * 0.4], [x + ux * long, y + uy * long, wide * 0.45, z - drop]],
    (px, py, t) => { const v = Math.abs(t.across), barb = Math.sin((t.along * long * 1.5 + v * 5)) * 0.07; return v < 0.13 ? dim(c, 0.55) : dim(mix(c, edge, smooth(0.45, 1, v) * 0.7), 0.86 + barb + noise(px * 1.2, py * 1.2) * 0.2); }, { round: 0.32, id: 1, gloss: 0.12 });
};
/** Down gone to wet strings. */
const shag = (q: Clay, d: Dice, n: number, at: () => [number, number, number, number], c: Rgb, long = 3) => {
  for (let i = 0; i < n; i++) { const [x, y, z, a] = at(), l = long * d.in(0.5, 1.2), b = a + d.in(-0.35, 0.35); q.limb(x, y, 0.55, z, x + Math.cos(b) * l, y + Math.sin(b) * l, 0.15, Math.max(0.3, z - 0.8), dim(c, d.in(0.6, 1.35)), { id: 1, gloss: 0.1 }); }
};

// --- the Heron ---
export function heronBody() {
  const q = new Clay(74, 40), d = new Dice(301);
  // Deep in the chest and narrowing to a short blunt tail.
  for (let i = -3; i <= 3; i++) feather(q, -17, i * 1.5, Math.PI + i * 0.07, 16 - Math.abs(i) * 1.2, 2.1, 2.6 - Math.abs(i) * 0.3, SLATE, dim(PALE, 0.7));
  q.path([[-19, 0, 6, 1.5], [-9, 0, 9.8, 2], [3, 0, 11.6, 2], [13, 0, 9.2, 3], [21, 0, 5.6, 4.5]], (x, y, t) => dim(mix(SLATE, PALE, smooth(0.5, 0.8, fbm(x * 0.24, y * 0.5 + 3)) * 0.35), 0.62 + t.dome * 0.4), { id: 1, rough: 1, round: 0.86 });
  // Rows of small feathers, laid like slates from the tail forward.
  for (let r = 0; r < 13; r++) { const x = -17 + r * 2.9, w = 10.2 * Math.sqrt(clamp(1 - ((x - 2) / 23) ** 2)); for (let y = -w; y <= w; y += 2.5) { const j = d.in(-0.7, 0.7), z = 2 + 9 * Math.sqrt(clamp(1 - (y / (w + 1.4)) ** 2)); if (d.next() < 0.1) continue; feather(q, x + j + 2, y + (r % 2) * 1.2, Math.PI + y * 0.035, 4.6, 1.45, z, dim(SLATE, d.in(0.72, 1.15)), dim(PALE, 0.72), 0.9); } }
  // Its spine has come up through the feathers from tail to neck.
  wound(q, -1, 0, 17, 3.6, 1.6, 5);
  for (let i = 0; i < 12; i++) { const x = -15 + i * 2.7, z = 9.4 + Math.sin(i * 0.34) * 1.6; q.blob(x, 0, 1.25, 1.7, z, 1.6, bone, { id: 6, gloss: 0.3 }); for (const s of [-1, 1]) q.limb(x, s * 1, 0.55, z + 0.6, x - 1.1, s * 3.1, 0.3, z - 0.7, bone, { id: 6, gloss: 0.3 }); }
  // Fungus has settled down one side, in shelves, the way it grows on a dead tree.
  for (const [x, y, r, a] of [[-9, 6.2, 4, 1.9], [-4, 7.4, 4.6, 1.6], [2, 7.6, 3.6, 1.4], [-6.5, 4, 2.8, 1.8]]) shelf(q, x, y, r, a, 8.4, d, 0.25);
  colony(q, [[8, -5, 2.2], [11.5, -3.4, 1.6], [-13, -4, 1.7]], 9, d); threads(q, 0, 0, 7, 11, 0, d);
  shag(q, d, 60, () => { const s = d.next() < 0.5 ? -1 : 1, x = d.in(8, 23); return [x, s * (9.6 - (x - 8) * 0.34), 4, s * 1.1 + 0.2]; }, dim(PALE, 0.62), 4);
  return q;
}
/** A folded wing. The shoulder is toward +x, and the long black feathers lie back over the tail. */
export function heronWing() {
  const q = new Clay(66, 24), d = new Dice(303);
  for (let i = 0; i < 7; i++) feather(q, 2 - i * 1.6, 3.2 - i * 0.9, Math.PI + 0.1 - i * 0.03, 30 - i * 2.2, 2.3, 2.4 + i * 0.35, NIGHT, hex('30373f'), 1.6);
  q.path([[-6, 0.5, 5, 2.4], [6, 1, 6.6, 2.8], [17, 0, 5.2, 3], [23, -2, 2.8, 2.6]], (x, y, t) => dim(mix(SLATE, NIGHT, 0.25), 0.7 + t.dome * 0.35 + noise(x, y) * 0.1), { id: 1, round: 0.62 });
  for (let r = 0; r < 8; r++) for (let k = -2; k <= 2; k++) feather(q, -5 + r * 3.7, 0.8 + k * 2.2 - Math.max(0, r - 5) * 0.8, Math.PI + 0.12, 7 - r * 0.35, 1.7, 6.2 - Math.abs(k) * 0.9 + r * 0.12, dim(SLATE, d.in(0.72, 1.12)), dim(PALE, 0.75), 1);
  // The black patch every heron has at the bend of the wing.
  q.paint((x, y, c) => mix(c, NIGHT, smooth(15, 20, x) * 0.8));
  shag(q, d, 26, () => [d.in(-22, 14), d.in(4, 7), 2.4, 2.4], SLATE, 3);
  return q;
}
/** The whole neck, from the breast at the left to the skull, to be laid along a curve. The feathers have gone in patches, and the cords underneath show. */
export function heronNeck() {
  const q = new Clay(108, 20), d = new Dice(307), thick = (x: number) => 3.4 + 4.2 * (1 - smooth(-52, -14, x)) + 0.5 * smooth(30, 50, x);
  const pts: [number, number, number, number][] = [];
  for (let x = -53; x <= 53; x += 4) pts.push([x, 0, thick(x), 1.2]);
  q.path(pts, (x, y, t) => { const v = Math.abs(t.across), streak = smooth(0.5, 0.66, noise(x * 0.3, y * 2 + 9)) * smooth(0.55, 0.1, v); return dim(mix(mix(PALE, SLATE, 0.35 + 0.5 * v), NIGHT, streak * 0.8), 0.58 + t.dome * 0.44); }, { id: 1, rough: 0.6 });
  // Soft feathers lying back toward the body, longer where the neck runs into the breast.
  shag(q, d, 420, () => { const x = d.in(-52, 51), w = thick(x), y = d.in(-w * 0.93, w * 0.93); return [x, y, 1.2 + w * 0.86 * Math.sqrt(1 - (y / w) ** 2), Math.PI + y * 0.1]; }, mix(PALE, SLATE, 0.45), 4);
  // One long tear down the back of it, narrowing to nothing at both ends.
  wound(q, 2, -0.4, 21, 1.5, 0.8, 11);
  for (let i = 0; i < 12; i++) q.blob(-14 + i * 2.8, -0.4, 0.9, 0.95, 3.5, 1, bone, { id: 6, gloss: 0.3 });
  return q;
}
/** The head, with the bill as long again as the skull and more. */
export function heronHead() {
  const q = new Clay(66, 18), d = new Dice(311);
  // Two black plumes trail from the back of the skull.
  for (const s of [-1, 1]) q.path([[-14, s * 1.8, 1, 5], [-22, s * 3.2, 0.7, 4], [-30, s * 3.4 + 0.8, 0.25, 2.6]], dim(NIGHT, 1.1), { gloss: 0.25 });
  q.path([[-16, 0, 3.6, 1.2], [-9, 0, 4.8, 1.6], [-2, 0, 3.4, 1.6]], (x, y, t) => { const v = Math.abs(t.across); return dim(mix(PALE, NIGHT, smooth(0.28, 0.5, v) * smooth(0.95, 0.75, v)), 0.7 + t.dome * 0.45); }, { id: 1, rough: 0.4 });
  // A dagger: horn worn yellow and split along the ridge, stained toward the point.
  q.path([[-4, 0, 2.7, 1.4], [8, 0, 2, 1.6], [20, 0, 1.25, 1.4], [30, 0, 0.35, 1]], (x, y, t) => dim(mix(mix(HORN, hex('b09a62'), smooth(0.7, 1, t.dome) * 0.5), hex('3d120e'), smooth(12, 27, x + (noise(x * 0.7, y * 2) - 0.5) * 9) * 0.85), 0.6 + t.dome * 0.45), { id: 3, gloss: 0.4 });
  q.crease(-3, 0, 20, 0, 0.3, -0.6, 3, hex('2c2212')); q.crease(2, 1.2, 10, 1.4, 0.25, -0.5, 3, hex('2c2212'));
  for (const s of [-1, 1]) q.blob(-4.8, s * 3, 1.05, 0.95, 4.6, 0.9, hex('c9b35a'), { gloss: 1, glow: 0.12 });
  // One side of the skull is bare.
  wound(q, -10, 2, 3, 1.8, 0.4, 14); q.blob(-10, 1.9, 1.9, 1.1, 5.2, 0.7, bone, { id: 6, gloss: 0.3 });
  colony(q, [[-13, -1.4, 1.6]], 5.4, d);
  return q;
}
export function heronJaw() {
  const q = new Clay(44, 8);
  q.path([[-14, 0, 2.1, 0.8], [2, 0, 1.5, 0.8], [18, 0, 0.3, 0.6]], (x, y, t) => dim(mix(HORN, hex('541a16'), smooth(0.35, 0.75, t.dome)), 0.7), { gloss: 0.4 });
  return q;
}
const scales: Fill = (x, y, t) => dim(mix(SHANK, hex('1f1d16'), smooth(0.3, 0.7, noise(x * 1.7, y * 0.5))), 0.65 + t.dome * 0.5);
export function heronLeg() {
  const q = new Clay(60, 12), d = new Dice(313);
  // Feathered down to the joint, then bare bone and scale.
  q.path([[-26, 0, 3.6, 1.2], [-12, 0, 2, 1.2], [0, 0, 1.5, 1.2]], (x, y, t) => dim(SLATE, 0.6 + t.dome * 0.4), { id: 1, rough: 0.5 });
  q.path([[-2, 0, 1.9, 1.1], [3, 0, 1.4, 1], [24, 0, 1.3, 0.8]], scales, { gloss: 0.25 });
  for (let i = 0; i < 9; i++) q.crease(4 + i * 2.2, -1.4, 4.6 + i * 2.2, 1.4, 0.25, -0.4);
  shag(q, d, 34, () => [d.in(-25, -6), d.in(-2.4, 2.4), 2, 0], SLATE, 3.4);
  return q;
}
export function heronFoot() {
  const q = new Clay(34, 30);
  for (const [a, l] of [[-0.62, 13.5], [0, 15.5], [0.62, 13.5], [2.8, 8]]) { const ux = Math.cos(a), uy = Math.sin(a); q.path([[-1, 0, 1.4, 0.8], [-1 + ux * l * 0.5, uy * l * 0.5, 1.15, 0.9], [-1 + ux * l, uy * l, 0.7, 0.5]], scales, { gloss: 0.25 }); q.limb(-1 + ux * l, uy * l, 0.55, 0.9, -1 + ux * (l + 2.2), uy * (l + 2.2), 0.12, 0.3, hex('15120c'), { gloss: 0.5 }); for (const k of [0.45, 0.72]) q.blob(-1 + ux * l * k, uy * l * k, 1.45, 1.35, 0.6, 0.9, scales, { gloss: 0.25 }); }
  q.blob(-1, 0, 2, 1.9, 0.8, 1.7, scales, { gloss: 0.25 });
  return q;
}
/** Lying where it fell, on one side, with a wing thrown open. The neck is a piece of its own. */
export function heronDead(cut = false) {
  const q = new Clay(120, 104), d = new Dice(317);
  // Legs folded any way they landed.
  q.path([[-12, 5, 3, 1.4], [-27, 15, 1.8, 1.4], [-34, 15, 1.4, 1.2], [-49, 4, 1.2, 0.8]], scales, { gloss: 0.25 });
  q.path([[-13, -2, 3, 1.2], [-32, -4, 1.7, 1.2], [-36, -5, 1.4, 1], [-50, -17, 1.2, 0.8]], scales, { gloss: 0.25 });
  for (const [x, y, a] of [[-49, 4, 3.6], [-50, -17, 3.9]]) for (const o of [-0.45, 0, 0.45]) q.path([[x, y, 1.2, 0.7], [x + Math.cos(a + o) * 8, y + Math.sin(a + o) * 8, 0.6, 0.5]], scales, { gloss: 0.25 });
  if (!cut) {
    // The open wing: long black fingers at the end, shorter feathers toward the body, small ones over their roots.
    const root = { x: 6, y: -8 }, bend = { x: 14, y: -26 }, tip = { x: 2, y: -40 };
    for (let i = 0; i < 9; i++) { const k = i / 8, a = -2.05 - k * 0.72; feather(q, tip.x + (bend.x - tip.x) * k * 0.7, tip.y + (bend.y - tip.y) * k * 0.7, a, 22 + 4 * Math.sin(k * 3), 2.3, 1.6 + k * 0.6, NIGHT, hex('2e353c')); }
    for (let i = 0; i < 9; i++) { const k = i / 8; feather(q, bend.x + (root.x - bend.x) * k, bend.y + (root.y - bend.y) * k, -2.85 - k * 0.12, 25 - k * 3, 2.3, 2 + k * 0.7, dim(SLATE, 0.75), dim(PALE, 0.6)); }
    q.path([[root.x, root.y, 5, 1.4], [bend.x, bend.y, 3.2, 1.6], [tip.x, tip.y, 1.8, 1.4]], (x, y, t) => dim(SLATE, 0.6 + t.dome * 0.4), { id: 1, rough: 0.6 });
    for (let r = 0; r < 3; r++) for (let i = 0; i < 12; i++) { const k = i / 11, x = k < 0.55 ? root.x + (bend.x - root.x) * k / 0.55 : bend.x + (tip.x - bend.x) * (k - 0.55) / 0.45, y = k < 0.55 ? root.y + (bend.y - root.y) * k / 0.55 : bend.y + (tip.y - bend.y) * (k - 0.55) / 0.45, a = -2.9 + smooth(0.5, 0.9, k) * 0.6; feather(q, x - r * 3.4 + 2, y + r * 0.6, a, 7, 1.7, 5.4 - r * 0.8 - k * 1.6, dim(SLATE, d.in(0.7, 1.15)), dim(PALE, 0.72), 1); }
    wound(q, 11, -20, 4, 3, 0.8, 4); q.limb(7, -12, 0.8, 5.2, 12.5, -23, 0.7, 5, bone, { id: 6, gloss: 0.3 });
  }
  q.path([[-19, 0, 5.4, 1.4], [-8, 1, 9.4, 1.6], [5, 1, 11, 1.8], [15, 1, 8, 1.8], [22, 2, 4.6, 1.4]], (x, y, t) => dim(mix(SLATE, PALE, smooth(-2, 9, y) * 0.75), 0.6 + t.dome * 0.42), { id: 1, rough: 1, round: 0.8 });
  for (let i = -2; i <= 2; i++) feather(q, -18, i * 1.8, Math.PI + i * 0.1, 15, 2.1, 2.4, SLATE, dim(PALE, 0.7));
  for (let r = 0; r < 12; r++) { const x = -15 + r * 2.9, w = 9.4 * Math.sqrt(clamp(1 - ((x - 3) / 22) ** 2)); for (let y = -w; y <= w; y += 2.5) if (d.next() > 0.14) feather(q, x + 2 + d.in(-0.7, 0.7), y + 1, Math.PI + y * 0.05, 4.6, 1.45, 2 + 8 * Math.sqrt(clamp(1 - (y / (w + 1.4)) ** 2)), dim(mix(SLATE, PALE, smooth(1, 9, y) * 0.6), d.in(0.7, 1.1)), dim(PALE, 0.8), 0.9); }
  // The breast has come open. There is more fungus in there than bird.
  wound(q, 4, 5, 11, 4.6, 2.2, 21);
  for (let i = 0; i < 6; i++) q.path([[-4 + i * 3.1, 1.6, 0.6, 7.8], [-4.6 + i * 3.1, 5, 0.6, 8.4], [-4 + i * 3.1, 8.6, 0.45, 6.4]], bone, { id: 6, gloss: 0.3 });
  colony(q, [[-3, 5.4, 2.4], [3.4, 6, 2.8], [9, 4.6, 2.2]], 7.4, d); threads(q, 4, 8, 7, 10, 1, d);
  if (cut) { wound(q, 7, -7, 4.4, 3.6, 1.4, 31); q.limb(6, -7, 1.3, 6, 9, -13, 1, 5, bone, { id: 6, gloss: 0.3 }); }
  return q;
}
/** The neck of a dead one, from its root, dropped in a loose bend with the bill half open. */
export function heronLimp() {
  const q = new Clay(76, 62), d = new Dice(319), neck: [number, number, number, number][] = [[-32, -6, 4.6, 1.6], [-20, -14, 4, 1.4], [-6, -15, 3.7, 1.2], [4, -6, 3.5, 1.2], [3, 6, 3.4, 1.2], [9, 15, 3.6, 1.2]];
  q.path(neck, (x, y, t) => dim(mix(mix(PALE, SLATE, 0.5), NIGHT, smooth(0.55, 0.7, noise(x * 0.5, y * 0.9)) * 0.7), 0.6 + t.dome * 0.42), { id: 1, rough: 0.7 });
  wound(q, -8, -15, 7, 2.2, 0.8, 3); for (let i = 0; i < 5; i++) q.blob(-13 + i * 2.5, -15, 1, 1.1, 4, 1.1, bone, { id: 6, gloss: 0.3 });
  const a = 0.45, ux = Math.cos(a), uy = Math.sin(a);
  q.path([[13, 17, 1.8, 0.8], [24, 26, 0.3, 0.6]], dim(HORN, 0.7), { gloss: 0.4 });
  q.path([[9, 15, 3.9, 1.4], [13.5, 17, 4.3, 1.6], [18, 18.6, 3, 1.4]], (x, y, t) => dim(mix(PALE, NIGHT, smooth(0.28, 0.5, Math.abs(t.across)) * 0.9), 0.65 + t.dome * 0.45), { id: 1, rough: 0.4 });
  q.path([[17, 18.2, 2.3, 1.4], [17 + ux * 11, 18.2 + uy * 7, 1.5, 1.2], [17 + ux * 20, 18.2 + uy * 13, 0.3, 0.8]], (x, y, t) => dim(mix(HORN, hex('3d120e'), t.along * 0.7), 0.6 + t.dome * 0.45), { gloss: 0.4 });
  for (let i = 0; i < 2; i++) q.path([[8, 13, 0.8, 4], [3, 17 + i * 2, 0.6, 1.4], [-3, 21 + i * 3, 0.2, 0.6]], NIGHT, { gloss: 0.25 });
  q.blob(14.6, 15.8, 0.95, 0.85, 5.6, 0.6, hex('8e8a70'), { gloss: 1 });
  shag(q, d, 50, () => { const k = Math.floor(d.in(0, 5)), t = d.next(), p = neck[k], n = neck[k + 1]; return [p[0] + (n[0] - p[0]) * t, p[1] + (n[1] - p[1]) * t, 4.4, d.in(0, TAU)]; }, mix(PALE, SLATE, 0.4), 3);
  return q;
}

// --- the Rats ---
const wetfur: Fill = (x, y, t) => dim(mix(hex('2a231d'), hex('0f0c0a'), smooth(0.38, 0.66, noise(x * 0.7, y * 2.1))), 0.62 + t.dome * 0.62);
const hide: Fill = (x, y, t) => dim(mix(hex('7d5a50'), hex('4c332f'), noise(x * 1.6, y * 1.2)), 0.6 + t.dome * 0.55);
export function ratBody() {
  const q = new Clay(36, 20), d = new Dice(331);
  q.path([[-10, 0, 5, 0.8], [-4, 0, 6.2, 1], [4, 0, 5.1, 1.2], [11, 0, 3.6, 1.2]], wetfur, { id: 1, rough: 0.9 });
  // Fur stuck together in points.
  for (let i = 0; i < 150; i++) { const x = d.in(-13, 11), w = 5.6 - Math.max(0, x) * 0.2 - Math.max(0, -x - 6) * 0.3, y = d.in(-w, w), z = 1 + 5.4 * Math.sqrt(clamp(1 - (y / (w + 0.6)) ** 2)), l = d.in(1.4, 3), b = Math.PI + y * 0.13; q.limb(x, y, 0.55, z, x + Math.cos(b) * l, y + Math.sin(b) * l, 0.12, z - 0.5, dim(hex('2c251d'), d.in(0.4, 1.5)), { id: 1, gloss: 0.18 }); }
  // Bald along the back, where it has split over the ribs.
  wound(q, -2, 0.4, 6.5, 1.5, 0.9, 2);
  for (let i = 0; i < 6; i++) q.blob(-7 + i * 2.3, 0.3, 0.6, 0.8, 5.9, 0.8, bone, { id: 6, gloss: 0.3 });
  q.paint((x, y, c, z, id) => id === 7 ? dim(c, 0.62) : id === 6 ? dim(c, 0.75) : undefined);
  colony(q, [[-5, 2.6, 1.4], [2.6, -2.6, 1.5]], 5.6, d); threads(q, -2, 0, 2, 5, 0, d, hex('5a251d'));
  return q;
}
export function ratHead() {
  const q = new Clay(24, 16), d = new Dice(337);
  q.path([[-5, 0, 3.7, 1], [0, 0, 3.4, 1.1], [5, 0, 2, 1], [8.4, 0, 1.1, 0.9]], wetfur, { id: 1, rough: 0.5 });
  for (const s of [-1, 1]) { q.blob(-3.4, s * 3.5, 2, 1.7, 3, 1.1, hide, { id: 2 }, s * 0.5); q.blob(2, s * 2, 0.7, 0.65, 3.4, 0.6, hex('c4b77c'), { gloss: 1, glow: 0.12 }); for (let i = 0; i < 3; i++) q.limb(7, s * 0.7, 0.18, 1.6, 7.5 - i * 1.4, s * (4.4 + i * 0.4), 0.08, 1, hex('4a443a')); }
  // The lips have rotted back from its teeth.
  q.blob(8.6, 0, 1, 0.9, 1.4, 0.9, hide, { gloss: 0.5 }); for (const s of [-0.45, 0.45]) q.limb(8.8, s, 0.42, 1.2, 11, s * 0.7, 0.22, 0.8, hex('b89b56'), { gloss: 0.5 });
  void d;
  return q;
}
export function ratTail() {
  const q = new Clay(44, 8);
  q.path([[-20, 0, 1.6, 0.7], [-6, 0, 1.25, 0.7], [10, 0, 0.8, 0.6], [20, 0, 0.35, 0.4]], (x, y, t) => dim(hide(x, y, t), 0.75 + Math.sin(x * 4.5) * 0.16), { gloss: 0.3 });
  return q;
}
export function ratFoot() {
  const q = new Clay(14, 9);
  q.path([[-5, 0, 1.4, 0.6], [1, 0, 1.2, 0.6]], hide, { gloss: 0.3 }); for (const o of [-1, 0, 1]) q.limb(1, o * 0.6, 0.6, 0.7, 5 - Math.abs(o), o * 2.2, 0.22, 0.4, hide, { gloss: 0.3 });
  return q;
}
/** On its side, legs drawn up, the belly open. */
export function ratDead() {
  const q = new Clay(66, 32), d = new Dice(341);
  q.path([[-9, 1, 1.6, 0.7], [-18, 5, 1.2, 0.7], [-25, 2, 0.9, 0.6], [-31, -5, 0.4, 0.4]], (x, y, t) => dim(hide(x, y, t), 0.7), { gloss: 0.3 });
  q.path([[-7, 0, 5.4, 0.8], [0, -1, 5.8, 1], [8, -1, 4.4, 1]], wetfur, { id: 1, rough: 0.9, round: 0.8 });
  for (let i = 0; i < 110; i++) { const x = d.in(-11, 10), y = d.in(-5.6, 1.5), l = d.in(1.4, 3), b = Math.PI + d.in(-0.4, 0.4); q.limb(x, y, 0.55, 3.8, x + Math.cos(b) * l, y + Math.sin(b) * l, 0.12, 3.2, dim(hex('3d342a'), d.in(0.45, 1.5)), { id: 1, gloss: 0.18 }); }
  wound(q, 0, 3, 7.5, 2.2, 1.1, 6); for (let i = 0; i < 4; i++) q.path([[-3 + i * 2, 1.2, 0.35, 4.6], [-3.3 + i * 2, 4, 0.3, 3.6]], bone, { gloss: 0.3 });
  for (const [x, y, a] of [[-8, 4, 1.9], [-5, 5, 1.5], [6, 3, 1.1], [9, 2.4, 0.8]]) { const ex = x + Math.cos(a) * 5, ey = y + Math.sin(a) * 5; q.path([[x, y, 1.5, 1], [ex, ey, 0.9, 1]], hide, { gloss: 0.3 }); for (const o of [-0.5, 0, 0.5]) q.limb(ex, ey, 0.5, 1, ex + Math.cos(a + o + 0.4) * 2.8, ey + Math.sin(a + o + 0.4) * 2.8, 0.18, 0.7, hide, { gloss: 0.3 }); }
  q.path([[10, -2, 3.4, 1], [15, -1.4, 3, 1], [20, 0.8, 1.7, 0.9], [23, 2.2, 0.9, 0.8]], wetfur, { id: 1, rough: 0.5 });
  q.blob(12.4, -4.6, 1.9, 1.5, 2.6, 1, hide, { id: 2 }); q.blob(17.4, -0.4, 0.75, 0.6, 3.6, 0.4, hex('77725a'), { gloss: 1 }); q.limb(22.6, 2.6, 0.4, 1, 23.8, 4.6, 0.2, 0.6, hex('b89b56'), { gloss: 0.5 });
  colony(q, [[-4, -2.4, 1.7], [4, -3, 1.4]], 5, d);
  return q;
}
export const pieces: Record<string, Clay> = {
  hrBody: heronBody(), hrWing: heronWing(), hrNeck: heronNeck(), hrHead: heronHead(), hrJaw: heronJaw(), hrLeg: heronLeg(), hrFoot: heronFoot(), hrDead: heronDead(), hrDeadCut: heronDead(true), hrLimp: heronLimp(),
  rtBody: ratBody(), rtHead: ratHead(), rtTail: ratTail(), rtFoot: ratFoot(), rtDead: ratDead(),
};
