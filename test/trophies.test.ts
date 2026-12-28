import type { Haul } from '../src/game/boss';
import { afterEach, describe, expect, it } from 'vitest';
import type { Renderer } from '../src/core/renderer';
import { Arsenal } from '../src/game/arsenal';
import { BLADES } from '../src/game/gear';
import { Frame, PlayerRig } from '../src/game/figures';
import { Game, idle } from '../src/game/game';
import { Trophies, knife } from '../src/game/trophies';
import { grant } from '../src/game/unlocks';
import { ALL, BLADE_LIMIT, BOOTS, HOSE, PAW, TROPHIES, UPGRADES, fusionOf, fusionsFor, trophiesFor, trophiesOf, upgradesFor, type UpgradeId } from '../src/game/upgrades';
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
    for (let i = 0; i < 60 * 30 && !g.foes.some((f) => f.boss); i++) g.update(STEP, idle());
    const f = g.foes.find((o) => o.boss)!;
    g.foes = [f]; g.toSpawn = 0;
    g.arena.setBlocks([]);
    Object.assign(f, { x: 800, y: 500 });
    g.player.x = 740; g.player.y = 500;
    g.damage(f, { n: 1e5, a: 0, zone: 'body', side: 0, blade: true });
    g.update(STEP, idle());
    return { g, part };
  };
  it('gives one part of each boss killed, even in a run that earns nothing', () => {
    const { g, part } = fell();
    let asked = 0;
    knife.open = () => { asked++; };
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
  it("grows only the parts of the map's own boss at its stations", () => {
    grant('trophies');
    const grown = (boss?: string) => { const seen = new Set<string>(); for (let seed = 1; seed <= 400; seed++) { const g = new Game(seed); if (boss) g.arena.map.cast = { ...g.arena.map.cast, boss } as never; for (const id of ['bench', 'grindstone'] as const) for (const u of g.shop.offers(id)) if ((TROPHIES as string[]).includes(u)) seen.add(u); } return [...seen]; };
    const camp = grown(), river = grown('diver');
    expect(camp.length * river.length).toBeGreaterThan(0);
    for (const id of camp) expect(trophiesOf('haul')).toContain(id);
    for (const id of river) expect(trophiesOf('diver')).toContain(id);
  });
  it('gives both weapons something, and each can be fused', () => {
    for (const w of ['rifle', 'hatchet'] as const) expect(trophiesFor(w).length).toBe(4);
    for (const id of TROPHIES) expect(fusionOf(id)).toBeDefined();
    for (const boss of ['haul', 'diver']) expect(trophiesOf(boss).map((id) => UPGRADES[id].weapon).sort()).toEqual(['hatchet', 'hatchet', 'rifle', 'rifle']);
  });
});

describe('what each one does', () => {
  it("Pikeman's Arm runs through everyone in line, only when someone is close", () => {
    const near = around(['pikemansArm'], 'rifle', [[60, 0], [100, 0]]), far = around(['pikemansArm'], 'rifle', [[260, 0]]);
    near.step(3, true); far.step(3, true);
    expect(near.tally.stabs).toBe(near.tally.shots);
    expect(near.crowd[1].hp).toBeLessThan(1e6);
    expect(far.tally.stabs).toBe(0);
  });
  it("Bear's Lungs roars with every round, whatever form it leaves in", () => {
    for (const form of [[], ['arcLamp'], ['sporeLung']] as UpgradeId[][]) {
      const { g, crowd } = around(['bearsLungs', ...form], 'rifle', [[-80, 0]]);
      let spent = 0, roars = 0;
      for (let i = 0; i < 60 * 40 && spent < 6; i++) { const a = g.arsenal, had = a.ammo = 5; Object.assign(crowd[0], { x: g.player.x - 80, y: g.player.y }); g.update(STEP, { ...idle(), ax: 1, aim: 1, fire: true }); spent += had - a.ammo; roars += g.events.splice(0).filter((e) => e.t === 'trophy' && e.what === 'roar').length; }
      expect([spent, roars], form.join()).toEqual([6, 6]);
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
    for (const form of [[], ['headlong']] as UpgradeId[][]) {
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

describe("what the Diver's do", () => {
  it("River's Breath hangs on after the shot, in every form, and leaps on when the body dies", () => {
    for (const form of [[], ['arcLamp'], ['sporeLung']] as UpgradeId[][]) {
      const { g, crowd, step } = around(['riversBreath', ...form], 'rifle', [[60, 0], [60, 90]]), [near, far] = crowd;
      step(0.7, true);
      expect(g.arsenal.bitten.has(near), form.join()).toBe(true);
      g.arsenal.clouds = [];
      const was = near.hp;
      step(0.6, false);
      expect(near.hp).toBeLessThan(was);
      expect(far.hp).toBe(1e6);
      near.hp = 0.01;
      step(0.6, false);
      expect(g.foes.includes(near), form.join()).toBe(false);
      expect(far.hp).toBeLessThan(1e6);
      step(2.2, false);
      expect(g.arsenal.bitten.size).toBe(0);
    }
  });
  it("Diver's Lamp adds to every round, but only in its light", () => {
    const hurt = (o: UpgradeId[], x: number) => { const { crowd, step } = around(o, 'rifle', [[x, 0]]); step(3, true); return 1e6 - crowd[0].hp; };
    for (const form of [[], ['arcLamp'], ['sporeLung']] as UpgradeId[][]) expect(hurt(['diversLamp', ...form], 90) / hurt(form, 90), form.join()).toBeCloseTo(1.25, 1);
    expect(hurt(['diversLamp'], 330)).toBeCloseTo(hurt([], 330));
  });
  it('Night Feeders sets them on one more body, if the lamp lights it', () => {
    const { g, crowd, step } = around(['nightFeeders'], 'rifle', [[80, 0], [110, 40], [-60, 0]]);
    step(0.2, true);
    expect(crowd.map((f) => g.arsenal.bitten.has(f))).toEqual([true, true, false]);
  });
  it('Living Hose catches whoever the blade falls short of, and the boot only those close by', () => {
    const hurt = (o: UpgradeId[], x: number) => { const { crowd, step } = around(o, 'hatchet', [[x, 0]]); step(0.05, true); step(1, false); return 1e6 - crowd[0].hp; };
    expect([hurt([], 74), hurt(['leadBoots'], 74)]).toEqual([0, 0]);
    expect(hurt(['livingHose'], 74)).toBeGreaterThan(0);
    expect(hurt(['livingHose'], -40)).toBe(0);
    const { tally, step } = around(['livingHose', 'leadBoots'], 'hatchet', [[40, 0]]);
    step(3, true); step(1, false);
    expect([tally.lashes, tally.boots]).toEqual([tally.swings, tally.swings]);
  });
  it('Neither stops an attack or finishes off whoever has begun one', () => {
    const { g, crowd } = around(['keelhaul', 'keelhaul'], 'hatchet', [[70, 0]]);
    Object.assign(crowd[0], { hp: 0.3, stagger: 0, windup: 5 });
    for (let i = 0; i < 40; i++) { Object.assign(crowd[0], { x: 870, y: 500 }); g.update(STEP, { ...idle(), ax: 1, aim: 1, fire: i < 3 }); }
    expect(crowd[0].hp).toBeGreaterThan(0);
    expect(crowd[0].windup).toBeGreaterThan(0);
  });
  it('Keelhaul drags in whoever the hose catches', () => {
    const pulled = (o: UpgradeId[]) => { const { g, crowd } = around(o, 'hatchet', [[78, 0]]); for (let i = 0; i < 30; i++) g.update(STEP, { ...idle(), ax: 1, aim: 1, fire: i < 3 }); return crowd[0].x - g.player.x; };
    expect(pulled(['keelhaul'])).toBeLessThan(pulled(['livingHose', 'leadBoots']) - 15);
  });
});

describe('the arms out of his back', () => {
  /** Where each arm starts and its hand is, frame by frame, measured from his middle. */
  const film = (owned: UpgradeId[], weapon: 'rifle' | 'hatchet', seconds: number, act: (g: Game, i: number) => Partial<ReturnType<typeof idle>>) => {
    const { g, crowd } = around(owned, weapon, [[44, 0]]), part = g.parts.find((q): q is Trophies => q instanceof Trophies)!, shots: { root: number[]; hand: number[] }[] = [];
    let limb: number[] = [];
    const gfx = { limb: (_: unknown, ...at: number[]) => { limb = at; }, sprite() {}, shape() {} } as unknown as Renderer, canvas = { gfx, cam: { x: 0, y: 0 }, time: 0, lights: [] };
    for (let i = 0; i < seconds * 60; i++) {
      Object.assign(g.player, { x: 800, y: 500 }); Object.assign(crowd[0], { x: 844, y: 500 });
      g.update(STEP, { ...idle(), ax: 1, aim: 1, ...act(g, i) });
      for (const e of g.events.splice(0)) part.react(e);
      for (const s of (part as unknown as { seen: { age: number }[] }).seen) s.age ||= 1e-6;
      part.below(canvas); part.worn(canvas, new Frame(gfx, 0, 0, g.player.a, [1, 1, 1]));
      shots.push({ root: limb.slice(0, 2), hand: limb.slice(4, 6) });
    }
    return shots;
  };
  const far = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  it('start behind his shoulders and never jump, whatever interrupts them', () => {
    for (const [id, w] of [['pikemansArm', 'rifle'], ['sawyersArm', 'hatchet']] as const) {
      const shots = film([id], w, 6, (g, i) => ({ fire: i % 200 < 50, swap: i === 230 || i === 300, dodge: i % 130 === 60, mx: 1, move: 1, ...(i === 150 ? (g.foes = [], {}) : {}) }));
      for (const s of shots) expect(s.root[0]).toBeLessThan(-4);
      for (let i = 1; i < shots.length; i++) expect(far(shots[i].hand, shots[i - 1].hand), `${id} at ${i}`).toBeLessThan(8);
    }
  });
  it('strike faster than they come back, and end where they began', () => {
    const shots = film(['pikemansArm'], 'rifle', 3, (_, i) => ({ fire: i === 90 })), out = shots.map((s) => far(s.hand, shots[89].hand)), most = Math.max(...out), at = out.indexOf(most);
    expect(most).toBeGreaterThan(9);
    expect(at - 90).toBeLessThan(out.findIndex((d, i) => i > at && d < most * 0.2) - at);
    expect(out.at(-1)).toBeLessThan(2);
  });
});

describe("the Diver's hose and boots on him", () => {
  /** Every point of the hose, frame by frame, from his middle, and where the boot is. */
  const film = (weapon: 'rifle' | 'hatchet', seconds: number, act: (i: number) => Partial<ReturnType<typeof idle>>) => {
    const { g } = around(['livingHose', 'leadBoots', 'riversBreath'], weapon, []), part = g.parts.find((q): q is Trophies => q instanceof Trophies)!, rig = new PlayerRig(), shots: { hose: number[][]; boot: number[] }[] = [];
    let hose: number[][] = [];
    const gfx = { limb: (_: unknown, ...at: number[]) => { hose.push(at.slice(0, 2), at.slice(2, 4), at.slice(4, 6)); }, sprite() {}, shape() {} } as unknown as Renderer, canvas = { gfx, cam: { x: 0, y: 0 }, yard: { x: 0, y: 0 }, time: 0, lights: [], soft: false };
    for (let i = 0; i < seconds * 60; i++) {
      Object.assign(g.player, { x: 800, y: 500 });
      g.rest = 99;
      g.update(STEP, { ...idle(), ax: 1, aim: 1, ...act(i) });
      for (const e of g.events.splice(0)) { part.react(e); if (e.t === 'trophy' && e.what === 'boot') rig.stamp(0); }
      const p = g.player;
      rig.update(STEP, { x: p.x, y: p.y, a: p.a, vx: 0, vy: 0, rifle: g.weapon === 'rifle', rushing: false, turning: 0, long: 0, roll: 0, shod: true }, 1);
      hose = [];
      part.worn(canvas, new Frame(gfx, 0, 0, p.a, [1, 1, 1]));
      const { tread } = rig;
      shots.push({ hose: hose.slice(0, 12), boot: tread ? [tread.k * tread.at.x, tread.lift * tread.k] : [0, 0] });
    }
    return shots;
  };
  const far = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  it('never jump, whatever interrupts them, and the hose never leaves his back', () => {
    for (const w of ['hatchet', 'rifle'] as const) {
      const shots = film(w, 7, (i) => ({ fire: i % 200 < 70 || i % 200 === 90, swap: i % 170 === 35, dodge: i % 130 === 60, ax: Math.cos(i / 50), ay: Math.sin(i / 50) }));
      for (let i = 1; i < shots.length; i++) {
        expect(far(shots[i].hose[0], [0, 0])).toBeLessThan(12);
        shots[i].hose.forEach((q, k) => expect(far(q, shots[i - 1].hose[k]), `${w}, bend ${k} at ${i}`).toBeLessThan(48));
        expect(Math.abs(shots[i].boot[0] - shots[i - 1].boot[0]), `boot at ${i}`).toBeLessThan(9);
      }
    }
  });
  it('are ahead of him just as the rules strike, and then back where they were', () => {
    const shots = film('hatchet', 3, (i) => ({ fire: i === 60 })), end = shots.map((s) => s.hose.at(-1)!), swung = 60 + Math.round(BLADES[Arsenal.first.blade].wind * 60), hit = swung + Math.round(HOSE.wait * 60), down = swung + Math.round(BOOTS.wait * 60);
    expect(end[59][0]).toBeLessThan(-30);
    expect(Math.min(...end.slice(hit - 1, hit + 3).map((q) => Math.abs(Math.atan2(q[1], q[0]))))).toBeLessThan(0.45);
    expect(Math.max(...end.map((q) => q[0]))).toBeGreaterThan(60);
    expect(end.at(-1)![0]).toBeLessThan(-30);
    expect(shots[down - 6].boot[1]).toBeGreaterThan(0.8);
    expect(shots[down].boot[1]).toBeLessThan(0.35);
    expect(shots[down].boot[0]).toBeGreaterThan(25);
    expect(shots.at(-1)!.boot[0]).toBeLessThan(1);
  });
});

describe('the claw marks', () => {
  /** Where the ground was torn, and how far the player had got by then. */
  const torn = (owned: UpgradeId[], seconds: number) => {
    const { g } = around(owned, 'hatchet', []), part = g.parts.find((q): q is Trophies => q instanceof Trophies)!, marks: { x: number; rushing: boolean; round: number }[] = [];
    let round = 0;
    const gfx = { onGround: (draw: () => void) => draw(), sprite: (_: unknown, x: number, _y: number, _w: number, high: number) => marks.push({ x: x - g.player.x, rushing: g.player.rush > 0, round: Math.sign(high) * round }) } as unknown as Renderer;
    for (let i = 0; i < seconds * 60; i++) {
      g.rest = 99;
      g.update(STEP, { ...idle(), ax: 1, aim: 1, fire: i % 150 === 80 });
      for (const e of g.events.splice(0)) { part.react(e); if (e.t === 'trophy') round = g.arsenal.swingSide; }
      for (const s of (part as unknown as { seen: { age: number }[] }).seen) s.age ||= 1e-6;
      part.below({ gfx, cam: { x: 0, y: 0 }, time: 0, lights: [] });
    }
    return marks;
  };
  it('tear the ground once for each waited swing, in front of him and the way round the blade went', () => {
    const marks = torn(['bearsPaw'], 7);
    expect(marks).toHaveLength(3);
    for (const m of marks) { expect(m.x).toBeGreaterThan(20); expect(m.round).toBe(1); }
  });
  it('wait for the end of a charge, and stay away without the paw', () => {
    const marks = torn(['bearsPaw', 'headlong'], 4);
    expect(marks.length).toBeGreaterThan(0);
    for (const m of marks) { expect(m.rushing).toBe(false); expect(m.x).toBeGreaterThan(20); }
    expect(torn(['whetstone'], 4)).toHaveLength(0);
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
      for (let i = 0; i < 60 * 30 && !g.foes.some((f) => f.boss); i++) g.update(STEP, idle());
      const f = g.foes.find((q) => q.boss)!;
      g.foes = [f]; g.toSpawn = 0; g.weapon = weapon; g.arena.setBlocks([]);
      f.hp = 1e6; (f.boss as Haul).men.forEach((m) => { m.hp = 1e6; });
      for (const id of o) g.arsenal.add(id);
      for (let i = 0; i < 60 * 14; i++) { g.arsenal.ammo = 5; g.player.hp = 5; Object.assign(g.player, { x: 800, y: 500 }); Object.assign(f, { x: weapon === 'hatchet' && i % 240 > 120 ? 745 : 855, y: 500, a: 0 }); g.update(STEP, { ...idle(), ax: 1, aim: 1, fire: i % 240 < 80 || i % 240 > 145 }); }
      return n + 1e6 - f.hp;
    }, 0);
    for (const id of TROPHIES) { const { weapon } = UPGRADES[id]; expect(hurt([id], weapon), id).toBeGreaterThan(hurt([], weapon) * 1.03); }
  }, 60000);
});

describe('trophies never make the player untouchable', () => {
  const T = trophiesFor('hatchet'), plain = upgradesFor('hatchet'), lead = (id: UpgradeId) => [...plain.filter((o) => o !== id), id], fused = fusionsFor('hatchet');
  const once: Record<string, UpgradeId[]> = { alone: T, swing: [...plain.filter((id) => UPGRADES[id].layer !== 'form'), ...T], rush: [...lead('headlong'), ...T], fused: [...fused, ...T] };
  const twice: Record<string, UpgradeId[]> = { rush: [...plain, ...lead('headlong'), ...T, ...T] };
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
