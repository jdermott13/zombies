import { describe, expect, it } from 'vitest';
import { Game, idle } from '../src/game/game';
import { upgradesFor, type UpgradeId } from '../src/game/upgrades';
import { BUILDS, backer, gunner, human, lasts, masher, reader, survey } from './survive';

const STEP = 1 / 60;
const { allTwice, ...once } = BUILDS;

describe('no set of hatchet upgrades makes the player untouchable', () => {
  // Before the rework, all twelve gave 0 to 1 hits a minute here, whatever the player did.
  it.each(Object.entries(once))('%s: ignoring every warning is punished, and reading them pays off', (_, build) => {
    expect(survey(build, masher, 15).hits).toBeGreaterThan(5);
    expect(survey(build, reader, 15).hits).toBeLessThan(2);
    const careless = [lasts(build, masher, 15), lasts(build, backer, 15)], careful = lasts(build, reader, 15);
    for (const c of careless) { expect(c.died).toBe(6); expect(careful.time).toBeGreaterThan(c.time * 1.7); }
  }, 120000);
  it.each(Object.entries(once))('%s: someone who misses some warnings gets much further with it than without', (_, build) => {
    // Lives differ a lot from one crowd to the next, so it takes many of them to compare.
    const crowds = Array.from({ length: 18 }, (_, i) => i + 1);
    expect(lasts(build, human, 15, crowds).time).toBeGreaterThan(lasts([], human, 15, crowds).time * 2.5);
  }, 120000);
  it.each(Object.entries({ allTwice }))('%s: even with two of everything, carelessness kills in the end', (_, build) => {
    for (const player of [masher, backer]) {
      expect(survey(build, player, 15).hits).toBeGreaterThan(1);
      expect(lasts(build, player, 15, [1, 2, 3], 1200).died).toBe(3);
    }
    expect(lasts(build, reader, 15, [1, 2, 3], 300).died).toBe(0);
  }, 240000);
});

describe('a gun that roars and stabs with every round', () => {
  it.each<[string, UpgradeId[]]>([['twice', ['pikemansArm', 'pikemansArm', 'bearsLungs', 'bearsLungs']], ['fused', ['fullChest', 'fullChest']], ['bitten and lit', ['nightFeeders', 'nightFeeders', 'fullChest', 'fullChest']], ['fused and quick', ['fullChest', 'fullChest', 'greasedBolt', 'greasedBolt']]])('%s: still can\'t hold a crowd off for good', (_, build) => {
    const r = lasts(build, gunner, 15, [1, 2, 3, 4, 5, 6], 900);
    expect(r.died).toBe(6);
    expect(r.time).toBeLessThan(300);
  }, 120000);
});

describe('what upgrades may not do', () => {
  /** Walks straight ahead on open ground with the trigger held. */
  const run = (owned: UpgradeId[]) => {
    const g = new Game(5);
    for (const id of owned) g.arsenal.add(id);
    g.weapon = 'hatchet';
    g.rest = 99;
    g.arena.setBlocks([]);
    g.player.x = 200;
    for (let i = 0; i < 300; i++) g.update(STEP, { ...idle(), mx: 1, move: 1, ax: 1, aim: 1, fire: true });
    return { pace: (g.player.x - 200) / 5, swings: g.arsenal.tally.swings };
  };
  it.each([...upgradesFor('hatchet').map((id): [string, UpgradeId[]] => [id, [id, id, id]]), ...Object.entries(BUILDS)])('%s: no quicker swings, and little faster than walking', (_, build) => {
    const r = run(build);
    expect(r.swings).toBeLessThanOrEqual(run([]).swings + 1);
    expect(r.pace).toBeLessThan(185);
  });
  it('only the swing itself staggers, not the cuts an upgrade adds', () => {
    const g = new Game(5);
    while (!g.foes.length) g.update(STEP, idle());
    const f = g.foes[0], hit = { n: 0.5, a: 0, zone: 'body' as const, side: 0, blade: true };
    f.stagger = 0;
    f.windup = 0.3;
    g.damage(f, { ...hit, light: true });
    expect([f.stagger, f.windup]).toEqual([0, 0.3]);
    f.windup = 0;
    g.damage(f, hit);
    expect(f.stagger).toBeGreaterThan(0.2);
  });
});
