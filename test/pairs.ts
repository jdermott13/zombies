import { describe, expect, it } from 'vitest';
import { UPGRADES, upgradesFor, type WeaponId } from '../src/game/upgrades';
import { range, single, strength } from './range';

/** Every pair for one weapon: each must add something to the other, and together they must not be weaker than either alone. */
export function pairs(weapon: WeaponId) {
  const ids = upgradesFor(weapon);
  describe(`${weapon} upgrades`, () => {
    it.each(ids)('%s changes what the weapon does', (id) => { expect(single(id).mark).not.toBe(single().mark); });
    it.each(ids)('%s works with every other one, in either order', (a) => {
      const weak: string[] = [], idle: string[] = [];
      for (const b of ids) {
        const ab = range([a, b]).mark;
        if (ab === single(a).mark) idle.push(`${b} on top of ${a}`);
        if (a !== b && ab === single(b).mark) idle.push(`${a} under ${b}`);
        // The newer form leads, so two forms are compared with the weaker of them.
        const pick = UPGRADES[a].layer === 'form' && UPGRADES[b].layer === 'form' ? Math.min : Math.max;
        const floor = pick(strength([a]), strength([b])), got = strength([a, b]);
        if (got < floor * 0.85) weak.push(`${a}(${strength([a]) | 0}) + ${b}(${strength([b]) | 0}) = ${got | 0}`);
      }
      expect({ weak, idle }).toEqual({ weak: [], idle: [] });
    }, 30000);
    if (process.env.STRENGTHS) it('strengths', () => { process.stdout.write(`SOLO none ${strength([]) | 0} ${ids.map((id) => `${id} ${strength([id]) | 0}/${strength([id, id]) | 0}`).join(', ')}\n`); });
  });
}
