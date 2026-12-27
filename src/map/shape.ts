import type { Rng } from '../core/math';
import type { Pt } from './world';

export type Noise = (x: number, y: number) => number;
/** Smooth random values from 0 to 1, about one bump per unit. */
export function makeNoise(rng: Rng): Noise {
  const n = 64, v = Float32Array.from({ length: n * n }, () => rng.next());
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), w = fy * fy * (3 - 2 * fy);
    const at = (i: number, j: number) => v[(j & 63) * n + (i & 63)];
    return (at(xi, yi) * (1 - u) + at(xi + 1, yi) * u) * (1 - w) + (at(xi, yi + 1) * (1 - u) + at(xi + 1, yi + 1) * u) * w;
  };
}

export const gap = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);
/** Rounds the corners off a line, then spaces its points evenly. */
export function smooth(pts: Pt[], step: number, passes = 3): Pt[] {
  for (let k = 0; k < passes; k++) {
    const out = [pts[0]];
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[i], b = pts[i + 1];
      out.push({ x: a.x * 0.75 + b.x * 0.25, y: a.y * 0.75 + b.y * 0.25 }, { x: a.x * 0.25 + b.x * 0.75, y: a.y * 0.25 + b.y * 0.75 });
    }
    out.push(pts[pts.length - 1]);
    pts = out;
  }
  const out = [pts[0]];
  let left = step;
  for (let i = 0; i + 1 < pts.length; i++) {
    let a = pts[i];
    const b = pts[i + 1];
    for (let d = gap(a, b); d >= left; d = gap(a, b)) {
      a = { x: a.x + (b.x - a.x) * left / d, y: a.y + (b.y - a.y) * left / d };
      out.push(a);
      left = step;
    }
    left -= gap(a, b);
  }
  return out;
}
/** Pushes a line from side to side, leaving its ends alone. */
export function wobble(pts: Pt[], amount: number, wave: number, phase: number): Pt[] {
  let d = 0;
  const total = length(pts);
  return pts.map((p, i) => {
    if (i) d += gap(p, pts[i - 1]);
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = gap(a, b) || 1, fade = Math.min(1, d / 160, (total - d) / 160);
    const o = (Math.sin(d / wave * 6.283 + phase) + 0.5 * Math.sin(d / wave * 2.61 + phase * 2)) * amount * Math.max(0, fade);
    return { x: p.x - (b.y - a.y) / l * o, y: p.y + (b.x - a.x) / l * o };
  });
}
export const length = (pts: readonly Pt[]) => pts.reduce((n, p, i) => i ? n + gap(p, pts[i - 1]) : 0, 0);
export function nearest(pts: readonly Pt[], p: Pt) {
  let i = 0, d = Infinity;
  pts.forEach((q, k) => { const e = gap(p, q); if (e < d) { d = e; i = k; } });
  return { i, d };
}
/** The longest stretch of a line that stays within `slack` of straight. */
export function straightest(pts: readonly Pt[], slack: number) {
  let best = 0;
  for (let i = 0, j = 1; i < pts.length - 1; i++) {
    for (j = Math.max(j, i + 1); j < pts.length; j++) {
      const a = pts[i], b = pts[j], l = gap(a, b) || 1;
      let ok = true;
      for (let k = i + 1; k < j && ok; k++) ok = Math.abs((pts[k].x - a.x) * (b.y - a.y) - (pts[k].y - a.y) * (b.x - a.x)) / l < slack;
      if (!ok) break;
      best = Math.max(best, l);
    }
  }
  return best;
}

/** Signed distance to the edge of a mask, in cells: positive inside it. */
export function signedDistance(mask: Uint8Array, cols: number, rows: number) {
  const edt = (want: number) => {
    const INF = 1e9, out = new Float32Array(mask.length), n = Math.max(cols, rows), f = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
    const line = (from: number, step: number, count: number) => {
      for (let i = 0; i < count; i++) f[i] = out[from + i * step];
      let k = 0;
      v[0] = 0; z[0] = -INF; z[1] = INF;
      for (let q = 1; q < count; q++) {
        let s = (f[q] + q * q - f[v[k]] - v[k] * v[k]) / (2 * q - 2 * v[k]);
        while (s <= z[k]) { k--; s = (f[q] + q * q - f[v[k]] - v[k] * v[k]) / (2 * q - 2 * v[k]); }
        v[++k] = q; z[k] = s; z[k + 1] = INF;
      }
      k = 0;
      for (let q = 0; q < count; q++) { while (z[k + 1] < q) k++; out[from + q * step] = (q - v[k]) ** 2 + f[v[k]]; }
    };
    for (let i = 0; i < mask.length; i++) out[i] = mask[i] === want ? 0 : INF;
    for (let x = 0; x < cols; x++) line(x, cols, rows);
    for (let y = 0; y < rows; y++) line(y * cols, 1, cols);
    return out;
  };
  const far = edt(0), near = edt(1), out = new Float32Array(mask.length);
  for (let i = 0; i < out.length; i++) out[i] = mask[i] ? Math.sqrt(far[i]) - 0.5 : 0.5 - Math.sqrt(near[i]);
  return out;
}

/** Opens the scraps of ground nobody could enter that are too small to look like a thicket, such as the middle of a broad pen. */
export function fill(walk: Uint8Array, hard: Uint8Array, cols: number, small = 420) {
  const seen = new Uint8Array(walk.length);
  for (let s = 0; s < walk.length; s++) if (!walk[s] && !seen[s]) {
    const cells = [s];
    let soft = true;
    seen[s] = 1;
    for (let k = 0; k < cells.length; k++) {
      const c = cells[k];
      if (!hard[c]) soft = false;
      for (const o of [c - 1, c + 1, c - cols, c + cols]) if (o >= 0 && o < walk.length && !walk[o] && !seen[o]) { seen[o] = 1; cells.push(o); }
    }
    if (soft && cells.length <= small) for (const c of cells) walk[c] = 1;
  }
}

/** Cheapest way across a grid of costs; a cost of 0 can't be crossed. */
export function route(cost: Float32Array, cols: number, from: number, to: number): number[] | undefined {
  const rows = cost.length / cols, best = new Float32Array(cost.length).fill(Infinity), came = new Int32Array(cost.length).fill(-1);
  const heap: [number, number][] = [[0, from]];
  const tx = to % cols, ty = Math.floor(to / cols);
  best[from] = 0;
  while (heap.length) {
    const [, c] = heap[0], tail = heap.pop()!;
    if (heap.length) {
      let i = 0;
      for (;;) {
        let k = i * 2 + 1;
        if (k >= heap.length) break;
        if (k + 1 < heap.length && heap[k + 1][0] < heap[k][0]) k++;
        if (heap[k][0] >= tail[0]) break;
        heap[i] = heap[k]; i = k;
      }
      heap[i] = tail;
    }
    if (c === to) {
      const out = [c];
      for (let p = came[c]; p >= 0; p = came[p]) out.push(p);
      return out.reverse();
    }
    const cx = c % cols, cy = Math.floor(c / cols);
    for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
      const nx = cx + ox, ny = cy + oy, n = ny * cols + nx;
      if ((!ox && !oy) || nx < 0 || ny < 0 || nx >= cols || ny >= rows || !cost[n]) continue;
      const g = best[c] + cost[n] * (ox && oy ? 1.414 : 1);
      if (g >= best[n]) continue;
      best[n] = g;
      came[n] = c;
      const item: [number, number] = [g + Math.hypot(nx - tx, ny - ty) * 0.8, n];
      let i = heap.push(item) - 1;
      for (let p = (i - 1) >> 1; i > 0 && heap[p][0] > item[0]; p = (i - 1) >> 1) { heap[i] = heap[p]; i = p; }
      heap[i] = item;
    }
  }
  return undefined;
}
