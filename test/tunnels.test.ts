import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Rng } from '../src/core/math';
import { arrive as bring } from '../src/game/boss';
import { Escape } from '../src/game/escape';
import { Game, idle, type Commands, type Event, type Foe } from '../src/game/game';
import { drawn, overhead } from '../src/game/scenery';
import { Tunnels } from '../src/game/tunnels';
import { grant } from '../src/game/unlocks';
import { generate } from '../src/map/generate';
import { SEAM, sound } from '../src/map/dig';
import { FIELD, blockDistance, type WorldMap } from '../src/map/world';
import { camp } from '../src/maps/camp';
import { human, masher, reader } from './survive';

const STEP = 1 / 60, SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];
const maps = new Map<string, WorldMap>();
const make = (seed: number, on = true) => {
  const key = `${seed}${on}`;
  if (!maps.has(key)) { grant(...(on ? ['tunnels' as const] : [])); maps.set(key, generate(camp, new Rng(seed)).map); grant('tunnels'); }
  return maps.get(key)!;
};
beforeAll(() => grant('tunnels'));
afterAll(() => grant());
const run = (seed: number, round = 1) => {
  const g = new Game(seed, round, () => structuredClone(make(seed))), t = g.parts.find((q) => q instanceof Tunnels)!;
  return { g, t, hatches: g.arena.map.below!.hatches, log: [] as Event[] };
};
type Run = ReturnType<typeof run>;
const wait = ({ g, log }: Run, seconds: number, each?: () => void, player: (g: Game) => Commands = idle) => {
  for (let i = 0; i < seconds * 60 && !g.over; i++) { g.player.hp = 5; g.update(STEP, player(g)); each?.(); log.push(...g.events.splice(0)); }
};
const stand = ({ g, hatches }: Run, i: number, side: 'top' | 'foot') => { Object.assign(g.player, hatches[i][side].stand); g.resettle(); };
const press = ({ g }: Run) => { const o = g.offer; if (o && !o.blocked) o.act(); };
/** Down the hatch at once, already paid for. */
const below = (r: Run, i = 0) => { stand(r, i, 'top'); r.g.scrip = 1e4; press(r); press(r); wait(r, 1.6); };

describe('the tunnels', () => {
  it('are not there at all until they are unlocked, and change nothing above', () => {
    for (const seed of [1, 2, 3]) {
      const off = make(seed, false), on = make(seed), y = on.below!.y;
      expect(off.below).toBeUndefined();
      expect(y).toBe(off.h);
      expect(on.start).toEqual(off.start);
      expect(on.gates).toEqual(off.gates);
      // Barricades are put up last of all, clear of any hatch, so they and the stumps cleared for them can differ.
      const same = (b: { kind: string }) => !['stack', 'gapTrestle', 'stump'].includes(b.kind);
      expect(on.blocks.filter((b) => b.y < y && !b.kind.startsWith('hatch') && same(b))).toEqual(off.blocks.filter(same));
      expect(on.decor.filter((b) => b.y < y)).toEqual(off.decor);
      expect(on.terrain!.walk.slice(0, off.terrain!.walk.length)).toEqual(off.terrain!.walk);
    }
  }, 60000);
  it('are dug under every camp, with at least two hatches that move from run to run', () => {
    const at = new Set<string>();
    for (const seed of SEEDS) {
      const m = make(seed), { hatches } = m.below!;
      expect(sound(m)).toBe(true);
      expect(hatches.length).toBeGreaterThanOrEqual(2);
      expect(hatches.length).toBeLessThanOrEqual(3);
      for (const h of hatches) at.add(m.places.find((p) => Math.hypot((h.top.block.x - p.x) / p.rx, (h.top.block.y - p.y) / p.ry) < 1)!.id);
    }
    expect(at.size).toBeGreaterThan(2);
  }, 60000);
  it('the same seed always digs the same', () => { expect(generate(camp, new Rng(3)).map).toEqual(make(3)); }, 20000);
  it.each(SEEDS)('there is always a second way round: seed %i', (seed) => {
    const { g, hatches } = run(seed), { arena } = g, from = hatches[0].foot.stand, y = arena.map.below!.y;
    // Stopping up any one spot of the way between two shafts still leaves another.
    for (let i = 1; i < hatches.length; i++) for (let k = 1; k < 24; k++) {
      const main = arena.map.below!.galleries[0], a = hatches[0].foot.block.x, b = hatches[i].foot.block.x, x = a + (b - a) * k / 24, p = main.reduce((u, v) => Math.abs(v.x - x) < Math.abs(u.x - x) ? v : u);
      if (k % 3) continue;
      const m = structuredClone(make(seed));
      m.blocks.push({ kind: 'crate', x: p.x, y: p.y, hw: 8, hh: 95, r: 0 });
      const shut = new Game(1, 1, () => m).arena;
      shut.flood(from.x, from.y);
      expect(shut.reachable(hatches[i].foot.stand.x, hatches[i].foot.stand.y), `blocked at ${p.x | 0},${(p.y - y) | 0}`).toBe(true);
    }
  }, 60000);
  it.each(SEEDS)('rock is seen wherever it stops you, and stops every bullet: seed %i', (seed) => {
    const { g } = run(seed), { arena } = g, m = arena.map, t = m.terrain!, y = m.below!.y, from = Math.ceil((y + SEAM) / FIELD) * t.cols;
    let odd = 0;
    for (let i = from; i < t.walk.length; i++) {
      const rock = t.pixels[i * 4 + 2] / 255;
      if (t.walk[i] < -6 !== rock > 0.58 && Math.abs(t.walk[i] + 6) > 1) odd++;
    }
    expect(odd).toBe(0);
    const rng = new Rng(seed), floor = m.below!.galleries.flat();
    for (let i = 0; i < 400; i++) {
      const p = floor[Math.floor(rng.next() * floor.length)], a = rng.range(0, 6.283), d = arena.ray(p.x, p.y, Math.cos(a), Math.sin(a), 1500), x = p.x + Math.cos(a) * d, q = p.y + Math.sin(a) * d;
      expect(q).toBeGreaterThan(y + SEAM);
      expect(arena.field('walk', x, q)).toBeGreaterThan(-45);
    }
  }, 30000);
  it.each(SEEDS)('there is room to walk past everything: seed %i', (seed) => {
    const m = make(seed), { arena } = run(seed).g, solid = m.blocks.filter((b) => b.y > m.below!.y && b.kind !== 'face');
    // Along the middle of every gallery, a man fits somewhere across it.
    for (const l of m.below!.galleries) for (let k = 4; k < l.length - 5; k++) {
      const p = l[k], q = l[k + 1], a = Math.atan2(q.y - p.y, q.x - p.x) + Math.PI / 2;
      let best = 0, now = 0;
      for (let d = -130; d <= 130; d += 3) { const x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d; now = arena.field('walk', x, y) > 0 && solid.every((b) => Math.abs(b.x - x) > 120 || Math.abs(b.y - y) > 120 || blockDistance(b, x, y) > 0) ? now + 3 : 0; best = Math.max(best, now); }
      expect(best, `${p.x | 0},${p.y | 0}`).toBeGreaterThanOrEqual(46);
    }
  });
  it('everything in them has a finished drawing, and only posts cover people', () => {
    for (const seed of SEEDS) { const m = make(seed); for (const b of [...m.blocks, ...m.decor]) if ((b.y > m.below!.y || b.kind === 'hatch') && !m.stations.some((o) => o.id === b.kind)) expect(drawn(b.kind), b.kind).toBe(true); }
    for (const kind of ['hatch', 'hatchOpen', 'shaft', 'shaftOpen']) { expect(drawn(kind)).toBe(true); expect(overhead(kind)).toBe(false); }
  });
});

describe('hatches', () => {
  it('cost their price once, from either side, and are free both ways after', () => {
    const r = run(1), { g, hatches } = r, { price } = hatches[0];
    stand(r, 0, 'top');
    g.scrip = price - 1;
    expect(g.offer?.blocked).toBe(true);
    press(r);
    g.scrip = price + 5;
    press(r);
    expect([g.scrip, hatches[0].open]).toEqual([5, true]);
    press(r); wait(r, 1.6);
    expect(g.below).toBe(true);
    g.scrip = price;
    stand(r, 1, 'foot'); press(r);
    expect([g.scrip, hatches[1].open]).toEqual([0, true]);
    press(r); wait(r, 1.6);
    expect(g.below).toBe(false);
    expect(Math.hypot(g.player.x - hatches[1].top.stand.x, g.player.y - hatches[1].top.stand.y)).toBeLessThan(40);
    expect(g.dim).toBe(0);
  });
  it('a blow knocks him off before he has hold of the ladder', () => {
    const r = run(1), { g, hatches } = r;
    stand(r, 0, 'top'); hatches[0].open = true;
    press(r);
    expect(r.t.travelling).toBe(true);
    for (let i = 0; i < 6; i++) g.update(STEP, idle());
    g.player.hp--;
    g.update(STEP, idle());
    expect(r.t.travelling).toBe(false);
    wait(r, 1.5);
    expect(g.below).toBe(false);
  });
  it('whoever is at his heels comes through after him, one at a time, both ways', () => {
    for (const side of ['top', 'foot'] as const) {
      const r = run(2, 4), { g, hatches } = r;
      stand(r, 0, side); hatches[0].open = true;
      g.toSpawn = 0; g.foes.length = 0;
      g.toSpawn = 8;
      wait(r, 0.1);
      while (g.foes.length < 4) wait(r, 0.5);
      g.toSpawn = 0; g.foes.length = 4;
      const s = hatches[0][side].stand;
      Object.assign(g.player, s);
      g.foes.forEach((f, i) => Object.assign(f, { x: s.x + (i - 1.5) * 34, y: s.y + 70 + i, kind: 'shambler' }));
      press(r);
      const out: number[] = [], up = side === 'foot';
      let time = 0;
      wait(r, 6, () => { time += STEP; g.player.safe = 1; const n = g.foes.filter((f) => f.climb === undefined && (f.y < g.arena.map.below!.y) === up && g.below !== up).length; if (n > out.length) out.push(time); });
      expect(g.below).toBe(!up);
      expect(out.length).toBe(4);
      for (let i = 1; i < 4; i++) expect(out[i] - out[i - 1]).toBeGreaterThan(0.3);
    }
  });
  it('nobody else is left behind on the other floor, and nobody appears in view', () => {
    for (const seed of [1, 2, 3, 4]) {
      const r = run(seed, 6), { g } = r;
      wait(r, 12);
      below(r);
      let last = new Map<Foe, { x: number; y: number }>();
      wait(r, 12, () => {
        for (const f of g.foes) { const was = last.get(f); if (was && f.climb === undefined && Math.hypot(was.x - f.x, was.y - f.y) > 60) expect(g.seen(f)).toBe(false); }
        last = new Map(g.foes.map((f) => [f, { x: f.x, y: f.y }]));
      });
      expect(g.foes.length).toBeGreaterThan(0);
      expect(g.foes.filter((f) => f.y < g.arena.map.below!.y)).toEqual([]);
    }
  }, 30000);
  it('going up and down for ever is no way to stay out of reach', () => {
    let hurt = 0;
    for (const seed of [1, 2, 3, 4]) {
      const r = run(seed, 6);
      r.hatches[0].open = true;
      stand(r, 0, 'top');
      wait(r, 60, () => { if (!r.t.travelling && r.g.time > 3) press(r); });
      hurt += r.log.filter((e) => e.t === 'hurt').length;
    }
    expect(hurt / 4).toBeGreaterThan(3);
  }, 60000);
  it('standing at the foot of one is no safer than anywhere else', () => {
    const r = run(3, 4);
    below(r);
    wait(r, 40);
    expect(r.log.filter((e) => e.t === 'hurt').length).toBeGreaterThan(6);
  }, 30000);
});

describe('a night spent below', () => {
  it('rounds go on, and end, without going back up', () => {
    for (const seed of [1, 2, 3]) {
      const r = run(seed);
      below(r);
      wait(r, 150, undefined, reader);
      expect(r.g.below).toBe(true);
      expect(r.g.round).toBeGreaterThan(2);
    }
  }, 60000);
  it('is about as hard as one above, for the careful and the careless', () => {
    const rate = (under: boolean, player: (g: Game) => Commands) => {
      let hits = 0, time = 0;
      for (const seed of [1, 2, 3, 4, 5, 6]) {
        const r = run(seed, 5);
        if (under) below(r);
        r.log.length = 0;
        wait(r, 60, () => { if (r.g.round === 5 && r.g.toSpawn < 5) r.g.toSpawn = 20; }, player);
        hits += r.log.filter((e) => e.t === 'hurt').length; time += 1;
      }
      return hits / time;
    };
    const table = [reader, human, masher].map((p) => [rate(false, p), rate(true, p)]);
    if (process.env.SHOW) process.stdout.write(`${JSON.stringify(table)}\n`);
    for (const [up, down] of table) { expect(down).toBeLessThan(up * 1.6 + 1.5); expect(down).toBeGreaterThan(up * 0.5 - 1.5); }
  }, 120000);
  it('the boss finds a way down, and is never left waiting above', () => {
    for (const seed of [1, 2, 3, 4]) {
      const r = run(seed, 10), { g } = r;
      g.solo = true;
      bring(g);
      const f = g.foes.find((o) => o.boss)!;
      wait(r, 2);
      below(r);
      wait(r, 25);
      expect(f.y).toBeGreaterThan(g.arena.map.below!.y);
      expect(r.log.some((e) => e.t === 'haul' && e.what === 'tell')).toBe(true);
      expect(g.arena.field('walk', f.x, f.y)).toBeGreaterThan(0);
      stand(r, 0, 'foot'); press(r); wait(r, 25);
      expect(g.below).toBe(false);
      expect(f.y).toBeLessThan(g.arena.map.below!.y);
    }
  }, 60000);
  it('an engine left warming goes on warming', () => {
    const r = run(1, 9), e = r.g.parts.find((q) => q instanceof Escape)!;
    wait(r, 1);
    e.phase = 'warming' as typeof e.phase;
    below(r);
    const was = e.clock;
    wait(r, 5);
    expect(e.clock).not.toBe(was);
  }, 20000);
});
