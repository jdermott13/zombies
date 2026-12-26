export type WeaponId = 'rifle' | 'hatchet';
export type Layer = 'form' | 'numbers' | 'pattern' | 'path' | 'hit' | 'kill';

/** Everything the rifle's upgrades add up to. The arsenal only reads this, never individual upgrades. */
export interface GunBuild {
  form: 'bullet' | 'lamp' | 'lung';
  /** How many of each form are owned. A form that isn't leading modifies the one that is. */
  lamp: number;
  lung: number;
  add: number;
  power: number;
  rate: number;
  kick: number;
  pellets: number;
  teeth: number;
  pierce: number;
  bounce: number;
  homing: number;
  pitch: number;
  barbs: number;
  shards: number;
}
export interface BladeBuild {
  form: 'swing' | 'saw' | 'rush';
  saw: number;
  rush: number;
  add: number;
  power: number;
  rate: number;
  reach: number;
  echo: number;
  /** Every how many swings one goes all the way round; 0 for never. */
  turn: number;
  spray: number;
  hook: number;
  bleed: number;
  spark: number;
  sever: number;
  harvest: number;
}

interface Base { name: string; layer: Layer; text: string; tint: readonly [number, number, number] }
export type Upgrade = Base & ({ weapon: 'rifle'; apply(b: GunBuild, n: number): void } | { weapon: 'hatchet'; apply(b: BladeBuild, n: number): void });
/**
 * The hatchet's upgrades must keep one rule: nothing it does may start without touching something.
 * Anything that hurts from a distance belongs to the rifle, because the hatchet never runs out.
 * No blade reaches this far, whatever it is built from. The tests hold every build to it.
 */
export const BLADE_LIMIT = 105;

/** More projectiles than this become damage instead, so a huge build never slows the phone or wastes a purchase. */
export const MAX_PELLETS = 5;
export const MAX_TEETH = 3;

/**
 * Upgrades combine by layer, never by pair: each one changes its own part of the build, and every form reads the whole build.
 * To add one, write an entry here. The pair tests pick it up by themselves.
 */
export const UPGRADES = {
  // --- rifle ---
  hotLoads: { weapon: 'rifle', name: 'Hot Loads', layer: 'numbers', text: 'More damage and more kick.', tint: [0.75, 0.3, 0.12], apply(b, n) { b.add += 0.9 * n; b.kick += n; } },
  greasedBolt: { weapon: 'rifle', name: 'Greased Bolt', layer: 'numbers', text: 'Fires faster.', tint: [0.5, 0.45, 0.2], apply(b, n) { b.rate *= 1 + 0.35 * n; } },
  splitBarrel: { weapon: 'rifle', name: 'Split Barrel', layer: 'pattern', text: 'One more shot, spread to the side.', tint: [0.4, 0.42, 0.45], apply(b, n) { b.pellets += n; } },
  secondMouth: { weapon: 'rifle', name: 'Second Mouth', layer: 'pattern', text: 'A mouth opens beside the barrel. It spits a tooth with every shot.', tint: [0.75, 0.7, 0.55], apply(b, n) { b.teeth += n; } },
  railSpikes: { weapon: 'rifle', name: 'Rail Spikes', layer: 'path', text: 'Shots pass through bodies.', tint: [0.35, 0.3, 0.28], apply(b, n) { b.pierce += 1 + n; } },
  ricochet: { weapon: 'rifle', name: 'Ricochet', layer: 'path', text: 'Shots bounce off walls, and off one body into the next.', tint: [0.6, 0.6, 0.65], apply(b, n) { b.bounce += 1 + n; } },
  homingSpores: { weapon: 'rifle', name: 'Homing Spores', layer: 'path', text: 'Shots bend toward the infected.', tint: [0.5, 0.65, 0.4], apply(b, n) { b.homing += n; b.power *= 1 + 0.1 * (n - 1); } },
  pitchRounds: { weapon: 'rifle', name: 'Pitch Rounds', layer: 'hit', text: 'Shots splash burning pitch that stays on the ground.', tint: [0.85, 0.4, 0.1], apply(b, n) { b.pitch += n; } },
  barbedShot: { weapon: 'rifle', name: 'Barbed Shot', layer: 'hit', text: 'Barbs stay in the wound and tear as it moves. Swap weapons to rip them all out.', tint: [0.55, 0.2, 0.15], apply(b, n) { b.barbs += n; } },
  boneShrapnel: { weapon: 'rifle', name: 'Bone Shrapnel', layer: 'kill', text: 'Bodies you shoot dead burst into bone shards.', tint: [0.8, 0.76, 0.66], apply(b, n) { b.shards += 3 + 3 * n; } },
  arcLamp: { weapon: 'rifle', name: 'Arc Lamp', layer: 'form', text: 'The rifle burns a continuous beam. Hold to fire.', tint: [0.9, 0.75, 0.4], apply(b, n) { b.lamp = n; } },
  sporeLung: { weapon: 'rifle', name: 'Spore Lung', layer: 'form', text: 'The rifle breathes a cloud that rots everything inside it.', tint: [0.55, 0.6, 0.3], apply(b, n) { b.lung = n; } },
  // --- hatchet ---
  whetstone: { weapon: 'hatchet', name: 'Whetstone', layer: 'numbers', text: 'More damage.', tint: [0.6, 0.62, 0.66], apply(b, n) { b.add += 1.1 * n; } },
  longHaft: { weapon: 'hatchet', name: 'Long Haft', layer: 'numbers', text: 'A little more reach, heavier hits, slower swing.', tint: [0.42, 0.28, 0.15], apply(b, n) { b.reach += Math.min(28, 7 + 7 * n); b.add += 0.7 * n; b.rate *= 0.88 ** n; } },
  secondEdge: { weapon: 'hatchet', name: 'Second Edge', layer: 'pattern', text: 'Every cut lands again on the way back.', tint: [0.5, 0.5, 0.55], apply(b, n) { b.echo += n; } },
  fullTurn: { weapon: 'hatchet', name: 'Full Turn', layer: 'pattern', text: 'Every third swing goes all the way round.', tint: [0.45, 0.4, 0.3], apply(b, n) { b.turn = Math.max(1, 4 - n); b.add += 0.4 * Math.max(0, n - 1); } },
  redSpray: { weapon: 'hatchet', name: 'Red Spray', layer: 'path', text: 'Blood from every cut flies on and slices whatever stands behind.', tint: [0.75, 0.05, 0.08], apply(b, n) { b.spray += n; } },
  hook: { weapon: 'hatchet', name: 'Hook', layer: 'path', text: 'Drags the infected toward you and throws them off balance.', tint: [0.3, 0.3, 0.33], apply(b, n) { b.hook += n; } },
  rust: { weapon: 'hatchet', name: 'Rust', layer: 'hit', text: 'Cuts keep bleeding.', tint: [0.55, 0.25, 0.1], apply(b, n) { b.bleed += n; } },
  sparkingSteel: { weapon: 'hatchet', name: 'Sparking Steel', layer: 'hit', text: 'Cuts set the infected alight, and the fire spreads by touch.', tint: [0.95, 0.6, 0.2], apply(b, n) { b.spark += n; } },
  butcher: { weapon: 'hatchet', name: 'Butcher', layer: 'hit', text: 'Takes limbs and heads far more often.', tint: [0.5, 0.06, 0.06], apply(b, n) { b.sever += 0.22 * n; } },
  redHarvest: { weapon: 'hatchet', name: 'Red Harvest', layer: 'kill', text: 'After a kill you swing much faster, and never slow down to do it.', tint: [0.7, 0.08, 0.1], apply(b, n) { b.harvest += n; } },
  chainsaw: { weapon: 'hatchet', name: 'Chainsaw', layer: 'form', text: 'Hold to grind instead of swinging.', tint: [0.7, 0.35, 0.1], apply(b, n) { b.saw = n; } },
  headlong: { weapon: 'hatchet', name: 'Headlong', layer: 'form', text: 'Every swing hurls you forward, cutting all you pass.', tint: [0.55, 0.5, 0.42], apply(b, n) { b.rush = n; } },
} satisfies Record<string, Upgrade>;
export type UpgradeId = keyof typeof UPGRADES;
export const ALL = Object.keys(UPGRADES) as UpgradeId[];
export const upgradesFor = (w: WeaponId) => ALL.filter((id) => UPGRADES[id].weapon === w);

/** Builds both weapons from everything owned, in the order it was bought: the newest form leads. */
export function compile(owned: readonly UpgradeId[]) {
  const gun: GunBuild = { form: 'bullet', lamp: 0, lung: 0, add: 0, power: 1, rate: 1, kick: 0, pellets: 1, teeth: 0, pierce: 0, bounce: 0, homing: 0, pitch: 0, barbs: 0, shards: 0 };
  const blade: BladeBuild = { form: 'swing', saw: 0, rush: 0, add: 0, power: 1, rate: 1, reach: 0, echo: 0, turn: 0, spray: 0, hook: 0, bleed: 0, spark: 0, sever: 0.55, harvest: 0 };
  const count = new Map<UpgradeId, number>();
  for (const id of owned) {
    count.set(id, (count.get(id) ?? 0) + 1);
    if (id === 'arcLamp') gun.form = 'lamp';
    else if (id === 'sporeLung') gun.form = 'lung';
    else if (id === 'chainsaw') blade.form = 'saw';
    else if (id === 'headlong') blade.form = 'rush';
  }
  for (const [id, n] of count) {
    const u: Upgrade = UPGRADES[id];
    if (u.weapon === 'rifle') u.apply(gun, n); else u.apply(blade, n);
  }
  // Doubling up on a form makes it hit harder.
  gun.power *= 1 + 0.35 * Math.max(0, (gun.form === 'lamp' ? gun.lamp : gun.lung) - 1);
  blade.power *= 1 + 0.35 * Math.max(0, (blade.form === 'saw' ? blade.saw : blade.rush) - 1);
  if (gun.pellets > MAX_PELLETS) { gun.power *= 1 + (gun.pellets - MAX_PELLETS) * 0.2; gun.pellets = MAX_PELLETS; }
  if (gun.teeth > MAX_TEETH) { gun.power *= 1 + (gun.teeth - MAX_TEETH) * 0.12; gun.teeth = MAX_TEETH; }
  blade.sever = Math.min(0.97, blade.sever);
  return { gun, blade };
}
