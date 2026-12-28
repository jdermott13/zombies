import { describe, expect, it } from 'vitest';
import { Camera } from '../src/core/camera';
import { Rng } from '../src/core/math';
import { ESCAPE, Escape } from '../src/game/escape';
import { REST, Game, idle, type Event } from '../src/game/game';
import { generate } from '../src/map/generate';
import { blockDistance, FIELD } from '../src/map/world';
import { Plan } from '../src/map/plan';
import { straightest } from '../src/map/shape';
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
    expect(mean(80, 103)).toBeGreaterThan(mean(20, 43));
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
    wait(r, REST + 3);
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
    let scraped = 0, worst = 0, turned = 0, last = a, hurt = 0;
    wait(r, 25, () => {
      hurt += g.events.filter((q) => q.t === 'hurt').length;
      if (cab.x > 60 && cab.y > 60 && cab.x < arena.w - 60 && cab.y < arena.h - 60) worst = Math.max(worst, Math.min(...g.arena.map.road!.map((q) => Math.hypot(q.x - cab.x, q.y - cab.y))));
      const posts = g.arena.blocks.filter((b) => b.kind === 'gatepost' || (b.kind === 'fence' && b.wild));
      for (const t of [cab, g.arena.blocks.find((b) => b.kind === 'trailer')!]) for (const u of [-1, -0.5, 0, 0.5, 1]) for (const v of [-1, 1]) {
        const x = t.x + Math.cos(t.a!) * t.hw * u - Math.sin(t.a!) * t.hh * v, y = t.y + Math.sin(t.a!) * t.hw * u + Math.cos(t.a!) * t.hh * v;
        if (posts.some((b) => blockDistance(b, x, y) < 0)) scraped++;
      }
      turned = Math.max(turned, Math.abs(cab.a! - last)); last = cab.a!;
      expect(Number.isFinite(p.x + p.y + cab.x + cab.y)).toBe(true);
    });
    expect(g.escaped).toBe(true);
    expect(hurt).toBe(0);
    expect(p.x < 0 || p.x > arena.w || p.y < 0 || p.y > arena.h).toBe(true);
    // The gate, and nothing else: no tree, crate, post or fence.
    expect(e.shoved.map((o) => o.b.kind)).toEqual([]);
    expect(e.burst).toBe(true);
    expect(scraped).toBe(0);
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
}, 90000);

it.each(loading.map((_, i) => i))('loading road %i leaves room at a cab door, clear of any station, and an empty way out', (i) => {
  const p = new Plan(new Rng(1));
  loading[i](p);
  const cab = p.blocks.find((b) => b.kind === 'cab')!, a = cab.a!, solid = p.blocks.filter((b) => b !== cab && b.kind !== 'trailer');
  const doors = [1, -1].map((side) => ({ x: cab.x - Math.sin(a) * (cab.hh + 30) * side, y: cab.y + Math.cos(a) * (cab.hh + 30) * side }));
  expect(doors.some((d) => solid.every((b) => blockDistance(b, d.x, d.y) > 30) && p.spots.every((o) => Math.hypot(o.x - d.x, o.y - d.y) > 90))).toBe(true);
  // From the cab to the gate, a little wider than the truck, whichever way it is pointing.
  for (let t = 0; t <= 1; t += 0.05) for (const side of [-1, 0, 1]) {
    const x = cab.x + Math.cos(a) * cab.hw + (400 - cab.x) * t, y = cab.y * (1 - t) + side * (cab.hh + 12);
    for (const b of solid) if (b.kind !== 'gateleaf') expect(blockDistance(b, x, y), b.kind).toBeGreaterThan(0);
  }
});

it('the gate closes the road: nobody on foot gets past it, and its fence ends in the trees', () => {
  const kinds = new Set<string>();
  // At least 16 maps, and more if some version hasn't come up yet.
  for (let seed = 1; seed <= 16 || (kinds.size < 6 && seed <= 40); seed++) {
    const { map, arena: a } = generate(camp, new Rng(seed)), { free } = a.footprint(), cell = (x: number, y: number) => Math.floor(y / 20) * a.cols + Math.floor(x / 20);
    const cab = map.blocks.find((b) => b.kind === 'cab')!, leaves = map.blocks.filter((b) => b.kind === 'gateleaf'), mid = { x: (leaves[0].x + leaves[1].x) / 2, y: (leaves[0].y + leaves[1].y) / 2 };
    expect(leaves.length).toBe(2);
    // Every blockage counts as cleared here, so this is the most open the map ever gets.
    const seen = new Uint8Array(free.length), todo = [cell(map.start.x, map.start.y)];
    while (todo.length) { const c = todo.pop()!; if (seen[c] || !free[c]) continue; seen[c] = 1; todo.push(c - 1, c + 1, c - a.cols, c + a.cols); }
    const out = Math.sign(mid.x - cab.x), beside = (kind: string) => map.blocks.some((b) => b.kind === kind && Math.hypot(b.x - cab.x, b.y - cab.y) < 420);
    kinds.add(`${beside('ramp') ? 'ramp' : beside('chest') ? 'hut' : 'ditch'} ${out}`);
    let near = 0;
    for (let i = 0; i < seen.length; i++) if (seen[i]) {
      const x = (i % a.cols + 0.5) * 20, y = (Math.floor(i / a.cols) + 0.5) * 20;
      if (Math.hypot(x - mid.x, y - mid.y) < 90) near++;
      expect(Math.abs(y - mid.y) < 300 && (x - mid.x) * out > 70, `seed ${seed}: past the gate at ${x},${y}`).toBe(false);
    }
    expect(near, 'the gate can be walked up to').toBeGreaterThan(12);
    for (const f of map.blocks.filter((b) => b.kind === 'fence' && b.wild && Math.hypot(b.x - mid.x, b.y - mid.y) > 330)) expect(a.field('walk', f.x, f.y)).toBeLessThan(0);
  }
  expect([...kinds].sort(), 'every version, both ways round').toEqual(['ditch -1', 'ditch 1', 'hut -1', 'hut 1', 'ramp -1', 'ramp 1']);
}, 80_000);

it.each([6, 7, 13])('the gate is no safe corner: infected reach a player with their back to it, seed %i', (seed) => {
  const r = run(seed, 6), { g } = r, leaves = g.arena.blocks.filter((b) => b.kind === 'gateleaf'), c = r.e.cab!;
  const mid = { x: (leaves[0].x + leaves[1].x) / 2, y: (leaves[0].y + leaves[1].y) / 2 }, d = Math.hypot(c.x - mid.x, c.y - mid.y);
  const at = { x: mid.x + (c.x - mid.x) / d * 24, y: mid.y + (c.y - mid.y) / d * 24 };
  g.rest = 0.1;
  let hits = 0;
  for (let i = 0; i < 60 * 50 && hits < 3; i++) { Object.assign(g.player, at, { hp: 5, vx: 0, vy: 0 }); g.update(STEP, idle()); hits += g.events.splice(0).filter((q) => q.t === 'hurt').length; }
  expect(hits).toBe(3);
}, 30000);

describe('the ground past the gate', () => {
  it('shows bare road all the way to the edge of the map, not undergrowth', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const map = generate(camp, new Rng(seed)).map, t = map.terrain!;
      for (const p of map.road!) {
        if (p.x < 0 || p.y < 0 || p.x >= map.w || p.y >= map.h) continue;
        const i = Math.floor(p.y / FIELD) * t.cols + Math.floor(p.x / FIELD);
        expect(t.pixels[i * 4 + 2], `seed ${seed} at ${Math.round(p.x)}, ${Math.round(p.y)}`).toBeLessThan(40);
      }
    }
  }, 60_000);
});

it('the road winds, and its ruts follow it whichever way round the map is', () => {
  const ways = new Set<boolean>();
  for (let seed = 1; seed <= 12; seed++) {
    const map = generate(camp, new Rng(seed)).map, t = map.terrain!, road = map.road!;
    ways.add(road[0].x < road[road.length - 1].x);
    expect(straightest(road, 13), `seed ${seed}`).toBeLessThan(1500);
    const at = (x: number, y: number) => { const i = Math.floor(y / FIELD) * t.cols + Math.floor(x / FIELD); return { side: (t.tracks[i * 2] - 128) / 1.4, road: t.tracks[i * 2 + 1], wet: t.wet[i] }; };
    for (let k = 4; k < road.length - 8; k += 5) {
      const p = road[k], a = road[k - 1], b = road[k + 1], l = Math.hypot(b.x - a.x, b.y - a.y), nx = (a.y - b.y) / l * 36, ny = (b.x - a.x) / l * 36;
      if ([-1, 0, 1].some((s) => at(p.x + nx * s, p.y + ny * s).wet > 0.02)) continue;
      const [left, middle, right] = [-1, 0, 1].map((s) => at(p.x + nx * s, p.y + ny * s));
      expect(middle.road, `seed ${seed}, point ${k}`).toBe(255);
      expect(Math.abs(middle.side)).toBeLessThan(14);
      expect(left.side * right.side, 'one rut on each side').toBeLessThan(0);
      for (const rut of [left, right]) expect(Math.abs(Math.abs(rut.side) - 36)).toBeLessThan(16);
    }
  }
  expect(ways.size, 'both ways round').toBe(2);
}, 60_000);

it('the drive runs on past the edge of the map in one smooth line, then fades out before the run ends', () => {
  const ways = new Set<number>();
  for (let seed = 1; seed <= 8; seed++) {
    const { g, e } = run(seed), cab = e.cab!, { w } = g.arena, camera = new Camera();
    e.phase = 'ready'; e.clock = 0;
    Object.assign(g.player, { x: cab.x - Math.sin(cab.a!) * (cab.hh + 24), y: cab.y + Math.cos(cab.a!) * (cab.hh + 24) });
    e.use()!.act();
    camera.roam = 1;
    let was = cab.a!, seconds = 0;
    while (!g.over && seconds < 30) {
      g.update(STEP, idle()); g.events.length = 0; seconds += STEP;
      // Turning hard would swing the headlights about.
      expect(Math.abs(cab.a! - was) / STEP, `seed ${seed}: turn`).toBeLessThan(1.2);
      was = cab.a!;
      if (cab.x > 0 && cab.x < w) continue;
      // Past the edge the ground repeats the last strip of the map, so the truck has to stay on the road it shows.
      const t = g.arena.map.terrain!, i = Math.floor(cab.y / FIELD) * t.cols + (cab.x < 0 ? 0 : t.cols - 1);
      expect(t.tracks[i * 2 + 1], `seed ${seed}: on the road at ${Math.round(cab.x)}`).toBe(255);
      expect(Math.abs(t.tracks[i * 2] - 128) / 1.4, `seed ${seed}: near its middle`).toBeLessThan(40);
      camera.snap(cab.x, cab.y);
      expect(camera.corner(800, 400, w, g.arena.h).x + 400, 'the view goes with it').toBe(Math.round(cab.x - 400) + 400);
    }
    expect([g.escaped, g.dim], `seed ${seed}`).toEqual([true, 1]);
    ways.add(Math.sign(cab.x));
  }
  expect(ways.size, 'out to the left and to the right').toBe(2);
}, 60_000);
