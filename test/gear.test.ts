import { afterEach, describe, expect, it } from 'vitest';
import { BLADES, FIRST, GUNS, kit, type Kit } from '../src/game/gear';
import { Game, idle, type Foe } from '../src/game/game';
import { BLADE_LIMIT, upgradesFor, type UpgradeId } from '../src/game/upgrades';
import { INFECTED } from '../src/game/infected';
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

describe('a chain on each blade', () => {
  const saw = (held: Kit, over: Partial<Foe> = {}) => { const r = face(held, 'hatchet', 44, over); r.g.arsenal.add('chainsaw'); r.g.player.safe = 9; return r; };
  /** Steps until the first damage, with the trigger held. */
  const first = (g: Game, f: Foe) => { const { hp } = f; for (let i = 1; i < 90; i++) { g.update(STEP, press); if (f.hp < hp) return { i, n: hp - f.hp }; } throw new Error('never landed'); };
  it('grinds at once on the hatchet, and lands as one heavy blow on the axe before it grinds', () => {
    const quick = saw(FIRST), slow = saw(HEAVY), a = first(quick.g, quick.f), b = first(slow.g, slow.f);
    expect(a.i).toBeLessThan(3);
    expect(b.i).toBeGreaterThan(BLADES.fellingAxe.wind * 60 - 2);
    expect(b.n).toBeGreaterThan(a.n * 3);
    expect([slow.g.arsenal.tally.grinds, slow.g.arsenal.tally.swings]).toEqual([0, 1]);
    for (let i = 0; i < 60; i++) slow.g.update(STEP, press);
    expect(slow.g.arsenal.tally.grinds).toBeGreaterThan(5);
  });
  it('has to be raised again on the axe after letting go, a kill or a hit', () => {
    const raises = (then: (g: Game, f: Foe) => void) => {
      const { g, f } = saw(HEAVY);
      for (let i = 0; i < 60; i++) g.update(STEP, press);
      expect(g.arsenal.tally.grinds).toBeGreaterThan(0);
      g.events.length = 0;
      then(g, f);
      const { grinds } = g.arsenal.tally;
      let up = 0;
      for (let i = 0; i < 60 && !up; i++) { g.update(STEP, press); if (g.events.some((e) => e.t === 'raise')) up = i + 1; }
      expect(up).toBeGreaterThan(0);
      return g.arsenal.tally.grinds - grinds;
    };
    expect(raises((g) => { for (let i = 0; i < 20; i++) g.update(STEP, wait); })).toBe(0);
    expect(raises((g) => { g.player.safe = 0; g.hurt(1, 0); g.player.safe = 9; })).toBe(0);
    expect(raises((g, f) => { g.foes.push({ ...f, x: 860, y: 520 }); f.hp = 0.1; })).toBeLessThan(2);
  });
});

describe('a round after the slow weapons are picked up', () => {
  it('still drops a Shambler with one swing or one nail in the first round of Hounds', () => {
    const { hp } = INFECTED.shambler, late = hp * 1.12;
    for (const [weapon, x] of [['rifle', 200], ['hatchet', 44]] as const) {
      const { g, f } = face(HEAVY, weapon, x, { hp: late });
      for (let i = 0; i < 40 && g.foes.includes(f); i++) g.update(STEP, i ? wait : press);
      expect(g.foes.includes(f), weapon).toBe(false);
    }
  });
  it('sends the first Hounds a few at a time, and still makes the round theirs', () => {
    let hounds = 0, all = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const g = new Game(seed, 5), met = new Set<Foe>();
      for (let i = 0; i < 60 * 60 && g.round <= 5 && !(g.round === 5 && !g.toSpawn && !g.foes.length); i++) {
        g.player.hp = 5;
        g.update(STEP, idle());
        for (const f of g.foes) if (!met.has(f)) { met.add(f); all++; if (f.kind === 'hound') hounds++; }
        expect(g.foes.filter((f) => f.kind === 'hound').length).toBeLessThanOrEqual(3);
        // Each lives a few seconds, as it would against someone fighting.
        if (i % 60 === 0 && g.foes.length) g.kill(g.foes[0], 0, true, false);
      }
    }
    expect(hounds / all).toBeGreaterThan(0.45);
  });
});

describe('paying for shots', () => {
  const guns: Kit[] = [FIRST, HEAVY], all = upgradesFor('rifle');
  const builds: UpgradeId[][] = [[], ...all.map((id) => [id]), all, [...all.filter((id) => id !== 'arcLamp'), 'arcLamp']];
  const ready = (held: Kit, build: UpgradeId[]) => { const { g } = face(held, 'rifle', 200); for (const id of build) g.arsenal.add(id); g.arsenal.ammo = 5; return g; };
  it.each(guns)('takes a round for every pull of the trigger, however short, with any upgrades: $gun', (held) => {
    for (const build of builds) {
      const g = ready(held, build);
      for (let tap = 1; tap <= 5; tap++) {
        g.update(STEP, press);
        expect(g.arsenal.ammo, `${build.join('+')}, tap ${tap}`).toBe(5 - tap);
        for (let i = 0; i < 90; i++) g.update(STEP, wait);
      }
      const { shots } = g.arsenal.tally;
      g.update(STEP, press);
      expect(g.arsenal.tally.shots, `${build.join('+')}, empty`).toBe(shots);
    }
  });
  it.each(guns)('burns each round for its whole time while the beam is held, the last one too: $gun', (held) => {
    const g = ready(held, ['arcLamp']);
    let lit = 0;
    for (let i = 0; i < 600; i++) { const { shots } = g.arsenal.tally; g.update(STEP, press); if (g.arsenal.tally.shots > shots) lit += 0.1; }
    expect(g.arsenal.ammo).toBe(0);
    expect(lit).toBeGreaterThan(5 * GUNS[held.gun].burn - 0.05);
    expect(lit).toBeLessThan(5 * GUNS[held.gun].burn + 0.15);
  });
});
