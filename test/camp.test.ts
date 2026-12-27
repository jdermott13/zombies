import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/math';
import { Game, idle, type Commands } from '../src/game/game';
import { INFECTED } from '../src/game/infected';
import { audit } from '../src/map/audit';
import { generate, type Draft } from '../src/map/generate';
import { FIELD, blockDistance } from '../src/map/world';
import { camp } from '../src/maps/camp';
import { drawn, overhead } from '../src/game/scenery';

const STEP = 1 / 60;
const made = new Map<number, Draft>();
const make = (seed: number) => { if (!made.has(seed)) made.set(seed, generate(camp, new Rng(seed))); return made.get(seed)!; };
/** A run on the camp. The checks need a fresh map each time, because clearing a blockage changes it. */
const run = (seed: number, round = 1) => new Game(seed, round, (rng) => generate(camp, rng).map);
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];

describe('camp maps', () => {
  it.each(SEEDS)('seed %i passes every check', (seed) => { expect(audit(make(seed))).toEqual([]); }, 20000);
  it.each(SEEDS)('water looks the way it behaves: seed %i', (seed) => {
    const { map } = make(seed), t = map.terrain!, water = { swift: 0, crossable: 0, shallow: 0, blocked: 0 };
    for (let i = 0; i < t.wet.length; i++) {
      const look = t.pixels[i * 4 + 1] / 255;
      if (look > 0.75) { water.swift++; if (t.walk[i] > 0 || t.hard[i] > 0) water.crossable++; }
      // Away from the very edge, anything drawn as shallow has to be water you can wade.
      else if (look > 0.3) { water.shallow++; if (t.walk[i] < 0) water.blocked++; }
    }
    expect(water.swift).toBeGreaterThan(300);
    expect(water.shallow).toBeGreaterThan(1000);
    expect(water.crossable).toBe(0);
    expect(water.blocked / water.shallow).toBeLessThan(0.01);
  });
  it('every floor can be walked on, right to the middle of the largest room', () => {
    for (const seed of SEEDS) { const { map, arena } = make(seed); for (const f of map.paint) if (f.boards) expect(arena.field('walk', f.x, f.y), `seed ${seed} at ${f.x | 0},${f.y | 0}`).toBeGreaterThan(0); }
  });
  it.each(SEEDS)('nothing stops you that you can\'t see: seed %i', (seed) => {
    const { map, arena } = make(seed), t = map.terrain!, { cols } = t, at = (i: number) => ({ x: (i % cols + 0.5) * FIELD, y: (Math.floor(i / cols) + 0.5) * FIELD });
    const near = (o: { x: number; y: number }, p: { x: number; y: number }, d: number) => Math.abs(o.x - p.x) < d && Math.abs(o.y - p.y) < d;
    // Everywhere the player can get to once every blockage is cleared.
    const stood = new Uint8Array(t.walk.length), queue = [Math.floor(map.start.y / FIELD) * cols + Math.floor(map.start.x / FIELD)], solid = map.blocks.filter((b) => !b.gate);
    stood[queue[0]] = 1;
    for (const c of queue) for (const o of [c - 1, c + 1, c - cols, c + cols]) {
      if (stood[o] || t.walk[o] < 12 || solid.some((b) => near(b, at(o), 210) && blockDistance(b, at(o).x, at(o).y) < 12)) continue;
      stood[o] = 1; queue.push(o);
    }
    const clues = map.decor.filter((d) => ['bush', 'bank', 'crag'].includes(d.kind)), missing: string[] = [];
    for (let i = 0; i < t.walk.length; i++) if (t.walk[i] < -4 && t.walk[i] > -14) {
      let reached = false;
      for (let j = -3; j <= 3; j++) for (let k = -3; k <= 3; k++) reached ||= stood[i + j * cols + k] === 1;
      if (!reached) continue;
      const [, water, growth, rock] = [0, 1, 2, 3].map((k) => t.pixels[i * 4 + k] / 255), p = at(i);
      if (growth < 0.53 && water < 0.6 && rock < 0.6 && !clues.some((d) => near(d, p, 26)) && !map.blocks.some((b) => near(b, p, 210) && blockDistance(b, p.x, p.y) < 16)) missing.push(`${p.x},${p.y}`);
    }
    expect(missing).toEqual([]);
    // Growth that stops you always has a tree standing in it close by, so it never passes for open ground.
    const bald: string[] = [], trees = map.blocks.filter((b) => b.kind === 'tree');
    for (let i = 0; i < t.walk.length; i++) if (t.walk[i] < -28 && t.walk[i] > -40 && t.hard[i] >= 24) {
      const p = at(i), r = t.pixels[i * 4 + 2] / 255;
      if (r < 0.5 || map.road!.some((o) => near(o, p, 110)) || p.x < 60 || p.y < 60 || p.x > map.w - 60 || p.y > map.h - 60) continue;
      if (!trees.some((b) => Math.hypot(b.x - p.x, b.y - p.y) < 105)) bald.push(`${p.x},${p.y}`);
    }
    expect(bald).toEqual([]);
    // No scraps of closed ground too small to read as a thicket.
    const seen = new Uint8Array(t.walk.length);
    for (let s = 0; s < seen.length; s++) if (t.walk[s] < 0 && !seen[s]) {
      const cells = [s];
      seen[s] = 1;
      for (const c of cells) for (const o of [c - 1, c + 1, c - cols, c + cols]) if (o >= 0 && o < seen.length && !seen[o] && t.walk[o] < 0) { seen[o] = 1; cells.push(o); }
      if (cells.every((c) => t.hard[c] > 0)) expect(cells.length, `scrap at ${at(s).x},${at(s).y}`).toBeGreaterThan(160);
    }
  }, 30000);
  it('nowhere is out of reach: infected find a way even to someone wedged between two logs', () => {
    const { map, arena } = make(3), at = { ...map.start };
    arena.setBlocks([...map.blocks, { kind: 'logs', x: at.x, y: at.y - 21, r: 12, hw: 80, hh: 0 }, { kind: 'logs', x: at.x, y: at.y + 21, r: 12, hw: 80, hh: 0 }]);
    arena.flood(at.x, at.y);
    for (const q of map.places.filter((o) => o.id !== 'lookout')) { const p = { x: q.x, y: q.y }; for (let i = 0; i < 9; i++) arena.push(p, 12); expect(arena.reachable(p.x, p.y) || arena.steps(p.x, p.y) < 60000, q.id).toBe(true); }
    arena.setBlocks(map.blocks.slice(0, -2));
  });
  it('only what is taller than a man is drawn over people', () => {
    const over = new Set(SEEDS.flatMap((s) => make(s).map.blocks.filter(overhead).map((b) => b.kind)));
    for (const kind of ['wall', 'tree', 'cab']) expect(over).toContain(kind);
    for (const kind of ['rock', 'boulder', 'giant', 'firepit', 'stove', 'crate', 'barrel', 'logs', 'woodpile', 'machine', 'growth', 'stump', 'well']) expect(over).not.toContain(kind);
  });
  it('the same seed always gives the same map', () => {
    const plain = (d: Draft) => JSON.stringify([d.map.start, d.map.stations, d.map.gates.map((g) => [g.kind, g.x, g.y, g.price]), d.map.blocks.map((b) => [b.kind, b.x, b.y])]);
    expect(plain(generate(camp, new Rng(3)))).toBe(plain(make(3)));
    expect(plain(make(4))).not.toBe(plain(make(3)));
  }, 20000);
  it('a different layout every time: stations, prices and places move', () => {
    const all = SEEDS.map(make), spread = (v: { x: number; y: number }[]) => new Set(v.map((p) => `${Math.round(p.x / 90)},${Math.round(p.y / 90)}`)).size;
    for (const id of Object.keys(camp.landmarks)) expect(spread(all.map((d) => d.sites.find((s) => s.id === id)!)), id).toBeGreaterThan(5);
    // One station can only be one step from the start, so it takes more maps to see it move about.
    expect(new Set([...all, ...[9, 10, 11, 12, 13, 14, 15, 16].map(make)].map((d) => d.map.places.map((p) => p).sort((a, b) => Math.hypot(a.x - d.map.stations[0].x, a.y - d.map.stations[0].y) - Math.hypot(b.x - d.map.stations[0].x, b.y - d.map.stations[0].y))[0].id)).size).toBeGreaterThan(2);
    for (const d of all) {
      const price = d.map.gates.map((g) => g.price);
      expect(Math.min(...price)).toBe(500);
      expect(Math.max(...price)).toBeLessThanOrEqual(1500);
      expect(d.map.gates.length).toBeGreaterThanOrEqual(9);
    }
  }, 40000);
});

describe('playing on the camp', () => {
  it('the player can never leave the walkable ground, whatever they push into', () => {
    const g = run(2), { arena, player: p } = g, rng = new Rng(9);
    g.rest = 1e9;
    let a = 0;
    for (let i = 0; i < 60 * 240; i++) {
      if (i % 40 === 0) a = rng.range(0, 6.28);
      g.update(STEP, { ...idle(), mx: Math.cos(a), my: Math.sin(a), move: 1, dodge: i % 90 === 0 });
      expect(arena.field('walk', p.x, p.y)).toBeGreaterThan(4);
    }
  }, 30000);
  it('clearing a blockage takes the scrip and opens the way', () => {
    const g = run(5), gate = g.arena.gates.find((q) => q.price === 500)!, p = g.player, side = 66;
    g.rest = 1e9;
    p.x = gate.x - Math.cos(gate.a) * side; p.y = gate.y - Math.sin(gate.a) * side;
    expect(g.barrier).toBe(gate);
    expect(g.unblock()).toBe(false);
    const cross = () => { for (let i = 0; i < 90; i++) g.update(STEP, { ...idle(), mx: Math.cos(gate.a), my: Math.sin(gate.a), move: 1 }); return Math.cos(gate.a) * (p.x - gate.x) + Math.sin(gate.a) * (p.y - gate.y); };
    expect(cross()).toBeLessThan(0);
    g.scrip = 700;
    expect(g.unblock()).toBe(true);
    expect(g.scrip).toBe(200);
    expect(cross()).toBeGreaterThan(40);
  }, 20000);
  it.each([1, 4, 6])('infected reach a player who stands anywhere, and none appear in view: seed %i', (seed) => {
    const d = make(seed);
    for (const spot of [d.map.start, ...d.sites]) {
      const g = run(seed, 6), p = g.player;
      Object.assign(p, { x: spot.x, y: spot.y });
      for (let i = 0; i < 9; i++) g.arena.push(p, 12);
      g.rest = 0.1;
      let near = 0;
      for (let i = 0; i < 60 * 50 && near < 4; i++) {
        const before = new Set(g.foes), was = new Map(g.foes.map((f) => [f, { x: f.x, y: f.y }]));
        p.hp = 5;
        g.update(STEP, idle());
        for (const f of g.foes) {
          const o = was.get(f), jumped = !before.has(f) || Math.hypot(f.x - o!.x, f.y - o!.y) > 60;
          const cx = Math.max(437, Math.min(g.arena.w - 437, p.x)), cy = Math.max(201, Math.min(g.arena.h - 201, p.y));
          if (jumped && !f.risen) expect(Math.abs(f.x - cx) > 437 || Math.abs(f.y - cy) > 201, 'appeared in view').toBe(true);
        }
        near = g.foes.filter((f) => f.kind !== 'listener' && Math.hypot(f.x - p.x, f.y - p.y) < INFECTED[f.kind].trigger + 60).length;
      }
      expect(near, `at ${Math.round(spot.x)},${Math.round(spot.y)}`).toBeGreaterThanOrEqual(4);
    }
  }, 90000);
  it.each([3, 5, 8])('nothing vanishes in view, and the last of a round come to the player: seed %i', (seed) => {
    const g = run(seed, 6), p = g.player, rng = new Rng(seed), waits: number[] = [];
    let a = 0, wait = 0;
    for (const q of [...g.arena.gates]) if (rng.chance(0.5)) g.arena.open(q);
    for (let i = 0; i < 60 * 260; i++) {
      if (i % 90 === 0) a = rng.range(0, 6.28);
      const was = g.foes.map((f) => ({ f, x: f.x, y: f.y }));
      p.hp = 5;
      g.update(STEP, { ...idle(), mx: Math.cos(a), my: Math.sin(a), move: rng.chance(0.5) ? 1 : 0.3 });
      for (const w of was) {
        const moved = !g.foes.includes(w.f) || Math.hypot(w.f.x - w.x, w.f.y - w.y) > 40;
        expect(moved && Math.abs(w.x - p.x) < 437 && Math.abs(w.y - p.y) < 201, `${w.f.kind} vanished`).toBe(false);
      }
      for (const f of [...g.foes]) if (Math.hypot(f.x - p.x, f.y - p.y) < 90) g.damage(f, { n: 99, a: 0, zone: 'head', side: 1, blade: false });
      g.corpses.length = 0;
      g.events.length = 0;
      if (g.toSpawn === 0 && g.foes.length && g.foes.length <= 3) wait += STEP;
      else if (wait) { waits.push(wait); wait = 0; }
    }
    expect(waits.length).toBeGreaterThan(3);
    expect(Math.max(...waits)).toBeLessThan(30);
  }, 60000);
  it('rounds keep moving when the player only runs', () => {
    const g = run(7), p = g.player, rng = new Rng(4);
    let a = 0;
    const flee = (i: number): Commands => { if (i % 50 === 0) a = rng.range(0, 6.28); const f = [...g.foes].sort((x, y) => Math.hypot(x.x - p.x, x.y - p.y) - Math.hypot(y.x - p.x, y.y - p.y))[0]; const e = f ? Math.atan2(f.y - p.y, f.x - p.x) : 0; return { ...idle(), mx: Math.cos(a), my: Math.sin(a), move: 1, ax: Math.cos(e), ay: Math.sin(e), aim: 1, fire: true, swap: g.arsenal.ammo === 0 && g.weapon === 'rifle' }; };
    for (let i = 0; i < 60 * 240; i++) { p.hp = 5; g.update(STEP, flee(i)); }
    expect(g.round).toBeGreaterThanOrEqual(3);
  }, 30000);
});

describe('art', () => {
  it('has a finished drawing for everything the maps contain', { timeout: 60000 }, () => {
    const missing = new Set<string>();
    for (let seed = 1; seed <= 24; seed++) {
      const { map } = make(seed);
      for (const o of [...map.blocks, ...map.decor, ...map.gates.flatMap((g) => g.blocks)]) if (!drawn(o.kind) && !map.stations.some((q) => q.id === o.kind)) missing.add(o.kind);
    }
    expect([...missing]).toEqual([]);
  });
});
