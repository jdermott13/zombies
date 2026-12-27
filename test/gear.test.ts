import { afterEach, describe, expect, it } from 'vitest';
import { BLADES, FIRST, GUNS, kit, type Kit } from '../src/game/gear';
import { Game, idle, type Foe } from '../src/game/game';
import { BLADE_LIMIT } from '../src/game/upgrades';
import { choose, grant, has, loadout } from '../src/game/unlocks';

const STEP = 1 / 60, HEAVY: Kit = { gun: 'nailGun', blade: 'fellingAxe' };
const press = { ...idle(), ax: 1, aim: 1, fire: true }, wait = { ...press, fire: false };
/** One infected in front of the player, too tough to die unless told otherwise. */
const face = (held: Kit, weapon: 'rifle' | 'hatchet', x: number, over: Partial<Foe> = {}) => {
  const g = new Game(5);
  while (!g.foes.length) g.update(STEP, idle());
  const f = g.foes[0];
  g.arena.setBlocks([]);
  g.toSpawn = 0;
  g.foes = [f];
  g.weapon = weapon;
  g.arsenal.equip(held);
  Object.assign(g.player, { x: 800, y: 500, a: 0, vx: 0, vy: 0 });
  Object.assign(f, { kind: 'shambler', x: 800 + x, y: 500, a: Math.PI, hp: 1e5, stagger: 0, windup: 0, lunge: 0, vx: 0, vy: 0, ...over });
  g.events.length = 0;
  return { g, f };
};

describe('choosing what to start with', () => {
  afterEach(() => grant());
  const allowed = (id: string) => id === 'rifle' || id === 'hatchet' || has(id as 'nailGun');
  it('starts with the rifle and the hatchet, and with nothing that is locked or unknown', () => {
    expect(kit({}, allowed)).toEqual(FIRST);
    expect(kit({ gun: 'nailGun', blade: 'fellingAxe' }, allowed)).toEqual(FIRST);
    expect(kit({ gun: 'fellingAxe', blade: 'toString' }, () => true)).toEqual(FIRST);
  });
  it('keeps a choice once it is unlocked', () => {
    grant('nailGun', 'fellingAxe');
    choose('gun', 'nailGun');
    choose('blade', 'fellingAxe');
    expect(kit(loadout(), allowed)).toEqual(HEAVY);
    choose('gun');
    expect(kit(loadout(), allowed)).toEqual({ gun: 'rifle', blade: 'fellingAxe' });
  });
  it('loads the gun it is given', () => {
    const { g } = face(HEAVY, 'rifle', 200);
    expect(g.arsenal.ammo).toBe(GUNS.nailGun.capacity);
  });
});

describe('the felling axe', () => {
  it('lands only after it has been raised', () => {
    const { g, f } = face(HEAVY, 'hatchet', 40, { stagger: 9 });
    let at = 0;
    for (let i = 0; i < 40 && !at; i++) { g.update(STEP, i ? wait : press); if (f.hp < 1e5) at = i * STEP; }
    expect(at).toBeGreaterThan(BLADES.fellingAxe.wind - 0.03);
    expect(at).toBeLessThan(BLADES.fellingAxe.wind + 0.05);
  });
  it('is thrown away by a hit, held through a dodge and dropped by a swap', () => {
    for (const [what, lands] of [['hurt', false], ['dodge', true], ['swap', false]] as const) {
      const { g, f } = face(HEAVY, 'hatchet', 40, { stagger: 9 });
      for (let i = 0; i < 60; i++) {
        if (i === 5 && what === 'hurt') g.hurt(1, 0);
        g.update(STEP, { ...(i ? wait : press), dodge: i === 5 && what === 'dodge', swap: i === 5 && what === 'swap' });
        Object.assign(f, { x: g.player.x + 40, y: g.player.y });
      }
      expect(f.hp < 1e5, what).toBe(lands);
    }
  });
  it('comes round again sooner after a kill', () => {
    const gap = (hp: number) => {
      const { g, f } = face(HEAVY, 'hatchet', 40), at: number[] = [];
      for (let i = 0; i < 200 && at.length < 2; i++) {
        if (!at.length) Object.assign(f, { x: g.player.x + 40, y: g.player.y, hp, stagger: 9 });
        g.update(STEP, press);
        if (g.events.splice(0).some((e) => e.t === 'swing')) at.push(i);
      }
      return at[1] - at[0];
    };
    expect(gap(1)).toBeLessThan(gap(1e5) * 0.75);
  });
  it('never reaches as far as the limit for blades', () => {
    const { g, f } = face(HEAVY, 'hatchet', BLADE_LIMIT, { stagger: 1e9 });
    for (let i = 0; i < 6; i++) g.arsenal.add('longHaft');
    for (let i = 0; i < 300; i++) { Object.assign(g.player, { x: 800, y: 500 }); Object.assign(f, { x: 800 + BLADE_LIMIT, y: 500, vx: 0, vy: 0 }); g.update(STEP, press); }
    expect(f.hp).toBe(1e5);
  });
});

describe('the nail gun', () => {
  it('pins a body to the spot for a while, and then lets it go', () => {
    const { g, f } = face(HEAVY, 'rifle', 200);
    g.update(STEP, press);
    expect(f.hp).toBeLessThan(1e5);
    g.update(STEP, wait);
    const { x, y } = f;
    let free = 0;
    for (let i = 1; i < 180 && !free; i++) { g.update(STEP, wait); if (Math.hypot(f.x - x, f.y - y) > 6) free = i * STEP; }
    expect(free).toBeGreaterThan(GUNS.nailGun.pin - 0.15);
    expect(free).toBeLessThan(GUNS.nailGun.pin + 0.6);
  });
  it('stops an attack that has begun', () => {
    const { g, f } = face(HEAVY, 'rifle', 50, { windup: 0.4 });
    g.update(STEP, press);
    expect(f.windup).toBe(0);
    for (let i = 0; i < 60; i++) g.update(STEP, wait);
    expect(g.player.hp).toBe(5);
  });
  it('is slower and shorter than the rifle, and quieter', () => {
    const fired = (held: Kit) => { const { g } = face(held, 'rifle', 200); for (let i = 0; i < 300; i++) { g.arsenal.ammo = 5; g.update(STEP, press); } return g.arsenal.tally.shots; };
    expect(fired(HEAVY)).toBeLessThan(fired(FIRST) * 0.65);
    const far = face(HEAVY, 'rifle', 450);
    far.g.update(STEP, press);
    expect(far.f.hp).toBe(1e5);
    expect(far.g.noise.loud).toBeLessThan(300);
  });
});
