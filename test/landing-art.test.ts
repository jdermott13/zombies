import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/math';
import { Reject, attempt, type Draft } from '../src/map/generate';
import { drawn } from '../src/game/scenery';
import { landing } from '../src/maps/landing';

/** Maps as they come out of the generator, flipped every way it flips them. */
const drafts: Draft[] = [];
for (let seed = 1; seed < 400 && drafts.length < 16; seed++) try { drafts.push(attempt(landing, new Rng(seed * 101))); } catch (e) { if (!(e instanceof Reject)) throw e; }
const ahead = (o: { x: number; y: number; a?: number }, turn: number, to: { x: number; y: number }) => Math.cos((o.a ?? 0) + turn) * (o.x - to.x) + Math.sin((o.a ?? 0) + turn) * (o.y - to.y);

describe('the landing\'s art', () => {
  it('has a drawing for every material', () => {
    for (const { map, uppers } of drafts) for (const o of [...map.blocks, ...uppers.flatMap((u) => u.blocks)]) if (o.look) expect(drawn(o.look), o.look).toBe(true);
  });
  it('keeps the outside of the barge outside, whichever way the map is flipped', () => {
    const ways = new Set<string>();
    for (const { map, sites } of drafts) {
      const barge = sites.find((s) => s.id === 'barge')!, near = (o: { x: number; y: number }) => Math.hypot(o.x - barge.x, o.y - barge.y) < 640;
      const sides = map.blocks.filter((b) => b.kind === 'bulwark' && near(b)), ends = map.decor.filter((d) => (d.kind === 'hullBow' || d.kind === 'hullStern') && near(d));
      expect(sides.length).toBeGreaterThan(2); expect(ends.length).toBe(2);
      for (const b of sides) expect(ahead(b, -Math.PI / 2, barge)).toBeGreaterThan(80);
      for (const d of ends) expect(ahead(d, 0, barge)).toBeGreaterThan(200);
      const river = map.road![0].y < map.h / 2 ? 'up' : 'down', bow = ends.find((d) => d.kind === 'hullBow')!;
      ways.add(`${river} ${bow.x > barge.x ? 'right' : 'left'}`);
    }
    expect(ways.size).toBe(4);
  });
});
