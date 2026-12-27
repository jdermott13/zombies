import type { Art } from './art';
import type { BladeId, GunId } from './gear';

/** How each weapon is drawn and carried. The rules never read this, so a drawing can change without changing a fight. */
export interface GunHold {
  art: Art;
  /** How far ahead of the player its middle is held, and where along it the right and left hands go. */
  x: number; right: number; left: number;
  /** From the player's middle to the end of the barrel, on screen. */
  muzzle: number;
  /** From its middle to where a second barrel or a lens sits, and how far along it things grow. */
  front: number; grow: readonly [number, number];
  /** Works a lever between shots. A gun without one only bucks. */
  lever: boolean;
}
export interface BladeHold {
  art: Art;
  /** From the right hand to the middle of the drawing, and to the middle of the head. */
  grip: number; head: number;
  /** From the right hand back to the left one; 0 leaves the left hand free. */
  butt: number;
  /** How far to either side of the haft its edge lies. */
  edge: number;
}
export const GUN_HOLDS: Record<GunId, GunHold> = {
  rifle: { art: 'rifle', x: 34, right: -12, left: 5, muzzle: 53, front: 24, grow: [-14, 16], lever: true },
  nailGun: { art: 'nailGun', x: 31, right: -13, left: 3, muzzle: 48, front: 18, grow: [-12, 10], lever: false },
};
export const BLADE_HOLDS: Record<BladeId, BladeHold> = {
  hatchet: { art: 'hatchet', grip: 13, head: 25, butt: 0, edge: 6 },
  fellingAxe: { art: 'fellingAxe', grip: 10.5, head: 34, butt: 15, edge: 9 },
};
