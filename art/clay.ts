// A small sculpting kit. Everything seen from straight above is a surface with a height, so each piece of art is
// modelled as heights plus colour, four times finer than the game's pixels. The game lights it and shrinks it to pixels.

export const FINE = 4;
export type Rgb = readonly [number, number, number];
export type Fill = Rgb | ((x: number, y: number, t: Spot) => Rgb);
/** Where on a brush a texel lies: along it 0..1, across it -1..1, and 0..1 from its rim to its middle. */
export interface Spot { along: number; across: number; dome: number }
export interface Stuff { gloss?: number; id?: number; /** 0 is flat, 1 is round. */ round?: number; /** Rough surface, in pixels of height. */ rough?: number; grain?: number; glow?: number }

const hash = (x: number, y: number) => { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export function noise(x: number, y: number) {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v;
}
export const fbm = (x: number, y: number) => noise(x, y) * 0.5 + noise(x * 2.1 + 7, y * 2.1) * 0.3 + noise(x * 4.3, y * 4.3 + 13) * 0.2;
export const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const dim = (a: Rgb, k: number): Rgb => [a[0] * k, a[1] * k, a[2] * k];
export const hex = (s: string): Rgb => [parseInt(s.slice(0, 2), 16) / 255, parseInt(s.slice(2, 4), 16) / 255, parseInt(s.slice(4, 6), 16) / 255];
export const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export class Dice { private s: number; constructor(s: number) { this.s = s; } next() { this.s = (this.s + 0x6d2b79f5) | 0; let t = Math.imul(this.s ^ (this.s >>> 15), 1 | this.s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; } in(a: number, b: number) { return a + this.next() * (b - a); } }

export class Clay {
  readonly cols: number;
  readonly rows: number;
  /** Height in game pixels; below zero is empty. */
  readonly z: Float32Array;
  readonly rgb: Float32Array;
  readonly gloss: Float32Array;
  readonly glow: Float32Array;
  readonly id: Uint8Array;
  readonly w: number;
  readonly h: number;
  /** Size in game pixels, with the origin in the middle and +x forward. */
  constructor(w: number, h: number) {
    this.w = w; this.h = h;
    this.cols = Math.round(w * FINE); this.rows = Math.round(h * FINE);
    const n = this.cols * this.rows;
    this.z = new Float32Array(n).fill(-1); this.rgb = new Float32Array(n * 3); this.gloss = new Float32Array(n); this.glow = new Float32Array(n); this.id = new Uint8Array(n);
  }
  each(x0: number, y0: number, x1: number, y1: number, fn: (i: number, x: number, y: number) => void) {
    const a = Math.max(0, Math.floor((x0 + this.w / 2) * FINE)), b = Math.min(this.cols - 1, Math.ceil((x1 + this.w / 2) * FINE));
    const c = Math.max(0, Math.floor((y0 + this.h / 2) * FINE)), d = Math.min(this.rows - 1, Math.ceil((y1 + this.h / 2) * FINE));
    for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) fn(j * this.cols + i, (i + 0.5) / FINE - this.w / 2, (j + 0.5) / FINE - this.h / 2);
  }
  all(fn: (i: number, x: number, y: number) => void) { this.each(-this.w / 2, -this.h / 2, this.w / 2, this.h / 2, fn); }
  private put(i: number, x: number, y: number, z: number, fill: Fill, t: Spot, s: Stuff) {
    if (s.rough) z += (fbm(x * (s.grain ?? 0.6) + 31, y * (s.grain ?? 0.6)) - 0.5) * s.rough;
    if (z <= this.z[i]) return;
    this.z[i] = z;
    const c = typeof fill === 'function' ? fill(x, y, t) : fill;
    this.rgb[i * 3] = c[0]; this.rgb[i * 3 + 1] = c[1]; this.rgb[i * 3 + 2] = c[2];
    this.gloss[i] = s.gloss ?? 0; this.glow[i] = s.glow ?? 0; this.id[i] = s.id ?? 0;
  }
  /** A rounded lump. `base` is where its rim sits, and `up` how far its middle rises above that. */
  blob(cx: number, cy: number, rx: number, ry: number, base: number, up: number, fill: Fill, s: Stuff = {}, a = 0) {
    const c = Math.cos(a), n = Math.sin(a), r = Math.max(rx, ry);
    this.each(cx - r, cy - r, cx + r, cy + r, (i, x, y) => {
      const dx = x - cx, dy = y - cy, u = (dx * c + dy * n) / rx, v = (dy * c - dx * n) / ry, d = u * u + v * v;
      if (d >= 1) return;
      const dome = Math.sqrt(1 - d);
      this.put(i, x, y, base + up * dome, fill, { along: u * 0.5 + 0.5, across: v, dome }, s);
    });
    return this;
  }
  /** A tapering limb, branch or strand between two points, each with its own thickness and height. */
  limb(x1: number, y1: number, r1: number, z1: number, x2: number, y2: number, r2: number, z2: number, fill: Fill, s: Stuff = {}) {
    const dx = x2 - x1, dy = y2 - y1, l = dx * dx + dy * dy || 1e-6, r = Math.max(r1, r2);
    this.each(Math.min(x1, x2) - r, Math.min(y1, y2) - r, Math.max(x1, x2) + r, Math.max(y1, y2) + r, (i, x, y) => {
      const t = clamp(((x - x1) * dx + (y - y1) * dy) / l), px = x1 + dx * t, py = y1 + dy * t, w = r1 + (r2 - r1) * t, d = Math.hypot(x - px, y - py) / w;
      if (d >= 1) return;
      const dome = Math.sqrt(1 - d * d), side = Math.sign((x - px) * -dy + (y - py) * dx) || 1;
      this.put(i, x, y, z1 + (z2 - z1) * t + w * (s.round ?? 1) * dome, fill, { along: t, across: d * side, dome }, s);
    });
    return this;
  }
  /** Several limbs end to end. */
  path(pts: readonly [number, number, number, number][], fill: Fill, s: Stuff = {}) {
    for (let k = 0; k + 1 < pts.length; k++) this.limb(...pts[k], ...pts[k + 1], typeof fill === 'function' ? (x, y, t) => fill(x, y, { ...t, along: (k + t.along) / (pts.length - 1) }) : fill, s);
    return this;
  }
  /** A slab with softened edges. */
  slab(cx: number, cy: number, hw: number, hh: number, base: number, up: number, soft: number, fill: Fill, s: Stuff = {}, a = 0) {
    const c = Math.cos(a), n = Math.sin(a), r = Math.hypot(hw, hh);
    this.each(cx - r, cy - r, cx + r, cy + r, (i, x, y) => {
      const dx = x - cx, dy = y - cy, u = dx * c + dy * n, v = dy * c - dx * n, qx = Math.abs(u) - hw + soft, qy = Math.abs(v) - hh + soft;
      const d = Math.hypot(Math.max(0, qx), Math.max(0, qy)) + Math.min(0, Math.max(qx, qy)) - soft;
      if (d >= 0) return;
      const e = clamp(-d / Math.max(soft, 0.01));
      this.put(i, x, y, base + up * Math.sqrt(1 - (1 - e) ** 2), fill, { along: u / hw * 0.5 + 0.5, across: v / hh, dome: e }, s);
    });
    return this;
  }
  /** Pushes the surface up or down along a soft line, for creases, seams, scratches and scars. */
  crease(x1: number, y1: number, x2: number, y2: number, w: number, dz: number, on?: number, tint?: Rgb, much = 0.6) {
    const dx = x2 - x1, dy = y2 - y1, l = dx * dx + dy * dy || 1e-6;
    this.each(Math.min(x1, x2) - w * 2, Math.min(y1, y2) - w * 2, Math.max(x1, x2) + w * 2, Math.max(y1, y2) + w * 2, (i, x, y) => {
      if (this.z[i] < 0 || (on !== undefined && this.id[i] !== on)) return;
      const t = clamp(((x - x1) * dx + (y - y1) * dy) / l), d = Math.hypot(x - x1 - dx * t, y - y1 - dy * t) / w, k = Math.exp(-d * d * 2) * Math.sin(Math.PI * clamp(t * 0.86 + 0.07));
      this.z[i] += dz * k;
      if (tint) for (let q = 0; q < 3; q++) this.rgb[i * 3 + q] += (tint[q] - this.rgb[i * 3 + q]) * k * much;
    });
    return this;
  }
  /** Repaints what is already there. Return nothing to leave a texel alone. */
  paint(fn: (x: number, y: number, c: Rgb, z: number, id: number, i: number) => Rgb | undefined, box?: [number, number, number, number]) {
    this.each(...(box ?? [-this.w / 2, -this.h / 2, this.w / 2, this.h / 2]), (i, x, y) => {
      if (this.z[i] < 0) return;
      const c = fn(x, y, [this.rgb[i * 3], this.rgb[i * 3 + 1], this.rgb[i * 3 + 2]], this.z[i], this.id[i], i);
      if (c) { this.rgb[i * 3] = c[0]; this.rgb[i * 3 + 1] = c[1]; this.rgb[i * 3 + 2] = c[2]; }
    });
    return this;
  }
  /** Reshapes what is already there. */
  shape(fn: (x: number, y: number, z: number, id: number) => number) { this.all((i, x, y) => { if (this.z[i] >= 0) this.z[i] = fn(x, y, this.z[i], this.id[i]); }); return this; }

  /** Finished texels: colour, then facing and height, then gloss, glow and coverage. */
  fire({ rim = 0.42, pit = 0.75 } = {}) {
    const { cols, rows, z } = this, n = cols * rows, color = new Uint8Array(n * 3), form = new Uint8Array(n * 3), extra = new Uint8Array(n * 3);
    const at = (x: number, y: number) => z[clamp(y, 0, rows - 1) * cols + clamp(x, 0, cols - 1)];
    // Hollows are darker: compare each height with a blurred neighbourhood.
    const soft = (r: number) => {
      const src = Float32Array.from(z, (v) => Math.max(0, v)), out = new Float32Array(n), tmp = new Float32Array(n);
      for (let y = 0; y < rows; y++) { let s = 0; for (let x = -r; x < cols; x++) { s += x + r < cols ? src[y * cols + x + r] : 0; if (x - r - 1 >= 0) s -= src[y * cols + x - r - 1]; if (x >= 0) tmp[y * cols + x] = s / (2 * r + 1); } }
      for (let x = 0; x < cols; x++) { let s = 0; for (let y = -r; y < rows; y++) { s += y + r < rows ? tmp[(y + r) * cols + x] : 0; if (y - r - 1 >= 0) s -= tmp[(y - r - 1) * cols + x]; if (y >= 0) out[y * cols + x] = s / (2 * r + 1); } }
      return out;
    };
    const near = soft(5), wide = soft(14);
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const i = y * cols + x;
      let s = i;
      if (z[i] < 0) {
        // Bleed colour past the edge so shrinking never pulls in black.
        let best = 99;
        for (let oy = -4; oy <= 4; oy++) for (let ox = -4; ox <= 4; ox++) { const px = x + ox, py = y + oy; if (px < 0 || py < 0 || px >= cols || py >= rows) continue; const k = py * cols + px; if (z[k] >= 0 && ox * ox + oy * oy < best) { best = ox * ox + oy * oy; s = k; } }
      }
      const sx = s % cols, sy = Math.floor(s / cols), h = Math.max(0, z[s]);
      const g = (ox: number, oy: number) => { const v = at(sx + ox, sy + oy); return v < 0 ? h - 2.2 : v; };
      const nx = (g(-1, 0) - g(1, 0)) * FINE * 0.34 + (g(-2, 0) - g(2, 0)) * FINE * 0.08, ny = (g(0, -1) - g(0, 1)) * FINE * 0.34 + (g(0, -2) - g(0, 2)) * FINE * 0.08, l = Math.hypot(nx, ny, 1);
      let edge = 1;
      for (let r = 1; r <= 4 && edge === 1; r++) for (const [ox, oy] of [[r, 0], [-r, 0], [0, r], [0, -r]]) { const px = sx + ox, py = sy + oy; if (px < 0 || py < 0 || px >= cols || py >= rows || z[py * cols + px] < 0) { edge = rim + (1 - rim) * (r - 1) / 5; break; } }
      const ao = clamp(1 + (h - near[s]) * 0.13 * pit + (h - wide[s]) * 0.035 * pit, 0.34, 1.22);
      for (let q = 0; q < 3; q++) color[i * 3 + q] = clamp(this.rgb[s * 3 + q] * ao * edge) * 255;
      form[i * 3] = (nx / l * 0.5 + 0.5) * 255; form[i * 3 + 1] = (ny / l * 0.5 + 0.5) * 255; form[i * 3 + 2] = clamp(h / 64) * 255;
      extra[i * 3] = this.gloss[s] * 255; extra[i * 3 + 1] = clamp(this.glow[s]) * 255; extra[i * 3 + 2] = z[i] >= 0 ? 255 : 0;
    }
    return { cols, rows, color, form, extra };
  }
}
