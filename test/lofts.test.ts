import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/math';
import { Game, idle, type Commands } from '../src/game/game';
import { Lofts } from '../src/game/lofts';
import { Tide } from '../src/game/tide';
import { along, onFlight, tread } from '../src/map/lofts';
import { generate } from '../src/map/generate';
import { CELL } from '../src/map/arena';
import { blockDistance, loftAt, type Pt, type WorldMap } from '../src/map/world';
import { landing } from '../src/maps/landing';
import { reader } from './survive';

const STEP = 1 / 60, SEEDS = [1, 2, 3, 4];
const maps = new Map<number, WorldMap>();
const make = (seed: number) => { if (!maps.has(seed)) maps.set(seed, generate(landing, new Rng(seed)).map); return structuredClone(maps.get(seed)!); };
const run = (seed: number, round = 1) => { const g = new Game(seed, round, () => make(seed)); return { g, over: g.arena.map.over!, lofts: g.parts.find((q): q is Lofts => q instanceof Lofts)!, tide: g.parts.find((q): q is Tide => q instanceof Tide)! }; };
type Run = ReturnType<typeof run>;
const wait = ({ g }: Run, seconds: number, each?: () => void, play?: (g: Game) => Commands) => { for (let i = 0; i < seconds * 60 && !g.over; i++) { g.update(STEP, play ? play(g) : idle()); each?.(); g.events.length = 0; } };
const go = (g: Game, q: Pt) => { Object.assign(g.player, { x: q.x, y: q.y, vx: 0, vy: 0 }); g.resettle(); };
const walk = (r: Run, a: number, seconds: number) => wait(r, seconds, undefined, () => ({ ...idle(), mx: Math.cos(a), my: Math.sin(a), move: 1 }));

describe('upper floors', () => {
  it('stand over the warehouse, the crane, the lock and the chapel, with two ways up each and a line down', () => {
    for (const seed of SEEDS) {
      const map = make(seed), { over } = map;
      expect(over!.floors.map((f) => f.id).sort()).toEqual(['chapel', 'dock', 'lock', 'warehouse']);
      over!.floors.forEach((_, i) => expect(over!.stairs.filter((s) => s.loft === i)).toHaveLength(2));
      for (const f of over!.floors) expect(over!.lines.some((l) => loftAt(map, l.high)!.id === f.id), f.id).toBe(true);
    }
  }, 30000);
  it.each(SEEDS)('every flight is climbed by walking up it, and nothing jumps: seed %i', (seed) => {
    const r = run(seed), { g, over } = r, p = g.player;
    g.calm = true;
    for (const s of over.stairs) {
      go(g, { x: s.x - Math.cos(s.a) * 68, y: s.y - Math.sin(s.a) * 68 });
      let was = g.ground(p);
      const steady = () => { const at = g.ground(p); expect(Math.hypot(at.x - was.x, at.y - was.y)).toBeLessThan(6); was = { ...at }; };
      for (const [a, to] of [[s.a, over.floors[s.loft]], [s.a + Math.PI, undefined]] as const) {
        for (let i = 0; i < 66; i++) { g.update(STEP, { ...idle(), mx: Math.cos(a), my: Math.sin(a), move: 1 }); steady(); }
        expect(g.loft).toBe(to);
      }
    }
  });
  it.each(SEEDS)('nobody walks off an edge, and every edge can be seen: seed %i', (seed) => {
    const { g, over } = run(seed), { map } = g.arena, p = g.player, rng = new Rng(seed);
    g.calm = true;
    for (const [i, f] of over.floors.entries()) {
      go(g, over.lines.find((l) => loftAt(map, l.high) === f)!.stand);
      let a = 0;
      for (let t = 0; t < 60 * 25; t++) {
        if (t % 40 === 0) a = rng.range(0, 6.28);
        g.update(STEP, { ...idle(), mx: Math.cos(a), my: Math.sin(a), move: 1, dodge: t % 100 === 0 });
        // Taking the stairs down is the only way off.
        if (g.loft !== f) { expect(over.stairs.some((s) => s.loft === i && onFlight(along(s, p.x, p.y)))).toBe(true); go(g, over.lines.find((l) => loftAt(map, l.high) === f)!.stand); }
        expect(g.arena.field('walk', p.x, p.y)).toBeGreaterThan(4);
        // Something stands at the edge wherever it stops him.
        if (g.arena.field('walk', p.x, p.y) < 12.5) expect(map.blocks.some((b) => blockDistance(b, p.x, p.y) < 24), `bare edge on ${f.id}: ${Math.round(g.ground(p).x - map.places.find((q) => q.id === f.id)!.x)},${Math.round(g.ground(p).y - map.places.find((q) => q.id === f.id)!.y)}`).toBe(true);
      }
    }
  }, 30000);
  it('shots and blows stay on their own floor', () => {
    const r = run(2, 3), { g, over } = r, line = over.lines[0], p = g.player;
    go(g, line.stand);
    while (!g.foes.length) { g.player.hp = 5; g.update(STEP, idle()); }
    const under = g.ground(p), f = g.foes[0];
    g.foes = [f]; g.toSpawn = 0;
    for (let i = 0; i < 120; i++) { Object.assign(f, { x: under.x + 30, y: under.y, vx: 0, vy: 0, cool: 0 }); g.update(STEP, { ...idle(), ax: 1, ay: 0, aim: 1, fire: true }); expect(f.windup).toBe(0); }
    expect(f.hp).toBeGreaterThanOrEqual(3); expect(p.hp).toBe(5);
    // The aim is never bent toward someone on the ground.
    expect(p.a).toBeCloseTo(0, 3);
    // A shot from up here never leaves its own stretch of the sheet.
    for (let a = 0; a < 6.28; a += 0.05) { const d = g.arena.ray(p.x, p.y, a, 5000); expect(p.y + Math.sin(a) * d).toBeGreaterThanOrEqual(over.y - 1); expect(loftAt(g.arena.map, { x: p.x + Math.cos(a) * (d - 1), y: Math.max(over.y + 1, p.y) })).toBe(g.loft); }
  });
  it.each(SEEDS)('infected come up the stairs after him, and nobody appears or vanishes in view: seed %i', (seed) => {
    for (const i of [0, 1, 2, 3]) {
      const r = run(seed, 4), { g, over } = r, at = new Map<object, Pt & { seen: boolean }>();
      go(g, over.lines.find((l) => loftAt(g.arena.map, l.high) === over.floors[i])!.stand);
      let hurt = 0;
      wait(r, 45, () => {
        g.player.hp = 5;
        hurt += g.events.filter((e) => e.t === 'hurt').length;
        for (const f of g.foes) {
          const q = g.ground(f), seen = g.seen(f), was = at.get(f);
          if (was) { if (Math.hypot(q.x - was.x, q.y - was.y) > 30) expect(was.seen || seen, 'moved in view').toBe(false); } else expect(seen, 'appeared in view').toBe(false);
          at.set(f, { x: q.x, y: q.y, seen });
        }
      });
      expect(hurt, over.floors[i].id).toBeGreaterThan(2);
    }
  }, 60000);
});

describe('zip lines', () => {
  it.each(SEEDS)('every one carries him down to dry ground, with no weapon in his hands: seed %i', (seed) => {
    const r = run(seed), { g, over, lofts, tide } = r, p = g.player;
    g.calm = true;
    for (const high of [false, true]) {
      if (high) { tide.begin(); wait(r, 27); expect(g.arena.tide).toBe(1); }
      for (const l of over.lines) {
        go(g, l.stand);
        const use = g.offer!, bullets = g.arsenal.loaded;
        expect(use.label).toContain('Ride the line');
        use.act();
        let far = 0, was = g.ground(p);
        wait(r, 9, () => {
          const q = g.ground(p);
          expect(Math.hypot(q.x - was.x, q.y - was.y)).toBeLessThan(20);
          was = { ...q };
          if (lofts.riding) { far++; expect(g.load).toBeDefined(); }
        }, () => lofts.riding ? { ...idle(), aim: 1, ax: 1, fire: true, dodge: true, swap: true, mx: 1, move: 1 } : idle());
        expect(far).toBeGreaterThan(40);
        expect(g.arsenal.loaded).toBe(bullets);
        expect(g.load).toBeUndefined();
        expect(Math.hypot(p.x - l.land.x, p.y - l.land.y)).toBeLessThan(60);
        expect(g.arena.field('walk', p.x, p.y)).toBeGreaterThan(8);
      }
    }
  }, 30000);
  it('a blow knocks him off before he has hold of it', () => {
    const r = run(1), { g, over, lofts } = r;
    g.calm = true;
    go(g, over.lines[0].stand);
    g.offer!.act();
    wait(r, 0.3);
    g.player.safe = 0; g.hurt(1, 0);
    wait(r, 1);
    expect(lofts.riding).toBe(false); expect(g.load).toBeUndefined(); expect(g.loft).toBeDefined();
  });
  it('landing is never on somebody\'s claws: whoever is waiting still has to give a warning', () => {
    for (const seed of SEEDS) {
      const r = run(seed, 6), { g, over, lofts } = r;
      go(g, over.lines[1].stand);
      wait(r, 6, () => { g.player.hp = 5; });
      g.offer?.act();
      let since = -1;
      wait(r, 9, () => { if (lofts.riding) since = 0; else if (since >= 0) since += STEP; if (since >= 0 && since < 0.45) expect(g.events.some((e) => e.t === 'hurt')).toBe(false); });
    }
  });
});

describe('a run at the landing', () => {
  // Fights as a careful player does, and goes somewhere new every so often: upstairs, down a line, across the map.
  it.each([1, 2, 3, 4, 5, 6])('rounds go on and end, floods and all: seed %i', (seed) => {
    const r = run(seed), { g, over } = r, rng = new Rng(seed), ground = [...tread(g.arena.map)].map((c) => ({ x: (c % g.arena.cols + 0.5) * CELL, y: (Math.floor(c / g.arena.cols) + 0.5) * CELL })).filter((q) => q.y < over.y);
    let quiet = 0, worst = 0;
    for (let i = 0; i < 60 * 240; i++) {
      const p = g.player;
      p.hp = 5;
      if (i % 1500 === 1499 && !g.load) go(g, i % 3000 === 1499 ? over.lines[Math.floor(rng.next() * over.lines.length)].stand : ground[Math.floor(rng.next() * ground.length)]);
      if (i % 1500 === 700) g.offer?.act();
      g.update(STEP, reader(g));
      g.events.length = 0;
      quiet = g.foes.some((f) => Math.hypot(f.x - p.x, f.y - p.y) < 300) || g.rest > 0 ? 0 : quiet + STEP;
      worst = Math.max(worst, quiet);
      expect(Number.isFinite(p.x + p.y)).toBe(true);
    }
    expect(g.round).toBeGreaterThan(3);
    expect(worst, 'left with nobody coming').toBeLessThan(30);
  }, 60000);
});
