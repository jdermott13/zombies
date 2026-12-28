// The river landing: docks, buildings and machinery on the water, seen from straight above.
import { Clay, Dice, dim, fbm, hex, mix, noise, smooth, type Fill, type Rgb } from './clay.ts';
import { pieces as barge, line, rivet, steel } from './barge.ts';
import { pieces as ashore } from './ashore.ts';
import { grain, iron } from './room.ts';
import { painted, write } from './station.ts';

const TAU = Math.PI * 2, RUST = hex('5e3a22'), DARK = hex('0b0908');
const black = iron(hex('2b2f31')), dull = iron(hex('3f4446'));
/** Timber that has stood in the wet for years: silver on top, green and black where water lies. */
const silvered = (seed: number, c: Rgb = hex('595246')): Fill => (x, y, t) => mix(grain(c, seed * 3 + 2)(x, y, t), dim(hex('23261c'), 0.7 + noise(x * 0.8, y * 0.8) * 0.5), smooth(0.48, 0.72, fbm(x * 0.07 + seed * 4, y * 0.16 + seed)) * 0.75);
/** Green weed along whatever the river wets. */
const weed = (q: Clay, d: Dice, n: number, x0: number, x1: number, y: number, out: number) => { for (let k = 0; k < n; k++) { const x = d.in(x0, x1), l = d.in(0.4, 1) * out; q.limb(x, y, 0.7, 2, x + d.in(-2, 2), y + l, 0.2, 0.4, dim(hex('414b2a'), d.in(0.5, 1.1))); } };

// --- the dock ---
/** A dock plank, thicker than a floorboard, bolted down and gone silver. */
function pier(seed: number) {
  const q = new Clay(74, 14), d = new Dice(1200 + seed);
  q.slab(0, 0, 35.6, 5.9, 0.6, 2, 1, silvered(seed), { id: 1, rough: 0.9, grain: 0.4, gloss: 0.12 });
  for (let k = 0; k < 4; k++) { const x = d.in(-34, 16), y = d.in(-4.4, 4.4); q.crease(x, y, x + d.in(8, 20), y + d.in(-0.6, 0.6), 0.45, -1.3, 1, hex('0f0d0a'), 0.85); }
  // A corner gone, or an end split and lifting.
  if (seed === 1) q.all((i, x, y) => { const e = x - 29 - y * 1.2 - noise(y * 1.4, 3) * 4; if (e > 0 && q.z[i] >= 0) { q.z[i] = 0.05; q.rgb.set(DARK, i * 3); q.gloss[i] = 0; } else if (e > -1.6 && q.z[i] >= 0) q.rgb.set(dim(hex('8a7552'), 0.8), i * 3); });
  for (const x of [-32, 32]) { if (seed === 1 && x > 0) continue; q.paint((px, py, c) => mix(c, hex('3a2114'), 0.7 * (1 - smooth(1, 4, Math.hypot((px - x) / 1.6, py)))), [x - 8, -6, x + 8, 6]); q.blob(x, 0, 1.7, 1.7, 2.2, 1.1, iron(hex('4a4a48')), { gloss: 0.6 }); }
  return q;
}
/** The timber along the edge of a dock, bolted through, chafed by lines. The water is toward -y. Repeats every 74. */
function dockEdge(seed: number) {
  const q = new Clay(78, 26), d = new Dice(1210 + seed);
  q.slab(0, 1, 38.6, 8, 0, 11, 1.8, silvered(seed + 5, hex('4d453a')), { id: 1, rough: 1.2, grain: 0.35 });
  for (let k = 0; k < 5; k++) { const x = d.in(-34, 12), y = d.in(-5, 6); q.crease(x, y, x + d.in(10, 26), y + d.in(-0.8, 0.8), 0.6, -1.8, 1, hex('0f0c09'), 0.85); }
  for (const x of [-24, 13]) { q.blob(x, 1, 3.4, 3.4, 10, 1.6, dull, { id: 2, gloss: 0.4 }); q.blob(x, 1, 1.7, 1.7, 11.4, 1.6, dull, { id: 2, gloss: 0.6 }); }
  const x = d.in(-10, 0); for (let k = 0; k < 3; k++) q.crease(x + k * 3, -7, x + k * 3 + 1, 4, 1, -1.6, 1, hex('7b6b4c'), 0.55);
  weed(q, d, 46, -37, 37, -6, -5.4);
  return q;
}
/** The head of a pile, banded with iron, a tide mark of weed round it. */
function pile(seed: number) {
  const q = new Clay(40, 40), d = new Dice(1220 + seed);
  for (let k = 0; k < 40; k++) { const a = d.in(0, TAU), r = d.in(15, 18.6); q.limb(Math.cos(a) * 12, Math.sin(a) * 12, 0.9, 3, Math.cos(a) * r, Math.sin(a) * r, 0.2, 0.4, dim(hex('3e4828'), d.in(0.5, 1.1))); }
  q.blob(0, 0, 14, 14, 4, 12, silvered(seed + 9, hex('4a3f31')), { id: 1, rough: 1.6 }); q.blob(0, 0, 12.8, 12.8, 14, 2, dull, { id: 2, gloss: 0.4 });
  q.all((i, x, y) => { const r = Math.hypot(x, y) / (11 + noise(Math.atan2(y, x) * 2 + 9, seed) * 0.8); if (r > 1) return; const ring = Math.sin(Math.hypot(x + 1, y - 0.6) * 2.6 + fbm(x * 0.3, y * 0.3) * 3); q.z[i] = 19 - r * r * 2 + (noise(x, y) - 0.5) * 1.4; q.rgb.set(dim(mix(hex('6a5d47'), hex('33291d'), 0.35 + 0.3 * ring + (fbm(x * 0.2 + seed, y * 0.2) - 0.5)), 0.8 + noise(x * 2, y * 2) * 0.2), i * 3); q.gloss[i] = 0.08; q.id[i] = 3; });
  for (let k = 0; k < 3; k++) { const a = d.in(0, TAU); q.crease(0, 0, Math.cos(a) * 10, Math.sin(a) * 10, 0.7, -3, 3, hex('0c0907'), 0.9); }
  if (seed) q.blob(d.in(-4, 4), d.in(-4, 4), 4.4, 2.6, 17.6, 1.4, dim(hex('b2ad9c'), 0.8), { id: 4, rough: 0.8 }, d.in(0, 3));
  return q;
}
/** An iron cleat for a mooring line. */
function cleat() { const q = new Clay(44, 18); q.slab(0, 0, 8, 5, 0, 4, 1.4, black, { gloss: 0.4 }); for (const s of [-1, 1]) q.limb(0, 0, 3.4, 6, s * 18, 0, 1.6, 8, dull, { id: 1, gloss: 0.5 }); line(q, [[-9, -5, 6], [-4, 2, 10], [5, -3, 10], [10, 5, 6], [-2, 4.4, 9], [-9, -2, 7]], 1.3, hex('756543')); return q; }
/** The turning ring a dock crane stands on: a riveted drum, a toothed track, grease. */
function craneRing() {
  const q = new Clay(100, 100), d = new Dice(1231);
  q.blob(0, 0, 44, 44, 0, 5, painted(101, hex('4a3a22')), { id: 1, rough: 0.6 });
  q.all((i, x, y) => { const r = Math.hypot(x, y), a = Math.atan2(y, x); if (r > 45) return;
    if (r > 36 + (Math.sin(a * 44) > 0 ? 0 : 3.4) && r < 44.6) { q.z[i] = 9; q.rgb.set(dim(mix(hex('3a3f41'), RUST, smooth(0.46, 0.62, fbm(x * 0.12, y * 0.12))), 0.75 + noise(x, y) * 0.3), i * 3); q.gloss[i] = 0.4; q.id[i] = 2; }
    else if (r < 32) { q.z[i] = 12 + (r < 28 ? 1.4 : 0); q.rgb.set(dim(mix(hex('44381f'), mix(RUST, DARK, 0.4), smooth(0.42, 0.62, fbm(x * 0.09 + 4, y * 0.09))), 0.75 + noise(x * 0.8, y * 0.8) * 0.3), i * 3); q.gloss[i] = 0.3; q.id[i] = 3; }
    else { q.z[i] = 4; q.rgb.set(dim(hex('15120e'), 0.9 + noise(x, y) * 0.4), i * 3); q.gloss[i] = 0.8; q.id[i] = 4; } });
  for (let k = 0; k < 24; k++) { const a = k * TAU / 24; rivet(q, Math.cos(a) * 30, Math.sin(a) * 30, 12, 1.2); }
  return q;
}
/** The crane's house, turning with its jib, which leaves toward +x. */
function craneHouse() {
  const q = new Clay(92, 66), d = new Dice(1241), ochre = (s: number) => painted(s, hex('6e5626'));
  // Iron ballast hung off the back, the winding drums, then the driver's cab to one side.
  for (let i = 0; i < 4; i++) q.slab(-38 + i * 5.4, 0, 2.5, 25 - (i % 2), 0, 27, 1.2, black, { id: 1 + (i & 1), gloss: 0.35 }); rivet(q, -30, 0, 27, 2);
  q.slab(2, 0, 28, 22, 0, 14, 1.6, ochre(111), { id: 3, gloss: 0.25 });
  for (const x of [-10, 6]) { q.limb(x, -14, 6.4, 13, x, 8, 6.4, 13, black, { id: 4, gloss: 0.4 }); for (let k = 0; k < 11; k++) q.limb(x - 5.4, -13 + k * 2, 0.95, 18, x + 5.4, -12.4 + k * 2, 0.95, 18, dull, { id: 5, gloss: 0.6 }); for (const y of [-15, 9]) q.slab(x, y, 8, 1.4, 12, 11, 0.6, ochre(113), { id: 6 }); }
  q.slab(25, 15, 14, 12, 4, 30, 1.6, ochre(117), { id: 7, gloss: 0.3 }); q.slab(23, 15, 12.6, 10.4, 33, 2.4, 2, (x, y, t) => dim(mix(hex('5d4a24'), RUST, smooth(0.44, 0.62, fbm(x * 0.1 + 9, y * 0.1))), 0.72 + noise(x, y) * 0.2 + t.dome * 0.2), { id: 8, gloss: 0.25 });
  q.slab(38, 15, 1.4, 10, 20, 11, 0.5, hex('1a2629'), { id: 9, gloss: 1 }); q.crease(37, 9, 39, 17, 0.4, -0.5, 9, hex('8a9a9a'), 0.8);
  // The heel of the jib, pinned between two cheeks.
  for (const y of [-13, 3]) q.slab(27, y - 1, 12, 2, 10, 15, 0.8, dull, { id: 10, gloss: 0.4 }); q.limb(33, -16, 2, 20, 33, 4, 2, 20, steel, { gloss: 0.6 });
  for (let k = 0; k < 5; k++) { const x = d.in(-6, 24), y = d.in(-20, 12); q.crease(x, y, x + d.in(4, 12), y + d.in(-3, 3), 0.6, -1, undefined, hex('241a10'), 0.6); }
  return q;
}
/** A bay of the crane's jib: two chords and their lacing. Repeats every 40 along, narrowing as the game asks. */
function jib() {
  const q = new Clay(44, 24), paint: Fill = (x, y, t) => dim(mix(hex('5f4a22'), RUST, smooth(0.42, 0.6, fbm(x * 0.2, y * 0.2 + 5))), 0.6 + t.dome * 0.5);
  for (const s of [-1, 1]) { q.limb(-22, s * 8.6, 1.7, 14, 22, s * 8.6, 1.7, 14, paint, { id: 1, gloss: 0.3 }); q.limb(-22, s * 6, 1.1, 5, 22, s * 6, 1.1, 5, (x, y, t) => dim(paint(x, y, t), 0.6), { id: 2 }); }
  for (const [a, b] of [[-20, 0], [0, 20]]) { q.limb(a, -8.6, 0.95, 13, b, 8.6, 0.95, 13, paint, { id: 3 }); q.limb(a, 8.6, 0.95, 11, b, -8.6, 0.95, 11, paint, { id: 3 }); } q.limb(-20, -8.6, 1.2, 14, -20, 8.6, 1.2, 14, paint, { id: 3 });
  q.limb(-22, 0, 0.6, 18, 22, 0, 0.6, 18, hex('171614'), { id: 4, gloss: 0.5 });
  return q;
}
/** The end of the jib: a sheave, and the hook swinging under it with its block. */
function jibHead() {
  const q = new Clay(52, 30);
  for (const s of [-1, 1]) q.limb(-22, s * 8, 1.7, 14, 6, s * 3, 1.7, 14, dim(hex('5f4a22'), 0.8), { id: 1 }); q.blob(6, 0, 7, 4, 10, 8, black, { id: 2, gloss: 0.5 }); q.blob(6, 0, 2.4, 2.4, 17, 2, steel, { gloss: 0.7 });
  q.slab(15, 1, 5, 4, 6, 7, 1.4, painted(121, hex('6e5626')), { id: 3 }); q.path([[18, 1, 2.2, 6], [23, 2.6, 2, 5], [22, 8, 1.8, 4], [16.6, 9, 1.2, 4], [14.6, 6, 0.6, 5]], steel, { id: 4, gloss: 0.6 });
  return q;
}
/** Freight as it was landed and never collected: 44 across, taller than a man. */
function freight(kind: number) {
  const q = new Clay(54, 54), d = new Dice(1260 + kind);
  if (kind === 0) {
    // A machine crate, skids under it, stencilled.
    for (let i = 0; i < 5; i++) q.slab(d.in(-0.4, 0.4), -17.4 + i * 8.7, 21.8, 4.1, 18, 20, 0.7, silvered(20 + i, hex('6a5636')), { id: 1, rough: 0.7 });
    for (const s of [-1, 1]) { q.slab(s * 18.6, 0, 3, 21.8, 36, 3.6, 0.7, silvered(27 + s, hex('5d4a2e')), { id: 2 }); for (let k = 0; k < 5; k++) rivet(q, s * 18.6, -17.4 + k * 8.7, 39.4, 0.9); }
    write(q, 'HARROW', 0, -4.4, 0.85, hex('17110d')); q.paint((x, y, c, _z, id) => id === 1 && Math.abs(y - 8) < 2.6 && Math.abs(x) < 9 && noise(Math.floor(x * 0.9) * 3, 5) > 0.45 ? mix(c, hex('17110d'), 0.7) : undefined);
  } else if (kind === 1) {
    // Under a tarpaulin, lashed.
    q.all((i, x, y) => { const m = Math.max(Math.abs(x), Math.abs(y)) + (Math.abs(x) + Math.abs(y)) * 0.12, e = 25.4 + Math.sin(Math.atan2(y, x) * 9) * 1.1; if (m > e) return; const k = smooth(e, e - 9, m), fold = Math.sin((x * 0.5 + y * 0.32) + fbm(x * 0.08, y * 0.08) * 9); q.z[i] = 8 + k * 29 + fold * 1.2 + (noise(x * 0.2, y * 0.2) - 0.5) * 3; q.rgb.set(dim(mix(hex('3b4236'), hex('2a2d29'), smooth(0.4, 0.65, fbm(x * 0.09 + 6, y * 0.09))), 0.74 + noise(x * 1.2, y * 1.2) * 0.22 + fold * 0.07), i * 3); q.gloss[i] = 0.35; q.id[i] = 1; });
    for (const o of [-9, 9]) { line(q, [[-25, o, 14], [-19, o, 38], [19, o + 1, 38], [25, o, 14]], 1.1, hex('6f6040')); line(q, [[o, -25, 14], [o, -19, 38.6], [o + 1, 19, 38.6], [o, 25, 14]], 1.1, hex('6f6040')); }
  } else if (kind === 2) {
    // Sacks, five to a layer, the top ones split.
    for (let l = 0; l < 3; l++) for (let i = 0; i < 6; i++) { const a = l % 2 ? Math.PI / 2 : 0, u = -11 + (i % 2) * 22, v = -14.4 + Math.floor(i / 2) * 14.4, x = l % 2 ? v : u, y = l % 2 ? u : v; if (l === 2 && i === 4) continue; q.slab(x + d.in(-1, 1), y + d.in(-1, 1), 11, 7.4, 8 + l * 9, 10, 6, (px, py, t) => dim(mix(hex('6b6048'), hex('41392a'), smooth(0.4, 0.7, fbm(px * 0.12 + i, py * 0.12 + l))), 0.55 + l * 0.12 + ((Math.floor(px * 2.4) + Math.floor(py * 2.4)) & 1) * 0.07 + t.dome * 0.2), { id: 1 + ((i + l) % 5), rough: 2, grain: 0.3 }, a + d.in(-0.12, 0.12)); }
    for (let k = 0; k < 60; k++) q.blob(-9 + d.in(-7, 7), 14 + d.in(-5, 5), 0.8, 0.5, 26, 1, dim(hex('9a8450'), d.in(0.5, 1)));
  } else {
    // Drums on end, chocked in a pallet.
    q.slab(0, 0, 22, 22, 0, 6, 1, silvered(31, hex('4a3c29')), { id: 9 });
    for (const [x, y, c] of [[-10.6, -10.6, '33443a'], [10.6, -10.6, '4b2a1c'], [-10.6, 10.6, '4b2a1c'], [10.6, 10.6, '2f3a40']] as const) { q.all((i, px, py) => { const r = Math.hypot(px - x, py - y); if (r > 10.6) return; q.z[i] = r > 9.2 ? 37 + Math.sin((r - 9.2) / 1.4 * Math.PI) * 1.6 : 35; q.rgb.set(dim(mix(hex(c), RUST, smooth(0.46, 0.62, fbm(px * 0.16 + x, py * 0.16))), 0.7 + noise(px, py) * 0.3), i * 3); q.gloss[i] = 0.35; q.id[i] = 1; }); q.blob(x + 4, y - 3, 1.7, 1.7, 35, 1.6, dull, { gloss: 0.6 }); }
  }
  return q;
}
/** A cargo net spread to dry and trodden into the boards. */
function net() {
  const q = new Clay(120, 100), d = new Dice(1281), at = (u: number, v: number) => { const x = (u - 4) * 12.6 + Math.sin(v * 1.3 + u) * 3.4, y = (v - 3.5) * 11.6 + Math.sin(u * 1.1 + v * 0.7) * 3.6; return [x, y, 1 + noise(u, v)] as const; };
  for (let u = 0; u < 9; u++) line(q, Array.from({ length: 8 }, (_, v) => at(u, v)), 0.85, hex('62553a')); for (let v = 0; v < 8; v++) line(q, Array.from({ length: 9 }, (_, u) => at(u, v)), 0.85, hex('6a5c3f'));
  for (let u = 0; u < 9; u++) for (let v = 0; v < 8; v++) { const [x, y] = at(u, v); q.blob(x, y, 1.6, 1.6, 1.6, 1, dim(hex('6f6040'), d.in(0.7, 1))); } for (const [u, v] of [[0, 0], [8, 0], [0, 7], [8, 7]]) { const [x, y] = at(u, v); q.all((i, px, py) => { const r = Math.hypot(px - x, py - y); if (r > 2.6 && r < 4.6) { q.z[i] = 3; q.rgb.set(dim(hex('4d5254'), 0.9), i * 3); q.gloss[i] = 0.6; } }); }
  return q;
}
/** A handrail on short posts: along a stair, or before a drop. Repeats every 40. */
function handrail() {
  const q = new Clay(44, 14);
  for (const x of [-16, 16]) { q.slab(x, 0, 2.6, 3.6, 0, 16, 0.8, silvered(41, hex('4f4433')), { id: 1 }); rivet(q, x, 2, 15.6, 0.7); }
  q.slab(0, 0, 21.6, 2.5, 15, 4, 1.2, silvered(43, hex('6b5c44')), { id: 2, rough: 0.5 }); q.crease(-15, 0.6, 9, 0.2, 0.35, -0.9, 2, hex('17110b'), 0.8);
  return q;
}
/** What a line is made fast to: a braced post with an iron saddle, the cable taken round it and clamped. */
function lineMast() {
  const q = new Clay(48, 44);
  for (const a of [2.5, 3.78]) q.limb(0, 0, 3, 24, Math.cos(a) * 20, Math.sin(a) * 20, 3, 1, silvered(47, hex('4d3f2c')), { id: 1 });
  q.blob(0, 0, 9, 9, 6, 34, silvered(48, hex('5a4a33')), { id: 2, rough: 1 }); q.slab(0, 0, 9.6, 9.6, 30, 7, 7, black, { id: 3, gloss: 0.4 });
  for (let k = 0; k < 3; k++) q.path(Array.from({ length: 17 }, (_, i) => { const a = i / 16 * TAU; return [Math.cos(a) * (8.4 - k * 0.4), Math.sin(a) * (8.4 - k * 0.4), 0.9, 33 + k * 1.9] as [number, number, number, number]; }), steel, { id: 4, gloss: 0.7 });
  q.blob(0, 0, 5, 5, 38, 2, iron(hex('7a2a1c')), { id: 5, gloss: 0.3 });
  return q;
}
/** A storm lantern on an iron foot, set down where someone meant to come back to it. */
function stormLamp() {
  const q = new Clay(26, 26);
  for (let k = 0; k < 3; k++) { const a = k * TAU / 3 + 0.4; q.limb(0, 0, 1.6, 3, Math.cos(a) * 9.4, Math.sin(a) * 9.4, 1.2, 0, black, { gloss: 0.4 }); }
  q.blob(0, 0, 6.4, 6.4, 4, 5, black, { id: 1, gloss: 0.5 }); q.blob(0, 0, 5, 5, 9, 6, (x, y) => mix([1, 0.86, 0.5], [1, 0.5, 0.14], smooth(1, 5, Math.hypot(x, y))), { id: 2, glow: 0.85, gloss: 0.6 });
  q.blob(0, 0, 3.2, 3.2, 15, 3, dull, { id: 3, gloss: 0.6 }); for (const s of [-1, 1]) q.limb(s * 5.6, 0, 0.7, 9, s * 2, 0, 0.7, 18, steel, { id: 4, gloss: 0.7 });
  return q;
}

/**
 * A flight of stairs, climbing to +x, built like the timber stair it is: thick stringers bolted to a post at each corner,
 * treads housed between them, a sill at the foot and a trimmer under the floor at the head. Seen from below it climbs into
 * the dark under that floor. Seen from above (`down`) it is a framed well in the boards that the steps drop away into.
 */
function flight(down: boolean) {
  const q = new Clay(118, 86), d = new Dice(down ? 1402 : 1401), oak = grain(hex('6b5438'), 31), old = grain(hex('4d3b29'), 33), HW = 46, HH = 27, n = 7, step = HW * 2 / n;
  /** Light left on a tread, from 0 at the end lost in the dark to 1 at the open end. */
  const lit = (x: number) => down ? smooth(-44, 34, x) : 1 - smooth(-14, 40, x), rise = (x: number) => (x + HW) / (HW * 2);
  if (down) for (const s of [-1, 1]) q.slab(-1, s * 35, 54, 5.4, 0, 2.6, 0.8, old, { id: 1, rough: 0.6 });
  q.slab(0, 0, HW + 2, HH + 1, 0, 0.6, 0.2, hex('040404'), { id: 2 });
  for (let i = 0; i < n; i++) {
    const x = -HW + (i + 0.5) * step, k = lit(x), z = down ? 1 + i * 0.5 : 3 + i * 3.1;
    // Each tread throws the back of the one below it into shadow.
    q.slab(x, 0, step / 2 - 0.3, HH, z - 1, 0.8, 0.3, (px, py, t) => dim(old(px, py, t), 0.1 + 0.3 * k), { id: 3 });
    q.slab(x + (down ? 1 : -1) * 0.4, d.in(-0.5, 0.5), step / 2 - 1.5, HH - 0.6, z, 2, 0.9, (px, py, t) => { const worn = Math.exp(-((py / 13) ** 2)) * 0.4, nose = (down ? px - x : x - px) > 2.6 ? 1.3 : 1; return dim(mix(oak(py, px * 1.4, t), hex('93805f'), worn), (0.05 + 0.95 * k) * nose * 0.95); }, { id: 4, rough: 0.5 });
    for (const s of [-1, 1]) q.blob(x, s * 22, 0.9, 0.9, z + 1.6, 0.7, dim(hex('6b6e6c'), 0.1 + 0.8 * k), { gloss: 0.5 });
  }
  // The stringers, climbing with the steps.
  for (const s of [-1, 1]) {
    q.slab(0, s * 30.5, HW + 4, 4.4, 0, 9, 1.2, (x, y, t) => dim(mix(old(x, y, t), oak(x, y, t), 0.5), down ? 0.95 : 1.05 - 0.5 * smooth(6, 46, x)), { id: 5, rough: 0.8 });
    for (let i = 0; i < n; i++) { const x = -HW + (i + 0.5) * step; rivet(q, x, s * 31.6, 8.8, 1.2); }
  }
  q.shape((x, _y, z, id) => id === 5 && !down ? z + 14 * rise(x) : z);
  if (!down) {
    // A sill trodden hollow, and iron plates holding the stringers to it.
    q.slab(-HW - 4, 0, 4.4, 34, 0, 4, 1.2, (x, y, t) => mix(old(y, x, t), hex('8a7757'), Math.exp(-((y / 13) ** 2)) * 0.5), { id: 6, rough: 0.6 });
    // The floor above, sawn off here: its edge beam, the ends of its boards, and brackets under it.
    q.slab(HW + 1, 0, 6, 37, 20, 14, 1, (x, y, t) => dim(oak(y, x, t), 0.75), { id: 7, rough: 0.8 });
    for (let y = -30; y <= 30; y += 12) q.slab(HW + 4.6, y, 6, 5.4, 32, 3, 0.8, (x, py, t) => dim(grain(hex('5b4732'), 40 + y)(x, py, t), 0.85), { id: 8, rough: 0.5 });
    for (const s of [-1, 1]) q.limb(HW - 20, s * 30.5, 2.6, 16, HW - 2, s * 30.5, 2.6, 30, old, { id: 9 });
  } else {
    // The trimmers round the well, worn pale where people step off.
    q.slab(HW + 4.6, 0, 5, 38, 0, 3.4, 1, (x, y, t) => mix(oak(y, x, t), hex('9a8765'), Math.exp(-((y / 14) ** 2)) * 0.55), { id: 6, rough: 0.5 }); q.slab(-HW - 4, 0, 5, 38, 0, 9, 1.2, (x, y, t) => dim(oak(y, x, t), 0.9), { id: 7, rough: 0.7 });
  }
  for (const u of [-1, 1]) for (const s of [-1, 1]) {
    const x = u * (HW + 1), y = s * 31, z = down ? 0 : u > 0 ? 20 : 0;
    q.slab(x, y, 6, 6, z, 18, 1.4, (px, py, t) => dim(oak(px, py, t), 0.9), { id: 10, rough: 0.6 }); q.slab(x, y, 7, 7, z + 15, 5, 2.4, (px, py, t) => dim(mix(oak(py, px, t), hex('9a8765'), 0.3 * t.dome), 0.95 + 0.25 * t.dome), { id: 11, rough: 0.6 });
    q.slab(x - u * 7, y, 2, 5.2, z + 6, 6, 0.6, steel, { id: 12, gloss: 0.6 });
  }
  return q;
}
export const pieces: Record<string, Clay> = {
  ...barge, ...ashore,
  pier0: pier(0), pier1: pier(1), pier2: pier(2), pier3: pier(3), dockEdge0: dockEdge(0), dockEdge1: dockEdge(1), pile0: pile(0), pile1: pile(1), cleat: cleat(),
  craneRing: craneRing(), craneHouse: craneHouse(), jib: jib(), jibHead: jibHead(), freight0: freight(0), freight1: freight(1), freight2: freight(2), freight3: freight(3), cargoNet: net(), stairUp: flight(false), stairDown: flight(true), handrail: handrail(), lineMast: lineMast(), stormLamp: stormLamp(),
};
