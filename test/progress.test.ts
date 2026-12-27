import { describe, expect, it } from 'vitest';
import { combine, pack, unpack, type Save } from '../src/game/progress';

const any = () => true;
const fresh = (): Save => ({ version: 2, bestRound: 0, bestKills: 0, story: { ends: 0, found: [] } });
const played = (): Save => ({ version: 2, bestRound: 9, bestKills: 140, story: { ends: 6, found: ['palm', 'survey1'], last: { place: 'mill', x: 12, y: -30 } } });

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
    const mine: Save = { version: 2, bestRound: 12, bestKills: 90, story: { ends: 2, found: ['survey0', 'palm'], last: { place: 'pond', x: 1, y: 2 } } }, before = structuredClone(mine), other = played();
    expect(combine(mine, other, any)).toEqual({ version: 2, bestRound: 12, bestKills: 140, story: { ends: 6, found: ['survey0', 'palm', 'survey1'], last: { place: 'mill', x: 12, y: -30 } } });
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
});
