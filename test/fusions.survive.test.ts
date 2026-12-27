import { describe, expect, it } from 'vitest';
import { fusionsFor, type UpgradeId } from '../src/game/upgrades';
import { backer, human, lasts, masher, reader, survey } from './survive';

const ALL = fusionsFor('hatchet'), lead = (id: UpgradeId): UpgradeId[] => [...ALL.filter((o) => o !== id), id];
/** Every hatchet upgrade fused, under each way of swinging, and then all of it twice. */
const once: Record<string, UpgradeId[]> = { fusedSwing: ALL.filter((id) => id !== 'undertow' && id !== 'whiteHeat'), fusedRush: lead('undertow'), fusedSaw: lead('whiteHeat') };
const twice: Record<string, UpgradeId[]> = { fusedTwice: [...ALL, ...lead('undertow')], fusedSawTwice: [...ALL, ...lead('whiteHeat')] };

describe('fusing everything still leaves the player easy to hit', () => {
  it.each(Object.entries(once))('%s: ignoring every warning is punished, and reading them pays off', (_, build) => {
    expect(survey(build, masher, 15).hits).toBeGreaterThan(5);
    expect(survey(build, reader, 15).hits).toBeLessThan(2);
    for (const player of [masher, backer]) expect(lasts(build, player, 15).died).toBe(6);
    expect(lasts(build, human, 15).time).toBeGreaterThan(lasts([], human, 15).time * 2.5);
  }, 120000);
  it.each(Object.entries(twice))('%s: even with two of everything, carelessness kills in the end', (_, build) => {
    for (const player of [masher, backer]) {
      expect(survey(build, player, 15).hits).toBeGreaterThan(1);
      expect(lasts(build, player, 15, [1, 2, 3], 1200).died).toBe(3);
    }
    expect(lasts(build, reader, 15, [1, 2, 3], 300).died).toBe(0);
  }, 240000);
});
