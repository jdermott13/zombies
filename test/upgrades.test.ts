import { describe, expect, it } from 'vitest';
import { Arsenal } from '../src/game/arsenal';
import { Game, MAX_HP, idle } from '../src/game/game';
import { ALL, BLADE_LIMIT, upgradesFor, type UpgradeId, type WeaponId } from '../src/game/upgrades';
import { range, strength, wade } from './range';

const STEP = 1 / 60;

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
  it('fire from both weapons adds up', () => {
    expect(strength(['pitchRounds', 'sparkingSteel'])).toBeGreaterThan(1.05 * Math.max(strength(['pitchRounds']), strength(['sparkingSteel'])));
  });
});

/** Holds the trigger on a pinned crowd and returns what the weapon counted itself doing. */
function hold(owned: UpgradeId[], weapon: WeaponId, seconds = 2.5, spots = [[40, 0], [46, 22], [52, -20], [80, 6], [-40, 10]]) {
  const g = new Game(5), p = g.player;
  while (!g.foes.length) g.update(STEP, idle());
  const base = g.foes[0], crowd = spots.map(([x, y]) => ({ ...base, kind: 'shambler' as const, x: p.x + x, y: p.y + y, hp: 1e6, stagger: 1e9 }));
  g.toSpawn = 0;
  g.foes = [...crowd];
  g.arena.setBlocks([]);
  g.weapon = weapon;
  for (const id of owned) g.arsenal.add(id);
  for (let i = 0; i < seconds * 60; i++) {
    g.arsenal.ammo = 8;
    p.hp = MAX_HP;
    p.x = 800; p.y = 500;
    crowd.forEach((f, k) => Object.assign(f, { x: 800 + spots[k][0], y: 500 + spots[k][1], vx: 0, vy: 0 }));
    g.update(STEP, { ...idle(), ax: 1, aim: 1, fire: true });
    g.events.length = 0;
  }
  return { g, crowd, tally: g.arsenal.tally, blade: g.arsenal.blade, gun: g.arsenal.gun };
}
const triples = (w: WeaponId) => upgradesFor(w).flatMap((a, i, all) => all.slice(i + 1).flatMap((b, j) => all.slice(i + j + 2).map((c) => [a, b, c])));

describe('behaviour stays the same whatever else is owned', () => {
  it('hatchet: every mix of three keeps its form, turns, echoes, spray and hook on every swing', () => {
    for (const set of triples('hatchet')) {
      const { g, tally: t, blade } = hold(set, 'hatchet', Arsenal.first.blade === 'hatchet' ? 2.5 : 6), name = set.join('+');
      expect(t.swings, name).toBeGreaterThan(2);
      expect(t.rushes, `${name}: every swing hurls you`).toBe(blade.form === 'rush' ? t.rushes : 0);
      if (blade.form === 'rush') expect(Math.abs(t.rushes - t.swings), `${name}: dashes`).toBe(0);
      expect(t.rounds, `${name}: full turns`).toBe(blade.turn ? t.swings : 0);
      // The last swing's repeats may still be on their way.
      expect(t.swings * blade.echo - t.echoes, `${name}: echoes`).toBeGreaterThanOrEqual(0);
      expect(t.swings * blade.echo - t.echoes, `${name}: echoes`).toBeLessThanOrEqual(2 * blade.echo);
      expect(t.sprays, `${name}: spray on every touch`).toBe(blade.spray ? t.touches : 0);
      expect(t.pulls > 0, `${name}: hook`).toBe(blade.hook > 0);
    }
  }, 30000);
  it('rifle: every mix of three fires every barrel and every tooth on every shot', () => {
    for (const set of triples('rifle')) {
      const { tally: t, gun } = hold(set, 'rifle'), name = set.join('+');
      expect(t.shots, name).toBeGreaterThan(2);
      expect(t.main, `${name}: barrels`).toBe(t.shots * gun.pellets);
      expect(t.teeth, `${name}: teeth`).toBe((gun.form === 'lamp' ? Math.ceil(t.shots / 5) : t.shots) * gun.teeth);
      expect(t.splashes > 0, `${name}: pitch`).toBe(gun.pitch > 0);
    }
  }, 30000);
  it('no hatchet build ever hurts something it could not have touched', () => {
    const builds = [...triples('hatchet'), ...upgradesFor('hatchet').map((id) => [id, id, id, id, id]), [...ALL, ...ALL, ...ALL]];
    for (const set of builds) {
      const { crowd } = hold(set, 'hatchet', 1.5, [[BLADE_LIMIT, 0]]);
      expect(crowd[0].hp, set.join('+')).toBe(1e6);
    }
  }, 30000);
});

describe('every upgrade is worth having alone', () => {
  const afterKill = (o: UpgradeId[]) => {
    const g = new Game(5);
    while (!g.foes.length) g.update(STEP, idle());
    const f = g.foes[0];
    for (const id of o) g.arsenal.add(id);
    g.toSpawn = 0;
    g.weapon = 'hatchet';
    Object.assign(f, { kind: 'shambler', x: g.player.x + 40, y: g.player.y, hp: 1e5, stagger: 9 });
    g.arsenal.killed({} as never, true);
    for (let i = 0; i < 40 && f.hp === 1e5; i++) g.update(STEP, { ...idle(), ax: 1, aim: 1, fire: i === 0 });
    return 1e5 - f.hp;
  };
  /** What each one is for, measured with nothing else owned. */
  const gain: Partial<Record<UpgradeId, () => [number, number]>> = {
    // These change something other than raw damage against a crowd that never dies.
    homingSpores: () => { const off = [[150, 62]]; const hurt = (o: UpgradeId[]) => 1e6 - hold(o, 'rifle', 3, off).crowd[0].hp; return [hurt(['homingSpores']), hurt([])]; },
    // Against the plain gun at its best: every shot to the head. Luck plays no part.
    arcLamp: () => { const hurt = (o: UpgradeId[]) => 1e6 - hold(o, 'rifle', 6, [[150, 0]]).crowd[0].hp; return [hurt(['arcLamp']), hurt([]) * 1.1]; },
    boneShrapnel: () => [range(['boneShrapnel']).dealt, range([]).dealt],
    hook: () => [hold(['hook'], 'hatchet').tally.pulls, 0],
    butcher: () => { const limbs = (o: UpgradeId[]) => [1, 2, 3, 4, 5, 6].reduce((n, s) => n + severed(o, s), 0); return [limbs(['butcher']), limbs([])]; },
    rootRot: () => [wade(['rootRot']), wade([])],
    redHarvest: () => [afterKill(['redHarvest']), afterKill([])],
  };
  const severed = (o: UpgradeId[], seed: number) => { const g = new Game(seed); for (const id of o) g.arsenal.add(id); let n = 0; while (!g.foes.length) g.update(STEP, idle()); const base = g.foes[0]; for (let i = 0; i < 40; i++) { const f = { ...base, arms: [true, true] as [boolean, boolean] }; g.foes = [f]; g.toSpawn = 0; g.weapon = 'hatchet'; Object.assign(f, { x: g.player.x + 40, y: g.player.y, hp: 1e5, stagger: 9 }); g.arsenal.cool = 0; g.events.length = 0; for (let j = 0; j < 40 && f.hp === 1e5; j++) g.update(STEP, { ...idle(), ax: 1, aim: 1, fire: j === 0 }); n += g.events.filter((e) => e.t === 'sever').length; g.foes = []; } return n; };
  it.each(ALL)('%s', (id) => {
    const [with_, without] = gain[id]?.() ?? [strength([id]), strength([])];
    expect(with_).toBeGreaterThan(without * 1.03);
  });
});
