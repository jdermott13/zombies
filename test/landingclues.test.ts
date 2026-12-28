import { afterEach, describe, expect, it } from 'vitest';
import { Rng } from '../src/core/math';
import { Clues, desk, freshStory, remember, type Find } from '../src/game/clues';
import { Game } from '../src/game/game';
import { bankside, river } from '../src/game/landing';
import { generate } from '../src/map/generate';
import { blockDistance, type WorldMap } from '../src/map/world';
import { landing } from '../src/maps/landing';

const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];
const maps = new Map<number, WorldMap>();
const make = (seed: number) => { if (!maps.has(seed)) maps.set(seed, generate(landing, new Rng(seed)).map); return structuredClone(maps.get(seed)!); };
const run = (seed: number) => new Game(seed, 1, () => make(seed));
const clues = (g: Game) => g.parts.find((q): q is Clues => q instanceof Clues)!;
afterEach(() => { desk.story = freshStory(); desk.look = () => {}; });

describe('things about the landing', () => {
  it('every map has all of them, on clear ground and apart from each other', () => {
    for (const seed of SEEDS) {
      const g = run(seed), c = clues(g), looks = c.things.flatMap((t) => t.look ?? []);
      for (const id of ['pairs', 'docket', 'marks', 'cloth', 'chart'] as const) expect(looks, `${id}, seed ${seed}`).toContain(id);
      expect(looks.filter((id) => id.startsWith('bill')).length, `seed ${seed}`).toBe(2);
      expect(c.things.some((t) => t.art === 'plate3')).toBe(true);
      expect(c.things.filter((t) => t.art === 'cross').length).toBeGreaterThan(6);
      expect(c.things.filter((t) => t.art.startsWith('row')).length).toBeGreaterThan(8);
      for (const t of c.things) if (['sheet', 'paper1'].includes(t.art)) {
        expect(g.arena.field('walk', t.x, t.y)).toBeGreaterThan(8);
        for (const b of g.arena.blocks) expect(blockDistance(b, t.x, t.y)).toBeGreaterThan(8);
      }
      const finds = c.things.filter((t) => t.look).map((t) => t.at ?? t);
      finds.forEach((p, i) => finds.slice(i + 1).forEach((q) => expect(Math.hypot(p.x - q.x, p.y - q.y), 'finds too close').toBeGreaterThan(92)));
    }
  }, 60000);
  it('are offered to someone standing beside them, but not through high water', () => {
    for (const seed of SEEDS) {
      const g = run(seed), c = clues(g), seen: Find[] = [];
      desk.look = (id) => seen.push(id);
      for (const t of c.things) if (t.look) {
        const at = { ...(t.at ?? { x: t.x, y: t.y }) };
        Object.assign(g.player, at);
        for (let i = 0; i < 12; i++) g.arena.push(g.player, 12);
        expect(c.use()?.label, `${t.look} on seed ${seed}`).toBe('Look closer');
        c.use()!.act();
        expect(seen.pop()).toBe(t.look);
        g.arena.setTide(1);
        if (t.z < 4 && g.arena.field('wet', t.x, t.y) > 0.3) expect(c.use()).toBeUndefined();
        g.arena.setTide(0);
      }
    }
  }, 60000);
  it('offers what has not been found before what has, and remembers the last end', () => {
    const g = run(2), s = g.arena.map.places.find((q) => q.id === 'warehouse')!, up = g.arena.map.over!.floors.find((f) => f.id === 'warehouse')!;
    // From upstairs it is the place underneath that counts.
    Object.assign(g.player, { x: s.x + 30 + up.dx, y: s.y + 40 + up.dy });
    remember(desk.story, g);
    expect(desk.story.last).toMatchObject({ place: 'warehouse', x: 30, y: 40 });
    desk.story.found = ['bill0', 'bill2'];
    for (const seed of SEEDS.slice(0, 4)) {
      const next = run(seed), at = next.arena.map.places.find((q) => q.id === 'warehouse')!, c = clues(next), t = c.things.find((q) => q.art === 'sleeper');
      expect(c.things.some((q) => q.look === 'bill1')).toBe(true);
      expect(t && Math.hypot(t.x - at.x, t.y - at.y), `seed ${seed}`).toBeLessThan(at.rx + 300);
    }
  }, 60000);
  it('what is heard now and then stays on the far side', () => {
    for (const seed of SEEDS.slice(0, 4)) {
      const g = run(seed), { y, out } = river(g), h = g.arena.map.over!.y;
      Object.assign(g.player, { x: 2500, y: y - out * 500 });
      for (let i = 0; i < 20; i++) { const f = { x: 0, y: 0, vy: 5 }; expect(bankside(g, f)).toBe(true); expect(f.y < 0 || f.y > h).toBe(true); expect(f.vy).toBe(0); }
      const f = { x: 0, y: 0, vy: 5 };
      expect(bankside(g, f, { x: 4000, y: 100 })).toBe(true); expect(f.x).toBeGreaterThan(2700);
      Object.assign(g.player, { y: h - y });
      expect(bankside(g, f)).toBe(false);
    }
  }, 30000);
});
