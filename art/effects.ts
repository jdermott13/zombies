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
/** The saw grown onto the hatchet: a greasy engine held in by gristle, and a notched bar with its chain clogged. Forward is the tip. */
function chainsaw() {
  const q = new Clay(48, 20), d = new Dice(981), iron: Fill = (x, y, t) => dim(mix(hex('2c2f30'), hex('46291a'), smooth(0.45, 0.7, fbm(x * 0.4 + 3, y * 0.4))), 0.55 + t.dome * 0.55), steel: Fill = (x, y, t) => dim(mix(hex('565c5e'), hex('3b3430'), smooth(0.4, 0.75, fbm(x * 0.3, y * 0.6 + 8))), 0.6 + t.dome * 0.4);
  q.slab(6, 0, 15.5, 2.9, 1.4, 1.5, 1.4, steel, { gloss: 0.8, rough: 0.4 });
  q.crease(-7, 0, 18, 0, 0.6, -0.7, undefined, hex('17120f'), 0.8);
  for (let x = -8; x < 21; x += 2.1) for (const s of [-1, 1]) q.limb(x, s * 3, 0.75, 2, x + 1.5, s * (4.1 + d.in(0, 0.6)), 0.25, 2, dim(hex('7d8382'), d.in(0.5, 1)), { gloss: 0.9 });
  q.blob(21, 0, 2.2, 3.1, 1.4, 1.6, steel, { gloss: 0.8 });
  q.slab(-14, 0.4, 6.6, 5, 1, 5, 2, iron, { gloss: 0.5, rough: 0.8 });
  for (let i = 0; i < 5; i++) q.limb(-18.6 + i * 2.1, -3.6, 0.55, 5.6, -18.6 + i * 2.1, 2, 0.55, 6, dim(hex('4a4d4b'), 0.55 + (i % 2) * 0.25), { gloss: 0.6 });
  q.limb(-12, 5, 1.4, 4, -8, 7.2, 1.1, 3, hex('1b1512'), { gloss: 0.3 }); q.blob(-13, 3.6, 1.5, 1.5, 5.6, 1, iron, { gloss: 0.7 });
  // Gristle holds it on, and what it has cut hangs in the chain.
  for (let i = 0; i < 7; i++) { const x = d.in(-9, -5), y = d.in(-5, 5); q.limb(x, y, 0.9, 4, x + d.in(-4, 5), y * 0.3, 0.5, 5, mix(hex('4e1714'), hex('6d3a2c'), d.next()), { gloss: 0.9 }); }
  for (let i = 0; i < 15; i++) { const x = d.in(-5, 21); q.blob(x, d.in(-4, 4), d.in(0.6, 2), d.in(0.4, 1), 2.6, 0.5, mix(hex('2c0706'), hex('521210'), d.next()), { gloss: 1 }); }
  return q;
}
/** Earth torn up by a boot dragged across it: long furrows with the soil thrown to either side. */
function skid() {
  const q = new Clay(56, 26), d = new Dice(973);
  for (const s of [-1, 1]) for (let i = 0; i < 9; i++) { const y = s * 6 + d.in(-3, 3), x = d.in(-25, -6); q.limb(x, y, d.in(0.6, 1.5), 0.15, x + d.in(14, 28), y + d.in(-1.5, 1.5), 0.3, 0.1, mix(hex('0f0b08'), hex('241a12'), d.next()), { rough: 0.3 }); }
  for (let i = 0; i < 60; i++) { const s = d.in(0.4, 1.5); q.blob(d.in(-24, 26), (d.next() < 0.5 ? -1 : 1) * d.in(2, 11), s * 1.3, s, 0.2, s * 0.7, mix(hex('2c2118'), hex('4c3b2a'), d.next()), {}, d.in(0, TAU)); }
  return q;
}
export const pieces: Record<string, Clay> = { casing: casing(), tooth: tooth(), shard0: shard(0), shard1: shard(1), shard2: shard(2), pitch0: pitch(0), pitch1: pitch(1), scorch: scorch(), scar: scar(), skid: skid(), chainsaw: chainsaw() };
