import { describe, expect, it } from 'vitest';
import { FEW, GRACE, Game, HOWLS, REST, idle } from '../src/game/game';
import type { Sound } from '../src/core/audio';
import { Quiet } from '../src/game/quiet';

const STEP = 1 / 60;
const wait = (g: Game, seconds: number, each = () => {}) => { const log: string[] = []; for (let i = 0; i < seconds * 60; i++) { g.player.hp = 5; g.player.safe = 9; each(); g.update(STEP, idle()); log.push(...g.events.splice(0).map((e) => e.t)); } return log; };
/** A round whose last few stand about doing nothing. */
const left = (n: number, round = 2) => {
  const g = new Game(4, round);
  while (!g.foes.length) wait(g, 0.1);
  g.toSpawn = 0;
  g.foes = Array.from({ length: n }, (_, i) => ({ ...g.foes[0], x: g.player.x + 200 + i * 40, y: g.player.y }));
  g.scrip = 0;
  return { g, still: () => { for (const f of g.foes) f.stagger = 9; } };
};

describe('the quiet between rounds', () => {
  it('lasts thirty seconds', () => {
    const { g } = left(0), was = g.round;
    expect(wait(g, 0.1)).toContain('clear');
    wait(g, REST - 1);
    expect(g.round).toBe(was);
    wait(g, 1.5);
    expect(g.round).toBe(was + 1);
  });
  it('can be cut short, and only then', () => {
    const { g } = left(0), was = g.round;
    expect(g.call()).toBe(false);
    wait(g, 0.1);
    expect(g.waiting).toBe(true);
    expect(g.call()).toBe(true);
    expect(g.call()).toBe(false);
    expect(g.noise.loud).toBeGreaterThan(500);
    wait(g, 2);
    expect(g.round).toBe(was + 1);
  });
  it('cannot be cut short during an escape, before the first round, or where nobody comes', () => {
    const { g } = left(0);
    wait(g, 0.1);
    g.siege = true;
    expect(g.call()).toBe(false);
    expect(new Game(1).waiting).toBe(false);
    const calm = new Game(1); calm.calm = true; calm.round = 3; calm.rest = 20;
    expect(calm.waiting).toBe(false);
  });
});
describe('keeping a few alive', () => {
  it('buys no more than the time to finish them', () => {
    const { g, still } = left(FEW), was = g.round;
    wait(g, GRACE - 0.5, still);
    expect(g.rest).toBeLessThanOrEqual(0);
    const log = wait(g, REST + 1, still);
    expect(g.round).toBe(was + 1);
    expect(log).not.toContain('clear');
    // They are still there, and the whole of the next round comes as well.
    expect(g.foes.length + g.toSpawn).toBe(FEW + Game.size(was + 1));
  });
  it('still pays, once, for whoever falls before the next round', () => {
    const { g, still } = left(2);
    wait(g, GRACE + 5, still);
    const rest = g.rest;
    g.foes = [];
    expect(wait(g, 5).filter((t) => t === 'clear')).toHaveLength(1);
    expect(g.scrip).toBe(100);
    expect(g.rest).toBeLessThan(rest);
    expect(g.round).toBe(2);
  });
  it('makes no difference while there are more, while others are on their way, or beside a boss', () => {
    for (const set of [(g: Game) => { g.foes.push({ ...g.foes[0], x: g.foes[0].x + 300 }); }, (g: Game) => { g.toSpawn = 1; }, (g: Game) => { g.foes[0].boss = { coil: 0, update() {}, struck() {} }; }]) {
      const { g, still } = left(FEW);
      set(g);
      const { toSpawn } = g;
      wait(g, GRACE + 5, () => { still(); if (toSpawn) { g.toSpawn = 1; g.foes.length = FEW; } });
      expect(g.rest).toBeLessThanOrEqual(0);
    }
  });
});
describe('what is heard', () => {
  it('howls as the quiet runs out, and never otherwise', () => {
    const { g } = left(0), part = g.parts.find((q): q is Quiet => q instanceof Quiet)!;
    let howls = 0;
    const sound = { tone: (type: string) => { if (type === 'sawtooth') howls++; }, burst() {} } as unknown as Sound, hear = () => part.sounds(sound, STEP);
    wait(g, REST - HOWLS[0] - 1, hear);
    expect(howls).toBe(0);
    wait(g, HOWLS[0] + 0.5, hear);
    expect(howls).toBe(HOWLS.length);
    wait(g, 5, hear);
    expect(howls).toBe(HOWLS.length);
  });
});
