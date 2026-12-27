import { describe, expect, it } from 'vitest';
import { HoundRig, PersonRig, PlayerRig, type PlayerState } from '../src/game/figures';
import type { Foe } from '../src/game/game';
import { Walker, joint } from '../src/game/motion';

const DT = 1 / 60, still: PlayerState = { x: 0, y: 0, a: 0, vx: 0, vy: 0, rifle: true, sawing: false, rushing: false, turning: 0, long: 0, roll: 0 };
const foe = (over: Partial<Foe> = {}) => ({ x: 0, y: 0, a: 0, vx: 0, vy: 0, trait: 0.3, step: 0, crawling: false, arms: [true, true], legs: [true, true], ...over }) as Foe;

describe('walking', () => {
  for (const [name, vx, vy] of [['ahead', 130, 0], ['back', -80, 0], ['sideways', 0, 120], ['slowly', 38, 0]] as const) it(`plants its feet and alternates them, going ${name}`, () => {
    const w = new Walker([{ x: 0, y: -9, group: 0 }, { x: 0, y: 9, group: 1 }]), steps = [0, 0];
    let x = 0, y = 0, was: { x: number; y: number; lift: number }[] = [], both = 0;
    for (let i = 0; i < 240; i++) {
      x += vx * DT; y += vy * DT;
      w.update(DT, x, y, 0, vx, vy, 1);
      w.feet.forEach((f, j) => {
        if (was[j]?.lift === 0 && f.lift === 0) expect(Math.hypot(f.x - was[j].x, f.y - was[j].y)).toBe(0);
        if (was[j]?.lift === 0 && f.lift > 0) steps[j]++;
        expect(Math.hypot(f.x - x, f.y - y)).toBeLessThan(38);
      });
      if (i > 60 && w.feet.every((f) => f.lift > 0.02)) both++;
      was = w.feet.map((f) => ({ ...f }));
    }
    expect(steps[0]).toBeGreaterThan(3);
    expect(Math.abs(steps[0] - steps[1])).toBeLessThan(2);
    expect(both).toBeLessThan(12);
  });
  it('stands still when the body does', () => {
    const w = new Walker([{ x: 0, y: -9, group: 0 }, { x: 0, y: 9, group: 1 }]);
    for (let i = 0; i < 60; i++) w.update(DT, 0, 0, 0, 0, 0, 1);
    expect(w.feet.map((f) => f.lift)).toEqual([0, 0]);
  });
});

describe('the player', () => {
  it('keeps both hands on the rifle once it is up', () => {
    const r = new PlayerRig();
    for (let i = 0; i < 40; i++) r.update(DT, still, 1);
    for (const hand of [r.hand, r.off]) expect(Math.abs(hand.y - r.gun.y)).toBeLessThan(2.5);
    expect(r.off.x).toBeGreaterThan(r.hand.x + 10);
  });
  it('brings the hatchet back to the same rest after every swing', () => {
    const r = new PlayerRig(), p = { ...still, rifle: false };
    for (let i = 0; i < 60; i++) r.update(DT, p, 1);
    const rest = { x: r.hand.x, y: r.hand.y, axe: r.axe.x };
    for (const swings of [1, 2, 3]) {
      for (let s = 0; s < swings; s++) { r.strike(0.42); let far = 0; for (let i = 0; i < 25; i++) { r.update(DT, p, 1); far = Math.max(far, Math.abs(r.axe.x - rest.axe)); } expect(far).toBeGreaterThan(0.9); }
      for (let i = 0; i < 40; i++) r.update(DT, p, 1);
      expect(Math.hypot(r.hand.x - rest.x, r.hand.y - rest.y)).toBeLessThan(1);
      expect(Math.abs(r.axe.x - rest.axe)).toBeLessThan(0.08);
    }
  });
  it('stays in one piece however fast the swings come', () => {
    const r = new PlayerRig(), p = { ...still, rifle: false };
    for (let i = 0; i < 300; i++) { if (i % 7 === 0) r.strike(0.12); r.update(DT, p, 1); expect(Math.abs(r.twist.x)).toBeLessThan(1); expect(Math.hypot(r.hand.x, r.hand.y)).toBeLessThan(36); }
  });
});

describe('the infected', () => {
  it('never jerks a Shambler\'s hands or folds an elbow inward through an attack', () => {
    const r = new PersonRig('shambler'), f = foe();
    let was = r.hands.map((h) => ({ x: h.x, y: h.y }));
    for (let i = 0; i < 150; i++) {
      r.update(DT, f, { coil: i > 40 && i < 75 ? (i - 40) / 35 : 0, leap: i >= 75 && i < 90, reel: i > 120 ? Math.max(0, 1 - (i - 120) / 10) : 0 });
      r.hands.forEach((h, k) => {
        expect(Math.hypot(h.x - was[k].x, h.y - was[k].y)).toBeLessThan(13);
        const side = k ? 1 : -1, s = { x: 3, y: side * 14 }, e = joint(s, h, 17, 17.8, side), cross = (h.x - s.x) * (e.y - s.y) - (h.y - s.y) * (e.x - s.x);
        expect(cross * side).toBeGreaterThanOrEqual(0);
      });
      was = r.hands.map((h) => ({ x: h.x, y: h.y }));
    }
  });
  it('gallops a Hound at speed and settles it when it stops', () => {
    const r = new HoundRig(), f = foe({ vx: 170 }), calm = { coil: 0, leap: false, reel: 0 };
    for (let i = 0; i < 60; i++) { f.x += 170 * DT; r.update(DT, f, calm); }
    expect(r.gait.x).toBeGreaterThan(0.9);
    f.vx = 0;
    for (let i = 0; i < 60; i++) r.update(DT, f, calm);
    expect(r.gait.x).toBeLessThan(0.05);
  });
});
