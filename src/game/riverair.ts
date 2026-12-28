import type { Renderer } from '../core/renderer';
import { TAU, clamp } from '../core/math';
import { ease } from './motion';

type Rgb = readonly [number, number, number];
const BILE: Rgb = [0.17, 0.16, 0.085], RED: Rgb = [0.1, 0.01, 0.009], WET: Rgb = [0.13, 0.012, 0.01], FROTH: Rgb = [0.24, 0.21, 0.13];
/** The same number every time for the same piece of the same burst. */
const pick = (seed: number, i: number) => { const v = Math.sin(seed * 91.7 + i * 12.9898) * 43758.5453; return v - Math.floor(v); };

/** Gas finding its way out through the skin while a body fills, harder and harder. */
export function drawSwells(gfx: Renderer, cam: { x: number; y: number }, all: readonly { x: number; y: number; t: number }[]) {
  for (const q of all) for (let i = 0; i < 7; i++) {
    const a = i * 2.4 + q.x, start = i * 0.09, k = (q.t - start) / 0.4;
    if (k <= 0 || k >= 1) continue;
    const d = 16 + 30 * ease(k), x = q.x - cam.x + Math.cos(a) * d, y = q.y - cam.y + Math.sin(a) * d;
    gfx.air.add('puff', { x, y, hw: 5 + 8 * k, hh: 3 + 6 * k, rot: a, c: BILE, alpha: 0.8 * (1 - k), age: k, own: 0.05, seed: i * 0.17, z: 40, layer: 1 });
  }
}
/** A burst: spray that goes as far as it hurts, a cloud that rolls out behind it, and a red mist left hanging. */
export function drawBlasts(gfx: Renderer, cam: { x: number; y: number }, all: readonly { x: number; y: number; t: number; seed: number }[]) {
  const { air } = gfx;
  for (const { x: wx, y: wy, t, seed } of all) {
    const x = wx - cam.x, y = wy - cam.y;
    // Everything wet leaves at once, fast, and is spent by the edge of its reach.
    if (t < 0.34) for (let i = 0; i < 64; i++) {
      const a = i * TAU / 64 + (pick(seed, i) - 0.5) * 0.22, far = 46 + 44 * pick(seed, i + 50), k = clamp(t / (0.2 + 0.14 * pick(seed, i + 90)), 0, 1), d = 10 + far * (1 - (1 - k) ** 2.4);
      if (k < 1) air.add('streak', { x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, hw: 3 + 15 * (1 - k) * (0.5 + pick(seed, i + 70)), hh: 0.8 + 1.1 * pick(seed, i + 20), rot: a, c: i % 4 ? WET : FROTH, alpha: 0.95, own: 0.06, z: 60, layer: 2 });
    }
    for (let i = 0; i < 15; i++) {
      const a = i * 2.4 + seed * 6, r = Math.sqrt((i + 0.5) / 15), late = 0.55 + 0.45 * pick(seed, i + 130), k = clamp(t / (1.45 * late), 0, 1);
      if (k >= 1) continue;
      const d = r * 62 * (1 - (1 - Math.min(1, t / 0.38)) ** 3) + t * 5, red = i % 3 === 0;
      air.add('puff', { x: x + Math.cos(a) * d, y: y + Math.sin(a) * d - t * 3, hw: 15 + 20 * ease(t * 2.4), hh: 14 + 18 * ease(t * 2.4), rot: a, c: red ? RED : BILE, alpha: (red ? 0.95 : 0.8) * (1 - k * k), age: k * 0.9, own: 0.04, seed: seed + i * 0.13, z: 46, layer: 1 });
    }
  }
}
