// The old workings under the camp: hatches, shafts, pit timber, rails, tubs and whatever has grown down through the rock.
import { Clay, Dice, dim, fbm, hex, mix, noise, smooth, type Fill } from './clay.ts';
import { colony, meat, threads, tube } from './figures.ts';
import { grain, iron, soak } from './room.ts';

const TAU = Math.PI * 2;
const steel = iron(hex('565b5d')), rust = iron(hex('5b3d29'));
/** Timber that has stood in the wet for years: near black, furred with mould along the grain. */
const pit = (seed: number, c = hex('4a3a29')): Fill => (x, y, t) => mix(grain(c, seed)(x, y, t), dim(hex('767a6b'), 0.7 + noise(x, y) * 0.4), smooth(0.56, 0.74, fbm(x * 0.16 + seed * 3, y * 0.16 + seed)) * 0.55);
const root = (seed: number): Fill => (x, y, t) => { const v = noise(x * 0.5 + seed * 5, y * 0.5) * 0.6 + noise(x * 1.7, y * 1.7 + seed) * 0.4; return dim(mix(hex('2b1a14'), hex('6d4a38'), smooth(0.25, 0.8, v)), 0.6 + t.dome * 0.55); };
const earth: Fill = (x, y) => dim(hex('2e2519'), 0.55 + fbm(x * 0.4, y * 0.4) * 0.7);

/** The curb a hatch is set in: four squared timbers, pinned at the corners. */
const curb = (q: Clay, d: Dice, z: number) => {
  q.slab(0, 0, 30, 30, 0, 1.4, 4, earth, { rough: 1.6 });
  for (const s of [-1, 1]) q.slab(0, s * 23, 26.5, 3.8, 0, z, 1, pit(300 + s, hex('5a452e')), { id: 1, rough: 0.8 });
  for (const s of [-1, 1]) q.slab(s * 23, 0, 3.8, 26.5, 0, z + 0.8, 1, (x, y, t) => pit(310 + s, hex('5a452e'))(y, x, t), { id: 2, rough: 0.8 });
  for (const x of [-23, 23]) for (const y of [-23, 23]) q.blob(x, y, 1.5, 1.5, z + 0.4, 1.4, steel, { gloss: 0.8 });
  for (let i = 0; i < 16; i++) { const a = d.in(0, TAU), x = Math.cos(a) * 28, y = Math.sin(a) * 28, b = d.in(0, TAU); q.limb(x, y, 0.4, 2, x + Math.cos(b) * 5, y + Math.sin(b) * 5, 0.2, 1.6, dim(hex('5a4022'), d.in(0.6, 1.1))); }
};
/** One leaf of the cover: boards, two straps and a ring. */
const leaf = (q: Clay, cx: number, cy: number, z: number, way: number, seed: number, d: Dice) => {
  for (let i = 0; i < 3; i++) q.slab(cx - 6 + i * 6, cy + d.in(-0.6, 0.6), 2.8, 19.4, z, 2.6, 0.7, (x, y, t) => pit(seed + i, mix(hex('665034'), hex('4c3a27'), d.next() * 0.2))(y, x, t), { id: 5, rough: 0.6 });
  for (const y of [-11, 11]) { q.slab(cx, cy + y, 9, 1.7, z + 2.4, 1.2, 0.5, rust, { id: 6, gloss: 0.5 }); for (const x of [-6, 0, 6]) q.blob(cx + x, cy + y, 0.8, 0.8, z + 3.4, 0.8, steel, { gloss: 0.9 }); }
  for (let i = 0; i < 12; i++) { const a = i * TAU / 12; q.limb(cx + way * 5 + Math.cos(a) * 2.6, cy + Math.sin(a) * 2.6, 0.7, z + 3.2, cx + way * 5 + Math.cos(a + 0.55) * 2.6, cy + Math.sin(a + 0.55) * 2.6, 0.7, z + 3.2, steel, { gloss: 1 }); }
};
function hatch(open: boolean) {
  const q = new Clay(open ? 118 : 66, 66), d = new Dice(1301);
  curb(q, d, 9);
  if (!open) {
    leaf(q, -9.7, 0, 8, 1, 320, d); leaf(q, 9.7, 0, 8, -1, 330, d);
    // Barred across, with a chain through both rings.
    q.slab(0, 5, 21, 2.3, 11.4, 2.4, 0.6, rust, { id: 8, gloss: 0.5 }); for (const x of [-18, 18]) q.slab(x, 5, 1.6, 4.4, 11, 4.4, 0.6, steel, { gloss: 0.8 });
    for (let i = 0; i < 6; i++) q.blob(-4.4 + i * 1.8, Math.sin(i * 1.9) * 0.9, 1.3, 0.8, 11.6, 1.3, steel, { gloss: 1 }, i % 2 ? 1.2 : 0.2);
    q.paint((x, y, c, _z, id) => id === 5 ? mix(c, hex('2b2a1c'), 0.55 * smooth(0.5, 0.7, fbm(x * 0.12 + 9, y * 0.12))) : undefined);
    return q;
  }
  // Straight down into the dark, with the head of a ladder catching the light.
  q.all((i, x, y) => { if (Math.abs(x) < 19.2 && Math.abs(y) < 19.2) { const k = Math.max(Math.abs(x), Math.abs(y)) / 19.2; q.z[i] = 0.2; const c = dim(hex('241c14'), 0.05 + 0.75 * k ** 5 * (0.6 + noise(x, y) * 0.6)); for (let e = 0; e < 3; e++) q.rgb[i * 3 + e] = c[e]; q.gloss[i] = 0; q.id[i] = 9; } });
  for (const s of [-1, 1]) q.limb(s * 7.4, -21, 1.5, 11, s * 6.4, -3, 1.1, 0.4, (x, y, t) => dim(pit(341)(x, y, t), smooth(2, -17, y)), { id: 10 });
  for (let i = 0; i < 4; i++) q.limb(-7, -18 + i * 4.6, 1, 8 - i * 2.2, 7, -18 + i * 4.6, 1, 8 - i * 2.2, (x, y, t) => dim(pit(345)(x, y, t), 1 - i * 0.26), { id: 10 });
  // The two leaves thrown back flat on the ground.
  leaf(q, -38.5, 1, 0.6, -1, 320, d); leaf(q, 38.5, -1, 0.6, 1, 330, d);
  return q;
}
/** The foot of a shaft: a ladder climbing out of sight between four posts. */
function shaft() {
  const q = new Clay(66, 66), d = new Dice(1311);
  q.slab(0, 0, 28, 28, 0, 2, 3, earth, { rough: 2 });
  for (let i = 0; i < 5; i++) q.slab(d.in(-1, 1), -18 + i * 9, 24 + d.in(-2, 1), 4, 1.6, 2, 0.7, pit(350 + i), { id: 1, rough: 0.7 });
  for (const s of [-1, 1]) { q.slab(s * 23, 0, 3, 23, 20, 5, 0.8, (x, y, t) => pit(360 + s)(y, x, t), { id: 2 }); q.slab(0, s * 23, 23, 3, s < 0 ? 26 : 2, 4, 0.8, pit(364 + s), { id: 2 }); }
  for (const x of [-22.5, 22.5]) for (const y of [-22.5, 22.5]) { q.blob(x, y, 5.6, 5.6, 0, 38, pit(370), { id: 3, rough: 1 }); q.blob(x, y, 4, 4, 37, 1.4, (u, v) => dim(hex('6b5438'), 0.6 + 0.35 * Math.sin(Math.hypot(u - x, v - y) * 3.6)), { id: 4 }); }
  for (const s of [-1, 1]) q.limb(s * 8.4, 19, 1.7, 4, s * 9.6, -20, 2.2, 44, pit(380 + s, hex('6a5438')), { id: 5, gloss: 0.15 });
  for (let i = 0; i < 7; i++) { const y = 15 - i * 5.4, z = 8 + i * 5.6; q.limb(-9, y, 1.2, z, 9, y, 1.2, z, (x, v, t) => mix(pit(386 + i, hex('6a5438'))(x, v, t), hex('8d7a5c'), 0.35 * (1 - smooth(1, 7, Math.abs(x)))), { id: 6 }); }
  // Needles and leaves that have come down it.
  for (let i = 0; i < 34; i++) { const a = d.in(0, TAU), r = d.in(4, 27), x = Math.cos(a) * r, y = Math.sin(a) * r, b = d.in(0, TAU); q.limb(x, y, 0.5, 4, x + Math.cos(b) * 4, y + Math.sin(b) * 4, 0.2, 3.8, dim(hex('6b4c28'), d.in(0.6, 1.2))); }
  return q;
}
/** The head of a pit prop, wedged tight. */
function post() {
  const q = new Clay(26, 26), d = new Dice(1321);
  q.blob(0, 0, 8.6, 8.4, 2, 42, pit(400), { id: 1, rough: 1.6 });
  q.blob(0, 0, 6.8, 6.6, 42, 1.4, (x, y) => dim(mix(hex('6f5739'), hex('453422'), 0.5 + 0.5 * Math.sin((Math.hypot(x - 1, y) + fbm(x * 0.4, y * 0.4) * 2) * 3)), 0.8), { id: 2 });
  for (let i = 0; i < 3; i++) { const a = d.in(0, TAU); q.crease(0, 0, Math.cos(a) * 6.4, Math.sin(a) * 6.4, 0.5, -1.6, 2, hex('150f0a'), 0.85); }
  q.slab(6, 0, 3.2, 2.2, 40, 4, 0.5, pit(406, hex('6a5438')), { id: 3 }); q.slab(-6, 0.6, 3.2, 2, 40, 3.6, 0.5, pit(407, hex('6a5438')), { id: 3 });
  return q;
}
/** A length of the cap across two props. Repeats end to end. */
function lintel() {
  const q = new Clay(66, 16), d = new Dice(1331);
  q.limb(-34, 0, 6, 0, 34, 0, 6, 0, pit(410), { id: 1, rough: 1.2 });
  for (let i = 0; i < 4; i++) { const x = d.in(-28, 28); q.crease(x, -4, x + d.in(-10, 10), 4, 0.5, -1.2, 1, hex('130e09'), 0.8); }
  return q;
}
/** A miner's lantern on a nail. */
function lamp() {
  const q = new Clay(20, 20);
  q.blob(0, 0, 6, 6, 0, 3, steel, { gloss: 0.7 });
  q.blob(0, 0, 4.7, 4.7, 3, 3, (x, y, t) => mix(hex('b8632a'), hex('ffd58a'), t.dome), { glow: 0.95 });
  for (let i = 0; i < 4; i++) { const a = i * TAU / 4 + 0.4; q.limb(Math.cos(a) * 5.6, Math.sin(a) * 5.6, 0.7, 5, Math.cos(a) * 2, Math.sin(a) * 2, 0.7, 8, steel, { gloss: 0.9 }); }
  q.blob(0, 0, 2.6, 2.6, 7, 2, steel, { gloss: 0.9 });
  return q;
}
/** Narrow rails on short sleepers, sunk in clay. Repeats end to end. */
function track() {
  const q = new Clay(32, 46), d = new Dice(1341);
  for (const x of [-8, 8]) q.slab(x + d.in(-0.8, 0.8), d.in(-0.8, 0.8), 3.6, 20, 0, 1.6, 0.8, (u, v, t) => dim(pit(420 + x)(v, u, t), 0.72), { id: 1, rough: 1 });
  for (const s of [-1, 1]) { q.slab(0, s * 12.5, 16, 1.9, 0.6, 1, 0.4, rust, { id: 2, gloss: 0.2 }); q.slab(0, s * 12.5, 16, 0.9, 1.4, 2.2, 0.4, (x, y, t) => dim(mix(hex('7f7a72'), hex('5b3d29'), smooth(0.4, 0.62, fbm(x * 0.12 + 3, y))), 0.6 + t.dome * 0.5), { id: 3, gloss: 0.7 }); for (const x of [-8, 8]) for (const k of [-1, 1]) q.blob(x, s * 12.5 + k * 2.4, 0.8, 0.8, 1.8, 1, steel, { gloss: 0.7 }); }
  q.paint((x, y, c) => mix(c, hex('2b2218'), 0.6 * smooth(0.5, 0.68, fbm(x * 0.14 + 21, y * 0.14))));
  return q;
}
/** An iron tub, dented, with what was last in it. */
function tub() {
  const q = new Clay(74, 48), d = new Dice(1351);
  for (const x of [-17, 17]) for (const s of [-1, 1]) q.slab(x, s * 17, 6, 1.8, 0, 9, 1, rust, { id: 1, gloss: 0.5 });
  for (const s of [-1, 1]) q.slab(s * 31, 0, 3.6, 3.4, 5, 4, 0.8, steel, { id: 1, gloss: 0.6 });
  q.slab(0, 0, 28.5, 18, 3, 18, 3, (x, y, t) => dim(mix(rust(x, y, t), hex('33383a'), smooth(0.42, 0.6, fbm(x * 0.12, y * 0.12 + 7))), 0.9), { id: 2, gloss: 0.4, rough: 1 });
  q.all((i, x, y) => { if (Math.abs(x) < 25.4 && Math.abs(y) < 14.9) { q.z[i] = 9 + fbm(x * 0.2, y * 0.2) * 7; const c = dim(hex('2c261f'), 0.5 + fbm(x * 0.5, y * 0.5) * 0.9); for (let e = 0; e < 3; e++) q.rgb[i * 3 + e] = c[e]; q.id[i] = 3; q.gloss[i] = 0; } });
  for (let i = 0; i < 26; i++) { const x = d.in(-21, 21), y = d.in(-11, 11), s = d.in(1.4, 4); q.blob(x, y, s * 1.2, s, 11, s, (u, v, t) => dim(hex('55524b'), 0.4 + noise(u, v) * 0.4 + t.dome * 0.4), { id: 4, rough: 0.6 }, d.in(0, TAU)); }
  for (const [x, a] of [[-10, 0.7], [6, 2.2]] as const) tube(q, [[x, -4, 2, 15], [x + Math.cos(a) * 9, -4 + Math.sin(a) * 8, 1.5, 17], [x + Math.cos(a + 0.6) * 17, -4 + Math.sin(a + 0.6) * 12, 0.6, 14]], root(3), { id: 5, rough: 0.8 });
  for (const x of [-28, 28]) for (const y of [-11, 0, 11]) q.blob(x, y, 1, 1, 20, 1, steel, { gloss: 0.8 });
  return q;
}
/** A root that has come in through the wall, forking as it goes. */
function creeper(seed: number) {
  const q = new Clay(104, 64), d = new Dice(1360 + seed), fork = (x: number, y: number, a: number, w: number, left: number) => {
    let b = a, z = 2 + w * 0.3;
    for (let i = 0; i < 5 && w > 0.5; i++) {
      const l = d.in(7, 12), nx = x + Math.cos(b) * l, ny = y + Math.sin(b) * l * 0.8, nw = w * d.in(0.72, 0.86);
      q.limb(x, y, w, z, nx, ny, nw, 1 + nw * 0.3, root(seed), { id: 1, rough: 0.9, gloss: 0.18 });
      if (left > 0 && d.next() < 0.55) fork(nx, ny, b + (d.next() < 0.5 ? 1 : -1) * d.in(0.5, 1), nw * 0.7, left - 1);
      x = nx; y = ny; w = nw; z = 1 + nw * 0.3; b += d.in(-0.45, 0.45);
    }
  };
  for (let i = 0; i < 3; i++) fork(-48, d.in(-8, 8), d.in(-0.3, 0.3), d.in(3, 5), 1);
  if (seed) colony(q, [[-24, 5, 2.8], [-14, -6, 2.2]], 5, d);
  return q;
}
/** The one great root, come down from far above and gone on into the floor. */
function taproot() {
  const q = new Clay(212, 212), d = new Dice(1371), at = (a: number, r: number, w: number, z: number): [number, number, number, number] => [Math.cos(a) * r, Math.sin(a) * r, w, z];
  // Feet running out over the floor, each forking before it goes under.
  for (let i = 0; i < 11; i++) {
    const a = i * TAU / 11 + d.in(-0.2, 0.2), l = d.in(76, 101), b = a + d.in(-0.4, 0.4), w = d.in(6, 10), skin = root(i);
    tube(q, [at(a, 32, w + 6, 10), at(a + 0.1, 54, w, 3), at(b, l * 0.8, w * 0.5, 1.4), at(b + d.in(-0.3, 0.3), l, w * 0.14, 0.5)], skin, { id: 1, rough: 1.8, gloss: 0.15 });
    for (const s of [-1, 1]) { const f = a + s * d.in(0.12, 0.2), r = d.in(70, 96); tube(q, [at(a + 0.08, 52, w * 0.6, 3), at(f, (52 + r) / 2, w * 0.4, 1.6), at(f + s * d.in(0.02, 0.22), r, w * 0.1, 0.5)], skin, { id: 1, rough: 1.4, gloss: 0.15 }); }
  }
  // Wet flesh shows wherever the strands have not closed over it.
  q.blob(0, 0, 49, 48, 34, 16, (x, y, t) => mix(meat(x, y, t), hex('2a0a0a'), 0.35 + 0.4 * noise(x * 0.2, y * 0.2)), { gloss: 0.95, rough: 2.4, id: 3 });
  // Strands as thick as a man, wound about one another on the way up. No two rise at the same pace.
  for (let ring = 0; ring < 3; ring++) for (let i = 0, n = 10 - ring * 2; i < n; i++) {
    const a = i * TAU / n + ring * 0.37 + d.in(-0.16, 0.16), r = 52 - ring * 14 + d.in(-3, 3), turn = d.in(0.7, 1.25), w = d.in(6.5, 10) - ring * 0.8, z = 36 + ring * 7;
    tube(q, [at(a, r, w, z), at(a + turn * 0.4, r - 7, w * 1.05, z + 3), at(a + turn * 0.8, r - 16, w * 0.95, z + 5), at(a + turn * 1.2, Math.max(4, r - 27), w * 0.8, z + 7)], root(20 + ring * 11 + i), { id: 4 + ring * 12 + i, rough: 2, gloss: 0.14 });
  }
  // Fine hair roots strayed across the bark.
  for (let i = 0; i < 26; i++) { const a = d.in(0, TAU), r = d.in(22, 50), t = d.in(0.2, 0.6), k = d.next() < 0.5 ? -1 : 1; tube(q, [at(a, r, 0.9, 58), at(a + t * k * 0.5, r - d.in(-4, 6), 0.7, 58), at(a + t * k, r + d.in(-6, 6), 0.4, 56)], dim(hex('6b4a38'), d.in(0.5, 0.9)), { id: 60 }); }
  // It goes on up out of the light.
  q.paint((x, y, c) => { const k = 1 - smooth(2, 34, Math.hypot(x + 3, y + 2)); return k > 0 ? dim(c, 1 - k * 0.86) : undefined; });
  threads(q, 40, -14, 14, 16, 54, d); threads(q, -36, 22, 13, 16, 54, d);
  colony(q, [[47, 18, 6], [42, 28, 4], [-46, -18, 6], [-38, -30, 4], [8, 52, 5]], 18, d);
  soak(q, 14, 58, 22, 0.75, 6); soak(q, -56, -12, 18, 0.7, 9);
  return q;
}
export const pieces: Record<string, Clay> = { hatch: hatch(false), hatchOpen: hatch(true), shaft: shaft(), pitpost: post(), lintel: lintel(), pitlamp: lamp(), track: track(), tub: tub(), creeper0: creeper(0), creeper1: creeper(1), taproot: taproot() };
