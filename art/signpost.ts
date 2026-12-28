// Boards on posts that point the way to the workbench and the grindstone. +x is the way they point.
import { Clay, Dice, dim, fbm, hex, mix, noise, smooth, type Fill, type Rgb } from './clay.ts';
import { grain, iron } from './room.ts';

const BARE = hex('5b4a35'), WASH = hex('9d957b'), INK = hex('1d1a17');
/** Whitewash over old planks, worn back to the grain in streaks. */
const washed = (seed: number): Fill => (x, y, t) => {
  const gone = smooth(0.5, 0.62, fbm(x * 0.1 + seed * 7, y * 0.5 + seed)), k = 0.78 + noise(x * 0.45, y * 2.6 + seed) * 0.24 + t.dome * 0.08;
  return dim(mix(WASH, BARE, gone), k);
};
/** Two planks cut to an arrow, nailed over a leaning post. */
function board(seed: number, draw: (ink: (inside: (x: number, y: number) => boolean) => void) => void) {
  const q = new Clay(92, 38), d = new Dice(seed);
  // The post is seen from above, so only its foot and its top show past the boards.
  q.limb(-3, 15, 3.4, 0, -1, 3, 3.1, 9, grain(hex('49392a'), seed));
  // One broad enough to paint on, and a narrow one under it.
  for (const [s, y, h, end] of [[-1, -3.9, 8.8, d.in(-40, -38)], [1, 8.9, 3.9, d.in(-39, -34)]] as const) q.slab((end + 40) / 2, y, (40 - end) / 2, h, 9, 3.2, 0.7, washed(seed + s), { id: 1, rough: 0.6 });
  // The point: everything past the slanted cuts goes.
  q.all((i, x, y) => { if (q.id[i] === 1 && x > 24 && Math.abs(y) > (40.5 - x) * 0.84) q.z[i] = -1; });
  // The old split at the tail.
  q.crease(-40, -8.5, -24, -10.4, 0.7, -2, 1, hex('241b12'));
  draw((inside) => q.paint((x, y, c, _z, id) => {
    if (id !== 1 || !inside(x + (fbm(x * 0.5, y * 0.5 + seed) - 0.5) * 0.9, y + (fbm(x * 0.5 + 9, y * 0.5) - 0.5) * 0.9)) return undefined;
    return mix(c, INK, 0.96 - 0.35 * smooth(0.55, 0.7, fbm(x * 0.3 + 4, y * 0.8 + seed))) as Rgb;
  }));
  for (const x of [-7, 1]) for (const y of [-10.4, 8.8]) q.blob(x, y, 1, 1, 12, 1, iron(hex('6b6d6c')), { gloss: 0.6 });
  return q;
}
const within = (x: number, y: number, x0: number, y0: number, x1: number, y1: number) => x > x0 && x < x1 && y > y0 && y < y1;
/** The rifle from the side, for the workbench. */
const bench = () => board(3, (ink) => ink((x, v) => { const y = v + 3.6; return within(x, y, -6, -3.6, 28, -1.2) || within(x, y, -14, -4.6, 6, 0.9) || within(x, y, -5, 0.4, 14, 1.9)
  // Stock, dropping away behind the grip, and the loop of the lever under it.
  || (x > -33 && x < -12 && y > -4.4 + (-12 - x) * 0.17 && y < 0.6 + (-12 - x) * 0.32)
  || Math.abs(Math.hypot((x + 9) / 1.35, y - 3.4) - 3.6) < 1 || within(x, y, 24, -5.4, 26, -3); }));
/** The wheel, for the grindstone, with its crank. */
const wheel = () => board(8, (ink) => ink((u, v) => {
  const x = u * 1.25 + 1, y = (v + 3.8) * 1.25, r = Math.hypot(x + 6, y);
  return (r < 10.6 && r > 7.4) || r < 2.6 || (r < 8 && [0.4, 1.45, 2.5].some((a) => Math.abs((x + 6) * Math.sin(a) - y * Math.cos(a)) < 0.9)) || within(x, y, 4, -1.2, 15, 1.2) || within(x, y, 13, -1.2, 15.4, 6.5);
}));
export const pieces = { signBench: bench(), signWheel: wheel() };
