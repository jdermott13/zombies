import { afterEach, describe, expect, it } from 'vitest';
import { Game, idle } from '../src/game/game';
import { Trophies, knife } from '../src/game/trophies';
import { grant } from '../src/game/unlocks';
import { ALL, BLADE_LIMIT, PAW, ROAR, TROPHIES, UPGRADES, fusionOf, fusionsFor, trophiesFor, trophiesOf, upgradesFor, type UpgradeId } from '../src/game/upgrades';
import { range, single, strength } from './range';
import { backer, human, lasts, masher, reader, survey } from './survive';

const STEP = 1 / 60;
afterEach(() => { grant(); knife.open = () => {}; });
/** A pinned crowd around the player, and nobody else. */
function around(owned: UpgradeId[], weapon: 'rifle' | 'hatchet', spots: [number, number][]) {
  const g = new Game(5), p = g.player;
  while (!g.foes.length) g.update(STEP, idle());
  const base = g.foes[0];
  g.toSpawn = 0;
  g.arena.setBlocks([]);
  p.x = 800; p.y = 500; p.a = 0;
  const crowd = g.foes = spots.map(([x, y]) => ({ ...base, kind: 'shambler' as const, x: 800 + x, y: 500 + y, hp: 1e6, stagger: 1e9 }));
  g.weapon = weapon;
  for (const id of owned) g.arsenal.add(id);
  const pin = () => { Object.assign(p, { x: 800, y: 500 }); crowd.forEach((f, k) => Object.assign(f, { x: 800 + spots[k][0], y: 500 + spots[k][1], vx: 0, vy: 0 })); };
  const step = (seconds: number, fire: boolean) => { for (let i = 0; i < seconds * 60; i++) { g.arsenal.ammo = 8; pin(); g.update(STEP, { ...idle(), ax: 1, aim: 1, fire }); } };
  return { g, crowd, step, tally: g.arsenal.tally };
}

describe('taking a trophy', () => {
  const fell = () => {
    const g = new Game(7, 10), part = g.parts.find((q): q is Trophies => q instanceof Trophies)!;
    for (let i = 0; i < 60 * 30 && !g.foes.some((f) => f.haul); i++) g.update(STEP, idle());
    const f = g.foes.find((o) => o.haul)!;
    g.foes = [f]; g.toSpawn = 0;
    g.arena.setBlocks([]);
    Object.assign(f, { x: 800, y: 500 });
    g.player.x = 740; g.player.y = 500;
    g.damage(f, { n: 1e5, a: 0, zone: 'body', side: 0, blade: true });
    g.update(STEP, idle());
    return { g, part };
  };
  it('waits until it is earned, then gives one part of each boss killed', () => {
    const { g, part } = fell();
    let asked = 0;
    knife.open = () => { asked++; };
    expect(g.offer?.label).not.toBe('Cut a part from it');
    grant('trophies');
    expect(g.offer?.label).toBe('Cut a part from it');
    g.offer!.act();
    expect(asked).toBe(1);
    expect(part.parts).toEqual(trophiesOf('haul'));
    const scrip = g.scrip;
    expect(part.take('bearsPaw')).toBe(true);
    expect([g.arsenal.owned, g.scrip, part.take('bearsLungs')]).toEqual([['bearsPaw'], scrip, false]);
    expect(g.offer?.label).not.toBe('Cut a part from it');
  });
  it('is out of reach from far off', () => {
    const { g, part } = fell();
    grant('trophies');
    g.player.x = 500;
    expect([g.offer, part.take('bearsPaw')]).toEqual([undefined, false]);
  });
  it('now and then grows at a station too, but only once earned', () => {
    const share = () => { let n = 0; for (let seed = 1; seed <= 400; seed++) n += Number(new Game(seed).shop.offers('bench').some((u) => (TROPHIES as string[]).includes(u))); return n / 400; };
    expect(share()).toBe(0);
    grant('trophies');
    expect(share()).toBeGreaterThan(0.02);
    expect(share()).toBeLessThan(0.15);
  });
  it('gives both weapons something, and each can be fused', () => {
    for (const w of ['rifle', 'hatchet'] as const) expect(trophiesFor(w).length).toBe(2);
    for (const id of TROPHIES) expect(fusionOf(id)).toBeDefined();
  });
});

describe('what each one does', () => {
  it("Pikeman's Arm runs through everyone in line, only when someone is close", () => {
    const near = around(['pikemansArm'], 'rifle', [[60, 0], [100, 0]]), far = around(['pikemansArm'], 'rifle', [[260, 0]]);
    near.step(3, true); far.step(3, true);
    expect(near.tally.stabs).toBeGreaterThanOrEqual(2);
    expect(near.tally.stabs).toBeLessThanOrEqual(3);
    expect(near.crowd[1].hp).toBeLessThan(1e6);
    expect(far.tally.stabs).toBe(0);
  });
  it("Bear's Lungs roars once for every six rounds, whatever form they leave in", () => {
    for (const form of [[], ['arcLamp'], ['sporeLung']] as UpgradeId[][]) {
      const { g, crowd } = around(['bearsLungs', ...form], 'rifle', [[-80, 0]]);
      let spent = 0, roars = 0;
      for (let i = 0; i < 60 * 40 && spent < ROAR.every * 2; i++) { const a = g.arsenal, had = a.ammo = 5; Object.assign(crowd[0], { x: g.player.x - 80, y: g.player.y }); g.update(STEP, { ...idle(), ax: 1, aim: 1, fire: true }); spent += had - a.ammo; roars += g.events.splice(0).filter((e) => e.t === 'trophy' && e.what === 'roar').length; }
      expect([spent, roars], form.join()).toEqual([ROAR.every * 2, 2]);
      expect(crowd[0].hp).toBeLessThan(1e6);
    }
  });
  it("Sawyer's Arm goes on sawing at whoever was cut last, only while they are in reach", () => {
    const { g, crowd, step, tally } = around(['sawyersArm'], 'hatchet', [[40, 0]]);
    step(0.6, true); step(0.5, false);
    const was = crowd[0].hp;
    step(0.5, false);
    expect(crowd[0].hp).toBeLessThan(was);
    expect(tally.saws).toBeGreaterThan(2);
    step(2, false);
    expect(g.arsenal.prey).toBeUndefined();
    step(0.6, true); step(0.6, false);
    // It waits while they are out of reach, and goes on if they come back in time.
    const left = crowd[0].hp;
    for (let i = 0; i < 30; i++) { crowd[0].x = 800 + BLADE_LIMIT + 60; g.update(STEP, idle()); }
    expect(crowd[0].hp).toBe(left);
    step(0.4, false);
    expect(crowd[0].hp).toBeLessThan(left);
  });
  it("Sawyer's Arm never finishes off someone already attacking", () => {
    const { g, crowd, step } = around(['sawyersArm'], 'hatchet', [[40, 0]]);
    step(0.6, true);
    Object.assign(crowd[0], { hp: 0.3, stagger: 0, windup: 1 });
    for (let i = 0; i < 40; i++) g.update(STEP, idle());
    expect(crowd[0].hp).toBeGreaterThan(0);
  });
  it("Bear's Paw rewards one waited swing, in every form", () => {
    for (const form of [[], ['chainsaw'], ['headlong']] as UpgradeId[][]) {
      const { step, tally } = around(['bearsPaw', ...form], 'hatchet', [[40, 0]]);
      step(PAW.wait + 0.1, false);
      step(4, true);
      expect(tally.mauls, form.join()).toBe(1);
      step(3, false);
      step(3, true);
      expect(tally.mauls, form.join()).toBe(2);
    }
  });
});

describe('trophies keep the rules every upgrade keeps', () => {
  /** A swing that was waited for, averaged over luck. */
  const waited = (o: UpgradeId[]) => [1, 2, 3, 4, 5, 6, 7, 8].reduce((n, k) => {
    const { crowd, step, g } = around(o, 'hatchet', [[40, 0]]);
    for (let i = 0; i < k; i++) g.rng.next();
    step(PAW.wait + 0.2, false); step(0.05, true); step(0.6, false);
    return n + 1e6 - crowd[0].hp;
  }, 0);
  const measure = (id: UpgradeId) => id === 'bearsPaw' ? waited : strength;
  /** At the range with weak ones among them and without, and one waited swing, because nobody at the range ever waits. */
  const mark = (o: UpgradeId[]) => `${o.length > 1 ? range(o).mark : single(o[0]).mark} ${range(o, 11, false).mark} ${UPGRADES[o[0]].weapon === 'hatchet' ? waited(o) : ''}`;
  it.each(TROPHIES)('%s: useful alone, and each of six stacks makes it stronger', (id) => {
    const m = measure(id), at = [0, 1, 2, 3, 4, 5, 6].map((n) => m(Array.from({ length: n }, () => id)));
    expect(at.slice(1).map((v, i) => v / at[i]).filter((r) => r < 1.02), at.map(Math.round).join()).toEqual([]);
    expect(new Set([1, 2, 3, 4, 5, 6, 7, 8].map((n) => UPGRADES[id].level(n))).size).toBe(8);
  }, 60000);
  it.each(TROPHIES)('%s: works beside every other upgrade for its weapon', (id) => {
    const { weapon } = UPGRADES[id], weak: string[] = [], idles: string[] = [];
    for (const b of [...upgradesFor(weapon), ...trophiesFor(weapon)]) {
      const ab = mark([id, b]);
      if (ab === mark([b])) idles.push(`${id} beside ${b}`);
      if (ab === mark([id])) idles.push(`${b} beside ${id}`);
      const got = strength([id, b]), floor = Math.max(strength([id]), strength([b]));
      if (got < floor * 0.85) weak.push(`${id} + ${b}: ${got | 0} of ${floor | 0}`);
    }
    expect({ weak, idles }).toEqual({ weak: [], idles: [] });
  }, 60000);
  it.each(TROPHIES)('%s: still does its part among everything', (id) => {
    const { weapon } = UPGRADES[id], all: UpgradeId[] = [...upgradesFor(weapon), ...trophiesFor(weapon)], without = all.filter((o) => o !== id);
    expect(range(all).mark).not.toBe(range(without).mark);
    expect(strength(all)).toBeGreaterThan(strength(without) * 0.93);
    expect(range([...ALL, ...TROPHIES, ...ALL, ...TROPHIES]).most).toBeLessThan(110);
  }, 60000);
  it.each(trophiesFor('hatchet'))('%s: never hurts what the blade could not have touched', (id) => {
    for (const x of [BLADE_LIMIT, -BLADE_LIMIT]) {
      const { crowd, step } = around([id, id, id, ...upgradesFor('hatchet'), ...upgradesFor('hatchet')], 'hatchet', [[x, 0]]);
      step(1.2, false); step(2, true);
      expect(crowd[0].hp).toBe(1e6);
    }
  });
  it('does something to the boss, each of them', () => {
    const hurt = (o: UpgradeId[], weapon: 'rifle' | 'hatchet') => [1, 2, 3, 4].reduce((n, seed) => {
      const g = new Game(seed, 10);
      for (let i = 0; i < 60 * 30 && !g.foes.some((f) => f.haul); i++) g.update(STEP, idle());
      const f = g.foes.find((q) => q.haul)!;
      g.foes = [f]; g.toSpawn = 0; g.weapon = weapon; g.arena.setBlocks([]);
      f.hp = 1e6; f.haul!.men.forEach((m) => { m.hp = 1e6; });
      for (const id of o) g.arsenal.add(id);
      for (let i = 0; i < 60 * 14; i++) { g.arsenal.ammo = 5; g.player.hp = 5; Object.assign(g.player, { x: 800, y: 500 }); Object.assign(f, { x: weapon === 'hatchet' && i % 240 > 120 ? 745 : 855, y: 500, a: 0 }); g.update(STEP, { ...idle(), ax: 1, aim: 1, fire: i % 240 < 80 || i % 240 > 145 }); }
      return n + 1e6 - f.hp;
    }, 0);
    for (const id of TROPHIES) { const { weapon } = UPGRADES[id]; expect(hurt([id], weapon), id).toBeGreaterThan(hurt([], weapon) * 1.03); }
  }, 60000);
});

describe('trophies never make the player untouchable', () => {
  const T = trophiesFor('hatchet'), plain = upgradesFor('hatchet'), lead = (id: UpgradeId) => [...plain.filter((o) => o !== id), id], fused = fusionsFor('hatchet');
  const once: Record<string, UpgradeId[]> = { alone: T, swing: [...plain.filter((id) => UPGRADES[id].layer !== 'form'), ...T], rush: [...lead('headlong'), ...T], saw: [...lead('chainsaw'), ...T], fused: [...fused, ...T] };
  const twice: Record<string, UpgradeId[]> = { rush: [...plain, ...lead('headlong'), ...T, ...T], saw: [...plain, ...lead('chainsaw'), ...T, ...T] };
  it.each(Object.entries(once))('%s: ignoring every warning is punished, and reading them pays off', (name, build) => {
    expect(survey(build, masher, 15).hits).toBeGreaterThan(5);
    if (name !== 'alone') expect(survey(build, reader, 15).hits).toBeLessThan(2);
    for (const player of [masher, backer]) expect(lasts(build, player, 15).died).toBe(6);
    // Lives differ a lot from one crowd to the next, so it takes many of them to compare.
    const crowds = Array.from({ length: 18 }, (_, i) => i + 1);
    if (name !== 'alone') expect(lasts(build, human, 15, crowds).time).toBeGreaterThan(lasts([], human, 15, crowds).time * 2.5);
  }, 240000);
  it.each(Object.entries(twice))('%s: even with two of everything, carelessness kills in the end', (_, build) => {
    for (const player of [masher, backer]) {
      expect(survey(build, player, 15).hits).toBeGreaterThan(1);
      expect(lasts(build, player, 15, [1, 2, 3], 1200).died).toBe(3);
    }
    expect(lasts(build, reader, 15, [1, 2, 3], 300).died).toBe(0);
  }, 240000);
});
