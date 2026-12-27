import { describe, expect, it } from 'vitest';
import { foxfire } from '../src/game/figures';
import { INFECTED, type Kind } from '../src/game/infected';

const KINDS = Object.keys(INFECTED) as Kind[], moments = Array.from({ length: 600 }, (_, i) => i / 60);

describe('the glow of the infected', () => {
  it.each(KINDS)('%s can always be seen in the dark, but only faintly', (kind) => {
    for (const trait of [0, 0.3, 0.99]) for (const t of moments) {
      const g = foxfire({ kind, trait }, t, 0);
      expect(g).toBeGreaterThan(0.3);
      expect(g).toBeLessThan(0.75);
    }
  });
  it.each(KINDS)('%s dims steadily as a blow comes, so the glow never hides the warning', (kind) => {
    let last = foxfire({ kind, trait: 0.4 }, 5, 0);
    const calm = last;
    for (let c = 0.1; c <= 1; c += 0.1) { const now = foxfire({ kind, trait: 0.4 }, 5, c); expect(now).toBeLessThan(last); last = now; }
    expect(last).toBeLessThan(calm * 0.4);
    expect(last).toBeGreaterThan(0);
  });
  it('never flickers or flashes', () => {
    for (const t of moments) expect(Math.abs(foxfire({ kind: 'runner', trait: 0.7 }, t + 1 / 60, 0) - foxfire({ kind: 'runner', trait: 0.7 }, t, 0))).toBeLessThan(0.005);
  });
});
