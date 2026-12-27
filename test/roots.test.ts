import { describe, expect, it } from 'vitest';
import { Game, idle, type Foe } from '../src/game/game';
import { INFECTED, type Kind } from '../src/game/infected';
import { LIFE, MAX_ROOTS, RISE, Roots, WITHER } from '../src/game/roots';
import { drag } from '../src/game/upgrades';

const STEP = 1 / 60;
/** A quiet field with one infected on it, and the upgrade owned. */
const field = (over: Partial<Foe> = {}, owned = 1) => {
  const g = new Game(5);
  while (!g.foes.length) g.update(STEP, idle());
  const f = g.foes[0], p = g.player;
  g.toSpawn = 0;
  g.arena.setBlocks([]);
  g.weapon = 'hatchet';
  for (let i = 0; i < owned; i++) g.arsenal.add('rootRot');
  Object.assign(f, { kind: 'shambler', x: p.x + 300, y: p.y, stagger: 0, trait: 0.5, ...over });
  return { g, f, p, roots: g.arsenal.roots };
};
const fall = (g: Game, x: number, y: number, blade = true) => g.arsenal.killed({ x, y } as never, blade);

describe('Root Rot', () => {
  it('grows where the blade cut someone down, not where the gun shot them, and not unless it is owned', () => {
    const { g, p, roots } = field(), without = field({}, 0);
    fall(g, p.x + 60, p.y, false);
    expect(roots.patches.length).toBe(0);
    fall(g, p.x + 60, p.y);
    fall(without.g, p.x + 60, p.y);
    expect([roots.patches.length, without.roots.patches.length]).toEqual([1, 0]);
  });
  it('comes up and withers away smoothly, and never jumps', () => {
    const { g, p, roots } = field();
    fall(g, p.x + 60, p.y);
    const [q] = roots.patches;
    let last = 0, full = 0;
    for (let i = 0; i < (LIFE + 1) * 60; i++) { g.update(STEP, idle()); g.player.hp = 5; const up = roots.patches.includes(q) ? Roots.up(q) : 0; expect(Math.abs(up - last)).toBeLessThan(0.04); last = up; if (up === 1) full++; }
    expect(full * STEP).toBeGreaterThan(LIFE - RISE - WITHER - 0.1);
    expect(roots.patches.length).toBe(0);
  });
  it('holds only so many, and lets the oldest wither instead of vanish', () => {
    const { g, p, roots } = field();
    for (let i = 0; i < MAX_ROOTS + 6; i++) { fall(g, p.x + 60 + i * 30, p.y); for (let k = 0; k < 3; k++) g.update(STEP, idle()); }
    expect(roots.patches.filter((q) => q.life > WITHER).length).toBe(MAX_ROOTS);
    expect(roots.patches.length).toBe(MAX_ROOTS + 6);
    fall(g, roots.patches[10].x + 5, p.y);
    expect(roots.patches.length).toBe(MAX_ROOTS + 6);
  });
  it('slows walking but leaves the warning, the leap and the blow as they were', () => {
    for (const kind of ['shambler', 'runner', 'hound', 'listener'] as Kind[]) {
      const blow = (rooted: boolean) => {
        const { g, f, p, roots } = field({ kind, a: Math.PI, windup: INFECTED[kind].windup, x: 0 }, 3);
        Object.assign(f, { x: p.x + 40, y: p.y });
        if (rooted) { fall(g, f.x, f.y); roots.patches[0].age = 5; }
        for (let i = 1; i < 120; i++) { g.update(STEP, idle()); if (g.events.some((e) => e.t === 'hurt')) return i; }
        return 0;
      };
      expect(blow(true), kind).toBeGreaterThan(0);
      expect(blow(true), kind).toBe(blow(false));
    }
  });
  it('never slows the player', () => {
    const walk = (rooted: boolean) => { const { g, p, roots } = field({ x: 3000 }); const x = p.x; for (let i = 0; rooted && i < 6; i++) fall(g, x + i * 30, p.y); for (const q of roots.patches) q.age = 5; for (let i = 0; i < 60; i++) g.update(STEP, { ...idle(), mx: 1, move: 1 }); return p.x - x; };
    expect(walk(true)).toBeCloseTo(walk(false), 5);
  });
  it('does no more to someone standing in several at once', () => {
    const { g, f, p, roots } = field({}, 2);
    Object.assign(f, { x: p.x + 90, y: p.y });
    for (const d of [60, 90, 120]) fall(g, p.x + d, p.y);
    for (const q of roots.patches) q.age = 5;
    expect(roots.slow(f)).toBeCloseTo(drag(2), 5);
  });
});
