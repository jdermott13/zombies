import type { Sound } from '../core/audio';
import type { Renderer } from '../core/renderer';
import { angleTo } from '../core/math';
import type { Art, Tint } from './art';
import { DiverRig, drawDeadDiver, drawDiver } from './diverview';
import { HaulRig, drawDeadHaul, drawHaul } from './bossview';
import { BUILDS, DEAD, HoundRig, PersonRig, SIZE, drawDeadHound, drawHound, drawLying, drawPerson, type Doing, type Lay, type Person } from './figures';
import type { Corpse, Foe, Game, Limb } from './game';
import type { Kind } from './infected';
import type { Walker } from './motion';
import * as beasts from './beastview';
import { riverLooks } from './riverview';

/** The smooth body of one infected. Its feet are set down the first time it is updated. */
export interface Rig { readonly walk: Walker }
/** How someone who lay dead is getting up: 1 flat on the ground, 0 on their feet. */
export interface Waking { left: number; lay: Lay }
/** How one kind looks and sounds, alive and dead. A new kind is one entry in LOOKS. */
export interface Look<R extends Rig = Rig> {
  rig(f: Foe): R;
  move(rig: R, dt: number, f: Foe, now: Doing, g: Game): void;
  draw(gfx: Renderer, x: number, y: number, f: Foe, rig: R, tint: Tint, waking?: Waking): void;
  /** `age` is how many seconds ago it fell. It has no rig if nobody ever saw it alive. */
  dead(gfx: Renderer, x: number, y: number, k: Corpse, rig: R | undefined, lay: Lay, age: number, tint: Tint): void;
  /** How it comes to rest. Without one it is thrown the way it was hit, like anyone. */
  lay?(k: Corpse): Lay;
  /** What flies off when this comes off. Nothing leaves that to whoever took it. */
  part(limb: Limb): { art: Art; size: number } | undefined;
  /** Size of the pool of blood it leaves. */
  pool: number;
  /** How far from its middle barbs stand in it. */
  hide: number;
  /** An idle sound from somewhere in the dark, and the warning that rises until it strikes. */
  voice?(sound: Sound, pan: number, distance: number): void;
  coil?(sound: Sound, pan: number, length: number): void;
}
/** How long a body takes to fold, and then to hit the ground and settle. */
export const FOLD = 0.13, LAND = 0.3;

const has = (k: Corpse) => ({ arms: k.foe.arms, legs: k.foe.legs, head: k.head });
/** Anyone with a person's body. */
export const person = (kind: Person, sounds: Pick<Look, 'voice' | 'coil'>, make = () => new PersonRig(kind)): Look<PersonRig> => ({
  rig: make,
  move: (rig, dt, f, now) => rig.update(dt, f, now),
  draw(gfx, x, y, f, rig, tint, up) {
    const whole = { arms: f.arms, legs: f.legs, head: true };
    if (up && up.left > 0.45) drawLying(gfx, x, y, kind, up.lay, (up.left - 0.45) / 0.4, whole, tint);
    else drawPerson(gfx, x, y, f, rig, whole, tint, up ? up.left / 0.45 : 0, up ? up.lay.a - f.a : 0);
  },
  dead(gfx, x, y, k, rig, lay, age, tint) {
    // Knees go first, then the body lands.
    if (rig && age < FOLD) drawPerson(gfx, x, y, { ...k.foe, x: k.x, y: k.y, a: k.a }, rig, has(k), DEAD, age / FOLD, lay.a - k.a);
    else drawLying(gfx, x, y, kind, lay, Math.min(1, (age - (rig ? FOLD : 0)) / LAND), has(k), tint);
  },
  part: (limb) => { const b = BUILDS[kind]; return { art: limb === 'arm' ? b.arm : limb === 'leg' ? b.loose : b.head, size: b.size }; },
  pool: 0.95, hide: 8, ...sounds,
});
const voices = (kind: 'shambler' | 'runner' | 'hound' | 'listener'): Pick<Look, 'voice' | 'coil'> => ({ voice: (s, pan, d) => s.voice(kind, pan, d), coil: (s, pan, long) => s.coil(kind, pan, long) });
const hound: Look<HoundRig> = {
  rig: () => new HoundRig(),
  move: (rig, dt, f, now) => rig.update(dt, f, now),
  draw: (gfx, x, y, f, rig, tint) => drawHound(gfx, x, y, f, rig, true, tint),
  dead: (gfx, x, y, k, _, lay, age, tint) => drawDeadHound(gfx, x, y, lay, Math.min(1, age / LAND), has(k), tint),
  // A dog just rolls onto its side where it was heading.
  lay: (k) => ({ a: k.a + (k.foe.trait - 0.5) * 0.5, up: false, pose: Math.floor(k.foe.trait * 997) }),
  part: (limb) => ({ art: limb === 'head' ? 'hdHead' : 'hdLeg', size: SIZE }),
  pool: 0.6, hide: 8, ...voices('hound'),
};
const haul: Look<HaulRig> = {
  rig: () => new HaulRig(),
  move(rig, dt, f, _, { player: p }) { rig.look = angleTo(f.a, Math.atan2(p.y - f.y, p.x - f.x)); rig.update(dt, f); },
  draw: (gfx, x, y, f, rig, tint) => drawHaul(gfx, x, y, f, rig, tint),
  dead: (gfx, x, y, k, rig, lay, age, tint) => drawDeadHaul(gfx, x, y, k.foe, rig, lay.a, Math.min(1, age / LAND), tint),
  // The boss drops where it stands. Its own file throws the men off it and makes its sounds.
  lay: (k) => ({ a: k.a, up: false, pose: 0 }),
  part: () => undefined,
  pool: 2, hide: 24,
};
const diver: Look<DiverRig> = {
  rig: () => new DiverRig(),
  move(rig, dt, f, _, { player: p }) { rig.look = angleTo(f.a, Math.atan2(p.y - f.y, p.x - f.x)); rig.update(dt, f); },
  draw: (gfx, x, y, f, rig, tint) => drawDiver(gfx, x, y, f, rig, tint),
  dead(gfx, x, y, k, rig, lay, age, tint) { if (rig) drawDeadDiver(gfx, x, y, k.foe, rig, lay.a, Math.min(1, age / (LAND * 2.4)), tint); },
  // He goes down where he stands. His own file makes his sounds.
  lay: (k) => ({ a: k.a, up: false, pose: 0 }),
  part: () => undefined,
  pool: 1.6, hide: 20,
};
/** A look goes only with the rig it made, which the table can't say. */
const any = <R extends Rig>(look: Look<R>) => look as unknown as Look;
const { drowned, hooker, bloat } = riverLooks(person);
export const LOOKS: Record<Kind, Look> = {
  shambler: any(person('shambler', voices('shambler'))),
  runner: any(person('runner', voices('runner'))),
  hound: any(hound),
  listener: any(person('listener', voices('listener'))),
  haul: any(haul),
  diver: any(diver),
  drowned: any(drowned),
  hooker: any(hooker),
  bloat: any(bloat),
  heron: any(beasts.heron),
  rat: any(beasts.rat),
};
