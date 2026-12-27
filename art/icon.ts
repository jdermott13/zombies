// The Home Screen icon. Sculpted like the rest of the art, but as single pictures 64 pixels square made to be read at a glance.
import { Clay, Dice, FINE, clamp, dim, fbm, hex, mix, noise, smooth, type Fill, type Rgb } from './clay.ts';
import { png } from './png.ts';

const SIDE = 64, N = SIDE * FINE;
interface Lamp { x: number; y: number; z: number; rgb: Rgb; /** Distance at which it has halved. */ reach: number; shadow?: boolean }
type Air = (x: number, y: number, c: Rgb, z: number) => Rgb;

/** Lights a sculpture at full fineness, casting real shadows, then shrinks it to pixels. */
function shoot(q: Clay, lamps: Lamp[], sky: Rgb, back: (x: number, y: number) => Rgb, air: Air = (_x, _y, c) => c) {
  const f = q.fire({ rim: 0.7 }), out = new Float32Array(SIDE * SIDE * 3);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = j * N + i, x = (i + 0.5) / FINE - SIDE / 2, y = (j + 0.5) / FINE - SIDE / 2, z = q.z[k];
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

/** Whole pixels only: each one becomes a square block. The iPhone's size trims two pixels off every side. */
export function sized(rgb: Uint8Array, size: number) {
  const side = size % SIDE ? 60 : SIDE, trim = (SIDE - side) / 2, k = size / side, out = new Uint8Array(size * size * 3);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const s = ((Math.floor(y / k) + trim) * SIDE + Math.floor(x / k) + trim) * 3; out.set(rgb.subarray(s, s + 3), (y * size + x) * 3); }
  return png(out, size, size);
}
