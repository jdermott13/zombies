import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/math';
import { BARGE, Barge, CROWD, GRIP, OVER } from '../src/game/barge';
import { Game, idle, type Commands, type Event } from '../src/game/game';
import { HULL, beam } from '../src/map/deck';
import { generate } from '../src/map/generate';
import { blockDistance, loftAt, type WorldMap } from '../src/map/world';
import { landing } from '../src/maps/landing';
import { Tide } from '../src/game/tide';
import { upgradesFor } from '../src/game/upgrades';
import { reader } from './survive';

const STEP = 1 / 60, SEEDS = [1, 2, 3, 4];
const maps = new Map<number, WorldMap>();
const make = (seed: number) => { if (!maps.has(seed)) maps.set(seed, generate(landing, new Rng(seed)).map); return structuredClone(maps.get(seed)!); };
const run = (seed: number, round = BARGE.round) => { const g = new Game(seed, round, () => make(seed)); return { g, b: g.parts.find((q): q is Barge => q instanceof Barge)!, log: [] as Event[] }; };
type Run = ReturnType<typeof run>;
/** Lets time pass without anything being able to kill the player. */
const wait = ({ g, log }: Run, seconds: number, each?: () => void, play: (g: Game) => Commands = idle) => { for (let i = 0; i < seconds * 60 && !g.over; i++) { g.player.hp = 5; g.update(STEP, play(g)); each?.(); log.push(...g.events.splice(0)); } };
/** Everywhere on foot that the barge can be reached from. */
const quay = ({ g, b }: Run) => {
  const { arena } = g, hull = arena.map.blocks.find((q) => q.kind === 'scow')!, { free } = arena.footprint(), out: { x: number; y: number }[] = [];
  for (let y = hull.y - 220; y < hull.y + 220; y += 20) for (let x = hull.x - 440; x < hull.x + 440; x += 20) {
    const at = { x: (Math.floor(x / 20) + 0.5) * 20, y: (Math.floor(y / 20) + 0.5) * 20 };
    if (at.y < 0 || at.y > arena.map.over!.y || !free[Math.floor(at.y / 20) * arena.cols + Math.floor(at.x / 20)] || !arena.reachable(at.x, at.y)) continue;
    Object.assign(g.player, at);
    if (b.use() && !g.near && !g.barrier) out.push(at);
  }
  return out;
};
const aboard = (r: Run) => { wait(r, 2.2); r.g.foes = []; r.g.arena.flood(r.g.player.x, r.g.player.y); const at = quay(r); Object.assign(r.g.player, at[Math.floor(at.length / 2)]); r.g.scrip = BARGE.price; r.g.offer!.act(); wait(r, 0.7); };

describe('the barge at the dock', () => {
  it.each(SEEDS)('lies clear of everything and can be reached from the dock: seed %i', (seed) => {
    const r = run(seed), { g, b } = r, { map } = g.arena, hull = map.blocks.find((q) => q.kind === 'scow')!, deck = map.over!.deck!;
    for (let u = -HULL.long; u <= HULL.long; u += 10) for (let v = -beam(u); v <= beam(u); v += 10) expect(g.arena.field('hard', hull.x + u * deck.way, hull.y + v), `${u},${v}`).toBeLessThan(0);
    expect(hull.y - HULL.wide).toBeGreaterThanOrEqual(0);
    expect(hull.y + HULL.wide).toBeLessThanOrEqual(map.over!.y);
    // Every way across is opened first, since by then they will have been.
    for (const gate of [...map.gates]) g.arena.open(gate);
    g.arena.flood(map.start.x, map.start.y);
    expect(quay(r).length).toBeGreaterThan(1);
    expect(b.phase).toBe('aground');
  }, 30000);
  it('has no place on its deck that is cut off, and none too tight to leave', () => {
    const { g, b } = run(1), { arena } = g, deck = b.deck!, { free } = arena.footprint(), at = b.spot(0, 30);
    arena.flood(at.x, at.y);
    let n = 0;
    free.forEach((ok, i) => { const x = (i % arena.cols + 0.5) * 20, y = (Math.floor(i / arena.cols) + 0.5) * 20; if (!ok || y < deck.y) return; n++; if (b.measure({ x, y }).u < 240) expect(arena.reachable(x, y), JSON.stringify(b.measure({ x, y }))).toBe(true); });
    expect(n).toBeGreaterThan(120);
  });
});
describe('the river under it', () => {
  it.each(SEEDS)('leaves the logs, the zip lines and the quay alone, high water or low: seed %i', (seed) => {
    const { g } = run(seed), { arena } = g, { map } = arena, hull = map.blocks.find((q) => q.kind === 'scow')!;
    for (const level of [0, 1]) {
      arena.setTide(level); arena.setTide(level);
      for (const p of (map.rafts ?? []).flat()) expect(blockDistance(hull, p.x, p.y)).toBeGreaterThan(30);
      for (const l of map.over!.lines) for (const p of [l.to, l.land]) expect(loftAt(map, p) ? 999 : blockDistance(hull, p.x, p.y)).toBeGreaterThan(30);
      for (let u = -HULL.long; u <= HULL.long; u += 10) for (const v of [-beam(u), beam(u)]) expect(arena.field('hard', hull.x + u * map.over!.deck!.way, hull.y + v)).toBeLessThan(0);
    }
  }, 30000);
  it('never carries anyone over a rail as it rises, on the deck or upstairs', () => {
    const against = (r: Run, floor: object, at: { x: number; y: number }, way: number) => {
      const { g } = r, { map } = g.arena;
      const tide = g.parts.find((q): q is Tide => q instanceof Tide)!;
      Object.assign(g.player, at); g.calm = true; tide.begin();
      let i = 0;
      wait(r, 26, () => { i++; if (loftAt(map, g.player) !== floor || g.arena.field('walk', g.player.x, g.player.y) < 2) throw new Error(`over the rail at ${JSON.stringify(g.player)}, water ${g.arena.tide}`); }, () => ({ ...idle(), my: way, mx: Math.sin(i / 40) * 0.3, move: 1, dodge: i % 50 === 0 }));
      expect(g.arena.tide).toBe(1);
      wait(r, 70);
    };
    const high = run(1), { arena } = high.g, { map } = arena, { free } = arena.footprint(), up = map.over!.floors.find((f) => f.id === 'warehouse')!;
    // As far from the stairs as it goes, so that nobody simply walks down them.
    const flights = map.over!.stairs.filter((f) => map.over!.floors[f.loft] === up), far = (q: { x: number; y: number }) => Math.min(...flights.map((f) => Math.hypot(f.x + up.dx - q.x, f.y + up.dy - q.y)));
    const spot = [...free.keys()].filter((i) => free[i]).map((i) => ({ x: (i % arena.cols + 0.5) * 20, y: (Math.floor(i / arena.cols) + 0.5) * 20 })).filter((q) => loftAt(map, q) === up).reduce((p, q) => far(q) > far(p) ? q : p);
    against(high, up, spot, -1);
    against(high, up, spot, 1);
    const r = run(1);
    aboard(r);
    expect(r.g.deck).toBe(r.b.deck);
    against(r, r.b.deck!, { x: r.g.player.x, y: r.g.player.y }, 1);
  }, 60000);
});
describe('the ride', () => {
  it('stays put while the river is out', () => {
    const r = run(1); wait(r, 2.2); r.g.foes = []; Object.assign(r.g.player, quay(r)[0]); r.g.scrip = 9e4;
    r.g.arena.ebb = 0.4; expect(r.g.offer?.blocked).toBe(true);
    r.g.arena.ebb = 0; expect(r.g.offer?.blocked).toBe(false);
  });
  it.each([['rifle', 'hatchet'], ['nailGun', 'hatchet'], ['rifle', 'fellingAxe'], ['nailGun', 'fellingAxe']] as const)('can be lived through with the blade alone by someone who heeds every warning: %s and %s', (gun, blade) => {
    let died = 0;
    for (const seed of [1, 2, 3]) {
      const r = run(1), { g } = r, rng = new Rng(seed);
      g.arsenal.equip({ gun, blade });
      for (const w of ['rifle', 'hatchet'] as const) { const of = [...upgradesFor(w)]; for (let i = 0; i < 3; i++) g.arsenal.add(of[Math.floor(rng.next() * of.length)]); }
      aboard(r);
      for (let i = 0; i < (BARGE.ride + 5) * 60 && !g.over; i++) { g.update(STEP, reader(g)); g.events.length = 0; }
      if (!g.escaped) died++;
    }
    expect(died).toBeLessThan(2);
  }, 90000);
  it('waits for its round, and is paid for once', () => {
    const early = run(1, BARGE.round - 1);
    early.g.scrip = 9e4; wait(early, 3); early.g.foes = [];
    Object.assign(early.g.player, quay(early)[0]);
    expect(early.g.offer?.blocked).toBe(true);
    const r = run(1); wait(r, 2.2); r.g.foes = []; Object.assign(r.g.player, quay(r)[0]);
    r.g.scrip = BARGE.price - 1; expect(r.g.offer?.blocked).toBe(true);
    r.g.scrip = BARGE.price + 10; r.g.offer!.act();
    expect(r.g.scrip).toBe(10);
    expect(r.g.offer).toBeUndefined();
    wait(r, 0.7);
    expect(r.b.phase).toBe('adrift');
    expect(r.g.loft).toBe(r.b.deck);
  }, 30000);
  it.each(SEEDS)('carries him to the bend past nothing it would hit, and nobody appears in view: seed %i', (seed) => {
    const r = run(seed), { g, b } = r;
    aboard(r);
    const deck = b.deck!, seen = new Set<object>(g.foes), rng = new Rng(seed);
    let a = 0, last = { x: b.at.x, y: b.at.y }, focus = { ...g.focus }, most = 0, came = 0, tight = 99;
    const hold = new Map<object, number>(), shown = new Map<object, number>(), faults = new Set<string>(), must = (ok: boolean, what: string) => { if (!ok) faults.add(what); };
    wait(r, BARGE.ride + 5, () => {
      const t = Math.round(b.clock * 60);
      if (t % 45 === 0) a = rng.range(0, 6.28);
      if (g.over) return;
      must(loftAt(g.arena.map, g.player) === deck, 'left the deck');
      must(g.arena.field('walk', g.player.x, g.player.y) > 2, 'over the side');
      must(Math.hypot(b.at.x - last.x, b.at.y - last.y) < 0.6, 'the barge jumped');
      last = { x: b.at.x, y: b.at.y };
      const now = { ...g.focus }; must(Math.hypot(now.x - focus.x, now.y - focus.y) < 9, 'the picture jumped'); focus = now;
      for (const f of g.foes) {
        if (!seen.has(f)) { seen.add(f); came++; must(!!f.risen || !g.seen(f), `${f.kind} appeared in view`); }
        if (f.led && g.seen(f)) shown.set(f, (shown.get(f) ?? 0) + STEP);
        if (!f.led && loftAt(g.arena.map, f) === deck && !hold.has(f) && !f.risen) must((shown.get(f) ?? 0) >= GRIP + OVER - 0.1, `${f.kind} came aboard unseen`);
        must(loftAt(g.arena.map, f) !== deck || !!f.led || g.arena.field('hard', f.x, f.y) > 0, `${f.kind} walked off`);
      }
      for (const k of g.corpses) must(k.y < deck.y || k.y > g.arena.map.h || g.arena.field('walk', k.x, k.y) > -5, 'a body lies on the air beside the deck');
      most = Math.max(most, g.foes.length);
      if (t % 20 === 0) for (let u = -300; u <= 300; u += 30) for (const v of [-beam(u), beam(u)]) { const x = b.at.x + u * deck.way, y = b.at.y + v; if (x > 0 && x < g.arena.map.w) { const t = g.arena.map.terrain!, row = Math.max(0, Math.min(g.arena.map.over!.y / 10 - 1, Math.floor(y / 10))); tight = Math.min(tight, -t.hard[row * t.cols + Math.floor(x / 10)]); } }
      // Whoever has been aboard a few seconds is dealt with, so the next can come.
      for (const f of [...g.foes]) if (!f.led) { const age = (hold.get(f) ?? 0) + STEP; hold.set(f, age); if (age > 4) g.damage(f, { n: 1e4, a: 0, zone: 'body', side: 1, blade: false }); }
    }, () => ({ ...idle(), mx: Math.cos(a), my: Math.sin(a), move: 1, dodge: Math.round(b.clock * 60) % 100 === 0 }));
    expect([...faults]).toEqual([]);
    expect(g.escaped).toBe(true);
    expect(r.log.some((e) => e.t === 'clear' || e.t === 'round' && e.n > BARGE.round)).toBe(false);
    expect(came).toBeGreaterThan(60);
    expect(most).toBeLessThanOrEqual(Math.max(...CROWD) + 8);
    expect(tight).toBeGreaterThan(0);
  }, 60000);
});
