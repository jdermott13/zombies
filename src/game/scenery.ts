import type { Renderer } from '../core/renderer';
import type { Block, Decor, Paint, WorldMap } from '../map/world';
import { cut, half, place, type Art, type Tint } from './art';

type Rgb = readonly [number, number, number];
type Put = (kind: 0 | 1, fx: number, fy: number, hw: number, hh: number, z: number, c: Rgb, turn?: number, gloss?: number) => void;
const WOOD: Rgb = [0.32, 0.22, 0.14], DARK: Rgb = [0.2, 0.14, 0.1], PALE: Rgb = [0.46, 0.34, 0.2], IRON: Rgb = [0.3, 0.3, 0.32], STONE: Rgb = [0.3, 0.3, 0.29], GROWTH: Rgb = [0.4, 0.13, 0.1], CLOTH: Rgb = [0.28, 0.28, 0.24];
const shade = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k];

/** How each solid thing is drawn, along its own length. Placeholder shapes until the art stage. */
const LOOKS: Record<string, (put: Put, b: Block, t: number) => void> = {
  fence: (put, b) => { put(1, 0, 0, b.hw, 1.6, 26, IRON, 0, 0.5); for (let x = -b.hw; x <= b.hw; x += 13) put(1, x, 0, 1.4, 4, 40, IRON, 0, 0.5); },
  bars: (put, b) => { put(1, 0, 0, b.hw, 2, 26, IRON, 0, 0.6); for (let x = -b.hw; x <= b.hw; x += 9) put(1, x, 0, 1.5, 5, 44, IRON, 0, 0.6); put(1, 0, 0, 7, 8, 46, [0.5, 0.4, 0.2], 0, 0.8); },
  logs: (put, b) => { const n = Math.max(1, Math.round((b.hh + b.r) / 9)); for (let i = 0; i < n; i++) { const y = (i + 0.5) / n * 2 * (b.hh + b.r) - (b.hh + b.r); put(1, (i % 2) * 5 - 2, y, b.hw + b.r - 5, (b.hh + b.r) / n * 0.92, 54 + (i % 2) * 8, shade(WOOD, 0.9 + (i % 3) * 0.12)); put(0, b.hw + b.r - 6 + (i % 2) * 5, y, 3, (b.hh + b.r) / n * 0.8, 62, PALE); } },
  planks: (put, b) => { for (let i = -1; i <= 1; i++) put(1, i * 2, i * b.hh * 0.6, b.hw, b.hh * 0.28, 24, shade(PALE, 0.85 + 0.1 * i)); },
  stove: (put, b) => { b.r ? put(0, 0, 0, b.r, b.r, 40, IRON, 0, 0.5) : put(1, 0, 0, b.hw, b.hh, 40, IRON, 0, 0.5); put(0, 0, 0, 5, 5, 42, [1.5, 0.5, 0.15]); },
  firepit: (put, b, t) => { put(0, 0, 0, b.r, b.r, 6, STONE); put(0, 0, 0, b.r - 5, b.r - 5, 0, [0.06, 0.05, 0.05]); for (let i = 0; i < 5; i++) put(0, Math.cos(i * 1.3) * 5, Math.sin(i * 1.3) * 5, 3.5 + Math.sin(t * 9 + i * 2), 3.5, 0, [2.2, 0.7 + 0.2 * Math.sin(t * 7 + i), 0.15]); },
  barrel: (put, b) => { put(0, 0, 0, b.r, b.r, 34, shade(IRON, 0.9), 0, 0.5); put(0, 0, 0, b.r * 0.72, b.r * 0.72, 32, DARK); },
  crate: (put, b) => { put(1, 0, 0, b.hw, b.hh, 36, PALE); put(1, 0, 0, b.hw - 4, b.hh - 4, 35, WOOD); },
  woodpile: (put, b) => { for (let x = -b.hw + 6; x < b.hw; x += 12) for (let y = -b.hh + 6; y < b.hh; y += 12) put(0, x, y, 5.6, 5.6, 34, shade(PALE, 0.8 + 0.3 * Math.abs(Math.sin(x * 7 + y)))); },
  machine: (put, b) => { put(1, 0, 0, b.hw, b.hh, 50, IRON, 0, 0.4); put(1, -b.hw * 0.3, 0, b.hw * 0.4, b.hh * 0.7, 58, [0.34, 0.22, 0.12], 0, 0.3); put(0, b.hw * 0.55, 0, 6, 6, 62, DARK); },
  wreckage: (put, b) => { for (let i = 0; i < 7; i++) put(1, Math.sin(i * 2.4) * b.hw * 0.5, Math.cos(i * 1.7) * b.hh * 0.5, b.hw * 0.55, 6, 44 + i * 2, shade(WOOD, 0.7 + (i % 3) * 0.2), i * 1.1); },
  rock: (put, b) => { put(0, 0, 0, b.r, b.r * 0.94, 46, STONE, b.x); put(0, -b.r * 0.15, -b.r * 0.12, b.r * 0.66, b.r * 0.55, 58, shade(STONE, 1.15), b.y); },
  stone: (put, b) => { put(1, 0, 0, b.hw, b.hh, b.low ? 14 : 96, STONE); if (!b.low) put(1, 0, 0, b.hw - 9, b.hh - 9, 104, shade(STONE, 0.75)); },
  post: (put, b) => put(0, 0, 0, b.r, b.r, 74, WOOD),
  leg: (put, b) => put(1, 0, 0, b.hw, b.hh, 88, WOOD),
  concrete: (put, b) => put(1, 0, 0, b.hw, b.hh, 34, [0.42, 0.42, 0.4]),
  stump: (put, b) => { put(0, 0, 0, b.r, b.r, 13, DARK); put(0, 0, 0, b.r * 0.78, b.r * 0.78, 15, PALE); put(0, 1, 0, b.r * 0.4, b.r * 0.4, 15, shade(PALE, 0.8)); },
  well: (put, b) => { put(0, 0, 0, b.r, b.r, 24, STONE); put(0, 0, 0, b.r - 6, b.r - 6, 0, [0.02, 0.02, 0.025]); },
  sawtable: (put, b) => { put(1, 0, 0, b.hw, b.hh, 24, WOOD); put(1, 0, -b.hh * 0.8, b.hw, 3, 28, IRON, 0, 0.6); },
  trailer: (put, b) => { put(1, 0, 0, b.hw, b.hh, 34, IRON, 0, 0.4); for (let i = -2; i <= 2; i++) put(1, 0, i * 9, b.hw - 4 + (i % 2) * 4, 4.6, 70 - Math.abs(i) * 6, shade(WOOD, 1 + (i % 2) * 0.12)); },
  cab: (put, b) => { put(1, 0, 0, b.hw, b.hh, 64, [0.33, 0.12, 0.09], 0, 0.7); put(1, b.hw * 0.25, 0, 5, b.hh - 4, 66, [0.12, 0.16, 0.18], 0, 1); },
  cart: (put, b) => { put(1, 0, 0, b.hw, b.hh, 26, WOOD); put(1, 0, 0, b.hw - 5, b.hh - 5, 20, DARK); put(1, -b.hw - 10, 0, 14, 1.8, 16, WOOD); },
  wheel: (put, b) => { put(0, 0, 0, b.r, b.r, 8, WOOD); put(0, 0, 0, b.r - 3, b.r - 3, 5, DARK); put(1, 0, 0, b.r, 1.2, 8, WOOD); },
  tent: (put, b) => { put(1, 0, -b.hh * 0.5, b.hw, b.hh * 0.5, 40, CLOTH); put(1, 0, b.hh * 0.5, b.hw, b.hh * 0.5, 34, shade(CLOTH, 0.75)); put(1, 0, 0, b.hw, 1.4, 46, DARK); },
  crane: (put, b) => { put(0, 0, 0, b.r, b.r, 80, IRON, 0, 0.5); put(0, 0, 0, b.r * 0.5, b.r * 0.5, 90, [0.4, 0.3, 0.12], 0, 0.5); },
  growth: (put, b, t) => { const s = 1 + 0.04 * Math.sin(t * 1.7 + b.x); put(0, 0, 0, b.r * 1.15 * s, b.r * s, 60, GROWTH, b.x, 0.7); for (let i = 0; i < 5; i++) put(0, Math.cos(i * 1.26 + b.y) * b.r * 0.7, Math.sin(i * 1.26 + b.y) * b.r * 0.7, b.r * 0.34 * s, b.r * 0.26, 66, i % 2 ? [0.5, 0.38, 0.2] : shade(GROWTH, 1.3), i * 1.26, 0.7); },
  boulder: (put, b) => { put(0, 0, 0, b.r, b.r * 0.9, 34, STONE, b.x); put(0, 2, -2, b.r * 0.6, b.r * 0.5, 40, shade(STONE, 1.2), b.y); },
  washout: (put, b) => { put(0, 0, 0, b.r, b.r * 0.9, 0, [0.05, 0.05, 0.045], b.x, 0.9); put(0, 0, 0, b.r * 0.7, b.r * 0.6, 0, [0.02, 0.025, 0.028], b.y, 1); },
};
const trunk = (c: Rgb, z: number) => (put: Put, b: Block) => {
  put(1, 0, 0, b.hw, b.r, z, c);
  for (let i = -1; i <= 1; i += 2) { put(0, i * b.hw, 0, 4, b.r * 0.95, z, PALE); put(1, 0, i * b.r * 0.4, b.hw * 0.9, 1.2, z + 1, shade(c, 0.7)); }
};
Object.assign(LOOKS, {
  float: trunk(DARK, 6), jam: trunk(WOOD, 26), beam: trunk(WOOD, 34), seat: trunk(WOOD, 12), belt: LOOKS.planks, ramp: LOOKS.stone, trough: (put: Put, b: Block) => put(1, 0, 0, b.hw, b.hh, 20, WOOD),
  // A fallen tree keeps its broken branches.
  fallen: (put: Put, b: Block) => {
    trunk(shade(WOOD, 0.8), 32)(put, b);
    for (let i = 0; i < 6; i++) { const x = (i / 5 - 0.5) * b.hw * 1.6, side = i % 2 ? 1 : -1; put(1, x, side * (b.r + 9), 13, 2, 24, WOOD, side * 1.1); put(0, x + 6, side * (b.r + 19), 13, 8, 28, [0.09, 0.15, 0.09], i); }
  },
});

/** A number from 0 to 1 that is always the same for the same spot. */
const pick = (x: number, y: number) => { const v = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return v - Math.floor(v); };
/** Things already drawn as finished art. Sizes follow the solid shape, so what you see is what you bump into. */
type Draw = (put: (art: Art, fx: number, fy: number, z: number, size?: number, turn?: number, sy?: number) => void, b: Block) => void;
const FINISHED: Record<string, Draw> = {
  wall: (put, b) => {
    const n = Math.max(1, Math.round(b.hw * 2 / 66)), l = b.hw * 2 / n;
    for (let i = 0; i < n; i++) put(`log${Math.floor(pick(b.x + i * 7, b.y) * 3)}` as Art, -b.hw + (i + 0.5) * l, 0, 58, l / 67, pick(b.x, b.y + i) < 0.5 ? 0 : Math.PI, 0.86);
    for (const s of [-1, 1]) put('logEnd', s * b.hw, 0, 60, 0.78, pick(b.x + s, b.y) * 6);
  },
  bunk: (put, b) => put(`bunk${Math.floor(pick(b.x, b.y) * 3)}` as Art, 0, 0, 0, b.hw / 28.5),
  table: (put, b) => { const n = Math.max(1, Math.round(b.hw / 30)); for (let i = 0; i < n; i++) put('table', (i + 0.5) * b.hw * 2 / n - b.hw, 0, 5, b.hw / n / 30.5, pick(b.x + i, b.y) < 0.5 ? 0 : Math.PI, b.hh / 14); },
  chest: (put, b) => put('chest', 0, 0, 0, b.hw / 18),
};
const LYING: Record<string, Art> = { rug: 'rug', litter: 'litter', shoes: 'boots', stain: 'pool0', smear: 'burst0', broken: 'broken' };
const STANDING: Record<string, [Art, number]> = { lantern: ['lantern', 16] };

/** Draws the scenery in view. Things on the ground go under whoever walks past, and treetops go over them. */
export class Scenery {
  private decor = new Map<number, Decor[]>();
  private boards: Paint[];
  constructor(private map: WorldMap) {
    this.boards = map.paint.filter((p) => p.boards);
    for (const d of map.decor) { const k = this.key(d.x, d.y), at = this.decor.get(k); if (at) at.push(d); else this.decor.set(k, [d]); }
  }
  private key(x: number, y: number) { return Math.floor(y / 256) * 1000 + Math.floor(x / 256); }
  private near(cam: { x: number; y: number }, w: number, h: number, fn: (d: Decor) => void) {
    for (let y = cam.y - 40; y < cam.y + h + 296; y += 256) for (let x = cam.x - 40; x < cam.x + w + 296; x += 256) this.decor.get(this.key(x, y))?.forEach(fn);
  }
  /** What lies flat: boards, then whatever has been dropped on them. Blood goes over all of it. */
  floor(gfx: Renderer, cam: { x: number; y: number }) {
    for (const p of this.boards) {
      const c = Math.cos(p.a), s = Math.sin(p.a), L = 72.4, reach = p.hw + p.hh;
      if (p.x < cam.x - reach || p.y < cam.y - reach || p.x > cam.x + gfx.width + reach || p.y > cam.y + gfx.height + reach) continue;
      gfx.shape(1, p.x - cam.x, p.y - cam.y, p.hw, p.hh + 1, p.a, 0, 0.035, 0.028, 0.022);
      // Rows start at different points, so the joints never line up.
      for (let at = -p.hw - pick(p.x, p.y) * L, i = 0; at < p.hw; at += L, i++) {
        const from = Math.max(at, -p.hw), to = Math.min(at + L, p.hw), k = pick(p.x + i * 3.1, p.y);
        if (to - from < 2) continue;
        const mid = (from + to) / 2, tone = 0.6 + 0.4 * pick(p.y, p.x + i), tint: Tint = [tone, tone * 0.97, tone * 0.92];
        cut(gfx, `board${Math.floor(k * 4)}` as Art, p.x + c * mid - cam.x, p.y + s * mid - cam.y, p.a + (k * 8 % 1 < 0.5 ? 0 : Math.PI), (to - from) / 2 + 0.7, p.hh * 1.19, (to - from) / L, tint);
      }
    }
    this.near(cam, gfx.width, gfx.height, (d) => { const art = LYING[d.kind]; if (art) place(gfx, art, d.x - cam.x, d.y - cam.y, d.a, 0, { sx: d.r / half(art).w }); });
  }
  draw(gfx: Renderer, cam: { x: number; y: number }, t: number, over: boolean) {
    const putter = (x: number, y: number, a: number): Put => {
      const c = Math.cos(a), s = Math.sin(a), px = x - cam.x, py = y - cam.y;
      return (kind, fx, fy, hw, hh, z, col, turn = 0, gloss = 0) => gfx.shape(kind, px + fx * c - fy * s, py + fx * s + fy * c, hw, hh, a + turn, z, col[0], col[1], col[2], gloss);
    };
    if (!over) this.near(cam, gfx.width, gfx.height, (d) => {
      const put = putter(d.x, d.y, d.a);
      const up = STANDING[d.kind];
      if (up) place(gfx, up[0], d.x - cam.x, d.y - cam.y, d.a, up[1]);
      else if (d.kind === 'bush') {
        const k = 0.8 + 0.4 * Math.abs(Math.sin(d.x * 3));
        put(0, 0, 0, d.r, d.r * 0.72, 17, [0.085 * k, 0.12 * k, 0.07 * k]);
        put(0, d.r * 0.4, d.r * 0.2, d.r * 0.62, d.r * 0.42, 21, [0.12 * k, 0.16 * k, 0.085 * k], 1);
      } else if (d.kind === 'crag') { put(0, 0, 0, d.r, d.r * 0.8, 40, STONE); put(0, 2, 2, d.r * 0.6, d.r * 0.5, 46, shade(STONE, 1.2), 1); }
      else if (d.kind === 'bank') { put(0, 0, 0, d.r, d.r * 0.76, 20, shade(STONE, 0.95)); put(0, -1, -1, d.r * 0.55, d.r * 0.42, 25, shade(STONE, 1.45), 1); }
      else if (d.kind === 'rapid') {
        // Foam sliding downstream, brightest in the middle of its run.
        const run = (t * 1.7 + d.x * 0.013) % 1, k = Math.sin(run * Math.PI);
        put(0, (run - 0.5) * 44, 0, d.r * (0.6 + 0.6 * k), 1.5 * k + 0.2, 0, [0.5 * k + 0.05, 0.56 * k + 0.05, 0.58 * k + 0.05]);
        put(0, (run - 0.5) * 38 - 9, 6, d.r * 0.5 * k, 1 * k + 0.2, 0, [0.34 * k + 0.04, 0.39 * k + 0.04, 0.41 * k + 0.04]);
      }
      else if (d.kind === 'straw') for (let i = 0; i < 9; i++) put(1, Math.cos(i * 2.4) * d.r * 0.8, Math.sin(i * 2.4) * d.r * 0.6, 8, 0.8, 1, [0.4, 0.34, 0.18], i * 1.9);
    });
    for (const b of this.map.blocks) {
      const r = b.hw + b.hh + b.r + 46;
      if (b.x < cam.x - r || b.y < cam.y - r || b.x > cam.x + gfx.width + r || b.y > cam.y + gfx.height + r) continue;
      if (b.kind === 'tree' || b.kind === 'giant') {
        if (!over) continue;
        const put = putter(b.x, b.y, b.a ?? b.x), big = b.kind === 'giant', size = big ? b.r : b.r * 1.7;
        put(0, 0, 0, b.r, b.r, big ? 118 : 100, [0.2, 0.14, 0.1]);
        // Giants are too tall for their tops to be seen: only the ribbed trunk and its roots.
        if (big) for (let i = 0; i < 8; i++) { const q = i * 0.785 + 0.3; put(0, Math.cos(q) * b.r, Math.sin(q) * b.r, b.r * 0.42, b.r * 0.16, 30, DARK, q); put(0, Math.cos(q) * b.r * 0.72, Math.sin(q) * b.r * 0.72, b.r * 0.26, b.r * 0.12, 124, [0.26, 0.18, 0.12], q); }
        else for (let i = 0; i < 7; i++) { const q = i * 0.9; put(0, Math.cos(q) * size * 0.8, Math.sin(q) * size * 0.8, size * 0.72, size * 0.36, 112 + (i % 3) * 5, [0.065 + (i % 2) * 0.02, 0.125 + (i % 3) * 0.02, 0.08], q); }
        continue;
      }
      // Whatever is taller than a person hides someone standing behind its edge.
      if ((b.low ?? false) === over) continue;
      const done = b.kind === 'stove' && b.r ? (put: Parameters<Draw>[0]) => put('stove', 0, 0, 0, b.r / 14.6, pick(b.x, b.y) * 6) : FINISHED[b.kind];
      if (done) {
        const a = b.a ?? 0, c = Math.cos(a), s = Math.sin(a);
        done((art, fx, fy, z, size = 1, turn = 0, sy = size) => place(gfx, art, b.x - cam.x + fx * c - fy * s, b.y - cam.y + fx * s + fy * c, a + turn, z, { sx: size, sy }), b);
        continue;
      }
      LOOKS[b.kind]?.(putter(b.x, b.y, b.a ?? 0), b, t);
    }
    if (over) this.near(cam, gfx.width, gfx.height, (d) => {
      const put = putter(d.x, d.y, d.a);
      if (d.kind === 'saw') {
        put(0, 0, 0, d.r, 3.4, 40, [0.62, 0.63, 0.66], 0, 1);
        for (let i = 0; i < 9; i++) put(1, ((i * d.r * 0.24 + t * 260) % (d.r * 2)) - d.r, 0, 1.2, 4.6, 42, [0.9, 0.9, 0.92], 0, 1);
      } else if (d.kind === 'tower') { for (const s of [-1, 1]) { put(1, 0, s * d.r * 0.7, d.r * 0.76, 3, 120, WOOD); put(1, s * d.r * 0.7, 0, 3, d.r * 0.76, 120, WOOD); } put(1, 0, 0, d.r * 0.5, 2.4, 116, DARK, 0.785); put(1, 0, 0, d.r * 0.5, 2.4, 116, DARK, -0.785); }
      else if (d.kind === 'boom') put(1, d.r * 0.5, 0, d.r * 0.55, 4, 110, IRON, 0, 0.5);
    });
  }
}
/** Whether something is drawn by the scenery and not by the view itself. */
export const drawn = (kind: string) => kind in LOOKS || kind in FINISHED || kind === 'tree' || kind === 'giant';
