import type { Renderer } from '../core/renderer';
import { ATLAS, SHEET, SHEETS, type Art, type SheetName } from './atlas';

export type { Art };
export type Tint = readonly [number, number, number];
export interface Look { rot?: number; /** How large, along and across. */ sx?: number; sy?: number; tint?: Tint; gloss?: number; /** Scales how far it stands up. */ tall?: number; flip?: boolean }
const PLAIN: Tint = [1, 1, 1];
const RECT = Object.fromEntries(Object.entries(ATLAS).map(([k, [x, y, w, h]]) => [k, [x / SHEET.w, y / SHEET.h, (x + w) / SHEET.w, (y + h) / SHEET.h]])) as unknown as Record<Art, readonly [number, number, number, number]>;
/** Half the size of a piece, in game pixels. */
export const half = (art: Art) => ({ w: ATLAS[art][2] / SHEET.fine / 2, h: ATLAS[art][3] / SHEET.fine / 2 });

export const place = (gfx: Renderer, art: Art, x: number, y: number, a: number, z: number, { sx = 1, sy = sx, tint = PLAIN, gloss = 1, tall = 1, flip }: Look = {}) => {
  const { w, h } = half(art);
  gfx.sprite(RECT[art], x, y, w * sx, h * sy * (flip ? -1 : 1), a, z, tint[0], tint[1], tint[2], gloss, tall);
};
/** Leaves a piece on the ground for the rest of the run. */
export const print = (gfx: Renderer, art: Art, x: number, y: number, a: number, size = 1, dark = 1) =>
  gfx.onGround(() => place(gfx, art, x, y, a, 0, { sx: size, tint: [dark, dark, dark] }));
/** Bends a whole limb through its three joints. `from` and `to` are where the first and last lie along the drawing. */
export const bend = (gfx: Renderer, art: Art, a: { x: number; y: number }, b: { x: number; y: number }, c: { x: number; y: number }, from: number, to: number, z: number, size: number, tint: Tint, flip: boolean) => {
  const { w, h } = half(art);
  gfx.limb(RECT[art], a.x, a.y, b.x, b.y, c.x, c.y, h * size * (flip ? -1 : 1), (from + w) / (2 * w), (to + w) / (2 * w), z, tint[0], tint[1], tint[2]);
};
/** A crosswise slice out of a drawing, `from` and `to` measured from its middle, laid down `long` pixels long. Many in a row bend one drawing along any curve. */
export const slice = (gfx: Renderer, art: Art, x: number, y: number, a: number, from: number, to: number, long: number, wide: number, z: number, tint: Tint) => {
  const [u, v, u2, v2] = RECT[art], { w, h } = half(art), at = (d: number) => u + (u2 - u) * (d + w) / (2 * w);
  gfx.sprite([at(from), v, at(to), v2], x, y, long / 2, h * wide, a, z, tint[0], tint[1], tint[2]);
};
/** A length cut from the left end of a piece, for floorboards that stop at a wall. */
export const cut = (gfx: Renderer, art: Art, x: number, y: number, a: number, hw: number, hh: number, share: number, tint: Tint) => {
  const [u, v, u2, v2] = RECT[art];
  gfx.sprite([u, v, u + (u2 - u) * share, v2], x, y, hw, hh, a, 0, tint[0], tint[1], tint[2], 1, 1);
};
/** The three layers of one sheet. */
export const artFiles = (sheet: SheetName) => ['color', 'form', 'extra'].map((n) => `./art/${sheet}-${n}.png`);
/** How the sheets fit together, for the renderer. */
export const book = { w: SHEET.w, h: SHEET.h, below: SHEETS.all.h, files: artFiles };
