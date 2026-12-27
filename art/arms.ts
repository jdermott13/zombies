// The other weapons a run can start with, and what they throw. Each is one whole piece, so it can also hang on a wall or lie on a bench.
import { Clay, Dice, dim, fbm, hex, mix, noise, smooth, type Fill, type Rgb } from './clay.ts';

const iron = (c: Rgb, worn = 0.6): Fill => (x, y, t) => dim(mix(c, hex('6b4a30'), smooth(0.54, 0.8, fbm(x * 0.55 + 7, y * 0.9)) * worn), 0.68 + t.dome * 0.5);
const ash = (c: Rgb): Fill => (x, y, t) => dim(c, 0.7 + 0.15 * Math.sin(y * 3.4 + fbm(x * 0.07, y * 0.6) * 13) + 0.32 * t.dome + noise(x * 0.4, y * 3) * 0.2);
const VEIN = hex('8a231d');

/** Two hands long, with a sway in the haft, a knob at the end to stop it slipping and a broad head worn bright along its edge. Forward is the head. */
function fellingAxe() {
  const q = new Clay(66, 32), wood = ash(hex('74502c'));
  q.path([[-29.5, 1.4, 1.9, 1], [-26, 0.7, 1.45, 1.1], [-14, -0.6, 1.4, 1.2], [2, -0.3, 1.45, 1.2], [16, 0.3, 1.55, 1.2], [26.5, 0, 1.6, 1.2]], wood, { id: 1, gloss: 0.25 });
  // Black tape where the lower hand goes, and cord where the upper one slides to a stop.
  for (let i = 0; i < 8; i++) q.limb(-27 + i * 1.05, -1.7, 0.7, 1.7, -26.4 + i * 1.05, 2, 0.7, 1.7, dim(hex('25211d'), i % 2 ? 0.8 : 1.15), { gloss: 0.35 });
  for (let i = 0; i < 6; i++) q.limb(-12.5 + i * 1.1, -1.9, 0.6, 1.6, -12 + i * 1.1, 1.5, 0.6, 1.6, dim(hex('7a6a4a'), i % 2 ? 0.72 : 1.05), { gloss: 0.1 });
  // Old splits in the wood, the worst of them wired shut.
  q.crease(-6, 0.3, 9, -0.4, 0.35, -0.6, 1, hex('20140b')); q.crease(12, 0.7, 20, 0.2, 0.3, -0.5, 1, hex('20140b'));
  for (let i = 0; i < 4; i++) q.limb(14 + i * 0.9, -1.8, 0.35, 1.9, 14.4 + i * 0.9, 1.9, 0.35, 1.9, hex('7d7f80'), { gloss: 0.9 });
  // Head: a square poll behind, cheeks that fall away, and a bit that flares to a curved edge.
  q.each(12, -9, 34, 15, (i, x, y) => {
    const v = (y + 6.5) / 19, flare = 3.7 + 4.6 * smooth(0.42, 1, v) ** 1.5, u = (x - 23.6) / flare, lip = 12.4 - 2.6 * u * u;
    if (v < 0 || Math.abs(u) > 1 || y > lip) return;
    const edge = smooth(3.4, 0.4, lip - y), z = 5.6 - 4.1 * smooth(0.36, 1, v) - Math.abs(u) ** 4 * 0.7;
    if (z < q.z[i]) return;
    const c = mix(iron(hex('4c5257'))(x, y, { along: 0, across: 0, dome: 0.55 }), hex('ccd3d6'), edge * 0.92);
    q.z[i] = z; q.rgb.set(c, i * 3); q.gloss[i] = 0.5 + 0.5 * edge; q.id[i] = 2;
  });
  q.crease(18.6, 4.2, 28.6, 4.2, 0.35, -0.7, 2, hex('1f2326')); q.crease(20.4, -3.4, 26.8, -3.4, 0.35, -0.6, 2, hex('1f2326'));
  // Nicks along the edge from things that weren't wood.
  for (const [x, y] of [[18.4, 10.8], [25.7, 11.8], [28.8, 10]] as const) q.crease(x, y + 1.4, x - 0.3, y - 0.9, 0.4, -1.4, 2, hex('2b2f32'), 0.9);
  q.slab(23.6, 0, 1.9, 2.2, 5, 1.2, 0.5, ash(hex('7a5630')), { id: 1 }); q.slab(23.6, 0, 1.6, 0.4, 6, 0.6, 0.2, hex('8d9296'), { gloss: 1 });
  q.paint((x, y, c, _z, id) => id === 2 && fbm(x * 0.4 + 11, y * 0.45 + 3) > 0.55 ? mix(c, hex('430d0c'), 0.78) : id === 1 && x > 8 && fbm(x * 0.5, y * 0.5 + 9) > 0.56 ? mix(c, hex('3d1410'), 0.6) : undefined);
  // The same thing grows on it as on every other weapon.
  q.path([[-9, 1.4, 0.45, 2.2], [-2, -1.3, 0.55, 2.4], [6, 1.2, 0.55, 2.4], [13, -1.2, 0.5, 2.5], [19, -2.6, 0.45, 5.4], [22, -4.6, 0.35, 5.6]], VEIN, { gloss: 0.8 });
  q.blob(17.4, -2.2, 1.6, 1.3, 2.4, 1.6, hex('9c7a34'), { gloss: 0.5 }); q.blob(15.6, -2.1, 1, 0.9, 2.2, 1.2, hex('c9ab5c'), { gloss: 0.5 });
  return q;
}

/** A framing gun off a building site, with its own bottle of air strapped along the back and a strip of long nails feeding in from the side. Forward is the nose. */
function nailGun() {
  const q = new Clay(54, 30), d = new Dice(77), paint: Fill = (x, y, t) => dim(mix(hex('4a2712'), hex('211f1e'), smooth(0.48, 0.66, fbm(x * 0.42 + 3, y * 0.5 + 5))), 0.68 + t.dome * 0.45);
  // The air bottle, its valve, and the hose that comes round to the grip.
  q.path([[-23, -3.2, 3.1, 1], [-20.5, -3.4, 4.1, 1], [-9, -3.4, 4.1, 1], [-6.6, -3.2, 3, 1]], iron(hex('242c27'), 0.8), { id: 1, gloss: 0.6 });
  for (const x of [-18.5, -10.5]) q.limb(x, -7.4, 0.9, 3.4, x, 3.6, 0.9, 3.4, dim(hex('4a3622'), 0.95), { id: 6, gloss: 0.15 });
  q.slab(-24.3, -3.2, 1.6, 1.4, 1.8, 2.4, 0.5, iron(hex('5c4a24')), { gloss: 0.9 }); q.limb(-24.6, -5.4, 0.7, 4, -24.6, -1, 0.7, 4, iron(hex('5c4a24')), { gloss: 0.9 });
  q.path([[-24.6, -0.6, 1, 1.5], [-23.4, 4.6, 1, 1.3], [-17, 6.7, 1, 1.4], [-10, 5.6, 1, 1.9], [-6, 3.2, 1, 2.6]], (x, y, t) => dim(hex('1f1c1a'), 0.7 + 0.5 * t.dome + 0.25 * Math.sin(t.along * 90)), { gloss: 0.4 });
  // The handle runs back under the body.
  q.path([[-16, 1.6, 2.2, 0.8], [-6, 1.2, 2.4, 1.2]], (x, y, t) => dim(hex('2b2724'), 0.7 + t.dome * 0.5), { id: 5, gloss: 0.25 });
  for (let i = 0; i < 5; i++) q.crease(-15 + i * 1.7, -0.6, -14.6 + i * 1.7, 3.8, 0.35, -0.5, 5);
  // A fat cylinder with a cap that bolts on, scraped down to bare iron.
  q.path([[-7, 0.2, 4.4, 1.4], [-4.5, 0, 5.5, 1.6], [6, 0, 5.4, 1.6], [8.6, 0, 4, 1.6]], paint, { id: 2, gloss: 0.5 });
  for (const x of [-4.4, 5.4]) q.limb(x, -5.5, 0.8, 2.6, x, 5.5, 0.8, 2.6, iron(hex('4a4f53')), { id: 3, gloss: 0.8 });
  for (let i = 0; i < 5; i++) q.blob(-6, -3.6 + i * 1.8, 0.65, 0.65, 5.4 - Math.abs(i - 2) * 0.8, 0.9, hex('62645f'), { gloss: 1 });
  for (let i = 0; i < 9; i++) { const x = d.in(-3, 5), y = d.in(-3.6, 3.6); q.crease(x, y, x + d.in(1, 3.4), y + d.in(-0.8, 0.8), 0.25, -0.3, 2, hex('5e605f'), 0.85); }
  // The magazine leans back from the nose, with nail heads showing along it.
  q.slab(8.4, 8, 2.3, 6.6, 0.8, 2.8, 0.6, iron(hex('303438')), { id: 4, gloss: 0.7 }, 0.42);
  for (let i = 0; i < 8; i++) { const k = i / 7, x = 11.2 - k * 5, y = 2.9 + k * 10.6; q.limb(x - 1.8, y - 0.8, 0.5, 3.7, x + 1.7, y + 0.8, 0.5, 3.7, hex('6d6c65'), { gloss: 1 }); q.blob(x - 1.9, y - 0.8, 0.75, 0.75, 3.6, 0.9, hex('8a887e'), { gloss: 1 }); }
  // Nose: a square barrel and a toothed foot that has to be pressed to something, wired back so that it doesn't.
  q.slab(14, 0, 7, 2.1, 1.4, 3.2, 0.7, iron(hex('24282c')), { id: 3, gloss: 0.8 });
  q.limb(8, -2.6, 0.7, 2.6, 21, -2.4, 0.7, 2.4, hex('565856'), { gloss: 1 });
  q.slab(21.8, 0, 1.5, 3.2, 1.2, 3, 0.5, iron(hex('3a3e42')), { gloss: 0.9 });
  for (const y of [-2.5, -0.8, 0.9, 2.6]) q.limb(22.6, y, 0.7, 2, 24.8, y, 0.25, 1.6, hex('6a6c69'), { gloss: 1 });
  q.blob(23, 0, 0.9, 1.1, 3.4, 0.7, hex('060505'));
  for (let i = 0; i < 4; i++) q.limb(16.5 + i * 0.8, -3.2, 0.35, 3, 16.9 + i * 0.8, 2.6, 0.35, 4.6, hex('4c4843'), { gloss: 0.9 });
  q.paint((x, y, c, _z, id) => id !== 6 && fbm(x * 0.5 + 21, y * 0.5) > 0.6 ? mix(c, hex('3c0f0d'), 0.7) : undefined);
  // Dull and grimy all over: it is carried right in front of the flashlight, and anything pale there would burn out.
  q.paint((x, _y, c) => dim(c, 0.42 + 0.3 * smooth(4, 20, x)));
  q.each(-27, -15, 27, 15, (i) => { q.gloss[i] *= 0.45; });
  q.path([[-6, 4.8, 0.5, 3.2], [-1, 3.8, 0.6, 5.6], [3.4, 4.4, 0.55, 4.8], [9, 2.4, 0.45, 4.2], [14, 1.8, 0.4, 4.8]], VEIN, { gloss: 0.8 });
  q.blob(0.4, 4.6, 1.7, 1.4, 4.6, 1.7, hex('9c7a34'), { gloss: 0.5 }); q.blob(-1.7, 5, 1.1, 1, 4, 1.3, hex('c9ab5c'), { gloss: 0.5 });
  return q;
}
/** A nail as long as a hand, point forward. */
function nail() {
  const q = new Clay(20, 7), steel: Fill = (x, y, t) => dim(mix(hex('a7aaa6'), hex('6e4a2c'), smooth(0.55, 0.8, noise(x * 0.9, y * 2 + 3))), 0.6 + t.dome * 0.6);
  q.path([[-7, 0, 0.95, 1], [5, 0, 0.9, 1], [8.8, 0, 0.2, 0.8]], steel, { gloss: 1 });
  q.limb(-7.6, -2.1, 0.75, 1.1, -7.6, 2.1, 0.75, 1.1, steel, { gloss: 1 });
  return q;
}
export const pieces: Record<string, Clay> = { fellingAxe: fellingAxe(), nailGun: nailGun(), nail: nail() };
