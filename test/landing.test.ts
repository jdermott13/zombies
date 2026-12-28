import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/math';
import { Game, idle } from '../src/game/game';
import { FLOOD, Tide, floodLamps } from '../src/game/tide';
import { audit } from '../src/map/audit';
import { generate, type Draft } from '../src/map/generate';
import { blockDistance } from '../src/map/world';
import { drawn } from '../src/game/scenery';
import { landing } from '../src/maps/landing';
import { plain } from './unseen';

const STEP = 1 / 60;
const made = new Map<number, Draft>();
const make = (seed: number) => { if (!made.has(seed)) made.set(seed, generate(landing, new Rng(seed))); return made.get(seed)!; };
const run = (seed: number, round = 1) => new Game(seed, round, (rng) => generate(landing, rng).map);
const tide = (g: Game) => g.parts.find((q): q is Tide => q instanceof Tide)!;
const SEEDS = [1, 2, 3, 4, 5, 6];

describe('landing maps', () => {
  it.each(SEEDS)('seed %i passes every check', (seed) => { expect(audit(make(seed))).toEqual([]); }, 20000);
  it.each(SEEDS)('nothing stops you that you can\'t see: seed %i', (seed) => plain(make(seed).map), 30000);
  it('everything on it has something to be drawn with', () => {
    for (const seed of SEEDS) for (const o of [...make(seed).map.blocks, ...make(seed).map.decor]) if (!make(seed).map.stations.some((q) => q.id === o.kind)) expect(drawn(o.kind), o.kind).toBe(true);
  });
  it('every place moves from run to run', () => {
    for (const id of Object.keys(landing.landmarks)) expect(new Set(SEEDS.map((s) => { const q = make(s).sites.find((o) => o.id === id)!; return `${Math.round(q.x / 90)},${Math.round(q.y / 90)}`; })).size, id).toBeGreaterThan(3);
  });
});

describe('the flood', () => {
  it('comes with a warning every few rounds, and goes away again', () => {
    const g = run(1);
    g.calm = true;
    g.round = FLOOD.every;
    const levels: number[] = [];
    for (let i = 0; i < 60 * 95; i++) { g.update(STEP, idle()); levels.push(g.arena.tide); }
    expect(Math.max(...levels.slice(0, FLOOD.warn * 60 - 2))).toBe(0);
    expect(Math.max(...levels)).toBe(1);
    expect(levels[levels.length - 1]).toBe(0);
    // It never jumps.
    for (let i = 1; i < levels.length; i++) expect(Math.abs(levels[i] - levels[i - 1])).toBeLessThan(0.03);
  });
  it.each(SEEDS)('carries nobody off and shuts nobody in: seed %i', (seed) => {
    const { map, arena } = make(seed), rng = new Rng(seed), t = map.terrain!, foot = arena.footprint();
    const start = { ...map.start };
    arena.flood(start.x, start.y);
    // Everywhere the player could have walked to, with every blockage cleared.
    const at = Math.floor(start.y / 20) * arena.cols + Math.floor(start.x / 20), walked = new Set([at]);
    for (const c of walked) for (const o of [c - 1, c + 1, c - arena.cols, c + arena.cols]) if (foot.free[o]) walked.add(o);
    let tried = 0, pinned = 0;
    for (let i = 0; i < 4000 && tried < 60; i++) {
      const p = { x: Math.floor(rng.range(60, map.w - 60) / 20) * 20 + 10, y: Math.floor(rng.range(60, map.h - 60) / 20) * 20 + 10 }, cell = Math.floor(p.y / 20) * arena.cols + Math.floor(p.x / 20);
      // Nobody can be standing inside a blockage that is still closed.
      if (map.blocks.some((b) => b.gate && blockDistance(b, p.x, p.y) < 14) || !walked.has(cell) || t.flood![Math.floor(p.y / 10) * t.cols + Math.floor(p.x / 10)] < 20 ) continue;
      tried++;
      for (let k = 0; k < 5; k++) arena.push(p, 12);
      for (let k = 0; k <= 16 * 60; k++) {
        arena.setTide(k / (16 * 60), [p]);
        const was = { ...p };
        arena.push(p, 12);
        expect(Math.hypot(p.x - was.x, p.y - was.y), 'moved gently').toBeLessThan(20);
      }
      // Left alone he is either on dry ground or stuck in the water, and from there he can still walk to dry ground.
      const dry = () => arena.field('walk', p.x, p.y) >= 11;
      if (!dry()) {
        pinned++;
        const cell = 20, from = [Math.floor(p.x / cell), Math.floor(p.y / cell)], queue = [-1, 0, 1].flatMap((v) => [-1, 0, 1].map((u) => [from[0] + u, from[1] + v])).filter(([x, y]) => foot.free[y * arena.cols + x]), seen = new Set(queue.map((q) => q.join()));
        let out = false;
        for (const [x, y] of queue) {
          const q = { x: (x + 0.5) * cell, y: (y + 0.5) * cell };
          if (arena.field('walk', q.x, q.y) >= 12) { out = true; break; }
          for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = [x + u, y + v].join(); if (!seen.has(k) && foot.free[(y + v) * arena.cols + x + u]) { seen.add(k); queue.push([x + u, y + v]); } }
        }
        // In a corner too tight for the grid, he has to be able to walk out of it.
        for (let k = 0; k < 16 && !out; k++) {
          const q = { ...p }, a = k * Math.PI / 8;
          for (let i = 0; i < 240; i++) { q.x += Math.cos(a) * 1.25; q.y += Math.sin(a) * 1.25; arena.push(q, 12); }
          out = Math.hypot(q.x - p.x, q.y - p.y) > 60;
        }
        expect(out, `no way out at ${p.x | 0},${p.y | 0}`).toBe(true);
      }
      arena.flood(p.x, p.y);
      expect(arena.reachable(start.x, start.y), 'nothing can come for him').toBe(true);
      arena.setTide(0);
    }
    expect(tried).toBeGreaterThan(30);
    expect(pinned / tried).toBeLessThan(0.85);
  }, 60000);
  it.each(SEEDS)('leaves no dry patch without a way out that can be waded: seed %i', (seed) => {
    const { map, arena } = make(seed), W = Math.floor(map.w / 10), H = Math.floor((map.over?.y ?? map.h) / 10), at = (i: number) => ({ x: (i % W + 0.5) * 10, y: (Math.floor(i / W) + 0.5) * 10 });
    for (const shut of [true, false]) {
      const free = new Uint8Array(W * H).fill(1);
      for (const b of map.blocks) if (shut || !b.gate) {
        const far = Math.hypot(b.hw, b.hh) + b.r + 12;
        for (let y = Math.max(0, Math.floor((b.y - far) / 10)); y < Math.min(H, (b.y + far) / 10); y++) for (let x = Math.max(0, Math.floor((b.x - far) / 10)); x < Math.min(W, (b.x + far) / 10); x++) if (blockDistance(b, x * 10 + 5, y * 10 + 5) < 11.9) free[y * W + x] = 0;
      }
      /** Which stretch of ground each cell belongs to. */
      const parts = () => {
        const id = new Int32Array(W * H).fill(-1), ok = (i: number) => free[i] === 1 && arena.field('walk', at(i).x, at(i).y) >= 11.9, open = id.map((_, i) => ok(i) ? 1 : 0);
        for (let s = 0; s < id.length; s++) if (open[s] && id[s] < 0) { const q = [s]; id[s] = s; for (const c of q) for (const o of [c - 1, c + 1, c - W, c + W]) if (open[o] && id[o] < 0) { id[o] = s; q.push(o); } }
        return id;
      };
      const low = parts();
      arena.setTide(1);
      const high = parts();
      arena.setTide(0);
      const into = new Map<number, Map<number, number>>();
      for (let i = 0; i < low.length; i++) if (low[i] >= 0 && high[i] >= 0) { const m = into.get(low[i]) ?? new Map(); m.set(high[i], (m.get(high[i]) ?? 0) + 1); into.set(low[i], m); }
      const cut = [...into.values()].flatMap((m) => [...m].sort((a, b) => b[1] - a[1]).slice(1)).map(([i, n]) => `${n} cells at ${at(i).x},${at(i).y}`);
      expect(cut, `shut ${shut}`).toEqual([]);
    }
  }, 30000);
  it.each(SEEDS)('anyone can walk out of every house in high water, and sees a flood lamp from it: seed %i', (seed) => {
    const { map } = make(seed), g = new Game(seed, 1, () => structuredClone(map)), { arena, player: p } = g, W = Math.floor(map.w / 10), foot = map.over?.y ?? map.h;
    const street = map.places!.find((q) => q.id === 'street')!, lamps = floodLamps(map);
    const rooms = map.lamps.filter((l) => l.y < foot && Math.abs(l.x - street.x) < street.rx && Math.abs(l.y - street.y) < street.ry && map.paint.some((f) => f.roof && Math.hypot(f.x - l.x, f.y - l.y) < 60));
    expect(rooms.length).toBeGreaterThan(3);
    g.calm = true;
    arena.setTide(1); arena.setTide(1);
    const solid = arena.map.blocks.filter((b) => Math.abs(b.x - street.x) < 1500 && Math.abs(b.y - street.y) < 1500);
    const at = (i: number) => ({ x: (i % W + 0.5) * 10, y: (Math.floor(i / W) + 0.5) * 10 }), known = new Map<number, boolean>();
    const ok = (i: number) => { if (!known.has(i)) { const q = at(i); known.set(i, arena.field('walk', q.x, q.y) >= 12 && !solid.some((b) => blockDistance(b, q.x, q.y) < 12)); } return known.get(i)!; };
    for (const l of rooms) {
      expect(lamps.some((q) => Math.hypot(q.x - l.x, q.y - l.y) < 420), 'a lamp in sight').toBe(true);
      const start = [0, 1, 2, 3, 4, 5].flatMap((r) => [0, 1, 2, 3, 4, 5, 6, 7].map((k) => Math.floor((l.y + Math.sin(k) * r * 9) / 10) * W + Math.floor((l.x + Math.cos(k) * r * 9) / 10))).find(ok)!;
      const from = new Map([[start, -1]]);
      let end = -1;
      for (const c of from.keys()) { const q = at(c); if (Math.hypot(q.x - l.x, q.y - l.y) > 700) { end = c; break; } for (const o of [c - 1, c + 1, c - W, c + W]) if (!from.has(o) && ok(o)) from.set(o, c); }
      expect(end, `shut in at ${Math.round(l.x)},${Math.round(l.y)}`).toBeGreaterThan(0);
      const way: number[] = [];
      for (let c = end; c >= 0; c = from.get(c)!) way.unshift(c);
      Object.assign(p, at(start));
      let next = 0;
      for (let i = 0; i < 60 * 40 && next < way.length; i++) {
        while (next < way.length && Math.hypot(at(way[next]).x - p.x, at(way[next]).y - p.y) < 9) next++;
        if (next < way.length) { const q = at(way[next]), d = Math.hypot(q.x - p.x, q.y - p.y); g.update(STEP, { ...idle(), mx: (q.x - p.x) / d, my: (q.y - p.y) / d, move: 1 }); arena.setTide(1); }
      }
      expect(next, `stuck at ${Math.round(p.x)},${Math.round(p.y)}`).toBe(way.length);
    }
  }, 30000);
  it('nobody can wade or dodge into high water', () => {
    const g = run(3), p = g.player, rng = new Rng(4), { arena } = g;
    g.calm = true;
    // Twice, so that it stands rather than rises.
    arena.setTide(1);
    arena.setTide(1);
    let a = 0;
    for (let i = 0; i < 60 * 120; i++) {
      if (i % 50 === 0) a = rng.range(0, 6.28);
      g.update(STEP, { ...idle(), mx: Math.cos(a), my: Math.sin(a), move: 1, dodge: i % 90 === 0 });
      expect(arena.field('walk', p.x, p.y)).toBeGreaterThan(3);
    }
  }, 30000);
  it('floats up a way along the river that is not there at low water', () => {
    for (const seed of SEEDS) {
      const { map, arena } = make(seed);
      for (const line of map.rafts!) {
        expect(line.filter((p) => arena.field('walk', p.x, p.y) < 0).length / line.length).toBeGreaterThan(0.3);
        arena.setTide(1);
        for (let k = 0; k < line.length; k += 3) {
          const p = line[k], blocked = map.blocks.filter((b) => !b.gate && blockDistance(b, p.x, p.y) < 12).map((b) => b.kind);
          expect(arena.field('walk', p.x, p.y), `seed ${seed} ${k}/${line.length}`).toBeGreaterThan(11);
          expect(blocked, `seed ${seed} ${k}/${line.length}`).toEqual([]);
        }
        arena.setTide(0);
      }
    }
  });
  it('logs stay up under whoever is standing on them', () => {
    const g = run(2), line = g.arena.map.rafts![0], p = g.player;
    g.calm = true;
    tide(g).begin();
    for (let i = 0; i < 60 * 40; i++) g.update(STEP, idle());
    Object.assign(p, line[Math.floor(line.length / 2)]);
    const at = { x: p.x, y: p.y };
    for (let i = 0; i < 60 * 70; i++) g.update(STEP, idle());
    expect(Math.hypot(p.x - at.x, p.y - at.y)).toBeLessThan(2);
    Object.assign(p, g.arena.map.start);
    for (let i = 0; i < 10; i++) g.update(STEP, idle());
    expect(g.arena.tide).toBe(0);
    expect(g.arena.field('walk', at.x, at.y)).toBeLessThan(0);
  }, 30000);
});
