import { describe, expect, it } from 'vitest';
import { Camera } from '../src/core/camera';
import { Game, MAX_ALIVE, RIFLE, idle, type Commands, type Event } from '../src/game/game';
import { INFECTED } from '../src/game/infected';

const STEP = 1 / 60;

/** A simple player: backs away, shoots when loaded, swaps to the hatchet when empty or cornered. */
function bot(g: Game): Commands {
  const c = idle(), p = g.player;
  const near = [...g.foes].sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
  if (!near) return c;
  const dx = near.x - p.x, dy = near.y - p.y, d = Math.hypot(dx, dy) || 1;
  const want = g.ammo === 0 || d < 55 ? 'hatchet' : 'rifle';
  c.swap = g.weapon !== want;
  c.ax = dx / d; c.ay = dy / d;
  c.aim = d < (g.weapon === 'rifle' ? 400 : 70) ? 1 : 0.5;
  const back = near.windup > 0 || (g.weapon === 'rifle' && d < 140) ? -1 : 1;
  c.mx = dx / d * back; c.my = dy / d * back;
  c.move = d > 45 || back < 0 ? 1 : 0;
  c.dodge = near.windup > 0 && near.windup < 0.12;
  return c;
}
function play(seed: number, seconds: number, immortal: boolean, start = 1) {
  const g = new Game(seed, start), log: Event[] = [];
  for (let i = 0; i < seconds * 60 && !g.over; i++) {
    if (immortal) g.player.hp = 5;
    const before = new Set(g.foes);
    g.update(STEP, bot(g));
    for (const f of g.foes) {
      if (!before.has(f) && !f.risen) {
        const cx = Math.max(437, Math.min(1163, g.player.x)), cy = Math.max(201, Math.min(799, g.player.y));
        expect(Math.abs(f.x - cx) > 437 || Math.abs(f.y - cy) > 201, 'spawned in view').toBe(true);
      }
      expect(Number.isFinite(f.x + f.y + f.a)).toBe(true);
    }
    expect(g.foes.length).toBeLessThanOrEqual(MAX_ALIVE);
    expect(g.ammo).toBeGreaterThanOrEqual(0);
    expect(g.ammo).toBeLessThanOrEqual(RIFLE.capacity);
    log.push(...g.events.splice(0));
  }
  return { g, log };
}

describe('rounds', () => {
  it.each([1, 2, 3])('never stall: seed %i keeps advancing', (seed) => {
    const { g } = play(seed, 420, true);
    expect(g.round).toBeGreaterThanOrEqual(5);
  });
  it('late rounds bring in every kind of infected', () => {
    const { log } = play(4, 150, true, 8);
    const heard = new Set(log.flatMap((e) => e.t === 'voice' ? [e.kind] : []));
    expect([...heard].sort()).toEqual(Object.keys(INFECTED).sort());
  });
  it('replays identically from the same seed', () => {
    const a = play(9, 60, true).g, b = play(9, 60, true).g;
    expect([a.kills, a.player.x, a.scrip]).toEqual([b.kills, b.player.x, b.scrip]);
  });
});

describe('combat', () => {
  const duel = (weapon: 'rifle' | 'hatchet') => {
    const g = new Game(5);
    g.weapon = weapon;
    while (!g.foes.length) g.update(STEP, idle());
    const f = g.foes[0];
    g.toSpawn = 0;
    Object.assign(f, { x: g.player.x + 36, y: g.player.y, hp: 1, stagger: 5 });
    g.player.a = 0;
    return { g, f };
  };
  const attack = { ...idle(), ax: 1, aim: 1 };
  it('blade kills load the rifle and rifle kills do not', () => {
    const blade = duel('hatchet').g;
    blade.ammo = 1;
    blade.update(STEP, attack);
    expect(blade.kills).toBe(1);
    expect(blade.ammo).toBe(1 + RIFLE.refill);
    const rifle = duel('rifle').g;
    rifle.update(STEP, attack);
    expect(rifle.kills).toBe(1);
    expect(rifle.ammo).toBe(RIFLE.capacity - 1);
  });
  it('an empty rifle does nothing but click', () => {
    const { g } = duel('rifle');
    g.ammo = 0;
    g.update(STEP, attack);
    expect(g.kills).toBe(0);
    expect(g.events.some((e) => e.t === 'empty')).toBe(true);
  });
  it('whole bodies can rise, and chopped ones cannot', () => {
    const { g, f } = duel('rifle');
    g.rest = 999;
    g.foes = [];
    const body = () => ({ foe: f, x: g.player.x + 40, y: g.player.y, a: 0, head: true, whole: true, rise: 0.5 });
    g.corpses = [body()];
    for (let i = 0; i < 60; i++) g.update(STEP, idle());
    expect(g.foes.length).toBe(1);
    g.foes = [];
    g.corpses = [body()];
    g.weapon = 'hatchet';
    g.cool = 0;
    g.update(STEP, attack);
    for (let i = 0; i < 60; i++) g.update(STEP, idle());
    expect(g.foes.length).toBe(0);
  });
  it('a dodge avoids a hit, and standing still does not', () => {
    for (const dodge of [true, false]) {
      const { g, f } = duel('rifle');
      Object.assign(f, { x: g.player.x + 24, stagger: 0, windup: 0.05, a: Math.PI });
      g.update(STEP, { ...idle(), dodge, mx: 0, my: 1, move: dodge ? 1 : 0 });
      for (let i = 0; i < 5; i++) g.update(STEP, idle());
      expect(g.player.hp).toBe(dodge ? 5 : 4);
    }
  });
});

describe('camera', () => {
  it('stays calm while the aim spins', () => {
    const cam = new Camera();
    cam.snap(800, 500);
    let last = cam.corner(874, 402, 1600, 1000), worst = 0;
    for (let i = 0; i < 300; i++) {
      cam.update(STEP, 800, 500, i % 20 < 10 ? 0 : Math.PI, true);
      const now = cam.corner(874, 402, 1600, 1000);
      worst = Math.max(worst, Math.hypot(now.x - last.x, now.y - last.y));
      last = now;
    }
    expect(worst).toBeLessThanOrEqual(1.5);
  });
});
