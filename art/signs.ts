// The pieces the menus are built from: signboards, paper, tin and the title. Sculpted like the rest of the art, but lit here
// and written as finished pictures, one art pixel to one point on the screen. Run with `npm run signs`; src/style.css uses them.
import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { Clay, Dice, FINE, clamp, dim, fbm, hex, mix, noise, smooth, type Fill, type Rgb } from './clay.ts';
import { iron, soak } from './room.ts';
import { bloom } from './figures.ts';
import { crc } from './png.ts';

interface Shoot { /** Columns cut away at the left and right, where a piece meets another and must show no edge. */ crop?: [number, number]; /** Columns at the left that fade in, so one piece of wood runs into another. */ fade?: number; /** How dark the lamp leaves it, for things that sit behind words. */ power?: number; shadow?: boolean; rim?: number }
/** Lights a piece from the upper left with a warm lamp over cold night, then shrinks it to pixels with clear edges. */
function shoot(q: Clay, { power = 1, shadow = true, rim = 0.6, crop = [0, 0], fade = 0 }: Shoot = {}) {
  const f = q.fire({ rim }), w = Math.round(q.w), h = Math.round(q.h), N = FINE, out = new Uint8Array(w * h * 4);
  const lit = new Float32Array(q.cols * q.rows * 3), [lx, ly, lz] = [-0.42, -0.62, 0.66];
  for (let y = 0; y < q.rows; y++) for (let x = 0; x < q.cols; x++) {
    const k = y * q.cols + x;
    if (q.z[k] < 0) continue;
    const nx = f.form[k * 3] / 127.5 - 1, ny = f.form[k * 3 + 1] / 127.5 - 1, nz = Math.sqrt(Math.max(0.03, 1 - nx * nx - ny * ny));
    let open = 1;
    for (let s = 1; s < 26; s++) {
      const px = Math.round(x + lx * s * 1.4), py = Math.round(y + ly * s * 1.4);
      if (px < 0 || py < 0) break;
      open = Math.min(open, 1 - smooth(0, 1, q.z[py * q.cols + px] - q.z[k] - s * 1.4 / FINE * lz / 0.75 - 0.3));
    }
    const nl = Math.max(0, nx * lx + ny * ly + nz * lz) * open, spec = Math.max(0, (nx * lx + ny * ly + nz * (lz + 1)) / Math.hypot(lx, ly, lz + 1)) ** 24 * q.gloss[k] * open * 0.8;
    for (let e = 0; e < 3; e++) {
      const a = f.color[k * 3 + e] / 255, v = (a * ([0.2, 0.25, 0.3][e] + nl * [1.75, 1.45, 1.05][e]) + spec * [1, 0.88, 0.66][e]) * power + a * q.glow[k] * 2.2;
      lit[k * 3 + e] = clamp((v / (v + 0.62) * 1.5) ** 0.85);
    }
  }
  const solid = (x: number, y: number) => { if (x < 0 || y < 0 || x >= w || y >= h) return 0; let n = 0; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) if (q.z[(y * N + j) * q.cols + x * N + i] >= 0) n++; return n; };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const n = solid(x, y), o = (y * w + x) * 4;
    if (n >= N * N / 2) {
      const c = [0, 0, 0];
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = (y * N + j) * q.cols + x * N + i; if (q.z[k] >= 0) for (let e = 0; e < 3; e++) c[e] += lit[k * 3 + e] / n; }
      // Fewer shades look more like the game's pixels, and pack smaller.
      for (let e = 0; e < 3; e++) out[o + e] = Math.min(255, Math.round(c[e] * 255 / 5) * 5);
      out[o + 3] = 255;
    } else if (shadow) for (const [ox, oy, a] of [[-1, -2, 170], [-2, -4, 90]]) if (!out[o + 3] && solid(x + ox, y + oy) >= N * N / 2) out[o + 3] = a;
  }
  const [l, r] = crop, cw = w - l - r, cut = new Uint8Array(cw * h * 4);
  for (let y = 0; y < h; y++) cut.set(out.subarray((y * w + l) * 4, (y * w + l + cw) * 4), y * cw * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < fade; x++) { const o = (y * cw + x) * 4 + 3; cut[o] = Math.round(cut[o] * (x + 0.5) / fade); }
  return { w: cw, h, out: cut };
}
function rgba({ w, h, out }: ReturnType<typeof shoot>) {
  const raw = Buffer.alloc(h * (w * 4 + 1)), chunk = (type: string, data: Buffer) => { const b = Buffer.concat([Buffer.from(type), data]), r = Buffer.alloc(b.length + 8); r.writeUInt32BE(data.length, 0); b.copy(r, 4); r.writeUInt32BE(crc(b), b.length + 4); return r; };
  for (let y = 0; y < h; y++) for (let x = 0; x < w * 4; x++) raw[y * (w * 4 + 1) + 1 + x] = out[y * w * 4 + x];
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

const nail = (q: Clay, x: number, y: number, z = 4) => {
  q.paint((px, py, c) => mix(c, hex('24130b'), 0.75 * (1 - smooth(0.5, 3.4, Math.hypot((px - x) * 1.3, Math.max(0, py - y) * 0.45 + Math.max(0, y - py) * 1.4)))), [x - 4, y - 4, x + 4, y + 9]);
  q.blob(x, y, 1.5, 1.5, z, 1.3, iron(hex('77706a')), { gloss: 0.9 });
};

/** Old wood seen from the front: long grain, checks and a few knots. `run` is how long the grain runs. */
const timber = (light: Rgb, dark: Rgb, seed: number): Fill => (x, y) => {
  const bend = (fbm(x * 0.012 + seed * 9, y * 0.05 + seed) - 0.5) * 9, line = fbm(x * 0.02 + seed * 5, (y + bend) * 0.85 + seed * 3), fine = noise(x * 0.09 + seed, (y + bend) * 3.1);
  return dim(mix(dark, light, smooth(0.26, 0.72, line)), 0.7 + fine * 0.42);
};
interface Board { w: number; h: number; seed: number; light?: Rgb; dark?: Rgb; /** Worn paint over the wood. */ paint?: Rgb; ends?: 'both' | 'left' | 'right'; nails?: number[] }
/** One signboard, axe-cut at its ends. */
function plank({ w, h, seed, light = hex('5d4730'), dark = hex('33261a'), paint, ends = 'both', nails = [] }: Board) {
  const q = new Clay(w, h), d = new Dice(seed + 900), wood = timber(light, dark, seed), hh = h / 2 - 3;
  q.all((i, x, y) => {
    const v = Math.abs(y + 1) / (hh - (noise(x * 0.05 + seed * 3, y > 0 ? 9 : 2) - 0.5) * 2.6);
    const cut = (s: number) => 3 + noise(y * 0.35 + seed * 7, s) * 5 + noise(y * 1.7 + seed, s + 4) * 1.4, l = x + w / 2 - (ends === 'right' ? -99 : cut(1)), r = w / 2 - x - (ends === 'left' ? -99 : cut(6)), e = Math.min(l, r);
    if (v > 1 || e < 0) return;
    const round = Math.sqrt(1 - clamp((v - 0.86) / 0.14) ** 2), g = fbm(x * 0.02 + seed * 5, y * 0.85 + seed * 3);
    q.z[i] = 1.2 + 2.6 * round * Math.sqrt(clamp(e / 1.6 + 0.2)) + g * 1.5 + noise(x * 0.09, y * 3) * 0.35;
    let c = wood(x, y, { along: 0, across: 0, dome: 1 });
    // The cut ends are paler, and have drunk up dirt.
    c = mix(mix(c, hex('8a6d47'), 0.4 * (1 - smooth(0, 2.4, e))), hex('15100b'), 0.45 * (1 - smooth(2, 16, e)) * fbm(x * 0.2, y * 0.3));
    if (paint) { const worn = smooth(0.4, 0.5, fbm(x * 0.1 + seed, y * 0.45 + seed) * 0.62 + g * 0.42 + 0.09 + (e < 5 ? -0.12 : 0) - (v > 0.84 ? 0.14 : 0)); c = mix(c, dim(paint, 0.82 + noise(x * 0.4, y * 1.2) * 0.24), worn * 0.93); q.z[i] += worn * 0.4; }
    q.rgb.set(c, i * 3); q.gloss[i] = 0.08; q.id[i] = 1;
  });
  for (let k = 0; k < w / 42; k++) { const x = d.in(-w / 2 + 8, w / 2 - 30), y = d.in(-hh + 3, hh - 5); q.crease(x, y, x + d.in(12, 40), y + d.in(-1, 1), 0.45, -1.4, 1, hex('0f0a07'), 0.9); }
  for (let k = 0; k < w / 26; k++) { const x = d.in(-w / 2 + 8, w / 2 - 8), y = d.in(-hh, hh); q.crease(x, y, x + d.in(-9, 9), y + d.in(-5, 5), 0.35, -0.4, 1, hex('9b8562'), 0.35); }
  for (const x of nails) { nail(q, x - w / 2, -h * 0.2 - 1); nail(q, x - w / 2, h * 0.2 - 1); }
  return q;
}

/** The game's name, in peeled logs spiked to two old boards, with the growth getting into it. */
function title() {
  const W = 374, H = 98, q = new Clay(W, H), d = new Dice(31);
  for (const [y, hh, s] of [[-21, 20, 3], [21, 20, 8]] as const) {
    const wood = timber(hex('3a2c1e'), hex('1e1711'), s);
    q.all((i, x, y0) => {
      const v = Math.abs(y0 - y) / hh, e = Math.min(x + W / 2 - 4 - noise(y0 * 0.3 + s, 1) * 7, W / 2 - x - 4 - noise(y0 * 0.3 + s, 7) * 9);
      if (v > 1 || e < 0) return;
      q.z[i] = 1 + 2 * Math.sqrt(1 - clamp((v - 0.9) / 0.1) ** 2) + fbm(x * 0.02 + s, y0 * 0.8) * 1.6; q.id[i] = 1;
      q.rgb.set(wood(x, y0, { along: 0, across: 0, dome: 1 }), i * 3);
    });
  }
  for (const x of [-175, 174]) for (const y of [-30, -12, 12, 30]) nail(q, x, y);
  const pale: Fill = (x, y, t) => {
    const bark = smooth(0.55, 0.62, fbm(x * 0.13 + 3, y * 0.13 + 40) + Math.abs(t.across) * 0.09), a = noise(t.across * 7 + 50 + x * 0.02, t.along * 2.5 + Math.floor(y / 40));
    return dim(mix(mix(hex('a08258'), hex('644a2e'), a), hex('2a2018'), bark * 0.92), 0.62 + t.dome * 0.45);
  };
  // Strokes of each letter, on a box one wide and one tall.
  const T: Record<string, [number, [number, number, number, number][]]> = {
    Z: [36, [[0, 0, 1, 0], [1, 0, 0, 1], [0, 1, 1, 1]]],
    O: [38, [[0.26, 0, 0.76, 0], [0.76, 0, 1, 0.3], [1, 0.3, 1, 0.72], [1, 0.72, 0.74, 1], [0.74, 1, 0.24, 1], [0.24, 1, 0, 0.7], [0, 0.7, 0, 0.28], [0, 0.28, 0.26, 0]]],
    M: [44, [[0, 1, 0.04, 0], [0.04, 0, 0.5, 0.62], [0.5, 0.62, 0.96, 0], [0.96, 0, 1, 1]]],
    B: [33, [[0, 0, 0.7, 0.02], [0.7, 0.02, 0.96, 0.24], [0.96, 0.24, 0.66, 0.47], [0.05, 0.47, 0.72, 0.48], [0.72, 0.48, 1, 0.74], [1, 0.74, 0.7, 1], [0.7, 1, 0, 1], [0, 0, 0, 1]]],
    I: [0, [[0, 0, 0, 1]]],
    E: [29, [[0, 0, 1, 0], [0, 0.49, 0.8, 0.49], [0, 1, 1, 1], [0, 0, 0, 1]]],
    S: [33, [[1, 0.1, 0.72, 0], [0.72, 0, 0.2, 0.02], [0.2, 0.02, 0, 0.24], [0, 0.24, 0.24, 0.46], [0.24, 0.46, 0.8, 0.54], [0.8, 0.54, 1, 0.76], [1, 0.76, 0.76, 1], [0.76, 1, 0.24, 1], [0.24, 1, 0, 0.88]]],
  };
  let x = -160;
  const tall = 58, top = -30;
  for (const ch of 'ZOMBIES') {
    const [wide, strokes] = T[ch], drop = d.in(-1.6, 1.6);
    for (const [a, b, c, e] of strokes) {
      const j = () => d.in(-0.8, 0.8), x1 = x + a * wide + j(), y1 = top + b * tall + drop + j(), x2 = x + c * wide + j(), y2 = top + e * tall + drop + j(), l = Math.hypot(x2 - x1, y2 - y1), over = l > 24 ? 2.6 : 0.6, ux = (x2 - x1) / l * over, uy = (y2 - y1) / l * over, r = d.in(5, 5.8);
      q.limb(x1 - ux, y1 - uy, r, 3.4, x2 + ux, y2 + uy, r * 0.94, 3.4 + d.in(0, 0.9), pale, { id: 2, gloss: 0.1, rough: 0.9, grain: 0.5 });
      // Notches left by the axe that trimmed it.
      for (let n = 0; n < l / 13; n++) { const t = d.next(), cx = x1 + (x2 - x1) * t, cy = y1 + (y2 - y1) * t; q.crease(cx - uy * 1.2, cy + ux * 1.2, cx + uy * 1.2 + d.in(-2, 2), cy - ux * 1.2, 0.5, -1.3, 2, hex('3a2412'), 0.8); }
      for (let n = 0; n < 2; n++) { const s = d.in(-2.6, 2.6) / over, t = d.in(0, 0.5); q.crease(x1 + (x2 - x1) * t - uy * s, y1 + (y2 - y1) * t + ux * s, x1 + (x2 - x1) * (t + 0.4) - uy * s, y1 + (y2 - y1) * (t + 0.4) + ux * s, 0.35, -0.9, 2, hex('4a2f18'), 0.8); }
    }
    for (const [a, b] of [[strokes[0][0], strokes[0][1]], [strokes[strokes.length - 1][2], strokes[strokes.length - 1][3]]]) q.blob(x + a * wide, top + b * tall + drop, 1.5, 1.5, 9, 1.2, iron(hex('6d675f')), { gloss: 0.9 });
    x += wide + 17;
  }
  // The growth: threads through the boards, thick where it broke out of the second letter.
  const meat: Fill = (px, py, t) => dim(mix(hex('4b1a17'), hex('74402c'), noise(px * 0.5, py * 0.5)), 0.7 + t.dome * 0.45);
  const cx = -95, cy = 1;
  for (let i = 0; i < 17; i++) {
    let a = i * Math.PI * 2 / 17 + d.in(-0.2, 0.2), px = cx + Math.cos(a) * 7, py = cy + Math.sin(a) * 7, r = d.in(2.2, 3.2), z = 8;
    for (let s = 0, n = 3 + Math.floor(d.next() * 4); s < n; s++) { a += d.in(-0.55, 0.55); const nx = px + Math.cos(a) * d.in(6, 11), ny = py + Math.sin(a) * d.in(4, 7); q.limb(px, py, r, z, nx, ny, r * 0.7, z * 0.86, meat, { gloss: 0.6, rough: 1.1 }); px = nx; py = ny; r *= 0.7; z *= 0.86; }
  }
  const b = bloom();
  b.all((i, px, py) => { if (b.z[i] < 0) return; const at = Math.floor((py + cy + H / 2) * FINE) * q.cols + Math.floor((px + cx + W / 2) * FINE); if (b.z[i] + 9 < q.z[at]) return; q.z[at] = b.z[i] + 9; q.rgb.set(b.rgb.subarray(i * 3, i * 3 + 3), at * 3); q.gloss[at] = b.gloss[i]; q.glow[at] = b.glow[i]; q.id[at] = 9; });
  for (const [bx, by] of [[-111, 20], [-75, -22], [-65, 27], [-123, -18], [57, 30], [63, 24], [51, 34]]) for (let k = 0; k < 4; k++) { const r = d.in(1, 2.3); q.blob(bx + d.in(-4, 4), by + d.in(-3, 3), r, r, 6, 3, mix(hex('8fae8c'), hex('d6f0cf'), d.next()), { gloss: 0.5, glow: 0.08 }); }
  soak(q, 107, 18, 24, 0.8, 5); soak(q, 131, -14, 13, 0.7, 9);
  return q;
}

/** A sheet of old paper with soft, torn edges. Its middle stretches, so the marks are near the rim. */
function paper(w: number, h: number, seed: number, color = hex('a08f68'), torn = 1) {
  const q = new Clay(w, h);
  q.all((i, x, y) => {
    const ax = w / 2 - 3 - Math.abs(x), ay = h / 2 - 3 - Math.abs(y), e = Math.min(ax - noise(y * 0.22 + seed, x > 0 ? 3 : 8) * 2.6 * torn - noise(y * 1.3, seed) * 0.8, ay - noise(x * 0.22 + seed, y > 0 ? 5 : 1) * 2.6 * torn - noise(x * 1.3, seed) * 0.8);
    if (e < 0) return;
    const n = fbm(x * 0.05 + seed, y * 0.05 + seed * 2), fibre = noise(x * 1.1, y * 2.4);
    q.z[i] = 0.8 + n * 1.6 + fibre * 0.12; q.gloss[i] = 0;
    q.rgb.set(dim(mix(color, hex('5a4125'), (1 - smooth(0, 13, e)) * (0.25 + n * 0.5) + smooth(0.6, 0.8, n) * 0.3), 0.86 + fibre * 0.16), i * 3);
  });
  return q;
}
/** A plate of stamped tin with a rolled rim. */
function tin(w: number, h: number, seed: number, color = hex('4b5152')) {
  const q = new Clay(w, h);
  q.slab(0, -1, w / 2 - 2, h / 2 - 3, 0.6, 2.6, 3, (x, y, t) => { const rust = smooth(0.55, 0.75, fbm(x * 0.14 + seed * 5, y * 0.14) + (1 - t.dome) * 0.16); return dim(mix(color, hex('5e3a22'), rust * 0.85), 0.72 + fbm(x * 0.5, y * 0.5 + seed) * 0.4); }, { gloss: 0.42, id: 1 });
  q.slab(0, -1, w / 2 - 5.5, h / 2 - 6.5, 0.6, 1.9, 1.2, (x, y) => dim(mix(dim(color, 0.78), hex('5e3a22'), smooth(0.58, 0.8, fbm(x * 0.14 + seed * 5, y * 0.14)) * 0.8), 0.75 + fbm(x * 0.5, y * 0.5 + seed) * 0.35), { id: 2 });
  q.shape((x, y, z, id) => id === 1 && Math.abs(x) < w / 2 - 5.5 && Math.abs(y + 1) < h / 2 - 6.5 ? 1.9 : z);
  return q;
}
/** A knife switch in its tin box, with a lamp that burns when it is thrown. */
function lever(on: boolean) {
  const q = tin(60, 44, on ? 2 : 2), s = on ? 1 : -1, brass = iron(hex('8a6f3a'));
  q.slab(-8, -1, 13, 11, 2, 1, 1, hex('17130f'), { id: 4 });
  for (const x of [-18, 2]) q.slab(x, -1, 2.2, 5, 3, 2.4, 1, brass, { gloss: 0.8 });
  q.limb(-8 - s * 9, -1, 1.7, 5, -8 + s * 6, -1, 1.7, 9, brass, { gloss: 0.9 });
  q.limb(-8 + s * 6, -1, 3, 8, -8 + s * 13, -1, 3.4, 9, (x, y, t) => dim(hex('2b2018'), 0.7 + t.dome * 0.6), { gloss: 0.6 });
  q.blob(17, -1, 6.2, 6.2, 1.6, 2, brass, { gloss: 0.8 });
  q.blob(17, -1, 4.4, 4.4, 3, 4, (x, y) => on ? mix([1, 0.86, 0.5], [1, 0.52, 0.16], smooth(0.6, 4.4, Math.hypot(x - 17, y + 1))) : hex('2a2620'), { gloss: 1, glow: on ? 0.9 : 0 });
  return q;
}
/** Upright boards of a dark cabin wall, which repeat sideways and up and down. */
function wall() {
  const W = 512, H = 256, q = new Clay(W, H), n = 8, wide = W / n, d = new Dice(77), tone = Array.from({ length: n }, () => d.in(0.75, 1.1)), butt = Array.from({ length: n }, () => d.in(20, H - 20));
  // Two noises faded over each other, so the top meets the bottom.
  const loop = (fn: (y: number) => number, y: number) => { const t = smooth(0, 1, y / H); return fn(y) * t + fn(y + H) * (1 - t); };
  q.all((i, x0, y0) => {
    const x = x0 + W / 2, y = y0 + H / 2, b = Math.floor(x / wide), u = x - b * wide, e = Math.min(u, wide - u), gap = Math.abs(y - butt[b]), line = loop((v) => fbm(u * 0.55 + b * 17, v * 0.018 + b * 5), y), fine = loop((v) => noise(u * 3 + b * 11, v * 0.08), y);
    const lip = Math.min(smooth(0.4, 2.2, e), smooth(0.3, 1.6, gap));
    q.z[i] = 0.4 + lip * 3 + line * 1.8; q.gloss[i] = 0.04;
    q.rgb.set(dim(mix(hex('1d1712'), hex('3a2d20'), smooth(0.25, 0.72, line)), tone[b] * (0.7 + fine * 0.4) * (0.35 + lip * 0.65)), i * 3);
  });
  for (let b = 0; b < n; b++) for (const s of [-7, 7]) for (const u of [12, wide - 12]) nail(q, b * wide + u - W / 2, butt[b] - H / 2 + s, 2.6);
  return q;
}
/** The pole the signs hang from, which repeats downward. */
function post() {
  const H = 256, q = new Clay(22, H), wood = timber(hex('4a3827'), hex('231a12'), 4);
  q.all((i, x, y0) => { const y = y0 + H / 2, v = Math.abs(x) / 8.4; if (v > 1) return; const t = smooth(0, 1, y / H), c = mix(wood(y + H, x * 1.6, { along: 0, across: 0, dome: 1 }), wood(y, x * 1.6, { along: 0, across: 0, dome: 1 }), t); q.z[i] = 1 + 8 * Math.sqrt(1 - v * v); q.rgb.set(c, i * 3); });
  return q;
}
/** A storm lantern seen from the side, on its hook. */
function lantern() {
  const q = new Clay(40, 64), rust = iron(hex('5c5444'));
  q.path([[0, -31, 1.1, 4], [5, -28, 1.1, 4], [3, -23, 1.1, 4], [0, -21, 1.1, 4]], iron(hex('4a4740')), { gloss: 0.7 });
  q.path([[-13, 8, 1, 4], [-15, -6, 1, 4], [-9, -18, 1, 4], [0, -22, 1, 4], [9, -18, 1, 4], [15, -6, 1, 4], [13, 8, 1, 4]], rust, { gloss: 0.7 });
  q.slab(0, 20, 12, 6, 2, 6, 3, rust, { gloss: 0.6 });
  q.blob(0, 2, 9.5, 14, 2, 7, (x, y) => mix([1, 0.8, 0.42], [0.8, 0.3, 0.05], smooth(1, 11, Math.hypot(x * 1.3, y - 4))), { gloss: 1, glow: 0.8 });
  for (const x of [-9, 0, 9]) q.limb(x, -12, 0.8, x ? 6 : 10, x * 1.1, 15, 0.8, x ? 6 : 10, rust, { gloss: 0.7 });
  q.slab(0, -14, 8, 3.4, 4, 6, 2, rust, { gloss: 0.6 }); q.slab(0, -18, 4, 2.4, 4, 4, 2, rust, { gloss: 0.6 }); q.slab(0, 14.5, 10.5, 1.8, 5, 5, 1, rust, { gloss: 0.7 });
  return q;
}
/** A nail through the top of a sheet. */
function pin(color = hex('77706a')) { const q = new Clay(12, 12); q.blob(0, -0.5, 3, 3, 2, 3, iron(color), { gloss: 1 }); return q; }
/** A mark of health the growth has closed over. */
function taken() {
  const q = new Clay(24, 14), d = new Dice(8), rot: Fill = (x, y, t) => dim(mix(hex('2c2a22'), hex('5c5a3e'), noise(x, y)), 0.6 + t.dome * 0.6);
  q.slab(0, 0, 10, 5, 0.4, 0.8, 1, hex('16100e'));
  for (let i = 0; i < 11; i++) { const x = d.in(-10, 10), y = d.in(-5, 5); q.path([[x, y, 1.6, 1.4], [x + d.in(-5, 5), y + d.in(-3, 3), 1.2, 2.4], [x + d.in(-7, 7), y + d.in(-5, 5), 0.5, 1]], rot, { rough: 0.8, gloss: 0.4 }); }
  for (let i = 0; i < 6; i++) { const r = d.in(0.9, 1.6); q.blob(d.in(-8, 8), d.in(-3, 3), r, r, 3, 1.4, mix(hex('8fae8c'), hex('c9dcbf'), d.next()), { glow: 0.05 }); }
  return q;
}

const GREEN = hex('66785a'), pieces: Record<string, [Clay, Shoot?]> = {
  title: [title(), { power: 0.36 }], wall: [wall(), { power: 0.17, shadow: false, rim: 1 }], post: [post(), { power: 0.16 }], lantern: [lantern(), { power: 0.4 }], pin: [pin(), { power: 0.5 }], brass: [pin(hex('b98a35')), { power: 0.8 }], taken: [taken(), { power: 0.9, shadow: false }],
  paper: [paper(300, 180, 3, hex('6b5a41')), { power: 0.13 }], tag: [paper(240, 120, 11, hex('65543c')), { power: 0.13 }],
  tin: [tin(52, 44, 1), { power: 0.24 }], leverOn: [lever(true), { power: 0.32 }], leverOff: [lever(false), { power: 0.24 }],
};
/** One long piece with its left end, and a short right end that covers wherever the button happens to stop. */
function board(name: string, how: Omit<Board, 'w'>, power: number) {
  pieces[name] = [plank({ ...how, w: 428, ends: 'left', nails: [15] }), { power, crop: [0, 8] }];
  pieces[`${name}End`] = [plank({ ...how, w: 52, ends: 'right', nails: [37] }), { power, crop: [8, 0], fade: 22 }];
}
for (const [name, seed, paint] of [['bare', 1], ['bare2', 2], ['bare3', 5], ['green', 3, GREEN]] as [string, number, Rgb?][]) {
  const opts = { h: 46, seed, paint }, power = paint ? 0.23 : 0.19;
  board(name, opts, power);
}
board('head', { h: 46, seed: 9, light: hex('3a2c1e'), dark: hex('1e1711') }, 0.26);
mkdirSync('src/signs', { recursive: true });
let total = 0;
for (const [name, [c, how]] of Object.entries(pieces)) { const file = rgba(shoot(c, how)); total += file.length; writeFileSync(`src/signs/${name}.png`, file); console.log(name, c.w, c.h, file.length); }
console.log('total', total);
