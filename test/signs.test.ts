import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/math';
import { Arena } from '../src/map/arena';
import { generate } from '../src/map/generate';
import { signs, ways } from '../src/map/signs';
import { blockDistance, type Pt } from '../src/map/world';
import { camp } from '../src/maps/camp';
import { landing } from '../src/maps/landing';

const far = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);
const made = [...[1, 2, 3, 4].map((n) => [camp, n] as const), ...[2, 5].map((n) => [landing, n] as const)];
describe('the workbench and the grindstone', () => {
  it.each(made.map(([pack, n]) => ({ pack, n, name: pack.name })))('$name $n: one is a single 500 toll away, the other no more than 1,250 in all, and boards lead to both', ({ pack, n }) => {
    const { map } = generate(pack, new Rng(n)), arena = new Arena(map), two = ['bench', 'grindstone'].map((id) => map.stations.find((s) => s.id === id)!), found = ways(map, arena, two);
    const tolls = found.map((way) => { const paid = new Set(way.flatMap((p) => p.gate ? [p.gate] : [])); return [...paid].reduce((sum, g) => sum + g.price, 0); });
    expect(Math.min(...tolls)).toBe(500);
    expect(Math.max(...tolls)).toBeLessThanOrEqual(1250);
    const boards = map.decor.filter((d) => d.kind === 'signBench' || d.kind === 'signWheel');
    two.forEach((s, k) => {
      const own = boards.filter((d) => d.kind === (s.id === 'bench' ? 'signBench' : 'signWheel')), way = found[k];
      // One early on, and one in sight of every toll.
      expect(own.some((d) => far(d, map.start) < 520), 'near the start').toBe(true);
      for (const g of new Set(way.flatMap((p) => p.gate ? [p.gate] : []))) expect(own.some((d) => far(d, g) < 330), 'by a blockage').toBe(true);
      // Each points along the way from where it stands.
      for (const d of own) {
        const i = way.reduce((b, p, j) => far(p, d) < far(way[b], d) ? j : b, 0), on = way[Math.min(way.length - 1, i + 6)];
        expect(Math.cos(d.a) * (on.x - way[i].x) + Math.sin(d.a) * (on.y - way[i].y)).toBeGreaterThan(0);
        expect(map.blocks.every((b) => blockDistance(b, d.x, d.y) > 15)).toBe(true);
      }
    });
  }, 30000);
  it('puts the same boards up for the same map', () => {
    const [a, b] = [0, 1].map(() => generate(camp, new Rng(5)).map.decor.filter((d) => d.kind.startsWith('sign')));
    expect(a).toEqual(b);
    expect(signs).toBeTypeOf('function');
  }, 30000);
});
