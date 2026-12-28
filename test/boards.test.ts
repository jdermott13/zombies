import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/math';
import { NAIL, PLANKS, TEAR, type Hold } from '../src/game/boards';
import { arrive } from '../src/game/boss';
import { surface } from '../src/game/diver';
import { Game, idle } from '../src/game/game';
import type { Kind } from '../src/game/infected';
import { generate } from '../src/map/generate';
import { across } from '../src/map/holds';
import { blockDistance, type Block, type WorldMap } from '../src/map/world';
import { camp } from '../src/maps/camp';
import { landing } from '../src/maps/landing';
import { gunner, masher } from './survive';

const STEP = 1 / 60;
const wall = (x1: number, y1: number, x2: number, y2: number): Block => ({ kind: 'wall', x: (x1 + x2) / 2, y: (y1 + y2) / 2, r: 0, hw: Math.hypot(x2 - x1, y2 - y1) / 2 + 3, hh: 6, a: Math.atan2(y2 - y1, x2 - x1) });
/** One room, 300 by 200, with a doorway to the south that can be boarded and maybe another to the north. */
const hut = (way = false): WorldMap => ({
  w: 1600, h: 1600, start: { x: 800, y: 800 }, stations: [], gates: [], decor: [], paint: [], lamps: [], places: [],
  blocks: [wall(650, 700, 650, 900), wall(950, 700, 950, 900), wall(650, 900, 758, 900), wall(842, 900, 950, 900), ...(way ? [wall(650, 700, 758, 700), wall(842, 700, 950, 700)] : [wall(650, 700, 950, 700)])],
  openings: [{ x: 800, y: 900, a: 0, wide: 84 }],
});
const scene = (way = false, planks = PLANKS) => {
  const g = new Game(3, 1, () => hut(way)), h = g.boards.holds[0];
  g.calm = true; g.round = 1;
  for (let i = 0; i < planks; i++) g.boards.add(h);
  const run = (s: number, c = {}, each: () => boolean | void = () => {}) => { for (let i = 0; i < s * 60; i++) { g.update(STEP, { ...idle(), ...c }); if (each()) return i / 60; } return s; };
  const foe = (kind: Kind, x: number, y: number) => { g.spawn(kind, { x, y }); const f = g.foes.at(-1)!; f.elite = undefined; f.a = Math.atan2(g.player.y - y, g.player.x - x); return f; };
  return { g, h, run, foe, p: g.player };
};

describe('putting boards up', () => {
  it('takes a second a plank, costs nothing and earns nothing', () => {
    const { g, h, p, run } = scene(false, 0);
    Object.assign(p, { x: 800, y: 868 });
    expect(g.offer?.label).toBe('Board up the doorway');
    g.offer!.act();
    run(NAIL * 0.9); expect(h.planks).toBe(0);
    run(NAIL * 0.2); expect(h.planks).toBe(1);
    run(NAIL * 2); expect(h.planks).toBe(PLANKS);
    expect(g.scrip).toBe(0);
  });
  it('never takes them down again by tapping a few times too many', () => {
    const { g, h, p, run } = scene(false, 0);
    Object.assign(p, { x: 800, y: 868 });
    run(3.9, {}, () => { g.offer?.act(); });
    expect(h.planks).toBe(PLANKS);
  });
  it('stops as soon as he attacks, dodges or walks off', () => {
    for (const c of [{ fire: true, aim: 1, ay: -1 }, { dodge: true, move: 1, my: -1 }, { move: 1, my: -1 }]) {
      const { g, h, p, run } = scene(false, 0);
      Object.assign(p, { x: 800, y: 868 });
      g.offer!.act();
      run(0.5); run(2.5, c);
      expect(h.planks).toBe(0);
    }
  });
  it('moves him out of the frame instead of nailing him into it', () => {
    const { g, h, p, run } = scene(false, 0);
    Object.assign(p, { x: 800, y: 898 });
    g.offer!.act();
    run(3.6);
    expect(h.planks).toBe(PLANKS);
    expect(Math.abs(p.y - 900)).toBeGreaterThanOrEqual(17);
  });
  it('stops bodies but not bullets', () => {
    const { g, p, run } = scene();
    Object.assign(p, { x: 800, y: 860 });
    expect(g.arena.clear(800, 860, 800, 1000)).toBe(true);
    run(1.5, { move: 1, my: 1 });
    expect(p.y).toBeLessThan(883);
    expect(g.offer?.label).toBe('Pull the boards down');
  });
});
describe('pulling them down', () => {
  it('is one tap from either side, however many are up and whatever is on the other side', () => {
    for (const y of [870, 930]) for (const planks of [1, 2, 3]) {
      const { g, h, p, run, foe } = scene(false, planks);
      Object.assign(p, { x: 800, y });
      foe('shambler', 800, y > 900 ? 860 : 940);
      p.safe = 9;
      run(0.5, { move: 1, my: y > 900 ? -1 : 1 });
      if (h.planks) { expect(g.offer?.label).toBe('Pull the boards down'); g.offer!.act(); }
      expect(h.planks).toBe(0);
      expect(g.arena.map.blocks.includes(h.block)).toBe(false);
    }
  });
  it('comes before a station in reach once he leans on them', () => {
    const { g, h, p, run } = scene();
    g.arena.map.stations = [{ id: 'bench', x: 760, y: 840 }];
    Object.assign(p, { x: 790, y: 870 });
    expect(g.near).toBeTruthy();
    run(0.6, { move: 1, my: 1 });
    expect(g.near).toBeUndefined();
    g.offer!.act();
    expect(h.planks).toBe(0);
  });
});
describe('the infected at the boards', () => {
  it('one alone tears them down in turn and comes in', () => {
    const { h, run, foe, p } = scene(), f = foe('shambler', 800, 1000);
    p.y = 740;
    const first = run(20, {}, () => { p.safe = 9; return h.planks < PLANKS; });
    expect(first).toBeGreaterThan(TEAR);
    expect(h.planks).toBe(PLANKS - 1);
    run(TEAR * 2 + 4, {}, () => { p.safe = 9; return f.y < 870; });
    expect(h.planks).toBe(0);
    expect(f.y).toBeLessThan(870);
  });
  it('go round by an open doorway when it is near enough', () => {
    const { h, run, foe, p } = scene(true), f = foe('shambler', 990, 800);
    p.y = 730;
    run(14, {}, () => { p.safe = 9; return f.y < 760 && f.x < 860; });
    expect(h.planks).toBe(PLANKS);
  });
  it('reach through at anyone standing against them, with the usual warning, and miss whoever steps back', () => {
    for (const back of [false, true]) {
      const { g, h, run, foe, p } = scene(), f = foe('shambler', 800, 921);
      Object.assign(p, { x: 800, y: 880, safe: 0 });
      const hp = p.hp;
      const began = run(6, {}, () => f.windup > 0);
      expect(began).toBeLessThan(6);
      run(0.2);
      const t = run(1, back ? { move: 1, my: -1 } : {}, () => g.events.some((e) => e.t === 'strike'));
      expect(t).toBeLessThan(1);
      expect(p.hp).toBe(back ? hp : hp - 1);
      expect(h.planks).toBeGreaterThan(0);
    }
  });
  it('keep Hounds and rats out until one is gone', () => {
    for (const kind of ['hound', 'rat'] as const) {
      const { g, h, run, foe, p } = scene();
      foe(kind, 800, 980);
      p.y = 740;
      const inside = () => g.foes.some((f) => f.y < 890);
      run(12, {}, () => { p.safe = 9; expect(h.planks === PLANKS && inside(), kind).toBe(false); return h.planks < PLANKS; });
      expect(h.planks, kind).toBe(PLANKS - 1);
      // Straight through what is left, without tearing it down.
      run(4, {}, () => { p.safe = 9; return inside(); });
      expect(inside(), kind).toBe(true);
      expect(h.planks, kind).toBe(PLANKS - 1);
    }
  });
  it('hold no boss up', () => {
    for (const kind of ['haul', 'diver'] as const) {
      const { g, h, run, p } = scene();
      g.round = 10;
      expect((kind === 'haul' ? arrive : surface)(g)).toBe(true);
      const f = g.foes[0];
      Object.assign(f, { x: 800, y: 1050 });
      p.y = 740;
      run(25, {}, () => { p.hp = 5; p.safe = 9; return h.planks === 0; });
      expect(h.planks, kind).toBe(0);
      expect(g.foes.length).toBeGreaterThan(0);
    }
  });
});

const SEEDS = [1, 2, 3];
const maps = new Map<string, WorldMap>();
const make = (name: 'camp' | 'landing', seed: number) => { const key = name + seed; if (!maps.has(key)) maps.set(key, generate(name === 'camp' ? camp : landing, new Rng(seed)).map); return structuredClone(maps.get(key)!); };
/** Every board on the map up. */
const shut = (g: Game) => { for (const h of g.boards.holds) for (let i = 0; i < PLANKS; i++) g.boards.add(h); };
describe.each(['camp', 'landing'] as const)('boards on the %s', (name) => {
  it.each(SEEDS)('leave a way into every room, with all of them up: seed %i', (seed) => {
    const g = new Game(seed, 1, () => make(name, seed)), { map } = g.arena;
    expect(g.boards.holds.length).toBeGreaterThan(8);
    shut(g);
    const foot = Math.min(map.over?.y ?? Infinity, map.below?.y ?? Infinity), solid = map.blocks.filter((b) => !b.gate);
    for (const l of map.lamps) {
      if (l.y > foot || !map.paint.some((f) => f.roof && Math.hypot(f.x - l.x, f.y - l.y) < 60)) continue;
      const by = solid.filter((b) => Math.hypot(b.x - l.x, b.y - l.y) < 1200), ok = (x: number, y: number) => by.every((b) => blockDistance(b, x, y) >= 12);
      const from = [0, 20, 40, 60].flatMap((r) => [0, 1, 2, 3, 4, 5].map((k) => [Math.round((l.x + Math.cos(k) * r) / 10), Math.round((l.y + Math.sin(k) * r) / 10)])).find(([x, y]) => ok(x * 10, y * 10));
      if (!from) continue;
      const seen = new Set([`${from}`]), list = [from];
      let out = false;
      for (const [x, y] of list) { if (Math.hypot(x * 10 - l.x, y * 10 - l.y) > 650) { out = true; break; } for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = `${x + u},${y + v}`; if (!seen.has(k) && ok((x + u) * 10, (y + v) * 10)) { seen.add(k); list.push([x + u, y + v]); } } }
      expect(out, `${name} ${seed}: ${Math.round(l.x)},${Math.round(l.y)}`).toBe(true);
    }
  });
  it.each(SEEDS)('never hide the player from the last infected: seed %i', (seed) => {
    const g = new Game(seed, 1, () => make(name, seed)), { arena } = g;
    if (name === 'landing') { arena.setTide(1); arena.setTide(1); }
    shut(g);
    // From just inside each boarded doorway and gap.
    for (const h of g.boards.holds) for (const s of [1, -1]) {
      arena.flood(h.x - Math.sin(h.a) * s * 40, h.y + Math.cos(h.a) * s * 40);
      for (const q of arena.map.places) if (!arena.reachable(q.x, q.y) && arena.steps(q.x, q.y) > 60000) { const away = [0, 1, 2, 3, 4, 5].some((k) => arena.reachable(q.x + Math.cos(k) * 120, q.y + Math.sin(k) * 120)); expect(away, `${q.id} from ${Math.round(h.x)},${Math.round(h.y)}`).toBe(true); }
    }
  });
  it('hold the last infected up only for a while, wherever he hides', () => {
    const g = new Game(1, 1, () => make(name, 1)), { player: p, arena } = g;
    g.calm = true; g.round = 1;
    const far = (h: Hold) => { arena.flood(p.x, p.y); let at = { x: h.x, y: h.y }, d = 0; for (let k = 0; k < 90; k++) { const q = { x: h.x + Math.cos(k) * (200 + k * 4), y: h.y + Math.sin(k) * (200 + k * 4) }, s = arena.reachable(q.x, q.y) ? arena.steps(q.x, q.y) : 0; if (s > d && s < 60) { d = s; at = q; } } return at; };
    for (const h of g.boards.holds.slice(0, 8)) {
      shut(g);
      Object.assign(p, { x: h.x - Math.sin(h.a) * 45, y: h.y + Math.cos(h.a) * 45 }); arena.push(p, 12);
      const from = { x: p.x, y: p.y };
      g.foes.length = 0; g.spawn('shambler', far(h));
      const f = g.foes[0]; f.elite = undefined;
      let t = 0;
      for (; t < 60 * 60 && Math.hypot(f.x - p.x, f.y - p.y) > 70; t++) { Object.assign(p, from, { hp: 5, safe: 9 }); g.update(STEP, idle()); }
      expect(t / 60, `${Math.round(h.x)},${Math.round(h.y)}`).toBeLessThan(60);
    }
  }, 60000);
  it('stand clear of stations and tolls', () => {
    for (const seed of SEEDS) { const map = make(name, seed); for (const o of map.openings!) { expect(map.stations.every((s) => across(o, s).d > 30)).toBe(true); expect(map.gates.every((q) => Math.hypot(q.x - o.x, q.y - o.y) > 60)).toBe(true); } }
  });
  it('change nothing about the ground once they are down again', () => {
    const g = new Game(1, 1, () => make(name, 1)), cost = () => [...(g.arena as unknown as { cost: Uint8Array }).cost].join(''), was = cost();
    shut(g);
    expect(cost()).not.toBe(was);
    for (const h of g.boards.holds) g.boards.pull(h);
    expect(cost()).toBe(was);
  });
});

/** Walks him out of every building on the landing and away, with every board up and the water as high as it goes. Returns where he got stuck. */
function shutIn(map: WorldMap, seed: number, boarded = true) {
  const g = new Game(seed, 1, () => map), { arena, player: p } = g, W = Math.floor(map.w / 10), foot = map.over?.y ?? map.h, bad: string[] = [];
  g.calm = true;
  if (boarded) shut(g);
  arena.setTide(1); arena.setTide(1);
  const at = (i: number) => ({ x: (i % W + 0.5) * 10, y: (Math.floor(i / W) + 0.5) * 10 }), rooms = map.lamps.filter((l) => l.y < foot && map.paint.some((f) => f.roof && Math.hypot(f.x - l.x, f.y - l.y) < 60));
  for (const l of rooms) {
    const solid = map.blocks.filter((b) => Math.abs(b.x - l.x) < 1100 && Math.abs(b.y - l.y) < 1100), known = new Map<number, boolean>();
    const ok = (i: number) => { if (!known.has(i)) { const q = at(i); known.set(i, arena.field('walk', q.x, q.y) >= 12 && !solid.some((b) => blockDistance(b, q.x, q.y) < 12)); } return known.get(i)!; };
    const start = [0, 1, 2, 3, 4, 5].flatMap((r) => [0, 1, 2, 3, 4, 5, 6, 7].map((k) => Math.floor((l.y + Math.sin(k) * r * 9) / 10) * W + Math.floor((l.x + Math.cos(k) * r * 9) / 10))).find(ok), name = `${seed}: ${Math.round(l.x)},${Math.round(l.y)}`;
    if (start === undefined) continue;
    const from = new Map([[start, -1]]), way: number[] = [];
    let end = -1, next = 0;
    for (const c of from.keys()) { const q = at(c); if (Math.hypot(q.x - l.x, q.y - l.y) > 700) { end = c; break; } for (const o of [c - 1, c + 1, c - W, c + W]) if (!from.has(o) && ok(o)) from.set(o, c); }
    if (end < 0) { bad.push(`${name} shut in`); continue; }
    for (let c = end; c >= 0; c = from.get(c)!) way.unshift(c);
    Object.assign(p, at(start));
    for (let i = 0; i < 60 * 40 && next < way.length; i++) {
      while (next < way.length && Math.hypot(at(way[next]).x - p.x, at(way[next]).y - p.y) < 9) next++;
      if (next < way.length) { const q = at(way[next]), d = Math.hypot(q.x - p.x, q.y - p.y); g.update(STEP, { ...idle(), mx: (q.x - p.x) / d, my: (q.y - p.y) / d, move: 1 }); arena.setTide(1); }
    }
    if (next < way.length) bad.push(`${name} stuck at ${Math.round(p.x)},${Math.round(p.y)}`);
  }
  return { bad, rooms: rooms.length };
}
describe('a flood with everything boarded', () => {
  it.each(SEEDS)('shuts nobody in: seed %i', (seed) => {
    const { bad, rooms } = shutIn(make('landing', seed), seed);
    expect(rooms).toBeGreaterThan(6);
    // Tolls that haven't been paid fence some places off with or without boards.
    const anyway = bad.length ? shutIn(make('landing', seed), seed, false).bad : [];
    expect(bad.filter((b) => !anyway.includes(b))).toEqual([]);
  }, 60000);
  it('never keeps him from pulling his own boards down, while it rises or once it stands', () => {
    for (const level of [0.6, 1]) {
      const g = new Game(1, 1, () => make('landing', 1)), { arena, player: p } = g;
      g.calm = true;
      shut(g);
      for (const h of g.boards.holds) for (const s of [1, -1]) {
        for (let i = h.planks; i < PLANKS; i++) g.boards.add(h);
        arena.setTide(level); if (level === 1) arena.setTide(1);
        for (let i = 0; i < 60; i++) { const nx = -Math.sin(h.a) * s, ny = Math.cos(h.a) * s; if (!i) Object.assign(p, { x: h.x + nx * 21, y: h.y + ny * 21 }); g.update(STEP, { ...idle(), mx: -nx, my: -ny, move: 1 }); arena.setTide(level); }
        if (across(h, p).d > 46) continue;
        expect(g.offer?.label, `${Math.round(h.x)},${Math.round(h.y)} at ${level}`).toBe('Pull the boards down');
        g.offer!.act();
        expect(h.planks).toBe(0);
      }
    }
  }, 60000);
});

describe('holing up', () => {
  it.each([4, 8, 12])('does not save anyone careless in round %i, with every board mended between rounds', (round) => {
    for (const [i, play] of [gunner, masher].entries()) for (const seed of SEEDS) {
      const g = new Game(seed, round, () => make('camp', seed)), { map } = g.arena, p = g.player, q = map.places.find((o) => o.id === (i ? 'bunkhouse' : 'mess'))!;
      const l = map.lamps.filter((o) => map.paint.some((f) => f.boards && Math.hypot(f.x - o.x, f.y - o.y) < 40)).sort((a, b) => Math.hypot(a.x - q.x, a.y - q.y) - Math.hypot(b.x - q.x, b.y - q.y))[0];
      Object.assign(p, { x: l.x + 40, y: l.y + 40 }); g.arena.push(p, 12);
      const at = { x: p.x, y: p.y };
      shut(g);
      let was = g.round;
      for (let t = 0; t < 180 * 60 && !g.over; t++) {
        if (g.round !== was) { was = g.round; for (const h of g.boards.holds) for (let k = h.planks; k < PLANKS; k++) g.boards.add(h); }
        const c = play(g), d = Math.hypot(at.x - p.x, at.y - p.y);
        g.update(STEP, d > 60 ? { ...c, mx: (at.x - p.x) / d, my: (at.y - p.y) / d, move: 1 } : c);
        g.events.length = 0;
      }
      expect(g.over, `${i ? 'swinging' : 'shooting'}, seed ${seed}`).toBe(true);
    }
  }, 60000);
});
