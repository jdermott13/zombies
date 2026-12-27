import { afterEach, describe, expect, it } from 'vitest';
import { Rng } from '../src/core/math';
import { After } from '../src/game/after';
import { SHEETS, desk, freshStory } from '../src/game/clues';
import { Game, idle } from '../src/game/game';
import { generate } from '../src/map/generate';
import { blockDistance } from '../src/map/world';
import { camp } from '../src/maps/camp';

const known = desk.known, reach = desk.reach;
afterEach(() => { desk.story = freshStory(); desk.known = known; desk.reach = reach; });
const step = (g: Game, seconds: number, set = {}) => { for (let i = 0; i < seconds * 60; i++) { g.events.length = 0; g.player.safe = 9; g.update(1 / 60, { ...idle(), ...set }); } };
/** A run where everything is as it should be, unless `but` changes something. */
function begin(seed: number, but: (g: Game) => void = () => {}) {
  desk.story.found = [...SHEETS];
  const g = new Game(seed, 5, (rng) => generate(camp, rng).map), part = g.parts.find((q): q is After => q instanceof After)!, p = g.player, tree = part.tree!;
  step(g, 2.1);
  g.toSpawn = 0; g.foes.length = 0; g.rest = 0.5;
  g.round = 5; g.lit = false; g.weapon = 'hatchet';
  const a = [...Array(24).keys()].map((i) => i * Math.PI / 12).find((q) => { const at = { x: tree.x + Math.cos(q) * (tree.r + 26), y: tree.y + Math.sin(q) * (tree.r + 26) }; const was = { ...at }; g.arena.push(at, 12); return Math.hypot(at.x - was.x, at.y - was.y) < 4; })!;
  Object.assign(p, { x: tree.x + Math.cos(a) * (tree.r + 26), y: tree.y + Math.sin(a) * (tree.r + 26), a: a + Math.PI });
  g.rest = 1e9;
  but(g);
  step(g, 3);
  const strike = () => step(g, 0.5, { aim: 1, ax: Math.cos(a + Math.PI), ay: Math.sin(a + Math.PI), fire: true });
  return { g, part, p, strike };
}
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];

describe('what follows', () => {
  it('goes from the first step to the last on every layout', () => {
    const shapes = new Set<string>();
    for (const seed of SEEDS) {
      const { g, part, p, strike } = begin(seed), reached: string[] = [], door = part.door!, shut = { x: door.x, y: door.y, a: door.a ?? 0 };
      desk.reach = (map) => reached.push(map);
      expect(part.weep, `seed ${seed}`).toBe(1);
      strike();
      expect(part.stage, `seed ${seed}`).toBe(1);
      expect(part.full).toBe(true);
      expect(part.beds.length).toBe(7);
      const home = part.beds.reduce((q, b) => ({ x: q.x + b.x / 7, y: q.y + b.y / 7 }), { x: 0, y: 0 });
      shapes.add([Math.round(Math.hypot(home.x - shut.x, home.y - shut.y))].join());
      // Shut until it is over.
      const out = Math.sign(-Math.sin(shut.a) * (home.x - shut.x) + Math.cos(shut.a) * (home.y - shut.y)), side = (d: number) => ({ x: shut.x - Math.sin(shut.a) * out * d, y: shut.y + Math.cos(shut.a) * out * d });
      Object.assign(p, side(-24));
      expect(part.use()?.blocked).toBe(true);
      g.arena.flood(p.x, p.y);
      expect(g.arena.reachable(side(50).x, side(50).y)).toBe(false);
      g.rest = 0.01; step(g, 0.1);
      expect(part.stage).toBe(2);
      g.toSpawn = 0; g.foes.length = 0; step(g, 0.1); g.rest = 1e9;
      expect(part.stage).toBe(3);
      const use = part.use()!;
      expect(use.blocked).toBeFalsy();
      use.act();
      step(g, 2);
      // The leaf rests clear of the way in and of the beds, and everything can follow the player through.
      expect(blockDistance(door, shut.x, shut.y)).toBeGreaterThan(22);
      for (const b of part.beds) { expect(blockDistance(b, door.x, door.y), `seed ${seed}`).toBeGreaterThan(4); }
      const mx = side(1).x - shut.x, my = side(1).y - shut.y;
      step(g, 0.8, { mx, my, move: 1 });
      expect(part.stage, `seed ${seed} walks in`).toBe(5);
      expect(reached).toEqual(['camp']);
      g.arena.flood(p.x, p.y);
      expect(g.arena.reachable(side(-60).x, side(-60).y)).toBe(true);
    }
    expect(shapes.size).toBeGreaterThanOrEqual(3);
  }, 90000);
  it('needs everything to be right', () => {
    const wrong: Record<string, (g: Game) => void> = {
      light: (g) => { g.lit = true; }, round: (g) => { g.round = 6; }, blade: (g) => { g.arsenal.add('longHaft' as never); },
      weapon: (g) => { g.weapon = 'rifle'; }, kit: (g) => { g.arsenal.equip({ gun: 'rifle', blade: 'fellingAxe' }); g.weapon = 'hatchet'; }, found: () => { desk.known = () => ['survey0', 'survey1']; },
    };
    for (const [why, but] of Object.entries(wrong)) { const { part, strike } = begin(2, but); strike(); expect(part.stage, why).toBe(0); desk.known = known; }
    const { part, strike } = begin(2, (g) => { g.arsenal.add('hotLoads'); });
    strike();
    expect(part.stage).toBe(1);
  }, 60000);
  it('leaves other maps alone', () => { const g = new Game(1); step(g, 1); expect(g.parts.find((q): q is After => q instanceof After)!.use()).toBeUndefined(); });
});
