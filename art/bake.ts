// Bakes every piece of art into sheets: one that is always loaded, and one more for each map with what is only seen there.
// Each has three layers: colour; facing and height; gloss, glow and coverage.
// Run with `npm run art` after changing anything in this folder. The game loads the results from public/art.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { FINE, hex, type Clay } from './clay.ts';
import { png } from './png.ts';
import * as F from './figures.ts';
import * as R from './room.ts';
import * as C from './camp.ts';
import * as B from './boss.ts';
import { pieces as diver } from './diver.ts';
import { pieces as clues } from './clues.ts';
import { pieces as escape } from './escape.ts';
import { pieces as effects } from './effects.ts';
import { pieces as arms } from './arms.ts';
import { pieces as still } from './still.ts';
import { pieces as station } from './station.ts';
import { pieces as tunnels } from './tunnels.ts';
import { pieces as landing } from './landing.ts';
import { pieces as landingClues } from './landingclues.ts';
import { pieces as river } from './river.ts';
import { pieces as beasts } from './beasts.ts';
import { pieces as signpost } from './signpost.ts';
import * as Holdouts from './holdouts.ts';

/** Art from parts of the game that keep their own files. Each exports `pieces`. These can be seen on any map. */
const anywhere: Record<string, Clay>[] = [effects, arms, still, escape, signpost, Holdouts.pieces];
/** Art seen on one map only, by the name the map gives as its `art`. A run loads its own map's and no other's. */
const only: Record<string, Record<string, Clay>[]> = { camp: [clues, B.pieces, tunnels, Holdouts.camp], station: [station], landing: [landing, landingClues, river, beasts, diver, Holdouts.landing] };
/** Pieces from those files that turn up on other maps too: worn, carried, or kept at the base. */
const TRAVELS = ['lever', 'paper0', 'paper1', 'paper2', 'thimble', 'haulHead', 'haulJaw', 'haulPike', 'haulSaw', 'haulArm1', 'haulArm2', 'crest', 'hanger', 'sheet', 'shackle', 'doorFast',
  'diverHose', 'diverHoseEnd', 'diverLamp', 'diverBoot', 'nipper0', 'nipper1'];
const pieces: Record<string, Clay> = {
  coat: F.playerTorso(), cap: F.playerHead(), arm: F.playerArm(), fist: F.fist(), boot: F.boot(hex('282821'), hex('402917'), 8), rifle: F.rifle(), hatchet: F.hatchet(),
  shBody: F.shamblerTorso(), shHead: F.shamblerHead(), shArm: F.shamblerArm(), shLeg: F.looseLeg(), legs0: F.lyingLegs(0), legs1: F.lyingLegs(1), legs2: F.lyingLegs(2), oneLeg0: F.lyingLegs(0, 1), oneLeg1: F.lyingLegs(2, 1), noLegs: F.lyingLegs(0, 2), shChest: F.shamblerChest(), shFace: F.shamblerFace(), shBoot: F.boot(hex('1e2024'), hex('332417'), 3, true), leg: F.trouser(hex('282821'), 12), shThigh: F.trouser(hex('1e2024'), 13),
  rnBody: F.runnerTorso(), rnChest: F.runnerChest(), rnHead: F.runnerHead(), rnFace: F.runnerFace(), rnArm: F.runnerArm(), rnLeg: F.looseLeg(F.FRESH), rnThigh: F.trouser(F.FRESH.c, 14), rnFoot: F.barefoot(F.FRESH, 2), rnLegs0: F.lyingLegs(0, 0, F.FRESH), rnLegs1: F.lyingLegs(1, 0, F.FRESH), rnOneLeg: F.lyingLegs(0, 1, F.FRESH), rnNoLegs: F.lyingLegs(0, 2, F.FRESH),
  lsBody: F.listenerTorso(), lsChest: F.listenerChest(), lsHead: F.listenerHead(), lsFace: F.listenerHead(true), lsArm: F.listenerArm(), lsLeg: F.looseLeg(F.GROWN), lsThigh: F.trouser(F.GROWN.c, 15, 0.84), lsFoot: F.barefoot(F.GROWN, 3), lsLegs0: F.lyingLegs(0, 0, F.GROWN), lsLegs1: F.lyingLegs(1, 0, F.GROWN), lsOneLeg: F.lyingLegs(0, 1, F.GROWN), lsNoLegs: F.lyingLegs(0, 2, F.GROWN),
  hdBody: F.houndBody(), hdHead: F.houndHead(), hdJaw: F.houndJaw(), hdSnout: F.houndSnout(), hdLeg: F.houndLeg(), hdTail: F.houndTail(), hdSide: F.houndSide(), hdHind: F.houndHind(), hdFore: F.houndFore(), hdHindCut: F.houndHind(true), hdForeCut: F.houndFore(true), hdProfile: F.houndProfile(),
  bloom: F.bloom(), stub: F.stub(), chunk0: F.chunk(1), chunk1: F.chunk(2), chunk2: F.chunk(5),
  board0: R.board(0), board1: R.board(1), board2: R.board(2), board3: R.board(3), broken: R.brokenBoard(), log0: R.log(0), log1: R.log(1), log2: R.log(2), logEnd: R.logEnd(),
  bunk0: R.bunk(0), bunk1: R.bunk(1), bunk2: R.bunk(2), stove: R.stove(), table: R.table(), lantern: R.lantern(), rug: R.rug(), chest: R.chest(), boots: R.boots(), litter: R.litter(),
  pine0: C.pine(0), pine1: C.pine(1), pine2: C.pine(2), snag: C.snag(), giant: C.giant(), fern0: C.fern(0), fern1: C.fern(1), fern2: C.fern(2), bush0: C.bush(0), bush1: C.bush(1), bush2: C.bush(2), grass0: C.grass(0), grass1: C.grass(1), leaves0: C.leaves(0), leaves1: C.leaves(1), twigs0: C.twigs(0), twigs1: C.twigs(1), shrooms: C.shrooms(), pebbles: C.pebbles(),
  rock0: C.rock(0), rock1: C.rock(1), rock2: C.rock(2), stump: C.stump(), trunk0: C.trunk(0), trunk1: C.trunk(1), beam: C.beam(), splinter: C.splinter(), branch0: C.branch(0), branch1: C.branch(1), masonry: C.masonry(), concrete: C.concrete(), mesh: C.mesh(), gate: C.gate(), barrel: C.barrel(), crate: C.crate(), woodpile: C.woodpile(), engine: C.engine(), wreck: C.wreck(), well: C.well(), sawbench: C.sawbench(), blade: C.blade(),
  bed: C.bed(), rails: C.rails(), binder: C.binder(), cab: C.cab(), doorDown: C.door(false), doorSplit: C.door(true), doorHung: C.doorHung(), doorStub: C.doorStub(), shards: C.shards(), sill: C.sill(), doghouse: C.doghouse(), tether: C.tether(), gully: C.gully(), cart: C.cart(), wheel: C.wheel(), tent: C.tent(), crane: C.crane(), boom: C.boom(), tower: C.tower(), growth0: C.growth(0), growth1: C.growth(1), washout: C.washout(), firepit: C.firepit(), range: C.range(), belt: C.belt(), trough: C.trough(), post: C.post(), straw: C.straw(), foam: C.foam(),
  workbench: C.workbench(), grindstone: C.grindstone(), aidbox: C.aidbox(), bandage: C.bandage(), bud0: C.bud(0), bud1: C.bud(1), bud2: C.bud(2), sidearm: C.sidearm(), mouth: C.mouth(), lung: C.lung(), lens: C.lens(), sawbar: C.sawbar(), backblade: C.backblade(), veins: C.veins(), quill: C.quill(),
  pool0: R.splat(0), pool1: R.splat(1), burst0: R.splat(2), burst1: R.splat(3), flash: R.flash(),
};
const home: Record<string, string> = {};
const gather = (sets: Record<string, Clay>[], map?: string) => {
  for (const set of sets) for (const [name, c] of Object.entries(set)) {
    if (pieces[name]) throw new Error(`Two pieces of art are called ${name}`);
    pieces[name] = c;
    if (map && !TRAVELS.includes(name)) home[name] = map;
  }
};
gather(anywhere);
for (const [map, sets] of Object.entries(only)) gather(sets, map);
for (const name of TRAVELS) if (!pieces[name]) throw new Error(`Nothing is called ${name}`);
/** The sheets keep every second texel's worth: exactly what the game samples, at a quarter of the memory. */
const KEEP = 2, W = 2048, GAP = 6;
const size = (c: Clay) => [Math.ceil(c.cols / KEEP), Math.ceil(c.rows / KEEP)] as const;
type Spot = [x: number, y: number, w: number, h: number];
/**
 * Lays pieces out from the top of a sheet, and returns how tall it has to be. Tallest first, each as high up as it will
 * go and then as far left, so small pieces fill the space beside and under big ones.
 */
function pack(set: [string, Clay][], at: Record<string, Spot>) {
  // Every largest empty rectangle, and they overlap. Each piece takes its gap with it, right and below.
  let free = [{ x: GAP, y: GAP, w: W - GAP, h: 1e6 }], low = 0;
  for (const [name, c] of set.sort(([m, a], [n, b]) => b.rows - a.rows || b.cols - a.cols || (m < n ? -1 : 1))) {
    const [pw, ph] = size(c), w = pw + GAP, h = ph + GAP;
    const { x, y } = free.filter((f) => f.w >= w && f.h >= h).reduce((p, q) => q.y < p.y || (q.y === p.y && q.x < p.x) ? q : p);
    at[name] = [x, y, pw, ph];
    low = Math.max(low, y + h);
    const left = free.flatMap((f) => x >= f.x + f.w || x + w <= f.x || y >= f.y + f.h || y + h <= f.y ? [f] : [
      { ...f, w: x - f.x }, { ...f, h: y - f.y }, { ...f, x: x + w, w: f.x + f.w - x - w }, { ...f, y: y + h, h: f.y + f.h - y - h },
    ].filter((r) => r.w > 0 && r.h > 0));
    free = left.filter((f, i) => !left.some((o, j) => j !== i && o.x <= f.x && o.y <= f.y && o.x + o.w >= f.x + f.w && o.y + o.h >= f.y + f.h && (j < i || o.w > f.w || o.h > f.h)));
  }
  return Math.ceil(low / 64) * 64;
}
/** Fires a set of pieces and writes the three layers of their sheet. */
function write(name: string, at: Record<string, Spot>, H: number) {
  const layers = [0, 1, 2].map(() => new Uint8Array(W * H * 3));
  for (let i = 0; i < W * H; i++) { layers[1][i * 3] = layers[1][i * 3 + 1] = 128; }
  for (const [piece, [ox, oy, w, h]] of Object.entries(at)) {
    const f = pieces[piece].fire();
    [f.color, f.form, f.extra].forEach((src, k) => {
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) for (let e = 0; e < 3; e++) {
        let sum = 0;
        for (let v = 0; v < KEEP; v++) for (let u = 0; u < KEEP; u++) sum += src[(Math.min(f.rows - 1, j * KEEP + v) * f.cols + Math.min(f.cols - 1, i * KEEP + u)) * 3 + e];
        layers[k][((oy + j) * W + ox + i) * 3 + e] = Math.round(sum / KEEP / KEEP);
      }
    });
  }
  ['color', 'form', 'extra'].forEach((n, k) => writeFileSync(`public/art/${name}-${n}.png`, png(layers[k], W, H)));
}
rmSync('public/art', { recursive: true, force: true });
mkdirSync('public/art', { recursive: true });
const sheets = ['all', ...Object.keys(only)].map((name) => {
  const at: Record<string, Spot> = {}, h = pack(Object.entries(pieces).filter(([n]) => (home[n] ?? 'all') === name), at);
  write(name, at, h);
  return { name, at, h };
});
/** In the game's memory a map's sheet hangs below the one that is always there, so every piece has one place, whatever is loaded. */
const [all, ...maps] = sheets, H = all.h + Math.max(...maps.map((s) => s.h));
const lines = sheets.flatMap(({ name, at }) => Object.entries(at).map(([n, [x, y, w, h]]) => `  ${n}: [${x}, ${name === 'all' ? y : y + all.h}, ${w}, ${h}],`));
writeFileSync('src/game/atlas.ts', `// Written by art/bake.ts. Where each piece of art sits on the sheet, in texels: x, y, width, height.
export const SHEET = { w: ${W}, h: ${H}, fine: ${FINE / KEEP} };
/** The sheet that is always loaded, and the one for each map, which takes its place below that when its map is played. */
export const SHEETS = { ${sheets.map((s) => `${s.name}: { y: ${s.name === 'all' ? 0 : all.h}, h: ${s.h} }`).join(', ')} };
export type SheetName = keyof typeof SHEETS;
export const ATLAS = {
${lines.join('\n')}
} as const;
export type Art = keyof typeof ATLAS;
/** Which map's sheet a piece is on. Anything not listed is always loaded. */
export const HOME: Partial<Record<Art, SheetName>> = {
${maps.map(({ name, at }) => Object.keys(at).map((n) => `  ${n}: '${name}',`).join('\n')).join('\n')}
};
`);
for (const s of sheets) console.log(`${s.name}: ${Object.keys(s.at).length} pieces, ${W} x ${s.h}`);
console.log(`${Object.keys(pieces).length} pieces, and at most ${W} x ${H} loaded at once`);
