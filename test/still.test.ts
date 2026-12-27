import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/math';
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
