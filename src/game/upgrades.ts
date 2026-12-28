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
  /** What fusions add, by how many of each are owned. `fusions.ts` does the work. */
  fused: Record<GunFusion, number>;
  /** What trophies add, by how many of each are owned. `trophies.ts` says what they are and the arsenal does the work. */
  pike: number;
  roar: number;
  breath: number;
  lantern: number;
}
export interface BladeBuild {
  form: 'swing' | 'rush';
  rush: number;
  roots: number;
  add: number;
  power: number;
  rate: number;
  reach: number;
  echo: number;
  echoPower: number;
  /** Whether every swing goes all the way round, by how many are owned. */
  turn: number;
  /** How hard a full turn hits whoever an ordinary swing would miss, next to the ones ahead. */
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
  /** How many swings one kill feeds. */
  fed: number;
  fused: Record<BladeFusion, number>;
  sawyer: number;
  hose: number;
  boots: number;
  paw: number;
}

type GunFusion = 'carry' | 'chatter' | 'splinter' | 'bloom' | 'flash' | 'burr' | 'chest' | 'feed';
type BladeFusion = 'wound' | 'millstone' | 'limbs' | 'undertow' | 'ember' | 'fury' | 'keel';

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
/** Teeth in one mouthful of Chatterjaw, and the damage that earns one. */
export const MAX_VOLLEY = 5, CHATTER = 12;
/** How far the hatchet's fusions can build up. */
export const WOUNDS = 10, WEIGHTS = 6;
/** The most bodies one roar can swell from, and how much each is worth. */
export const CHEST = { most: 6, each: 0.5 } as const;

/** What is left of a walk through roots this deep. */
export const drag = (n: number) => 1 / (1 + 0.6 * n);

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const times = (n: number) => n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`;
/** The part of a stack that goes into power once the count of things has reached its limit. */
const over = (n: number, limit: number, each: number, what: string) => n > limit ? `, +${(n - limit) * each}% ${what}` : '';

/**
 * Upgrades combine by layer, never by pair: each one changes its own part of the build, and every form reads the whole build.
 * To add one, write an entry here. The pair tests pick it up by themselves.
 */
const PLAIN = {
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
  arcLamp: { weapon: 'rifle', name: 'Arc Lamp', layer: 'form', text: 'The gun burns a continuous beam. Hold to fire.', tint: [0.9, 0.75, 0.4], level: (n) => `${n > 1 ? `+${35 * (n - 1)}% gun damage` : 'Beam instead of bullets'}`, apply(b, n) { b.lamp = n; b.power *= 1 + 0.35 * (n - 1); } },
  sporeLung: { weapon: 'rifle', name: 'Spore Lung', layer: 'form', text: 'The gun breathes a cloud that rots everything inside it.', tint: [0.55, 0.6, 0.3], level: (n) => `${n > 1 ? `+${35 * (n - 1)}% gun damage` : 'Clouds instead of bullets'}`, apply(b, n) { b.lung = n; b.power *= 1 + 0.35 * (n - 1); } },
  // --- hatchet ---
  whetstone: { weapon: 'hatchet', name: 'Whetstone', layer: 'numbers', text: 'More damage.', tint: [0.6, 0.62, 0.66], level: (n) => `+${45 * n}% damage`, apply(b, n) { b.add += 1.125 * n; } },
  longHaft: { weapon: 'hatchet', name: 'Long Haft', layer: 'numbers', text: 'A little more reach, heavier hits, slower swing.', tint: [0.42, 0.28, 0.15], level: (n) => `+${Math.min(3, n) * 10}% reach, +${35 * n}% damage, 15% slower`, apply(b, n) { b.reach += 4.6 * Math.min(3, n); b.add += 0.875 * n; b.rate *= 0.85; } },
  secondEdge: { weapon: 'hatchet', name: 'Second Edge', layer: 'pattern', text: 'Every cut ahead of you lands again on the way back.', tint: [0.5, 0.5, 0.55], level: (n) => `Cuts again ${times(Math.min(n, 3))}, ${50 + 50 * Math.max(0, n - 3)}% as hard`, apply(b, n) { b.echo += Math.min(n, 3); b.echoPower = 0.5 + 0.5 * Math.max(0, n - 3); } },
  fullTurn: { weapon: 'hatchet', name: 'Full Turn', layer: 'pattern', text: 'Every swing goes all the way round.', tint: [0.45, 0.4, 0.3], level: (n) => `Cuts behind and beside you too, ${10 + 30 * n}% as hard as ahead`, apply(b, n) { b.turn = n; b.turnPower = 0.1 + 0.3 * n; } },
  redSpray: { weapon: 'hatchet', name: 'Red Spray', layer: 'path', text: 'Blood from every cut flies on and slices whatever stands behind.', tint: [0.75, 0.05, 0.08], level: (n) => `Spray hits ${25 + 15 * n}% as hard as the cut`, apply(b, n) { b.spray += n; } },
  hook: { weapon: 'hatchet', name: 'Hook', layer: 'path', text: 'Drags the infected toward you, into the next cut.', tint: [0.3, 0.3, 0.33], level: (n) => `Reaches ${plural(n, 'step')} past the blade. Dragged bodies take +${20 * n}% from cuts`, apply(b, n) { b.hook += n; } },
  rust: { weapon: 'hatchet', name: 'Rust', layer: 'hit', text: 'Cuts keep bleeding.', tint: [0.55, 0.25, 0.1], level: (n) => `Bleeds ${(0.7 * n).toFixed(1)} damage a second for each cut`, apply(b, n) { b.bleed += n; } },
  sparkingSteel: { weapon: 'hatchet', name: 'Sparking Steel', layer: 'hit', text: 'Cuts set the infected alight, and the fire spreads by touch.', tint: [0.95, 0.6, 0.2], level: (n) => `Burns for ${(0.8 + 0.6 * n).toFixed(1)} damage a second`, apply(b, n) { b.spark += n; } },
  butcher: { weapon: 'hatchet', name: 'Butcher', layer: 'hit', text: 'Takes limbs and heads far more often. No arms means less reach, no legs means crawling.', tint: [0.5, 0.06, 0.06], level: (n) => `Takes a limb or head ${n > 1 ? '9' : '8'} times in 10, and those cuts do +${50 * n}% damage`, apply(b, n) { b.sever = n > 1 ? 0.9 : 0.8; b.maim = 0.5 * n; } },
  redHarvest: { weapon: 'hatchet', name: 'Red Harvest', layer: 'kill', text: 'A kill makes your next swing hit much harder, if it comes within four seconds.', tint: [0.7, 0.08, 0.1], level: (n) => `+${60 * n}% damage on the next swing after a kill`, apply(b, n) { b.harvest += n; } },
  rootRot: { weapon: 'hatchet', name: 'Root Rot', layer: 'kill', text: 'Whoever you cut down takes root. The infected wade through what grows there.', tint: [0.5, 0.52, 0.3], level: (n) => `Infected walk ${Math.round((1 - drag(n)) * 100)}% slower through the roots`, apply(b, n) { b.roots = n; } },
  headlong: { weapon: 'hatchet', name: 'Headlong', layer: 'form', text: 'Every swing is a heavy charge that cuts all you pass. It leaves you slow until the next.', tint: [0.55, 0.5, 0.42], level: (n) => `${n > 1 ? `+${35 * (n - 1)}% blade damage` : 'Charges instead of swinging, +70% damage'}`, apply(b, n) { b.rush = n; b.power *= 1 + 0.35 * (n - 1); } },
} satisfies Record<string, Upgrade>;
type PlainId = keyof typeof PLAIN;
type PartId = PlainId | TrophyId;

/**
 * What the Mutagen Still makes. Each upgrade has exactly one partner, so what goes with what never has to be looked up.
 * A fusion still counts as one of each upgrade it was made from, so fusing never costs anything already owned. On top it adds one
 * new effect, and only that is in `level` and `apply`. The effects live in fusions.ts. The two made of trophies build on the trophies' own blows, in the arsenal. The rest react to touches and kills, so every form and
 * every weapon has them. The hatchet's keep the hatchet's two rules above.
 */
const FUSED = {
  // --- rifle ---
  carryThrough: { weapon: 'rifle', of: ['hotLoads', 'railSpikes'], name: 'Carry Through', layer: 'kill', text: 'The force left over from a killing shot goes on into the nearest body.', tint: [0.8, 0.42, 0.2], level: (n) => `Whatever was left over, plus ${2 * n} damage`, apply(b, n) { b.fused.carry = n; } },
  chatterjaw: { weapon: 'rifle', of: ['greasedBolt', 'secondMouth'], name: 'Chatterjaw', layer: 'hit', text: 'The mouth gets a taste for it. The more you wound, the more it spits.', tint: [0.8, 0.62, 0.3], level: (n) => `${plural(Math.min(MAX_VOLLEY, 2 + n), 'extra tooth', 'extra teeth')} for every ${CHATTER} damage you deal${over(n, MAX_VOLLEY - 2, 25, 'damage on those')}`, apply(b, n) { b.fused.chatter = n; } },
  splinterfire: { weapon: 'rifle', of: ['splitBarrel', 'ricochet'], name: 'Splinterfire', layer: 'hit', text: 'Every hit breaks a splinter loose, and it flies into the nearest other body.', tint: [0.7, 0.72, 0.78], level: (n) => `Splinters hit ${10 + 20 * n}% as hard as the shot`, apply(b, n) { b.fused.splinter = n; } },
  fruitingBodies: { weapon: 'rifle', of: ['homingSpores', 'sporeLung'], name: 'Fruiting Bodies', layer: 'kill', text: 'Whatever you shoot dead bursts into a small cloud that rots the rest.', tint: [0.62, 0.75, 0.35], level: (n) => `Clouds ${20 + 25 * n}% as strong as a full breath`, apply(b, n) { b.fused.bloom = n; } },
  flashover: { weapon: 'rifle', of: ['pitchRounds', 'arcLamp'], name: 'Flashover', layer: 'kill', text: 'Anything that dies burning goes up all at once, whichever weapon lit it.', tint: [1, 0.55, 0.15], level: (n) => `${2 + 2 * n} damage to everything close by`, apply(b, n) { b.fused.flash = n; } },
  burrs: { weapon: 'rifle', of: ['barbedShot', 'boneShrapnel'], name: 'Burrs', layer: 'kill', text: 'When a body dies with barbs in it, they leap into the ones nearby.', tint: [0.72, 0.5, 0.38], level: (n) => `Into the ${n + 1} nearest, each barb doing ${(0.4 * n).toFixed(1)} damage as it lands`, apply(b, n) { b.fused.burr = n; } },
  fullChest: { weapon: 'rifle', of: ['pikemansArm', 'bearsLungs'], name: 'Full Chest', layer: 'pattern', text: 'Every body the pike runs through swells the roar that follows it.', tint: [0.68, 0.36, 0.28], level: (n) => `+${100 * CHEST.each * n}% on the roar for each body, up to ${CHEST.most}`, apply(b, n) { b.fused.chest = n; } },
  nightFeeders: { weapon: 'rifle', of: ['riversBreath', 'diversLamp'], name: 'Night Feeders', layer: 'hit', text: 'What bites goes for whatever your lamp lights, and feeds harder there.', tint: [0.6, 0.72, 0.5], level: (n) => `Every hit also sets them on one more body in the light, and bites there do +${60 * n}%`, apply(b, n) { b.fused.feed = n; } },
  // --- hatchet ---
  openWounds: { weapon: 'hatchet', of: ['whetstone', 'rust'], name: 'Open Wounds', layer: 'hit', text: 'The more a body is bleeding, the deeper the next cut goes.', tint: [0.68, 0.2, 0.14], level: (n) => `+${4 * n}% damage for each cut still bleeding, up to ${WOUNDS}`, apply(b, n) { b.fused.wound = n; } },
  millstone: { weapon: 'hatchet', of: ['longHaft', 'fullTurn'], name: 'Millstone', layer: 'pattern', text: 'A swing gathers weight with every body it goes through.', tint: [0.56, 0.48, 0.36], level: (n) => `+${15 * n}% damage for each body it has already cut, up to ${WEIGHTS}`, apply(b, n) { b.fused.millstone = n; } },
  grudge: { weapon: 'hatchet', of: ['secondEdge', 'redHarvest'], name: 'Grudge', layer: 'kill', text: 'A kill feeds more than the next swing.', tint: [0.78, 0.3, 0.34], level: (n) => `A kill feeds the next ${n + 1} swings, for ${4 + n} seconds`, apply(b, n) { b.fed = 1 + n; } },
  redRuin: { weapon: 'hatchet', of: ['redSpray', 'butcher'], name: 'Red Ruin', layer: 'hit', text: 'A limb or head coming off bursts over the two bodies nearest to it.', tint: [0.85, 0.08, 0.1], level: (n) => `The burst hits ${10 + 15 * n}% as hard as the cut`, apply(b, n) { b.fused.limbs = n; } },
  undertow: { weapon: 'hatchet', of: ['hook', 'headlong'], name: 'Undertow', layer: 'path', text: 'Bodies you drag are broken against the ones they are dragged into.', tint: [0.42, 0.44, 0.5], level: (n) => `${(1.2 * n).toFixed(1)} damage to both`, apply(b, n) { b.fused.undertow = n; } },
  rootFire: { weapon: 'hatchet', of: ['sparkingSteel', 'rootRot'], name: 'Root Fire', layer: 'path', text: 'Burning bodies set the roots alight, and the roots burn whoever wades in.', tint: [1, 0.62, 0.28], level: (n) => `Fire burns ${40 * n}% hotter in the roots`, apply(b, n) { b.fused.ember = n; } },
  coldFury: { weapon: 'hatchet', of: ['sawyersArm', 'bearsPaw'], name: 'Cold Fury', layer: 'pattern', text: 'After a swing you waited for, the saw goes at that body in a fury.', tint: [0.5, 0.56, 0.62], level: (n) => `The saw does +${100 * n}% after one`, apply(b, n) { b.fused.fury = n; } },
  keelhaul: { weapon: 'hatchet', of: ['livingHose', 'leadBoots'], name: 'Keelhaul', layer: 'pattern', text: 'The hose hauls in whoever it catches, and the boot comes down harder on them.', tint: [0.34, 0.42, 0.38], level: (n) => `The boot does +${Math.round(100 * BOOTS.crush(n))}% to anyone hauled in`, apply(b, n) { b.fused.keel = n; } },
} satisfies Record<string, Upgrade & { of: readonly [PartId, PartId] }>;
export type FusedId = keyof typeof FUSED;

/** How hard a trophy hits next to a shot or a cut. The gun's come with every round, so no shot differs from the last. */
export const PIKE = { reach: 90, wide: 16, hit: (n: number) => 0.2 + 0.4 * n } as const;
/** `soak` is how much of a barb each roar leaves behind. */
export const ROAR = { range: 135, push: 120, soak: 0.17, hit: (n: number) => 0.05 + 0.1 * n } as const;
export const SAWYER = { time: 2, tick: 0.2, hit: (n: number) => 0.3 + 0.3 * n } as const;
/** What comes out with the river: how long it bites, how often, and how far it goes to the next body once one is dead. `hit` is for each second. */
export const NIPS = { time: 2, tick: 0.25, leap: 130, hit: (n: number) => 0.15 + 0.2 * n } as const;
/** How far the lamp on your chest reaches, and how far to either side. */
export const LAMP = { range: 180, wide: 0.55, hit: (n: number) => 0.1 + 0.15 * n } as const;
/** The hose comes round just behind the blade, this much further out. */
export const HOSE = { wait: 0.16, further: 34, hit: (n: number) => 0.08 + 0.12 * n } as const;
/** The boot comes down after the hose, on whoever is right up against you. A body the hose caught stays caught for `held`. */
export const BOOTS = { wait: 0.26, range: 46, arc: 1.25, held: 1.4, haul: 620, crush: (n: number) => 0.6 * n, hit: (n: number) => 0.1 + 0.2 * n } as const;
export const PAW = { wait: 1, hit: (n: number) => 1 + n } as const;
/**
 * Parts of a boss, worn like any other upgrade and just as useful alone. Each is cut from the boss itself,
 * and now and then one grows at a station. The hatchet's keep the hatchet's two rules above. A new boss adds its own here.
 */
const TROPHY = {
  pikemansArm: { weapon: 'rifle', boss: 'haul', name: "Pikeman's Arm", layer: 'pattern', text: 'A dead man\u2019s arm out of your back. Whenever you fire with something close ahead, it jabs a broken pike through everything in line.', tint: [0.62, 0.5, 0.36], level: (n) => `Hits ${Math.round(PIKE.hit(n) * 100)}% as hard as a shot, with every round`, apply(b, n) { b.pike = n; } },
  bearsLungs: { weapon: 'rifle', boss: 'haul', name: "Bear's Lungs", layer: 'pattern', text: 'Every round leaves the gun with a roar that pushes back whoever is close, all round you.', tint: [0.5, 0.24, 0.2], level: (n) => `The roar hits ${Math.round(ROAR.hit(n) * 100)}% as hard as a shot`, apply(b, n) { b.roar = n; } },
  sawyersArm: { weapon: 'hatchet', boss: 'haul', name: "Sawyer's Arm", layer: 'pattern', text: 'A dead man\u2019s arm out of your back. It goes on sawing at the last body you cut for two seconds, while it stays in reach.', tint: [0.56, 0.52, 0.44], level: (n) => `Does ${Math.round(SAWYER.hit(n) * 100)}% of a cut every second`, apply(b, n) { b.sawyer = n; } },
  bearsPaw: { weapon: 'hatchet', boss: 'haul', name: "Bear's Paw", layer: 'numbers', text: 'Hold the blade still for a second, and the next swing comes down like the bear\u2019s.', tint: [0.36, 0.22, 0.14], level: (n) => `+${100 * n}% damage on a swing you waited for`, apply(b, n) { b.paw = n; } },
  riversBreath: { weapon: 'rifle', boss: 'diver', name: "River's Breath", layer: 'hit', text: 'Every round carries things that bite. They hang on for two seconds, and when the body dies they leap to the next.', tint: [0.36, 0.46, 0.38], level: (n) => `Bites do ${Math.round(NIPS.hit(n) * 100)}% of a shot every second`, apply(b, n) { b.breath = n; } },
  diversLamp: { weapon: 'rifle', boss: 'diver', name: "Diver's Lamp", layer: 'numbers', text: 'His lamp burns on your chest and lights a few steps ahead. Whatever stands in its light, your gun hurts more.', tint: [0.8, 0.72, 0.42], level: (n) => `+${Math.round(LAMP.hit(n) * 100)}% gun damage in the light`, apply(b, n) { b.lantern = n; } },
  livingHose: { weapon: 'hatchet', boss: 'diver', name: 'Living Hose', layer: 'pattern', text: 'A length of his hose out of your back. It whips round after every swing, a step further out than the blade.', tint: [0.44, 0.3, 0.26], level: (n) => `Hits ${Math.round(HOSE.hit(n) * 100)}% as hard as the cut`, apply(b, n) { b.hose = n; } },
  leadBoots: { weapon: 'hatchet', boss: 'diver', name: 'Lead Boots', layer: 'pattern', text: 'After every swing a lead boot comes down on whoever is right in front of you.', tint: [0.4, 0.42, 0.46], level: (n) => `The boot hits ${Math.round(BOOTS.hit(n) * 100)}% as hard as the cut`, apply(b, n) { b.boots = n; } },
} satisfies Record<string, Upgrade & { boss: string }>;
export type TrophyId = keyof typeof TROPHY;
export type UpgradeId = PlainId | FusedId | TrophyId;
/** Everything that can be owned. */
export const UPGRADES: Record<UpgradeId, Upgrade> = { ...PLAIN, ...FUSED, ...TROPHY };
/** What the stations offer. Fused upgrades only come from the still. */
export const ALL = Object.keys(PLAIN) as PlainId[];
export const FUSIONS = Object.keys(FUSED) as FusedId[];
export const TROPHIES = Object.keys(TROPHY) as TrophyId[];
export const isTrophy = (id: UpgradeId): id is TrophyId => id in TROPHY;
/** The parts that can be cut from one boss. */
export const trophiesOf = (boss: string) => TROPHIES.filter((id) => TROPHY[id].boss === boss);
export const trophiesFor = (w: WeaponId) => TROPHIES.filter((id) => UPGRADES[id].weapon === w);
export const upgradesFor = (w: WeaponId) => ALL.filter((id) => UPGRADES[id].weapon === w);
export const fusionsFor = (w: WeaponId) => FUSIONS.filter((id) => UPGRADES[id].weapon === w);
/** The two upgrades a fusion is made from, or nothing if it isn't one. */
export const partsOf = (id: UpgradeId): readonly [PartId, PartId] | undefined => id in FUSED ? FUSED[id as FusedId].of : undefined;
/** The one fusion an upgrade goes into. */
export const fusionOf = (id: UpgradeId) => FUSIONS.find((f) => FUSED[f].of.some((o) => o === id));
/** How many of an upgrade are at work, counting the ones inside fusions. */
export const stacks = (owned: readonly UpgradeId[], id: UpgradeId) => owned.reduce((n, o) => n + (o === id || partsOf(o)?.some((q) => q === id) ? 1 : 0), 0);
/** The fusions that could be made right now, from upgrades that aren't part of one already. */
export const fusable = (owned: readonly UpgradeId[]) => FUSIONS.filter((id) => FUSED[id].of.every((o) => owned.includes(o)));
/** Swaps one of each part for the fusion, in the place that keeps whichever form was leading in the lead. */
export function fuse(owned: UpgradeId[], id: FusedId) {
  const [a, b] = FUSED[id].of, i = owned.indexOf(a), j = owned.indexOf(b);
  if (i < 0 || j < 0) return false;
  const at = UPGRADES[a].layer === 'form' ? i : UPGRADES[b].layer === 'form' ? j : Math.min(i, j);
  owned[at] = id;
  owned.splice(at === i ? j : i, 1);
  return true;
}

/** Builds both weapons from everything owned, in the order it was bought: the newest form leads. */
export function compile(owned: readonly UpgradeId[]) {
  const gun: GunBuild = { form: 'bullet', lamp: 0, lung: 0, add: 0, power: 1, rate: 1, kick: 0, pellets: 1, teeth: 0, bite: 1, pierce: 0, bounce: 0, homing: 0, pitch: 0, barbs: 0, shards: 0, shardPower: 1, fused: { carry: 0, chatter: 0, splinter: 0, bloom: 0, flash: 0, burr: 0, chest: 0, feed: 0 }, pike: 0, roar: 0, breath: 0, lantern: 0 };
  const blade: BladeBuild = { form: 'swing', rush: 0, add: 0, power: 1, rate: 1, reach: 0, echo: 0, echoPower: 0.5, turn: 0, turnPower: 1, spray: 0, hook: 0, bleed: 0, spark: 0, sever: 0.55, maim: 0, harvest: 0, fed: 1, roots: 0, fused: { wound: 0, millstone: 0, limbs: 0, undertow: 0, ember: 0, fury: 0, keel: 0 }, sawyer: 0, paw: 0, hose: 0, boots: 0 };
  const count = new Map<UpgradeId, number>();
  for (const id of owned.flatMap((o): UpgradeId[] => [...partsOf(o) ?? [], o])) {
    count.set(id, (count.get(id) ?? 0) + 1);
    if (id === 'arcLamp') gun.form = 'lamp';
    else if (id === 'sporeLung') gun.form = 'lung';
    else if (id === 'headlong') blade.form = 'rush';
  }
  for (const [id, n] of count) {
    const u = UPGRADES[id];
    if (u.weapon === 'rifle') u.apply(gun, n); else u.apply(blade, n);
  }
  return { gun, blade };
}
