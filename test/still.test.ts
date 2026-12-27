import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/math';
import { Game } from '../src/game/game';
import { grant } from '../src/game/unlocks';
import { generate } from '../src/map/generate';
import { camp } from '../src/maps/camp';

describe('the still on the map', () => {
  it.each([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])('seed %i: stands once, away from the other stations, with room to walk past', (seed) => {
    const { map, arena } = generate(camp, new Rng(seed)), all = map.stations.filter((s) => s.id === 'still');
    expect(all.length).toBe(1);
    const [s] = all;
    for (const o of map.stations) if (o !== s) expect(Math.hypot(o.x - s.x, o.y - s.y)).toBeGreaterThan(170);
    // Its front is where the player stands to use it. Someone about 50 px wide has to fit there.
    const front = [-1, 1].map((k) => { const p = { x: s.x - Math.sin(s.a ?? 0) * 55 * k, y: s.y + Math.cos(s.a ?? 0) * 55 * k }, q = { ...p }; arena.push(q, 25); return Math.hypot(p.x - q.x, p.y - q.y); });
    expect(Math.min(...front)).toBeLessThan(1);
    const block = map.blocks.find((b) => b.kind === 'still')!;
    expect(block.low).toBe(true);
  }, 20000);
});

describe('when the still lights', () => {
  const still = { mx: 0, my: 0, move: 0, ax: 0, ay: 0, aim: 0, fire: false, swap: false, dodge: false };
  /** Runs on until a round begins, with nobody left to fight in between. */
  const until = (g: Game, round: number) => { for (let i = 0; i < 60 * 600 && g.round < round; i++) { g.foes = []; g.player.hp = 4; g.update(1 / 60, still); } };
  it('lights as round five begins, even in a run that earns nothing', () => {
    grant();
    const g = new Game(3);
    until(g, 4);
    expect([g.round, g.shop.lit]).toEqual([4, false]);
    until(g, 5);
    expect([g.round, g.shop.lit]).toEqual([5, true]);
  });
  it('lights in a run that starts at round five or later', () => {
    grant();
    const five = new Game(3, 5);
    expect(five.shop.lit).toBe(false);
    until(five, 5);
    expect(five.shop.lit).toBe(true);
    expect(new Game(3, 10).shop.lit).toBe(true);
  });
  it('is lit from the start once earned', () => {
    grant('still');
    expect(new Game(3).shop.lit).toBe(true);
    grant();
  });
});
