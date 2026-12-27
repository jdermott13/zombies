// The Mutagen Still: a copper pot on a brick firebox, its neck run through a barrel of cold water, and something grown into all of it.
import { Clay, Dice, dim, fbm, hex, mix, noise, smooth, type Fill } from './clay.ts';
import { bone, colony, meat, threads, tube } from './figures.ts';
import { grain, iron, soak } from './room.ts';

const TAU = Math.PI * 2;
/** Copper gone brown, with green where it has wept. */
const copper: Fill = (x, y, t) => dim(mix(mix(hex('9c5a30'), hex('4a2a1b'), smooth(0.4, 0.72, fbm(x * 0.28 + 6, y * 0.28))), hex('48705c'), smooth(0.58, 0.74, fbm(x * 0.4 + 21, y * 0.4 + 3)) * 0.75), 0.55 + t.dome * 0.6);
const brick = (tone: number): Fill => (x, y) => dim(mix(hex('5d3226'), hex('2c1d19'), smooth(0.35, 0.7, noise(x * 0.8, y * 0.8))), tone * (0.75 + noise(x * 2, y * 2) * 0.4));
/** What it makes, seen through glass: dull when cold, alight when it runs. */
const brew = (lit: boolean): Fill => (x, y, t) => lit ? mix([0.95, 0.62, 0.18], [0.55, 0.75, 0.3], smooth(0.35, 0.7, noise(x * 0.6, y * 0.6))) : dim(hex('3c3a22'), 0.6 + t.dome * 0.4);

function still(lit: boolean) {
  const q = new Clay(100, 58), d = new Dice(1201), pot = { x: -19, y: -3 }, tub = { x: 25, y: -6 };
  // A bed of planks, so it stands level, and the firebox built on it.
  for (let i = 0; i < 6; i++) q.slab(d.in(-1.5, 1.5), -20 + i * 8, 45 + d.in(-2, 1), 3.7, 0.4, 2, 0.8, grain(mix(hex('4d3a26'), hex('35281b'), d.next()), 140 + i), { id: 1, rough: 0.5 });
  for (let row = 0; row < 2; row++) for (let i = 0; i < 17; i++) {
    const a = (i + row * 0.5) * TAU / 17;
    // The gap at the front is the mouth of the fire.
    if (Math.abs(a - Math.PI / 2) < 0.42) continue;
    q.slab(pot.x + Math.cos(a) * 18.4, pot.y + Math.sin(a) * 18.4, 2.3, 3.2, 2 + row * 6, 6.4, 0.8, brick(d.in(0.75, 1.2)), { id: 2, rough: 0.8 }, a);
  }
  q.blob(pot.x, pot.y + 17, 7.5, 5, 1.4, 1.2, (x, y) => dim(hex('171311'), 0.7 + noise(x, y) * 0.6), { rough: 0.8 });
  for (let i = 0; i < 34; i++) { const s = d.in(0.6, 1.7); q.blob(pot.x + d.in(-6, 6), pot.y + d.in(13.5, 20.5), s, s * 0.8, 2.6, s * 0.8, lit ? [1, d.in(0.22, 0.5), 0.05] : dim(hex('4a4541'), d.in(0.4, 1)), lit ? { glow: d.in(0.4, 1) } : { rough: 0.4 }); }
  for (const s of [-1, 1]) q.limb(pot.x + s * 5, pot.y + 25, 1.5, 3, pot.x + s * 2, pot.y + 14, 1.4, 5, (x, y, t) => dim(mix(hex('100d0b'), hex('4b3723'), smooth(15, 21, y - pot.y)), 0.7 + t.dome * 0.5), { rough: 0.7 });
  // The pot, with its riveted seam, the cap, and the neck over to the barrel.
  q.blob(pot.x, pot.y, 15.4, 15.4, 11, 17, copper, { id: 3, gloss: 0.85, rough: 0.7 });
  for (let i = 0; i < 26; i++) { const a = i * TAU / 26; q.blob(pot.x + Math.cos(a) * 12.4, pot.y + Math.sin(a) * 12.4, 0.75, 0.75, 21, 1.4, copper, { id: 3, gloss: 1 }); }
  q.crease(pot.x - 12, pot.y + 7, pot.x - 2, pot.y + 12.4, 0.6, -1.4, 3, hex('1d0f0a'), 0.7);
  q.blob(pot.x, pot.y, 7.2, 7.2, 27, 7, copper, { id: 4, gloss: 0.9 });
  tube(q, [[pot.x, pot.y, 3.8, 33], [pot.x + 12, pot.y - 6, 3, 36], [pot.x + 26, pot.y - 8, 2.4, 33], [tub.x - 6, tub.y - 3, 2, 26]], copper, { id: 5, gloss: 0.95 });
  // The barrel: staves, two hoops, black water, and the coil going round under it.
  for (let i = 0; i < 20; i++) { const a = i * TAU / 20; q.slab(tub.x + Math.cos(a) * 14.4, tub.y + Math.sin(a) * 14.4, 1.5, 2.2, 3, 20 + d.in(-0.8, 0.6), 0.6, grain(mix(hex('5a432b'), hex('3b2b1d'), d.next()), 160 + i), { id: 6 }, a); }
  for (let i = 0; i < 40; i++) { const a = i * TAU / 40; q.slab(tub.x + Math.cos(a) * 16.2, tub.y + Math.sin(a) * 16.2, 0.55, 1.5, 15, 3, 0.3, iron(hex('2f3231')), { id: 7, gloss: 0.4 }, a); }
  q.blob(tub.x, tub.y, 13.2, 13.2, 17, 0.3, (x, y) => dim(hex('060a0a'), 0.6 + noise(x * 0.5, y * 0.5) * 0.7), { id: 8, gloss: 1 });
  for (let i = 0; i < 44; i++) { const a = i * 0.29, r = 10.6 - i * 0.12, b = a + 0.29, z = 18.6 - i * 0.03; q.limb(tub.x + Math.cos(a) * r, tub.y + Math.sin(a) * r, 1.25, z, tub.x + Math.cos(b) * (r - 0.12), tub.y + Math.sin(b) * (r - 0.12), 1.25, z, copper, { id: 9, gloss: 1 }); }
  // It drips into a jar.
  tube(q, [[tub.x + 4, tub.y + 14, 1.5, 12], [tub.x + 6, tub.y + 20, 1.3, 14], [tub.x + 6, tub.y + 24, 1.1, 12]], copper, { gloss: 1 });
  q.blob(tub.x + 6, tub.y + 26, 5.6, 5.6, 2.4, 8, (x, y, t) => dim(hex('7f8d84'), 0.35 + t.dome * 0.35), { gloss: 1, id: 10 });
  q.blob(tub.x + 6, tub.y + 26, 4.3, 4.3, 9.6, 1.2, brew(lit), { gloss: 1, glow: lit ? 0.32 : 0, id: 10 });
  // Two shallow pans, side by side, for what goes in. They run together down one gutter into the pot.
  for (const s of [-1, 1]) {
    const x = 3 + s * 6.4, y = 15.5;
    q.blob(x, y, 5.8, 5.4, 6, 4.4, iron(hex('575d5e')), { id: 11 + s, gloss: 0.7 });
    q.blob(x, y, 4.3, 3.9, 10, 0.5, (u, v) => mix(hex('1f0707'), hex('4d1512'), noise(u * 0.8, v * 0.8)), { id: 11 + s, gloss: 1 });
    q.limb(x, y - 3, 1.5, 10, 0, 6.4, 1.3, 12, iron(hex('4a4f50')), { gloss: 0.6 });
  }
  q.limb(0, 6.4, 1.7, 12, pot.x + 11, pot.y + 5, 1.5, 21, iron(hex('4a4f50')), { gloss: 0.6 });
  // Whoever ran it stopped being the one who did. It is rooted through the seams, and ribbed where it holds the pot.
  for (let i = 0; i < 4; i++) { const a = 2.5 + i * 0.5, at = (r: number, turn: number, z: number, w: number): [number, number, number, number] => [pot.x + Math.cos(a + turn) * r, pot.y + Math.sin(a + turn) * r, w, z]; q.path([at(21, -0.1, 3, 1.8), at(16.4, 0, 18, 1.7), at(13.2, 0.24, 24, 1.3), at(11.4, 0.6, 26, 0.9), at(10.6, 0.95, 27, 0.4)], (x, y, t) => dim(bone(x, y, t), 0.72), { gloss: 0.4 }); }
  for (const [x, y, a] of [[-30, -13, 2.4], [-7, -14, 5.2], [10, -13, 0.2]] as const) tube(q, [[x, y, 3, 14], [x + Math.cos(a) * 7, y + Math.sin(a) * 6, 2.2, 8], [x + Math.cos(a + 0.5) * 14, y + Math.sin(a + 0.5) * 9, 1, 2]], meat, { gloss: 0.9, rough: 1 });
  threads(q, pot.x + 8, pot.y - 8, 12, 12, 27, d);
  threads(q, tub.x - 9, tub.y + 6, 9, 9, 21, d);
  colony(q, [[-34, -9, 5], [-31, -15, 4], [9, -17, 4.4], [38, -15, 3.6]], 9, d);
  soak(q, 4, 21, 9, 0.7, 4);
  return q;
}
export const pieces: Record<string, Clay> = { still: still(false), stillLit: still(true) };
