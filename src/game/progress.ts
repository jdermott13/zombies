import { freshStory, type Story } from './clues';
import { UNLOCK_IDS, credit, freshFeats, joinFeats, readFeats, type Feats } from './unlocks';
import { UPGRADES } from './upgrades';

/** What is kept between runs. */
export interface Save { version: 2; bestRound: number; bestKills: number; story: Story; feats: Feats }
export const freshSave = (): Save => ({ version: 2, bestRound: 0, bestKills: 0, story: freshStory(), feats: freshFeats() });
/** Carries an older save forward. Version 1 was the phone test, which had nothing worth keeping. */
export function migrate(old: { version: number }): Save {
  if (old.version !== 2) return freshSave();
  const save: Save = { ...freshSave(), ...old as Partial<Save>, feats: readFeats((old as Partial<Save>).feats) };
  credit(save.feats, save.bestRound);
  return save;
}

/** A copy of a save with every feat done, for testing. What is found by exploring stays unfound, so it gives none of the story away. */
export function unlockAll(save: Save): Save {
  const out = structuredClone(save), { feats } = out, add = (to: string[], ids: string[]) => [...new Set([...to, ...ids])];
  feats.done = add(feats.done, UNLOCK_IDS);
  feats.seen = add(feats.seen, UNLOCK_IDS);
  feats.bought = add(feats.bought, Object.keys(UPGRADES));
  feats.escapes.camp ??= 1;
  return out;
}

const MARK = 'ZOMBIES';
const sum = (s: string) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193); return (h >>> 0).toString(36); };
const count = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;

/** The save as one line of text. It is scrambled so that copying it gives nothing in the journal away. */
export function pack(save: Save) {
  const body = btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(save))));
  return `${MARK}-${body}-${sum(body)}`;
}
/** Reads a line made by `pack`, whatever text surrounds it. Gives nothing if it was cut short or changed. */
export function unpack(text: string): Partial<Save> | undefined {
  const [, body, check] = text.replace(/\s+/g, '').match(new RegExp(`${MARK}-([A-Za-z0-9+/=]+)-([a-z0-9]+)`)) ?? [];
  if (!body || sum(body) !== check) return undefined;
  try {
    const out: unknown = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(body), (c) => c.charCodeAt(0))));
    return out && typeof out === 'object' && (out as Save).version === 2 ? out as Partial<Save> : undefined;
  } catch { return undefined; }
}
const words = (v: unknown): string[] => Array.isArray(v) ? v.filter((e) => typeof e === 'string') : [];
/** Both saves in one: the better of each record, and everything found or finished in either. Neither is changed. */
export function combine(mine: Save, other: Partial<Save>, known: (id: string) => boolean): Save {
  const ours: Story = mine.story, theirs = (other.story && typeof other.story === 'object' ? other.story : {}) as Partial<Story>;
  // Every list in the story is a list of names, including any added later, so all of them join the same way.
  const lists = Object.fromEntries([...new Set([...Object.keys(ours), ...Object.keys(theirs)])]
    .map((k) => [k, (ours as unknown as Record<string, unknown>)[k], (theirs as Record<string, unknown>)[k]] as const)
    .filter(([, a, b]) => Array.isArray(a) || Array.isArray(b))
    .map(([k, a, b]) => [k, [...new Set([...words(a), ...words(b)])].filter((id) => k !== 'found' || known(id))]));
  const ends = count(theirs.ends), l = theirs.last, whole = l && typeof l.place === 'string' && Number.isFinite(l.x) && Number.isFinite(l.y);
  // Where a run last ended comes from whichever copy has ended more of them.
  const last = whole && (!ours.last || ends > ours.ends) ? { place: l.place, x: l.x, y: l.y } : ours.last;
  const bestRound = Math.max(mine.bestRound, count(other.bestRound)), feats = joinFeats(mine.feats, other.feats);
  credit(feats, bestRound);
  return {
    ...mine,
    bestRound,
    feats,
    bestKills: Math.max(mine.bestKills, count(other.bestKills)),
    story: { ...ours, ...lists, ends: Math.max(ours.ends, ends), ...(last ? { last } : {}) },
  };
}
