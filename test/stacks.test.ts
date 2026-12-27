import { describe, expect, it } from 'vitest';
import { Game, idle } from '../src/game/game';
import { ALL, UPGRADES, upgradesFor, type UpgradeId } from '../src/game/upgrades';
import { range, strength, wade } from './range';

const STEP = 1 / 60;
const times = (id: UpgradeId, n: number) => Array.from({ length: n }, () => id);
/** What the first swing after a kill does. */
const afterKill = (o: UpgradeId[]) => {
  const g = new Game(5);
  while (!g.foes.length) g.update(STEP, idle());
  const f = g.foes[0];
  for (const id of o) g.arsenal.add(id);
  g.toSpawn = 0;
  g.weapon = 'hatchet';
  Object.assign(f, { kind: 'shambler', x: g.player.x + 40, y: g.player.y, hp: 1e5, stagger: 9 });
  g.arsenal.killed({} as never, true);
  // A heavy blade takes a moment to come down.
  for (let i = 0; i < 40 && f.hp === 1e5; i++) g.update(STEP, { ...idle(), ax: 1, aim: 1, fire: i === 0 });
  return 1e5 - f.hp;
};
/** What bodies bursting does to the ones around them. */
const burst = (o: UpgradeId[]) => [11, 12, 13].reduce((n, seed) => n + shards(o, seed), 0);
const shards = (o: UpgradeId[], seed: number) => {
  const g = new Game(seed);
  while (!g.foes.length) g.update(STEP, idle());
  const base = g.foes[0], p = g.player;
  g.toSpawn = 0;
  g.arena.setBlocks([]);
  for (const id of o) g.arsenal.add(id);
  const ring = Array.from({ length: 12 }, (_, i) => ({ ...base, kind: 'shambler' as const, hp: 1e5, stagger: 1e9, x: p.x + 200 + Math.cos(i * 0.52) * 60, y: p.y + Math.sin(i * 0.52) * 60 }));
  for (let i = 0; i < 10; i++) {
    g.foes = [...ring];
    g.arsenal.killed({ x: p.x + 200, y: p.y } as never, false);
    g.update(STEP, idle());
    ring.forEach((f, k) => Object.assign(f, { x: p.x + 200 + Math.cos(k * 0.52) * 60, y: p.y + Math.sin(k * 0.52) * 60, vx: 0, vy: 0 }));
  }
  return ring.reduce((n, f) => n + 1e5 - f.hp, 0);
};
/** Shots fired in ten seconds. */
const shotsFired = (o: UpgradeId[]) => {
  const g = new Game(5);
  for (const id of o) g.arsenal.add(id);
  g.rest = 99;
  for (let i = 0; i < 600; i++) { g.arsenal.ammo = 8; g.update(STEP, { ...idle(), ax: 1, aim: 1, fire: true }); }
  return g.arsenal.tally.shots;
};
/** Rifle damage to a scattered crowd, none of it exactly where the player aims. */
const wideOfAim = (o: UpgradeId[]) => {
  const g = new Game(5);
  while (!g.foes.length) g.update(STEP, idle());
  const base = g.foes[0], p = g.player, at = [[150, 62], [210, -80], [260, 100], [300, -40]];
  const crowd = at.map(() => ({ ...base, kind: 'shambler' as const, hp: 1e6, stagger: 1e9 }));
  g.toSpawn = 0;
  g.foes = [...crowd];
  g.arena.setBlocks([]);
  for (const id of o) g.arsenal.add(id);
  for (let i = 0; i < 1200; i++) {
    g.arsenal.ammo = 8;
    crowd.forEach((f, k) => Object.assign(f, { x: p.x + at[k][0], y: p.y + at[k][1], vx: 0, vy: 0 }));
    g.update(STEP, { ...idle(), ax: 1, ay: Math.sin(i * 0.013) * 0.4, aim: 1, fire: true });
  }
  return crowd.reduce((n, f) => n + 1e6 - f.hp, 0);
};
const measure: Partial<Record<UpgradeId, (o: UpgradeId[]) => number>> = { redHarvest: afterKill, boneShrapnel: burst, greasedBolt: shotsFired, homingSpores: wideOfAim, rootRot: wade };

describe('stacking', () => {
  it.each(ALL)('%s: every one of six stacks makes it stronger', (id) => {
    const m = measure[id] ?? strength, at = [1, 2, 3, 4, 5, 6].map((n) => m(times(id, n)));
    const flat = at.slice(1).map((v, i) => v / at[i]).map((r, i) => r < 1.02 ? `${i + 1} to ${i + 2}: x${r.toFixed(2)}` : '').filter(Boolean);
    expect({ flat, at: at.map(Math.round) }).toEqual({ flat: [], at: at.map(Math.round) });
  }, 30000);
});

describe('what a stack does is always stated', () => {
  it.each(ALL)('%s: each stack reads differently from the last', (id) => {
    const lines = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => UPGRADES[id].level(n));
    expect(new Set(lines).size).toBe(8);
    expect(lines.join()).not.toMatch(/NaN|undefined|1 extra shots|-\d/);
  });
});

describe('a complete weapon', () => {
  for (const weapon of ['rifle', 'hatchet'] as const) {
    const set = upgradesFor(weapon), forms = set.filter((id) => UPGRADES[id].layer === 'form');
    // Whichever form was bought last leads, so both orders are checked.
    for (const lead of forms) {
      const all = [...set.filter((id) => id !== lead), lead];
      it.each(set)(`${weapon} led by ${lead}: %s still does its part among all twelve`, (id) => {
        const without = all.filter((o) => o !== id);
        expect(range(all).mark).not.toBe(range(without).mark);
        expect(strength(all)).toBeGreaterThan(strength(without) * 0.93);
      });
    }
  }
});
