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

/** Something carried in the hands instead of a weapon. Whoever sets it moves `doing` and `since` along. */
export interface Load {
  art: Art;
  /** Two hands go under it, or one goes round its handle. */
  hands: 1 | 2;
  doing: 'take' | 'hold' | 'fill' | 'put';
  /** Seconds since that began. */
  since: number;
  /** Where in the world it is picked up from, filled from or put down. */
  at: { x: number; y: number };
  /** Seconds since it was last shaken. */
  shaken?: number;
}
/** Seconds into picking something up when the weapon is on his back, when the hands close on it, and when it is held; and into setting it down, when it is let go. */
export const LOADING = { slung: 0.24, grab: 0.46, held: 0.8, drop: 0.42, free: 0.72, full: 0.55, filled: 1.05 } as const;
/** Whether it is in the hands just now, and not still or already lying where it belongs. */
export const inHand = (l: Load) => l.doing === 'take' ? l.since >= LOADING.grab : l.doing !== 'put' || l.since < LOADING.drop;
/** Where a weapon hangs while the hands are full: across the back, or a short one at the belt. */
export const SLUNG = { back: { x: -10, y: 1, turn: -1.95 }, belt: { x: -15, y: 12, turn: 2.75 } } as const;
