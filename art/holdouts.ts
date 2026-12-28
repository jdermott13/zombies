// Holding a place: boards over a doorway, barricades across open gaps, and the first three big defenses.
// Every piece's middle is the middle of its gap, with +x along the wall.
import { Clay, Dice, dim, fbm, hex, mix, noise, smooth, type Fill, type Rgb } from './clay.ts';
import { grain, iron, soak } from './room.ts';

const TAU = Math.PI * 2;
const steel = iron(hex('5b6265')), black = iron(hex('2b2e30')), copper: Fill = (x, y, t) => dim(mix(hex('a8683a'), hex('4d6a58'), smooth(0.56, 0.7, fbm(x * 0.6, y * 0.6 + 3)) * 0.6), 0.7 + t.dome * 0.5);
const rusty: Fill = (x, y, t) => dim(mix(hex('6a4128'), hex('33302d'), smooth(0.4, 0.7, fbm(x * 0.3, y * 0.3 + 9))), 0.7 + fbm(x * 0.8, y * 0.8) * 0.3 + t.dome * 0.3);
const china: Fill = (_x, _y, t) => dim(hex('7d7565'), 0.5 + t.dome * 0.5), raw = hex('927649');
/** Bare wood where something tore: bright, and fine as straw. */
const torn = (q: Clay, d: Dice, x: number, y: number, a: number, wide: number, n: number, reach: number, z: number) => {
  const c = Math.cos(a), s = Math.sin(a);
  for (let k = 0; k < n; k++) { const o = d.in(-wide, wide), l = d.in(0.35, 1) * reach, px = x - s * o, py = y + c * o, b = a + d.in(-0.18, 0.18); q.limb(px - c * 3, py - s * 3, d.in(0.7, 1.2), z, px + Math.cos(b) * l, py + Math.sin(b) * l, 0.2, z + d.in(-1.5, 0.5), dim(raw, d.in(0.6, 1.1))); }
};
interface Cut { /** How far its lower edge drops below its upper one: 0 lies flat, more shows its face. */ lean?: number; /** Paint still clinging to it. */ paint?: Rgb; id?: number; nails?: number; /** Which ends are snapped rather than sawn. */ snapped?: number }
/** One board, whichever way it is turned. Its edge toward -v is the high one, and catches the light. */
function plank(q: Clay, d: Dice, cx: number, cy: number, half: number, wide: number, a: number, z: number, c: Rgb, { lean = 0, paint, id = 1, nails = 2, snapped = 0 }: Cut = {}) {
  const cos = Math.cos(a), sin = Math.sin(a), seed = d.in(0, 40), wood = grain(c, seed, 0.9), r = half + wide, bow = d.in(-0.7, 0.7);
  q.each(cx - r, cy - r, cx + r, cy + r, (i, x, y) => {
    const dx = x - cx, dy = y - cy, u = dx * cos + dy * sin, v = dy * cos - dx * sin - bow * (1 - (u / half) ** 2);
    // Sawn ends are never quite square, and snapped ones run out in long teeth.
    const end = (s: number) => half - (snapped & (s > 0 ? 1 : 2) ? noise(v * 1.5 + 40, seed + s) * 11 : noise(v * 0.4, seed + s) * 1.6) - s * u;
    const e = Math.min(end(1), end(-1)), side = wide - Math.abs(v) - noise(u * 0.13, seed + Math.sign(v)) * 0.7;
    if (e < 0 || side < 0) return;
    const t = (v + wide) / (2 * wide), high = z - lean * t + Math.min(1, side) * 0.9 + (noise(u * 0.12 + seed, v * 0.9) - 0.5) * 0.8;
    if (high <= q.z[i]) return;
    let k = wood(u, v, { along: 0, across: 0, dome: 0.6 });
    if (paint) { const p = smooth(0.47, 0.53, fbm(u * 0.1 + seed, v * 0.42 + seed)); k = mix(k, dim(paint, 0.72 + noise(u, v * 2) * 0.35), p * 0.9); }
    if (lean && t < 0.2) k = mix(k, raw, 0.4);
    if (e < 1.4) k = mix(k, raw, snapped ? 0.75 : 0.35);
    q.z[i] = high; q.rgb.set(k, i * 3); q.gloss[i] = 0.05; q.glow[i] = 0; q.id[i] = id;
  });
  const at = (u: number, v: number) => [cx + u * cos - v * sin, cy + u * sin + v * cos] as const;
  for (let k = 0; k < 3; k++) { const u = d.in(-half * 0.9, half * 0.5), v = d.in(-wide * 0.6, wide * 0.6); q.crease(...at(u, v), ...at(u + d.in(8, 26), v + d.in(-0.6, 0.6)), 0.35, -1, id, hex('17100a'), 0.85); }
  // Driven in a hurry: some went in bent, and all of them bleed rust.
  for (const s of [-1, 1]) for (let k = 0; k < nails; k++) {
    const [x, y] = at(s * (half - d.in(4, 8)), (k + 0.5) / nails * wide * 1.3 - wide * 0.65), top = z - lean * 0.5 + 1.4;
    q.paint((px, py, col, _z, on) => on === id ? mix(col, hex('2c160c'), 0.75 * (1 - smooth(0.3, 2.4, Math.hypot(px - x, (py - y) * 0.8)))) : undefined, [x - 3, y - 3, x + 3, y + 3]);
    if (d.next() < 0.3) q.limb(x, y, 0.6, top, x + d.in(-2.2, 2.2), y + d.in(-1.6, 1.6), 0.6, top + 1.2, steel, { gloss: 0.9 }); else q.blob(x, y, 1, 1, top, 0.9, steel, { gloss: 0.9 });
  }
}
const FLOORBOARD = hex('5c462c'), GREYED = hex('544c3e'), CRATE = hex('6a5231'), BLUE = hex('37494f'), CREAM = hex('716a55');

// --- boards over a doorway ---
/** One of the three planks nailed over an 84 pixel doorway. One is on each face of the wall, and the last is driven slantwise over both. */
function nailed(k: 0 | 1 | 2) {
  const q = new Clay(110, 40), d = new Dice(900 + k);
  if (k === 0) plank(q, d, 1, 12, 50, 4.1, 0.03, 21, FLOORBOARD, { lean: 5 });
  if (k === 1) plank(q, d, -2, -12, 49, 4, Math.PI - 0.05, 22, GREYED, { lean: 5, paint: BLUE });
  if (k === 2) plank(q, d, 0, 0, 51, 4.1, -0.17, 26, CRATE, { lean: 2 });
  return q;
}
/** The same three for an opening of 130 to 160: each made of two lengths that lap in the middle, on a prop. */
function nailedWide(k: 0 | 1 | 2) {
  const q = new Clay(178, 44), d = new Dice(910 + k), y = [12, -12, 0][k], lean = [5, 5, 2][k], z = [21, 22, 26][k], turn = k === 1 ? Math.PI : 0, c = [FLOORBOARD, GREYED, CRATE];
  if (k === 0) { q.slab(0, 0, 5, 5, 4, 19, 1, grain(hex('5d4a32'), 31), { id: 5 }); q.limb(0, 4, 2.4, 18, 3, 17, 2.4, 2, grain(hex('5d4a32'), 33), { id: 5 }); }
  plank(q, d, -40, y - 0.8, 46, 4.1, turn + [0.05, -0.05, -0.13][k], z, c[k], { lean, paint: k === 1 ? BLUE : undefined });
  plank(q, d, 40, y + 0.6, 46, 4, turn + [-0.04, 0.04, 0.13][k], z + 2, c[(k + 1) % 3], { lean, id: 2, paint: k === 2 ? CREAM : undefined });
  return q;
}
/** What a plank leaves on its post when it is torn away. The post is toward -x. */
function nailStub() {
  const q = new Clay(34, 18), d = new Dice(921);
  plank(q, d, -6, 0, 9, 4.1, 0.1, 22, FLOORBOARD, { lean: 5, snapped: 1 });
  q.all((i, x) => { if (x > 2) q.z[i] = -1; });
  torn(q, d, 0, 0.4, 0.1, 4, 16, 12, 19);
  return q;
}
/** A plank on the floor after it was pulled down, nails up. */
function tornPlank(k: 0 | 1) {
  const q = new Clay(94, 26), d = new Dice(931 + k), half = k ? 26 : 40;
  plank(q, d, 0, 0, half, 4.8, 0, 2.2, k ? GREYED : FLOORBOARD, { snapped: k ? 3 : 1, paint: k ? BLUE : undefined, nails: 0 });
  torn(q, d, half - 6, 0, 0, 4, 12, 10, 2); if (k) torn(q, d, -half + 6, 0, Math.PI, 4, 10, 9, 2);
  for (const y of [-2, 2.2]) q.limb(-half + 6, y, 0.6, 3, -half + 6 + d.in(1, 3), y + d.in(-1.4, 1.4), 0.5, 7, steel, { gloss: 0.9 });
  for (let i = 0; i < 12; i++) { const x = d.in(-42, 42), y = d.in(-11, 11), a = d.in(0, TAU); q.limb(x, y, 0.6, 0.6, x + Math.cos(a) * 4, y + Math.sin(a) * 4, 0.2, 0.6, dim(raw, d.in(0.55, 0.95))); }
  return q;
}

// --- the doorway that can't be closed ---
/** Lies where a sound doorway has its sill. Something big came through: the threshold is stove in, and the lintel lies snapped across it. */
function frameSmashed() {
  const q = new Clay(104, 62), d = new Dice(941), old = hex('57432c');
  for (const s of [-1, 1]) { plank(q, d, s * 25, s * 1.5, 20, 6.6, s * 0.09, 2, old, { snapped: s > 0 ? 2 : 1, nails: 0 }); torn(q, d, s * 9, s * 1, s > 0 ? Math.PI : 0, 5.6, 18, 10, 1.6); }
  q.blob(0, 0, 8, 6.4, 0, 0.1, hex('0a0806'));
  plank(q, d, -23, 13, 24, 5.4, 0.5, 5, hex('6b5236'), { snapped: 1, id: 2 }); torn(q, d, -4, 23, 0.5, 4.6, 20, 13, 5);
  plank(q, d, 25, -13, 21, 5.4, 0.35, 5, hex('6b5236'), { snapped: 2, id: 2 }); torn(q, d, 8, -19.5, 0.35 + Math.PI, 4.6, 18, 12, 5);
  for (let i = 0; i < 40; i++) { const x = d.in(-46, 46), y = d.in(-27, 27), a = d.in(0, TAU), l = d.in(2, 6); q.limb(x, y, d.in(0.5, 1.1), 0.8, x + Math.cos(a) * l, y + Math.sin(a) * l, 0.2, 0.8, dim(raw, d.in(0.5, 1))); }
  for (let i = 0; i < 5; i++) q.crease(-34 + i * 3.4, -5, -31 + i * 3.4, 6, 0.6, -1.2, undefined, hex('b0915f'), 0.8);
  soak(q, 14, 6, 11, 0.85, 5);
  return q;
}
/** The post at one side of it, burst outward. The opening is toward +x. */
function postSmashed() {
  const q = new Clay(36, 34), d = new Dice(951);
  for (const [a, l, w] of [[-0.7, 9, 3], [0.25, 8, 2.6], [1.5, 9, 2.4]] as const) { q.limb(-6, 0, w, 30, -6 + Math.cos(a) * l, Math.sin(a) * l, w * 0.5, 18, grain(hex('6b5236'), 14 + l), { id: 1, rough: 0.8 }); torn(q, d, -6 + Math.cos(a) * l, Math.sin(a) * l, a, w * 0.8, 9, 9, 20); }
  q.slab(-8, 0, 4.4, 8.6, 4, 48, 1, grain(hex('5f4830'), 9), { id: 2 }); torn(q, d, -4, 3, 0.2, 4, 12, 8, 47); torn(q, d, -5, -6, -0.8, 2.6, 9, 8, 46);
  q.slab(-3.6, -1, 1.4, 5, 45, 3, 0.5, rusty, { gloss: 0.6 }); q.limb(-3, 3, 0.9, 47, 3, 6, 0.8, 38, rusty, { gloss: 0.6 });
  return q;
}

// --- barricades across open ground ---
/** Crossed stakes driven into the ground at each end of a gap, wired where they meet. They stand there whether or not anything is nailed to them. */
function trestle() {
  const q = new Clay(40, 58), d = new Dice(961), pole = (s: number) => grain(hex('5e4a31'), 20 + s, 0.8);
  q.blob(0, 0, 13, 22, 0, 1.6, (x, y) => dim(hex('352a1d'), 0.6 + fbm(x * 0.4, y * 0.4) * 0.7), { rough: 2 });
  for (const s of [-1, 1]) {
    q.limb(s * 4, -21, 3.6, 2, -s * 3.4, 21, 3.2, 22, pole(s), { id: 1, rough: 0.7 });
    q.blob(-s * 3.4, 21, 3, 3, 22, 1.8, (x, y) => dim(raw, 0.65 + noise(x * 2, y * 2) * 0.35), { id: 2 });
  }
  q.limb(0, -9, 3, 10, 0, 19, 2.6, 3, pole(5), { id: 1, rough: 0.6 });
  for (let k = 0; k < 6; k++) { const y = -4 + k * 1.5; q.limb(-5.6, y - 1.5 + d.in(-1, 1), 0.5, 17, 5.6, y + 1.5 + d.in(-1, 1), 0.5, 18, steel, { gloss: 0.8 }); }
  q.path([[5, 2, 0.5, 18], [8, 5, 0.45, 16], [7, 9, 0.4, 13]], steel, { gloss: 0.8 });
  return q;
}
/** One of the three things nailed across the gap, 120 pixels long: a peeled pole, a plank, and part of a door. */
function barrier(k: 0 | 1 | 2) {
  const q = new Clay(136, 40), d = new Dice(970 + k);
  if (k === 0) {
    q.limb(-63, 12, 4.4, 17, 63, 9.6, 3.6, 17, grain(hex('5f4e33'), 24, 0.7), { id: 1, rough: 1, grain: 0.3 });
    for (const [x, y] of [[-30, 13], [12, 8], [40, 12]]) q.blob(x, y, 2, 1.6, 20, 1.6, hex('3c2c1a'), { id: 2 });
    for (const [x, y] of [[-63, 12], [63, 9.6]]) q.blob(x, y, 1.6, 3.6, 18, 3, dim(raw, 0.95), { id: 2 });
  }
  if (k === 1) plank(q, d, 0, -11, 63, 4.6, Math.PI + 0.04, 21, GREYED, { lean: 4 });
  if (k === 2) { plank(q, d, -6, 0.6, 56, 5, -0.13, 26, CRATE, { lean: 4 }); plank(q, d, 24, -1, 27, 4.6, 0.3, 28.5, FLOORBOARD, { lean: 3, id: 2, paint: CREAM, snapped: 1 }); }
  // Lashed down wherever it meets the stakes.
  if (k < 2) for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const x = s * 54 + i * 1.5 - 2, y = k ? -11 : 11; q.limb(x, y - 6, 0.5, 18 + k * 4, x + 1, y + 6, 0.5, 18 + k * 4, steel, { gloss: 0.8 }); q.limb(x, y - 4, 0.5, 22.5 + k * 1, x + 1, y + 4, 0.5, 22.5 + k * 1, steel, { gloss: 0.8 }); }
  return q;
}

// --- the sawmill's big saw ---
/** The blade at speed, edge on: teeth run together into a bright haze. Two drawings, shown in turn. */
function bladeRun(k: 0 | 1) {
  const q = new Clay(84, 14), d = new Dice(980 + k);
  for (let i = 0; i < 46; i++) { const x = -36 + i * 1.6 + k * 0.8, y = d.in(1.2, 2.7) * (i % 2 ? 1 : -1), l = d.in(1.5, 4.5); q.limb(x, y, 0.35, 17, x + l, y * 0.8, 0.25, 17, dim(hex('8d9597'), d.in(0.3, 0.8)), { gloss: 0.5 }); }
  q.slab(0, 0, 37.5, 1.25, 15, 4, 0.5, (x) => dim(hex('757d80'), 0.7 + 0.4 * Math.sin(x * 0.55 + k * 2.4)), { gloss: 0.6 });
  q.blob(0, 0, 4, 3.4, 10, 7, black, { gloss: 0.8 });
  return q;
}
/** Laid over the saw's table once it has caught someone. Follows the cut, and is thrown out along it. */
function sawGore() {
  const q = new Clay(136, 62), d = new Dice(991), wet = (x: number, y: number) => mix(hex('120303'), hex('330907'), fbm(x * 0.4, y * 0.4));
  q.all((i, x, y) => { const e = Math.hypot(x / 60, (y + 1) / (7 + Math.abs(x) * 0.24)), m = e + (fbm(x * 0.11 + 5, y * 0.3) - 0.5) * 1.5; if (m > 0.72 || Math.abs(x) > 59 || Math.abs(y) > 24) return; q.z[i] = 17.2 + (0.72 - m) * 0.9; q.rgb.set(wet(x, y), i * 3); q.gloss[i] = 0.3; });
  for (let i = 0; i < 90; i++) { const s = d.next() < 0.5 ? -1 : 1, x = s * d.in(6, 58), y = d.in(-1, 1) * (4 + Math.abs(x) * 0.36), l = d.in(0.5, 5); if (Math.abs(x) + l > 59) continue; q.limb(x, y, d.in(0.5, 1.3), 17, x + s * l, y * 1.05, 0.3, 17, wet(x, y), { gloss: 0.35 }); }
  for (let i = 0; i < 7; i++) q.blob(d.in(-30, 40), d.in(-14, 12), d.in(1.4, 3), d.in(1.2, 2.2), 17, d.in(1.2, 2.6), (x, y) => mix(hex('3d0f0c'), hex('5e3a30'), noise(x, y)), { gloss: 0.4, rough: 1 }, d.in(0, 3));
  return q;
}
/** The belt lever: thrown over, it slips the drive belt on to the saw's own pulley. */
function sawSwitch(on: 0 | 1) {
  const q = new Clay(52, 40), a = on ? 0.62 : 2.52;
  for (const y of [-10, 10]) q.limb(-19, y, 3, 1, 19, y, 3, 1, grain(hex('4a3823'), 15 + y), { id: 1 });
  q.slab(0, 0, 12, 11, 4, 5, 1, black, { id: 2, gloss: 0.5 }); for (const x of [-9, 9]) for (const y of [-8, 8]) q.blob(x, y, 1.3, 1.3, 9, 1.2, steel, { gloss: 0.9 });
  // Two pulleys on one shaft, and the belt on one or the other.
  q.limb(-15, -5, 1.4, 12, 15, -5, 1.4, 12, steel, { gloss: 0.9 });
  for (const x of [-6, 6]) q.slab(x, -5, 4.6, 7, 8, 9, 2.4, iron(hex('4f3a2c')), { id: 3, gloss: 0.5 });
  q.slab(on ? 6 : -6, -9, 3.4, 11, 17, 1, 0.6, (x, y) => dim(hex('33241a'), 0.7 + noise(x * 2, y * 0.3) * 0.5), { id: 4, gloss: 0.3 });
  // A toothed quarter circle for the lever to catch in, and a grip worn bright.
  for (let i = 0; i <= 12; i++) { const b = 0.4 + i / 12 * 2.34; q.blob(Math.cos(b) * 12, 1 + Math.sin(b) * 12, 1.5, 1.1, 12, 2.4, rusty, { gloss: 0.6 }, b); }
  const x = Math.cos(a) * 19, y = 1 + Math.sin(a) * 15; q.limb(0, 1, 2, 16, x, y, 1.5, 27, steel, { id: 5, gloss: 0.8 }); q.limb(x * 0.78, y * 0.8, 2.3, 26, x, y, 2.4, 28, iron(hex('8a2f1e')), { id: 6, gloss: 0.7 }); q.blob(0, 1, 3, 3, 14, 5, black, { gloss: 0.8 });
  return q;
}

// --- the kennels' electric fence ---
/** Laid over one bay of the old fence: two bare copper strands, stood off it on china knobs. */
function liveWire() {
  const q = new Clay(48, 24), d = new Dice(1001);
  for (const s of [-1, 1]) {
    const pts = Array.from({ length: 9 }, (_, i) => [-20 + i * 5, s * (7.6 - Math.sin(i / 8 * Math.PI) * 1.1), 0.75, 21 - Math.sin(i / 8 * Math.PI) * 2] as [number, number, number, number]);
    q.path(pts, copper, { id: 1, gloss: 1 });
    for (const x of [-20, 20]) { q.limb(x, s * 2, 0.9, 18, x, s * 7, 0.9, 19, black, { gloss: 0.5 }); q.blob(x, s * 7.6, 2.3, 2.3, 19, 4, china, { id: 2, gloss: 1 }); q.blob(x, s * 7.6, 0.8, 0.8, 23, 0.8, black, { gloss: 0.6 }); }
  }
  const x = d.in(-8, 8); q.limb(x, 6.6, 0.4, 20, x + 3, 9, 0.3, 17, copper, { gloss: 1 }); q.limb(x, 6.6, 0.4, 20, x - 2, 9.4, 0.3, 17, copper, { gloss: 1 });
  return q;
}
/** A home-made charger in a dog-food crate: jar batteries, a coil, and a lamp that says the fence is live. */
function fenceBox(on: 0 | 1) {
  const q = new Clay(52, 42), d = new Dice(1011);
  q.slab(0, 0, 18, 13, 1, 9, 1, hex('140f0a'), { id: 1 });
  for (const s of [-1, 1]) { plank(q, d, 0, s * 13, 20, 2.4, 0, 18, CRATE, { id: 2, nails: 1 }); plank(q, d, s * 18.6, 0, 13, 2.2, Math.PI / 2, 19, FLOORBOARD, { id: 2, nails: 1 }); }
  // Four jars, joined pole to pole.
  for (let k = 0; k < 4; k++) { const x = -12.6 + (k % 2) * 8.4, y = -5 + Math.floor(k / 2) * 9.6; q.slab(x, y, 3.8, 4.3, 8, 8, 1, (px, py, t) => dim(hex('39443f'), 0.7 + t.dome * 0.4 + noise(px, py) * 0.15), { id: 3, gloss: 0.9 }); for (const s of [-1, 1]) q.blob(x + s * 1.9, y, 1, 1, 16, 1.6, s > 0 ? copper : steel, { gloss: 0.9 }); }
  q.path([[-10.6, -5, 0.6, 17.6], [-8, -7, 0.6, 18.4], [-6, -5, 0.6, 17.6]], iron(hex('7a2a1c'))); q.path([[-2.2, -5, 0.6, 17.6], [-0.6, 0, 0.6, 18.4], [-2.2, 4.6, 0.6, 17.6]], black); q.path([[-10.6, 4.6, 0.6, 17.6], [-8, 7, 0.6, 18.4], [-6, 4.6, 0.6, 17.6]], iron(hex('7a2a1c')));
  for (let i = 0; i < 9; i++) q.limb(4.6 + i * 1.15, -7.4, 0.62, 15, 4.6 + i * 1.15, -0.6, 0.62, 15, copper, { id: 4, gloss: 0.9 }); for (const x of [3.6, 14.6]) q.slab(x, -4, 1, 4.8, 9, 9, 0.5, grain(hex('5a2f1c'), 3), { id: 4 });
  q.limb(9, 7, 1, 17, on ? 13.4 : 4.6, on ? 5 : 8.6, 1, 20, steel, { id: 5, gloss: 1 }); q.blob(on ? 13.4 : 4.6, on ? 5 : 8.6, 1.7, 1.7, 19, 3, black, { id: 5, gloss: 0.8 });
  q.blob(14.4, 9, 2.6, 2.6, 16, 4, on ? (x, y) => mix([1, 0.8, 0.42], [1, 0.34, 0.08], smooth(0.4, 2.6, Math.hypot(x - 14.4, y - 9))) : hex('3a2018'), { id: 6, gloss: 1, glow: on ? 0.95 : 0 });
  q.path([[16, -4, 0.7, 17], [21, -6, 0.7, 14], [25, -3, 0.7, 3]], copper, { gloss: 0.9 });
  return q;
}

// --- the drowned street's power line ---
/** A street pole snapped off and lying in the water, wires still on its crosspiece. Its butt is toward -x. */
function poleDown() {
  const q = new Clay(212, 84), d = new Dice(1021), tar: Fill = (x, y, t) => dim(grain(hex('4b3b2a'), 26, 0.7)(x, y, t), 0.55 + 0.45 * smooth(-78, -30, x + noise(x * 0.3, y * 0.6) * 14));
  q.limb(-88, 0, 7.4, 1, 92, 0, 5.6, 1, tar, { id: 1, rough: 1, grain: 0.3 }); torn(q, d, -88, 0, Math.PI, 6.4, 34, 17, 6);
  for (let k = 0; k < 3; k++) { const x = d.in(-70, 10); q.crease(x, d.in(-4, 4), x + d.in(24, 50), d.in(-4, 4), 0.5, -1.8, 1, hex('120c07'), 0.9); }
  for (let x = -40; x < 60; x += 17) q.limb(x, 4.4, 0.9, 8, x + 1, 11, 0.9, 7, steel, { gloss: 0.8 });
  // Crosspiece and its braces, with china knobs along it. One is smashed.
  q.slab(66, 0, 3.8, 36, 6, 8, 1, grain(hex('5d4c36'), 28), { id: 2, rough: 0.6 }); for (const s of [-1, 1]) q.limb(66, s * 22, 1.3, 14, 84, s * 3, 1.3, 11, steel, { gloss: 0.7 });
  for (const y of [-32, -18, 18, 32]) { if (y === 18) { q.blob(66, y, 1, 1, 14, 3, steel, { gloss: 0.8 }); for (let i = 0; i < 6; i++) q.blob(70 + d.in(0, 9), y + d.in(-6, 6), d.in(0.8, 1.7), 1, 1, 1.4, china, { gloss: 1 }, d.in(0, 3)); } else { q.blob(66, y, 4, 4, 13, 5, china, { id: 3, gloss: 1 }); q.blob(66, y, 2.1, 2.1, 18, 3, china, { id: 3, gloss: 1 }); } }
  // The transformer, still strapped on, leaking its oil.
  q.slab(28, 13, 14.6, 9.6, 1, 17, 5, (x, y, t) => dim(mix(hex('5f6764'), hex('5a3a24'), smooth(0.5, 0.66, fbm(x * 0.17, y * 0.17))), 0.68 + t.dome * 0.42), { id: 4, gloss: 0.5 });
  for (let x = 17; x < 40; x += 3.8) q.crease(x, 5, x, 21, 0.6, -1.8, 4, hex('15110e'), 0.8); for (const x of [20, 36]) { q.limb(x, 21, 1.7, 12, x, 28, 1.5, 9, china, { gloss: 1 }); q.limb(x, -7, 0.9, 9, x, 5, 0.9, 16, steel, { gloss: 0.8 }); }
  for (const [y, s] of [[-32, -1], [32, 1]]) q.path([[66, y, 0.9, 17], [74, y + s * 2, 0.9, 9], [84, y + s * 1, 0.9, 2], [97, y + s * 5, 0.9, 1]], black, { gloss: 0.5 });
  for (let i = 0; i < 20; i++) { const x = d.in(-84, 60), a = d.in(0.3, 2.8) * (d.next() < 0.5 ? -1 : 1); q.limb(x, Math.sign(a) * 6, 0.7, 2, x + Math.cos(a) * 7, Math.sign(a) * 6 + Math.sin(a) * 5, 0.3, 0.8, dim(hex('4b5230'), d.in(0.5, 1))); }
  return q;
}
/** Sixty pixels of slack cable. Its ends match, so lengths can be laid on end. */
function cableRun() {
  const q = new Clay(64, 18);
  q.path(Array.from({ length: 17 }, (_, i) => { const u = i / 16; return [-31 + u * 62, Math.sin(u * TAU) * 4.4, 1.5, 1.4] as [number, number, number, number]; }), (x, y, t) => dim(hex('24282a'), 0.7 + t.dome * 0.5 + (Math.sin(x * 2.6 + y) > 0.5 ? 0.22 : 0)), { id: 1, gloss: 0.7 });
  return q;
}
/** Where it broke: the cover burst back, and bright copper strands spread in the water. The cable comes in from -x. */
function cableEnd() {
  const q = new Clay(56, 34), d = new Dice(1031);
  q.path([[-27, 0, 1.5, 1.4], [-18, 1.6, 1.5, 2.4], [-8, 1, 1.7, 5], [0, 0, 2, 6]], (x, _y, t) => dim(hex('24282a'), 0.7 + t.dome * 0.5 + (Math.sin(x * 2.6) > 0.5 ? 0.22 : 0)), { id: 1, gloss: 0.7 });
  for (let i = 0; i < 11; i++) { const a = -1.1 + i * 0.22 + d.in(-0.1, 0.1), l = d.in(10, 23), m = a + d.in(-0.5, 0.5), x = Math.cos(a) * l * 0.55, y = Math.sin(a) * l * 0.55, ex = x + Math.cos(m) * l * 0.5, ey = y + Math.sin(m) * l * 0.5; q.path([[0, 0, 0.7, 6], [x, y, 0.65, 6], [ex, ey, 0.45, 1.5]], copper, { gloss: 1 }); }
  return q;
}
/** A knife switch on the stub of the next pole along, in a tin box with its door hanging. Closed, the three blades sit in their jaws. */
function lineSwitch(on: 0 | 1) {
  const q = new Clay(52, 44), d = new Dice(1041);
  q.blob(-14, 0, 8, 8, 0, 34, grain(hex('4b3b2a'), 27, 0.7), { id: 1, rough: 1 }); torn(q, d, -14, 0, 2.6, 5, 14, 7, 33);
  q.slab(4, 0, 13, 14, 12, 12, 1.4, (x, y, t) => dim(mix(hex('626b68'), hex('5a3a24'), smooth(0.52, 0.66, fbm(x * 0.2 + 2, y * 0.2))), 0.7 + t.dome * 0.35), { id: 2, gloss: 0.5 });
  q.slab(4, 0, 11, 12, 24, 0.3, 0.3, hex('17191a'), { id: 3, gloss: 0.4 });
  q.slab(5, 17.4, 12, 2, 10, 16, 0.6, rusty, { id: 4, gloss: 0.5 });
  for (const y of [-7.4, 0, 7.4]) {
    for (const x of [-4, 11.4]) { q.slab(x, y, 1.9, 2.4, 24, 3, 0.5, china, { id: 5, gloss: 1 }); q.slab(x, y, 1, 1.5, 27, 1.6, 0.3, copper, { id: 5, gloss: 1 }); }
    if (on) { q.slab(4, y, 8.4, 1, 28, 1.4, 0.4, copper, { id: 6, gloss: 1 }); q.blob(11.4, y, 1.1, 1.1, 29, 1, [0.8, 0.93, 1], { glow: 0.9 }); } else q.limb(-4, y, 1.1, 28, -9, y - 1.5, 1.1, 38, copper, { id: 6, gloss: 1 });
  }
  const bar = on ? 5 : -9.4; q.limb(bar, -10, 1.5, on ? 30 : 39, bar, 10, 1.5, on ? 30 : 39, iron(hex('8a2f1e')), { id: 7, gloss: 0.8 });
  q.path([[13, -9, 1.2, 14], [19, -11, 1.2, 8], [25, -9, 1.2, 2]], black, { gloss: 0.6 });
  return q;
}

/** Boards and barricades, wanted on every map. */
export const pieces: Record<string, Clay> = {
  nailed0: nailed(0), nailed1: nailed(1), nailed2: nailed(2), nailedWide0: nailedWide(0), nailedWide1: nailedWide(1), nailedWide2: nailedWide(2), nailStub: nailStub(), tornPlank0: tornPlank(0), tornPlank1: tornPlank(1),
  frameSmashed: frameSmashed(), postSmashed: postSmashed(), gapTrestle: trestle(), barrier0: barrier(0), barrier1: barrier(1), barrier2: barrier(2),
};
/** The logging camp's defenses. */
export const camp: Record<string, Clay> = { bladeRun0: bladeRun(0), bladeRun1: bladeRun(1), sawGore: sawGore(), sawSwitch0: sawSwitch(0), sawSwitch1: sawSwitch(1), liveWire: liveWire(), fenceBox0: fenceBox(0), fenceBox1: fenceBox(1) };
/** The river landing's. */
export const landing: Record<string, Clay> = { poleDown: poleDown(), cableRun: cableRun(), cableEnd: cableEnd(), lineSwitch0: lineSwitch(0), lineSwitch1: lineSwitch(1) };
