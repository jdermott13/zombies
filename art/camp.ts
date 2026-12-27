// The logging camp outdoors: trees, rocks, timber, machines and everything left standing about, seen from above.
import { clamp, Clay, Dice, dim, fbm, hex, mix, noise, smooth, type Fill, type Rgb } from './clay.ts';
import { bone, colony, leather, meat, shelf, threads, tube } from './figures.ts';
import { grain, iron, soak, wool } from './room.ts';

const TAU = Math.PI * 2;
const put = (q: Clay, i: number, z: number, c: Rgb, gloss = 0, id = 1) => { q.z[i] = z; q.rgb.set(c, i * 3); q.gloss[i] = gloss; q.id[i] = id; };
const steel: Fill = iron(hex('555b5e'));
const rusty: Fill = (x, y, t) => dim(mix(hex('6a4128'), hex('33302d'), smooth(0.4, 0.7, fbm(x * 0.3, y * 0.3 + 9))), 0.7 + fbm(x * 0.8, y * 0.8) * 0.3 + t.dome * 0.3);
const bark = (seed: number): Fill => (x, y, t) => { const v = noise(x * 0.22 + seed * 9, y * 1.1 + seed) * 0.6 + noise(x * 0.6, y * 2.4 + seed) * 0.4; return dim(mix(hex('241b13'), hex('5e4a36'), smooth(0.25, 0.8, v)), 0.8 + t.dome * 0.25); };
const moss = (q: Clay, seed: number, much: number, c = hex('3f4a22')) => q.all((i, x, y) => { if (q.z[i] < 0) return; const k = smooth(1 - much, 1 - much + 0.12, fbm(x * 0.13 + seed * 5, y * 0.13 + seed)); if (k > 0) { q.z[i] += k * 0.8 * noise(x * 2, y * 2); for (let e = 0; e < 3; e++) q.rgb[i * 3 + e] += (dim(c, 0.6 + noise(x * 1.7, y * 1.7) * 0.7)[e] - q.rgb[i * 3 + e]) * k * 0.85; } });
const rings = (cx: number, cy: number, tight = 3.2, c = hex('8c6c45')): Fill => (x, y) => { const r = Math.hypot(x - cx, y - cy) + (fbm(x * 0.3, y * 0.3) - 0.5) * 2; return dim(mix(c, dim(c, 0.62), 0.5 + 0.5 * Math.sin(r * tight)), 0.95); };

// --- growing things ---
/** One bough with its needles, drooping outward from the trunk. */
const bough = (q: Clay, d: Dice, x: number, y: number, a: number, l: number, z: number, c: Rgb) => {
  const bend = d.in(-0.25, 0.25), px = (t: number) => x + Math.cos(a + bend * t) * l * t, py = (t: number) => y + Math.sin(a + bend * t) * l * t, high = (t: number) => z + 3 * t - 7 * t * t;
  for (let k = 0; k < 4; k++) q.limb(px(k / 4), py(k / 4), 0.9 - k * 0.18, high(k / 4) - 0.6, px((k + 1) / 4), py((k + 1) / 4), 0.7 - k * 0.18, high((k + 1) / 4) - 0.6, hex('33271a'));
  const n = Math.round(l * 1.5);
  for (let k = 1; k <= n; k++) { const t = k / n, w = (l * 0.2) * Math.sin(Math.PI * Math.min(1, 0.3 + t * 0.7)) + 1.5; for (const s of [-1, 1]) { const b = a + bend * t + s * d.in(0.6, 1.1), r = w * d.in(0.6, 1.25); q.limb(px(t), py(t), 0.5, high(t), px(t) + Math.cos(b) * r, py(t) + Math.sin(b) * r, 0.24, high(t) - r * 0.35, dim(mix(c, hex('6a6a34'), d.next() < 0.06 ? 0.7 : 0), d.in(0.55, 1.05) + t * 0.35)); } }
};
export function pine(seed: number) {
  const q = new Clay(72, 72), d = new Dice(200 + seed), c = [hex('243320'), hex('2d3820'), hex('28301f')][seed % 3];
  for (const [n, l, z] of [[17, 32, 2], [15, 26, 9], [12, 19, 16], [9, 12, 23]] as const) { const o = d.in(0, TAU); for (let i = 0; i < n; i++) bough(q, d, 0, 0, o + i * TAU / n + d.in(-0.2, 0.2), l * d.in(0.62, 1.08), z, dim(c, 0.5 + z * 0.024)); }
  q.limb(0, 0, 1, 25, 0.4, 0, 0.4, 30, hex('3b4a30'));
  return q;
}
/** A dead pine: grey wood, snapped boughs, and shelves climbing it. */
export function snag() {
  const q = new Clay(64, 64), d = new Dice(211), grey: Fill = (x, y, t) => dim(mix(hex('5d574b'), hex('38322a'), noise(x * 0.9, y * 0.9)), 0.75 + t.dome * 0.4);
  for (let i = 0; i < 13; i++) { const a = i * 2.4 + d.in(-0.2, 0.2), l = d.in(12, 28), z = 6 + i * 1.3, b = a + d.in(-0.4, 0.4), mx = Math.cos(a) * l * 0.55, my = Math.sin(a) * l * 0.55; q.path([[0, 0, 1.7, z], [mx, my, 1.1, z + 1], [mx + Math.cos(b) * l * 0.45, my + Math.sin(b) * l * 0.45, 0.35, z - 2]], grey); for (let k = 0; k < 3; k++) { const e = b + d.in(-1, 1), r = d.in(4, 8); q.limb(mx, my, 0.7, z + 0.8, mx + Math.cos(e) * r, my + Math.sin(e) * r, 0.2, z - 1.5, grey); } }
  q.blob(0, 0, 8, 8, 6, 20, grey, { rough: 1.5 }); q.blob(0, 0, 4, 4, 24, 3, rings(0, 0, 4, hex('6d6047')), { id: 2 });
  colony(q, [[5, 5, 3.6], [-6, 4, 3], [2, -7, 3.2]], 16, d);
  return q;
}
/** An old giant: only the foot of its trunk fits in view. */
export function giant() {
  const q = new Clay(124, 124), d = new Dice(221), roots = Array.from({ length: 7 }, (_, i) => ({ a: i * TAU / 7 + d.in(-0.3, 0.3), l: d.in(47, 60), w: d.in(6, 10) }));
  for (const r of roots) { const b = r.a + d.in(-0.35, 0.35); tube(q, [[Math.cos(r.a) * 30, Math.sin(r.a) * 30, r.w + 6, 1], [Math.cos(r.a) * 41, Math.sin(r.a) * 41, r.w, 0], [Math.cos(b) * r.l, Math.sin(b) * r.l, r.w * 0.45, 0]], (x, y, t) => dim(bark(3)(x, y, t), 0.72), { id: 1, rough: 1.4 }); }
  q.all((i, x, y) => {
    const a = Math.atan2(y, x), r = Math.hypot(x, y), wob = 38 + 4 * Math.sin(a * 5 + 1) + 2.4 * Math.sin(a * 11), k = r / wob; if (k > 1) return;
    // Deep plated bark, splitting and joining as it climbs. The middle is lost overhead, out of any light.
    const b = a + (noise(x * 0.09 + 7, y * 0.09) - 0.5) * 0.7, u = Math.cos(b) * 19, v = Math.sin(b) * 19, rib = noise(u + 40, v + 40) * 0.6 + noise(u * 2.3 + 9, v * 2.3) * 0.4, plate = noise(b * 9 + 60, r * 0.24 + noise(b * 4 + 30, 2) * 6), seam = smooth(0.34, 0.56, rib) * (0.55 + 0.45 * smooth(0.06, 0.2, Math.abs(plate - 0.5) * 2));
    const z = 10 + (1 - k ** 2.4) * 44 + seam * 2.2 + (noise(x * 0.9, y * 0.9) - 0.5) * 1.6;
    if (z < q.z[i]) return;
    put(q, i, z, dim(mix(hex('17110c'), mix(hex('5c4531'), hex('6d5c49'), noise(u * 1.3, v * 1.3 + r * 0.1)), seam), 0.5 + 0.5 * smooth(0.1, 0.95, k) + 0.12 * (noise(x * 0.12, y * 0.12) - 0.5)));
  });
  moss(q, 4, 0.3, hex('363a20'));
  colony(q, [[33, 16, 7], [29, 22, 5], [-34, -10, 6]], 18, d);
  return q;
}
export function fern(seed: number) {
  const q = new Clay(40, 40), d = new Dice(230 + seed), c = [hex('33441f'), hex('4a4a22'), hex('2c3d24')][seed % 3];
  for (let i = 0; i < 13 - seed; i++) {
    const a = i * TAU / (13 - seed) + d.in(-0.25, 0.25), l = d.in(12, 18), bend = d.in(-0.5, 0.5);
    for (let k = 0; k < 11; k++) { const t = k / 11, x = Math.cos(a + bend * t) * l * t, y = Math.sin(a + bend * t) * l * t, z = 2 + 12 * t - 11 * t * t, w = l * 0.23 * Math.sin(Math.PI * (0.18 + t * 0.8)); for (const s of [-1, 1]) q.limb(x, y, 0.55, z, x + Math.cos(a + bend * t + s * 1.15) * w, y + Math.sin(a + bend * t + s * 1.15) * w, 0.25, z - 1.2, dim(c, d.in(0.65, 1.1) + t * 0.3)); q.blob(x, y, 0.4, 0.4, z, 0.6, hex('6b6a3a')); }
  }
  return q;
}
/** A thicket of bramble and saplings. */
export function bush(seed: number) {
  const q = new Clay(48, 40), d = new Dice(240 + seed), c = [hex('2f3b20'), hex('3d3f22'), hex('28352a')][seed % 3];
  for (let i = 0; i < 16; i++) { const a = d.in(0, TAU), r = d.in(5, 20), b = a + d.in(-1, 1); q.path([[Math.cos(a) * 3, Math.sin(a) * 3, 0.8, 3], [Math.cos(a) * r * 0.6, Math.sin(a) * r * 0.5, 0.6, d.in(8, 13)], [Math.cos(b) * r, Math.sin(b) * r * 0.8, 0.25, 2]], hex('4b3526')); }
  for (let i = 0; i < 230; i++) { const a = d.in(0, TAU), r = Math.sqrt(d.next()), x = Math.cos(a) * r * 20, y = Math.sin(a) * r * 16.5, z = 15 * (1 - r * r * 0.8) + d.in(-3, 2), b = d.in(0, TAU); q.blob(x, y, d.in(1.4, 2.6), d.in(0.8, 1.4), Math.max(0.5, z), 1.1, dim(mix(c, hex('6a4a24'), d.next() < 0.1 ? 0.8 : 0), d.in(0.55, 0.95) + z * 0.025), { gloss: 0.1 }, b); }
  if (seed === 1) for (let i = 0; i < 12; i++) q.blob(d.in(-14, 14), d.in(-11, 11), 0.9, 0.9, 14, 1, hex('4c1717'), { gloss: 0.8 });
  return q;
}
/** Bramble grown shut: a dark bank bound up in thorned canes, longer than it is deep. It only ever grows where nobody can walk. */
export function bramble(seed: number) {
  const q = new Clay(84, 60), d = new Dice(610 + seed), leaf = [hex('1b2619'), hex('22281a'), hex('18221c')][seed % 3];
  for (let i = 0; i < 420; i++) { const a = d.in(0, TAU), r = Math.sqrt(d.next()), x = Math.cos(a) * r * 33, y = Math.sin(a) * r * 18, z = 16 * (1 - r * r * 0.75) + d.in(-3, 2); q.blob(x, y, d.in(1.6, 2.9), d.in(1, 1.7), Math.max(0.5, z), 1.2, dim(mix(leaf, hex('4a3320'), d.next() < 0.14 ? 0.8 : 0), d.in(0.45, 0.85) + z * 0.022), { gloss: 0.15 }, d.in(0, TAU)); }
  for (let i = 0; i < 22; i++) {
    // Canes spring from the bank, arch along or across it, and dive back in. A few whip out over the open ground.
    const wild = i % 5 === 0, x = d.in(-26, 26), y = d.in(-11, 11), a = wild ? d.in(0, TAU) : (d.next() < 0.5 ? Math.PI : 0) + d.in(-0.75, 0.75), l = wild ? d.in(16, 23) : d.in(20, 40), bow = d.in(-0.9, 0.9), top = d.in(17, 25), n = Math.round(l / 3.4);
    const c = mix(hex('75624f'), hex('4e3d33'), d.next()), pts: [number, number, number, number][] = [];
    let u = x - Math.cos(a) * l * 0.5, v = y - Math.sin(a) * l * 0.5;
    if (wild) { u = x; v = y; }
    for (let k = 0; k <= n; k++) { const t = k / n, g = a + bow * (t - 0.5) * 2; pts.push([clamp(u, -40, 40), clamp(v, -28, 28), 1.3 - t * 0.7, 4 + (top - 4) * Math.sin(Math.PI * (0.12 + t * 0.8))]); u += Math.cos(g) * l / n; v += Math.sin(g) * l / n; }
    q.path(pts, (_x, _y, t) => dim(c, 0.55 + t.dome * 0.55), { id: 2, gloss: 0.2 });
    for (let k = 1; k < n; k++) { const [px, py, , z] = pts[k], g = Math.atan2(pts[k + 1][1] - py, pts[k + 1][0] - px) + (k % 2 ? 1.15 : -1.15); q.limb(px, py, 0.6, z, px + Math.cos(g) * 3.2, py + Math.sin(g) * 3.2, 0.12, z + 1, hex('a08c70'), { id: 2, gloss: 0.3 }); }
  }
  return q;
}
export function grass(seed: number) {
  const q = new Clay(34, 28), d = new Dice(250 + seed), c = [hex('5a5430'), hex('454c28')][seed % 2];
  for (let i = 0; i < 80; i++) { const x = d.in(-10, 10), y = d.in(-7, 7), a = d.in(0, TAU), l = d.in(3, 7); q.limb(x, y, 0.5, 1.5, x + Math.cos(a) * l, y + Math.sin(a) * l, 0.15, d.in(3, 6), dim(c, d.in(0.5, 1.15))); }
  return q;
}
/** Leaves and needles blown into a drift. */
export function leaves(seed: number) {
  const q = new Clay(48, 38), d = new Dice(260 + seed), cs = [hex('4a3118'), hex('5c4420'), hex('38281a'), hex('4d4a26')];
  for (let i = 0; i < 90; i++) { const a = d.in(0, TAU), r = Math.sqrt(d.next()), x = Math.cos(a) * r * 21, y = Math.sin(a) * r * 16, b = d.in(0, 3); if (i % 3) q.limb(x, y, 0.3, 0.4, x + Math.cos(b) * 3.4, y + Math.sin(b) * 3.4, 0.22, 0.6, dim(hex('6a4c28'), d.in(0.6, 1.1))); else { q.blob(x, y, d.in(1.3, 2.2), d.in(0.8, 1.3), 0.4, 0.8, dim(cs[i % 4], d.in(0.7, 1.15)), { gloss: 0.15 }, b); q.crease(x - Math.cos(b) * 1.5, y - Math.sin(b) * 1.5, x + Math.cos(b) * 1.5, y + Math.sin(b) * 1.5, 0.25, -0.3); } }
  return q;
}
export function twigs(seed: number) {
  const q = new Clay(56, 36), d = new Dice(270 + seed);
  for (let i = 0; i < 4 + seed * 2; i++) { const x = d.in(-14, 14), y = d.in(-10, 10), a = d.in(0, TAU), l = d.in(6, 11), r = d.in(0.6, 1.2); q.path([[x - Math.cos(a) * l, y - Math.sin(a) * l * 0.7, r, 0.5], [x, y, r * 0.9, 1], [x + Math.cos(a + 0.3) * l, y + Math.sin(a + 0.3) * l * 0.7, r * 0.35, 0.5]], bark(seed + i)); q.limb(x, y, r * 0.6, 1, x + Math.cos(a + 1) * l * 0.5, y + Math.sin(a + 1) * l * 0.5, 0.25, 0.6, bark(i)); }
  if (seed) bough(q, d, -16, 2, 0.1, 30, 4, hex('38401f'));
  return q;
}
export function shrooms() {
  const q = new Clay(26, 24), d = new Dice(281);
  for (let i = 0; i < 11; i++) { const x = d.in(-8, 8), y = d.in(-7, 7), r = d.in(1.4, 3.4); q.blob(x, y, r, r * 0.92, 2, r * 0.8, (px, py, t) => dim(mix(hex('7c5a2a'), hex('b99a5a'), smooth(0.3, 1, 1 - t.dome) * 0.7), 0.8 + noise(px * 2, py * 2) * 0.3), { gloss: 0.45, id: 1 }); q.blob(x, y, r * 0.3, r * 0.3, 2 + r * 0.75, 0.4, hex('5b3c1c'), { gloss: 0.4 }); }
  return q;
}
export function pebbles() {
  const q = new Clay(36, 28), d = new Dice(291);
  for (let i = 0; i < 22; i++) { const r = d.in(0.8, 2.8); q.blob(d.in(-14, 14), d.in(-10, 10), r, r * d.in(0.6, 0.95), 0, r * 0.7, (x, y, t) => dim(mix(hex('5a5852'), hex('46413a'), d.next() * 0.2 + noise(x, y) * 0.5), 0.7 + t.dome * 0.35), { rough: 0.4 }, d.in(0, 3)); }
  return q;
}
/** Broken stone: flat faces meeting at edges, split and grown over. */
export function rock(seed: number) {
  const q = new Clay(66, 62), d = new Dice(300 + seed), sides = Array.from({ length: 12 }, (_, i) => { const a = i * TAU / 12 + d.in(-0.2, 0.2), steep = i % 3 ? d.in(1.6, 3) : d.in(0.5, 0.9); return { x: Math.cos(a) * steep, y: Math.sin(a) * steep, c: (i % 3 ? d.in(25, 29) : d.in(24, 36)) * steep + (i % 3 ? 0 : 10) }; }), top = d.in(26, 31), lx = d.in(-0.2, 0.2), ly = d.in(-0.2, 0.2);
  q.all((i, x, y) => {
    let z = top + x * lx + y * ly, face = 0;
    const wx = x + (noise(x * 0.16 + seed * 9, y * 0.16) - 0.5) * 7, wy = y + (noise(x * 0.16, y * 0.16 + seed * 9 + 40) - 0.5) * 7;
    sides.forEach((s, k) => { const h = s.c - wx * s.x - wy * s.y; if (h < z) { z = h; face = k + 1; } });
    if (z < 0) return;
    const rough = fbm(x * 0.5 + seed * 7, y * 0.5), vein = Math.abs(Math.sin(x * 0.25 + y * 0.4 + fbm(x * 0.12, y * 0.12 + seed) * 8));
    put(q, i, z + (rough - 0.5) * 2.6, dim(mix(hex('5b5a55'), hex('3d3c3a'), rough), 0.8 + (face * 37 % 5) * 0.05 - (vein < 0.06 ? 0.3 : 0)));
  });
  for (let i = 0; i < 4; i++) { const a = d.in(0, TAU); q.crease(Math.cos(a) * 4, Math.sin(a) * 4, Math.cos(a + 0.4) * 26, Math.sin(a + 0.4) * 24, 0.8, -3, 1, hex('17171a'), 0.8); }
  moss(q, seed + 2, 0.42); q.paint((x, y, c) => fbm(x * 0.5 + 30, y * 0.5 + seed) > 0.64 ? mix(c, hex('7d7a60'), 0.5) : undefined);
  return q;
}
export function stump() {
  const q = new Clay(60, 60), d = new Dice(321);
  for (let i = 0; i < 7; i++) { const a = i * 0.9 + d.in(-0.2, 0.2), l = d.in(23, 29); q.path([[Math.cos(a) * 14, Math.sin(a) * 14, 5.5, 2], [Math.cos(a + 0.15) * l, Math.sin(a + 0.15) * l, 1.4, 0]], bark(5), { id: 1, rough: 1.2 }); }
  q.blob(0, 0, 20.5, 19.5, 2, 9, bark(6), { id: 1, rough: 2 });
  q.all((i, x, y) => { const a = Math.atan2(y, x), r = Math.hypot(x, y * 1.04) / (16.6 + 1.6 * Math.sin(a * 3 + 1) + noise(a * 3, 4)); if (r > 1) return; const step = y > 2 + Math.sin(x * 0.3) ? 0 : 2.2; put(q, i, 13 + step + noise(x * 2, y * 2) * 0.5, dim(rings(1, -1, 2.7)(x, y, { along: 0, across: 0, dome: 0 }), 0.62 + noise(x * 3, y * 0.6) * 0.35 - (r > 0.93 ? 0.25 : 0)), 0.08, 2); });
  // The hinge of splinters where it tore as it fell, and cracks drying outward.
  for (let i = 0; i < 26; i++) { const x = d.in(-13, 13); q.limb(x, 1.6 + Math.sin(x * 0.3), 0.7, 14, x + d.in(-0.8, 0.8), 1 + d.in(-1, 2), 0.15, d.in(17, 21), dim(hex('9b7a4c'), d.in(0.6, 1.1)), { id: 3 }); }
  for (let i = 0; i < 6; i++) { const a = d.in(0, TAU); q.crease(0, -1, Math.cos(a) * 15, Math.sin(a) * 15, 0.5, -1.6, 2, hex('1c130c'), 0.8); }
  colony(q, [[16, 9, 3.8], [12, 14, 3]], 5, d); moss(q, 9, 0.32);
  return q;
}
/** A length of trunk with its bark on, for logs, drifts and fallen trees. Repeats end to end. */
export function trunk(seed: number) {
  const q = new Clay(76, 24), d = new Dice(330 + seed);
  q.limb(-38, 0, 10, 0, 38, 0, 10, 0, bark(seed + 11), { id: 1 });
  q.all((i, x, y) => { if (q.z[i] < 0) return; const v = Math.abs(noise(x * 0.16 + seed * 3, y * 0.75 + seed) - 0.5), w = Math.abs(noise(x * 0.4 + seed * 8, y * 0.5) - 0.5); q.z[i] += Math.min(v, w * 1.4) * 9 - 1; if (Math.min(v, w * 1.4) < 0.035) for (let e = 0; e < 3; e++) q.rgb[i * 3 + e] *= 0.45; });
  // Bare wood where the bark has sloughed off, and knots of cut boughs.
  q.all((i, x, y) => { if (q.z[i] < 0) return; const b = fbm(x * 0.06 + seed * 6, y * 0.18 + 5); if (b > 0.6) { q.z[i] -= 1.2; q.rgb.set(dim(grain(hex('6d5539'), seed)(x, y, { along: 0, across: 0, dome: 0.5 }), 0.95), i * 3); } });
  for (let i = 0; i < 3; i++) { const x = d.in(-32, 32), y = d.in(-5, 5); q.blob(x, y, 2.6, 2.2, 9, 2, bark(2), { id: 2 }); q.blob(x, y, 1.6, 1.4, 11, 0.4, rings(x, y, 5), { id: 2 }); }
  moss(q, seed + 14, 0.36);
  return q;
}
/** Squared or split timber, for beams that held a roof up. */
export function beam() {
  const q = new Clay(76, 24), d = new Dice(341);
  q.slab(0, 0, 38, 9.4, 0, 10, 1.6, grain(hex('5a4128'), 17), { id: 1, rough: 0.7 });
  for (let i = 0; i < 6; i++) { const x = d.in(-34, 10), y = d.in(-7, 7); q.crease(x, y, x + d.in(12, 26), y + d.in(-1, 1), 0.5, -1.6, 1, hex('17100a'), 0.8); }
  for (const x of [-26, 26]) for (const y of [-4, 4]) q.blob(x, y, 1.3, 1.3, 10, 1.2, rusty, { gloss: 0.5 });
  q.paint((x, y, c) => mix(c, hex('15110d'), smooth(0.5, 0.75, fbm(x * 0.1 + 8, y * 0.2)) * 0.8));
  return q;
}
/** Splintered end of a snapped trunk, pointing +x. */
export function splinter() {
  const q = new Clay(34, 26), d = new Dice(351);
  q.limb(-16, 0, 10, 0, -6, 0, 9.6, 0, bark(9), { id: 1, rough: 1 });
  for (let i = 0; i < 46; i++) { const y = d.in(-8.6, 8.6), z = 9 * Math.sqrt(1 - (y / 9.6) ** 2); q.limb(-7, y, 1.2, z * 0.8, d.in(-2, 14 - Math.abs(y) * 0.6), y + d.in(-1, 1), 0.2, z * 0.7 + d.in(-1, 1), dim(hex('96744a'), d.in(0.5, 1.1)), { id: 2 }); }
  return q;
}
/** A living bough torn off, stump of it at -x. */
export function branch(seed: number) { const q = new Clay(64, 40), d = new Dice(360 + seed); q.path([[-30, 0, 2.4, 2], [-10, seed ? 1 : -1, 1.6, 4], [8, 0, 0.8, 5]], bark(seed)); for (const [x, a, l] of [[-18, 0.7, 20], [-12, -0.8, 21], [-2, 0.5, 23], [0, -0.45, 24], [2, 0.03, 28]] as const) bough(q, d, x, 0, a, l, 7, hex('2b3a22')); return q; }

// --- stone, iron and timber ---
export function masonry() {
  const q = new Clay(72, 72), d = new Dice(371);
  q.slab(0, 0, 32, 32, 0, 14, 2, hex('24231f'), { id: 1 });
  for (let r = 0, y = -28; y < 30; r++, y += 9.4) for (let x = -33 + (r % 2) * 7; x < 33; ) { const w = d.in(9, 17), a = Math.max(-31.5, x), b = Math.min(31.5, x + w - 1.2); if (b - a > 3) { const c = mix(hex('5a5750'), hex('46443f'), d.next()); q.slab((a + b) / 2, y, (b - a) / 2, 4.2, 13, d.in(2.5, 5), 1.6, (px, py) => dim(c, 0.65 + fbm(px * 0.4, py * 0.4) * 0.6), { id: 2, rough: 1.6 }); } x += w; }
  moss(q, 5, 0.42);
  return q;
}
export function concrete() {
  const q = new Clay(90, 26);
  q.slab(0, 0, 41, 9.6, 0, 10, 5, (x, y) => dim(hex('6b6a63'), 0.6 + fbm(x * 0.3, y * 0.3) * 0.55), { id: 1, rough: 1 }); q.slab(0, 0, 40, 4, 9, 7, 2, (x, y) => dim(Math.sin(x * 0.4 + y * 0.4) > 0 ? hex('7a5f24') : hex('2a2926'), 0.6 + fbm(x * 0.5, y * 0.5) * 0.5), { id: 2, rough: 0.8 });
  q.paint((x, y, c) => fbm(x * 0.4 + 9, y * 0.4) > 0.56 ? mix(c, hex('5a5852'), 0.85) : undefined);
  q.crease(-14, -9, -9, 9, 0.7, -2.4, undefined, hex('1c1b19'), 0.8); for (const x of [-26, 26]) q.path([[x - 3, 0, 0.9, 16], [x, 0, 0.9, 19], [x + 3, 0, 0.9, 16]], rusty, { gloss: 0.4 });
  soak(q, 24, 7, 7, 0.8, 4);
  return q;
}
/** One bay of chain-link between two posts, barbed along the top. */
export function mesh() {
  const q = new Clay(44, 18), d = new Dice(381);
  for (let k = 0; k < 14; k++) { const x = -19 + k * 2.8; q.limb(x, -1.4, 0.35, 8, x + 2.8, 1.4, 0.35, 12, steel, { gloss: 0.6 }); q.limb(x, 1.4, 0.35, 8, x + 2.8, -1.4, 0.35, 12, steel, { gloss: 0.6 }); }
  q.limb(-20, 0, 0.9, 17, 20, 0, 0.9, 17, rusty, { gloss: 0.5 });
  for (const s of [-1, 1]) for (let k = 0; k < 8; k++) { const x = -20 + k * 5, y = s * (3.6 + Math.sin(k * 1.9) * 0.6); q.limb(x, y, 0.3, 19, x + 5, s * (3.6 + Math.sin((k + 1) * 1.9) * 0.6), 0.3, 19, rusty, { gloss: 0.5 }); if (k) for (const a of [0.7, 2.4]) q.limb(x - Math.cos(a), y - Math.sin(a), 0.3, 19.4, x + Math.cos(a), y + Math.sin(a), 0.2, 19.8, steel, { gloss: 0.7 }); }
  for (const x of [-20, 20]) { q.limb(x, -4, 0.8, 18, x, 4, 0.8, 18, rusty, { gloss: 0.4 }); q.blob(x, 0, 2.2, 2.2, 14, 7, rusty, { gloss: 0.5 }); }
  for (let i = 0; i < 26; i++) { const x = d.in(-19, 19), a = d.in(0, TAU); q.limb(x, 0, 0.4, 0.5, x + Math.cos(a) * 4, Math.sin(a) * 5, 0.15, 3, dim(hex('4e4b2a'), d.in(0.6, 1.1))); }
  return q;
}
export function gate() {
  const q = new Clay(124, 30);
  for (const y of [-4, 4]) q.limb(-56, y, 1.5, 18, 56, y, 1.5, 18, rusty, { gloss: 0.5 }); q.limb(-56, -4, 1.2, 17, -2, 4, 1.2, 17, rusty, { gloss: 0.5 }); q.limb(56, -4, 1.2, 17, 2, 4, 1.2, 17, rusty, { gloss: 0.5 });
  for (let x = -54; x <= 54; x += 6) q.limb(x, -5.4, 0.9, 19, x, 5.4, 0.9, 19, steel, { gloss: 0.6 });
  for (const x of [-57, 57]) q.blob(x, 0, 4.4, 4.4, 8, 14, rusty, { gloss: 0.4 });
  for (let i = 0; i < 9; i++) { const a = i * TAU / 9; q.blob(Math.cos(a) * 5.4, Math.sin(a) * 6.6, 1.9, 1.2, 21, 1.4, steel, { gloss: 0.9 }, a + 1.57); }
  q.slab(0, 7.4, 3.6, 3, 20, 5, 1, iron(hex('8a7034')), { gloss: 0.9 }); q.blob(0, 8, 0.7, 1, 25, 0.2, hex('0b0a08'));
  return q;
}
export function barrel() {
  const q = new Clay(30, 30), d = new Dice(391);
  q.blob(0, 0, 11, 11, 6, 9, rusty, { id: 1, gloss: 0.4 }); q.all((i, x, y) => { const r = Math.hypot(x, y); if (r > 11) return; const c = dim(mix(hex('3a4a44'), hex('5d3820'), smooth(0.45, 0.62, fbm(x * 0.3 + 4, y * 0.3))), 0.75 + noise(x, y) * 0.3); put(q, i, r > 9.4 ? 22 + Math.sin((r - 9.4) / 1.6 * Math.PI) * 1.8 : 20 + (Math.abs(r - 5) < 0.5 ? 0.7 : 0), c, 0.45); });
  q.blob(5, -4, 1.7, 1.7, 20, 1.6, steel, { gloss: 0.8 }); q.blob(5, -4, 0.9, 0.9, 21.6, 0.2, hex('080807')); q.blob(-5.4, 3.6, 1, 1, 20, 1, steel, { gloss: 0.8 });
  for (let i = 0; i < 3; i++) { const x = d.in(-6, 4), y = d.in(-6, 6); q.crease(x, y, x + d.in(2, 6), y + d.in(-2, 2), 0.5, -0.8, 1); }
  return q;
}
export function crate() {
  const q = new Clay(42, 42), d = new Dice(401);
  for (let i = 0; i < 5; i++) q.slab(d.in(-0.4, 0.4), -13.4 + i * 6.7, 16.8, 3.1, 10, 11, 0.6, grain(mix(hex('6d5230'), hex('56401f'), d.next()), 61 + i), { id: 1, rough: 0.5 });
  for (const s of [-1, 1]) { q.slab(s * 14.2, 0, 2.7, 17, 20, 3, 0.6, grain(hex('634825'), 70 + s, 1), { id: 2 }); for (const y of [-14, -7, 0, 7, 14]) q.blob(s * 14.2, y, 0.8, 0.8, 23, 0.7, rusty, { gloss: 0.6 }); }
  q.limb(-13, -12, 2, 21, 13, 12, 2, 21, grain(hex('634825'), 75), { id: 2, round: 0.4 });
  // Stencilled long ago.
  q.paint((x, y, c, _z, id) => id === 1 && x > -9 && x < 9 && Math.abs(y - 6) < 2.6 && noise(Math.floor(x * 0.8) * 3.1, 2) > 0.4 && noise(x * 2, y * 2) > 0.3 ? mix(c, hex('1c1712'), 0.75) : undefined);
  return q;
}
/** Split firewood stacked end up, seen from the top row. */
export function woodpile() {
  const q = new Clay(68, 36), d = new Dice(411);
  q.slab(0, 0, 30, 13, 0, 12, 2, hex('1a130d'));
  for (let y = 0; y < 2; y++) for (let x = -28; x < 28; x += 4.6) { const r = d.in(2.2, 3), py = -6.6 + y * 13.2 + d.in(-1, 1); q.limb(x + 2, py - 5.6, r, 13 + d.in(0, 2.5), x + 2 + d.in(-0.6, 0.6), py + 5.6, r * d.in(0.85, 1), 13 + d.in(0, 2.5), d.next() < 0.45 ? bark(Math.floor(x)) : (px, py2, t) => grain(hex('80623a'), Math.floor(x))(py2, px, t), { id: 1, round: 0.8, rough: 0.6 }); }
  for (let i = 0; i < 7; i++) { const a = d.in(-0.6, 0.6), x = d.in(-22, 22), y = d.in(-7, 7); q.limb(x - Math.cos(a) * 6, y - Math.sin(a) * 6, 2.5, 17, x + Math.cos(a) * 6, y + Math.sin(a) * 6, 2.2, 17, grain(hex('8b6b40'), i), { id: 2 }); }
  moss(q, 3, 0.25);
  return q;
}
/** A steam donkey: boiler, drum of cable, pistons. The game's all-purpose machine. */
export function engine() {
  const q = new Clay(86, 54), d = new Dice(421);
  for (const y of [-19, 19]) q.limb(-37, y, 3.2, 1, 37, y, 3.2, 1, bark(4), { id: 1 }); q.slab(0, 0, 34, 17, 1, 4, 1, grain(hex('3d2c1b'), 9), { id: 1 });
  q.blob(-20, 0, 13, 13, 8, 22, rusty, { id: 2, gloss: 0.45 }); for (let i = 0; i < 12; i++) { const a = i * TAU / 12; q.blob(-20 + Math.cos(a) * 10.6, Math.sin(a) * 10.6, 0.9, 0.9, 20, 1.2, steel, { gloss: 0.7 }); }
  q.blob(-20, 0, 5.6, 5.6, 30, 6, iron(hex('26282a')), { id: 3, gloss: 0.4 }); q.blob(-20, 0, 4, 4, 36, 0.2, hex('050505'), { id: 3 });
  // Drum wound with cable, between two flanges.
  for (let i = 0; i < 9; i++) q.limb(4 + i * 1.9, -9, 1.05, 14, 4 + i * 1.9, 9, 1.05, 14, steel, { id: 4, gloss: 0.6 }); q.limb(12, -9, 8, 8, 12, 9, 8, 8, iron(hex('34373a')), { id: 4 });
  for (const y of [-11, 11]) q.slab(12, y, 11, 1.4, 10, 10, 0.6, rusty, { id: 5, gloss: 0.5 });
  for (const s of [-1, 1]) { q.limb(-8, s * 14.6, 2.6, 9, 12, s * 14.6, 2.6, 9, steel, { id: 6, gloss: 0.7 }); q.limb(12, s * 14.6, 1, 11, 28, s * 13, 1, 11, steel, { gloss: 0.9 }); q.blob(29, s * 13, 4.4, 4.4, 8, 5, rusty, { id: 7, gloss: 0.5 }); }
  q.limb(29, -13, 1.5, 12, 29, 13, 1.5, 12, steel, { gloss: 0.8 }); q.path([[-10, -4, 1.2, 22], [-4, -6, 1.2, 20], [0, -13, 1.2, 14]], iron(hex('6b4a24')), { gloss: 0.6 });
  q.path([[20, 6, 0.8, 16], [30, 8, 0.8, 4], [40, 5, 0.8, 1]], steel, { gloss: 0.6 });
  q.all((i, x, y) => { if (q.z[i] < 0) return; const o = fbm(x * 0.15 + 9, y * 0.15); if (o > 0.6) { for (let e = 0; e < 3; e++) q.rgb[i * 3 + e] *= 0.5; q.gloss[i] = 0.8; } });
  return q;
}
/** Timbers and boards in a heap. */
export function wreck() {
  const q = new Clay(100, 88), d = new Dice(431);
  for (let i = 0; i < 26; i++) { const x = d.in(-26, 26), y = d.in(-22, 22), a = d.in(0, Math.PI), l = d.in(12, 26) * (1 - Math.hypot(x, y) / 70), z = 3 + i * 0.7, w = d.in(1.8, 4); q.slab(x, y, l, w, z, d.in(3, 6), 0.7, grain(mix(hex('5d452a'), hex('3a2b1c'), d.next()), i), { id: i % 5 + 1, rough: 0.6 }, a); if (i % 2) for (let k = 0; k < 6; k++) { const o = d.in(-w, w); q.limb(x + Math.cos(a) * l - Math.sin(a) * o, y + Math.sin(a) * l + Math.cos(a) * o, 0.8, z + 3, x + Math.cos(a) * (l + d.in(2, 6)) - Math.sin(a) * o, y + Math.sin(a) * (l + d.in(2, 6)) + Math.cos(a) * o, 0.2, z + 3, hex('8a6a40')); } }
  for (let i = 0; i < 9; i++) q.blob(d.in(-26, 26), d.in(-22, 22), 0.9, 0.9, 24, 1, rusty, { gloss: 0.6 });
  return q;
}
export function well() {
  const q = new Clay(60, 60), d = new Dice(441);
  q.blob(0, 0, 17, 17, 0, 0.3, hex('030405'), { gloss: 0.9, id: 9 });
  for (let r = 0; r < 2; r++) for (let i = 0, n = 13 + r * 3; i < n; i++) { const a = (i + r * 0.5) * TAU / n, w = 17.6 + r * 5; q.slab(Math.cos(a) * w, Math.sin(a) * w, 3, w * Math.PI / n - 0.5, 10 - r * 4, d.in(6, 9), 1.8, (x, y) => dim(hex('5a5852'), 0.55 + fbm(x * 0.4 + i, y * 0.4) * 0.7), { id: 1, rough: 1.6 }, a); }
  q.limb(-27, 0, 2, 26, 27, 0, 2, 26, bark(8), { id: 2 }); q.limb(-6, 0, 3.4, 26, 6, 0, 3.4, 26, wool(hex('6f6040')), { id: 3 }); q.limb(5, 0, 0.6, 28, 6, 9, 0.6, 12, wool(hex('6f6040')), { id: 3 });
  moss(q, 11, 0.45);
  return q;
}
export function sawbench() {
  const q = new Clay(136, 62), d = new Dice(451);
  for (let i = 0; i < 6; i++) q.slab(0, -21 + i * 8.4, 60, 4, 10, 6, 0.6, grain(mix(hex('5c4529'), hex('463420'), d.next()), 80 + i), { id: 1, rough: 0.5 });
  q.slab(0, -2.2, 38, 1.7, 14, 0.4, 0.2, hex('060505'), { id: 3 });
  for (const y of [-19, 15]) { q.limb(-60, y, 1.3, 17, 60, y, 1.3, 17, steel, { id: 2, gloss: 0.8 }); for (let x = -54; x < 60; x += 12) q.blob(x, y, 1.6, 1.2, 16, 2, rusty, { gloss: 0.6 }); }
  // A log still on the carriage, half ripped, and sawdust everywhere.
  q.limb(-58, 6, 6.6, 15, -8, 6, 6.6, 15, bark(3), { id: 4, rough: 0.8 }); q.blob(-8, 6, 2, 6.4, 17, 5, rings(-8, 6, 3), { id: 5 });
  for (let i = 0; i < 260; i++) { const x = d.in(-30, 58), y = d.in(-24, 24); q.blob(x, y, d.in(0.5, 1.4), d.in(0.4, 1), 16, d.in(0.4, 1.2), dim(hex('9a7a48'), d.in(0.6, 1.1)), { id: 6 }); }
  soak(q, 12, -3, 13, 0.92, 7); soak(q, 30, 8, 7, 0.8, 2);
  return q;
}
export function blade() { const q = new Clay(76, 12); q.slab(0, 0, 34, 1, 14, 3, 0.4, steel, { gloss: 1 }); for (let x = -33; x < 34; x += 4) q.limb(x, 0, 1, 17, x + 2.2, x % 8 ? 2.4 : -2.4, 0.3, 17, iron(hex('8b9194')), { gloss: 1 }); q.blob(0, 0, 4, 3.4, 10, 6, rusty, { gloss: 0.6 }); return q; }
/** Where a log truck's load rests: two axles of paired wheels, and a crosspiece with a stake at each end. */
export function bed() {
  const q = new Clay(116, 112);
  for (const s of [-1, 1]) q.slab(0, s * 14, 56, 3.4, 6, 9, 1, rusty, { id: 1, gloss: 0.4 });
  for (const x of [-27, 27]) {
    q.limb(x, -40, 4, 6, x, 40, 4, 6, steel, { id: 1, gloss: 0.5 });
    for (const s of [-1, 1]) for (const y of [34, 45.5]) {
      q.slab(x, s * y, 24, 5, 0, 24, 5, (px, py) => dim(hex('1b1c1d'), 0.72 + 0.4 * Math.abs(Math.sin((px - x) * 1.05 + Math.abs(py - s * y) * 0.5)) + noise(px, py) * 0.12), { id: 2 });
      q.crease(x - 22, s * y, x + 22, s * y, 0.7, -1.2, 2, hex('0b0b0c'));
    }
  }
  q.slab(0, 0, 5, 51, 22, 7, 1.2, rusty, { id: 3, gloss: 0.5 }); for (const s of [-1, 1]) { q.slab(0, s * 50, 5.4, 3.6, 22, 30, 1, steel, { id: 4, gloss: 0.7 }); q.blob(0, s * 50, 1.4, 1.4, 51, 1.6, rusty); }
  for (let i = 0; i < 30; i++) { const a = i * 2.4; q.blob(Math.sin(a) * 54, Math.cos(a * 1.7) * 13, 1.4, 1.1, 13, 1.6, dim(hex('4a3a28'), 0.8)); }
  return q;
}
/** The bare frame between a truck's axles. */
export function rails() {
  const q = new Clay(104, 40);
  for (const s of [-1, 1]) { q.slab(0, s * 14, 51, 3.4, 6, 9, 1, rusty, { id: 1, gloss: 0.4 }); q.limb(-50, s * 9, 0.8, 9, 50, s * 9, 0.8, 9, iron(hex('26282a')), { gloss: 0.4 }); }
  for (const x of [-34, 0, 34]) q.slab(x, 0, 3, 13, 6, 6, 1, rusty, { id: 2, gloss: 0.4 });
  return q;
}
/** A chain thrown over the load and winched tight. */
export function binder() {
  const q = new Clay(12, 112);
  for (let k = 0; k < 50; k++) { const y = -51 + k * 2.08, z = 58 - 30 * (Math.abs(y) / 51) ** 2.2; q.blob(Math.sin(k * 0.4) * 0.8, y, k % 2 ? 1.1 : 2, 1.7, z, 1.8, steel, { gloss: 0.9 }); }
  q.limb(-1, 34, 1.3, 50, 3, 46, 1, 36, rusty, { gloss: 0.6 });
  return q;
}
/** The tractor of a log truck, long in the nose, wide enough inside for three men abreast. */
export function cab() {
  const q = new Clay(148, 128), d = new Dice(471);
  const paint: Fill = (x, y, t) => dim(mix(hex('5c1f18'), hex('5b4030'), smooth(0.5, 0.64, fbm(x * 0.09 + 3, y * 0.09))), 0.68 + fbm(x * 0.6, y * 0.6) * 0.3 + t.dome * 0.22);
  const tyre: Fill = (x, y) => dim(hex('191a1b'), 0.7 + 0.45 * Math.abs(Math.sin(x * 1.05)) + noise(x, y) * 0.1), glass = (x: number, y: number) => dim(hex('1b2629'), 0.6 + noise(x * 0.2, y * 0.14) * 0.9);
  // Front wheels under their wings, tanks and steps down both sides.
  for (const s of [-1, 1]) {
    q.slab(34, s * 43, 22, 6, 0, 22, 5, tyre, { id: 1 });
    q.slab(35, s * 37, 25, 10, 14, 13, 8, paint, { id: 2, gloss: 0.6 }); q.crease(13, s * 45, 58, s * 45, 0.7, -1.2, 2);
    q.limb(-52, s * 43, 7, 6, -16, s * 43, 7, 6, iron(hex('6d7274')), { id: 3, gloss: 0.9 }); for (const x of [-44, -24]) q.slab(x, s * 43, 1.3, 7.6, 8, 7, 0.6, rusty, { gloss: 0.5 });
    q.slab(-6, s * 46, 8, 4, 8, 4, 0.8, (x, y) => dim(hex('55595a'), Math.sin(x * 3) * Math.sin(y * 3) > 0 ? 1 : 0.6), { gloss: 0.7 });
  }
  q.slab(-8, 0, 57, 15, 4, 8, 1, rusty, { id: 4, gloss: 0.4 });
  // The long hood, hinged down its middle, louvred, with a vent.
  q.slab(34, 0, 27, 25, 14, 22, 7, paint, { id: 5, gloss: 0.7 }); q.crease(8, 0, 60, 0, 0.9, -1.8, 5, hex('1a0a08'));
  for (const s of [-1, 1]) { q.crease(9, s * 17, 58, s * 14, 0.7, 1.2, 5); for (let i = 0; i < 6; i++) q.crease(20 + i * 4.4, s * 6.5, 20 + i * 4.4, s * 12.5, 0.8, -1.6, 5, hex('120706')); }
  q.slab(48, 0, 3, 5, 33, 3, 1, steel, { gloss: 0.8 });
  // Grille, lamps and a bumper that has met a few trees.
  q.slab(61.5, 0, 1.8, 20, 10, 17, 0.8, steel, { gloss: 0.9 }); for (let i = 0; i < 13; i++) q.crease(60, -18 + i * 3, 63.4, -18 + i * 3, 0.5, -3, 0, hex('08090a'), 0.9);
  for (const s of [-1, 1]) { q.blob(59, s * 31, 4.4, 6, 14, 6, hex('b9ad88'), { gloss: 1, id: 6 }); q.blob(59.6, s * 31, 2.6, 3.8, 18, 3, hex('d8cfab'), { gloss: 1, id: 6 }); q.blob(44, s * 43, 2, 1.6, 24, 3, hex('a5561c'), { gloss: 1 }); }
  q.slab(66, 0, 3, 48, 5, 11, 1.6, steel, { id: 7, gloss: 0.8 }); q.crease(64, 22, 70, 30, 2.4, -3, 7, hex('5b3a22')); q.crease(63, -40, 69, -34, 1.6, -2, 7, hex('5b3a22'));
  // The cabin itself: doors, a sloped two-pane windscreen, a visor, and running lamps along the roof.
  q.slab(-24, 0, 33, 40, 16, 26, 5, paint, { id: 8, gloss: 0.6 });
  q.all((i, x, y) => { if (x < 1 || x > 13 || Math.abs(y) > 35 - (x - 1) * 0.4) return; const z = 48 - (x - 1) * 1.1; if (z <= q.z[i]) return; const post = Math.abs(y) < 1.3 || Math.abs(y) > 32.6 - (x - 1) * 0.4 || x < 2; put(q, i, z + (post ? 0.8 : 0), post ? dim(hex('3c1712'), 0.9) : glass(x, y), post ? 0.4 : 1, 9); });
  q.slab(-24, 0, 27, 36, 41, 10, 7, paint, { id: 10, gloss: 0.7 }); q.slab(3, 0, 3.6, 35, 47, 2.4, 1, iron(hex('2b2d2f')), { id: 11, gloss: 0.6 });
  for (const y of [-26, -13, 0, 13, 26]) q.blob(-1, y, 2.4, 1.7, 50, 2.6, hex('b06a22'), { gloss: 1 });
  for (let i = 0; i < 9; i++) { const a = -1.6 + i * 0.4; q.crease(7, 16, 7 + Math.cos(a) * 6, 16 + Math.sin(a) * 14, 0.4, 0.5, 9, hex('9aa6a0'), 0.9); } q.blob(7, 16, 2, 2.4, 41, 2, hex('0a0c0c'), { id: 9 });
  for (const s of [-1, 1]) {
    q.crease(-42, s * 39, -4, s * 39, 0.7, -2, 8, hex('150806')); q.slab(-20, s * 41, 3, 1, 34, 3, 0.5, steel, { gloss: 0.9 });
    q.limb(0, s * 40, 1, 36, 8, s * 53, 1, 38, steel, { gloss: 0.7 }); q.slab(8, s * 55, 1.6, 5, 32, 13, 0.6, steel, { gloss: 1 });
    // Twin stacks behind, and the rack that keeps a load from coming through the back window.
    q.blob(-60, s * 34, 5, 5, 18, 34, iron(hex('6a6e70')), { gloss: 0.8 }); q.blob(-60, s * 34, 3.2, 3.2, 53, 0.4, hex('050505'));
  }
  q.slab(-64, 0, 2.6, 46, 12, 38, 0.8, rusty, { id: 12, gloss: 0.5 }); for (let i = 0; i < 9; i++) q.slab(-61, -28 + i * 7, 2, 1, 14, 34, 0.5, steel, { gloss: 0.5 });
  // Needles and dirt where it has stood, rust through the paint, a rag of blood down one door.
  for (let i = 0; i < 90; i++) { const x = d.in(-50, 56), y = d.in(-36, 36), a = d.in(0, TAU), z = x < 1 ? 52 : x < 13 ? 45 : 37; q.limb(x, y, 0.4, z, x + Math.cos(a) * 4, y + Math.sin(a) * 4, 0.25, z, dim(hex('5a4022'), d.in(0.7, 1.1))); }
  q.paint((x, y, c, _z, id) => id === 10 || id === 5 ? mix(c, hex('4a2c18'), smooth(0.62, 0.72, fbm(x * 0.16 + 40, y * 0.16)) * 0.8) : undefined);
  soak(q, -16, 36, 10, 0.8, 4); soak(q, 10, 24, 6, 0.7, 9);
  return q;
}
/** A plank door torn off and lying on its face. `split` leaves only part of it. */
export function door(split: boolean) {
  const q = new Clay(112, 76), d = new Dice(split ? 711 : 701), plank = (i: number) => grain(mix(hex('4f3a25'), hex('5f482e'), d.next()), 40 + i);
  for (let i = 0; i < 6; i++) q.slab(0, -29 + i * 11.6, 53.5, 5.5, 1.5, 3, 0.8, plank(i), { id: 1, rough: 0.5 });
  for (const x of [-36, 34]) q.slab(x, 0, 5, 33, 4, 3.4, 0.8, plank(9), { id: 2, rough: 0.4 }); q.slab(-1, 0, 38, 4.4, 4, 3.2, 0.8, plank(11), { id: 2 }, -0.62);
  for (const x of [-36, 34]) { q.slab(x, -24, 2, 11, 7, 1.4, 0.5, rusty, { gloss: 0.6 }); for (const y of [-31, -24, -17]) q.blob(x, y, 1.1, 1.1, 8.2, 1, steel, { gloss: 0.9 }); }
  q.slab(4, 28, 7, 3, 6, 3, 1, iron(hex('4a4335')), { gloss: 0.8 }); q.blob(8, 28, 2.4, 2.4, 8, 3, hex('8a7648'), { gloss: 1 });
  if (split) {
    // Kicked through: the far end is gone in long splinters, and one plank with it.
    q.all((i, x, y) => { const row = Math.floor((y + 34.8) / 11.6), e = x - [8, 30, 14, -6, 22, 2][Math.max(0, Math.min(5, row))] - Math.sin(y * 2.2) * 4 - (noise(y * 1.7, row) - 0.5) * 15; if (e > 0 || (row === 3 && x < -14 && x > -30)) { q.z[i] = -1; q.gloss[i] = 0; } else if (e > -3) q.rgb.set(dim(hex('a5875a'), 0.65 + noise(x, y * 4) * 0.4), i * 3); });
    for (let k = 0; k < 12; k++) { const x = d.in(8, 50), y = d.in(-32, 32), a = d.in(-0.5, 0.5); q.limb(x - Math.cos(a) * 6, y - Math.sin(a) * 6, 1, 1.2, x + Math.cos(a) * 6, y + Math.sin(a) * 6, 0.3, 1.4, dim(hex('8f7548'), d.in(0.6, 1.1))); }
  } else for (let k = 0; k < 4; k++) q.crease(d.in(-40, 30), -30 + k * 17, d.in(-20, 50), -26 + k * 17, 0.6, -1.6, 1, hex('150e08'), 0.9);
  // Marks of whoever was on the other side of it.
  for (let k = 0; k < 5; k++) q.crease(10 + k * 0.6, -14 + k * 3.4, 27 + k, -11 + k * 3.8, 0.7, -1, undefined, hex('b0915f'), 0.8); if (!split) soak(q, 18, -6, 13, 0.85, 3);
  return q;
}
/** A door still on one hinge: seen from above, mostly its top edge, sagging away from the frame. */
export function doorHung() {
  const q = new Clay(92, 22), d = new Dice(721);
  q.all((i, x, y) => { const u = (x + 43) / 86; if (u < 0 || u > 1) return; const lean = 3 + u * 5.5, v = (y + 6) / (4 + lean); if (v < 0 || v > 1) return; const seam = Math.abs(((x + 43) % 12.3) - 6) > 5.6; put(q, i, 50 * (1 - v * 0.85) - (seam ? 3 : 0), dim(v < 0.3 ? hex('7c6040') : hex('4d3823'), seam ? 0.4 : 0.7 + noise(x * 0.5, y * 3) * 0.45), 0, 1); });
  q.limb(-42, -4, 2.6, 48, -42, 2, 2.6, 48, rusty, { gloss: 0.6 }); q.slab(-30, -4.6, 11, 1.2, 49, 2, 0.4, rusty, { gloss: 0.6 }); q.blob(37, 5, 2.2, 1.8, 30, 4, hex('8a7648'), { gloss: 1 });
  for (let k = 0; k < 7; k++) { const x = d.in(20, 43); q.limb(x, -4, 0.8, 47, x + d.in(2, 6), -5 + d.in(-3, 3), 0.25, 45, hex('9c7f52')); }
  return q;
}
/** All that is left on the hinge. */
export function doorStub() {
  const q = new Clay(34, 18), d = new Dice(731);
  q.slab(-3, 0, 10, 4.2, 4, 44, 0.8, grain(hex('5c462c'), 5), { id: 1 }); q.limb(-13, -3, 2.4, 46, -13, 3, 2.4, 46, rusty, { gloss: 0.6 });
  for (let k = 0; k < 10; k++) { const y = d.in(-4, 4); q.limb(5, y, 1.1, d.in(20, 46), d.in(9, 15), y + d.in(-2, 2), 0.25, d.in(16, 40), dim(hex('9c7f52'), d.in(0.6, 1.1))); }
  return q;
}
/** Pieces of a door that was hit until it gave. */
export function shards() {
  const q = new Clay(64, 48), d = new Dice(761);
  for (let k = 0; k < 6; k++) {
    const x = d.in(-17, 17), y = d.in(-14, 14), a = d.in(0, Math.PI), l = d.in(8, 15), w = d.in(2.4, 4.6), c = Math.cos(a), n = Math.sin(a);
    q.slab(x, y, l, w, 0.8 + k * 0.3, 2, 0.6, grain(mix(hex('4f3a25'), hex('66502f'), d.next()), 50 + k), { id: k + 1, rough: 0.5 }, a);
    for (const e of [-1, 1]) for (let i = 0; i < 4; i++) { const o = d.in(-w, w) * 0.8, r = l * e; q.limb(x + c * (r - e * 2) - n * o, y + n * (r - e * 2) + c * o, 0.9, 1.8 + k * 0.3, x + c * (r + e * d.in(2, 7)) - n * o, y + n * (r + e * d.in(2, 7)) + c * o, 0.2, 1.4, dim(hex('a08050'), d.in(0.6, 1.05))); }
  }
  for (let k = 0; k < 16; k++) { const x = d.in(-28, 28), y = d.in(-20, 20), a = d.in(0, TAU); q.limb(x, y, 0.6, 0.6, x + Math.cos(a) * 4, y + Math.sin(a) * 4, 0.2, 0.6, dim(hex('9c7f52'), d.in(0.6, 1))); }
  return q;
}
/** A worn threshold between two door posts. */
export function sill() {
  const q = new Clay(92, 24);
  q.slab(0, 0, 43, 7.4, 0.6, 1.8, 0.8, (x, y, t) => dim(grain(hex('57432c'), 6)(x, y, t), 0.7 + 0.45 * Math.exp(-((x / 26) ** 2))), { id: 1, rough: 0.6 });
  for (const s of [-1, 1]) { q.slab(s * 42, 0, 3.6, 9.4, 2, 52, 0.8, grain(hex('6b5236'), 8 + s), { id: 2 }); for (const y of [-5, 5]) q.blob(s * 42, y, 0.9, 0.9, 54, 0.8, steel, { gloss: 0.9 }); }
  q.crease(-20, 3, 14, 4, 0.6, -1, 1, hex('150e08'), 0.8); soak(q, 8, 1, 9, 0.6, 2);
  return q;
}
/** A dog's house of rough boards, its way in toward +x. */
export function doghouse() {
  const q = new Clay(70, 60), d = new Dice(741);
  q.slab(-1, 0, 25, 21, 2, 18, 1, grain(hex('41301f'), 3), { id: 1 }); q.slab(25, 0, 2, 9.4, 3, 9, 0.6, hex('070605'), { id: 2 });
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const x = -25 + i * 10; q.all((k, px, py) => { const v = py * s; if (Math.abs(px - x) > 4.8 || v < 0 || v > 24.5 + Math.sin(i * 7) * 1.4) return; put(q, k, 34 - v * 0.62 + (noise(px * 0.4, py * 2) - 0.5), dim(mix(hex('4c4a42'), hex('5a452e'), noise(i * 3.1, s)), 0.62 + noise(px * 2.4, py * 0.16 + i) * 0.5 + (Math.abs(px - x) > 4.2 ? -0.3 : 0)), 0.1, 3); }); }
  q.limb(-29, 0, 2, 33, 30, 0, 2, 33, grain(hex('57432c'), 12), { id: 4 });
  for (const s of [-1, 1]) for (const x of [-24, 6, 26]) q.blob(x, s * 21, 0.9, 0.9, 21, 1, steel, { gloss: 0.8 });
  moss(q, 8, 0.3); for (let i = 0; i < 9; i++) { const y = d.in(-7, 7); q.crease(20, y, 30, y + d.in(-3, 3), 0.5, -1.2, 3, hex('a08455'), 0.8); }
  return q;
}
/** A dog's chain, still pegged, with the collar at the end of it. */
export function tether() {
  const q = new Clay(76, 44), d = new Dice(751); let x = -33, y = 0, a = 0.6;
  for (let i = 0; i < 190; i++) { const r = Math.sqrt(d.next()), b = d.in(0, TAU); q.blob(Math.cos(b) * r * 34, Math.sin(b) * r * 19, d.in(0.6, 1.5), d.in(0.5, 1), 0, d.in(0.3, 1), dim(hex('3a2f22'), d.in(0.6, 1.15))); }
  q.blob(x, y, 2.4, 2.4, 1, 6, rusty, { gloss: 0.6 });
  for (let i = 0; i < 44; i++) { a += Math.sin(i * 0.32) * 0.24 - 0.03; x += Math.cos(a) * 1.9; y += Math.sin(a) * 1.5; q.blob(x, y, i % 2 ? 1.5 : 0.9, i % 2 ? 0.8 : 1.3, 1, 1.4, steel, { gloss: 0.9 }, a); }
  for (let i = 0; i < 12; i++) { const b = i * 0.5; q.blob(x + 5 + Math.cos(b) * 5, y + Math.sin(b) * 4.4, 1.4, 1.2, 1, 1.6, leather(hex('46301b')), { gloss: 0.4 }); }
  return q;
}
export function cart() {
  const q = new Clay(110, 54), d = new Dice(481);
  for (const x of [-16, 16]) for (const s of [-1, 1]) q.slab(x, s * 19, 11, 1.8, 2, 14, 0.8, grain(hex('4a3620'), x), { id: 2 });
  for (let i = 0; i < 5; i++) q.slab(0, -12.6 + i * 6.3, 27, 2.9, 8, 3, 0.5, grain(mix(hex('5d4629'), hex('41301c'), d.next()), 90 + i), { id: 1 });
  for (const s of [-1, 1]) { q.slab(0, s * 16, 29, 1.6, 10, 9, 0.6, grain(hex('57401f'), 95), { id: 3 }); q.slab(s * 28, 0, 1.6, 16, 10, 9, 0.6, grain(hex('57401f'), 96), { id: 3 }); q.path([[-28, s * 9, 1.5, 10], [-46, s * 8, 1.4, 6], [-52, s * 8, 1.2, 1]], bark(5)); }
  q.slab(6, 2, 14, 10, 11, 5, 4, wool(hex('4d4a3a')), { id: 4, rough: 3 }, 0.2); for (let i = 0; i < 6; i++) q.crease(d.in(-6, 18), -8, d.in(-6, 18), 12, 1, i % 2 ? 1.2 : -1.2, 4); soak(q, 8, 3, 8, 0.8, 3);
  return q;
}
export function wheel() { const q = new Clay(26, 26); for (let i = 0; i < 8; i++) { const a = i * TAU / 8; q.limb(0, 0, 1, 3, Math.cos(a) * 9, Math.sin(a) * 9, 0.8, 3, grain(hex('5d4629'), i), {}); } q.all((i, x, y) => { const r = Math.hypot(x, y); if (r > 8.2 && r < 10.4) put(q, i, 3 + 2 * Math.sin((r - 8.2) / 2.2 * Math.PI), dim(r > 9.8 ? hex('4d3a2c') : hex('5d4629'), 0.7 + noise(x * 2, y * 2) * 0.4), 0.2); }); q.blob(0, 0, 2.6, 2.6, 3, 3, rusty, { gloss: 0.5 }); return q; }
export function tent() {
  const q = new Clay(84, 60), d = new Dice(491), canvas: Fill = (x, y, t) => dim(mix(hex('6a6446'), hex('3c3b2b'), smooth(0.4, 0.75, fbm(x * 0.1 + 4, y * 0.1))), 0.7 + fbm(x * 0.6, y * 0.6) * 0.35 + t.dome * 0.05);
  q.all((i, x, y) => { const w = 23 + Math.sin(x * 0.25) * 1; if (Math.abs(x) > 34 + Math.sin(y * 0.4) || Math.abs(y) > w) return; const sag = 1 - 0.12 * Math.cos(x / 34 * 1.6), k = 1 - Math.abs(y) / w; put(q, i, 1 + 34 * k * sag + Math.sin(x * 0.5 + Math.abs(y) * 0.12) * 1.4 * (1 - k), canvas(x, y, { along: 0, across: 0, dome: k })); });
  q.limb(-36, 0, 1.2, 33, 36, 0, 1.2, 33, bark(3), { id: 2 });
  for (const x of [-30, 0, 30]) for (const s of [-1, 1]) q.limb(x, s * 23, 0.4, 2, x + x * 0.12, s * 28.5, 0.4, 0.5, hex('8a7c58'), {});
  // Slashed open from inside.
  for (const [x, y] of [[8, 9], [13, 11], [18, 12]] as const) { q.crease(x - 6, y - 8, x + 5, y + 8, 1.5, -4, 1, hex('070606'), 1); } soak(q, 14, 12, 10, 0.8, 6);
  for (let i = 0; i < 20; i++) q.blob(d.in(-30, 30), d.in(-20, 20), 1.4, 0.8, 20, 1, hex('4a3118'), {}, d.in(0, 3));
  return q;
}
export function crane() {
  const q = new Clay(62, 62);
  q.blob(0, 0, 26, 26, 4, 8, rusty, { id: 1, gloss: 0.4 }); for (let i = 0; i < 28; i++) { const a = i * TAU / 28; q.slab(Math.cos(a) * 26, Math.sin(a) * 26, 2, 1.7, 5, 5, 0.6, steel, { gloss: 0.6 }, a); }
  q.slab(0, 0, 17, 14, 12, 18, 2, iron(hex('5e5230')), { id: 2, gloss: 0.5 }); q.slab(-6, 0, 9, 10, 30, 6, 1.4, iron(hex('4d4427')), { id: 3, gloss: 0.4 }); for (const s of [-1, 1]) q.limb(8, s * 7, 3, 30, 16, s * 7, 3, 30, steel, { gloss: 0.7 }); q.blob(-10, 0, 3.4, 3.4, 36, 4, iron(hex('26282a'))); q.blob(-10, 0, 2, 2, 40, 0.2, hex('050505'));
  return q;
}
export function boom() { const q = new Clay(140, 18); for (const s of [-1, 1]) q.limb(-66, s * 6, 1.3, 20, 66, s * 2.4, 1.1, 20, rusty, { gloss: 0.5 }); for (let i = 0; i < 16; i++) { const w = (k: number) => 6 - 3.6 * k / 16, x = -66 + i * 8.25, s = i % 2 ? 1 : -1; q.limb(x, s * w(i), 0.8, 19, x + 8.25, -s * w(i + 1), 0.8, 19, steel, { gloss: 0.6 }); } q.blob(65, 0, 4, 4, 18, 4, steel, { gloss: 0.7 }); q.limb(-60, 0, 0.5, 23, 65, 0, 0.5, 23, steel, { gloss: 0.8 }); return q; }
/** The lookout's roof and catwalk. */
export function tower() {
  const q = new Clay(136, 136), d = new Dice(501);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { q.slab(0, s * (50 + i * 5), 63, 2.1, 6, 3, 0.4, grain(mix(hex('5a452c'), hex('41311e'), d.next()), i), { id: 1 }); q.slab(s * (50 + i * 5), 0, 2.1, 63, 5, 3, 0.4, (x, y, t) => grain(hex('4e3b25'), i + 4)(y, x, t), { id: 1 }); }
  for (const s of [-1, 1]) { q.limb(-63, s * 63, 1.4, 15, 63, s * 63, 1.4, 15, bark(2), { id: 2 }); q.limb(s * 63, -63, 1.4, 15, s * 63, 63, 1.4, 15, bark(2), { id: 2 }); }
  // The roof has mostly gone, so whoever is underneath can be seen: rafters, and shakes hanging on near the corners.
  for (let i = -36; i <= 36; i += 12) for (const s of [-1, 1]) { const e = Math.abs(i); q.limb(i, s * 46, 1, 13, i, s * (e + 1), 0.9, 12 + (45 - e) * 0.62, bark(i + 50), { id: 3 }); q.limb(s * 46, i, 1, 13, s * (e + 1), i, 0.9, 12 + (45 - e) * 0.62, bark(i + 90), { id: 3 }); }
  q.all((i, x, y) => { const m = Math.max(Math.abs(x), Math.abs(y)), o = Math.min(Math.abs(x), Math.abs(y)); if (m > 46 || m < 24) return; const along = Math.abs(x) > Math.abs(y) ? y : x, row = Math.floor((46 - m) / 5), cell = Math.floor(along / 4.2 + row * 0.5 + 100); if (noise(x * 0.05 + 30, y * 0.05) + o * 0.006 + (noise(cell * 7.3 + row * 3.1, row * 5.7) - 0.5) * 0.35 < 0.74) return; const f = ((46 - m) % 5) / 5, g = Math.abs(((along / 4.2 + row * 0.5 + 100) % 1) - 0.5); put(q, i, 14 + (46 - m) * 0.62 + (f < 0.12 ? -0.6 : 1.2 - f) - (g > 0.45 ? 0.8 : 0), dim(mix(hex('4b4236'), hex('2f2a22'), noise(cell * 3.7, row * 9.1)), 0.75 + noise(x * 0.6, y * 0.6) * 0.4)); });
  for (const a of [0.785, 2.356, 3.927, 5.498]) q.limb(0, 0, 1.6, 41, Math.cos(a) * 62, Math.sin(a) * 62, 1.6, 12, bark(7), { id: 3 }); q.blob(0, 0, 3, 3, 40, 6, rusty, { gloss: 0.6 });
  moss(q, 13, 0.34);
  return q;
}
/** What the infection builds when it is left alone: roots, shelves, and something wet in the middle. */
export function growth(seed: number) {
  const q = new Clay(72, 72), d = new Dice(510 + seed);
  for (let i = 0; i < 16; i++) { const a = i * TAU / 16 + d.in(-0.2, 0.2), l = d.in(25, 34), b = a + d.in(-0.5, 0.5); tube(q, [[Math.cos(a) * 8, Math.sin(a) * 8, 5, 10], [Math.cos(a) * l * 0.62, Math.sin(a) * l * 0.62, 3, 5], [Math.cos(b) * l, Math.sin(b) * l, 0.8, 0]], (x, y, t) => dim(mix(hex('4b1a17'), hex('6b4a30'), noise(x * 0.4, y * 0.4)), 0.7 + t.dome * 0.4), { gloss: 0.55, rough: 1.4, id: 1 }); }
  q.blob(0, 0, 19, 18, 4, 21, (x, y, t) => dim(mix(hex('4d1512'), hex('7a3a2a'), fbm(x * 0.25, y * 0.25)), 0.75 + t.dome * 0.3), { gloss: 0.7, rough: 5, grain: 0.22, id: 1 });
  q.all((i, x, y) => { if (q.z[i] < 0) return; const h = Math.hypot((x - 2) / 7, (y + 1) / 5) + (fbm(x * 0.5, y * 0.5) - 0.5) * 0.6; if (h < 0.9) { q.z[i] -= 5 * (1 - h); q.rgb.set(meat(x, y, { along: 0, across: 0, dome: 0.7 }), i * 3); q.gloss[i] = 1; q.id[i] = 7; } else if (h < 1.15) q.z[i] += 1.2; });
  for (let i = 0; i < 8; i++) { const a = i * TAU / 8; q.path([[2 + Math.cos(a) * 7.4, -1 + Math.sin(a) * 5.4, 0.9, 24], [2 + Math.cos(a) * 3.8, -1 + Math.sin(a) * 2.6, 0.3, 24]], bone, { id: 6, gloss: 0.5 }); }
  for (let i = 0; i < 7; i++) { const a = i * 0.9 + 0.3, r = d.in(13, 19); shelf(q, Math.cos(a) * r, Math.sin(a) * r, d.in(4, 6.6), a, 13, d, 0.1); shelf(q, Math.cos(a) * r * 0.86, Math.sin(a) * r * 0.86, d.in(3, 4.4), a, 17, d); }
  for (let i = 0; i < 16; i++) { const a = d.in(0, TAU), r = d.in(9, 22); q.blob(Math.cos(a) * r, Math.sin(a) * r, 1.2, 1.2, 20 - r * 0.5, 1.6, mix(hex('8a6a2a'), hex('d9c98b'), d.next()), { gloss: 0.6 }); }
  threads(q, 0, 0, 9, 28, 0, d);
  return q;
}
/** Where water took the road: torn banks round black water. */
export function washout() {
  const q = new Clay(92, 84), d = new Dice(521);
  q.all((i, x, y) => { const a = Math.atan2(y / 0.92, x), r = Math.hypot(x, y / 0.92) / (38 + 5 * noise(Math.cos(a) * 2 + 5, Math.sin(a) * 2) + 2 * noise(a * 7 + 30, 1)); if (r > 1) return; const lip = smooth(0.72, 1, r), n = fbm(x * 0.3, y * 0.3); put(q, i, 0.2 + lip * (3 + n * 3), dim(mix(hex('050709'), mix(hex('2f2418'), hex('4b3a28'), n), smooth(0.66, 0.86, r)), 0.9), r < 0.74 ? 0.35 : 0.2); });
  for (let i = 0; i < 24; i++) { const a = d.in(0, TAU), r = d.in(28, 37); q.blob(Math.cos(a) * r, Math.sin(a) * r * 0.92, d.in(1.4, 4), d.in(1.2, 3), 1.5, d.in(1, 3), (x, y, t) => dim(hex('55524b'), 0.6 + noise(x, y) * 0.3 + t.dome * 0.3), { rough: 0.6 }, d.in(0, 3)); }
  for (let i = 0; i < 9; i++) { const a = d.in(0, TAU); q.path([[Math.cos(a) * 38, Math.sin(a) * 34, 0.9, 4], [Math.cos(a + 0.2) * 28, Math.sin(a + 0.2) * 25, 0.5, 3], [Math.cos(a + 0.1) * 20, Math.sin(a + 0.1) * 18, 0.2, 1]], hex('46321f')); }
  return q;
}
/** The ground eaten away between two pits: flat mud and standing water far down, with crumbling sides. */
export function gully() {
  const q = new Clay(84, 72), d = new Dice(523);
  q.all((i, x, y) => {
    const edge = 27 + 5 * (noise(x * 0.09 + 3, y > 0 ? 4 : 9) - 0.5) + 4 * (noise(x * 0.33, y > 0 ? 14 : 19) - 0.5), r = Math.abs(y) / edge; if (r > 1) return;
    const n = fbm(x * 0.22, y * 0.3), lip = smooth(0.7, 1, r), silt = smooth(0.5, 0.72, n) * 0.5;
    put(q, i, 0.2 + lip * (3 + n * 3), dim(mix(mix(hex('040506'), hex('0c0a08'), silt), mix(hex('2f2418'), hex('4b3a28'), n), smooth(0.7, 0.9, r)), 0.9), 0.35);
  });
  for (let i = 0; i < 4; i++) q.blob(d.in(-36, 36), d.in(-15, 15), d.in(1.6, 4), d.in(1.3, 3), 0.4, d.in(0.8, 2), (x, y, t) => dim(hex('3a3732'), 0.16 + noise(x, y) * 0.12 + t.dome * 0.14), { rough: 0.6 }, d.in(0, 3));
  return q;
}
export function firepit() {
  const q = new Clay(44, 44), d = new Dice(531);
  q.blob(0, 0, 15, 15, 0, 1.4, (x, y) => dim(mix(hex('3b3835'), hex('121010'), noise(x * 0.5, y * 0.5)), 0.9), { rough: 1.6, grain: 0.8 });
  for (let i = 0; i < 12; i++) { const a = i * TAU / 12 + d.in(-0.1, 0.1); q.blob(Math.cos(a) * 16, Math.sin(a) * 16, d.in(3.6, 4.8), d.in(3, 4), 1, d.in(4, 6), (x, y, t) => dim(mix(hex('55524b'), hex('211e1c'), smooth(17, 13, Math.hypot(x, y)) * 0.8), 0.6 + noise(x, y) * 0.4 + t.dome * 0.2), { rough: 1.2 }, a + 1.57); }
  for (let i = 0; i < 5; i++) { const a = i * TAU / 5 + 0.4; q.limb(Math.cos(a) * 11, Math.sin(a) * 11, 2, 2, Math.cos(a) * 1.5, Math.sin(a) * 1.5, 1.7, 5, (x, y, t) => dim(mix(hex('0d0b0a'), hex('4a3420'), smooth(5, 11, Math.hypot(x, y))), 0.7 + t.dome * 0.5), { id: 2, rough: 0.8 }); }
  for (let i = 0; i < 40; i++) { const a = d.in(0, TAU), r = d.in(0, 7) ; q.blob(Math.cos(a) * r, Math.sin(a) * r, d.in(0.6, 1.5), d.in(0.5, 1.2), 3, 1.6, [1, d.in(0.2, 0.5), 0.05], { glow: d.in(0.4, 0.95) }); }
  return q;
}
/** A cook range, seen from above. */
export function range() {
  const q = new Clay(76, 34), d = new Dice(541);
  q.slab(0, 0, 34, 13, 2, 26, 1.6, iron(hex('2f3234')), { id: 1, gloss: 0.5 });
  for (const x of [-22, -7, 8]) for (const y of [-5.4, 5.4]) q.all((i, px, py) => { const r = Math.hypot(px - x, py - y); if (r < 4.8) { const seam = Math.abs(r - 4.3) < 0.45; q.z[i] = 28 + (seam ? -0.8 : 0.4); if (seam) { q.rgb.set([0.9, 0.28, 0.06], i * 3); q.glow[i] = 0.55; } } });
  q.blob(-22, 5, 6.4, 6.4, 28, 9, iron(hex('45484a')), { gloss: 0.6, id: 2 }); q.blob(-22, 5, 5.2, 5.2, 37, 0.3, (x, y) => mix(hex('2a130d'), hex('5d3a20'), noise(x, y)), { gloss: 0.9, id: 2 });
  q.blob(8, -5, 5, 5, 28, 2, iron(hex('1d1e1f')), { gloss: 0.6, id: 3 }); q.limb(12, -7, 1, 30, 20, -11, 0.9, 30, iron(hex('1d1e1f')), { gloss: 0.5 });
  q.slab(25, 0, 7, 11, 28, 2, 1, iron(hex('3a3d3f')), { id: 4, gloss: 0.5 }); q.blob(28, -7, 4, 4, 28, 14, iron(hex('26282a')), { gloss: 0.4 }); q.limb(-34, 14, 0.9, 25, 34, 14, 0.9, 25, steel, { gloss: 0.9 });
  soak(q, 2, 6, 6, 0.8, 3);
  return q;
}
export function belt() {
  const q = new Clay(136, 30), d = new Dice(551);
  q.slab(0, 0, 62, 8.4, 8, 3, 1, (x, y) => dim(hex('26231f'), 0.7 + noise(x * 0.4, y) * 0.5 + (Math.abs(x % 8) < 0.7 ? 0.35 : 0)), { id: 1 });
  for (const s of [-1, 1]) q.slab(0, s * 10, 63, 1.6, 6, 9, 0.5, rusty, { id: 2, gloss: 0.5 }); for (let x = -60; x <= 60; x += 15) for (const s of [-1, 1]) q.blob(x, s * 10, 1.8, 1.8, 14, 2, steel, { gloss: 0.7 });
  for (let i = 0; i < 120; i++) q.blob(d.in(-60, 60), d.in(-7, 7), d.in(0.6, 1.8), d.in(0.5, 1.2), 11, 0.8, dim(hex('9a7a48'), d.in(0.6, 1.1)));
  return q;
}
export function trough() { const q = new Clay(76, 24); for (const s of [-1, 1]) { q.slab(0, s * 8, 34, 1.6, 2, 13, 0.5, grain(hex('4d3a24'), 5 + s), { id: 1 }); q.slab(s * 33, 0, 1.6, 9, 2, 13, 0.5, grain(hex('4d3a24'), 8 + s), { id: 1 }); } q.slab(0, 0, 32, 6.6, 1, 4, 0.5, (x, y) => mix(hex('1c1a12'), hex('3a1512'), smooth(0.4, 0.7, fbm(x * 0.2, y * 0.2))), { id: 2, gloss: 0.9 }); for (let i = 0; i < 5; i++) { const x = -22 + i * 10; q.limb(x, -3, 0.9, 5, x + 5, 2, 0.8, 5, bone, { gloss: 0.4 }); q.blob(x, -3, 1.4, 1.4, 5, 1, bone); } return q; }
export function post() { const q = new Clay(24, 24); q.blob(0, 0, 9, 9, 4, 20, bark(12), { rough: 1.4 }); q.blob(0, 0, 7, 7, 24, 0.8, rings(0, 0, 3.4, hex('7a5f3d')), { id: 2 }); q.crease(0, 0, 6, 2, 0.5, -1.4, 2, hex('17100a')); q.crease(0, 0, -4, 5, 0.5, -1.4, 2, hex('17100a')); return q; }
export function straw() { const q = new Clay(56, 46), d = new Dice(561); for (let i = 0; i < 300; i++) { const a = d.in(0, TAU), r = Math.sqrt(d.next()), x = Math.cos(a) * r * 21, y = Math.sin(a) * r * 17, b = d.in(0, Math.PI), l = d.in(3, 7); q.limb(x - Math.cos(b) * l, y - Math.sin(b) * l * 0.8, 0.42, d.in(0.4, 2.4), x + Math.cos(b) * l, y + Math.sin(b) * l * 0.8, 0.3, d.in(0.4, 2.4), dim(mix(hex('6e5b2e'), hex('4a3a20'), d.next()), d.in(0.7, 1.15))); } soak(q, 5, 3, 9, 0.8, 5); return q; }
export function foam() { const q = new Clay(52, 14), d = new Dice(571); for (let i = 0; i < 70; i++) { const t = d.in(-1, 1), w = 1 - t * t; q.blob(t * 23, d.in(-1, 1) * 4.6 * w, d.in(0.8, 3), d.in(0.4, 1.1), 0, 0.8, dim(hex('a9b7b6'), d.in(0.55, 1)), { gloss: 0.7 }); } return q; }

// --- stations ---
export function workbench() {
  const q = new Clay(84, 40), d = new Dice(601);
  for (let i = 0; i < 4; i++) q.slab(0, -10 + i * 6.6, 36, 3.1, 8, 14, 0.7, grain(mix(hex('5f462a'), hex('4a3620'), d.next()), 110 + i), { id: 1, rough: 0.5 });
  q.slab(-30, 8, 5, 6, 20, 7, 1, steel, { id: 2, gloss: 0.7 }); q.limb(-30, 14, 1, 24, -30, 19, 1, 24, steel, { gloss: 0.9 }); q.limb(-34, 18.6, 0.8, 24, -26, 18.6, 0.8, 24, steel, { gloss: 0.9 });
  // A rifle in pieces, cartridges, a file, a lamp glass.
  q.limb(-14, -8, 1.2, 23, 18, -9.4, 1, 23, steel, { gloss: 0.9 }); q.path([[-22, -4, 2.6, 22], [-15, -2.6, 2, 22.4], [-9, -2.4, 1.4, 22.4]], grain(hex('6a4524'), 4), { gloss: 0.4 });
  for (let i = 0; i < 9; i++) { const x = -4 + (i % 5) * 2.7, y = 1 + Math.floor(i / 5) * 4; q.limb(x, y, 0.9, 22, x, y + 2.4, 0.9, 22, iron(hex('8a7034')), { gloss: 0.9 }); q.blob(x, y - 0.6, 0.8, 1, 22, 0.8, hex('6b5a50'), { gloss: 0.6 }); }
  q.limb(14, 7, 0.9, 22, 27, 9, 0.7, 22, steel, { gloss: 0.8 }); q.limb(27, 9, 1.4, 22, 32, 9.8, 1.4, 22, grain(hex('6d4826'), 7), { gloss: 0.3 }); q.slab(20, -2, 5, 3.4, 22, 0.8, 0.4, wool(hex('6b5c42')), { rough: 1 }, 0.4);
  soak(q, 10, 2, 5, 0.6, 5);
  return q;
}
export function grindstone() {
  const q = new Clay(56, 42), d = new Dice(611);
  for (const s of [-1, 1]) { q.limb(-20, s * 9, 2.2, 8, 20, s * 9, 2.2, 8, bark(6), { id: 1 }); q.limb(s * 18, -14, 2, 3, s * 18, 14, 2, 3, bark(7), { id: 1 }); }
  q.slab(0, 0, 15.5, 4.4, 8, 18, 3, (x, y) => dim(hex('7a766a'), 0.6 + fbm(x * 0.8, y * 0.8) * 0.5 + (Math.abs(y) < 1.4 ? 0.12 : 0)), { id: 2, rough: 1.2, gloss: 0.35 });
  q.limb(0, -13, 1.4, 17, 0, 15, 1.4, 17, steel, { id: 3, gloss: 0.8 }); q.path([[0, 15, 1.1, 17], [6, 16, 1.1, 19], [6, 19, 1.4, 19]], steel, { gloss: 0.8 });
  q.blob(-17, 0, 5.6, 5.6, 10, 5, iron(hex('4b4f50')), { gloss: 0.5 }); q.blob(-17, 0, 4.4, 4.4, 15, 0.2, hex('14181a'), { gloss: 1 });
  return q;
}
export function aidbox() {
  const q = new Clay(48, 36), d = new Dice(621);
  q.slab(0, 0, 18, 12, 4, 14, 1.4, (x, y) => dim(mix(hex('8a8672'), hex('5b4632'), smooth(0.55, 0.7, fbm(x * 0.2 + 5, y * 0.2))), 0.65 + fbm(x * 0.7, y * 0.7) * 0.4), { id: 1, gloss: 0.35 });
  for (const [w, h] of [[6.6, 2], [2, 6.6]] as const) q.slab(0, 0, w, h, 17.6, 0.8, 0.2, (x, y) => dim(hex('6a1511'), 0.7 + fbm(x * 0.8, y * 0.8) * 0.5), { id: 2 });
  for (const x of [-12, 12]) q.slab(x, 11.6, 2, 1.8, 10, 7, 0.5, steel, { gloss: 0.8 }); q.path([[-5, -11, 0.9, 16], [0, -14.4, 1.1, 18], [5, -11, 0.9, 16]], leather(hex('46301b')), { gloss: 0.3 });
  q.blob(14, -5, 3.4, 3.4, 17, 3, wool(hex('8d8871')), { id: 3 }); q.path([[16, -3, 1.4, 17], [20, 3, 1.3, 9], [21, 10, 1.2, 1]], wool(hex('8d8871')), { id: 3 }); soak(q, 19, 7, 5, 0.8, 1);
  return q;
}
/** A rolled bandage, end trailing. */
export function bandage() { const q = new Clay(22, 18); q.path([[2, 3, 1.8, 0.6], [7, 5, 1.8, 0.6], [9.4, 3, 1.4, 0.4]], wool(hex('a09a82')), { id: 1, round: 0.3 }); q.limb(-4, -3, 4, 1, -3, 4, 4, 1, (x, y, t) => dim(hex('aaa48c'), 0.75 + 0.2 * Math.sin(x * 4) + t.dome * 0.1), { id: 2 }); q.blob(-2, 1.6, 2, 1.7, 4.6, 0.7, hex('6b1512'), { id: 3 }); return q; }

// --- what grows on the weapons. Pale, so the game can tint each one ---
export function bud(seed: number) { const q = new Clay(12, 12), d = new Dice(640 + seed); for (let i = 0; i < 5 + seed; i++) { const a = d.in(0, TAU), r = d.in(0, 2.6), s = d.in(1, 2.1); q.blob(Math.cos(a) * r, Math.sin(a) * r, s, s * 0.9, 1, s, (x, y, t) => dim(hex('d8d2c4'), 0.55 + t.dome * 0.5 - (noise(x * 3, y * 3) > 0.7 ? 0.2 : 0)), { gloss: 0.7 }); } for (let i = 0; i < 4; i++) { const a = d.in(0, TAU); q.limb(0, 0, 0.6, 1, Math.cos(a) * 5, Math.sin(a) * 4, 0.2, 0.6, hex('a59d90'), { gloss: 0.6 }); } return q; }
export function sidearm() { const q = new Clay(34, 8); q.limb(-15, 0, 1.5, 2, 15, 0, 1.4, 2, steel, { gloss: 0.9 }); q.blob(15.2, 0, 0.8, 1, 2.6, 0.4, hex('050505')); for (const x of [-9, 4]) q.limb(x, -1.8, 0.7, 2.6, x, 1.8, 0.7, 2.6, leather(hex('46301b'))); return q; }
export function mouth() { const q = new Clay(18, 16), d = new Dice(651); q.blob(0, 0, 6.4, 5.2, 0.5, 4, meat, { gloss: 0.9, rough: 1.2 }); q.blob(2, 0, 3.6, 2.6, 4, 0.2, hex('160304'), { gloss: 1 }); for (let i = 0; i < 10; i++) { const a = i * TAU / 10; q.limb(2 + Math.cos(a) * 3.8, Math.sin(a) * 2.9, 0.7, 4.6, 2 + Math.cos(a) * 2, Math.sin(a) * 1.4, 0.2, 5.4, bone, { gloss: 0.6 }); } return q; }
export function lung() { const q = new Clay(30, 26), d = new Dice(661); for (const s of [-1, 1]) q.blob(0, s * 5, 11, 6.6, 0.5, 7, (x, y, t) => dim(mix(hex('6f5a34'), hex('5a2a22'), smooth(0.4, 0.7, fbm(x * 0.4, y * 0.4))), 0.7 + t.dome * 0.35), { gloss: 0.75, rough: 1.6 }); for (let i = 0; i < 8; i++) { const a = d.in(0, TAU); q.path([[0, 0, 0.7, 7.5], [Math.cos(a) * 5, Math.sin(a) * 5, 0.5, 8], [Math.cos(a) * 10, Math.sin(a) * 9, 0.25, 3]], hex('5c1715'), { gloss: 0.8 }); } for (let i = 0; i < 9; i++) q.blob(d.in(-8, 8), d.in(-9, 9), 0.9, 0.9, 6.4, 0.8, hex('0c0806')); return q; }
export function lens() { const q = new Clay(20, 18); q.blob(0, 0, 7, 6.6, 1, 4, iron(hex('6a5428')), { gloss: 0.8 }); q.blob(1.4, 0, 4.6, 4.8, 4, 2.4, (x, y) => mix([1, 0.95, 0.75], [1, 0.6, 0.2], smooth(0.5, 4.6, Math.hypot(x - 1.4, y))), { gloss: 1, glow: 1 }); q.path([[-6, 0, 1, 3], [-9, 3, 0.8, 2]], hex('5c1715'), { gloss: 0.8 }); return q; }
export function sawbar() { const q = new Clay(44, 16); q.slab(2, 0, 17, 3.4, 1, 2.4, 2, steel, { gloss: 0.9 }); q.slab(-14, 0, 6, 5.6, 1, 6, 2, iron(hex('6b3a1c')), { gloss: 0.5 }); for (let x = -8; x < 19; x += 3) for (const s of [-1, 1]) q.limb(x, s * 3.6, 0.9, 2, x + 1.8, s * 5, 0.3, 2, iron(hex('9aa0a2')), { gloss: 1 }); q.blob(18.6, 0, 2.4, 3.6, 1, 2.6, steel, { gloss: 0.9 }); return q; }
export function backblade() { const q = new Clay(16, 16); q.all((i, x, y) => { const v = (6 - y) / 11, f = 2 + 4 * v * v, u = x / f; if (v < 0 || v > 1 || Math.abs(u) > 1) return; const e = smooth(0.62, 0.95, v); put(q, i, 3.6 - 2.8 * v, dim(mix(hex('4b5054'), hex('c5ccd0'), e), 0.8 + noise(x, y) * 0.2), 0.5 + e * 0.5); }); return q; }
export function veins() { const q = new Clay(20, 20), d = new Dice(681); for (let i = 0; i < 8; i++) { const a = i * TAU / 8 + d.in(-0.3, 0.3); q.path([[0, 0, 1.1, 2], [Math.cos(a) * 4, Math.sin(a) * 4, 0.8, 2.6], [Math.cos(a + 0.4) * 8, Math.sin(a + 0.4) * 8, 0.25, 1.4]], hex('9a1f18'), { gloss: 1, glow: 0.12 }); } q.blob(0, 0, 2.6, 2.6, 1, 2.6, hex('8a1512'), { gloss: 1, glow: 0.15 }); return q; }
export function quill() { const q = new Clay(16, 6); q.path([[-6, 0, 1.1, 1.4], [0, 0.3, 0.8, 1.8], [7, 0, 0.2, 1]], bone, { gloss: 0.5 }); for (let i = 0; i < 4; i++) for (const s of [-1, 1]) q.limb(-1 + i * 1.7, 0, 0.35, 1.8, -3 + i * 1.7, s * 1.8, 0.12, 1.4, bone); return q; }
