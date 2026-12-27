// Lights a few parts the way the game does, enlarged, to judge the sculpting.
import { writeFileSync } from 'node:fs';
import { png } from './png.ts';
import { type Clay, clamp, type Rgb } from './clay.ts';
import * as F from './figures.ts';
import * as C from './camp.ts';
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
const LIST: [Clay, number, number][] = [[F.playerTorso(), 28, 30], [F.shamblerTorso(), 86, 32], [F.playerHead(), 132, 16], [F.shamblerHead(), 164, 16], [F.playerArm(), 140, 42], [F.shamblerArm(), 144, 62], [F.rifle(), 34, 72], [F.hatchet(), 90, 74], [F.looseLeg(), 208, 14], [F.shamblerChest(), 240, 44], [F.shamblerFace(), 226, 80], [F.trouser([0.15, 0.15, 0.13], 1), 196, 66], [F.fist(), 200, 84], [F.houndBody(), 34, 100], [F.houndHead(), 80, 100], [F.houndJaw(), 104, 98], [F.houndLeg(), 132, 100], [F.houndTail(), 168, 100]];
const FALLEN: [Clay, number, number][] = [[F.lyingLegs(0), 44, 28], [F.lyingLegs(1), 126, 28], [F.lyingLegs(2), 208, 28], [F.lyingLegs(0, 1), 44, 78], [F.lyingLegs(0, 2), 126, 78], [F.looseLeg(), 196, 70], [F.houndSide(), 36, 122], [F.houndHind(), 84, 126], [F.houndFore(), 112, 126], [F.houndHind(true), 140, 126], [F.houndProfile(), 176, 116], [F.trouser([0.15, 0.15, 0.13], 1), 222, 100], [F.houndLeg(), 222, 126]];
const NEW: [Clay, number, number][] = [[F.runnerTorso(), 30, 30], [F.runnerChest(), 84, 28], [F.runnerHead(), 126, 18], [F.runnerFace(), 126, 48], [F.runnerArm(), 176, 14], [F.lyingLegs(0, 0, F.FRESH), 190, 50], [F.barefoot(F.FRESH, 2), 250, 14], [F.houndTail(), 250, 40], [F.listenerTorso(), 32, 100], [F.listenerChest(), 88, 100], [F.listenerHead(), 134, 98], [F.listenerArm(), 188, 90], [F.lyingLegs(1, 0, F.GROWN), 194, 124], [F.playerArm(), 100, 142], [F.shamblerArm(), 40, 144]];
const WOODS: [Clay, number, number][] = [[C.pine(0), 38, 38], [C.pine(1), 112, 38], [C.snag(), 180, 34], [C.giant(), 62, 138], [C.fern(0), 238, 20], [C.fern(1), 238, 60], [C.bush(0), 150, 98], [C.bush(1), 200, 98], [C.grass(0), 250, 92], [C.leaves(0), 150, 136], [C.twigs(1), 204, 136], [C.shrooms(), 246, 122], [C.pebbles(), 250, 150], [C.rock(0), 160, 184], [C.rock(1), 230, 188]];
const TIMBER: [Clay, number, number][] = [[C.stump(), 32, 32], [C.trunk(0), 104, 14], [C.trunk(1), 104, 40], [C.beam(), 184, 14], [C.splinter(), 164, 40], [C.branch(0), 220, 44], [C.growth(0), 38, 102], [C.growth(1), 112, 100], [C.washout(), 196, 108], [C.engine(), 44, 172], [C.wreck(), 138, 186], [C.well(), 226, 182]];
const MADE: [Clay, number, number][] = [[C.masonry(), 38, 38], [C.concrete(), 122, 16], [C.mesh(), 100, 42], [C.gate(), 200, 42], [C.barrel(), 188, 16], [C.crate(), 236, 82], [C.woodpile(), 122, 72], [C.range(), 196, 76], [C.sawbench(), 70, 128], [C.blade(), 180, 108], [C.cart(), 200, 140], [C.wheel(), 154, 112], [C.tent(), 44, 192], [C.crane(), 122, 192], [C.boom(), 200, 176], [C.belt(), 200, 204]];
const REST: [Clay, number, number][] = [[C.trough(), 230, 60], [C.tower(), 70, 138], [C.trough(), 180, 80], [C.post(), 250, 80], [C.straw(), 168, 116], [C.foam(), 230, 108], [C.workbench(), 184, 160], [C.grindstone(), 246, 150], [C.aidbox(), 164, 196], [C.bandage(), 200, 192], [C.bud(0), 216, 192], [C.bud(2), 228, 192], [C.sidearm(), 246, 188], [C.mouth(), 210, 208], [C.lung(), 236, 206], [C.lens(), 258, 206], [C.sawbar(), 166, 140], [C.backblade(), 200, 208], [C.veins(), 252, 124], [C.quill(), 214, 134]];
const YARD: [Clay, number, number][] = [[C.cab(), 78, 64], [C.bed(), 210, 60], [C.door(false), 58, 170], [C.door(true), 172, 170], [C.doorHung(), 50, 226], [C.doorStub(), 120, 226], [C.sill(), 190, 226], [C.doghouse(), 38, 270], [C.tether(), 112, 270], [C.rails(), 206, 262], [F.playerTorso(), 250, 140], [C.binder(), 145, 60]];
const LISTS = [LIST, FALLEN, NEW, WOODS, TIMBER, MADE, REST, YARD];
const HIGH = [118, 155, 155, 222, 226, 226, 220, 300];
if (process.argv[1].endsWith('preview.ts')) LISTS.forEach((list, i) => { if (!process.argv[2] || process.argv.slice(2).includes(`${i}`)) writeFileSync(`/tmp/a${i + 2}.png`, scene(270, HIGH[i], list.map(([c, x, y]) => ({ c, x, y, a: 0, z: 5 })), 6, [90, -40, 110])); });
