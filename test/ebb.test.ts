import { afterEach, describe, expect, it } from 'vitest';
import { Rng } from '../src/core/math';
import { desk, freshStory } from '../src/game/clues';
import { Ebb } from '../src/game/ebb';
import { Game, idle } from '../src/game/game';
import { BILLS } from '../src/game/landing';
import { FLOOD, Tide } from '../src/game/tide';
import { generate } from '../src/map/generate';
import { blockDistance, type Block, type Pt, type WorldMap } from '../src/map/world';
import { landing } from '../src/maps/landing';

const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];
const maps = new Map<number, WorldMap>(), known = desk.known, reach = desk.reach, look = desk.look;
const make = (seed: number) => { if (!maps.has(seed)) maps.set(seed, generate(landing, new Rng(seed)).map); return structuredClone(maps.get(seed)!); };
afterEach(() => { desk.story = freshStory(); Object.assign(desk, { known, reach, look }); });

const start = (seed: number, found = true) => {
  desk.known = () => found ? BILLS : BILLS.slice(1);
  const g = new Game(seed, 3, () => make(seed)), ebb = g.parts.find((q): q is Ebb => q instanceof Ebb)!, tide = g.parts.find((q): q is Tide => q instanceof Tide)!;
  const step = (seconds: number, set = {}, each?: () => void) => { for (let i = 0; i < seconds * 60; i++) { g.events.length = 0; g.player.safe = 9; g.toSpawn = Math.min(g.toSpawn, 0); g.update(1 / 60, { ...idle(), ...set }); each?.(); } };
  /** Stands beside something solid. */
  const by = (b: Pt) => {
    for (let k = 0; k < 32; k++) for (let d = 16; d < 90; d += 3) {
      const a = k * Math.PI / 16, at = { x: b.x + Math.cos(a) * d, y: b.y + Math.sin(a) * d }, was = { ...at }, off = blockDistance(b as Block, at.x, at.y);
      if (off < 13 || off > 21) continue;
      g.arena.push(at, 12);
      if (Math.hypot(at.x - was.x, at.y - was.y) < 1) { Object.assign(g.player, at); g.resettle(); return; }
    }
    throw new Error('nowhere to stand');
  };
  const ring = (n: number) => { by(ebb.bell!); for (let i = 0; i < n; i++) { expect(g.offer?.label).toBe('Ring the bell'); g.offer!.act(); step(1); } };
  // The first round has nobody in it, so the only thing going on is the water.
  step(2.2); g.foes.length = 0; g.round = 3; g.rest = 1e9;
  step(1);
  return { g, ebb, tide, step, by, ring, p: g.player };
};
type Run = ReturnType<typeof start>;
const asked = (r: Run) => { r.ring(3); r.step(3); };
const rows = (r: Run) => { asked(r); r.g.lit = false; r.step(FLOOD.warn + FLOOD.rise + 6); };
const opened = (r: Run) => { rows(r); r.by(r.ebb.wheel!); r.g.offer!.act(); };
/** Goes through the round that follows. */
const drained = (r: Run) => { opened(r); r.g.lit = true; r.step(FLOOD.drain + 1); r.g.rest = 0.1; r.step(1); expect(r.ebb.stage).toBe(4); r.g.foes.length = 0; r.step(40, {}, () => { r.g.foes.length = 0; if (r.g.rest > 0) r.g.rest = 1e9; }); };

describe('the bell', () => {
  it('only matters at the right time', () => {
    for (const [n, found, stage] of [[3, true, 1], [2, true, 0], [4, true, 0], [3, false, 0]] as const) {
      const r = start(1, found);
      expect(r.tide.under).toBe(true);
      r.ring(n); r.step(3);
      expect(r.ebb.stage, `${n} strokes`).toBe(stage);
    }
    const dry = start(1);
    dry.step(FLOOD.warn + FLOOD.rise + FLOOD.stand + FLOOD.drain + 1);
    expect(dry.tide.under).toBe(false);
    asked(dry);
    expect(dry.ebb.stage).toBe(0);
  }, 60000);
  it('a mistake can be put right later', () => {
    const r = start(2);
    r.ring(4); r.step(3); expect(r.ebb.stage).toBe(0);
    r.step(FLOOD.warn + FLOOD.rise + FLOOD.stand + FLOOD.drain);
    r.g.round = 6; r.step(1);
    asked(r);
    expect(r.ebb.stage).toBe(1);
  }, 30000);
  it('never holds anything up for good', () => {
    const r = start(3);
    asked(r);
    r.step(200);
    expect(r.tide.under).toBe(false); expect(r.g.arena.tide).toBe(0); expect(r.ebb.stage).toBe(0);
  }, 30000);
  it('can be reached on foot, and leaves room to pass, on every layout', () => {
    for (const seed of SEEDS) { const r = start(seed); r.by(r.ebb.bell!); expect(r.g.arena.reachable(r.g.arena.map.start.x, r.g.arena.map.start.y), `seed ${seed}`).toBe(true); expect(r.ebb.hull, `seed ${seed}`).toBeDefined(); }
  }, 60000);
});

describe('the second step', () => {
  it('starts well on every try', () => {
    const r = start(1);
    asked(r); r.step(FLOOD.warn + FLOOD.rise);
    r.g.lit = false;
    r.step(0.1);
    expect(r.ebb.stage).toBe(2);
    expect(r.ebb.figures.length).toBeGreaterThan(40);
    for (const f of r.ebb.figures) if (r.g.seen(f)) expect(f.up).toBeLessThan(0.1);
    r.step(20);
    expect(r.g.foes.length).toBe(0); expect(r.ebb.stage).toBe(2);
  }, 30000);
  it('can go wrong, and be tried again', () => {
    const r = start(1);
    rows(r);
    const { g } = r, f = r.ebb.figures.map((q) => ({ q, n: r.ebb.figures.filter((o) => Math.hypot(o.x - q.x, o.y - q.y) < 200).length })).sort((a, b) => b.n - a.n)[0].q;
    // As near as he can get.
    let best = { x: 0, y: 0 }, near = Infinity;
    for (let y = 30; y < g.arena.map.over!.y; y += 20) for (let x = 30; x < g.arena.w; x += 20) { const d = Math.hypot(x - f.x, y - f.y); if (d < near && g.arena.field('walk', x, y) > 14 && g.arena.blocks.every((b) => Math.abs(b.x - x) > 200 || Math.abs(b.y - y) > 200 || blockDistance(b, x, y) > 14)) { near = d; best = { x, y }; } }
    Object.assign(r.p, best); g.resettle(); r.step(0.2);
    expect(g.foes.length).toBe(0);
    g.lit = true; r.step(0.5);
    expect(g.foes.length).toBeGreaterThan(0); expect(g.foes.length).toBeLessThanOrEqual(6);
    expect(r.ebb.stage).toBe(0); expect(r.tide.hold).toBe(false);
    // Off the logs, or they stay up under him.
    Object.assign(r.p, g.arena.map.start); g.resettle();
    r.step(FLOOD.stand + FLOOD.drain + 5, {}, () => { g.foes.length = 0; });
    g.round = 6; r.step(1); rows(r);
    expect(r.ebb.stage).toBe(2);
  }, 30000);
});

describe('the rest of it', () => {
  it.each(SEEDS)('goes from the first step to the last, and puts everything back: seed %i', (seed) => {
    const r = start(seed), { g, ebb, p } = r, { arena } = g, hull = ebb.hull!, t = arena.map.terrain!, before = { walk: t.walk.slice(), hard: t.hard.slice(), wet: t.wet.slice(), pixels: t.pixels.slice(), blocks: arena.blocks.length }, done: string[] = [], seen: string[] = [];
    desk.reach = (map) => done.push(map); desk.look = (id) => seen.push(id);
    const outside = { x: hull.x - Math.cos(hull.a) * 330, y: hull.y - Math.sin(hull.a) * 330 };
    expect(arena.field('walk', hull.x, hull.y)).toBeLessThan(0);
    drained(r);
    expect(arena.ebb).toBe(1); expect(ebb.stage).toBe(5); expect(r.tide.skip).toBe(true);
    // All the way there on foot.
    Object.assign(p, outside); g.resettle();
    expect(arena.reachable(arena.map.start.x, arena.map.start.y)).toBe(true);
    const { free } = arena.footprint(), cell = (q: Pt) => Math.floor(q.y / 20) * arena.cols + Math.floor(q.x / 20), from = cell(arena.map.start), walked = new Set([from]);
    for (const c of walked) for (const o of [c - 1, c + 1, c - arena.cols, c + arena.cols]) if (free[o]) walked.add(o);
    expect(walked.has(cell(outside)), 'no way down to it').toBe(true);
    expect(done).toEqual([]);
    const walk = (a: number, seconds: number) => { g.rest = 1e9; r.step(seconds, { mx: Math.cos(a), my: Math.sin(a), move: 1 }); };
    walk(hull.a, 5); walk(hull.a - Math.PI / 2, 1);
    expect(done).toEqual(['landing']); expect(ebb.stage).toBe(6);
    const use = g.offer;
    expect(use?.label).toBe('Look closer'); use!.act(); expect(seen).toEqual(['berth']);
    // It waits for him.
    g.rest = 1e9; g.round = 9;
    r.step(FLOOD.warn + FLOOD.rise + 3);
    expect(arena.ebb).toBe(1);
    Object.assign(p, arena.map.start); g.resettle(); r.step(1);
    expect(arena.ebb).toBe(0); expect(ebb.stage).toBe(7);
    expect(t.walk).toEqual(before.walk); expect(t.hard).toEqual(before.hard); expect(t.wet).toEqual(before.wet); expect(t.pixels).toEqual(before.pixels); expect(arena.blocks.length).toBe(before.blocks);
  }, 60000);
});
