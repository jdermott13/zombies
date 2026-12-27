// The solid things weapons throw and leave behind: spent brass, teeth, splinters of bone, burning pitch, scars and scorches.
import { Clay, Dice, dim, fbm, hex, mix, noise, smooth, type Fill } from './clay.ts';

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
export const pieces: Record<string, Clay> = { casing: casing(), tooth: tooth(), shard0: shard(0), shard1: shard(1), shard2: shard(2), pitch0: pitch(0), pitch1: pitch(1), scorch: scorch(), scar: scar() };
