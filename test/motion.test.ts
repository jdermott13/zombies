import { describe, expect, it } from 'vitest';
import { HoundRig, PersonRig, PlayerRig, type PlayerState } from '../src/game/figures';
import { HaulRig } from '../src/game/bossview';
import { idle, type Foe } from '../src/game/game';
import { BLADE_HOLDS, LOADING, inHand, type Load } from '../src/game/holds';
import { Walker, joint } from '../src/game/motion';
import { STEP, duel } from './bossbot';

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

describe('carrying something', () => {
  const kits = [['rifle', { gun: 'rifle', blade: 'hatchet' }, true], ['nail gun', { gun: 'nailGun', blade: 'hatchet' }, true], ['hatchet', { gun: 'rifle', blade: 'hatchet' }, false], ['axe', { gun: 'rifle', blade: 'fellingAxe' }, false]] as const;
  /** Plays one thing after another, and gives back every frame. */
  const play = (p: PlayerState, hands: 1 | 2, plan: [Load['doing'] | undefined, number][]) => {
    const r = new PlayerRig(), frames: { hand: { x: number; y: number }; off: { x: number; y: number }; stowed: { x: number; y: number }; slung: number; item: { x: number; y: number }; held: boolean }[] = [];
    for (let i = 0; i < 90; i++) r.update(DT, p, 1);
    for (const [doing, seconds] of plan) for (let i = 0; i < seconds * 60; i++) {
      const load: Load | undefined = doing && { art: 'dish1', hands, doing, since: i * DT, at: { x: 30, y: 12 } };
      r.update(DT, { ...p, load }, 1);
      frames.push({ hand: { x: r.hand.x, y: r.hand.y }, off: { x: r.off.x, y: r.off.y }, stowed: { ...r.stowed }, slung: r.slung, item: { ...r.item }, held: !!load && inHand(load) });
    }
    return { r, frames };
  };
  const gap = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
  for (const [name, kit, rifle] of kits) for (const hands of [1, 2] as const) it(`starts and ends with the ${name}, with ${hands === 1 ? 'one hand' : 'both hands'} on it`, () => {
    const p: PlayerState = { ...still, kit, rifle }, { r, frames } = play(p, hands, [['take', LOADING.held], ['hold', 1], ['fill', LOADING.filled], ['hold', 0.4], ['put', LOADING.free], [undefined, 1.2]]);
    for (let i = 1; i < frames.length; i++) {
      const a = frames[i - 1], b = frames[i];
      expect(gap(a.hand, b.hand), `right hand at ${i}`).toBeLessThan(7);
      expect(gap(a.off, b.off), `left hand at ${i}`).toBeLessThan(7);
      if (a.slung > 0 && b.slung > 0) expect(gap(a.stowed, b.stowed), `weapon at ${i}`).toBeLessThan(9);
      // It never leaves the hands once they have it.
      if (b.held) expect(Math.min(gap(b.hand, b.item), gap(b.off, b.item)), `hold at ${i}`).toBeLessThan(12.5);
    }
    // The weapon goes first, and the hands only then.
    expect(frames[Math.round(LOADING.slung * 60)].slung).toBeGreaterThan(0.95);
    const rest = new PlayerRig(); for (let i = 0; i < 200; i++) rest.update(DT, p, 1);
    expect(r.slung).toBe(0); expect(gap(r.hand, rest.hand)).toBeLessThan(1.2); expect(gap(r.off, rest.off)).toBeLessThan(1.2);
  });
  it('can be broken off at any moment', () => {
    for (const [, kit, rifle] of kits) for (const cut of [0.1, 0.3, 0.5, 0.7]) {
      const { r, frames } = play({ ...still, kit, rifle }, 2, [['take', cut], [undefined, 1]]);
      for (let i = 1; i < frames.length; i++) for (const k of ['hand', 'off'] as const) expect(gap(frames[i - 1][k], frames[i][k])).toBeLessThan(8);
      expect(r.slung).toBe(0);
    }
  });
});

describe('heavy weapons in hand', () => {
  const kit = { gun: 'nailGun', blade: 'fellingAxe' } as const, axe: PlayerState = { ...still, rifle: false, kit }, held = BLADE_HOLDS.fellingAxe;
  const ready = (p: PlayerState) => { const r = new PlayerRig(); for (let i = 0; i < 90; i++) r.update(DT, p, 1); return r; };
  /** Both hands stay on the haft, and near enough for the arms to hold them. */
  const gripped = (r: PlayerRig) => {
    expect(Math.hypot(r.off.x - r.hand.x + Math.cos(r.axe.x) * held.butt, r.off.y - r.hand.y + Math.sin(r.axe.x) * held.butt)).toBeLessThan(0.01);
    for (const [h, side] of [[r.hand, 1], [r.off, -1]] as const) { const t = r.twist.x, s = { x: 3.5 * Math.cos(t) - side * 13.5 * Math.sin(t), y: 3.5 * Math.sin(t) + side * 13.5 * Math.cos(t) }; expect(Math.hypot(h.x - s.x, h.y - s.y)).toBeLessThan(37); }
  };
  it('keeps both hands on the nail gun', () => {
    const r = ready({ ...still, kit });
    for (const hand of [r.hand, r.off]) expect(Math.abs(hand.y - r.gun.y)).toBeLessThan(2.5);
    expect(r.off.x).toBeGreaterThan(r.hand.x + 10);
  });
  it('raises the axe, cuts faster than it rose, follows through and comes back to rest', () => {
    const r = ready(axe), rest = { x: r.hand.x, y: r.hand.y, axe: r.axe.x };
    for (const side of [1, -1]) {
      let was = r.axe.x, up = 0, down = 0;
      r.raise();
      for (let i = 0; i < 17; i++) { r.update(DT, axe, 1); gripped(r); up = Math.max(up, Math.abs(r.axe.x - was)); was = r.axe.x; }
      expect(r.axe.x * side).toBeGreaterThan(1.7);
      expect(r.trail.length).toBe(0);
      r.strike(0.77);
      for (let i = 0; i < 12; i++) { r.update(DT, axe, 1); gripped(r); down = Math.max(down, Math.abs(r.axe.x - was)); was = r.axe.x; }
      expect(down).toBeGreaterThan(up);
      expect(r.axe.x * side).toBeLessThan(-1.2);
    }
    for (let i = 0; i < 90; i++) { r.update(DT, axe, 1); gripped(r); }
    expect(Math.hypot(r.hand.x - rest.x, r.hand.y - rest.y)).toBeLessThan(1);
    expect(Math.abs(r.axe.x - rest.axe)).toBeLessThan(0.08);
  });
  it('sinks back without a jump when the swing is thrown away', () => {
    const r = ready(axe), rest = r.axe.x;
    r.raise();
    for (let i = 0; i < 9; i++) r.update(DT, axe, 1);
    r.fumble();
    for (let i = 0; i < 90; i++) { const x = r.hand.x, y = r.hand.y, a = r.axe.x; r.update(DT, axe, 1); gripped(r); expect(Math.hypot(r.hand.x - x, r.hand.y - y)).toBeLessThan(5); expect(Math.abs(r.axe.x - a)).toBeLessThan(0.4); }
    expect(Math.abs(r.axe.x - rest)).toBeLessThan(0.08);
  });
});

describe('the infected', () => {
  it('never jerks a Shambler\'s hands or folds an elbow inward through an attack', () => {
    const r = new PersonRig('shambler'), f = foe();
    let was = r.hands.map((h) => ({ x: h.x, y: h.y }));
    for (let i = 0; i < 150; i++) {
      r.update(DT, f, { coil: i > 40 && i < 75 ? (i - 40) / 35 : 0, leap: i >= 75 && i < 90, reel: i > 120 ? Math.max(0, 1 - (i - 120) / 10) : 0, call: 0 });
      r.hands.forEach((h, k) => {
        expect(Math.hypot(h.x - was[k].x, h.y - was[k].y)).toBeLessThan(13);
        const side = k ? 1 : -1, s = { x: 3, y: side * 14 }, e = joint(s, h, 17, 17.8, side), cross = (h.x - s.x) * (e.y - s.y) - (h.y - s.y) * (e.x - s.x);
        expect(cross * side).toBeGreaterThanOrEqual(0);
      });
      was = r.hands.map((h) => ({ x: h.x, y: h.y }));
    }
  });
  it('gallops a Hound at speed and settles it when it stops', () => {
    const r = new HoundRig(), f = foe({ vx: 170 }), calm = { coil: 0, leap: false, reel: 0, call: 0 };
    for (let i = 0; i < 60; i++) { f.x += 170 * DT; r.update(DT, f, calm); }
    expect(r.gait.x).toBeGreaterThan(0.9);
    f.vx = 0;
    for (let i = 0; i < 60; i++) r.update(DT, f, calm);
    expect(r.gait.x).toBeLessThan(0.05);
  });
  // Cut off at every stage: before the breath is in, halfway through, and never.
  it.each([6, 14, 40, 999])('moves a call through the whole body without a jerk, even cut short after %i frames', (cut) => {
    const p = new PersonRig('listener'), h = new HoundRig(), f = foe();
    const call = (i: number) => i < 0 || i >= Math.min(cut, 60) ? 0 : i < 14 ? -Math.sin(i / 14 * Math.PI / 2) : 1, now = (i: number) => ({ coil: 0, leap: false, reel: i >= cut && i < cut + 10 ? 1 - (i - cut) / 10 : 0, call: call(i) });
    for (let i = -60; i < 0; i++) { p.update(DT, f, now(i)); h.update(DT, f, now(i)); }
    const rest = { x: p.hands[0].x, y: p.hands[0].y };
    let was = { ...rest }, sat = 0, far = 0;
    for (let i = 0; i < 160; i++) {
      const before = h.call.x;
      p.update(DT, f, now(i)); h.update(DT, f, now(i));
      const { x, y } = p.hands[0];
      expect(Math.hypot(x - was.x, y - was.y)).toBeLessThan(13);
      expect(Math.abs(h.call.x - before)).toBeLessThan(0.25);
      was = { x, y };
      sat = Math.max(sat, h.call.x); far = Math.max(far, Math.hypot(x - rest.x, y - rest.y));
    }
    if (cut >= 40) { expect(sat).toBeGreaterThan(0.95); expect(far).toBeGreaterThan(25); }
    expect(Math.abs(h.call.x)).toBeLessThan(0.02);
    expect(Math.abs(p.call.x)).toBeLessThan(0.02);
  });
});

describe('the men on the bear', () => {
  it.each([['axe', 0, -1.6, 75], ['saw', 2, Math.PI, 95], ['pike', 1, 0.3, 125]] as const)('%s: winds up, strikes much faster, follows through and eases back to rest', (move, who, off, d) => {
    const { g, f, h } = duel(1, 200), p = g.player, rig = new HaulRig(), man = rig.men[who], at = () => move === 'pike' ? man.out.x / 40 : man.tool.x;
    Object.assign(f, { a: 0, x: p.x - Math.cos(off) * d, y: p.y - Math.sin(off) * d });
    const run = () => { p.hp = 5; (h as unknown as { cool: number }).cool = 99; g.update(STEP, idle()); rig.update(STEP, f); };
    for (let i = 0; i < 90; i++) run();
    const rest = at(), top = { tell: 0, strike: 0, back: 0 };
    let end = 0, past = 0, held = 0, was = rest;
    Object.assign(h, { phase: 'tell', move, t: 0 });
    for (let i = 0; i < 260; i++) {
      run();
      const v = Math.abs(at() - was), phase = h.phase === 'tell' ? 'tell' : h.phase === 'strike' ? 'strike' : 'back';
      top[phase] = Math.max(top[phase], v);
      if (phase === 'strike') end = at(); else if (phase === 'back') { past = Math.max(past, at() - end); if (Math.abs(at() - end) < 0.5) held++; }
      was = at();
    }
    expect(top.strike).toBeGreaterThan(top.tell * 1.8);
    expect(top.strike).toBeGreaterThan(top.back * 1.1);
    // A swing is carried on past the blow by its own weight. A stab stays where it landed for a moment.
    if (move !== 'pike') expect(past).toBeGreaterThan(0.2);
    expect(held).toBeGreaterThan(10);
    expect(Math.abs(at() - rest)).toBeLessThan(0.35);
  });
});
