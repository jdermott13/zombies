import type { Event, Game } from './game';

/**
 * What carries over between runs. Playing unlocks new things to use, never higher numbers, and each comes from one feat.
 * Nothing here knows about screens: `unlockui.ts` shows it, and anything else can.
 */
export type UnlockId = 'still' | 'fellingAxe' | 'nailGun' | 'contracts' | 'infection' | 'trophies' | 'tunnels' | 'base' | 'secondMap' | 'harsherNight';
/** What a run can be set up with. A new kind of choice needs only a new name. */
export type Slot = 'gun' | 'blade' | (string & {});

/** The part of the save that belongs to unlocks. */
export interface Feats {
  /** Arms and legs taken off, over every run. */
  limbs: number;
  /** Every feat done, by what it unlocks. Kept even while that isn't in the game yet, so it is there the day it arrives. */
  done: string[];
  /** Unlocks the player has already been shown. */
  seen: string[];
  /** How many times each map has been escaped. */
  escapes: Record<string, number>;
  /** What the next run starts with, by slot. An empty slot means whatever the game began with. */
  loadout: Record<string, string>;
  /** Every upgrade ever held in a run that counted. */
  bought: string[];
}
export const freshFeats = (): Feats => ({ limbs: 0, done: [], seen: [], escapes: {}, loadout: {}, bought: [] });

/** What one run has done so far that a feat might ask about. */
interface Run { round: number; escaped: boolean; healed: boolean; bladeRound: boolean; boss: boolean; allPaths: boolean }
interface Unlock {
  name: string;
  /** What it gives. */
  text: string;
  /** What earns it. */
  goal: string;
  /** Whether it is in the game. Until then nothing about it is shown, but the feat still counts. */
  ready: boolean;
  earned(run: Run, feats: Feats): boolean;
  /** For feats that add up over many runs: how far along, and out of how many. */
  count?(feats: Feats): [number, number];
  /** For feats that are only about the round reached, which older saves already know. */
  round?: number;
}
export const LIMBS = 100;
const reach = (round: number) => ({ round, goal: `Reach round ${round}`, earned: (r: Run) => r.round >= round });

/** To add an unlock, write an entry here, and ask `has` wherever it matters. */
export const UNLOCKS: Record<UnlockId, Unlock> = {
  still: { ...reach(5), name: 'Mutagen Still', text: 'A station on every map that fuses two upgrades into a new one.', ready: true },
  fellingAxe: { name: 'Felling axe', text: 'A two-handed axe to start with instead of the hatchet. One slow, wide swing that drops whatever it meets.', goal: `Sever ${LIMBS} arms and legs`, ready: true, earned: (_, f) => f.limbs >= LIMBS, count: (f) => [Math.min(LIMBS, f.limbs), LIMBS] },
  nailGun: { name: 'Nail gun', text: 'A slow, heavy gun to start with instead of the rifle. Its nails pin the infected where they stand.', goal: 'Clear a round using only the blade', ready: true, earned: (r) => r.bladeRound },
  contracts: { name: 'Contracts', text: 'Harder terms to work under, posted at the base. Each one brings a rarer upgrade to every station.', goal: 'Escape', ready: true, earned: (r) => r.escaped },
  infection: { name: 'Infection', text: 'At a station, let a growth into your body instead of paying. It grows in twice as deep, and takes one health for good.', goal: 'Escape without buying healing', ready: true, earned: (r) => r.escaped && !r.healed },
  trophies: { name: 'Trophies', text: 'Cut a part from a boss you have killed, and wear it. A few grow at the stations too.', goal: 'Kill the boss', ready: true, earned: (r) => r.boss },
  tunnels: { name: 'The Tunnels', text: 'Old workings under the logging camp. The hatches down to them move every run.', goal: 'Open every path in one run', ready: true, earned: (r) => r.allPaths },
  base: { name: 'The base', text: 'A place to return to between runs.', goal: 'Escape the logging camp', ready: true, earned: (r) => r.escaped },
  secondMap: { name: 'The second map', text: 'Somewhere else to go.', goal: 'Escape the logging camp', ready: false, earned: (r) => r.escaped },
  harsherNight: { ...reach(25), name: 'Harsher night', text: 'A harder night on any map you have escaped.', ready: false },
};
export const UNLOCK_IDS = Object.keys(UNLOCKS) as UnlockId[];

const list = (v: unknown): string[] => Array.isArray(v) ? [...new Set(v.filter((e) => typeof e === 'string'))] : [];
const whole = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;
const entries = (v: unknown): [string, unknown][] => v && typeof v === 'object' && !Array.isArray(v) ? Object.entries(v) : [];
/** Feats read from anywhere, whatever is missing or damaged. */
export function readFeats(v: unknown): Feats {
  const f = (v && typeof v === 'object' ? v : {}) as Partial<Record<keyof Feats, unknown>>;
  return {
    limbs: whole(f.limbs),
    done: list(f.done), seen: list(f.seen), bought: list(f.bought),
    escapes: Object.fromEntries(entries(f.escapes).map(([k, n]) => [k, whole(n)] as const).filter(([, n]) => n)),
    loadout: Object.fromEntries(entries(f.loadout).filter((e): e is [string, string] => typeof e[1] === 'string')),
  };
}
/** Two copies' feats in one. Counts take the higher and are never added, so joining the same two again changes nothing. */
export function joinFeats(mine: Feats, other: unknown): Feats {
  const o = readFeats(other);
  const escapes = { ...mine.escapes };
  for (const [map, n] of Object.entries(o.escapes)) escapes[map] = Math.max(escapes[map] ?? 0, n);
  return { limbs: Math.max(mine.limbs, o.limbs), escapes, done: list([...mine.done, ...o.done]), seen: list([...mine.seen, ...o.seen]), bought: list([...mine.bought, ...o.bought]), loadout: { ...o.loadout, ...mine.loadout } };
}

let feats = freshFeats(), keep = () => {};
/** Points everything here at the player's save. `write` stores it. Until this is called nothing is unlocked, as in tests. */
export function follow(saved: Feats, write: () => void) { feats = saved; keep = write; }

/** Turns unlocks on, in the game or not, and everything else off. For tests only: it forgets the save. */
export function grant(...ids: UnlockId[]) { feats = { ...freshFeats(), done: ids }; keep = () => {}; for (const id of UNLOCK_IDS) forced[id] = ids.includes(id); }
const forced: Partial<Record<UnlockId, boolean>> = {};

/** Whether the player has this and it is in the game. */
export const has = (id: UnlockId) => (UNLOCKS[id].ready || !!forced[id]) && feats.done.includes(id);
/** Every unlock that is in the game, earned or not. */
export const listed = () => UNLOCK_IDS.filter((id) => UNLOCKS[id].ready);
export const count = (id: UnlockId) => UNLOCKS[id].count?.(feats);
/** What the player has but hasn't been shown yet. */
export const news = () => UNLOCK_IDS.filter((id) => has(id) && !feats.seen.includes(id));
export function seen() { const n = news(); if (n.length) { feats.seen.push(...n); keep(); } }
/** How many times a map has been escaped. */
export const escapes = (map: string) => feats.escapes[map] ?? 0;
/** Upgrades held in past runs. Some may come from a newer copy of the game, so check that each one exists. */
export const bought = (): readonly string[] => feats.bought;
export const loadout = (): Readonly<Feats['loadout']> => feats.loadout;
/** Sets what runs start with. With no id, it goes back to the first choice. */
export function choose(slot: Slot, id?: string) { if (id) feats.loadout[slot] = id; else delete feats.loadout[slot]; keep(); }

/** Hands over anything the best round already earned, so progress made before a feat existed counts. */
export function credit(f: Feats, bestRound: number) {
  for (const id of UNLOCK_IDS) if (bestRound >= (UNLOCKS[id].round ?? Infinity) && !f.done.includes(id)) f.done.push(id);
}

/** Watches one run for feats. It only looks, and never changes the run. */
export class Watcher {
  private readonly run: Run = { round: 0, escaped: false, healed: false, bladeRound: false, boss: false, allPaths: false };
  private shots = 0;
  private bare = false;
  /** `map` is the id of the map being played. */
  constructor(private g: Game, private map: string) {}
  /** Takes in what just happened, and gives back what it unlocked that the player can use. */
  hear(events: readonly Event[]): UnlockId[] {
    const { g, run } = this;
    for (const e of events) {
      if (e.t === 'round') {
        run.round = e.n;
        // Every shot counts, even one that hits nothing. So does anything still burning from before.
        this.shots = g.arsenal.tally.shots;
        this.bare = true;
      } else if (e.t === 'kill') { if (!e.blade) this.bare = false; }
      else if (e.t === 'clear') { if (this.bare && g.arsenal.tally.shots === this.shots) run.bladeRound = true; }
      else if (e.t === 'sever') { if (e.limb !== 'head') feats.limbs++; }
      else if (e.t === 'open') { if (!g.arena.gates.length) run.allPaths = true; }
      else if (e.t === 'haul' || e.t === 'diver') { if (e.what === 'fall') run.boss = true; }
      else if (e.t === 'escape') {
        run.escaped = true;
        run.healed = g.shop.aided > 0;
        feats.escapes[this.map] = escapes(this.map) + 1;
      }
    }
    // Fusing takes upgrades away again, so this only ever adds.
    for (const id of g.arsenal.owned) if (!feats.bought.includes(id)) feats.bought.push(id);
    if (!events.length) return [];
    const now = UNLOCK_IDS.filter((id) => !feats.done.includes(id) && UNLOCKS[id].earned(run, feats));
    if (!now.length) return [];
    feats.done.push(...now);
    keep();
    return now.filter(has);
  }
}
