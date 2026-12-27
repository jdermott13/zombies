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
  bite: number;
  pierce: number;
  bounce: number;
  homing: number;
  pitch: number;
  barbs: number;
  shards: number;
  shardPower: number;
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
  echoPower: number;
  /** Every how many swings one goes all the way round; 0 for never. */
  turn: number;
  turnPower: number;
  spray: number;
  hook: number;
  bleed: number;
  spark: number;
  sever: number;
  /** Extra damage for each limb taken, as a share of the cut. */
  maim: number;
  /** Raises the swing after a kill. */
  harvest: number;
}

interface Base {
  name: string;
  layer: Layer;
  text: string;
  /** What owning n of them does, in numbers. Shown before buying, so a stack is never a mystery. */
  level(n: number): string;
  tint: readonly [number, number, number];
}
export type Upgrade = Base & ({ weapon: 'rifle'; apply(b: GunBuild, n: number): void } | { weapon: 'hatchet'; apply(b: BladeBuild, n: number): void });
/**
 * The hatchet's upgrades must keep one rule: nothing it does may start without touching something.
 * Anything that hurts from a distance belongs to the rifle, because the hatchet never runs out.
 * No blade reaches this far, whatever it is built from. The tests hold every build to it.
 * A second rule: no hatchet upgrade may make the player faster, make swings come sooner or stagger more often.
 * Only the swing itself staggers. Otherwise a full set stuns the whole crowd for good and nothing can ever hit back.
 */
export const BLADE_LIMIT = 105;

/** More projectiles than this become damage instead, so a huge build never slows the phone or wastes a purchase. */
export const MAX_PELLETS = 5;
export const MAX_TEETH = 3;

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const times = (n: number) => n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`;
/** The part of a stack that goes into power once the count of things has reached its limit. */
const over = (n: number, limit: number, each: number, what: string) => n > limit ? `, +${(n - limit) * each}% ${what}` : '';

/**
 * Upgrades combine by layer, never by pair: each one changes its own part of the build, and every form reads the whole build.
 * To add one, write an entry here. The pair tests pick it up by themselves.
 */
export const UPGRADES = {
  // --- rifle ---
  hotLoads: { weapon: 'rifle', name: 'Hot Loads', layer: 'numbers', text: 'More damage and more kick.', tint: [0.75, 0.3, 0.12], level: (n) => `+${45 * n}% damage`, apply(b, n) { b.add += 0.9 * n; b.kick += n; } },
  greasedBolt: { weapon: 'rifle', name: 'Greased Bolt', layer: 'numbers', text: 'Fires faster.', tint: [0.5, 0.45, 0.2], level: (n) => `Fires ${35 * n}% faster`, apply(b, n) { b.rate *= 1 + 0.35 * n; } },
  splitBarrel: { weapon: 'rifle', name: 'Split Barrel', layer: 'pattern', text: 'One more shot, spread to the side.', tint: [0.4, 0.42, 0.45], level: (n) => `${plural(Math.min(n, MAX_PELLETS - 1), 'extra shot')}${over(n, MAX_PELLETS - 1, 20, 'damage')}`, apply(b, n) { b.pellets += Math.min(n, MAX_PELLETS - 1); b.power *= 1 + 0.2 * Math.max(0, n - MAX_PELLETS + 1); } },
  secondMouth: { weapon: 'rifle', name: 'Second Mouth', layer: 'pattern', text: 'A mouth opens beside the barrel. It spits a tooth with every shot.', tint: [0.75, 0.7, 0.55], level: (n) => `${plural(Math.min(n, MAX_TEETH), 'tooth', 'teeth')} a shot${over(n, MAX_TEETH, 40, 'tooth damage')}`, apply(b, n) { b.teeth += Math.min(n, MAX_TEETH); b.bite = 1 + 0.4 * Math.max(0, n - MAX_TEETH); } },
  railSpikes: { weapon: 'rifle', name: 'Rail Spikes', layer: 'path', text: 'Shots pass through bodies.', tint: [0.35, 0.3, 0.28], level: (n) => `Passes through ${plural(n + 1, 'body', 'bodies')}${over(n, 1, 12, 'damage')}`, apply(b, n) { b.pierce += 1 + n; b.power *= 1 + 0.12 * (n - 1); } },
  ricochet: { weapon: 'rifle', name: 'Ricochet', layer: 'path', text: 'Shots bounce off walls, and off one body into the next.', tint: [0.6, 0.6, 0.65], level: (n) => `${plural(n + 1, 'bounce')}${over(n, 1, 12, 'damage')}`, apply(b, n) { b.bounce += 1 + n; b.power *= 1 + 0.12 * (n - 1); } },
  homingSpores: { weapon: 'rifle', name: 'Homing Spores', layer: 'path', text: 'Shots bend toward the infected.', tint: [0.5, 0.65, 0.4], level: (n) => `${n > 1 ? 'Bends harder' : 'Bends toward them'}${over(n, 1, 20, 'damage')}`, apply(b, n) { b.homing += n; b.power *= 1 + 0.2 * (n - 1); } },
  pitchRounds: { weapon: 'rifle', name: 'Pitch Rounds', layer: 'hit', text: 'Shots splash burning pitch that stays on the ground.', tint: [0.85, 0.4, 0.1], level: (n) => `Burns for ${(0.8 + 0.8 * n).toFixed(1)} damage a second`, apply(b, n) { b.pitch += n; } },
  barbedShot: { weapon: 'rifle', name: 'Barbed Shot', layer: 'hit', text: 'Barbs stay in the wound and tear as it moves. Swap weapons to rip them all out.', tint: [0.55, 0.2, 0.15], level: (n) => `${plural(n, 'barb')} a hit, up to ${6 + 6 * n} in one body`, apply(b, n) { b.barbs += n; } },
  boneShrapnel: { weapon: 'rifle', name: 'Bone Shrapnel', layer: 'kill', text: 'Bodies you shoot dead burst into bone shards.', tint: [0.8, 0.76, 0.66], level: (n) => `${Math.min(12, 3 + 3 * n)} shards a body${over(n, 3, 35, 'shard damage')}`, apply(b, n) { b.shards += Math.min(12, 3 + 3 * n); b.shardPower = 1 + 0.35 * Math.max(0, n - 3); } },
  arcLamp: { weapon: 'rifle', name: 'Arc Lamp', layer: 'form', text: 'The rifle burns a continuous beam. Hold to fire.', tint: [0.9, 0.75, 0.4], level: (n) => `${n > 1 ? `+${35 * (n - 1)}% rifle damage` : 'Beam instead of bullets'}`, apply(b, n) { b.lamp = n; b.power *= 1 + 0.35 * (n - 1); } },
  sporeLung: { weapon: 'rifle', name: 'Spore Lung', layer: 'form', text: 'The rifle breathes a cloud that rots everything inside it.', tint: [0.55, 0.6, 0.3], level: (n) => `${n > 1 ? `+${35 * (n - 1)}% rifle damage` : 'Clouds instead of bullets'}`, apply(b, n) { b.lung = n; b.power *= 1 + 0.35 * (n - 1); } },
  // --- hatchet ---
  whetstone: { weapon: 'hatchet', name: 'Whetstone', layer: 'numbers', text: 'More damage.', tint: [0.6, 0.62, 0.66], level: (n) => `+${45 * n}% damage`, apply(b, n) { b.add += 1.125 * n; } },
  longHaft: { weapon: 'hatchet', name: 'Long Haft', layer: 'numbers', text: 'A little more reach, heavier hits, slower swing.', tint: [0.42, 0.28, 0.15], level: (n) => `+${Math.min(3, n) * 10}% reach, +${35 * n}% damage, 15% slower`, apply(b, n) { b.reach += 4.6 * Math.min(3, n); b.add += 0.875 * n; b.rate *= 0.85; } },
  secondEdge: { weapon: 'hatchet', name: 'Second Edge', layer: 'pattern', text: 'Every cut lands again on the way back.', tint: [0.5, 0.5, 0.55], level: (n) => `Cuts again ${times(Math.min(n, 3))}, ${50 + 50 * Math.max(0, n - 3)}% as hard`, apply(b, n) { b.echo += Math.min(n, 3); b.echoPower = 0.5 + 0.5 * Math.max(0, n - 3); } },
  fullTurn: { weapon: 'hatchet', name: 'Full Turn', layer: 'pattern', text: 'Every third swing goes all the way round.', tint: [0.45, 0.4, 0.3], level: (n) => `${['Every third swing', 'Every second swing', 'Every swing'][Math.min(n, 3) - 1]} goes all the way round${over(n, 1, 25, 'damage on those')}`, apply(b, n) { b.turn = Math.max(1, 4 - n); b.turnPower = 1 + 0.25 * (n - 1); } },
  redSpray: { weapon: 'hatchet', name: 'Red Spray', layer: 'path', text: 'Blood from every cut flies on and slices whatever stands behind.', tint: [0.75, 0.05, 0.08], level: (n) => `Spray hits ${25 + 15 * n}% as hard as the cut`, apply(b, n) { b.spray += n; } },
  hook: { weapon: 'hatchet', name: 'Hook', layer: 'path', text: 'Drags the infected toward you, into the next cut.', tint: [0.3, 0.3, 0.33], level: (n) => `Reaches ${plural(n, 'step')} past the blade. Dragged bodies take +${20 * n}% from cuts`, apply(b, n) { b.hook += n; } },
  rust: { weapon: 'hatchet', name: 'Rust', layer: 'hit', text: 'Cuts keep bleeding.', tint: [0.55, 0.25, 0.1], level: (n) => `Bleeds ${(0.7 * n).toFixed(1)} damage a second for each cut`, apply(b, n) { b.bleed += n; } },
  sparkingSteel: { weapon: 'hatchet', name: 'Sparking Steel', layer: 'hit', text: 'Cuts set the infected alight, and the fire spreads by touch.', tint: [0.95, 0.6, 0.2], level: (n) => `Burns for ${(0.8 + 0.6 * n).toFixed(1)} damage a second`, apply(b, n) { b.spark += n; } },
  butcher: { weapon: 'hatchet', name: 'Butcher', layer: 'hit', text: 'Takes limbs and heads far more often. No arms means less reach, no legs means crawling.', tint: [0.5, 0.06, 0.06], level: (n) => `Takes a limb or head ${n > 1 ? '9' : '8'} times in 10, and those cuts do +${50 * n}% damage`, apply(b, n) { b.sever = n > 1 ? 0.9 : 0.8; b.maim = 0.5 * n; } },
  redHarvest: { weapon: 'hatchet', name: 'Red Harvest', layer: 'kill', text: 'A kill makes your next swing hit much harder, if it comes within four seconds.', tint: [0.7, 0.08, 0.1], level: (n) => `+${60 * n}% damage on the next swing after a kill`, apply(b, n) { b.harvest += n; } },
  chainsaw: { weapon: 'hatchet', name: 'Chainsaw', layer: 'form', text: 'Hold to grind instead of swinging. The chain catches for a moment in whatever it kills.', tint: [0.7, 0.35, 0.1], level: (n) => `${n > 1 ? `+${35 * (n - 1)}% hatchet damage` : 'Grinds instead of swinging'}`, apply(b, n) { b.saw = n; b.power *= 1 + 0.35 * (n - 1); } },
  headlong: { weapon: 'hatchet', name: 'Headlong', layer: 'form', text: 'Every swing is a heavy charge that cuts all you pass. It leaves you slow until the next.', tint: [0.55, 0.5, 0.42], level: (n) => `${n > 1 ? `+${35 * (n - 1)}% hatchet damage` : 'Charges instead of swinging, +70% damage'}`, apply(b, n) { b.rush = n; b.power *= 1 + 0.35 * (n - 1); } },
} satisfies Record<string, Upgrade>;
export type UpgradeId = keyof typeof UPGRADES;
export const ALL = Object.keys(UPGRADES) as UpgradeId[];
export const upgradesFor = (w: WeaponId) => ALL.filter((id) => UPGRADES[id].weapon === w);

/** Builds both weapons from everything owned, in the order it was bought: the newest form leads. */
export function compile(owned: readonly UpgradeId[]) {
  const gun: GunBuild = { form: 'bullet', lamp: 0, lung: 0, add: 0, power: 1, rate: 1, kick: 0, pellets: 1, teeth: 0, bite: 1, pierce: 0, bounce: 0, homing: 0, pitch: 0, barbs: 0, shards: 0, shardPower: 1 };
  const blade: BladeBuild = { form: 'swing', saw: 0, rush: 0, add: 0, power: 1, rate: 1, reach: 0, echo: 0, echoPower: 0.5, turn: 0, turnPower: 1, spray: 0, hook: 0, bleed: 0, spark: 0, sever: 0.55, maim: 0, harvest: 0 };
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
  return { gun, blade };
}
