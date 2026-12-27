import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/math';
import { ESCAPE, Escape } from '../src/game/escape';
import { Game, idle, type Event } from '../src/game/game';
import { generate } from '../src/map/generate';
import { blockDistance } from '../src/map/world';
import { Plan } from '../src/map/plan';
import { camp } from '../src/maps/camp';
import { loading } from '../src/maps/camp/loading';

const STEP = 1 / 60;
const run = (seed: number, round = ESCAPE.round) => {
  const g = new Game(seed, round, (rng) => generate(camp, rng).map), e = g.parts.find((q) => q instanceof Escape)!;
  return { g, e, log: [] as Event[] };
};
type Run = ReturnType<typeof run>;
/** Lets time pass without anything being able to kill the player. */
const wait = ({ g, log }: Run, seconds: number, each?: () => void) => {
  for (let i = 0; i < seconds * 60 && !g.over; i++) { g.player.hp = 5; g.update(STEP, idle()); each?.(); log.push(...g.events.splice(0)); }
};
/** Puts the player on open ground beside the cab. */
const toCab = ({ g, e }: Run) => {
  const b = e.cab!, spots = [1, -1].map((side) => { const d = b.hh + 24, a = b.a!; return { x: b.x - Math.sin(a) * d * side, y: b.y + Math.cos(a) * d * side }; });
  const at = spots.find((q) => { const p = { ...q }; g.arena.push(p, 12); return Math.hypot(p.x - q.x, p.y - q.y) < 4 && !g.arena.stations.some((o) => Math.hypot(o.x - q.x, o.y - q.y) < 62); });
  if (at) Object.assign(g.player, at);
  return at;
};
const press = ({ g }: Run) => { const o = g.offer; if (o && !o.blocked) o.act(); };
/** Straight to the moment the engine is warm, with the player beside it. */
const warm = (r: Run) => { wait(r, 2.2); toCab(r); r.g.scrip = ESCAPE.price; press(r); r.e.clock = ESCAPE.warm; wait(r, 0.1); r.g.foes = []; toCab(r); };

describe('starting the truck', () => {
  it('stays dead until its round, then costs its price once', () => {
    const early = run(1, ESCAPE.round - 1);
    early.g.scrip = 9e4;
    wait(early, 3);
    toCab(early);
    expect(early.g.offer?.blocked).toBe(true);
    press(early);
    expect(early.e.phase).toBe('dead');

    const r = run(1);
    wait(r, 2.2);
    toCab(r);
    r.g.scrip = ESCAPE.price - 1;
    expect(r.g.offer?.blocked).toBe(true);
    r.g.scrip = ESCAPE.price + 10;
    press(r);
    expect([r.e.phase, r.g.scrip]).toEqual(['warming', 10]);
    press(r);
    expect(r.g.scrip).toBe(10);
  }, 20000);
  it('brings surges with breathers, never ends the round, and warms in the time it says', () => {
    const r = run(2), { g, e } = r;
    wait(r, 2.2);
    toCab(r);
    g.scrip = ESCAPE.price;
    press(r);
    const alive: number[] = [];
    // Kills one infected a second, wherever it is.
    wait(r, ESCAPE.warm - 1, () => { const i = Math.round(e.clock * 60); if (i % 60 === 0) { alive.push(g.foes.length); const f = g.foes[0]; if (f) g.damage(f, { n: 1e4, a: 0, zone: 'body', side: 1, blade: false }); g.corpses.length = 0; } });
    expect(e.phase).toBe('warming');
    expect(r.log.some((q) => q.t === 'clear')).toBe(false);
    expect(g.round).toBe(ESCAPE.round);
    const mean = (a: number, b: number) => alive.slice(a, b).reduce((n, v) => n + v, 0) / (b - a);
    expect(mean(15, 45)).toBeGreaterThan(8);
    expect(mean(150, 163)).toBeGreaterThan(mean(20, 43));
    expect(alive[58]).toBeLessThan(alive[43]);
    wait(r, 1.5);
    expect(e.phase).toBe('ready');
  }, 40000);
  it('dies if nobody comes, lets the round finish, and can be started again', () => {
    const r = run(3);
    warm(r);
    r.e.clock = ESCAPE.idle;
    wait(r, 0.1);
    expect(r.e.phase).toBe('waiting');
    r.g.foes = [];
    wait(r, 13);
    expect(r.log.some((q) => q.t === 'clear')).toBe(true);
    expect(r.g.round).toBe(ESCAPE.round + 1);
    r.g.foes = [];
    toCab(r);
    r.g.scrip = ESCAPE.price;
    press(r);
    expect(r.e.phase).toBe('warming');
  }, 20000);
  it('has nothing to say on a map without a truck', () => {
    const g = new Game(1, ESCAPE.round);
    for (let i = 0; i < 300; i++) g.update(STEP, idle());
    expect(g.status).toBeUndefined();
    expect(g.offer?.label ?? '').not.toContain('truck');
  });
});

describe('driving out', () => {
  // Both ways round, and every version of the loading road.
  it.each(Array.from({ length: 24 }, (_, i) => i + 1))('gets clean away: seed %i', (seed) => {
    const r = run(seed), { g, e } = r, { arena, player: p } = g;
    expect(toCab(r), 'no room beside the cab').toBeTruthy();
    warm(r);
    expect(g.offer?.label).toBe('Climb in');
    press(r);
    expect(g.aboard).toBe(true);
    const cab = e.cab!, a = cab.a!, base = { ...cab };
    let worst = 0, turned = 0, last = a, hurt = 0;
    wait(r, 25, () => {
      hurt += g.events.filter((q) => q.t === 'hurt').length;
      if (cab.x > 60 && cab.y > 60 && cab.x < arena.w - 60 && cab.y < arena.h - 60) worst = Math.max(worst, Math.min(...g.arena.map.road!.map((q) => Math.hypot(q.x - cab.x, q.y - cab.y))));
      turned = Math.max(turned, Math.abs(cab.a! - last)); last = cab.a!;
      expect(Number.isFinite(p.x + p.y + cab.x + cab.y)).toBe(true);
    });
    expect(g.escaped).toBe(true);
    expect(hurt).toBe(0);
    expect(p.x < 0 || p.x > arena.w || p.y < 0 || p.y > arena.h).toBe(true);
    expect(e.shoved.map((o) => o.b.kind).filter((k) => k !== 'concrete')).toEqual([]);
    expect(e.shoved.length).toBeGreaterThan(0);
    // It ends up following the road, and never swings round like a car.
    expect(worst).toBeLessThan(Math.min(...arena.map.road!.map((q) => Math.hypot(q.x - base.x, q.y - base.y))) + 40);
    expect(turned).toBeLessThan(0.035);
  }, 20000);
  it('runs down whoever stands in the way', () => {
    const r = run(4), { g, e } = r;
    wait(r, 2.2);
    while (!g.foes.length) wait(r, 0.1);
    const f = { ...g.foes[0] };
    warm(r);
    press(r);
    const c = e.cab!;
    wait(r, 2.2);
    g.foes = [{ ...f, x: c.x + Math.cos(c.a!) * 150, y: c.y + Math.sin(c.a!) * 150, stagger: 9, hp: 60 }];
    const kills = g.kills;
    wait(r, 2);
    expect(g.kills).toBe(kills + 1);
  }, 20000);
  it('keeps its shape: the trailer stays hitched to the cab', () => {
    const r = run(5);
    warm(r);
    const trailer = r.g.arena.blocks.find((b) => b.kind === 'trailer')!, cab = r.e.cab!, gap = blockDistance(trailer, cab.x, cab.y);
    press(r);
    wait(r, 8, () => expect(Math.abs(blockDistance(trailer, cab.x, cab.y) - gap)).toBeLessThan(6));
  }, 20000);
});

it('the camp always has one truck, facing the way out', () => {
  for (let seed = 1; seed <= 16; seed++) {
    const { map } = generate(camp, new Rng(seed)), cab = map.blocks.filter((b) => b.kind === 'cab'), trailer = map.blocks.filter((b) => b.kind === 'trailer');
    expect([cab.length, trailer.length]).toEqual([1, 1]);
    const out = map.road![map.road!.length - 1], a = cab[0].a!;
    expect(Math.cos(a) * (out.x - cab[0].x) + Math.sin(a) * (out.y - cab[0].y)).toBeGreaterThan(300);
    expect(Math.cos(a) * (cab[0].x - trailer[0].x) + Math.sin(a) * (cab[0].y - trailer[0].y)).toBeGreaterThan(80);
  }
}, 30000);

it.each(loading.map((_, i) => i))('loading road %i leaves room at a cab door, clear of any station, and an empty way out', (i) => {
  const p = new Plan(new Rng(1));
  loading[i](p);
  const cab = p.blocks.find((b) => b.kind === 'cab')!, a = cab.a!, solid = p.blocks.filter((b) => b !== cab && b.kind !== 'trailer');
  const doors = [1, -1].map((side) => ({ x: cab.x - Math.sin(a) * (cab.hh + 30) * side, y: cab.y + Math.cos(a) * (cab.hh + 30) * side }));
  expect(doors.some((d) => solid.every((b) => blockDistance(b, d.x, d.y) > 30) && p.spots.every((o) => Math.hypot(o.x - d.x, o.y - d.y) > 90))).toBe(true);
  // From the cab to the barriers, a little wider than the truck, whichever way it is pointing.
  for (let t = 0; t <= 1; t += 0.05) for (const side of [-1, 0, 1]) {
    const x = cab.x + Math.cos(a) * cab.hw + (400 - cab.x) * t, y = cab.y * (1 - t) + side * (cab.hh + 12);
    for (const b of solid) if (b.kind !== 'concrete') expect(blockDistance(b, x, y), b.kind).toBeGreaterThan(0);
  }
});
