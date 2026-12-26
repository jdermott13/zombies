// Bakes every piece of art into one sheet, in three layers: colour; facing and height; gloss, glow and coverage.
// Run with `npm run art` after changing anything in this folder. The game loads the results from public/art.
import { mkdirSync, writeFileSync } from 'node:fs';
import { FINE, hex, type Clay } from './clay.ts';
import { png } from './png.ts';
import * as F from './figures.ts';
import * as R from './room.ts';

const pieces: Record<string, Clay> = {
  coat: F.playerTorso(), cap: F.playerHead(), arm: F.playerArm(), fist: F.fist(), boot: F.boot(hex('282821'), hex('402917'), 8), rifle: F.rifle(), hatchet: F.hatchet(),
  shBody: F.shamblerTorso(), shHead: F.shamblerHead(), shArm: F.shamblerArm(), shLeg: F.shamblerLeg(), legs0: F.lyingLegs(0), legs1: F.lyingLegs(1), legs2: F.lyingLegs(2), oneLeg0: F.lyingLegs(0, 1), oneLeg1: F.lyingLegs(2, 1), noLegs: F.lyingLegs(0, 2), shChest: F.shamblerChest(), shFace: F.shamblerFace(), shBoot: F.boot(hex('1e2024'), hex('332417'), 3, true), leg: F.trouser(hex('282821'), 12), shThigh: F.trouser(hex('1e2024'), 13),
  hdBody: F.houndBody(), hdHead: F.houndHead(), hdJaw: F.houndJaw(), hdSnout: F.houndSnout(), hdLeg: F.houndLeg(), hdTail: F.houndTail(), hdSide: F.houndSide(), hdHind: F.houndHind(), hdFore: F.houndFore(), hdHindCut: F.houndHind(true), hdForeCut: F.houndFore(true), hdProfile: F.houndProfile(),
  bloom: F.bloom(), stub: F.stub(), chunk0: F.chunk(1), chunk1: F.chunk(2), chunk2: F.chunk(5),
  board0: R.board(0), board1: R.board(1), board2: R.board(2), board3: R.board(3), broken: R.brokenBoard(), log0: R.log(0), log1: R.log(1), log2: R.log(2), logEnd: R.logEnd(),
  bunk0: R.bunk(0), bunk1: R.bunk(1), bunk2: R.bunk(2), stove: R.stove(), table: R.table(), lantern: R.lantern(), rug: R.rug(), chest: R.chest(), boots: R.boots(), litter: R.litter(),
  pool0: R.splat(0), pool1: R.splat(1), burst0: R.splat(2), burst1: R.splat(3), flash: R.flash(),
};
const W = 2048, GAP = 8;
const at: Record<string, [number, number, number, number]> = {};
let x = GAP, y = GAP, row = 0;
for (const [name, c] of Object.entries(pieces).sort((a, b) => b[1].rows - a[1].rows)) {
  if (x + c.cols + GAP > W) { x = GAP; y += row + GAP; row = 0; }
  at[name] = [x, y, c.cols, c.rows];
  x = Math.ceil((x + c.cols + GAP) / 4) * 4;
  row = Math.max(row, Math.ceil(c.rows / 4) * 4);
}
const H = Math.ceil((y + row + GAP) / 256) * 256, layers = [0, 1, 2].map(() => new Uint8Array(W * H * 3));
for (let i = 0; i < W * H; i++) { layers[1][i * 3] = layers[1][i * 3 + 1] = 128; }
for (const [name, c] of Object.entries(pieces)) {
  const f = c.fire(), [ox, oy] = at[name];
  [f.color, f.form, f.extra].forEach((src, k) => { for (let j = 0; j < f.rows; j++) layers[k].set(src.subarray(j * f.cols * 3, (j + 1) * f.cols * 3), ((oy + j) * W + ox) * 3); });
}
mkdirSync('public/art', { recursive: true });
['color', 'form', 'extra'].forEach((n, k) => writeFileSync(`public/art/${n}.png`, png(layers[k], W, H)));
writeFileSync('src/game/atlas.ts', `// Written by art/bake.ts. Where each piece of art sits on the sheet, in texels: x, y, width, height.
export const SHEET = { w: ${W}, h: ${H}, fine: ${FINE} };
export const ATLAS = {
${Object.entries(at).map(([n, r]) => `  ${n}: [${r.join(', ')}],`).join('\n')}
} as const;
export type Art = keyof typeof ATLAS;
`);
console.log(`${Object.keys(pieces).length} pieces on a ${W} x ${H} sheet`);
