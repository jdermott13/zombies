import { describe, expect, it } from 'vitest';
import { GLINTS, glints, shine } from '../src/game/figures';

const KINDS = Object.keys(GLINTS) as (keyof typeof GLINTS)[], TRAITS = Array.from({ length: 50 }, (_, i) => i / 50), moments = Array.from({ length: 1200 }, (_, i) => i / 60);

describe('what gives the infected away in the dark', () => {
  it.each(KINDS)('%s shows a few small points of light, never its body', (kind) => {
    for (const trait of TRAITS) {
      const all = glints(kind, trait);
      expect(all.length).toBeGreaterThan(0);
      expect(all.length).toBeLessThanOrEqual(4);
      for (const g of all) expect(g.size).toBeLessThan(1.5);
    }
  });
  it.each(KINDS)('%s is never dark for longer than a blink', (kind) => {
    for (const trait of TRAITS) {
      let dark = 0;
      for (const t of moments) { dark = glints(kind, trait).some((g) => shine(g, trait, t) > 0.3) ? 0 : dark + 1; expect(dark).toBeLessThan(16); }
    }
  });
  it('the Listener is blind, and some Shamblers have only one eye', () => {
    expect(GLINTS.listener.some((g) => g.eye)).toBe(false);
    expect(new Set(TRAITS.map((t) => glints('shambler', t).filter((g) => g.eye).length))).toEqual(new Set([1, 2]));
  });
});
