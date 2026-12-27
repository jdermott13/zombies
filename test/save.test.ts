import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadSave, loadTrial, writeSave, writeTrial } from '../src/core/save';

const same = (old: { version: number }) => old;
beforeEach(() => {
  const kept = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, v); }, removeItem: (k: string) => { kept.delete(k); } });
});
describe('the save for testing', () => {
  it('is kept apart from the real one, and gone once it is switched off', () => {
    writeSave({ version: 2, n: 1 });
    expect(loadTrial(same)).toBeUndefined();
    writeTrial({ version: 2, n: 5 });
    expect(loadTrial(same)).toEqual({ version: 2, n: 5 });
    expect(loadSave({ version: 0 }, same)).toEqual({ version: 2, n: 1 });
    writeSave({ version: 2, n: 3 });
    expect(loadTrial(same)).toEqual({ version: 2, n: 5 });
    writeTrial();
    expect(loadTrial(same)).toBeUndefined();
    expect(loadSave({ version: 0 }, same)).toEqual({ version: 2, n: 3 });
  });
});
