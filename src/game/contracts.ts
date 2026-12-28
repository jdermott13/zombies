import { choose, has, loadout } from './unlocks';

/** What a run's contracts add up to. The game reads this, never single contracts. */
export interface Terms {
  /** How many come each round, and what each is worth, next to an ordinary run. */
  crowd: number; pay: number;
  /** How much of the quiet between rounds is left. */
  rest: number;
  /** What paths cost to clear, next to an ordinary run. */
  toll: number;
  fog: boolean;
  dark: boolean;
  /** Whether first aid stations have anything in them. */
  aid: boolean;
}
export type ContractId = 'lightsOut' | 'heavyFog' | 'doubleShift' | 'fullCrew' | 'companyRoads' | 'noDoctor';
/** The most that can be taken on at once, which is one for each growth on a station. */
export const MOST = 3;

/**
 * Harder terms to work under, always the player's own choice. None may single out a weapon or an upgrade.
 * To add one, write an entry here. The Notices board picks it up by itself.
 */
export const CONTRACTS: Record<ContractId, { name: string; text: string; apply(t: Terms): void }> = {
  lightsOut: { name: 'Lights out', text: 'No flashlight. You have the lamps, and whatever you can hear.', apply(t) { t.dark = true; } },
  heavyFog: { name: 'Heavy fog', text: 'The fog is closed in from the first round. It lifts only for the boss.', apply(t) { t.fog = true; } },
  doubleShift: { name: 'Double shift', text: 'Nine seconds of quiet between rounds instead of thirty.', apply(t) { t.rest = 0.3; } },
  fullCrew: { name: 'Full crew', text: 'Half as many again come each round, for the same pay in all.', apply(t) { t.crowd = 1.5; t.pay = 1 / 1.5; } },
  companyRoads: { name: 'Company roads', text: 'Every blocked path costs double to clear.', apply(t) { t.toll = 2; } },
  noDoctor: { name: 'No doctor', text: 'The first aid stations are empty. Bandages you find still work.', apply(t) { t.aid = false; } },
};
export const CONTRACT_IDS = Object.keys(CONTRACTS) as ContractId[];

export function terms(ids: readonly ContractId[]): Terms {
  const t: Terms = { crowd: 1, pay: 1, rest: 1, toll: 1, fog: false, dark: false, aid: true };
  for (const id of ids) CONTRACTS[id].apply(t);
  return t;
}
/** The contracts picked for the next run. Any this version doesn't know are left out. */
export const signed = (): ContractId[] => has('contracts') ? CONTRACT_IDS.filter((id) => (loadout().contracts ?? '').split(',').includes(id)).slice(0, MOST) : [];
/** Takes one on or puts it back. Gives false if there is no room for another. */
export function toggle(id: ContractId) {
  const now = signed(), next = now.includes(id) ? now.filter((o) => o !== id) : [...now, id];
  if (next.length > MOST) return false;
  choose('contracts', next.join() || undefined);
  return true;
}
