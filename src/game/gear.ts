/**
 * The weapons a run can start with. A gun fills the 'rifle' slot and a blade the 'hatchet' slot, whichever one it is,
 * so every upgrade works on all of them. A weapon only sets the numbers and the feel that upgrades build on.
 */
export type GunId = 'rifle' | 'nailGun';
export type BladeId = 'hatchet' | 'fellingAxe';
export interface Kit { gun: GunId; blade: BladeId }

interface Gear { name: string; /** What sets it apart, for whoever is choosing. */ text: string }
export interface Gun extends Gear {
  /** What one shot of it is called. */
  round: string;
  capacity: number;
  /** Rounds loaded by each blade kill. */
  refill: number;
  /** How hard one shot hits next to one from the rifle. Flat bonuses are scaled by it too, so what an upgrade promises holds for any gun. */
  heft: number;
  /** What a shot to the head is worth, next to one to the body. */
  head: number;
  every: number;
  range: number;
  /** How far away a shot is heard. */
  loud: number;
  /** Seconds a body it hits is held to the spot; 0 for never. */
  pin: number;
  /** The same gun with a tooth, a beam or a cloud: strength next to the rifle's, seconds of beam a round buys and the time between clouds. */
  tooth: number; beam: number; burn: number; breath: number; breathe: number;
}
export interface Blade extends Gear {
  /** How hard it hits next to the hatchet. */
  heft: number;
  every: number;
  /** Time between raising it and the cut. A dodge in between puts it off, and being hit throws it away. */
  wind: number;
  reach: number;
  arc: number;
  /** How long a swing slows your feet, once it lands. */
  drag: number;
  /** How far it throws a body, and how long it leaves one reeling that it neither killed nor caught in the middle of an attack. */
  shove: number; reel: number;
  /** How much of the wait for the next swing is left when this one kills or bites into the boss: the head never stops, and its weight brings it round again. */
  carry: number;
  /** How far around a kill the others are knocked off balance, and for how long. */
  gap: number; daze: number;
  /** Time from the cut to each one that repeats it. */
  echo: number;
  /** With a chain on it: ticks to a whole swing, what the others are worth, and how long the chain catches in a kill. A blade that is raised first comes out instead, and that is the wait before it can go up again. */
  bite: number; grind: number; caught: number;
  /** With Headlong: time from one charge to the next. */
  rush: number;
  /** How hard a charge hits next to a swing, which makes up for how seldom it comes. */
  charge: number;
}

export const GUNS: Record<GunId, Gun> = {
  rifle: {
    name: 'Rifle', text: 'Eight quick shots with a long reach. Aim for the head. Everything hears it.', round: 'round',
    capacity: 8, refill: 1, heft: 1, head: 2, every: 0.62, range: 640, loud: 620, pin: 0, tooth: 1, beam: 1, burn: 0.55, breath: 0.5, breathe: 1,
  },
  nailGun: {
    name: 'Nail gun', text: 'Five heavy nails, slow to fire, with a short reach. Each pins a body where it stands, and few hear it.', round: 'nail',
    capacity: 5, refill: 1, heft: 2.25, head: 1.25, every: 1.1, range: 360, loud: 230, pin: 1.2, tooth: 1.75, beam: 1, burn: 0.8, breath: 0.88, breathe: 1.75,
  },
};
export const BLADES: Record<BladeId, Blade> = {
  hatchet: {
    name: 'Hatchet', text: 'Short, quick chops. Easy to stop and step away.',
    heft: 1, every: 0.42, wind: 0, reach: 46, arc: 1.05, drag: 0.32, shove: 110, reel: 0, carry: 1, gap: 62, daze: 0.4, echo: 0.1, bite: 4, grind: 0.35, caught: 0.5, rush: 0.85, charge: 1.7,
  },
  fellingAxe: {
    name: 'Felling axe', text: 'Wide, heavy swings you have to raise first. A kill brings the next one sooner. Getting hit throws the swing away.',
    heft: 1.8, every: 1.05, wind: 0.28, reach: 54, arc: 1.2, drag: 0.5, shove: 170, reel: 0.6, carry: 0.45, gap: 80, daze: 0.8, echo: 0.14, bite: 9, grind: 0.2, caught: 0.35, rush: 1.5, charge: 2.1,
  },
};
export const FIRST: Kit = { gun: 'rifle', blade: 'hatchet' };

/** The weapons to start with, from whatever was saved. Anything unknown, or that `allowed` turns down, becomes the one everybody has. */
export function kit(saved: Readonly<Record<string, string>>, allowed: (id: GunId | BladeId) => boolean): Kit {
  const pick = <T extends GunId | BladeId>(of: Record<T, unknown>, id: string | undefined, first: T): T => id !== undefined && Object.hasOwn(of, id) && allowed(id as T) ? id as T : first;
  return { gun: pick(GUNS, saved.gun, FIRST.gun), blade: pick(BLADES, saved.blade, FIRST.blade) };
}
