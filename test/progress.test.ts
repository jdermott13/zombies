import { describe, expect, it } from 'vitest';
import { combine, unlockAll, freshSave, migrate, pack, unpack, type Save } from '../src/game/progress';
import { UNLOCKS, UNLOCK_IDS, follow, has, news, freshFeats } from '../src/game/unlocks';
import { UPGRADES } from '../src/game/upgrades';

const any = () => true;
const fresh = freshSave;
const played = (): Save => ({ version: 2, bestRound: 9, bestKills: 140, story: { ends: 6, found: ['palm', 'survey1'], last: { place: 'mill', x: 12, y: -30 } }, feats: { limbs: 40, done: ['still'], seen: ['still'], escapes: { camp: 2 }, loadout: { map: 'camp' }, bought: [] } });
/** A save exactly as the game wrote it before unlocks existed. */
const older = '{"version":2,"bestRound":9,"bestKills":140,"story":{"ends":6,"found":["palm","survey1"],"last":{"place":"mill","x":12,"y":-30},"done":["camp"]}}';

describe('moving progress to another copy', () => {
  it('brings everything into an empty copy', () => {
    expect(combine(fresh(), unpack(pack(played()))!, any)).toEqual(played());
  });
  it('survives line breaks and words around it', () => {
    const line = pack(played());
    expect(unpack(`Here it is:\n${line.slice(0, 40)}\n${line.slice(40)}\n`)).toEqual(played());
  });
  it('refuses text that is cut short, changed, or something else', () => {
    const line = pack(played());
    for (let n = 0; n < line.length; n++) expect(unpack(line.slice(0, n))).toBeUndefined();
    for (let n = 1; n < line.length; n++) expect(unpack(line.slice(n))).toBeUndefined();
    expect(unpack(line.slice(0, 30) + (line[30] === 'A' ? 'B' : 'A') + line.slice(31))).toBeUndefined();
    for (const text of ['', 'hello', 'https://example.com', '{"version":2}', pack({ ...played(), version: 1 } as unknown as Save), pack(null as unknown as Save)]) expect(unpack(text)).toBeUndefined();
  });
  it('keeps the better of each record and all finds, and changes neither save', () => {
    const mine: Save = { version: 2, bestRound: 12, bestKills: 90, story: { ends: 2, found: ['survey0', 'palm'], last: { place: 'pond', x: 1, y: 2 } }, feats: { limbs: 70, done: ['nailGun'], seen: [], escapes: { camp: 1, other: 3 }, loadout: { gun: 'nailGun' }, bought: [] } }, before = structuredClone(mine), other = played();
    expect(combine(mine, other, any)).toEqual({ version: 2, bestRound: 12, bestKills: 140, story: { ends: 6, found: ['survey0', 'palm', 'survey1'], last: { place: 'mill', x: 12, y: -30 } }, feats: { limbs: 70, done: ['nailGun', 'still'], seen: ['still'], escapes: { camp: 2, other: 3 }, loadout: { gun: 'nailGun', map: 'camp' }, bought: [] } });
    expect(mine).toEqual(before);
    expect(other).toEqual(played());
  });
  it('gives the same result when pasted twice', () => {
    const once = combine(fresh(), played(), any);
    expect(combine(once, played(), any)).toEqual(once);
  });
  it('takes old saves that lack newer fields, and damaged ones', () => {
    expect(combine(played(), { version: 2, bestRound: 11, bestKills: 3 }, any)).toEqual({ ...played(), bestRound: 11 });
    const odd = { version: 2, bestRound: 'x', bestKills: -4, story: { ends: null, found: 'no', last: { place: 3 } } } as unknown as Save;
    expect(combine(played(), odd, any)).toEqual(played());
    expect(combine(played(), { version: 2, story: null } as unknown as Save, any)).toEqual(played());
  });
  it('joins lists that were added to the story later, on either side', () => {
    const later = { ...played(), story: { ...played().story, done: ['camp'] } };
    expect(combine(fresh(), later, any).story).toMatchObject({ done: ['camp'] });
    expect(combine(later, fresh(), any).story).toMatchObject({ done: ['camp'] });
  });
  it('leaves out finds this version does not know', () => {
    expect(combine(fresh(), played(), (id) => id === 'palm').story.found).toEqual(['palm']);
  });
  it('takes a line copied before unlocks existed, and credits the rounds in it', () => {
    const line = pack(JSON.parse(older) as Save), got = combine(fresh(), unpack(line)!, any);
    expect(got).toEqual({ ...JSON.parse(older), feats: { ...freshFeats(), done: ['still'] } });
  });
});

describe('older saves', () => {
  it('keep everything they had, and gain what their best round earned', () => {
    expect(migrate(JSON.parse(older))).toEqual({ ...JSON.parse(older), feats: { ...freshFeats(), done: ['still'] } });
    expect(migrate({ version: 2, bestRound: 4 } as never).feats).toEqual(freshFeats());
  });
  it('are read the same a second time', () => {
    const once = migrate(JSON.parse(older));
    expect(migrate(JSON.parse(JSON.stringify(once)))).toEqual(once);
  });
  it('start over only from the phone test, and never share a list between copies', () => {
    expect(migrate({ version: 1 })).toEqual(freshSave());
    expect(freshSave().feats.done).not.toBe(freshSave().feats.done);
  });
  it('survive damaged feats', () => {
    expect(migrate({ version: 2, feats: { limbs: 'x', done: [3, 'boss'], seen: null, escapes: { camp: 'x' }, loadout: 7 } } as never).feats).toEqual({ ...freshFeats(), done: ['boss'] });
  });
});

describe('everything unlocked for testing', () => {
  it('opens every feat and upgrade in a copy, and leaves the real save alone', () => {
    const mine = played(), all = unlockAll(mine);
    expect(mine).toEqual(played());
    expect(UNLOCK_IDS.filter((id) => !all.feats.done.includes(id))).toEqual([]);
    expect(Object.keys(UPGRADES).filter((id) => !all.feats.bought.includes(id))).toEqual([]);
    expect(all.feats.escapes.camp).toBeGreaterThan(0);
    follow(all.feats, () => {});
    expect(UNLOCK_IDS.filter((id) => UNLOCKS[id].ready && !has(id))).toEqual([]);
    expect(news()).toEqual([]);
  });
  it('gives nothing of the story away, and is the same done twice', () => {
    const all = unlockAll(played());
    expect(all.story).toEqual(played().story);
    expect(unlockAll(all)).toEqual(all);
  });
});
