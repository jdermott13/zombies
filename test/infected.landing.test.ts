import { afterEach, describe, expect, it } from 'vitest';
import { Rng } from '../src/core/math';
import { Arsenal } from '../src/game/arsenal';
import { STAB, STUCK, wait } from '../src/game/beasts';
import { HeronRig, RatRig, heronHead } from '../src/game/beastview';
import { Game, idle, type Commands, type Event, type Foe } from '../src/game/game';
import { CROWD, INFECTED, type Kind } from '../src/game/infected';
import { LOOKS } from '../src/game/looks';
import { BURST, LURK, River, THROW, apart, hook, lurk, lying } from '../src/game/river';
import { grips } from '../src/game/riverview';
import { generate } from '../src/map/generate';
import type { WorldMap } from '../src/map/world';
import { landing } from '../src/maps/landing';

const STEP = 1 / 60, NEW = ['drowned', 'heron', 'hooker', 'rat', 'bloat'] as const;
const first = Arsenal.first;
afterEach(() => { Arsenal.first = first; });
interface Inside { add(kind: Kind, at: { x: number; y: number }): void }
/** Open ground with only these on it, and nobody else to come. */
const field = (seed: number, foes: [Kind, number, number][]) => {
  const g = new Game(seed), p = g.player;
  while (!g.foes.length) g.update(STEP, idle());
  g.foes = []; g.toSpawn = 0; g.events = [];
  for (const [kind, x, y] of foes) (g as unknown as Inside).add(kind, { x: p.x + x, y: p.y + y });
  for (const f of g.foes) f.a = Math.atan2(p.y - f.y, p.x - f.x);
  return g;
};
const count = (log: Event[], t: Event['t']) => log.filter((e) => e.t === t).length;
/** Runs until one attack has been seen through, hit or miss. */
const attack = (kind: Kind, from: number, act: (g: Game, f: Foe) => Commands) => {
  const log: Event[] = [];
  let started = 0;
  for (let seed = 1; seed <= 25; seed++) {
    const g = field(seed, [[kind, Math.cos(seed) * from, Math.sin(seed) * from]]), f = g.foes[0], mine: Event[] = [];
    for (let i = 0; i < 480 && !count(mine, 'strike'); i++) { g.update(STEP, act(g, f)); mine.push(...g.events.splice(0)); }
    if (count(mine, 'windup')) started++;
    log.push(...mine);
  }
  return { started, strikes: count(log, 'strike'), hurt: count(log, 'hurt') };
};
/** Straight away from it, or straight across its line, once the warning has been up for 0.2 s. */
const flee = (g: Game, f: Foe, side: number): Commands => {
  const a = Math.atan2(g.player.y - f.y, g.player.x - f.x) + (f.kind === 'hooker' && hook(f).phase === 'walk' ? 0 : side);
  return f.lunge > 0 || (f.windup > 0 && f.windup < INFECTED[f.kind].windup - 0.2) ? { ...idle(), mx: Math.cos(a), my: Math.sin(a), move: 1 } : idle();
};
const REACH: [Kind, number, number][] = [['drowned', 50, 0], ['rat', 46, 0], ['bloat', 54, 0], ['heron', 50, Math.PI / 2], ['heron', 135, Math.PI / 2], ['hooker', 125, Math.PI / 2], ['hooker', 270, Math.PI / 2], ['hooker', 50, 0]];

describe('the landing\'s infected attack fairly', () => {
  it.each(REACH)('%s from %i px: every blow lands on someone who stands still', (kind, from) => {
    expect(attack(kind, from, idle)).toEqual({ started: 25, strikes: 25, hurt: 25 });
  });
  it.each(REACH)('%s from %i px: moving within 0.2 s of the warning always avoids it', (kind, from, side) => {
    const r = attack(kind, from, (g, f) => flee(g, f, side));
    expect(r.strikes).toBeGreaterThan(20);
    expect(r.hurt).toBe(0);
  });
  it('each has a warning sound and a voice of its own', () => {
    const heard = NEW.map((kind) => {
      const notes: string[] = [], s = { far: (d: number) => d, tone: (...a: unknown[]) => notes.push(`t${a.slice(0, 5)}`), burst: (...a: unknown[]) => notes.push(`b${a.slice(0, 3)}`) };
      LOOKS[kind].coil!(s as never, 0, INFECTED[kind].windup);
      const n = notes.length;
      LOOKS[kind].voice!(s as never, 0, 100);
      expect(n).toBeGreaterThan(1);
      expect(notes.length).toBeGreaterThan(n);
      return notes.slice(0, n).join();
    });
    expect(new Set(heard).size).toBe(NEW.length);
  });
  it('none begins an attack that would land while he can\'t be hurt', () => {
    for (const [kind, from] of REACH) {
      const g = field(3, [[kind, from, 0]]);
      for (let i = 0; i < 150; i++) { g.player.safe = 2; g.update(STEP, idle()); expect(g.foes[0].windup).toBe(0); }
    }
  });
});

describe('the Heron', () => {
  it('stands like a post in view until someone comes near, and comes closer if nobody does', () => {
    const g = field(2, [['heron', 220, 0]]), f = g.foes[0];
    g.toSpawn = 40;
    let stood = 0, moved = 0;
    for (let i = 0; i < 150; i++) { const x = f.x; g.update(STEP, idle()); g.foes = [f]; if (Math.abs(f.x - x) < 0.01) stood++; else moved++; }
    expect(stood).toBeGreaterThan(90);
    for (let i = 0; i < 900 && f.windup <= 0; i++) { g.update(STEP, idle()); g.foes = [f]; }
    expect(f.windup).toBeGreaterThan(0);
  });
  it('is open for a full second after it misses', () => {
    const g = field(4, [['heron', 100, 0]]), f = g.foes[0];
    while (wait(f).phase !== 'stuck') g.update(STEP, flee(g, f, Math.PI / 2));
    const at = { x: f.x, y: f.y };
    for (let i = 0; i < STUCK * 60 - 2; i++) { g.update(STEP, idle()); expect(f.windup + f.lunge).toBe(0); }
    expect(Math.hypot(f.x - at.x, f.y - at.y)).toBeLessThan(2);
  });
});

describe('the Hooker-on', () => {
  const caught = () => { const g = field(6, [['hooker', 220, 0]]), f = g.foes[0]; hook(f).cool = 0; for (let i = 0; i < 400 && hook(f).phase !== 'haul'; i++) g.update(STEP, idle()); expect(hook(f).phase).toBe('haul'); return { g, f }; };
  it('drags whoever he catches to him, and gives them time before he strikes again', () => {
    const { g, f } = caught(), hp = g.player.hp;
    let last = 999, t = 0;
    while (hook(f).phase === 'haul') { g.update(STEP, idle()); t += STEP; const d = Math.hypot(f.x - g.player.x, f.y - g.player.y); expect(d).toBeLessThan(last + 0.5); expect(last - d === 999 || last === 999 || last - d < 5).toBe(true); last = d; }
    expect(last).toBeLessThan(60);
    expect(t).toBeGreaterThan(0.9);
    for (let i = 0; i < 60; i++) g.update(STEP, idle());
    expect(g.player.hp).toBe(hp);
  });
  it('hauls hand over hand, with a hand always on the rope', () => {
    const l = Array.from({ length: 120 }, (_, i) => grips(i / 60)), taken = [0, 0];
    for (const [i, h] of l.entries()) { expect(h[0] || h[1]).toBe(true); if (i) for (const k of [0, 1]) if (h[k] && !l[i - 1][k]) taken[k]++; }
    expect(taken[0]).toBeGreaterThan(1);
    expect(Math.abs(taken[0] - taken[1])).toBeLessThan(2);
  });
  it.each(['a bullet', 'his arm gone', 'a corner'])('lets go at %s', (what) => {
    const { g, f } = caught();
    if (what === 'a bullet') g.damage(f, { n: 1, a: 0, zone: 'body', side: 0, blade: false });
    else if (what === 'his arm gone') f.arms = [true, false];
    else g.arena.setBlocks([{ kind: 'logs', x: (f.x + g.player.x) / 2, y: f.y, r: 0, hw: 10, hh: 90 }]);
    for (let i = 0; i < 3; i++) g.update(STEP, idle());
    expect(hook(f).phase).not.toBe('haul');
  });
  it('never throws without the arm he throws with, or through a wall', () => {
    for (const wall of [true, false]) {
      const g = field(7, [['hooker', 220, 0]]), f = g.foes[0];
      if (wall) g.arena.setBlocks([{ kind: 'logs', x: g.player.x + 110, y: g.player.y, r: 0, hw: 10, hh: 60 }]); else f.arms = [true, false];
      for (let i = 0; i < 240 && Math.hypot(f.x - g.player.x, f.y - g.player.y) > THROW.from; i++) { g.update(STEP, idle()); if (!wall || !g.arena.clear(f.x, f.y, g.player.x, g.player.y)) expect(['walk', 'reel']).toContain(hook(f).phase); }
    }
  });
});

describe('the Rats', () => {
  const six = (seed: number): [Kind, number, number][] => { const r = new Rng(seed); return Array.from({ length: 6 }, () => ['rat', 150 + r.range(-24, 24), r.range(-24, 24)]); };
  it('are one thing to shoot: three rifle shots anywhere into the pack end all of it', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const g = field(seed, six(seed)), r = new Rng(seed);
      for (let k = 0; k < 3; k++) {
        expect(g.foes.length, `seed ${seed}, shot ${k}`).toBeGreaterThan(0);
        const f = g.foes[Math.floor(r.range(0, g.foes.length))];
        g.damage(f, { n: 2, a: 0, zone: 'body', side: 0, blade: false });
      }
      expect(g.foes.length, `seed ${seed}`).toBe(0);
    }
  });
  it('are hit by a shot that passes close to one, and flinch together', () => {
    const g = field(2, [['rat', 120, 16], ['rat', 130, 40]]);
    for (const f of g.foes) { f.stagger = 0; f.windup = 0.4; }
    g.damage(g.foes[0], { n: 0.4, a: 0, zone: 'body', side: 0, blade: false });
    for (const f of g.foes) expect(f.windup).toBe(0);
    const h = field(2, [['rat', 120, 17]]);
    h.foes[0].stagger = 1e6;
    h.update(STEP, { ...idle(), ax: 1, ay: 0, aim: 1 });
    for (let i = 0; i < 30 && h.foes.length; i++) h.update(STEP, { ...idle(), ax: 1, ay: 0, aim: 1, fire: true });
    expect(h.foes.length).toBe(0);
  });
  it('leave packs that came apart from them alone', () => {
    const g = field(3, six(3).concat(six(4)));
    g.foes.forEach((f, i) => { f.pack = i < 6 ? 1 : 2; });
    for (let k = 0; k < 3; k++) g.damage(g.foes.find((f) => f.pack === 1)!, { n: 2, a: 0, zone: 'body', side: 0, blade: false });
    expect(g.foes.map((f) => f.pack)).toEqual([2, 2, 2, 2, 2, 2]);
    expect(g.foes.every((f) => f.hp === 1)).toBe(true);
  });
  it('run close together on their way in', () => {
    let far = 0, n = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const g = field(seed, six(seed).map(([k, x, y]) => [k, x + 330, y]));
      for (let i = 0; i < 150; i++) {
        g.update(STEP, idle());
        const x = g.foes.reduce((q, f) => q + f.x, 0) / g.foes.length, y = g.foes.reduce((q, f) => q + f.y, 0) / g.foes.length;
        if (i > 40 && Math.hypot(x - g.player.x, y - g.player.y) > 130) for (const f of g.foes) { n++; if (Math.hypot(f.x - x, f.y - y) > 70) far++; }
      }
    }
    expect(n).toBeGreaterThan(500);
    expect(far / n).toBeLessThan(0.1);
  });
});

describe('the Bloat', () => {
  const burst = (at: number, act: () => Commands) => {
    const g = field(8, [['bloat', at, 0], ['shambler', at + 40, 0], ['shambler', at + BURST.reach + 60, 0]]), [f, near, far] = g.foes;
    for (const o of [near, far]) o.stagger = 99;
    g.kill(f, 0, false, false);
    const warned = g.parts.some((q) => q instanceof River && q.warns());
    for (let i = 0; i < 66; i++) g.update(STEP, i < 12 ? idle() : act());
    return { warned, hp: g.player.hp, near: near.hp, far: far.hp };
  };
  it('bursts among its friends, and on anyone still standing by', () => {
    const r = burst(60, idle);
    expect(r).toMatchObject({ warned: true, hp: 4, far: INFECTED.shambler.hp });
    expect(r.near).toBeLessThanOrEqual(0);
  });
  it('can always be walked away from, even from right beside it', () => {
    expect(burst(32, () => ({ ...idle(), mx: -1, move: 1 })).hp).toBe(5);
  });
});

/** Steps across a line and away from a jump, 0.2 s late, and otherwise goes in and swings. */
const fighter = (g: Game): Commands => {
  const p = g.player, near = [...g.foes].filter((f) => f.hp > 0).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0], c = { ...idle(), swap: g.weapon === 'rifle' };
  if (!near) return c;
  const x = near.x - p.x, y = near.y - p.y, d = Math.hypot(x, y) || 1, seen = g.foes.filter((f) => f.lunge > 0 || (f.windup > 0 && f.windup < INFECTED[f.kind].windup - 0.2));
  const face = { ...c, ax: x / d, ay: y / d, aim: 1 };
  if (seen.length) {
    let mx = 0, my = 0;
    for (const f of seen) { const a = Math.atan2(p.y - f.y, p.x - f.x) + (f.kind === 'heron' || (f.kind === 'hooker' && hook(f).phase !== 'walk') ? Math.PI / 2 : 0); mx += Math.cos(a); my += Math.sin(a); }
    const m = Math.hypot(mx, my) || 1;
    return { ...face, mx: mx / m, my: my / m, move: 1 };
  }
  const reach = g.arsenal.reach + INFECTED[near.kind].radius;
  return { ...face, fire: d < reach + 4, mx: x / d, my: y / d, move: d > reach * 0.75 ? 1 : 0 };
};
describe('no weapon is wrong for them', () => {
  for (const blade of ['hatchet', 'fellingAxe'] as const) it.each(NEW)(`the ${blade} alone beats a %s`, (kind) => {
    Arsenal.first = { ...first, blade };
    let hurt = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const g = field(seed, kind === 'rat' ? [0, 1, 2, 3, 4, 5].map((i) => [kind, 170 + i * 9, (i % 3) * 16 - 16]) : [[kind, 170, 0]]), log: Event[] = [];
      for (let i = 0; i < 60 * 40 && g.foes.length; i++) { g.player.hp = 5; g.update(STEP, fighter(g)); log.push(...g.events.splice(0)); }
      expect(g.foes.length, `seed ${seed}`).toBe(0);
      hurt += count(log, 'hurt');
    }
    // Someone who heeds the warnings is seldom touched.
    expect(hurt).toBeLessThanOrEqual(kind === 'rat' ? 9 : 4);
  });
  it.each(NEW)('a %s falls to either gun, and one kill gives one bullet', (kind) => {
    for (const gun of ['rifle', 'nailGun'] as const) {
      Arsenal.first = { ...first, gun };
      const g = field(5, [[kind, 100, 0]]), f = g.foes[0];
      f.stagger = 1e6;
      for (let i = 0; i < 60 * 12 && g.foes.length; i++) { f.stagger = 1e6; g.arsenal.ammo = 5; g.player.hp = 5; g.update(STEP, { ...idle(), ax: f.x - g.player.x, ay: f.y - g.player.y, aim: 1, fire: i % 30 < 15 }); }
      expect(g.foes.length, gun).toBe(0);
    }
    const g = field(5, [[kind, 40, 0]]);
    g.arsenal.ammo = 1;
    g.kill(g.foes[0], 0, true, false);
    for (let i = 0; i < 30; i++) g.update(STEP, idle());
    expect(count(g.events, 'ammo')).toBe(1);
  });
});

const maps = new Map<number, WorldMap>();
const land = (seed: number, round: number) => { if (!maps.has(seed)) maps.set(seed, generate(landing, new Rng(seed)).map); return new Game(seed, round, () => structuredClone(maps.get(seed)!)); };
describe('on the river landing', () => {
  it('brings its own crowd, and the camp keeps its own', () => {
    for (const kind of NEW) { expect(landing.cast!.crowd).toContain(kind); expect(CROWD).not.toContain(kind); }
    // Nobody new comes in the same round as anybody else new.
    const from = NEW.map((kind) => { let r = 1; while (!INFECTED[kind].weight(r)) r++; return r; });
    expect(new Set(from).size).toBe(NEW.length);
  });
  it.each([1, 2])('they come, are never made in view, and rounds end: seed %i', (seed) => {
    const g = land(seed, 6), met = new Set<Kind>();
    let round = 6;
    for (let i = 0; i < 60 * 150; i++) {
      g.player.hp = 5;
      const before = new Set(g.foes);
      g.update(STEP, fighter(g));
      for (const f of g.foes) if (!before.has(f) && !f.risen) { met.add(f.kind); expect(g.seen({ x: f.sx, y: f.sy }), `${f.kind} made in view`).toBe(false); }
      // Someone who can't be reached is somebody else's test.
      if (i % 30 === 0 && g.foes.length && i > 600) { const f = g.foes[i % g.foes.length]; if (g.seen(f)) g.damage(f, { n: 3, a: 0, zone: 'body', side: 0, blade: true }); }
      round = Math.max(round, g.round);
      g.events.length = 0;
    }
    expect(round).toBeGreaterThan(6);
    for (const kind of ['drowned', 'heron', 'hooker', 'rat', 'bloat'] as const) expect(met, kind).toContain(kind);
  }, 60000);
  it('the Drowned lie in the water, stand up when someone is near, and never wait for ever', () => {
    let lay = 0;
    for (const seed of [1, 2, 3, 4, 5]) {
      const g = land(seed, 1);
      g.calm = true;
      for (let k = 0; k < 6; k++) {
        const at = INFECTED.drowned.place!(g);
        if (!at) continue;
        g.toSpawn = 30;
        g.foes = [];
        (g as unknown as Inside).add('drowned', at);
        const f = g.foes[0];
        lurk(f, g);
        if (!lying(f)!.under) continue;
        lay++;
        // Nothing that people built anywhere near it, from its head to its feet.
        for (const d of [-54, 0, 40]) expect(apart(g.arena.map, f.x + Math.cos(f.a) * d, f.y + Math.sin(f.a) * d)).toBeGreaterThan(LURK.apart);
        for (let i = 0; i < 30; i++) { g.update(STEP, idle()); g.foes = [f]; }
        expect(lying(f)!.under).toBe(true);
        const was = { ...g.player };
        // Someone comes and stands beside it. It has to get up before it can do anything.
        Object.assign(g.player, { x: at.x + 40, y: at.y });
        if (g.arena.clear(f.x, f.y, g.player.x, g.player.y)) {
          let t = 0;
          while (f.windup <= 0 && t < 4) { g.toSpawn = 30; g.update(STEP, idle()); g.foes = [f]; t += STEP; }
          expect(t).toBeGreaterThan(LURK.rise);
        }
        Object.assign(g.player, was);
        (g as unknown as Inside).add('drowned', at);
        const last = g.foes[1];
        g.foes = [last];
        lurk(last, g);
        g.toSpawn = 0;
        g.update(STEP, idle());
        expect(lying(last)!.under).toBe(false);
      }
    }
    expect(lay).toBeGreaterThan(5);
  }, 60000);
});

describe('how the beasts move', () => {
  const foe = (over: Partial<Foe> = {}) => ({ x: 0, y: 0, a: 0, vx: 0, vy: 0, trait: 0.3, step: 0, crawling: false, arms: [true, true], legs: [true, true], ...over }) as Foe;
  const calm = { coil: 0, leap: false, reel: 0, call: 0 };
  it('a Heron draws back slowly, stabs many times faster, and folds up again', () => {
    const r = new HeronRig(), f = foe(), m = { phase: 'post' as 'post' | 'draw' | 'stab' | 'stuck', t: 0, a: 0, far: 0, hit: false, cool: 0 };
    const run = (phase: typeof m.phase, n: number, coil: (i: number) => number) => { m.phase = phase; let fast = 0; for (let i = 0; i < n; i++) { m.t = i * STEP; const x = heronHead(r).x; r.update(STEP, f, { ...calm, coil: coil(i), leap: phase === 'stab' }, m); fast = Math.max(fast, Math.abs(heronHead(r).x - x)); } return fast; };
    run('post', 90, () => 0);
    const rest = heronHead(r), draw = run('draw', 54, (i) => i / 54), back = heronHead(r).x;
    expect(back).toBeLessThan(rest.x - 15);
    const stab = run('stab', 8, () => 0);
    expect(stab).toBeGreaterThan(draw * 6);
    run('stuck', 40, () => 0);
    // The point of the beak is where the blow was.
    expect(heronHead(r).x + STAB.lean).toBeGreaterThan(110);
    run('post', 120, () => 0);
    expect(Math.abs(heronHead(r).x - rest.x)).toBeLessThan(1.5);
  });
  it.each([5, 20, 50])('a Heron knocked out of its attack after %i frames never jerks', (cut) => {
    const r = new HeronRig(), f = foe(), m = { phase: 'draw' as 'draw' | 'walk', t: 0, a: 0, far: 0, hit: false, cool: 0 };
    for (let i = 0; i < 160; i++) { const w = heronHead(r); m.phase = i < cut ? 'draw' : 'walk'; r.update(STEP, f, { ...calm, coil: i < cut ? i / 54 : 0, reel: i >= cut && i < cut + 10 ? 1 : 0 }, m); const n = heronHead(r); expect(Math.hypot(n.x - w.x, n.y - w.y)).toBeLessThan(6); }
  });
  it('a Rat crouches, springs and settles', () => {
    const r = new RatRig(), f = foe();
    for (let i = 0; i < 31; i++) r.update(STEP, f, { ...calm, coil: i / 31 });
    expect(r.coil.x).toBeGreaterThan(0.75);
    for (let i = 0; i < 8; i++) r.update(STEP, f, { ...calm, leap: true });
    expect(r.leap.x).toBeGreaterThan(0.9);
    for (let i = 0; i < 60; i++) r.update(STEP, f, calm);
    expect(Math.abs(r.leap.x) + Math.abs(r.coil.x)).toBeLessThan(0.05);
  });
});
