// Small things about the weigh station, and a few to hold up close.
import { Clay, Dice, clamp, dim, fbm, hex, mix, noise, smooth, type Fill, type Rgb } from './clay.ts';
import { cloth, tube } from './figures.ts';
import { grain, iron } from './room.ts';

const TAU = Math.PI * 2;
const INK = hex('2b211a'), PAPER = hex('b9a77e');
const steel = iron(hex('5c6265')), tin: Fill = (x, y, t) => dim(mix(hex('767a78'), hex('5e3a22'), smooth(0.5, 0.68, fbm(x * 0.4 + 5, y * 0.4)) * 0.8), 0.55 + t.dome * 0.6);
const brass: Fill = (x, y, t) => dim(mix(hex('a8853f'), hex('4d4a2c'), smooth(0.5, 0.75, fbm(x * 0.3 + 3, y * 0.3)) * 0.7), 0.62 + t.dome * 0.6);

type P = readonly [number, number];
/** A pen that skips and swells. */
const pen = (q: Clay, d: Dice, pts: readonly P[], w = 0.42, c: Rgb = INK) => {
  for (let i = 0; i + 1 < pts.length; i++) {
    const [a, b] = [pts[i], pts[i + 1]], r = w * d.in(0.8, 1.2), dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy || 1e-6;
    q.paint((x, y, k) => { const t = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / l), e = Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t) / r; return e < 1.6 ? mix(c, k, smooth(0.7, 1.6, e) * 0.9 + 0.08) : undefined; }, [Math.min(a[0], b[0]) - 1.5, Math.min(a[1], b[1]) - 1.5, Math.max(a[0], b[0]) + 1.5, Math.max(a[1], b[1]) + 1.5]);
  }
};
/** Pen strokes for each figure, in a box one wide and two high. */
const FIGURES: Record<string, readonly (readonly P[])[]> = {
  0: [[[0.6, 0], [0.1, 0.6], [0.1, 1.5], [0.5, 2], [0.9, 1.5], [0.95, 0.5], [0.5, 0.05]]], 1: [[[0.25, 0.4], [0.6, 0], [0.45, 2]]], 2: [[[0.1, 0.4], [0.5, 0], [0.9, 0.4], [0.7, 1], [0, 1.9], [0.5, 1.8], [1.1, 2]]],
  3: [[[0.1, 0.2], [0.6, 0], [0.9, 0.4], [0.4, 0.9], [0.95, 1.4], [0.5, 2], [-0.1, 1.8]]], 4: [[[0.3, 0], [0.05, 1.1], [1.1, 1.05]], [[0.8, 0.4], [0.7, 2.2]]], 5: [[[0.9, 0], [0.25, 0.05], [0.15, 0.8], [0.8, 0.9], [0.85, 1.6], [0.4, 2], [-0.1, 1.8]]],
  6: [[[0.8, 0], [0.2, 0.8], [0.1, 1.6], [0.5, 2], [0.9, 1.5], [0.5, 1.1], [0.15, 1.5]]], 7: [[[0, 0.1], [1, 0], [0.4, 2]], [[0.2, 1.05], [0.95, 0.95]]], 8: [[[0.8, 0.3], [0.4, 0], [0.15, 0.4], [0.85, 1.4], [0.5, 2], [0.1, 1.5], [0.85, 0.35]]], 9: [[[0.85, 0.4], [0.4, 0.1], [0.1, 0.6], [0.5, 1], [0.85, 0.4], [0.6, 2.1]]],
};
export const figures = (q: Clay, d: Dice, text: string, x: number, y: number, size: number, w = 0.42, c = INK) => [...text].forEach((ch, i) => FIGURES[ch]?.forEach((l) => pen(q, d, l.map(([u, v]): P => [x + (i * 1.5 + u + (2 - v) * 0.16) * size, y + v * size]), w, c)));
/** A scribbled mark. */
const LOOP: readonly P[] = [[0, 1.1], [0.5, 0.2], [0.9, 0], [0.8, 0.8], [0.4, 1.5], [0.2, 1.1], [0.9, 0.7], [1.5, 0.9], [1.3, 1.5], [1.1, 1], [1.8, 0.8], [2.9, 0.95], [2.2, 1.7], [0.3, 1.9]];
export const sign = (q: Clay, d: Dice, x: number, y: number, size: number, w = 0.42, c = INK) => {
  const g = (i: number) => LOOP[clamp(i, 0, LOOP.length - 1)], out: P[] = [];
  for (let i = 0; i + 1 < LOOP.length; i++) for (let k = 0; k < 6; k++) { const t = k / 6, m = [0, 1].map((e) => 0.5 * (2 * g(i)[e] + (g(i + 1)[e] - g(i - 1)[e]) * t + (2 * g(i - 1)[e] - 5 * g(i)[e] + 4 * g(i + 1)[e] - g(i + 2)[e]) * t * t + (3 * g(i)[e] - g(i - 1)[e] - 3 * g(i + 1)[e] + g(i + 2)[e]) * t ** 3)); out.push([x + m[0] * size, y + m[1] * size]); }
  pen(q, d, out, w, c);
};
/** Block capitals off a printing press, three wide and five high. */
const PRINT: Record<string, string> = { A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110', E: '111100110100111', F: '111100110100100', G: '011100101101011', H: '101101111101101', I: '111010010010111', K: '101101110101101', L: '100100100100111', M: '101111111101101', N: '110101101101101', O: '111101101101111', R: '110101110101101', S: '011100010001110', T: '111010010010010', U: '101101101101111', W: '101101111111101', P: '110101110100100', X: '101101010101101', Y: '101101010010010', Z: '111001010100111', V: '101101101101010', 1: '010110010010111', 6: '011100111101111' };
export const print = (q: Clay, text: string, x0: number, y0: number, size: number, c: Rgb, much = 0.85) => q.paint((x, y, was) => {
  const n = Math.floor((x - x0) / size / 4), u = Math.floor((x - x0) / size - n * 4), v = Math.floor((y - y0) / size), g = PRINT[text[n] ?? ''];
  return g && u >= 0 && u < 3 && v >= 0 && v < 5 && g[v * 3 + u] === '1' ? mix(was, c, much * (0.6 + 0.4 * smooth(0.3, 0.5, fbm(x * 1.1, y * 1.1)))) : undefined;
}, [x0, y0, x0 + text.length * size * 4, y0 + size * 5]);
/** One printed slip. */
function ticket(q: Clay, x: number, y: number, z: number, seed: number, { load, name = true, torn = false, a = 0, old = 0 }: { load: string; name?: boolean; torn?: boolean; a?: number; old?: number }) {
  const t = new Clay(60, 36), d = new Dice(700 + seed), c = mix(PAPER, hex('6d5531'), old), faded = mix(INK, hex('5c3b22'), 0.3 + old * 0.5);
  t.all((i, px, py) => {
    const e = Math.min(29 - Math.abs(px), 17 - Math.abs(py)) - (fbm(px * 0.3 + seed * 5, py * 0.3) - 0.3) * (1 + old * 2), rip = torn ? 6 + (fbm(py * 0.5 + 3, 4) - 0.5) * 9 + py * 0.25 : 99;
    if (e < 0 || (torn && px > rip && py > 3 + (fbm(px * 0.4, 9) - 0.5) * 6)) return;
    t.z[i] = 0.8 + noise(px * 0.1 + seed, py * 0.1) * 1.3; t.id[i] = 1;
    t.rgb.set(dim(mix(c, hex('5a3c1f'), smooth(0.55, 0.75, fbm(px * 0.08 + seed * 3, py * 0.08)) * 0.4 + (1 - smooth(0, 3, e)) * 0.3), 0.88 + noise(px * 2.4, py * 2.4) * 0.14), i * 3);
  });
  print(t, 'HARROW CO', -26, -14, 0.9, faded); for (const v of [-7, 13.4]) pen(t, d, [[-27, v], [27, v]], 0.22, faded);
  print(t, 'LOAD', -26, -3.4, 0.7, faded); print(t, 'FULL', 6, -3.4, 0.7, faded); print(t, 'MAN', -26, 8, 0.7, faded);
  figures(t, d, load, -12, -4.6, 2.7, 0.42); figures(t, d, '182', 19, -4, 2, 0.3, faded);
  if (name) sign(t, d, -14, 6.5, 3.2, 0.36); else if (torn) pen(t, d, [[-14, 9], [-12, 7.4], [-10, 9.6], [-7, 8], [-3, 9.4], [1, 8.4], [5, 9.8], [8, 8]], 0.36);
  const cs = Math.cos(a), sn = Math.sin(a);
  q.each(x - 36, y - 36, x + 36, y + 36, (i, px, py) => {
    const u = Math.floor(((px - x) * cs + (py - y) * sn + 30) * 4), v = Math.floor(((py - y) * cs - (px - x) * sn + 18) * 4);
    if (u < 0 || v < 0 || u >= t.cols || v >= t.rows) return;
    const j = v * t.cols + u; if (t.z[j] < 0 || z + t.z[j] <= q.z[i]) return;
    q.z[i] = z + t.z[j]; q.id[i] = 1; q.gloss[i] = 0; for (let e = 0; e < 3; e++) q.rgb[i * 3 + e] = t.rgb[j * 3 + e];
  });
}

// --- up close ---
function slips() {
  const q = new Clay(150, 104);
  const all = ['164', '159', '167', '161', '158', '166', '163', '160', '165', '162'], d = new Dice(711);
  all.forEach((load, i) => { const last = i === all.length - 1; ticket(q, last ? 2 : d.in(-26, 26), last ? 4 : d.in(-22, 22), i * 1.6, i, { load, a: last ? -0.06 : d.in(-0.9, 0.9), old: 0.7 - i * 0.07 }); });
  q.blob(2, -9, 2, 2, 18, 3, hex('0d0a07')); q.limb(2, -9, 1.1, 20, 4, -12, 0.3, 32, steel, { gloss: 1 });
  return q;
}
function tag() {
  const q = new Clay(150, 104), hide: Fill = (x, y, t) => dim(mix(hex('4a2f1c'), hex('2a1a10'), smooth(0.4, 0.7, fbm(x * 0.12, y * 0.12))), 0.7 + t.dome * 0.4);
  ticket(q, 34, 26, 0, 31, { load: '61', name: false, a: 0.12 });
  tube(q, [[-70, 18, 8, 2], [-44, -18, 8, 3], [-4, -34, 8, 4], [36, -28, 8, 3], [68, -4, 8, 2]], hide, { id: 4, gloss: 0.35, rough: 0.8 });
  for (let i = 0; i < 22; i++) { const t = i / 21, x = -66 + t * 130, y = 8 - 42 * Math.sin(Math.PI * (0.08 + t * 0.86)) + 6; q.limb(x, y, 0.5, 11, x + 2.6, y - 0.8, 0.5, 11, hex('a08a5c')); }
  q.slab(-12, -26, 7, 11, 8, 6, 1.4, brass, { gloss: 1 }); q.slab(-12, -26, 4.2, 8, 13.4, 0.8, 0.8, hide, { id: 4 });
  for (let i = 0; i < 12; i++) { const a = i * TAU / 12, b = a + TAU / 12; q.limb(6 + Math.cos(a) * 5, -20 + Math.sin(a) * 5, 1.1, 13, 6 + Math.cos(b) * 5, -20 + Math.sin(b) * 5, 1.1, 13, brass, { gloss: 1 }); }
  q.blob(4, 4, 23, 21, 6, 6, brass, { id: 3, gloss: 0.95 }); q.shape((x, y, z, id) => id === 3 && Math.hypot((x - 4) / 23, (y - 4) / 21) < 0.84 ? 10 + (z - 10) * 0.25 : z);
  q.blob(4, -11, 2.4, 2.4, 11, 0.6, hex('0d0a07'));
  for (const [text, x, y, s] of [['BELL', -11.6, -5, 2.05], ['61', -3, 9, 2.05]] as const) { print(q, text, x + 0.4, y + 0.4, s, hex('e0c684'), 0.5); print(q, text, x, y, s, hex('1d160b'), 0.95); }
  const d = new Dice(733); for (let i = 0; i < 16; i++) { const x = d.in(-14, 22), y = d.in(-10, 20); q.crease(x, y, x + d.in(-6, 6), y + d.in(-4, 4), 0.35, -0.3, 3, hex('e0c684'), 0.5); }
  return q;
}
function below() {
  const q = new Clay(150, 104);
  q.slab(0, 0, 75, 52, 0, 1, 0.5, (x, y) => dim(hex('2a2018'), 0.5 + fbm(x * 0.1, y * 0.1) * 0.7), { rough: 2 });
  const cx = -18, cy = 4;
  for (let i = 0; i < 9; i++) { const a = i * TAU / 9 + 0.2; tube(q, [[cx + Math.cos(a) * 40, cy + Math.sin(a) * 38, 11, 2], [cx + Math.cos(a) * 58, cy + Math.sin(a) * 54, 7, 1]], (x, y, t) => dim(mix(hex('241b13'), hex('5e4a36'), noise(x * 0.3, y * 0.3)), 0.7 + t.dome * 0.4), { rough: 2 }); }
  q.all((i, x, y) => {
    const dx = x - cx, dy = y - cy, a = Math.atan2(dy, dx), r = Math.hypot(dx, dy * 1.05) / (1 + 0.05 * Math.sin(a * 3 + 1) + 0.03 * Math.sin(a * 7)); if (r > 49) return;
    const bark = r > 45, off = Math.hypot(dx - 3, dy * 1.05 + 2), wob = off + (fbm(Math.cos(a) * 2 + 5, Math.sin(a) * 2 + 5) - 0.5) * 4, ring = Math.abs(((wob / (2.6 + noise(Math.floor(wob / 7), 3) * 1.4)) % 1 + 1) % 1 - 0.5) * 2, crack = Math.min(...[0.6, 2.7, 4.6].map((k) => Math.abs(Math.sin(a - k)) * off + (Math.cos(a - k) < 0 ? 99 : 0)));
    q.z[i] = bark ? 13 + noise(a * 14, r) * 3 : 16 + ring * 0.5 - (crack < 0.7 ? 1.6 : 0); q.id[i] = 2;
    q.rgb.set(bark ? dim(hex('3e2f22'), 0.6 + noise(a * 20, r) * 0.7) : dim(crack < 0.7 ? hex('2b1e13') : mix(hex('b08d5c'), hex('7a5a35'), smooth(0.45, 0.85, ring) * 0.75), 0.82 + noise(x * 1.4, y * 1.4) * 0.12 + smooth(40, 0, off) * 0.12), i * 3);
  });
  for (let k = -10; k < 11; k++) q.crease(cx - 44, cy + k * 4, cx + 44, cy + k * 4 + 3, 0.4, -0.25, 2, hex('6d5133'), 0.25);
  ticket(q, 34, 4, 18, 41, { load: '182', name: false, torn: true, a: 0.1, old: 0.85 });
  q.blob(33, -11, 2, 2, 20, 3, steel, { gloss: 0.9 });
  return q;
}

// --- small, for the world ---
function spike() { const q = new Clay(20, 16), d = new Dice(741); q.slab(0, 0, 5, 5, 0, 1.6, 0.6, steel, { gloss: 0.5 }); for (let i = 0; i < 9; i++) q.slab(d.in(-1, 1), d.in(-1, 1), 7, 4.4, 1.6 + i * 0.9, 0.8, 0.3, dim(hex('a3966f'), d.in(0.75, 1.1)), {}, d.in(-0.8, 0.8)); q.limb(0, 0, 0.6, 10, 0.6, -1, 0.3, 18, steel, { gloss: 1 }); return q; }
/** For the ledger. */
function mark() { const q = new Clay(44, 26); q.slab(0, 0, 21.5, 12.5, 0, 1, 0.4, (x, y) => dim(hex('a89b78'), 0.86 + fbm(x * 0.3, y * 0.3) * 0.25)); sign(q, new Dice(743), -17, -9, 9, 0.95, [0, 0, 0]); q.all((i) => { if (q.rgb[i * 3] > 0.3) q.z[i] = -1; else { q.z[i] = 0.4; q.rgb.set(INK, i * 3); } }); return q; }
function dish(kind: 0 | 1 | 2) {
  const q = new Clay(20, 20);
  if (!kind) { q.blob(0, 0, 8.6, 8.6, 0, 5, tin, { gloss: 0.7 }); q.blob(0, 0, 5.4, 5.4, 4.6, 1.2, tin, { gloss: 0.8 }); return q; }
  q.blob(0, 0, 8.8, 8.8, 0.4, 5, tin, { gloss: 0.8 });
  q.all((i, x, y) => { const r = Math.hypot(x, y); if (r > 6.6) return; q.z[i] = 1 + (r / 6.6) ** 2 * 1.6; q.rgb.set(dim(hex('5b5f5d'), 0.55 + noise(x, y) * 0.3), i * 3); q.gloss[i] = 0.6; });
  if (kind === 2) q.blob(0, 0, 6, 6, 1.4, 3, (x, y, t) => dim(mix(hex('5a3420'), hex('8a5a38'), noise(x * 1.1, y * 1.1)), 0.6 + t.dome * 0.4), { gloss: 0.5, rough: 1.8, grain: 1.2 });
  return q;
}
function tinBox() { const q = new Clay(18, 18); q.blob(0, 0, 6.6, 6.6, 0, 12, (x, y, t) => dim(mix(hex('7a2f22'), hex('5e3a22'), smooth(0.45, 0.62, fbm(x * 0.5, y * 0.5))), 0.55 + t.dome * 0.6), { gloss: 0.7 }); q.blob(0, 0, 5, 5, 11, 1, tin, { gloss: 0.9 }); return q; }
/** A hand bell on its side. */
function handBell() { const q = new Clay(26, 16); q.limb(-11, 0, 1.6, 3, -2, 0, 1.3, 4, grain(hex('5d3a20'), 4), { gloss: 0.6 }); q.limb(-2, 0, 2.2, 1.6, 7, 0, 4.4, 0.8, brass, { gloss: 1 }); q.limb(7, 0, 5, 0.4, 9, 0, 6, 0.2, brass, { gloss: 1 }); return q; }
function paw() { const q = new Clay(10, 10), c = hex('2a2119'); q.blob(-1.2, 0, 1.9, 2.2, 0, 0.3, c, { gloss: 0.3 }); for (const [x, y] of [[1.4, -2.3], [2.6, -0.8], [2.6, 0.8], [1.4, 2.3]] as const) q.blob(x, y, 0.95, 0.8, 0, 0.3, c, { gloss: 0.3 }); return q; }
/** Short, clean hair, russet over the back and pale underneath. */
const hair = (pale = 0): Fill => (x, y, t) => {
  const lie = noise(x * 0.5, y * 2.4) * 0.6 + noise(x * 1.2 + 5, y * 4.2) * 0.4;
  return dim(mix(mix(hex('5a3018'), hex('9a5f30'), lie), hex('b3a184'), clamp(pale + (1 - t.dome) * 0.2)), 0.72 + t.dome * 0.34);
};
/** Rump at -19, chest at 13, as the spine bends it. */
function coatBody() {
  const q = new Clay(60, 30), d = new Dice(761);
  q.path([[-19, 0, 7.2, 2], [-10, 0, 6.6, 3], [-2, 0, 7, 3.2], [8, 0, 8.4, 3], [15, 0, 7.4, 3]], hair(), { id: 1, rough: 0.7 }); q.path([[14, 0, 6.4, 4], [22, 0, 5, 5]], hair(), { id: 1, rough: 0.6 });
  for (const s of [-1, 1]) { q.blob(-15, s * 5, 6.8, 4, 3, 4.6, hair(), { id: 1, rough: 0.5 }, s * 0.2); q.blob(9.5, s * 5.4, 6, 3.6, 4.4, 4, hair(), { id: 1, rough: 0.5 }, -s * 0.3); }
  q.paint((x, y, c) => mix(c, hex('32190d'), 0.5 * (1 - smooth(0.6, 2.8, Math.abs(y) + fbm(x * 0.3, y * 0.3) * 1.6)) * smooth(18, 8, x)));
  for (let i = 0; i < 110; i++) { const x = d.in(-24, 17), s = d.next() < 0.5 ? -1 : 1, w = 6.4 + 1.4 * smooth(0, 9, x); q.limb(x, s * w, 0.5, 4, x - d.in(1.4, 3), s * (w + d.in(0.3, 1.5)), 0.15, 2.5, dim(hex('87603a'), d.in(0.6, 1.2)), { id: 1 }); }
  // A leather collar, with something brass hung on it.
  q.all((i, x, y) => { if (q.z[i] < 0 || Math.abs(x - 19.2) > 1.3) return; q.z[i] += 0.7; q.rgb.set(dim(hex('5e1d14'), 0.8 + noise(x * 2, y * 2) * 0.4), i * 3); q.gloss[i] = 0.7; q.id[i] = 5; });
  q.blob(19.4, 0, 1, 1, 10.4, 1, brass, { gloss: 1 }); q.blob(20.6, 5.6, 1.7, 1.7, 5, 2.4, brass, { gloss: 1 });
  return q;
}
/** Head and closed muzzle, ears folded, nose at +15. */
function coatHead() {
  const q = new Clay(40, 26), d = new Dice(763);
  q.blob(-2, 0, 7, 6.2, 1, 6.4, hair(), { id: 1, rough: 0.5 }); q.limb(-8, 0, 5.4, 1, -2, 0, 5.4, 1, hair(), { id: 1 });
  q.path([[2, 0, 4.6, 2.4], [8, 0, 3.6, 2.6], [13, 0, 2.9, 2.4]], hair(0.25), { id: 1, rough: 0.4 }); q.blob(14.8, 0, 1.7, 2, 3.4, 1.8, hex('14100e'), { gloss: 1 });
  // A white blaze between the eyes, gone grey about the mouth.
  q.paint((x, y, c, _z, id) => id === 1 ? mix(c, hex('b9ad97'), Math.max(0.85 * (1 - smooth(0.9, 2, Math.abs(y) + noise(x, y) * 0.7)) * smooth(-7, -3, x), 0.55 * smooth(8, 13, x))) : undefined);
  for (const s of [-1, 1]) {
    q.path([[-3.4, s * 4.8, 2.6, 6], [-5.4, s * 7.8, 2.9, 5], [-4.6, s * 10, 1.4, 3]], (x, y, t) => dim(hair()(x, y, t), 0.6), { id: 2, rough: 0.5 });
    q.blob(3, s * 3.3, 1.1, 1, 5.2, 1, hex('1c0f08'), { gloss: 1 }); q.blob(3.3, s * 3.1, 0.35, 0.35, 6.2, 0.4, hex('d9cfae'), { gloss: 1 }); q.limb(0.4, s * 3.3, 0.8, 7, 4.2, s * 2.3, 0.5, 5.6, hair(), { id: 1 });
  }
  for (let i = 0; i < 14; i++) { const s = i % 2 ? 1 : -1, x = d.in(9, 12); q.limb(x, s * 2.4, 0.2, 3.4, x + d.in(-1, 1.5), s * d.in(4.6, 6), 0.1, 2.4, hex('8d8473')); }
  return q;
}
/** Hip at -14, paw at 12, with a white foot. */
function coatLeg() {
  const q = new Clay(38, 14);
  q.path([[-14, 0, 5.2, 1], [-7, 0, 4.3, 1], [1, 0, 3, 1], [10, 0, 2.6, 0.8]], hair(0.1), { id: 1, rough: 0.4 }); q.blob(12.6, 0, 3.6, 3.1, 0.3, 2.4, hair(0.7), { id: 1 });
  q.paint((x, y, c) => mix(c, hex('b0a48d'), 0.8 * smooth(4, 9, x + noise(x, y) * 3))); for (const y of [-1.1, 1.1]) q.crease(13, y, 16, y * 1.2, 0.4, -0.7, 1, hex('4a3a2c'));
  return q;
}
function coatTail() {
  const q = new Clay(34, 16), d = new Dice(765);
  q.path([[-13, 0, 2.8, 1.2], [-3, 0, 3.2, 1.2], [6, 0, 2.8, 1], [12, 0, 1.2, 1]], hair(), { id: 1, rough: 0.5 });
  for (let i = 0; i < 120; i++) { const x = d.in(-11, 12), s = d.next() < 0.5 ? -1 : 1, w = 2.8 - Math.max(0, x) * 0.1; q.limb(x, s * w * 0.6, 0.5, 2, x + d.in(1.6, 3.6), s * (w + d.in(0.2, 1.9)), 0.15, 1, dim(mix(hex('87603a'), hex('b3a184'), smooth(5, 11, x)), d.in(0.65, 1.2)), { id: 1 }); }
  return q;
}
/** A steel plate. */
function hatch(open: boolean) {
  const q = new Clay(open ? 60 : 44, 78);
  if (!open) { q.slab(0, 0, 20, 18, 0, 3, 0.8, steel, { gloss: 0.4 }); for (const x of [-15, 15]) for (const y of [-13, 13]) q.blob(x, y, 1.3, 1.3, 3, 1, steel, { gloss: 0.8 }); q.path([[-4, 11, 0.9, 3], [-3, 13, 0.9, 5], [3, 13, 0.9, 5], [4, 11, 0.9, 3]], steel, { gloss: 0.8 }); return q; }
  q.slab(0, 0, 21, 19, 0, 1.6, 0.8, steel, { gloss: 0.4 }); q.slab(0, 0, 18.5, 16.5, 1.6, 0.2, 0.2, (x, y) => dim(mix(hex('050404'), hex('6b5130'), smooth(12, 0, Math.hypot(x, y + 3)) * 0.5), 1)); q.slab(0, -26, 20, 8, 3, 9, 1, steel, { gloss: 0.5 });
  return q;
}
/** A wall switch with a lever, and its conduit. */
function throwSwitch() { const q = new Clay(22, 22); q.slab(0, 0, 8, 8, 2, 7, 1, iron(hex('3a4438')), { gloss: 0.5 }); q.limb(0, 4, 1.4, 10, 0, -4, 1.4, 12, hex('7c2620'), { gloss: 0.8 }); q.blob(0, 4, 2.4, 2.4, 9, 2, brass, { gloss: 1 }); return q; }
/** Wear and tear for a cab. */
function knock() { const q = new Clay(34, 26), d = new Dice(751); q.blob(-3, -4, 9, 5.6, 0, 2.2, (x, y, t) => dim(mix(hex('3a1310'), hex('8a8d8a'), smooth(0.55, 0.7, fbm(x * 0.5, y * 0.5)) * 0.7), 0.4 + t.dome * 0.45), { gloss: 0.6 }, 0.35); for (let i = 0; i < 5; i++) q.crease(d.in(-10, 2), d.in(-9, 0), d.in(-10, 4), d.in(-9, 1), 0.6, -1.2); q.blob(11, 7, 4.6, 4.6, 0, 3, hex('11100f'), { gloss: 1 }); for (let i = 0; i < 6; i++) { const a = i * 1.05 + 0.3; q.limb(11, 7, 0.3, 3, 11 + Math.cos(a) * 4.4, 7 + Math.sin(a) * 4.4, 0.3, 1.6, hex('8f9a94')); } return q; }
/** The moving part of the weighing beam: a long brass arm and a sliding weight. Turns about its middle. */
function beamArm() { const q = new Clay(92, 18); q.limb(-41, 0, 1.5, 3, 41, 0, 1.3, 3, brass, { id: 2, gloss: 1 }); for (let i = 0; i < 22; i++) { const x = -34 + i * 3.2; q.crease(x, -1.4, x, 0.6, 0.25, -0.5, 2, hex('2a200e'), 0.9); } q.slab(-14, 0, 3.2, 4.6, 3, 5, 0.8, iron(hex('4a4e4f')), { gloss: 0.8 }); q.blob(-30, 0, 2.4, 2.4, 3, 3.4, steel, { gloss: 0.9 }); q.blob(0, 0, 2.2, 2.2, 5, 2, steel, { gloss: 1 }); return q; }
/** What is left when something gets hit: a bit of straw and sacking. */
function tuft() { const q = new Clay(10, 6), d = new Dice(761); for (let i = 0; i < 6; i++) q.limb(d.in(-4, 0), d.in(-1.6, 1.6), 0.35, 0.6, d.in(0, 4), d.in(-1.6, 1.6), 0.25, 1, dim(hex('9a8344'), d.in(0.7, 1.1))); q.blob(0, 0, 1.6, 1.2, 0.4, 0.8, cloth(hex('4a3f2a'), hex('6f6146'))); return q; }

export const pieces: Record<string, Clay> = {
  slips: slips(), tag: tag(), below: below(), spike: spike(), mark: mark(), dish0: dish(0), dish1: dish(1), dish2: dish(2), tinBox: tinBox(), handBell: handBell(), paw: paw(), hatch0: hatch(false), hatch1: hatch(true), throwSwitch: throwSwitch(), knock: knock(), beamArm: beamArm(), tuft: tuft(), coat0: coatBody(), coat1: coatHead(), coat2: coatLeg(), coat3: coatTail(),
};
