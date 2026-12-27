import { describe, expect, it } from 'vitest';
import { Camera } from '../src/core/camera';
import { RIFLE } from '../src/game/arsenal';
import { Game, MAX_ALIVE, idle, type Commands, type Event, type Foe } from '../src/game/game';
import { CROWD, INFECTED, type Kind } from '../src/game/infected';

const STEP = 1 / 60;

/** A simple player: backs away, shoots when loaded, swaps to the hatchet when empty or cornered. */
function bot(g: Game): Commands {
  const c = idle(), p = g.player;
  const near = [...g.foes].sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
  if (!near) return c;
  const dx = near.x - p.x, dy = near.y - p.y, d = Math.hypot(dx, dy) || 1;
  const want = g.arsenal.ammo === 0 || d < 55 ? 'hatchet' : 'rifle';
  c.swap = g.weapon !== want;
  c.ax = dx / d; c.ay = dy / d;
  c.aim = 1;
  c.fire = d < (g.weapon === 'rifle' ? 400 : 70);
  const back = near.windup > 0 || (g.weapon === 'rifle' && d < 140) ? -1 : 1;
  c.mx = dx / d * back; c.my = dy / d * back;
  c.move = d > 45 || back < 0 ? 1 : 0;
  c.dodge = near.windup > 0 && near.windup < 0.12;
  return c;
}
function play(seed: number, seconds: number, immortal: boolean, start = 1, player = bot) {
  const g = new Game(seed, start), log: Event[] = [];
  for (let i = 0; i < seconds * 60 && !g.over; i++) {
    if (immortal) g.player.hp = 5;
    const before = new Set(g.foes);
    g.update(STEP, player(g));
    for (const f of g.foes) {
      if (!before.has(f) && !f.risen) {
        const cx = Math.max(437, Math.min(1163, g.player.x)), cy = Math.max(201, Math.min(799, g.player.y));
        expect(Math.abs(f.x - cx) > 437 || Math.abs(f.y - cy) > 201, 'spawned in view').toBe(true);
      }
      expect(Number.isFinite(f.x + f.y + f.a)).toBe(true);
    }
    expect(g.foes.length).toBeLessThanOrEqual(MAX_ALIVE);
    expect(g.arsenal.ammo).toBeGreaterThanOrEqual(0);
    expect(g.arsenal.ammo).toBeLessThanOrEqual(g.arsenal.gunGear.capacity);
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
    const heard = new Set(log.flatMap((e) => e.t === 'voice' && e.kind !== 'haul' ? [e.kind] : []));
    expect([...heard].sort()).toEqual([...CROWD].sort());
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
  const attack = { ...idle(), ax: 1, aim: 1, fire: true };
  it('blade kills load the rifle and rifle kills do not', () => {
    const blade = duel('hatchet').g;
    blade.arsenal.ammo = 1;
    for (let i = 0; i < 40; i++) blade.update(STEP, { ...attack, fire: i === 0 });
    expect(blade.kills).toBe(1);
    expect(blade.arsenal.ammo).toBe(1 + RIFLE.refill);
    const rifle = duel('rifle').g;
    rifle.update(STEP, attack);
    expect(rifle.kills).toBe(1);
    expect(rifle.arsenal.ammo).toBe(rifle.arsenal.gunGear.capacity - 1);
  });
  it('an empty rifle does nothing but click', () => {
    const { g } = duel('rifle');
    g.arsenal.ammo = 0;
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
    g.arsenal.cool = 0;
    g.update(STEP, attack);
    for (let i = 0; i < 60; i++) g.update(STEP, idle());
    expect(g.foes.length).toBe(0);
  });
  it('a dodge avoids a hit, and standing still does not', () => {
    for (const dodge of [true, false]) {
      const { g, f } = duel('rifle');
      Object.assign(f, { x: g.player.x + 40, stagger: 0, windup: 0.05, a: Math.PI });
      g.update(STEP, { ...idle(), dodge, mx: 0, my: 1, move: dodge ? 1 : 0 });
      for (let i = 0; i < 16; i++) g.update(STEP, idle());
      expect(g.player.hp).toBe(dodge ? 5 : 4);
    }
  });
});

describe('infected attacks', () => {
  /** One infected of each kind walks up to the player and attacks. */
  const face = (kind: Kind, act: (g: Game, f: Foe) => Commands) => {
    let hurt = 0, strikes = 0, windups = 0;
    for (let seed = 1; seed <= 25; seed++) {
      const g = new Game(seed);
      while (!g.foes.length) g.update(STEP, idle());
      const f = g.foes[0], a = seed;
      g.toSpawn = 0;
      g.foes = [f];
      Object.assign(f, { kind, hp: 99, a: a + Math.PI, x: g.player.x + Math.cos(a) * 62, y: g.player.y + Math.sin(a) * 62, mode: 1, clock: 1, tx: g.player.x, ty: g.player.y });
      g.events = [];
      for (let i = 0; i < 180 && !strikes_(g); i++) g.update(STEP, act(g, f));
      windups += g.events.filter((e) => e.t === 'windup').length ? 1 : 0;
      strikes += strikes_(g);
      hurt += g.events.filter((e) => e.t === 'hurt').length;
    }
    return { hurt, strikes, windups };
  };
  const strikes_ = (g: Game) => g.events.filter((e) => e.t === 'strike').length;
  // The boss has its own versions of these in boss.test.ts.
  const kinds = CROWD;

  it.each(kinds)('%s: every blow lands on a player who stands still', (kind) => {
    expect(face(kind, idle)).toEqual({ hurt: 25, strikes: 25, windups: 25 });
  });
  it.each(kinds)('%s: stepping back within 0.2 s of the warning always avoids it', (kind) => {
    const r = face(kind, (g, f) => {
      const a = Math.atan2(g.player.y - f.y, g.player.x - f.x);
      return f.windup > 0 && f.windup < INFECTED[kind].windup - 0.2 ? { ...idle(), mx: Math.cos(a), my: Math.sin(a), move: 1, ax: -Math.cos(a), ay: -Math.sin(a), aim: 1 } : idle();
    });
    expect(r.strikes).toBeGreaterThan(0);
    expect(r.hurt).toBe(0);
  });
  it('a blow that connects is never swallowed by the moment of safety after a hit', () => {
    const { log } = play(3, 60, true, 8, idle);
    const hits = log.filter((e) => e.t === 'strike' && e.hit).length;
    expect(hits).toBeGreaterThan(0);
    expect(log.filter((e) => e.t === 'hurt').length).toBe(hits);
  });
});

describe('melee risk', () => {
  const nearest = (g: Game) => [...g.foes].sort((a, b) => Math.hypot(a.x - g.player.x, a.y - g.player.y) - Math.hypot(b.x - g.player.x, b.y - g.player.y))[0];
  /** Only ever walks backwards and swings, never reading the warnings. */
  const careless = (g: Game): Commands => {
    const f = nearest(g), c = idle();
    c.swap = g.weapon === 'rifle';
    if (!f) return c;
    const p = g.player, d = Math.hypot(f.x - p.x, f.y - p.y) || 1, x = (f.x - p.x) / d, y = (f.y - p.y) / d;
    return { ...c, ax: x, ay: y, aim: 1, fire: d < 75, mx: -x, my: -y, move: d < 110 ? 1 : 0 };
  };
  /** Hatchet only as well, but steps away from warnings and swings when they have missed. Reacts after 0.2 s. */
  const careful = (g: Game): Commands => {
    const c = careless(g), f = nearest(g), p = g.player;
    if (!f) return c;
    const seen = g.foes.filter((o) => o.lunge > 0 || (o.windup > 0 && o.windup < INFECTED[o.kind].windup - 0.2));
    if (seen.length) {
      let mx = 0, my = 0;
      for (const o of seen) { const d = Math.hypot(p.x - o.x, p.y - o.y) || 1; mx += (p.x - o.x) / d; my += (p.y - o.y) / d; }
      const m = Math.hypot(mx, my) || 1;
      return { ...c, fire: false, mx: mx / m, my: my / m, move: 1, dodge: seen.some((o) => o.lunge > 0 || o.windup < 0.05) };
    }
    const d = Math.hypot(f.x - p.x, f.y - p.y), open = f.stagger > 0;
    return { ...c, fire: d < 50, mx: open ? -c.mx : c.mx, my: open ? -c.my : c.my, move: open ? (d > 34 ? 1 : 0) : d < 75 ? 1 : 0 };
  };
  const rate = (player: (g: Game) => Commands, start: number) => {
    let hits = 0, kills = 0;
    for (const seed of [1, 2, 3, 4]) { const { g, log } = play(seed, 75, true, start, player); hits += log.filter((e) => e.t === 'hurt').length; kills += g.kills; }
    return { hits, kills, killsPerHit: kills / Math.max(1, hits) };
  };
  /** Shoots at range, uses the hatchet up close or when empty. */
  const sensible = (g: Game): Commands => {
    const f = nearest(g), c = careful(g), p = g.player;
    if (!f) return { ...c, swap: false };
    const d = Math.hypot(f.x - p.x, f.y - p.y), want = g.arsenal.ammo === 0 || (d < 80 && g.arsenal.ammo < g.arsenal.gunGear.capacity - 2) ? 'hatchet' : 'rifle';
    const threat = g.foes.some((o) => o.windup > 0 || o.lunge > 0);
    return { ...c, swap: g.weapon !== want, fire: want === 'rifle' ? d < 260 : c.fire, move: want === 'rifle' && !threat && d > 150 ? 0 : c.move };
  };
  /** Hatchet only: backs out of a wave of attacks, then steps in and swings until the next one starts. */
  const rhythm = (g: Game): Commands => {
    const f = nearest(g), c = careful(g);
    if (!f || g.foes.some((o) => o.lunge > 0 || (o.windup > 0 && o.windup < INFECTED[o.kind].windup - 0.2))) return c;
    const p = g.player, d = Math.hypot(f.x - p.x, f.y - p.y), attacked = g.foes.some((o) => o.windup > 0);
    return { ...c, fire: d < 50 && !attacked, mx: c.ax, my: c.ay, move: d > 38 && !attacked ? 1 : 0, dodge: false };
  };
  it('a horde can be beaten with an empty rifle', () => {
    let hits = 0, kills = 0, time = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const g = new Game(seed, 4);
      while (!g.foes.length) g.update(STEP, idle());
      const base = g.foes[0];
      g.toSpawn = 0;
      g.arsenal.ammo = 0;
      g.foes = Array.from({ length: 8 }, (_, i) => ({ ...base, kind: 'shambler' as Kind, hp: INFECTED.shambler.hp, trait: i / 8, arms: [true, true] as [boolean, boolean],
        x: g.player.x + Math.cos(i * 0.4) * (90 + (i % 3) * 25), y: g.player.y + Math.sin(i * 0.4) * (90 + (i % 3) * 25) }));
      g.events = [];
      let i = 0;
      for (; i < 60 * 40 && g.kills < 8; i++) { g.player.hp = 5; g.update(STEP, rhythm(g)); }
      time += i / 60;
      kills += g.kills;
      hits += g.events.filter((e) => e.t === 'hurt').length;
    }
    expect(kills).toBe(96);
    expect(hits / 12).toBeLessThan(1.5);
  });
  it('a sensible player outlasts a careless one', () => {
    const last = (player: (g: Game) => Commands) => [1, 2, 3].map((seed) => play(seed, 400, false, 1, player).g.round);
    const a = last(careless), c = last(sensible), mean = (n: number[]) => n.reduce((x, y) => x + y) / n.length;
    expect(mean(c)).toBeGreaterThan(mean(a) + 2);
  }, 20000);
  it.each([1, 3, 8])('from round %i, backing up and swinging gets hurt, and reading the warnings pays off', (start) => {
    const a = rate(careless, start), b = rate(careful, start);
    expect(a.hits).toBeGreaterThan(4);
    expect(b.killsPerHit).toBeGreaterThan(a.killsPerHit * 1.5);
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

describe('severed limbs', () => {
  const fresh = (seed: number) => { const g = new Game(seed); while (!g.foes.some((f) => f.kind === 'shambler')) g.update(1 / 60, { mx: 0, my: 0, move: 0, ax: 1, ay: 0, aim: 0, fire: false, swap: false, dodge: false }); g.events.length = 0; return { g, f: g.foes.find((o) => o.kind === 'shambler')! }; };
  const left = (f: { arms: boolean[]; legs: boolean[] }) => [...f.arms, ...f.legs].filter(Boolean).length;
  it('leaves the dead with exactly the limbs that did not come off', () => {
    for (let seed = 1; seed < 30; seed++) {
      const { g, f } = fresh(seed);
      f.hp = 9;
      for (const zone of ['leg', 'arm', 'leg', 'arm', 'arm', 'leg'] as const) g.damage(f, { n: 1, a: 0, zone, side: g.rng.range(-1, 1), blade: true });
      g.damage(f, { n: 99, a: 0, zone: 'body', side: 0, blade: true });
      expect(g.events.filter((e) => e.t === 'sever')).toHaveLength(4);
      expect(left(g.corpses[0].foe)).toBe(0);
    }
  });
  it('takes the limb off a body that is hacked where it lies', () => {
    for (let seed = 1; seed < 30; seed++) {
      const { g, f } = fresh(seed);
      g.damage(f, { n: 99, a: 0, zone: 'body', side: 0, blade: false });
      g.chopBodies(() => true, 0);
      const e = g.events.filter((o) => o.t === 'sever'), k = g.corpses[0];
      expect(e).toHaveLength(1);
      expect(left(k.foe)).toBe(3);
      if (e[0].t === 'sever') expect((e[0].limb === 'arm' ? k.foe.arms : k.foe.legs).filter(Boolean)).toHaveLength(1);
    }
  });
});
