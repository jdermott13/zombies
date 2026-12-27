// The solid things weapons throw and leave behind: spent brass, teeth, splinters of bone, burning pitch, scars and scorches.
import { Clay, Dice, dim, fbm, hex, mix, noise, smooth, type Fill, type Rgb } from './clay.ts';

const TAU = Math.PI * 2;
const bone: Fill = (x, y, t) => dim(mix(hex('d9cfb4'), hex('8c7350'), smooth(0.45, 0.8, fbm(x * 0.9, y * 1.3 + 4))), 0.62 + t.dome * 0.45);

/** A spent cartridge, open end forward. */
function casing() {
  const q = new Clay(12, 6), brass: Fill = (x, y, t) => dim(mix(hex('a9823a'), hex('5d4420'), smooth(0.5, 0.8, noise(x * 1.4, y * 2))), 0.55 + t.dome * 0.6);
  q.limb(-3.4, 0, 1.5, 1, 2.6, 0, 1.35, 1, brass, { gloss: 1 });
  q.limb(-4.2, -1.5, 0.5, 1.4, -4.2, 1.5, 0.5, 1.4, brass, { gloss: 1 });
  q.blob(3.6, 0, 0.8, 1, 1.6, 0.4, hex('0c0806'));
  return q;
}
/** A tooth with its root still wet, point forward. */
function tooth() {
  const q = new Clay(16, 9);
  q.path([[-3, 0, 2.3, 1], [1, 0.3, 1.9, 1.3], [4.4, 0.1, 1, 1], [6.6, -0.4, 0.3, 0.8]], bone, { gloss: 0.85 });
  for (const s of [-1, 1]) q.limb(-3, s * 0.9, 1.1, 1, -6.6, s * 2, 0.5, 0.8, bone, { gloss: 0.6 });
  q.blob(-3.4, 0, 1.8, 2.2, 1.6, 1.2, hex('5c1512'), { gloss: 1 });
  return q;
}
/** A sliver of broken bone. */
function shard(seed: number) {
  const q = new Clay(20, 9), d = new Dice(900 + seed), bend = d.in(-1.4, 1.4);
  q.path([[-7, 0, 0.5, 0.8], [-3, bend * 0.5, 1.9, 1], [2, bend, 1.4, 1.1], [8, bend * 0.2, 0.2, 0.7]], bone, { gloss: 0.6, rough: 0.8 });
  q.crease(-5, bend * 0.4, 5, bend * 0.7, 0.5, -0.9, undefined, hex('5e1a14'), 0.8);
  q.limb(-6, 0.6, 0.8, 1.4, -3, bend * 0.5 + 0.8, 0.9, 1.6, hex('5a1613'), { gloss: 1 });
  return q;
}
/** Pitch splashed on the ground: black, thick and shining, with live embers along its edge. */
function pitch(seed: number) {
  const q = new Clay(64, 64), d = new Dice(930 + seed), black: Fill = (x, y) => mix(hex('0c0a09'), hex('241a12'), fbm(x * 0.3 + seed * 9, y * 0.3));
  q.all((i, x, y) => {
    const a = Math.atan2(y, x), r = Math.hypot(x, y) / (15 + 9 * noise(Math.cos(a) * 2.1 + seed * 7, Math.sin(a) * 2.1 + 3)) + (fbm(x * 0.35, y * 0.35 + seed) - 0.5) * 0.3;
    if (r > 1) return;
    const hot = smooth(0.35, 0.9, r) * smooth(0.66, 0.8, noise(x * 0.3 + 30, y * 0.3 + seed * 5));
    const c = mix(black(x, y, { along: 0, across: 0, dome: 0 }), hex('c8480e'), hot * 0.8);
    q.z[i] = 0.3 + 1.1 * Math.sqrt(1 - r); q.rgb.set(c, i * 3); q.gloss[i] = 0.9 * (1 - hot); q.glow[i] = hot * 0.35;
  });
  for (let i = 0; i < 16; i++) { const a = d.in(0, TAU), r = d.in(21, 29), s = d.in(0.6, 1.9); q.blob(Math.cos(a) * r, Math.sin(a) * r, s * d.in(1, 1.8), s, 0.2, s * 0.4, black, { gloss: 0.9 }, a); }
  return q;
}
/** What a fire leaves on the ground. */
function scorch() {
  const q = new Clay(64, 64), d = new Dice(955);
  for (let i = 0; i < 620; i++) { const a = d.in(0, TAU), r = d.next() ** 0.75 * 28, s = d.in(0.5, 2.3) * (1.25 - r / 30); q.blob(Math.cos(a) * r, Math.sin(a) * r, s, s, 0.05, 0.2, mix(hex('070605'), hex('1d1510'), d.next())); }
  return q;
}
/** Where a shot has struck: a dark pit with pale raised splinters round it. */
function scar() {
  const q = new Clay(14, 14), d = new Dice(961);
  for (let i = 0; i < 9; i++) { const a = i * TAU / 9 + d.in(-0.3, 0.3), l = d.in(2.6, 5.6); q.limb(Math.cos(a) * 1.2, Math.sin(a) * 1.2, 0.8, 0.6, Math.cos(a) * l, Math.sin(a) * l, 0.2, 0.3, dim(hex('8b7a60'), d.in(0.45, 0.9))); }
  q.blob(0, 0, 1.9, 1.7, 1, 0.3, hex('060505'));
  return q;
}
/** What grows out of a body cut down: roots creeping flat along the ground, wet and dark, with pale living tips. */
function roots(seed: number) {
  const q = new Clay(196, 196), d = new Dice(1010 + seed);
  const creep = (x: number, y: number, a: number, long: number, thick: number, deep: number) => {
    const steps = Math.ceil(long / 4), was = d.in(0, 9);
    for (let i = 0; i < steps; i++) {
      const k = i / steps, r = thick * (1 - k * 0.72), nx = x + Math.cos(a) * 4, ny = y + Math.sin(a) * 4, young = smooth(0.62, 1, k + (2 - deep) * 0.14);
      q.limb(x, y, r + 0.9, 0.05, nx, ny, r + 0.8, 0.05, hex('0b0806'));
      q.limb(x, y, r, 0.6, nx, ny, r * 0.95, 0.6, dim(mix(mix(hex('2b1f16'), hex('4a3524'), noise(i * 0.5 + was, seed)), hex('b7ad82'), young * 0.85), d.in(0.85, 1.1)), { gloss: 0.75, rough: 0.6, glow: young * 0.1 });
      if (deep && i > 1 && d.next() < 0.34) creep(nx, ny, a + (d.next() < 0.5 ? -1 : 1) * d.in(0.45, 1.05), Math.max(14, long * (1 - k) * d.in(0.5, 0.85)), Math.max(0.9, r * 0.72), deep - 1);
      x = nx; y = ny; a += d.in(-0.36, 0.36);
    }
  };
  for (let i = 0; i < 12; i++) { const a = i * TAU / 12 + d.in(-0.2, 0.2); creep(Math.cos(a) * 8, Math.sin(a) * 8, a, d.in(68, 88), d.in(2.4, 3.9), 2); }
  for (let i = 0; i < 60; i++) { const a = d.in(0, TAU), r = 20 + d.next() ** 0.7 * 62, s = d.in(0.8, 1.9); q.blob(Math.cos(a) * r, Math.sin(a) * r, s, s, 0.6, s * 0.6, mix(hex('5d5a3a'), hex('b0a87c'), d.next()), { gloss: 0.7 }); }
  return q;
}
/** Earth torn up by a boot dragged across it: long furrows with the soil thrown to either side. */
function skid() {
  const q = new Clay(56, 26), d = new Dice(973);
  for (const s of [-1, 1]) for (let i = 0; i < 9; i++) { const y = s * 6 + d.in(-3, 3), x = d.in(-25, -6); q.limb(x, y, d.in(0.6, 1.5), 0.15, x + d.in(14, 28), y + d.in(-1.5, 1.5), 0.3, 0.1, mix(hex('0f0b08'), hex('241a12'), d.next()), { rough: 0.3 }); }
  for (let i = 0; i < 60; i++) { const s = d.in(0.4, 1.5); q.blob(d.in(-24, 26), (d.next() < 0.5 ? -1 : 1) * d.in(2, 11), s * 1.3, s, 0.2, s * 0.7, mix(hex('2c2118'), hex('4c3b2a'), d.next()), {}, d.in(0, TAU)); }
  return q;
}
/** Four claws dragged round through floor or soil: each furrow goes in thin, bites deep, and ends in what it has pushed up. */
function rake() {
  const q = new Clay(72, 92), d = new Dice(1031);
  const at = (r: number, o: number) => [Math.cos(o) * r - 38, Math.sin(o) * r] as const;
  for (const [far, from, to] of [[27, -0.44, 0.38], [35.6, -0.58, 0.6], [44.3, -0.66, 0.6], [52.4, -0.4, 0.5]] as const) {
    const steps = 22, line = Array.from({ length: steps + 1 }, (_, i) => { const k = i / steps, [x, y] = at(far + noise(i * 0.55, far) * 1.2, from + (to - from) * k); return { x, y, w: 1.7 * k ** 0.55 * (1 - k) ** 0.3 * (0.75 + 0.95 * noise(i * 0.9, far + 5)) + 0.15, o: from + (to - from) * k }; });
    const lay = (grow: number, z: number, fill: (k: number) => Rgb) => { for (let i = 0; i < steps; i++) { const a = line[i], b = line[i + 1]; q.limb(a.x, a.y, a.w + grow, z, b.x, b.y, b.w + grow, z, fill(i / steps), { round: 0.35, rough: 0.5 }); } };
    lay(0.55, 0.3, () => dim(hex('4e3a26'), d.in(0.6, 1.25)));
    // Slivers stand up along both lips, bent the way the claw went.
    for (let i = 3; i < steps; i++) for (const s of [-1, 1]) if (d.next() < 0.5) {
      const { x, y, w, o } = line[i], lx = x + Math.cos(o) * s * (w + 0.4), ly = y + Math.sin(o) * s * (w + 0.4), a = o + Math.PI / 2 - s * d.in(0.25, 0.8), l = d.in(1.6, 5);
      q.limb(lx, ly, 0.6, 1.2, lx + Math.cos(a) * l, ly + Math.sin(a) * l, 0.2, 2, dim(hex('94784e'), d.in(0.45, 1.15)));
    }
    for (let i = 0; i < steps; i++) { const a = line[i], b = line[i + 1]; q.limb(a.x, a.y, a.w, 2.2, b.x, b.y, b.w, 2.2, mix(hex('050403'), hex('140d08'), d.next()), { round: 0.05 }); }
    const end = line[steps];
    for (let i = 0; i < 12; i++) { const s = d.in(0.5, 1.4), a = end.o + Math.PI / 2 + d.in(-0.9, 0.9), l = d.next() * 6; q.blob(end.x + Math.cos(a) * l, end.y + Math.sin(a) * l, s * 1.4, s, 0.8, s, dim(hex('6b5238'), d.in(0.5, 1.2)), {}, d.in(0, TAU)); }
  }
  return q;
}
export const pieces: Record<string, Clay> = { casing: casing(), tooth: tooth(), shard0: shard(0), shard1: shard(1), shard2: shard(2), pitch0: pitch(0), pitch1: pitch(1), scorch: scorch(), scar: scar(), rake: rake(), skid: skid(), roots0: roots(0), roots1: roots(1) };
