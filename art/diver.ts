// The Diver: a salvage man swollen past the seams of his suit, and the living hose that still feeds him. Forward is +x.
import { Clay, Dice, dim, fbm, hex, mix, noise, smooth, type Fill, type Rgb } from './clay.ts';
import { bone, cloth, colony, leather, meat, raw, shelf, threads, tube } from './figures.ts';

const TAU = Math.PI * 2;
/** Rubbered canvas: a coarse twill, black with river water low down and furred with weed where it stays wet. */
const canvas: Fill = (x, y, t) => {
  const twill = Math.sin((x + y) * 4.4) * 0.05, wet = smooth(0.46, 0.68, fbm(x * 0.13 + 4, y * 0.13 + 9)), weed = smooth(0.62, 0.74, fbm(x * 0.2 + 21, y * 0.24));
  const c = mix(mix(hex('574e36'), hex('786c4a'), fbm(x * 0.4, y * 0.4)), hex('23241c'), wet * 0.8);
  return dim(mix(c, hex('2f3d20'), weed * 0.65), 0.7 + twill + t.dome * 0.3 + noise(x * 2.4, y * 2.4) * 0.1);
};
/** Brass that has been under for years: green in every hollow, and only bright where something rubs it. */
const brass: Fill = (x, y, t) => {
  const green = smooth(0.46, 0.7, fbm(x * 0.26 + 3, y * 0.26 + 12)), dull = fbm(x * 0.7, y * 0.7);
  const c = mix(mix(hex('5d4118'), hex('b28638'), smooth(0.25, 0.8, dull)), hex('e3c27a'), smooth(0.86, 1, t.dome) * 0.3);
  return dim(mix(c, mix(hex('2c5548'), hex('5f8f78'), dull), green * 0.78), 0.62 + t.dome * 0.45);
};
const lead: Fill = (x, y, t) => dim(mix(hex('3c4246'), hex('6c7274'), smooth(0.3, 0.8, fbm(x * 0.5 + 8, y * 0.5))), 0.66 + t.dome * 0.45);
const iron: Fill = (x, y, t) => dim(mix(hex('4d5256'), hex('6b3d20'), smooth(0.42, 0.7, fbm(x * 0.45 + 5, y * 0.8)) * 0.85), 0.68 + t.dome * 0.5);
/** What has filled the suit: pale, waterlogged growth, veined and slick. */
const bloat: Fill = (x, y, t) => {
  const v = Math.abs(Math.sin((x * 0.35 + fbm(x * 0.3 + 3, y * 0.35) * 8 + y * 0.6) * 1.2));
  return dim(mix(mix(hex('6a5a4c'), hex('93806a'), fbm(x * 0.35, y * 0.35)), hex('4d1c2a'), (1 - smooth(0.05, 0.42, v)) * 0.85), 0.7 + t.dome * 0.4);
};
const GLASS = hex('0a1512'), VEIN = hex('541a1c');
/** A bolt head standing on whatever is under it. */
const bolt = (q: Clay, x: number, y: number, z: number, r = 1.2) => { q.blob(x, y, r, r, z, 1.3, brass, { gloss: 0.7, id: 5 }); };
/** Splits the canvas along a line and lets what is inside swell out of it, with the torn edges curling back. */
function burst(q: Clay, d: Dice, pts: readonly (readonly [number, number])[], wide: number, z: number) {
  const n = pts.length;
  pts.forEach(([x, y], i) => { const k = Math.sin((i + 0.7) / (n + 0.4) * Math.PI); q.blob(x, y, wide * k + 1.4, wide * k * 0.8 + 1.2, z - 1.6, 4.4 * k + 1.4, bloat, { id: 7, gloss: 0.75, rough: 1.1 }, d.in(0, 3)); });
  for (let i = 0; i + 1 < n; i++) {
    const [x, y] = pts[i], [u, v] = pts[i + 1], a = Math.atan2(v - y, u - x);
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) {
      const t = (k + d.next()) / 3, w = (wide * Math.sin((i + t + 0.7) / (n + 0.4) * Math.PI) + 0.8) * s, px = x + (u - x) * t - Math.sin(a) * w, py = y + (v - y) * t + Math.cos(a) * w, l = d.in(1.4, 3.6) * s;
      q.limb(px, py, 1.3, z + 0.7, px - Math.sin(a) * l, py + Math.cos(a) * l, 0.3, z + d.in(0, 1.4), canvas, { id: 1 });
    }
  }
  // Barnacles have taken hold along the lip of it.
  for (let i = 0; i < n * 2; i++) { const [x, y] = pts[i % n], a = d.in(0, TAU), r = wide * d.in(0.8, 1.5), px = x + Math.cos(a) * r, py = y + Math.sin(a) * r; q.blob(px, py, 1.15, 1.05, z, 1.9, hex('9b957c'), { id: 6, gloss: 0.2 }); q.blob(px, py, 0.45, 0.45, z + 1.6, 0.5, hex('1a1511'), { id: 6 }); }
}

/** Shoulders at 0, the small of his back at -20. Everything above the neck is separate. */
function body() {
  const q = new Clay(84, 92), d = new Dice(1201);
  // Swollen unevenly: the left shoulder has grown well past the right.
  q.blob(-9, 0, 20, 25, 0, 13, canvas, { id: 1, rough: 2 });
  q.blob(-4, -17, 17, 17.5, 1, 15.5, canvas, { id: 1, rough: 1.8 }); q.blob(-3, 17, 14.5, 14.5, 1, 13, canvas, { id: 1, rough: 1.8 });
  q.blob(5, 0, 16, 24, 1, 13, canvas, { id: 1, rough: 1.6 });
  q.blob(-17, -5, 13, 13, 3, 12, canvas, { id: 1, rough: 1.8 });
  // Folds pull in toward the collar.
  for (let i = 0; i < 18; i++) { const a = 0.4 + i * TAU / 18 + d.in(-0.14, 0.14), r = d.in(24, 32); q.crease(Math.cos(a) * 15, Math.sin(a) * 16, Math.cos(a + d.in(-0.2, 0.2)) * r, Math.sin(a) * r, 1.1, i % 2 ? 1.5 : -1.8, 1); }
  burst(q, d, [[-6, -29], [-12, -25], [-19, -19], [-24, -12]], 5.4, 12.5);
  burst(q, d, [[3, 25], [-3, 27], [-10, 24]], 3.6, 11);
  // Lead across his back, roped on over the swelling.
  q.slab(-19, 4, 6.4, 8.4, 14, 4.4, 2, lead, { id: 3, gloss: 0.4, rough: 0.7 }, 0.12);
  for (const s of [-1, 1]) q.crease(-23.6, 4 + s * 3, -14.6, 5 + s * 3, 0.5, -1, 3);
  const rope: Fill = (x, y, t) => dim(mix(hex('6e5c39'), hex('2f3420'), fbm(x * 0.4, y * 0.4) * 0.8), 0.66 + 0.24 * Math.sin((x + y * 1.4) * 3.4) + t.dome * 0.25);
  q.path([[-33, -10, 1.3, 5], [-26, -3, 1.3, 13], [-19, 1, 1.3, 19], [-12, 8, 1.3, 16.6], [-8, 20, 1.3, 14], [-6, 30, 1.2, 6]], rope, { id: 4 });
  q.path([[-29, 20, 1.3, 5], [-24, 11, 1.3, 14.6], [-17, 5, 1.3, 19.4], [-13, -4, 1.3, 16], [-9, -12, 1.3, 16.6]], rope, { id: 4 });
  // The corselet: a brass collar as wide as his neck used to be, bolted down through the canvas.
  q.blob(0.5, 0, 17.4, 19.4, 9, 9.6, brass, { id: 2, gloss: 0.75, rough: 0.5 });
  for (let i = 0; i < 26; i++) { const a = i * TAU / 26, b = a + TAU / 26; q.limb(0.5 + Math.cos(a) * 16.6, Math.sin(a) * 18.5, 1.5, 11.2, 0.5 + Math.cos(b) * 16.6, Math.sin(b) * 18.5, 1.5, 11.2, brass, { id: 2, gloss: 0.8 }); }
  for (let i = 0; i < 12; i++) { const a = (i + 0.5) * TAU / 12; if (i === 7) continue; bolt(q, 0.5 + Math.cos(a) * 16.6, Math.sin(a) * 18.5, 12.2, 1.6); }
  // One bolt has gone, and something has come up through the hole.
  shelf(q, -14.4, -9.4, 3.2, 3.6, 13, d); shelf(q, -16.4, -11.4, 2.2, 3.9, 13.6, d);
  colony(q, [[-27, -8, 3.4], [-14, -30, 3], [-22, 15, 3], [-10, 31, 2.6]], 11, d);
  threads(q, -14, -24, 6, 16, 0, d, VEIN); threads(q, -4, 24, 5, 14, 0, d, VEIN);
  // River weed, dragged up with him.
  for (let i = 0; i < 15; i++) { const s = d.next() < 0.5 ? -1 : 1, x = d.in(-26, 4), y = s * d.in(14, 27), a = d.in(2.2, 4.1); q.path([[x, y, 0.9, 14.6], [x + Math.cos(a) * 5, y + Math.sin(a) * 5, 1.1, 13.4], [x + Math.cos(a + 0.5) * 10, y + Math.sin(a + 0.5) * 10, 0.4, 8]], dim(hex('3b4c22'), d.in(0.55, 1.15)), { id: 8, gloss: 0.7 }); }
  return q;
}
/** The helmet. A window ahead, one each side and one on top, and the elbow behind it where the air comes in. */
function helm(open = false) {
  const q = new Clay(50, 42), d = new Dice(1203);
  // The elbow and the brass thread the hose has grown over.
  tube(q, [[-11, 0, 3.6, 7], [-16, 0, 3.6, 6.4], [-21, 0, 3.8, 5]], brass, { id: 3, gloss: 0.8 });
  for (let i = 0; i < 4; i++) q.limb(-15.6 - i * 1.7, -4, 0.75, 6.6, -15.6 - i * 1.7, 4, 0.75, 6.6, brass, { id: 3, gloss: 0.9 });
  q.blob(0, 0, 14.4, 14, 2, 16, brass, { id: 1, gloss: 0.85, rough: 0.35 });
  // Beaten seams, and dents from whatever he has walked into since.
  q.crease(-13, 0, -5.6, 0, 0.6, 0.9, 1); for (const s of [-1, 1]) q.crease(-9, s * 9.6, 8, s * 10.8, 0.5, -0.7, 1);
  q.crease(-8, -5, -4, -9.4, 2, -1.8, 1); q.crease(5, 7, 8, 4, 1.4, -1.3, 1);
  const window_ = (x: number, y: number, r: number, z: number, bars: number, a: number, lit = 0) => {
    for (let i = 0; i < 18; i++) { const u = i * TAU / 18, v = u + TAU / 18; q.limb(x + Math.cos(u) * r, y + Math.sin(u) * r, 1.15, z, x + Math.cos(v) * r, y + Math.sin(v) * r, 1.15, z, brass, { id: 2, gloss: 0.9 }); }
    q.blob(x, y, r - 0.5, r - 0.5, z - 0.2, 0.9, (px, py) => mix(GLASS, hex('4d6a52'), smooth(0.5, 0.8, fbm(px * 0.6, py * 0.6)) * 0.55 + lit), { id: 4, gloss: 1, glow: lit * 0.5 });
    for (let i = 0; i < bars; i++) { const o = (i - (bars - 1) / 2) * r * 0.72, w = Math.sqrt(Math.max(0, r * r - o * o)); q.limb(x + Math.cos(a) * -w - Math.sin(a) * o, y + Math.sin(a) * -w + Math.cos(a) * o, 0.55, z + 1.5, x + Math.cos(a) * w - Math.sin(a) * o, y + Math.sin(a) * w + Math.cos(a) * o, 0.55, z + 1.5, brass, { id: 2, gloss: 0.9 }); }
  };
  window_(1, 0, 4.9, 17.8, 3, 0);
  for (const s of [-1, 1]) window_(0.6, s * 11, 3.6, 10.4, 2, 0);
  // The left one is broken, and full.
  q.blob(0.6, -11.6, 3.3, 3, 9.6, 3.2, bloat, { id: 7, gloss: 0.8, rough: 0.9 }); shelf(q, 1.6, -14, 2.8, -1.4, 9, d); shelf(q, -1.6, -14.6, 2.2, -1.9, 8.6, d);
  // The way out, ahead: a heavy ring, and behind it either the faceplate or whatever is left of him.
  for (const y of [-5.4, 5.4]) bolt(q, 12.6, y, 7, 1.5);
  q.limb(13.4, -5.8, 1.9, 6, 13.4, 5.8, 1.9, 6, brass, { id: 2, gloss: 0.9 });
  if (open) {
    q.blob(14.2, 0, 3.6, 5.2, 4.8, 1.2, hex('140507'), { id: 7, gloss: 1 });
    for (let i = 0; i < 9; i++) { const y = -4.4 + i * 1.1, l = d.in(2.4, 4.4); q.limb(13.6, y, 0.75, 5.8, 13.8 + l, y * 0.8, 0.15, 5.4, bone, { id: 6, gloss: 0.5 }); }
  } else plate(q, 15.2, 0, 5);
  // The crack that let it all in.
  q.path([[-4, 6, 0.4, 16.4], [-1.5, 8.4, 0.45, 14.8], [-3, 11.2, 0.4, 11.4]], hex('130c08'), { id: 8 }); threads(q, -4, 6, 5, 9, 0, d, VEIN);
  for (let i = 0; i < 10; i++) { const a = d.in(1.9, 4.4), r = d.in(9, 13); q.blob(Math.cos(a) * r, Math.sin(a) * r, 1.1, 1, 16 - r * 0.62, 1.7, hex('8f8a72'), { id: 6, gloss: 0.2 }); }
  return q;
}
/** His front, for when he goes over backwards. His neck is toward +x, and his left side is +y. */
function chest() {
  const q = new Clay(84, 92), d = new Dice(1237);
  q.blob(-10, 0, 21, 25, 0, 14, canvas, { id: 1, rough: 2 });
  q.blob(1, 16, 16, 17, 1, 13.5, canvas, { id: 1, rough: 1.8 }); q.blob(1, -16, 14.5, 14.5, 1, 12, canvas, { id: 1, rough: 1.8 });
  // His belly has swollen until the lacing gave.
  q.blob(-17, 3, 16, 18, 3, 15, canvas, { id: 1, rough: 1.8 });
  for (let i = 0; i < 16; i++) { const a = 1.2 + i * 0.25 + d.in(-0.1, 0.1), r = d.in(23, 31); q.crease(Math.cos(a) * 14, Math.sin(a) * 15, Math.cos(a) * r, Math.sin(a) * r, 1.1, i % 2 ? 1.5 : -1.8, 1); }
  burst(q, d, [[-6, 5], [-13, 6], [-20, 4], [-27, 6]], 5.8, 17);
  burst(q, d, [[2, 27], [-5, 28], [-12, 25]], 4.2, 11);
  // The front of the collar, and the two lead weights that hang from it.
  q.blob(6, 0, 15, 18.4, 9, 9, brass, { id: 2, gloss: 0.75, rough: 0.5 });
  for (let i = 0; i < 24; i++) { const a = i * TAU / 24, b = a + TAU / 24; q.limb(6 + Math.cos(a) * 14.4, Math.sin(a) * 17.6, 1.5, 11, 6 + Math.cos(b) * 14.4, Math.sin(b) * 17.6, 1.5, 11, brass, { id: 2, gloss: 0.8 }); }
  for (let i = 0; i < 10; i++) { const a = (i + 0.5) * TAU / 10; bolt(q, 6 + Math.cos(a) * 14.4, Math.sin(a) * 17.6, 12, 1.6); }
  const strap = leather(hex('3a2c1b'));
  for (const s of [-1, 1]) {
    q.path([[2, s * 9, 1.4, 17], [-6, s * 11, 1.4, 17.4], [-11, s * 11.6, 1.4, 17]], strap, { id: 4, gloss: 0.3 });
    q.slab(-13, s * 12, 5, 6, 15, 4, 2, lead, { id: 3, gloss: 0.4, rough: 0.7 }, s * 0.16);
    q.crease(-16.6, s * 12 - 2, -9.6, s * 12 - 2, 0.5, -1, 3);
  }
  q.path([[-28, -22, 1.7, 7], [-29.6, -8, 1.8, 14], [-30, 6, 1.8, 14.6], [-28, 22, 1.7, 7]], strap, { id: 4, gloss: 0.3 }); q.slab(-29.8, -2, 2.6, 3.2, 14.6, 1.6, 0.6, brass, { id: 5, gloss: 0.9 });
  shelf(q, -8, -20, 3.6, -1.8, 12, d); shelf(q, -12, -22, 2.6, -2, 11, d);
  colony(q, [[-22, -12, 3.2], [8, 27, 3], [-2, -28, 2.6]], 11, d);
  threads(q, -12, 8, 7, 18, 0, d, VEIN); threads(q, -4, 25, 5, 14, 0, d, VEIN);
  for (let i = 0; i < 9; i++) { const x = d.in(-26, 6), y = (d.next() < 0.5 ? -1 : 1) * d.in(16, 27), a = d.in(0, TAU); q.path([[x, y, 0.9, 14], [x + Math.cos(a) * 5, y + Math.sin(a) * 5, 1.1, 12.6], [x + Math.cos(a + 0.5) * 10, y + Math.sin(a + 0.5) * 10, 0.4, 7]], dim(hex('3b4c22'), d.in(0.55, 1.15)), { id: 8, gloss: 0.7 }); }
  return q;
}
/** The helmet lying with its face to the sky, the plate gone and what is left of him looking out. The top of it is toward +x. */
function face() {
  const q = new Clay(44, 42), d = new Dice(1239);
  q.blob(0, 0, 14.6, 14, 2, 15, brass, { id: 1, gloss: 0.85, rough: 0.35 });
  q.crease(9, -4, 11, 5, 0.6, 0.9, 1); q.crease(4, 8, 8, 5, 1.4, -1.3, 1);
  const ring = (x: number, y: number, r: number, z: number, w: number) => { for (let i = 0; i < 20; i++) { const u = i * TAU / 20, v = u + TAU / 20; q.limb(x + Math.cos(u) * r, y + Math.sin(u) * r, w, z, x + Math.cos(v) * r, y + Math.sin(v) * r, w, z, brass, { id: 2, gloss: 0.9 }); } };
  // A window each side, over the edge of what can be seen, and one above his brow.
  for (const s of [-1, 1]) { ring(1, s * 12, 2.8, 9, 1); q.blob(1, s * 12, 2.4, 2.4, 8.8, 0.8, GLASS, { id: 4, gloss: 1 }); }
  ring(10.6, 0, 2.7, 11, 0.9); q.blob(10.6, 0, 2.3, 2.3, 10.8, 0.8, GLASS, { id: 4, gloss: 1 });
  // The way in. What is inside has no face any more, only teeth round the dark and one eye the river has turned white.
  q.blob(-1.4, 0, 7.2, 7.2, 15, 1.2, hex('120506'), { id: 7, gloss: 1 }); ring(-1.4, 0, 7.4, 16, 1.7);
  for (let i = 0; i < 16; i++) { const a = i * TAU / 16 + d.in(-0.1, 0.1), l = d.in(2.2, 4.2); q.limb(-1.4 + Math.cos(a) * 6.2, Math.sin(a) * 6.2, 0.8, 16.8, -1.4 + Math.cos(a) * (6.2 - l), Math.sin(a) * (6.2 - l), 0.15, 17, bone, { id: 6, gloss: 0.5 }); }
  q.blob(1.6, 2.4, 1.7, 1.6, 16, 1.4, hex('b7b49c'), { id: 6, gloss: 1 }); q.blob(1.8, 2.5, 0.5, 0.5, 17.2, 0.4, hex('3a3f38'), { id: 6, gloss: 1 });
  for (let i = 0; i < 4; i++) bolt(q, -1.4 + Math.cos(i * 1.57 + 0.78) * 10, Math.sin(i * 1.57 + 0.78) * 10, 13, 1.4);
  threads(q, -5, 5, 5, 9, 0, d, VEIN);
  for (let i = 0; i < 8; i++) { const a = d.in(-1.2, 1.2), r = d.in(9, 13); q.blob(Math.cos(a) * r, Math.sin(a) * r, 1.1, 1, 15 - r * 0.62, 1.7, hex('8f8a72'), { id: 6, gloss: 0.2 }); }
  return q;
}
/** The faceplate, seen nearly edge-on where it is shut. */
function plate(q: Clay, x: number, y: number, z: number) {
  q.slab(x, y, 2, 5.6, z, 3.4, 1.2, brass, { id: 3, gloss: 0.9 });
  q.slab(x + 1.4, y, 0.8, 4, z + 0.6, 2.2, 0.6, (px, py) => mix(GLASS, hex('b9a65a'), smooth(0.45, 0.8, fbm(px, py * 0.5)) * 0.6), { id: 4, gloss: 1, glow: 0.18 });
  for (const s of [-1, 1]) q.limb(x + 1.4, y + s * 6, 1, z + 1, x + 4, y + s * 7.2, 0.7, z + 1.4, brass, { gloss: 0.9 });
}
/** The same plate held in his hand, seen from the front. */
function visor() {
  const q = new Clay(18, 18);
  q.blob(0, 0, 7, 7, 0.6, 1.8, brass, { id: 1, gloss: 0.9 }); q.blob(0, 0, 4.8, 4.8, 1.8, 1.2, GLASS, { id: 4, gloss: 1 });
  for (const o of [-1.8, 1.8]) q.limb(-5, o, 0.6, 3, 5, o, 0.6, 3, brass, { gloss: 0.9 }); q.limb(-5.4, 0, 0.6, 3, 5.4, 0, 0.6, 3, brass, { gloss: 0.9 });
  for (let i = 0; i < 6; i++) { const a = i * TAU / 6; bolt(q, Math.cos(a) * 6.1, Math.sin(a) * 6.1, 1.8, 0.9); }
  return q;
}
/** A whole arm, straight: shoulder at -24, elbow about -3, palm at 18. `left` is the swollen one, split to the elbow. */
function arm(left: boolean) {
  const q = new Clay(70, 28), d = new Dice(left ? 1207 : 1209), k = left ? 1.16 : 1;
  tube(q, [[-26, 0, 9.6 * k, 0.6], [-13, 0, 9.2 * k, 0.8], [-3, 0, 7.8 * k, 0.8], [8, 0, 6.6, 1]], canvas, { id: 1, rough: 1.2, round: 0.86 });
  for (const [y, dz] of [[4, 0.9], [-3.6, -1.1], [0.8, 0.8]] as const) q.crease(-25, y, 8, y * 0.6, 1, dz, 1);
  if (left) { burst(q, d, [[-20, 1.6], [-13, 2.6], [-6, 1.4], [0, 1.8]], 3.6, 8); threads(q, -8, -3, 5, 14, 0, d, VEIN); }
  else { q.crease(-14, -6, -6, 3, 0.7, -1.2, 1); colony(q, [[-16, 4.4, 2.6]], 7, d); }
  // A strap at the wrist, then a tarred mitt with three thick fingers.
  q.limb(10, -6.6, 1.7, 2.4, 10, 6.6, 1.7, 2.4, leather(hex('33281a')), { id: 4, gloss: 0.3 }); q.slab(10, 1.4, 1.3, 2, 8, 1, 0.4, brass, { gloss: 0.9 });
  const mitt = leather(hex('2f2820'));
  q.blob(15.2, 0, 6, 6, 1.2, 4.6, mitt, { id: 3, gloss: 0.5 });
  // The left hand hangs half curled. The right is closed round whatever it carries, thumb over the top.
  for (let i = 0; i < 3; i++) {
    const y = -3.9 + i * 3.8, far = left ? 24.2 - Math.abs(i - 1) * 1.2 : 20.4 - Math.abs(i - 1) * 0.6;
    q.path([[16.6, y, 2, 4.4], [far - 2.6, y * 1.04, 2, left ? 3.8 : 5], [far, y * 0.84, 1.7, left ? 0.8 : 1.6]], mitt, { id: 3, gloss: 0.55 });
    q.crease(17, y + 1.9, far, y * 0.9 + 1.9, 0.5, -1.4, 3);
  }
  q.path(left ? [[13, -5, 2, 3], [17, -7.6, 1.9, 2.8], [20.6, -7, 1.6, 1.4]] : [[12.6, -5, 2, 3.4], [16.4, -5.8, 2, 5], [18.6, -1.6, 1.8, 6.2]], mitt, { id: 3, gloss: 0.55 });
  return q;
}
/** A whole leg, straight: hip at -22, ankle at 16. */
function leg() {
  const q = new Clay(62, 30), d = new Dice(1211);
  tube(q, [[-23, 0, 11.6, 0], [-8, 0, 10.6, 0.2], [4, 0, 9, 0.2], [17, 0, 7.6, 0]], canvas, { id: 1, rough: 1.4, round: 0.7 });
  for (const [y, dz] of [[5, 1], [-4.4, -1.2], [1, 0.9]] as const) q.crease(-22, y, 14, y * 0.7, 1.1, dz, 1);
  for (const x of [2, 7]) q.limb(x, -8, 1, 1.6, x + 1.4, 8, 1, 1.6, leather(hex('3a2c1b')), { id: 4, gloss: 0.3 });
  threads(q, -6, 2, 4, 12, 0, d, VEIN);
  return q;
}
/** A lead-soled boot with a brass toe, strapped and buckled. Heel at -11, toe at 14. */
function boot() {
  const q = new Clay(40, 26), hide = leather(hex('39291a'));
  q.path([[-9, 0, 9.4, -4], [2, 0, 8.6, -4], [9, 0, 8.8, -4]], lead, { id: 2, gloss: 0.4, rough: 0.6 });
  q.path([[-7, 0, 7.6, 0], [2, 0, 6.8, 0.4]], hide, { id: 1, gloss: 0.35, rough: 0.6 });
  q.blob(9, 0, 7.8, 7.6, 0.6, 6, brass, { id: 3, gloss: 0.9, rough: 0.3 });
  q.crease(9, -6, 9, 6, 0.4, -0.8, 3); for (const y of [-4, 0, 4]) bolt(q, 4.4, y, 5.4, 0.9);
  for (const x of [-6, -0.6]) { q.limb(x, -7.4, 1.3, 3.4, x, 7.4, 1.3, 3.4, leather(hex('57402a')), { id: 4, gloss: 0.3 }); q.slab(x, 3, 1.5, 1.7, 8.4, 1, 0.4, brass, { gloss: 1 }); }
  q.paint((x, y, c) => mix(c, hex('2e2f22'), smooth(0.5, 0.74, fbm(x * 0.35 + 9, y * 0.35)) * 0.6));
  return q;
}
/** A salvage bar taller than a man: a claw at the far end and a chisel at the near one. Held toward its left end. */
function bar() {
  const q = new Clay(124, 26), d = new Dice(1213);
  q.path([[-59, 0, 0.8, 1], [-54, 0, 2.2, 1.4], [-30, 0.4, 2.1, 1.6], [10, -0.3, 2.1, 1.6], [44, 0, 2.5, 1.7]], iron, { id: 1, gloss: 0.6 });
  // Eight-sided stock catches the light along two edges.
  q.crease(-54, -0.8, 44, -0.8, 0.35, 0.5, 1, hex('9aa0a2'), 0.7);
  for (const s of [-1, 1]) q.path([[43, s * 0.6, 2.6, 1.8], [50, s * 3.4, 2.5, 2.4], [56, s * 5.8, 1.9, 2.6], [59.6, s * 8.6, 0.6, 2.2]], (x, y, t) => mix(iron(x, y, t), hex('b4babb'), smooth(0.5, 1, t.along) * 0.65), { id: 2, gloss: 0.85 });
  // Tarred cord where he grips it.
  for (let i = 0; i < 15; i++) q.limb(-37 + i * 1.3, -2.5, 0.8, 2, -36.4 + i * 1.3, 2.7, 0.8, 2, dim(hex('2d2419'), i % 2 ? 0.8 : 1.3), { gloss: 0.3 });
  q.paint((x, y, c) => x > 26 && fbm(x * 0.4 + 7, y * 0.5) > 0.52 ? mix(c, hex('470f0e'), 0.75) : undefined);
  threads(q, -26, 0, 4, 26, 0, d, VEIN);
  return q;
}
/** One length of the hose, end to end from -30 to 30. It lies in rings like a windpipe, and there is a pulse in it. */
function hose() {
  const q = new Clay(64, 16), d = new Dice(1217), skin: Fill = (x, y, t) => dim(mix(mix(hex('3c1c1a'), hex('74382c'), fbm(x * 0.3, y * 0.5)), hex('23201c'), smooth(0.48, 0.68, fbm(x * 0.16 + 6, y * 0.3 + 2)) * 0.85), 0.66 + t.dome * 0.45);
  q.limb(-32, 0, 5, 0, 32, 0, 5, 0, skin, { id: 1, gloss: 0.75 });
  for (let i = 0; i < 16; i++) { const x = -30 + i * 4; for (const s of [-1, 1]) q.path([[x, 0, 0.9, 4.7], [x + 0.4, s * 2.8, 1, 3.7], [x + 0.9, s * 5, 0.8, 0.6]], (px, py, t) => dim(mix(hex('4c2a20'), hex('9a7a58'), t.dome * 0.7), 0.85 + noise(px, py) * 0.25), { id: 2, gloss: 0.55 }); }
  // A vein as thick as a finger, winding along it.
  for (let i = 0; i < 16; i++) { const at = (k: number) => [-32 + k * 4, Math.sin(k * TAU / 16) * 2.6] as const, [x, y] = at(i), [u, v] = at(i + 1); q.limb(x, y, 1, 4.6 - Math.abs(y) * 0.3, u, v, 1, 4.6 - Math.abs(v) * 0.3, hex('8a2f2a'), { id: 8, gloss: 0.95 }); }
  for (let i = 0; i < 7; i++) { const x = d.in(-27, 27), s = d.next() < 0.5 ? -1 : 1; q.blob(x, s * 4, 1.4, 1.2, 1.4, 2.2, hex('938c72'), { id: 6, gloss: 0.2 }); }
  return q;
}
/** The end of it once it is cut: torn rings round a wet throat. Attached at -9. */
function hoseEnd() {
  const q = new Clay(30, 22), d = new Dice(1219);
  tube(q, [[-13, 0, 5, 0], [-4, 0, 5.6, 0], [2, 0, 6.6, 0]], (x, y, t) => dim(mix(hex('3c1c1a'), hex('74382c'), fbm(x * 0.3, y * 0.5)), 0.66 + t.dome * 0.45), { id: 1, gloss: 0.7 });
  raw(q, 3.4, 0, 6.6, 0, 0.6); q.blob(6, 0, 2.6, 3.4, 5, 0.6, hex('0e0304'), { gloss: 1 });
  for (let i = 0; i < 9; i++) { const y = -5.4 + i * 1.35; q.limb(4, y, 1, 3, d.in(8, 13), y * d.in(1, 1.5), 0.25, 1, i % 2 ? meat : hex('6d3329'), { id: 7, gloss: 0.8 }); }
  return q;
}
/** His lamp, hooked to his chest by its bail. It has never gone out. */
function lamp() {
  const q = new Clay(20, 20);
  q.blob(0, 0, 6.4, 6.4, 0.6, 5, brass, { id: 1, gloss: 0.9 });
  q.blob(1.6, 0, 4.2, 4.4, 3.6, 2.6, (x, y) => mix(hex('6f8f58'), hex('f2f0b4'), smooth(5, 0.5, Math.hypot(x - 1.8, y))), { id: 4, gloss: 0.9, glow: 0.9 });
  for (const a of [0, 1.05, 2.1]) q.limb(1.6 - Math.cos(a) * 4.6, -Math.sin(a) * 4.6, 0.5, 6, 1.6 + Math.cos(a) * 4.6, Math.sin(a) * 4.6, 0.5, 6, brass, { gloss: 0.9 });
  return q;
}
/** One of the things that comes out with the water: a blind, white, many-legged mouthful. */
function nipper(n: number) {
  const q = new Clay(16, 12), d = new Dice(1223 + n);
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) q.path([[-2.6 + i * 1.6, s * 1.2, 0.4, 1], [-3 + i * 1.8, s * 3.2, 0.35, 1.8], [-3.8 + i * 2.1, s * d.in(4.2, 5.2), 0.15, 0.2]], hex('8d7c62'), { gloss: 0.4 });
  q.path([[-5.6, 0, 0.8, 0.6], [-2, 0, 2, 0.8], [2, 0, 2.2, 0.8], [4.4, 0, 1.4, 0.8]], bloat, { id: 7, gloss: 0.8 });
  for (let i = 0; i < 4; i++) q.crease(-3.6 + i * 1.7, -2, -3.4 + i * 1.7, 2, 0.3, -0.6, 7);
  for (const s of [-1, 1]) q.path([[4, s * 1.2, 0.6, 1.4], [6, s * 1.7, 0.4, 1.4], [7.2, s * 0.4, 0.1, 1.2]], bone, { gloss: 0.6 });
  return q;
}

/** What has closed over him by the time he comes back: shelves and mussels, in a crust across the shoulders. */
function growth() {
  const q = new Clay(56, 72), d = new Dice(1231);
  // Thickest over the shoulders, and thin across the middle where the helmet turns.
  const spot = () => { const a = d.in(0, TAU), r = Math.sqrt(d.next()), side = d.next() < 0.5 ? -1 : 1; return { x: Math.cos(a) * r * 17, y: side * (17 + Math.sin(a) * r * 13), r }; };
  for (let i = 0; i < 46; i++) { const { x, y, r } = spot(); q.blob(x, y, d.in(3, 5.4), d.in(2.4, 4), 0.6, 3.4 * (1.2 - r), mix(hex('2c2a1e'), hex('4d4a30'), d.next()), { id: 5, rough: 1.4 }, d.in(0, 3)); }
  for (let i = 0; i < 16; i++) { const { x, y, r } = spot(); shelf(q, x, y, d.in(2.4, 5.2), Math.atan2(y, x), 3.4 * (1.2 - r), d, d.in(0, 0.35)); }
  for (let i = 0; i < 170; i++) { const { x, y } = spot(); if (fbm(x * 0.12 + 40, y * 0.12) > 0.4) q.blob(x, y, d.in(1.8, 3.2), 1.3, 1.6, 2.4, mix(hex('14181f'), hex('46506a'), d.next()), { gloss: 0.9, id: 6 }, d.in(0, 3)); }
  q.paint((x, y, c) => mix(c, hex('23261a'), 0.25 + 0.4 * fbm(x * 0.2 + 3, y * 0.2)));
  return q;
}
const tinted = (c: Rgb): Fill => cloth(c, dim(c, 1.5));

export const pieces: Record<string, Clay> = {
  diverBody: body(), diverHelm: helm(), diverOpen: helm(true), diverVisor: visor(), diverArm0: arm(true), diverArm1: arm(false), diverLeg: leg(), diverBoot: boot(), diverBar: bar(),
  diverHose: hose(), diverHoseEnd: hoseEnd(), diverLamp: lamp(), nipper0: nipper(0), nipper1: nipper(1), diverGrowth: growth(), diverChest: chest(), diverFace: face(),
};
