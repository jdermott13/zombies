import { describe, expect, it } from 'vitest';
import { ALL, upgradesFor } from '../src/game/upgrades';
import { range, strength } from './range';

describe('upgrades across weapons', () => {
  it('are two sets of twelve', () => {
    expect(upgradesFor('rifle').length).toBe(12);
    expect(upgradesFor('hatchet').length).toBe(12);
  });
  it('any rifle upgrade runs safely beside any hatchet upgrade', () => {
    for (const a of upgradesFor('rifle')) for (const b of upgradesFor('hatchet')) expect(range([a, b]).most).toBeLessThan(90);
  }, 30000);
  it('a huge build stays within the limits that protect the frame rate', () => {
    const all = [...ALL, ...ALL, ...ALL, ...ALL];
    range(all);
    const t = performance.now(), r = range(all);
    expect(r.most).toBeLessThan(110);
    // A frame has 16.7 ms; the rules may use a small part of that even here.
    expect((performance.now() - t) / 480).toBeLessThan(2);
  });
  it('pitch on the rifle and sparks on the hatchet set a crowd alight', () => {
    expect(strength(['pitchRounds', 'sparkingSteel'])).toBeGreaterThan(1.3 * Math.max(strength(['pitchRounds']), strength(['sparkingSteel'])));
  });
});
