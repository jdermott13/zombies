// The Home Screen icon. Sculpted like the rest of the art, but as single pictures 64 pixels square made to be read at a glance.
import { mkdirSync, writeFileSync } from 'node:fs';
import { Clay, Dice, FINE, clamp, dim, fbm, hex, mix, noise, smooth, type Fill, type Rgb } from './clay.ts';
import { bone, colony, meat, threads } from './figures.ts';
import { png } from './png.ts';

const SIDE = 64, N = SIDE * FINE;
interface Lamp { x: number; y: number; z: number; rgb: Rgb; /** Distance at which it has halved. */ reach: number; shadow?: boolean }
type Air = (x: number, y: number, c: Rgb, z: number) => Rgb;

/** Lights a sculpture at full fineness, casting real shadows, then shrinks it to pixels. */
function shoot(q: Clay, lamps: Lamp[], sky: Rgb, back: (x: number, y: number) => Rgb, air: Air = (_x, _y, c) => c, near = 1) {
  // `near` above 1 brings the picture closer.
  const f = q.fire({ rim: 0.7 }), out = new Float32Array(SIDE * SIDE * 3);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = ((i + 0.5) / FINE - SIDE / 2) / near, y = ((j + 0.5) / FINE - SIDE / 2) / near, k = Math.floor((y + SIDE / 2) * FINE) * N + Math.floor((x + SIDE / 2) * FINE), z = q.z[k];
    let c: Rgb;
    if (z < 0) c = back(x, y);
    else {
      const nx = f.form[k * 3] / 127.5 - 1, ny = f.form[k * 3 + 1] / 127.5 - 1, nz = Math.sqrt(Math.max(0.03, 1 - nx * nx - ny * ny));
      const a = [f.color[k * 3] / 255, f.color[k * 3 + 1] / 255, f.color[k * 3 + 2] / 255], v = a.map((e, n) => e * sky[n] * (0.4 + 0.6 * nz));
      for (const l of lamps) {
        const dx = l.x - x, dy = l.y - y, dz = l.z - z, d = Math.hypot(dx, dy, dz), nl = (nx * dx + ny * dy + nz * dz) / d;
        if (nl <= 0) continue;
        let lit = 1;
        if (l.shadow) for (let s = 0.6; s < 22; s += 0.5) {
          const px = Math.floor((x + dx / d * s + SIDE / 2) * FINE), py = Math.floor((y + dy / d * s + SIDE / 2) * FINE);
          if (px < 0 || py < 0 || px >= N || py >= N) break;
          lit = Math.min(lit, 1 - smooth(0, 1.4, q.z[py * N + px] - z - dz / d * s - 0.35));
          if (lit <= 0) break;
        }
        const power = lit / (1 + (d / l.reach) ** 2), hl = Math.hypot(dx / d, dy / d, dz / d + 1), spec = Math.max(0, (nx * dx / d + ny * dy / d + nz * (dz / d + 1)) / hl) ** 22 * q.gloss[k] * 0.7;
        for (let n = 0; n < 3; n++) v[n] += (a[n] * nl + spec) * l.rgb[n] * power;
      }
      for (let n = 0; n < 3; n++) v[n] += a[n] * q.glow[k] * 3;
      c = [v[0], v[1], v[2]];
    }
    c = air(x, y, c, z);
    const o = (Math.floor(j / FINE) * SIDE + Math.floor(i / FINE)) * 3;
    for (let n = 0; n < 3; n++) out[o + n] += clamp((c[n] / (c[n] + 0.62) * 1.5) ** 0.8) / (FINE * FINE);
  }
  return Uint8Array.from(out, (v) => clamp(v) * 255);
}

const skin: Fill = (x, y, t) => {
  const p = fbm(x * 0.16 + 9, y * 0.16 + 2), b = fbm(x * 0.45, y * 0.45 + 20);
  return dim(mix(mix(hex('7d7c62'), hex('565d4c'), smooth(0.35, 0.65, p)), hex('5e3a3a'), smooth(0.56, 0.74, b) * 0.7), 0.78 + noise(x * 2.4, y * 2.4) * 0.3 + t.dome * 0.06);
};

/** An infected face coming out of the dark: one eye catching the light, the other lost under the growth. */
export function face() {
  const q = new Clay(SIDE, SIDE), d = new Dice(77);
  // Neck and shoulders, mostly lost in the dark.
  q.blob(-2, 40, 34, 14, 0, 7, (x, y) => dim(hex('3a3026'), 0.6 + fbm(x * 0.5, y * 0.5) * 0.7), { rough: 2 });
  q.limb(-1, 18, 10, 2, -2, 34, 12, 2, skin, { id: 1, round: 0.6 });
  // Skull, cheekbones, and a jaw hanging too low.
  q.blob(0, -9, 20, 20.5, 2, 19, skin, { id: 1, rough: 0.8, gloss: 0.16 });
  q.blob(0, 5, 16.5, 17, 2, 16, skin, { id: 1, rough: 0.8, gloss: 0.16 });
  q.blob(-0.5, 17, 11, 11.5, 3, 13.5, skin, { id: 1, rough: 0.8, gloss: 0.16 });
  for (const s of [-1, 1]) {
    q.limb(s * 13.5, 1.5, 3.4, 11.5, s * 7, 4.6, 3, 15.5, skin, { id: 1, rough: 0.4, gloss: 0.2 });
    q.blob(s * 18.6, 0, 2.6, 5.4, 5, 5, skin, { id: 1 });
  }
  // Eye sockets, hollow cheeks and temples.
  q.shape((x, y, z, id) => {
    if (id !== 1) return z;
    let dz = 0;
    for (const s of [-1, 1]) {
      const e = Math.hypot((x - s * 7.6) / 5.6, (y + 3.6) / 4.7); dz -= 7.5 * (1 - smooth(0.35, 1.08, e));
      const c = Math.hypot((x - s * 11.5) / 4.6, (y - 11.5) / 6.5); dz -= 4.6 * (1 - smooth(0.1, 1.1, c));
      const t = Math.hypot((x - s * 16.5) / 4, (y + 10) / 7); dz -= 2.6 * (1 - smooth(0.1, 1.1, t));
    }
    return Math.max(0.2, z + dz);
  });
  q.paint((x, y, c, _z, id) => {
    if (id !== 1) return undefined;
    let k = 0; for (const s of [-1, 1]) k = Math.max(k, 1 - smooth(0.45, 1.15, Math.hypot((x - s * 7.6) / 5.8, (y + 3.4) / 5)));
    return mix(c, hex('1d0d0d'), k * 0.9);
  });
  // Heavy brow, pulled down in the middle.
  for (const s of [-1, 1]) q.path([[s * 2.4, -6.6, 2.1, 19], [s * 8, -9.4, 2.3, 17.6], [s * 14, -7.6, 1.7, 12]], skin, { id: 1, gloss: 0.18, rough: 0.4 });
  q.path([[-12, -14.5, 0.5, 14], [-5, -13.4, 0.5, 17], [1, -14.6, 0.5, 18]], dim(hex('565d4c'), 0.55), { id: 1 }); q.crease(-9, -18.4, 0, -17.6, 0.8, -1, 1);
  for (const s of [-1, 1]) q.crease(s * 1.4, -11, s * 2, -5, 0.7, -1.4, 1);
  // Nose, rotted back to the hole.
  q.limb(0, -5, 1.7, 17.5, 0, 3.6, 2.5, 20, skin, { id: 1, gloss: 0.25, rough: 0.3 });
  for (const s of [-1, 1]) q.blob(s * 1.5, 5.2, 1.25, 1.9, 19.6, 1.2, hex('140607'), { id: 8 });
  // The mouth: lips gone, teeth bared to the gum.
  q.all((i, x, y) => {
    if (q.z[i] < 0) return;
    const drop = smooth(-9, 9, x) * 2.2, e = Math.hypot((x + 0.2) / 7.9, (y - 15.6 - drop * 0.5) / (5.6 + drop * 0.6)) + (noise(x * 0.6, y * 0.6) - 0.5) * 0.3;
    if (e < 1) { q.z[i] -= 6.5 * Math.sqrt(1 - e * e); q.rgb.set(hex('1c0506'), i * 3); q.gloss[i] = 0.8; q.id[i] = 7; }
    else if (e < 1.42) { const k = 1 - smooth(1.05, 1.42, e); q.rgb.set(mix([q.rgb[i * 3], q.rgb[i * 3 + 1], q.rgb[i * 3 + 2]], dim(meat(x, y, { along: 0, across: 0, dome: 0.4 }), 0.55), 0.35 + k * 0.6), i * 3); q.gloss[i] = 0.5 * k; q.z[i] -= k * 0.8; }
  });
  // Square human teeth, long at the root where the gum has drawn back. Some are missing.
  for (let i = 0; i < 7; i++) {
    const x = -5.7 + i * 1.9, top = 11.2 + x * x * 0.03, wide = i > 1 && i < 5 ? 0.98 : 0.86, stain = dim(mix(hex('a3946c'), hex('6b4a2a'), d.next() * 0.7), i > 4 ? 0.7 : 1);
    if (i !== 5) q.slab(x, top + 1.7, wide, i === 4 ? 1.3 : 2.1, 11.6, 2.2, 0.7, (px, py) => mix(hex('4a1512'), stain, smooth(top - 0.4, top + 1, py) * (0.8 + noise(px * 2, py * 2) * 0.2)), { id: 6, gloss: 0.5 });
    if (i === 2 || i === 6) continue;
    const low = 20.4 + x * 0.12 - x * x * 0.05; q.slab(x * 0.88, low - 1.2, 0.82, 1.5, 10.8, 2, 0.6, (px, py) => mix(hex('4a1512'), dim(stain, 0.85), smooth(low + 0.4, low - 0.8, py) * (0.8 + noise(px * 2, py * 2) * 0.2)), { id: 6, gloss: 0.5 });
  }
  // One eye, clouded, throwing the light back.
  q.blob(-7.4, -3.2, 2.9, 2.2, 9.4, 2.4, hex('b07a2c'), { id: 9, gloss: 1, glow: 0.3 });
  q.blob(-6.9, -3.2, 1.3, 1.3, 11.2, 1.2, hex('ffd27a'), { id: 9, gloss: 1, glow: 1 });
  q.path([[-11, -4.6, 0.9, 12.4], [-7.4, -5.9, 1.1, 14], [-4, -4.4, 0.9, 14]], skin, { id: 1 });
  // The skull has opened on the other side, and shelves of fungus climb out of it over the eye.
  q.all((i, x, y) => {
    if (q.z[i] < 0 || q.id[i] === 6) return;
    const h = Math.hypot((x - 13) / 9.6, (y + 11) / 13.5) + (fbm(x * 0.3 + 3, y * 0.3) - 0.5) * 0.6;
    if (h < 0.85) { q.z[i] -= 2.4; q.rgb.set(meat(x, y, { along: 0, across: 0, dome: 0.55 }), i * 3); q.gloss[i] = 0.85; q.id[i] = 7; }
    else if (h < 0.98) { q.z[i] += 0.8; q.rgb.set(hex('6d5a40'), i * 3); }
    else if (h < 1.4) { const k = (1 - smooth(0.98, 1.4, h)) * 0.8; for (let e = 0; e < 3; e++) q.rgb[i * 3 + e] = q.rgb[i * 3 + e] * (1 - k) + [0.2, 0.04, 0.035][e] * k; }
  });
  colony(q, [[7, -18, 5.4], [13.5, -14, 7], [17.5, -6, 6], [9.5, -8.6, 5.6], [15, 1, 4.6], [9, -2.4, 4.2], [2.5, -23, 4], [18, -20, 5]], 13, d);
  threads(q, 9, 5, 5, 11, 9, d, hex('4a1a16'));
  // Wet hair.
  for (let i = 0; i < 70; i++) { const x = d.in(-17, 2), y = -29 + ((x + 5) / 13) ** 2 * 6 + d.in(-1, 3), l = d.in(5, 15), z = 15 - ((x + 2) / 9) ** 2; q.path([[x, y, 0.55, 8], [x - 1 + d.in(-1, 1), y + l * 0.5, 0.45, Math.max(4, z)], [x - 1.4 + d.in(-2, 2), y + l, 0.2, Math.max(4, z + 1.5)]], dim(mix(hex('17130f'), hex('4a3a27'), d.next()), d.in(0.7, 1.1)), { id: 5, gloss: 0.35 }); }
  // Blood down the chin.
  q.paint((x, y, c, _z, id) => { const k = smooth(19, 24, y) * smooth(0.42, 0.58, fbm(x * 0.42 + 6, y * 0.05)) * (1 - smooth(6, 11, Math.abs(x))); return id === 1 && k > 0 ? mix(c, hex('4a0b0a'), k * 0.9) : undefined; });
  const fog = (x: number, y: number): Rgb => mix(hex('050908'), hex('1b2b28'), smooth(0.25, 0.8, fbm(x * 0.05 + 3, y * 0.08)) * smooth(40, -10, Math.hypot(x + 14, y - 4)));
  return shoot(q, [
    { x: -52, y: 14, z: 34, rgb: [2.9, 2.3, 1.5], reach: 42, shadow: true },
    { x: 46, y: -26, z: 14, rgb: [0.45, 0.85, 0.75], reach: 44 },
  ], [0.07, 0.1, 0.11], fog, (x, y, c) => {
    const e = Math.hypot(x + 7.3, y + 3.4), g = 0.13 * Math.exp(-((e / 4.5) ** 2)) + 0.06 * Math.exp(-((e / 12) ** 2));
    return [c[0] + g, c[1] + g * 0.6, c[2] + g * 0.16];
  }, 1.12);
}

const steel: Fill = (x, y) => dim(mix(hex('4d5358'), hex('5b3823'), smooth(0.5, 0.74, fbm(x * 0.22 + 4, y * 0.22)) * 0.8), 0.72 + noise(x * 1.8, y * 1.8) * 0.4);
/** The hatchet sunk in a stump, seen from above, in a pool of flashlight. */
export function stump() {
  const q = new Clay(SIDE, SIDE), d = new Dice(12);
  const rings = (x: number, y: number) => { const a = Math.atan2(y - 6, x + 3), r = Math.hypot(x + 3, y - 6) * (1 + 0.05 * Math.sin(a * 3 + 1) + 0.03 * Math.sin(a * 7)); return { a, r }; };
  q.all((i, x, y) => {
    const { a, r } = rings(x, y), rim = 25 + (noise(a * 5 + 40, 2) - 0.5) * 3.4;
    if (r > rim + 4.5) return;
    if (r > rim) { q.z[i] = 4 + (rim + 4.5 - r) * 0.7 + noise(a * 16 + 50, r * 0.5) * 3; q.rgb.set(dim(hex('3d3025'), 0.5 + noise(a * 16 + 50, r * 0.5) * 0.9), i * 3); return; }
    const w = (Math.sin(r * 2 + (fbm(x * 0.12, y * 0.12) - 0.5) * 4) + 1) / 2;
    q.z[i] = 8 + w * 0.5 + (fbm(x * 0.8, y * 0.8) - 0.5) * 0.9; q.id[i] = 1; q.gloss[i] = 0.06;
    q.rgb.set(dim(mix(hex('8d6b41'), hex('553a22'), w * 0.5 + 0.12 + smooth(18, 26, r) * 0.3), 0.6 + noise(x * 2, y * 2) * 0.35), i * 3);
  });
  for (let i = 0; i < 7; i++) { const a = d.in(0, 6.28), r = d.in(14, 24); q.crease(-3 + Math.cos(a) * 3, 6 + Math.sin(a) * 3, -3 + Math.cos(a) * r, 6 + Math.sin(a) * r, 0.55, -2.4, 1, hex('1c120b'), 0.9); }
  // Blood soaked into the grain round the bite.
  q.all((i, x, y) => { if (q.z[i] < 0) return; const h = Math.hypot((x + 9) / 14, (y - 6) / 12) + (fbm(x * 0.2 + 8, y * 0.2) - 0.5) * 1.3; if (h < 1) { const k = 1 - smooth(0.6, 1, h); for (let e = 0; e < 3; e++) q.rgb[i * 3 + e] = q.rgb[i * 3 + e] * (1 - k * 0.92) + [0.33, 0.025, 0.02][e] * k * 0.92; q.gloss[i] = k * 0.95; q.z[i] += k * 0.4; } });
  // Haft, rising up toward the corner.
  q.path([[-8, 1, 2.5, 13], [4, -9.4, 2.4, 16], [16, -18, 2.6, 19], [27, -28.5, 3.4, 22]], (x, y, t) => dim(mix(hex('8a5a30'), hex('4c2e18'), smooth(0.3, 0.75, fbm((x + y) * 0.12, (x - y) * 1.1))), 0.78 + t.dome * 0.3), { id: 3, gloss: 0.4 });
  for (let i = 0; i < 6; i++) { const x = 15 + i * 1.7, y = -17.2 - i * 1.5; q.limb(x - 2, y - 2.3, 1, 21, x + 2, y + 2.3, 1, 21, dim(hex('7a6a50'), i % 2 ? 0.7 : 1.05), { id: 4 }); }
  // Head in profile: square poll on top, narrow at the eye, then a long flared bit driven into the wood.
  const a = Math.atan2(-9.4, 12), cs = Math.cos(a), sn = Math.sin(a);
  q.all((i, x, y) => {
    const u = (x + 7) * cs + (y - 0.4) * sn, v = -(x + 7) * sn + (y - 0.4) * cs, t = (v + 8) / 25, up = 5.2 + 3.4 * smooth(0.5, 1, t) ** 1.5, down = 5.2 + 9 * smooth(0.36, 1, t) ** 1.25, half = u > 0 ? up : down;
    if (t < 0 || t > 1 || Math.abs(u) > half || v > 17 - 0.02 * (u + 2.5) ** 2) return;
    const edge = smooth(11, 13.4, v + 0.022 * (u + 2.5) ** 2), z = 18.5 - 8.2 * smooth(0.36, 1, t) - Math.abs(u / half) ** 6 * 1.6;
    if (z < q.z[i]) return;
    q.z[i] = z; q.id[i] = 2; q.gloss[i] = 0.45 + edge * 0.55; q.rgb.set(mix(steel(x, y, { along: 0, across: 0, dome: 1 }), hex('cfd5d6'), edge * 0.9), i * 3);
    if (fbm(x * 0.24 + 5, y * 0.24 + 1) + edge * 0.1 + t * 0.2 > 0.7) { q.rgb.set(hex('540c0a'), i * 3); q.gloss[i] = 0.9; }
  });
  q.slab(-7.3, 0.6, 3, 2, 18.4, 1, 0.6, (x, y) => dim(hex('6d4826'), 0.7 + noise(x * 2, y * 2) * 0.5), { id: 3 }, a);
  const dirt = (x: number, y: number): Rgb => dim(mix(hex('1d1a12'), hex('27301d'), smooth(0.4, 0.6, fbm(x * 0.2, y * 0.2))), 0.25 + noise(x * 1.2, y * 1.2) * 0.4);
  return shoot(q, [
    { x: -30, y: -26, z: 44, rgb: [3.6, 3, 2.1], reach: 40, shadow: true },
  ], [0.08, 0.11, 0.13], dirt, (x, y, c) => dim(c, 1 - 0.72 * smooth(22, 44, Math.hypot(x + 6, y + 2))));
}

/** A beam through the pines, with something standing in it. */
export function beam() {
  const out = new Clay(SIDE, SIDE), d = new Dice(4), fig = new Float32Array(N * N), far = new Float32Array(N * N);
  const body = new Clay(SIDE, SIDE), put = hex('000000');
  // A man standing wrong: one shoulder dropped, head over, arms too long, growth on his back.
  body.blob(3.2, -14.4, 2.5, 3.3, 1, 4, put, {}, 0.5); body.limb(1.2, -10, 1.3, 1, 2.6, -13, 1.3, 1, put);
  body.path([[0.2, -7.6, 3.4, 1], [-0.6, -1, 3.9, 1], [-0.2, 5, 3, 1], [0, 9.6, 3.3, 1]], put, { rough: 0.6 });
  body.path([[-5.4, -9, 1.7, 1], [0, -9.6, 2.2, 1], [5.6, -6.6, 1.6, 1]], put);
  body.path([[-5.6, -8.8, 1.7, 1], [-8.4, -0.4, 1.35, 1], [-7.4, 9.4, 0.95, 1]], put); body.path([[5.8, -6.4, 1.6, 1], [8.8, 2.6, 1.25, 1], [8.4, 13.6, 0.9, 1]], put);
  for (let i = 0; i < 4; i++) { body.limb(-7.4, 9.6, 0.7, 1, -9 + i * 1.2, 14.6 - Math.abs(i - 1.5) * 0.7, 0.4, 1, put); body.limb(8.4, 13.6, 0.7, 1, 6.8 + i * 1.2, 18.8 - Math.abs(i - 1.5) * 0.7, 0.4, 1, put); }
  body.path([[-1.7, 9.6, 2, 1], [-3, 18, 1.55, 1], [-3.2, 27, 1.2, 1]], put); body.limb(-3.2, 27, 1, 1, -5.4, 27.8, 0.8, 1, put); body.path([[1.7, 9.6, 2, 1], [4, 17.6, 1.5, 1], [2.8, 26, 1.2, 1]], put); body.limb(2.8, 26, 1, 1, 5, 27, 0.8, 1, put);
  // Shirt tails in rags, and shelves of growth along the high shoulder.
  for (const [x, y, l] of [[-3.4, 9, 4], [-1, 10, 3], [2.8, 9, 5], [4, 8, 3]]) body.limb(x, y, 1, 1, x * 1.25, y + l, 0.3, 1, put);
  for (const [x, y, r] of [[-5.6, -10.6, 2], [-3, -12, 1.7], [-7.2, -8.2, 1.7]]) body.blob(x, y, r * 1.3, r * 0.6, 1, 2, put, {}, -0.5);
  body.each(-32, -32, 32, 32, (i) => { fig[i] = body.z[i] >= 0 ? 1 : 0; });
  const pines = new Clay(SIDE, SIDE);
  for (const [x, w] of [[-29, 4.6], [28.5, 5.2], [-19, 2.4], [20, 2]] as const) { pines.limb(x, -34, w * 0.8, 1, x + d.in(-1, 1), 34, w, 1, put, { rough: 0.5 }); for (let i = 0; i < 9; i++) { const y = -31 + i * d.in(3, 5), s = i % 2 ? 1 : -1; pines.limb(x, y, 0.7, 1, x + s * d.in(5, 10), y + d.in(1, 5), 0.2, 1, put); } }
  pines.all((i) => { far[i] = pines.z[i] >= 0 ? 1 : 0; });
  out.all((i, x, y) => {
    const from = Math.hypot(x, (y - 6) * 0.86), fog = fbm(x * 0.06 + 2, y * 0.11 + 5), l = Math.exp(-((from / 21) ** 2)) * (0.72 + fog * 0.6);
    let c = mix(hex('081210'), hex('d9c08a'), l);
    if (y > 25) c = dim(c, 0.55 + noise(x * 0.8, y * 2) * 0.25);
    if (far[i]) c = mix(hex('030605'), c, 0.1);
    if (fig[i]) c = mix(hex('0a0b09'), c, 0.05 + 0.1 * smooth(8, 28, y));
    out.z[i] = -1; out.rgb.set(c, i * 3);
  });
  return shoot(out, [], [0, 0, 0], (x, y) => { const i = Math.floor((y + 32) * FINE) * N + Math.floor((x + 32) * FINE); return [out.rgb[i * 3], out.rgb[i * 3 + 1], out.rgb[i * 3 + 2]]; }, (x, y, c) => {
    let g = 0; for (const [ex, ey] of [[2.3, -14.6], [4.5, -13.5]]) g += Math.exp(-(((x - ex) ** 2 + (y - ey) ** 2) / 0.34)) * 1.9 + Math.exp(-(((x - ex) ** 2 + (y - ey) ** 2) / 4)) * 0.05;
    return [c[0] + g, c[1] + g * 0.62, c[2] + g * 0.14];
  }, 1.12);
}

/** Whole pixels only: each one becomes a square block. The iPhone's size trims two pixels off every side. */
export function sized(rgb: Uint8Array, size: number) {
  const side = size % SIDE ? 60 : SIDE, trim = (SIDE - side) / 2, k = size / side, out = new Uint8Array(size * size * 3);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const s = ((Math.floor(y / k) + trim) * SIDE + Math.floor(x / k) + trim) * 3; out.set(rgb.subarray(s, s + 3), (y * size + x) * 3); }
  return png(out, size, size);
}
if (process.argv[1]?.endsWith('icon.ts')) {
  mkdirSync('/tmp/icon', { recursive: true });
  for (const [name, draw] of Object.entries({ face, stump, beam })) { const p = draw(); writeFileSync(`/tmp/icon/${name}-512.png`, sized(p, 512)); writeFileSync(`/tmp/icon/${name}-180.png`, sized(p, 180)); }
}
