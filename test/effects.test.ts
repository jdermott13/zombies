import { describe, expect, it } from 'vitest';
import { Air, MAX_AIR, MAX_COVER, type Piece } from '../src/core/air';
import type { Light, Renderer } from '../src/core/renderer';
import { Effects, GLOWS, stuck } from '../src/game/effects';
import { Game, idle } from '../src/game/game';
import { ALL, upgradesFor, type UpgradeId } from '../src/game/upgrades';

/** Plays one weapon into a crowd that won't die, drawing every frame. */
function play(weapon: 'rifle' | 'hatchet', owned: readonly UpgradeId[], steps = 150, watch?: (fx: Effects, g: Game, pieces: { kind: string; p: Piece }[], lights: Light[]) => void, looks = true) {
  const g = new Game(4, 8), air = new Air(), marks: string[] = [];
  g.weapon = weapon;
  for (const id of owned) g.arsenal.add(id);
  const fx = new Effects(g, (art) => marks.push(art)), gfx = { sprite: () => {} } as unknown as Renderer;
  let pieces: { kind: string; p: Piece }[] = [];
  const add = air.add.bind(air);
  air.add = (kind, p) => { pieces.push({ kind, p }); return add(kind, p); };
  for (let i = 0; i < steps; i++) {
    g.player.safe = 1;
    g.arsenal.ammo = 8;
    for (const f of g.foes) f.hp = Math.max(f.hp, 40);
    g.update(1 / 60, { ...idle(), aim: 1, ax: 1, fire: true });
    const events = g.events.splice(0);
    if (!looks) continue;
    for (const e of events) fx.react(e);
    fx.update(1 / 60);
    air.begin(874, 402);
    pieces = [];
    const cam = { x: g.player.x - 437, y: g.player.y - 201 }, lights: Light[] = [];
    fx.ground(gfx, cam);
    fx.solids(gfx, cam);
    fx.draw(air, cam, lights, 12, [{ x: 40, y: -10, age: 0.03 }, { x: 40, y: 10, age: 0 }]);
    expect(air.count).toBeLessThanOrEqual(MAX_AIR);
    expect(air.cover).toBeLessThanOrEqual(MAX_COVER);
    expect(lights.length).toBeLessThanOrEqual(GLOWS);
    watch?.(fx, g, pieces, lights);
  }
  return { g, marks };
}
const numbers = (p: Piece) => [p.x, p.y, p.hw, p.hh, p.rot ?? 0, p.alpha, p.age ?? 0, p.shift ?? 0, p.seed ?? 0, ...p.c];

describe('weapon effects', () => {
  it('draw every upgrade, alone and all at once, within their limits', () => {
    for (const id of ALL) play(upgradesFor('rifle').includes(id) ? 'rifle' : 'hatchet', [id], 60, (_f, _g, pieces) => { for (const q of pieces) expect(numbers(q.p).every(Number.isFinite), `${id} ${q.kind}`).toBe(true); });
    for (const weapon of ['rifle', 'hatchet'] as const) {
      const all = upgradesFor(weapon);
      play(weapon, [...all, ...all, ...all], 240, (_f, _g, pieces) => { for (const q of pieces) expect(numbers(q.p).every(Number.isFinite), q.kind).toBe(true); });
    }
  });
  it('never change what the weapons do', () => {
    const state = (looks: boolean) => { const { g } = play('rifle', upgradesFor('rifle'), 200, undefined, looks); return [g.player.x, g.player.y, g.arsenal.tally, g.foes.map((f) => [f.x, f.y, f.hp, f.burn, f.barbs])]; };
    expect(state(true)).toEqual(state(false));
  });
  it('show a spore cloud where it rots and no further', () => {
    let seen = 0;
    play('rifle', ['sporeLung'], 90, (_f, g, pieces) => {
      const cam = { x: g.player.x - 437, y: g.player.y - 201 };
      for (const { kind, p } of pieces) if (kind === 'puff' && p.own === 0.12) {
        seen++;
        const over = Math.min(...g.arsenal.clouds.map((c) => Math.hypot(p.x + cam.x - c.x, p.y + cam.y - c.y) + p.hw - c.r));
        expect(over).toBeLessThan(10);
      }
    });
    expect(seen).toBeGreaterThan(20);
  });
  it('show an echoed cut at the reach it has', () => {
    let seen = 0;
    play('hatchet', ['secondEdge', 'longHaft'], 120, (_f, g, pieces) => {
      for (const { kind, p } of pieces) if (kind === 'smear' && p.seed === 0.7) { seen++; expect(Math.abs(Math.hypot(p.x - 437, p.y - 201) + p.hh - g.arsenal.reach)).toBeLessThan(2); }
    });
    expect(seen).toBeGreaterThan(5);
  });
  it('show a blade primed by a kill, only while it is primed', () => {
    let lit = 0, dark = 0;
    play('hatchet', ['redHarvest'], 200, (_f, g, pieces) => {
      if (g.time > 1 && g.time < 1.02) g.arsenal.harvest = 1;
      const glows = pieces.some((q) => q.kind === 'shine');
      if (g.arsenal.harvest > 0 && g.time > 1.05) { lit++; expect(glows).toBe(true); } else if (g.arsenal.harvest === 0) { dark++; expect(glows).toBe(false); }
    });
    expect(lit).toBeGreaterThan(5);
    expect(dark).toBeGreaterThan(50);
  });
  it('show the saw stuck after a kill, and never while it runs', () => {
    const run = (hp: number) => {
      const g = new Game(4, 8);
      let caught = 0;
      g.weapon = 'hatchet';
      g.arsenal.add('chainsaw');
      for (let i = 0; i < 900; i++) { g.player.safe = 1; for (const f of g.foes) f.hp = hp; g.update(1 / 60, { ...idle(), aim: 1, ax: 1, fire: true }); g.events.length = 0; if (stuck(g)) caught++; }
      return { caught, kills: g.kills };
    };
    const kills = run(0.1), none = run(1000);
    expect(kills.kills).toBeGreaterThan(0);
    // Half a second each, less the moment before its next bite. A heavy one tears through instead.
    if (new Game(4, 8).arsenal.bladeGear.wind) expect(kills.caught).toBe(0); else expect(kills.caught / kills.kills).toBeGreaterThan(8);
    expect(none.caught).toBe(0);
  });
  it('clear away once the shooting stops', () => {
    const g = new Game(4, 1), fx = new Effects(g, () => {}), air = new Air();
    for (const id of upgradesFor('rifle')) g.arsenal.add(id);
    for (let i = 0; i < 400; i++) { g.player.safe = 1; g.foes = []; g.update(1 / 60, { ...idle(), aim: 1, ax: 1, fire: i < 60 }); for (const e of g.events.splice(0)) fx.react(e); fx.update(1 / 60); }
    air.begin(874, 402);
    fx.draw(air, { x: g.player.x - 437, y: g.player.y - 201 }, [], 12, []);
    expect(air.count).toBe(0);
  });
});
