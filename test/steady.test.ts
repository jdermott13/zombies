import { describe, expect, it } from 'vitest';
import { Arsenal } from '../src/game/arsenal';
import type { Kit } from '../src/game/gear';
import { Game, MAX_HP, idle } from '../src/game/game';
import { FUSIONS, TROPHIES, fusionsFor, trophiesFor, upgradesFor, UPGRADES, type UpgradeId, type WeaponId } from '../src/game/upgrades';

const STEP = 1 / 60;
const KITS: Kit[] = [{ gun: 'rifle', blade: 'hatchet' }, { gun: 'nailGun', blade: 'fellingAxe' }];
/** All round, near and far, so any change of reach or direction touches somebody else. */
const SPOTS = [[30, 0], [50, 0], [70, 10], [95, 0], [40, 40], [0, 50], [-35, 20], [-55, 0], [-80, 0], [0, -60], [120, 0], [160, 12]] as const;

/**
 * Presses once, lets go, waits for everything to settle, puts it all back and presses again.
 * Returns what each press did: how far it carried the player, and which bodies it struck and when.
 */
function presses(kit: Kit, weapon: WeaponId, owned: readonly UpgradeId[], times = 7) {
  Arsenal.first = kit;
  const g = new Game(5), p = g.player, done: { moved: [number, number]; reached: string; shape: string }[] = [];
  Arsenal.first = KITS[0];
  while (!g.foes.length) g.update(STEP, idle());
  // Only blows count. Fire creeping from one body to the next is not the attack.
  let blow = (_: number) => {};
  const damage = g.damage.bind(g);
  g.damage = (f, hit) => { if (!hit.dot) blow(g.foes.indexOf(f)); damage(f, hit); };
  const base = g.foes[0], crowd = SPOTS.map(() => ({ ...base, kind: 'shambler' as const }));
  g.toSpawn = 0; g.rest = 99;
  g.arena.setBlocks([]);
  g.weapon = weapon;
  for (const id of owned) g.arsenal.add(id);
  for (let n = 0; n < times; n++) {
    Object.assign(p, { x: 800, y: 500, vx: 0, vy: 0, a: 0, hp: MAX_HP });
    g.foes = crowd;
    crowd.forEach((f, k) => Object.assign(f, { x: 800 + SPOTS[k][0], y: 500 + SPOTS[k][1], vx: 0, vy: 0, hp: 1e7, stagger: 1e9, burn: 0, scorch: 0, heat: 0, bleed: 0, barbs: 0, rot: 0, hooked: 0, arms: [true, true], legs: [true, true], crawling: false }));
    Object.assign(g.arsenal, { clouds: [], patches: [], prey: undefined });
    g.arsenal.ammo = g.arsenal.gunGear.capacity;
    const { tally } = g.arsenal, was = { ...tally }, reached = new Set<number>();
    let first = -1;
    for (let i = 0; i < 180; i++) {
      blow = (k) => { reached.add(k); if (first < 0) first = i; };
      g.update(STEP, { ...idle(), ax: 1, aim: 1, fire: i < 3 });
      g.events.length = 0;
    }
    const { swings, rounds, rushes, echoes, shots, main, teeth, stabs, roars, lashes, boots } = tally;
    done.push({
      moved: [Math.round(p.x - 800), Math.round(p.y - 500)],
      reached: [...reached].sort((a, b) => a - b).join(),
      shape: [swings - was.swings, rounds - was.rounds, rushes - was.rushes, echoes - was.echoes, shots - was.shots, main - was.main, teeth - was.teeth, stabs - was.stabs, roars - was.roars, lashes - was.lashes, boots - was.boots, first].join(),
    });
  }
  return done;
}
/** Whatever these add depends on luck or on the blow before, but only on top of an attack that is itself the same: limbs that burst, and teeth earned by wounding. */
const EXTRA: readonly UpgradeId[] = ['redRuin', 'chatterjaw'];
const sets = (w: WeaponId) => {
  const plain = upgradesFor(w), forms = plain.filter((id) => UPGRADES[id].layer === 'form'), more = [...trophiesFor(w), ...fusionsFor(w).filter((id) => !EXTRA.includes(id))];
  const all = forms.map((lead) => [...plain.filter((o) => o !== lead), ...trophiesFor(w), ...more, lead]);
  return [[], ...[...plain, ...more].flatMap((id) => [[id], [id, id], [id, id, id], ...forms.map((f) => [id, f])]), ...plain.flatMap((a, i) => plain.slice(i + 1).map((b) => [a, b])), ...all];
};

describe('the same press does the same thing every time', () => {
  for (const kit of KITS) for (const w of ['rifle', 'hatchet'] as const) it(`${w === 'rifle' ? kit.gun : kit.blade}: every upgrade, stacked, under each form, and all together`, () => {
    for (const set of sets(w)) {
      const [first, ...rest] = presses(kit, w, set);
      for (const next of rest) expect(next, set.join('+')).toEqual(first);
    }
  }, 60000);
  it('goes where it is pointed, however suddenly the aim turns', () => {
    for (const kit of KITS) for (const owned of [[], ['headlong']] as UpgradeId[][]) for (const to of [0.5, 1.6, 3, -2.4]) {
      Arsenal.first = kit;
      const g = new Game(5), p = g.player;
      Arsenal.first = KITS[0];
      g.rest = 99;
      g.arena.setBlocks([]);
      Object.assign(p, { x: 800, y: 500, a: 0 });
      g.weapon = 'hatchet';
      for (const id of owned) g.arsenal.add(id);
      for (let i = 0; i < 60; i++) g.update(STEP, { ...idle(), ax: Math.cos(to), ay: Math.sin(to), aim: 1, fire: i < 6 });
      expect(g.arsenal.tally.swings).toBe(1);
      expect(Math.cos(Math.atan2(p.y - 500, p.x - 800) - to), `${kit.blade} ${owned} ${to}`).toBeGreaterThan(0.998);
    }
  });
  it('leaves nothing out but the two extras', () => { expect([...sets('rifle'), ...sets('hatchet')].flat().filter((id, i, a) => a.indexOf(id) === i).length).toBe(24 + FUSIONS.length + TROPHIES.length - EXTRA.length); });
});
