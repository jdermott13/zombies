import { describe, expect, it } from 'vitest';
import type { Sound } from '../src/core/audio';
import { Rng } from '../src/core/math';
import { eaves, type Renderer, type Weather } from '../src/core/renderer';
import { Game, idle } from '../src/game/game';
import { FLASH, HIDES, RAIN, STRIKE, Storm, flash, roll } from '../src/game/storm';
import { generate } from '../src/map/generate';
import { clearing } from '../src/maps/clearing';
import { landing } from '../src/maps/landing';

const STEP = 1 / 60;
type Told = Parameters<Sound['weather']>[0];
const run = (stormy = true, seed = 1) => {
  const g = new Game(seed, 1, () => ({ ...clearing(new Rng(seed)), weather: stormy ? 'storm' as const : undefined }));
  g.calm = true;
  const storm = g.parts.find((q): q is Storm => q instanceof Storm)!, told: Told[] = [], gfx: { storm?: Weather } = {};
  const step = (n = 1) => { for (let i = 0; i < n; i++) { g.update(STEP, idle()); storm.sounds({ weather: (w: Told) => told.push(w) } as unknown as Sound, STEP); } };
  const draw = (soft = false) => { gfx.storm = undefined; storm.above({ gfx: gfx as Renderer, cam: { x: 0, y: 0 }, yard: { x: 5, y: 6 }, time: g.time, lights: [], soft }); return gfx.storm as Weather | undefined; };
  /** On to the loudest part of the next thunder. */
  const thunder = () => { storm.begin(); step(); while (storm.thunder < 0.75) step(); };
  return { g, storm, told, step, draw, thunder };
};

describe('a storm', () => {
  it('is only where the map asks for one', () => {
    const { g, storm, told, step, draw } = run(false);
    storm.begin();
    step(60 * 60);
    expect([told.length, draw(), storm.strike, g.deafened]).toEqual([0, undefined, undefined, false]);
    expect(generate(landing, new Rng(1)).map.weather).toBe('storm');
  });
  it('is the same every time for the same map, and changes nothing else about a run', () => {
    const ages = [run(), run()].map((r) => { const out: number[] = []; for (let i = 0; i < 90; i++) { r.step(60); out.push(r.storm.strike?.age ?? -1); } return out; });
    expect(ages[0]).toEqual(ages[1]);
    const play = (stormy: boolean) => { const g = run(stormy).g; g.calm = false; for (let i = 0; i < 60 * 40; i++) { g.player.hp = 5; g.update(STEP, idle()); } return g.foes.map((f) => [f.kind, f.x, f.y]); };
    expect(play(true)).toEqual(play(false));
  });
  it('rains harder on the rounds when fog closes in elsewhere', () => {
    const { g, storm, step } = run();
    step(60);
    expect(storm.rain).toBe(RAIN.usual);
    g.round = 5;
    step(60 * 4);
    expect(storm.rain).toBeCloseTo(RAIN.worst);
  });
});

describe('lightning', () => {
  const peaks = (soft: boolean) => { const v = Array.from({ length: 200 }, (_, i) => flash(i / 120, soft)); return { top: Math.max(...v), n: v.filter((x, i) => i > 0 && x > v[i - 1] && x >= v[i + 1] && x > 0.05).length, steps: v.slice(1).map((x, i) => Math.abs(x - v[i])) }; };
  it('strikes at most twice in a second and then waits, so it never strobes', () => {
    expect(peaks(false).n).toBe(2);
    expect(STRIKE.every[0]).toBeGreaterThan(5);
    expect(flash(FLASH)).toBe(0);
    const { storm, step } = run(), starts: number[] = [];
    for (let i = 0, last = 9; i < 60 * 300; i++) { step(); const age = storm.strike?.age ?? 9; if (age < last && age < 0.1) starts.push(i / 60); last = age; }
    expect(starts.length).toBeGreaterThan(8);
    for (let i = 1; i < starts.length; i++) expect(starts[i] - starts[i - 1]).toBeGreaterThan(STRIKE.every[0] - 0.1);
  });
  it('is dimmer, slower and single with softer flashes on', () => {
    const hard = peaks(false), soft = peaks(true);
    expect(hard.top).toBeLessThanOrEqual(1);
    expect(soft.top).toBeLessThan(0.45);
    expect(soft.n).toBe(1);
    expect(Math.max(...soft.steps)).toBeLessThan(Math.max(...hard.steps) / 4);
  });
  it('lights the yard, and comes before its thunder', () => {
    const { storm, step, draw } = run();
    storm.begin();
    step(3);
    expect(draw()!.flash).toBeGreaterThan(0.8);
    expect(draw(true)!.flash).toBeLessThan(0.3);
    expect(draw()).toMatchObject({ x: 5, y: 6 });
    expect(storm.thunder).toBe(0);
  });
});

describe('thunder', () => {
  it('hides every noise the player makes, for as long as it is loud, and no longer', () => {
    const { g, storm, step, thunder } = run();
    g.makeNoise(480);
    expect(g.noise.age).toBe(0);
    thunder();
    g.noise.age = 9;
    g.makeNoise(480);
    expect(g.noise.age).toBe(9);
    let secs = 0;
    while (g.deafened) { expect(storm.thunder).toBeGreaterThan(HIDES); step(); secs += STEP; }
    expect(secs).toBeGreaterThan(2);
    g.makeNoise(480);
    expect(g.noise.age).toBe(0);
  });
  it('lasts long enough to shoot under, without a gap in the middle', () => {
    for (let s = 0; s < 6; s += 0.5) for (const long of STRIKE.rolls) {
      const loud = Array.from({ length: Math.ceil(long * 60) }, (_, i) => roll(i / 60, long, s) > HIDES), from = loud.indexOf(true), to = loud.lastIndexOf(true);
      expect((to - from) / 60).toBeGreaterThan(2.8);
      expect(loud.slice(from, to).every(Boolean)).toBe(true);
    }
  });
  it('lets a Listener walk past a shot it would have charged at', () => {
    const charges = (under: boolean) => {
      const { g, step, thunder } = run();
      if (under) thunder();
      g.spawn('listener');
      const f = g.foes[0];
      Object.assign(f, { x: g.player.x + 300, y: g.player.y, mode: 0 });
      g.makeNoise(480);
      step(2);
      return f.mode === 1;
    };
    expect([charges(false), charges(true)]).toEqual([true, false]);
  });
  it('and rain draw back as soon as anyone is about to attack', () => {
    const { g, told, step, thunder } = run();
    thunder();
    expect(told[told.length - 1].hush).toBe(0);
    g.spawn('hound');
    Object.assign(g.foes[0], { x: g.player.x + 40, y: g.player.y });
    g.windUp(g.foes[0], 0.42);
    step(5);
    expect(told[told.length - 1].hush).toBe(1);
    // Or when a part says so for something that is nobody's attack.
    g.foes.length = 0;
    step(60);
    expect(told[told.length - 1].hush).toBe(0);
    g.parts.push({ warns: () => true });
    step(5);
    expect(told[told.length - 1].hush).toBe(1);
  });
});

describe('roofs', () => {
  it('keep the rain off what is under them, and nothing else', () => {
    const box = { x: 100, y: 100, hw: 40, hh: 20, a: 0, c: [0, 0, 0] as const, boards: true }, at = (m: Uint8Array, x: number, y: number) => m[Math.floor(y / 5) * 40 + Math.floor(x / 5)];
    const m = eaves([{ ...box, roof: true }, { ...box, x: 30, y: 30, hw: 10, hh: 10 }], 40, 40);
    expect([at(m, 100, 100), at(m, 100, 165), at(m, 30, 30)]).toEqual([255, 0, 0]);
    // It comes on bit by bit toward the edge, so the rain never stops at a line.
    const way = Array.from({ length: 13 }, (_, i) => at(m, 188 - i * 5, 100));
    for (let i = 1; i < way.length; i++) { expect(way[i]).toBeGreaterThanOrEqual(way[i - 1]); expect(way[i] - way[i - 1]).toBeLessThan(30); }
  });
  it('change the sound of the rain little by little as he walks in, and all the way', () => {
    const map = { ...clearing(new Rng(1)), weather: 'storm' as const }, { x, y } = map.start;
    map.paint = Array.from({ length: 24 }, (_, i) => ({ x: x + 400, y: y - 150 + i * 13, hw: 200, hh: 6, a: 0, c: [0, 0, 0] as const, boards: true, roof: true }));
    const g = new Game(1, 1, () => map), storm = g.parts.find((q): q is Storm => q instanceof Storm)!, heard: number[] = [];
    // At a walk, from well outside to well inside.
    for (let i = 0; i < 180; i++) { g.player.x = x + Math.min(400, i * 2.5); storm.sounds({ weather: (w: Told) => heard.push(w.indoors) } as unknown as Sound, STEP); }
    expect(heard[0]).toBe(0);
    expect(heard[heard.length - 1]).toBeGreaterThan(0.9);
    for (let i = 1; i < heard.length; i++) { expect(heard[i]).toBeGreaterThanOrEqual(heard[i - 1]); expect(heard[i] - heard[i - 1]).toBeLessThan(0.04); }
  });
});
