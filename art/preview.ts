// Lights a few parts the way the game does, enlarged, to judge the sculpting.
import { writeFileSync } from 'node:fs';
import { png } from './png.ts';
import { type Clay, clamp, type Rgb } from './clay.ts';
import * as F from './figures.ts';
interface Put { c: Clay; x: number; y: number; a: number; flip?: boolean; sx?: number; z: number }
export function scene(w: number, h: number, puts: Put[], zoom: number, light: [number, number, number], bg: Rgb = [0.13, 0.12, 0.1]) {
  const n = w * h, C = new Float32Array(n * 3), N = new Float32Array(n * 2), Z = new Float32Array(n), G = new Float32Array(n), E = new Float32Array(n);
  for (let i = 0; i < n; i++) C.set(bg.map((v) => v * (0.9 + 0.2 * Math.random())) as number[], i * 3);
  const cache = new Map<Clay, ReturnType<Clay['fire']>>();
  for (const p of puts) {
    if (!cache.has(p.c)) cache.set(p.c, p.c.fire());
    const f = cache.get(p.c)!, cs = Math.cos(p.a), sn = Math.sin(p.a), fl = p.flip ? -1 : 1, sx = p.sx ?? 1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let cov = 0, m = 0; const a = [0, 0, 0, 0, 0, 0, 0, 0];
      for (let k = 0; k < 16; k++) {
        const dx = x + ((k & 3) + 0.5) / 4 - p.x, dy = y + ((k >> 2) + 0.5) / 4 - p.y, u = (dx * cs + dy * sn) / sx + p.c.w / 2, v = (dy * cs - dx * sn) * fl + p.c.h / 2;
        const i = Math.floor(u * 4), j = Math.floor(v * 4); m++;
        if (i < 0 || j < 0 || i >= f.cols || j >= f.rows) continue;
        const q = (j * f.cols + i) * 3; if (!f.extra[q + 2]) continue; cov++;
        for (let e = 0; e < 3; e++) { a[e] += f.color[q + e] / 255; a[3 + e] += f.form[q + e] / 255; } a[6] += f.extra[q] / 255; a[7] += f.extra[q + 1] / 255;
      }
      if (cov < m / 2) continue;
      const i = y * w + x, nx = a[3] / cov * 2 - 1, ny = (a[4] / cov * 2 - 1) * fl;
      for (let e = 0; e < 3; e++) C[i * 3 + e] = a[e] / cov;
      N[i * 2] = nx * cs - ny * sn; N[i * 2 + 1] = nx * sn + ny * cs; Z[i] = p.z + a[5] / cov * 64; G[i] = a[6] / cov; E[i] = a[7] / cov;
    }
  }
  const out = new Uint8Array(n * 3 * zoom * zoom);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, nx = N[i * 2], ny = N[i * 2 + 1], nz = Math.sqrt(Math.max(0.05, 1 - nx * nx - ny * ny)), lx = light[0] - x, ly = light[1] - y, lz = light[2] - Z[i], l = Math.hypot(lx, ly, lz), nl = Math.max(0, (nx * lx + ny * ly + nz * lz) / l);
    const spec = Math.pow(Math.max(0, (nx * lx / l + ny * ly / l + nz * (lz / l + 1)) / Math.hypot(lx / l, ly / l, lz / l + 1)), 26) * G[i];
    for (let e = 0; e < 3; e++) {
      let v = C[i * 3 + e] * ([0.24, 0.32, 0.4][e] * (0.5 + 0.5 * nz) + nl * [1.55, 1.36, 1.05][e]) + spec * 0.9 * [1, 0.88, 0.66][e] + C[i * 3 + e] * E[i] * 2;
      v = clamp(Math.pow(v / (v + 0.62) * 1.5, 0.78));
      for (let b = 0; b < zoom; b++) for (let d = 0; d < zoom; d++) out[((y * zoom + b) * w * zoom + x * zoom + d) * 3 + e] = v * 255;
    }
  }
  return png(out, w * zoom, h * zoom);
}
const sh = { t: F.shamblerTorso(), h: F.shamblerHead(), u: F.shamblerUpper(), f: F.shamblerFore(), b: F.boot([0.17, 0.18, 0.2], [0.2, 0.14, 0.09], 3, true) };
const pl = { t: F.playerTorso(), h: F.playerHead(), u: F.playerUpper(), f: F.playerFore(), b: F.boot([0.2, 0.2, 0.17], [0.25, 0.16, 0.09], 8), r: F.rifle(), k: F.hatchet() };
const put = (x: number, y: number, a: number, list: [Clay, number, number, number, number, boolean?, number?][]): Put[] => list.map(([c, fx, fy, r, z, flip, sx]) => ({ c, x: x + fx * Math.cos(a) - fy * Math.sin(a), y: y + fx * Math.sin(a) + fy * Math.cos(a), a: a + r, z, flip, sx }));
const shambler = (x: number, y: number, a: number) => put(x, y, a, [[sh.b, 2, -6, 0, 0], [sh.b, -7, 6, 0, 0, true], [sh.u, 6, -17, 0.25, 12], [sh.f, 22, -13, 0.1, 12], [sh.u, 6, 17, -0.3, 12, true], [sh.f, 21, 11, -0.2, 12, true], [sh.t, 0, 0, 0, 13], [sh.h, 9, 0, 0.12, 20]]);
const player = (x: number, y: number, a: number) => put(x, y, a, [[pl.b, 6, -6, 0, 0], [pl.b, -5, 6, 0, 0, true], [pl.u, 6, 14, -0.5, 12, true], [pl.f, 13, 9, -0.35, 12, true], [pl.r, 26, 5, 0, 16], [pl.u, 9, -14, 0.3, 12], [pl.f, 21, -5, 0.75, 14], [pl.t, 0, 0, 0, 13], [pl.h, 3, 0, 0, 21]]);
if (process.argv[1].endsWith("preview.ts")) writeFileSync('/tmp/a1.png', scene(210, 78, [...player(40, 38, 0), ...shambler(112, 38, 0), ...shambler(172, 38, 2.4)], 9, [90, -40, 60]));
const all: [Clay, number, number][] = [[pl.t, 28, 30], [sh.t, 86, 32], [pl.h, 132, 16], [sh.h, 164, 16], [pl.u, 130, 42], [pl.f, 158, 42], [sh.u, 130, 60], [sh.f, 162, 60], [pl.r, 34, 70], [pl.k, 90, 74], [pl.b, 200, 14], [sh.b, 200, 32], [F.bloom(), 200, 56], [F.stub(), 126, 78], [F.chunk(1), 144, 78], [F.chunk(2), 160, 78]];
if (process.argv[1].endsWith("preview.ts")) writeFileSync('/tmp/a2.png', scene(220, 88, all.map(([c, x, y]) => ({ c, x, y, a: 0, z: 5 })), 9, [60, -50, 70]));
