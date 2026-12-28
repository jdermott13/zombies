import { afterEach, describe, expect, it } from 'vitest';
import { Game, idle } from '../src/game/game';
import { STATIONS } from '../src/game/shop';
import { grant } from '../src/game/unlocks';
import { ALL, BLADE_LIMIT, FUSIONS, PAW, TROPHIES, UPGRADES, compile, fusable, fuse, fusionsFor, partsOf, stacks, trophiesFor, upgradesFor, type FusedId, type UpgradeId, type WeaponId } from '../src/game/upgrades';
import { range, strength } from './range';

const STEP = 1 / 60;
const of = (id: FusedId) => [...partsOf(id)!];
const both = ['rifle', 'hatchet'] as const;
const start = (seed = 5) => { const g = new Game(seed); while (!g.foes.length) g.update(STEP, idle()); g.toSpawn = 0; g.arena.setBlocks([]); return g; };
/** Bodies standing in a ring round a spot beside the player. They don't die or move. */
const ring = (g: Game, x: number, y: number, r: number, n = 12) => Array.from({ length: n }, (_, i) => ({ ...g.foes[0], kind: 'shambler' as const, hp: 1e6, stagger: 1e9, x: x + Math.cos(i * 6.283 / n) * r, y: y + Math.sin(i * 6.283 / n) * r }));

afterEach(() => grant());

describe('what goes with what', () => {
  it('gives every upgrade exactly one partner, on the same weapon', () => {
    expect(FUSIONS.flatMap(of).sort()).toEqual([...ALL, ...TROPHIES].sort());
    for (const id of FUSIONS) for (const o of of(id)) expect(UPGRADES[o].weapon).toBe(UPGRADES[id].weapon);
  });
  it.each(FUSIONS)('%s keeps everything it was made from', (id) => {
    const { gun, blade } = compile([id]), was = compile(of(id));
    const { fused: _g, ...g } = gun, { fused: _b, fed: _f, ...b } = blade, { fused: _h, ...g2 } = was.gun, { fused: _c, fed: _e, ...b2 } = was.blade;
    expect([g, b]).toEqual([g2, b2]);
    expect(of(id).map((o) => stacks([id, of(id)[0]], o))).toEqual([2, 1]);
  });
  it('leaves the leading form in the lead, whatever is fused', () => {
    for (const w of both) for (const lead of upgradesFor(w).filter((id) => UPGRADES[id].layer === 'form')) {
      const owned: UpgradeId[] = [...upgradesFor(w).filter((id) => id !== lead), ...trophiesFor(w), lead], form = () => { const c = compile(owned); return w === 'rifle' ? c.gun.form : c.blade.form; }, before = form();
      for (const id of fusionsFor(w)) { expect(fuse(owned, id)).toBe(true); expect(form(), id).toBe(before); }
      expect(owned.length).toBe(8);
      expect(fusable(owned)).toEqual([]);
    }
  });
});

describe('the still', () => {
  const at = () => { const g = new Game(5); g.scrip = 5000; for (const id of of('burrs')) g.arsenal.add(id); return g; };
  it('is cold until it is earned, then works in the same run', () => {
    const g = at();
    expect(g.shop.fuse('burrs')).toBe(false);
    expect(g.shop.sign('still')).toEqual({ text: 'A cold still', poor: true });
    grant('still');
    expect(g.shop.sign('still')).toEqual({ text: `${STATIONS.still.name}: 600 scrip`, poor: false });
    expect(g.shop.fuse('burrs')).toBe(true);
    expect([g.arsenal.owned, g.scrip, g.shop.price('still'), g.shop.price('bench')]).toEqual([['burrs'], 4400, 800, 500]);
    expect(g.arsenal.gun.fused.burr).toBe(1);
  });
  it('takes nothing when it can\'t fuse', () => {
    grant('still');
    const g = at();
    expect(g.shop.fuse('grudge')).toBe(false);
    g.scrip = 599;
    expect(g.shop.fuse('burrs')).toBe(false);
    expect([g.scrip, g.arsenal.owned.length]).toEqual([599, 2]);
  });
  it('makes nothing the other stations sell', () => { for (const w of both) expect(upgradesFor(w).some((id) => partsOf(id))).toBe(false); });
});

/** Damage done by each fusion's own effect at a given stack, with everything it was made from held still. */
const gun = (set: (g: Game, n: number) => void, run: (g: Game) => void) => (id: FusedId, n: number) => {
  const g = start();
  g.arsenal.add(id);
  set(g, n);
  const crowd = ring(g, g.player.x + 40, g.player.y, 32);
  g.foes = [...crowd];
  run(g);
  for (const f of g.foes) expect(Number.isFinite(f.x + f.y + f.hp + f.vx)).toBe(true);
  return crowd.reduce((sum, f) => sum + 1e6 - f.hp, 0);
};
const settle = (g: Game, seconds: number) => { const put = g.foes.map((f) => [f.x, f.y]); for (let i = 0; i < seconds * 60; i++) { g.update(STEP, idle()); g.foes.forEach((f, k) => Object.assign(f, { x: put[k][0], y: put[k][1], vx: 0, vy: 0 })); } };
const die = (g: Game, more: object, blade = false) => { g.arsenal.killed({ ...g.foes[0], x: g.player.x + 40, y: g.player.y, hp: -1, ...more } as never, blade); settle(g, 3); };
const fire = (g: Game, seconds = 8) => { const put = g.foes.map((f) => [f.x, f.y]), { x, y } = g.player; for (let i = 0; i < seconds * 60; i++) { Object.assign(g.player, { x, y }); const was = g.foes.map((f) => f.hp); g.arsenal.ammo = 8; g.update(STEP, { ...idle(), ax: 1, aim: 1, fire: true }); g.foes.forEach((f, k) => Object.assign(f, { x: put[k][0], y: put[k][1], vx: 0, vy: 0, arms: [true, true], legs: [true, true], crawling: false })); g.events.length = 0;
  // A beheading counts as an ordinary heavy blow, or luck would drown out everything else.
  g.foes.forEach((f, k) => { while (was[k] - f.hp >= 99) f.hp += 95; }); } };
const chop = (g: Game) => { g.weapon = 'hatchet'; fire(g); };
/** What the few seconds after a kill are worth. Six swings is as many as any stack here feeds. */
const fed = (g: Game) => { g.weapon = 'hatchet'; g.arsenal.killed({ ...g.foes[0], hp: 0 } as never, true); fire(g, 8.5 * g.arsenal.bladeGear.every); };
/** One swing that was waited for, or as much of a chain as it takes to bite, and the two seconds of sawing after it. */
const waited = (g: Game, held = 0.6) => { g.weapon = 'hatchet'; settle(g, PAW.wait + 0.2); fire(g, held); settle(g, 2.2); };
const fused = (w: WeaponId, key: string) => (g: Game, n: number) => { (g.arsenal[w === 'rifle' ? 'gun' : 'blade'].fused as Record<string, number>)[key] = n; };
const effect: Record<FusedId, (id: FusedId, n: number) => number> = {
  carryThrough: gun(fused('rifle', 'carry'), (g) => die(g, {})),
  chatterjaw: gun(fused('rifle', 'chatter'), fire),
  splinterfire: gun(fused('rifle', 'splinter'), fire),
  fruitingBodies: gun(fused('rifle', 'bloom'), (g) => die(g, {})),
  flashover: gun(fused('rifle', 'flash'), (g) => die(g, { scorch: 1 }, true)),
  burrs: gun(fused('rifle', 'burr'), (g) => die(g, { barbs: 3 }, true)),
  openWounds: gun(fused('hatchet', 'wound'), chop),
  millstone: gun(fused('hatchet', 'millstone'), chop),
  redRuin: gun(fused('hatchet', 'limbs'), chop),
  undertow: gun(fused('hatchet', 'undertow'), chop),
  rootFire: gun(fused('hatchet', 'ember'), (g) => { g.arsenal.killed({ x: g.player.x + 40, y: g.player.y } as never, true); chop(g); }),
  fullChest: gun(fused('rifle', 'chest'), fire),
  nightFeeders: gun(fused('rifle', 'feed'), fire),
  keelhaul: gun(fused('hatchet', 'keel'), chop),
  coldFury: gun(fused('hatchet', 'fury'), (g) => waited(g, 0.05)),
  grudge: gun((g, n) => { g.arsenal.blade.fed = 1 + n; }, fed),
};
describe('every fusion', () => {
  it.each(FUSIONS)('%s: its own effect does something at once, and more with each of six stacks', (id) => {
    const at = [0, 1, 2, 3, 4, 5, 6].map((n) => effect[id](id, n));
    const flat = at.slice(1).map((v, i) => v / at[i]).map((r, i) => r > 1.015 || at[i] === 0 && at[i + 1] > 0 ? '' : `${i} to ${i + 1}: x${r.toFixed(3)}`).filter(Boolean);
    expect({ flat, at: at.map(Math.round) }).toEqual({ flat: [], at: at.map(Math.round) });
  }, 60000);
  it.each(FUSIONS)('%s: is never worse than its two parts', (id) => { expect(strength([id])).toBeGreaterThan(strength(of(id)) * 0.97); });
  it.each(FUSIONS)('%s: says what each stack does', (id) => {
    const lines = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => UPGRADES[id].level(n));
    expect(new Set(lines).size).toBe(8);
    expect(lines.join()).not.toMatch(/NaN|undefined|-\d/);
  });
});

/** Enough about what a build does to tell it from another. In the usual crowd something dies every second, which would hide how long a kill's strength lasts. */
const mark = (owned: UpgradeId[], id: FusedId) => {
  // Nobody at the range ever waits, either.
  if (id !== 'grudge' && id !== 'coldFury') return range(owned).mark;
  const g = start();
  for (const o of owned) g.arsenal.add(o);
  g.foes = ring(g, g.player.x + 40, g.player.y, 32);
  if (id === 'grudge') fed(g); else waited(g);
  return g.foes.map((f) => Math.round(f.hp * 100)).join();
};
describe('Root Fire', () => {
  /** A quiet field with the fusion owned, one body on fire and one not, and somebody already cut down where roots grow. */
  const field = (burning: boolean) => {
    const g = start();
    g.weapon = 'hatchet';
    g.arsenal.add('rootFire');
    const at = { x: g.player.x + 200, y: g.player.y }, [f, o] = ring(g, at.x, at.y, 20, 2).map((b) => ({ ...b, scorch: 0 }));
    g.foes = [f, o];
    g.arsenal.killed({ ...f, x: at.x, y: at.y, scorch: burning ? 2 : 0 } as never, true);
    return { g, f, o, lit: () => [...g.arsenal.fusions.burning].length };
  };
  it('burns whoever wades in where a burning body fell, and nobody where one did not', () => {
    const hot = field(true), cold = field(false);
    for (const { g } of [hot, cold]) settle(g, 1.5);
    expect([hot.lit(), hot.f.scorch > 0, hot.o.scorch > 0]).toEqual([1, true, true]);
    expect([cold.lit(), cold.f.scorch, cold.f.hp]).toEqual([0, 0, 1e6]);
    // Someone on fire walks in.
    cold.f.scorch = 1;
    settle(cold.g, 0.5);
    expect([cold.lit(), cold.o.scorch > 0]).toEqual([1, true]);
  });
  it('goes out soon after the last of them leaves', () => {
    const { g, lit } = field(true);
    settle(g, 1.5);
    g.foes = [{ ...g.foes[0], x: g.player.x + 900 }];
    settle(g, 2.6);
    expect([lit(), g.arsenal.roots.patches.length]).toEqual([0, 1]);
  });
  it('does not catch someone in the middle of an attack', () => {
    const { g, f, o } = field(true);
    Object.assign(f, { windup: 9 });
    settle(g, 1.5);
    expect(o.scorch).toBeGreaterThan(0);
    // Fire can still reach them by touch, as it does without the fusion, but the two stand too far apart for that.
    expect(f.scorch).toBe(0);
  });
});
describe('fusions together', () => {
  for (const w of both) it.each(fusionsFor(w))(`${w}: %s works beside every other upgrade and fusion`, (id) => {
    const weak: string[] = [], idle: string[] = [];
    for (const o of [...upgradesFor(w), ...fusionsFor(w)]) {
      const alone = strength([id]), got = strength([o, id]), form = [o, ...partsOf(o) ?? []].some((q) => UPGRADES[q].layer === 'form') && of(id).some((q) => UPGRADES[q].layer === 'form');
      if (got < (form ? Math.min(alone, strength([o])) : Math.max(alone, strength([o]))) * 0.85) weak.push(`${o}: ${got | 0}, alone ${alone | 0} and ${strength([o]) | 0}`);
      if (mark([o, id], id) === mark([o, ...of(id)], id)) idle.push(o);
    }
    expect({ weak, idle }).toEqual({ weak: [], idle: [] });
  }, 60000);
  it.each(FUSIONS)('%s still does its part when everything is fused', (id) => {
    const all = fusionsFor(UPGRADES[id].weapon), without = all.flatMap((o): UpgradeId[] => o === id ? of(id) : [o]);
    expect(mark([...all], id)).not.toBe(mark(without, id));
    expect(strength([...all])).toBeGreaterThan(strength(without) * 0.93);
  });
  it('never lets the hatchet hurt what it could not have touched', () => {
    for (const set of [...fusionsFor('hatchet').map((id) => [id, id, id, id, id]), [...FUSIONS, ...FUSIONS, ...FUSIONS], [...FUSIONS, ...ALL, ...ALL]]) {
      const g = start(), f = { ...g.foes[0], kind: 'shambler' as const, hp: 1e6, stagger: 1e9 };
      for (const id of set) g.arsenal.add(id);
      g.weapon = 'hatchet';
      g.foes = [f];
      for (let i = 0; i < 90; i++) { Object.assign(f, { x: 800 + BLADE_LIMIT, y: 500, vx: 0, vy: 0 }); Object.assign(g.player, { x: 800, y: 500, hp: 5 }); g.update(STEP, { ...idle(), ax: 1, aim: 1, fire: true }); }
      expect(f.hp, set.join('+')).toBe(1e6);
    }
  });
  it('stays within the limits that protect the frame rate', () => {
    const all = [...FUSIONS, ...FUSIONS, ...FUSIONS, ...ALL, ...ALL];
    range(all);
    const t = performance.now(), r = range(all);
    expect(r.most).toBeLessThan(110);
    expect((performance.now() - t) / 480).toBeLessThan(2.5);
  });
});
