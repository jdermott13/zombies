import { describe, expect, it } from 'vitest';
import { DIVES, LASH, diver, surface, type DiverMove } from '../src/game/diver';
import { DiverRig } from '../src/game/diverview';
import { idle, type Event, type Foe, type Game } from '../src/game/game';
import { BLADES, GUNS, type BladeId, type GunId } from '../src/game/gear';
import { upgradesFor, type UpgradeId } from '../src/game/upgrades';
import { STEP, bladeOnly, both, duel, fight, flee, river, set, signs } from './diverbot';

const him = (g: Game) => g.foes.find((f) => f.boss)!;
const still = (h: ReturnType<typeof diver>) => Object.assign(h, { phase: 'rest', t: 0, move: 'bar' });
/** Lets his round come, and stops the moment he is there. */
const summon = (seed: number, round = 10) => { const g = river(seed, round); for (let i = 0; i < 3000 && !him(g); i++) { g.player.hp = 5; g.update(STEP, idle()); } return { g, f: him(g) }; };

describe('when the Diver comes', () => {
  it.each([10, 20, 30])('comes out of deep water in round %i, never in view, and only once', (round) => {
    for (let seed = 1; seed <= 5; seed++) {
      const { g, f } = summon(seed, round);
      expect(f?.kind, `seed ${seed}`).toBe('diver');
      expect(g.seen(f)).toBe(false);
      expect(g.arena.deep(f.x, f.y)).toBe(true);
      for (let i = 0; i < 200; i++) { g.player.hp = 5; g.update(STEP, idle()); expect(g.foes.filter((o) => o.boss).length).toBe(1); }
    }
  }, 60000);
  it('needs no deep water: without any he comes from out of view on foot, and still gets there', () => {
    for (const seed of [1, 2]) {
      const g = river(seed), { terrain } = g.arena.map;
      for (let i = 0; i < terrain!.hard.length; i++) terrain!.hard[i] = Math.max(terrain!.hard[i], 40);
      g.arena.setBlocks(g.arena.map.blocks);
      g.solo = true;
      g.round = 10;
      expect(surface(g)).toBe(true);
      expect(g.seen(him(g))).toBe(false);
      let hits = 0;
      for (let i = 0; i < 90 * 60 && !hits; i++) { g.player.hp = 5; g.update(STEP, idle()); hits += signs(g.events.splice(0), 'land').length; }
      expect(hits, `seed ${seed}`).toBeGreaterThan(0);
    }
  }, 60000);
  it('comes back tougher and quicker each time', () => {
    const [a, b, c] = [10, 20, 30].map((r) => duel(1, 260, r));
    expect(b.f.hp).toBeGreaterThan(a.f.hp);
    expect(c.f.hp).toBeGreaterThan(b.f.hp);
    expect(b.h.speed).toBeGreaterThan(a.h.speed);
  });
});

describe('at the landing', () => {
  // Each seed is its own test, so they show which map went wrong.
  it.each([1, 2, 3])('reaches a player waiting at any place without ever jumping in view: seed %i', (seed) => {
    const sites = river(seed).arena.map.places;
    expect(sites.length).toBeGreaterThan(4);
    for (const { x, y } of sites) {
      const g = river(seed), p = g.player;
      Object.assign(p, { x, y });
      for (let i = 0; i < 9; i++) g.arena.push(p, 12);
      g.update(STEP, idle());
      if (!g.hidden(12)) continue;
      let hits = 0;
      for (let i = 0; i < 90 * 60 && hits < 2; i++) {
        p.hp = 5;
        g.toSpawn = Math.min(g.toSpawn, 1);
        const f = him(g), was = f && { x: f.x, y: f.y, seen: g.seen(f) };
        g.update(STEP, idle());
        g.foes = g.foes.filter((o) => o.boss || o.prop?.boss);
        if (was && him(g) && (was.seen || g.seen(him(g)))) expect(Math.hypot(him(g).x - was.x, him(g).y - was.y)).toBeLessThan(12);
        hits += signs(g.events.splice(0), 'land').length;
      }
      expect(hits, `at ${Math.round(x)},${Math.round(y)}`).toBe(2);
    }
  }, 300000);
  it.each([1, 2, 3])('sends the hose upstairs after anyone who hides there, and climbs himself once it is cut: seed %i', (seed) => {
    const { length } = river(seed).arena.map.over!.floors;
    for (let i = 0; i < length; i++) {
      const { g, f } = summon(seed), p = g.player, h = diver(f), { floors, stairs } = g.arena.map.over!, loft = floors[i], s = stairs.find((q) => q.loft === i)!;
      const top = { x: s.x + loft.dx + Math.cos(s.a) * 70, y: s.y + loft.dy + Math.sin(s.a) * 70 };
      Object.assign(p, top);
      g.arena.push(p, 12);
      expect(g.loft, `floor ${i}`).toBe(loft);
      let swept = 0, up = false;
      for (let k = 0; k < 90 * 60 && !swept; k++) { p.hp = 5; g.toSpawn = Math.min(g.toSpawn, 1); g.update(STEP, idle()); g.foes = g.foes.filter((o) => o.boss || o.prop?.boss); up ||= !!h.hose.up; swept += signs(g.events.splice(0), 'land').length; }
      expect(up, `floor ${i}`).toBe(true);
      expect(swept, `floor ${i}`).toBeGreaterThan(0);
      h.snag(h.hose.foe, g, { n: 999, a: 0, zone: 'body', side: 0, blade: true });
      expect(h.cut).toBe(true);
      let hit = 0;
      for (let k = 0; k < 60 * 60 && !hit; k++) { p.hp = 5; g.toSpawn = Math.min(g.toSpawn, 1); g.update(STEP, idle()); g.foes = g.foes.filter((o) => o.boss); hit += signs(g.events.splice(0), 'land').length; }
      expect(hit, `floor ${i}, on foot`).toBeGreaterThan(0);
    }
  }, 300000);
});

describe('his blows', () => {
  const SETUP: Record<DiverMove, number[]> = { boot: [50, 86], bar: [50, 108], breath: [50, 100, 146], sweep: [92, 140, 186] };
  const blow = (move: DiverMove, seed: number, d: number, run: boolean) => {
    const { g, f, h } = duel(seed, 200), p = g.player, a = seed * 0.9, log: Event[] = [];
    set(g, f, d, a);
    Object.assign(h, { phase: 'tell', move, t: 0, aim: a + Math.PI, side: seed % 2 ? 1 : -1 });
    let warned = 0;
    for (let i = 0; i < 240 && (h.phase === 'tell' || h.phase === 'strike'); i++) {
      if (h.phase === 'tell') warned += STEP;
      const out = run ? flee(g, f) : undefined, at = Math.atan2(f.y - p.y, f.x - p.x);
      g.update(STEP, out ? { ...idle(), mx: out.x, my: out.y, move: 1, ax: Math.cos(at), ay: Math.sin(at), aim: 1 } : idle());
      log.push(...g.events.splice(0));
    }
    return { land: signs(log, 'land').length, hurt: log.filter((e) => e.t === 'hurt').length, warned };
  };
  const moves = Object.keys(DIVES) as DiverMove[], seeds = Array.from({ length: 12 }, (_, i) => i + 1);
  it.each(moves)('%s: always warns, and always lands on someone standing still', (move) => {
    for (const s of seeds) for (const d of SETUP[move]) {
      const r = blow(move, s, d, false);
      expect(r, `seed ${s}, ${d} away`).toMatchObject({ land: 1, hurt: 1 });
      expect(r.warned).toBeGreaterThan(0.8);
    }
  });
  it.each(moves)('%s: walking out of it 0.2 s after the warning starts always works, with no dodge', (move) => {
    for (const s of seeds) for (const d of SETUP[move]) expect(blow(move, s, d, true).hurt, `seed ${s}, ${d} away`).toBe(0);
  });
  it('uses all four', () => {
    const met = new Set<DiverMove>();
    for (const d of [70, 150]) { const { g, f, h } = duel(3, d); for (let i = 0; i < 1500; i++) { g.player.hp = 5; if (h.phase === 'walk') set(g, f, d, 1); g.update(STEP, idle()); signs(g.events.splice(0), 'tell').forEach((m) => met.add(m)); } }
    expect(met).toEqual(new Set(moves));
  });
});

describe('the hose', () => {
  it('can be cut from the first moment, which ends the sweeps and sets him running', () => {
    const { g, f, h } = duel(2, 150), slow = h.speed, pay = g.scrip, hp = f.hp, log: Event[] = [];
    for (let i = 0; i < 60 && !h.cut; i++) g.damage(h.hose.foe, { n: 8, a: 0, zone: 'body', side: 0, blade: true });
    expect(h.cut).toBe(true);
    // Nothing spent on it is lost.
    expect(hp - f.hp).toBeCloseTo(h.hose.max);
    expect(g.scrip).toBeGreaterThan(pay);
    expect(h.speed).toBeGreaterThan(slow * 1.7);
    expect(g.foes).not.toContain(h.hose.foe);
    for (let i = 0; i < 1800; i++) { g.player.hp = 5; f.hp = h.max; g.update(STEP, idle()); log.push(...g.events.splice(0)); if (i % 300 === 0) set(g, f, 150, i); }
    expect(signs(log, 'tell').length).toBeGreaterThan(5);
    expect(signs(log, 'tell')).not.toContain('sweep');
  });
  it('is over the head of anyone right beside him', () => {
    const { g, f, h } = duel(1, 50);
    Object.assign(h, { phase: 'tell', move: 'sweep', t: 0 });
    for (let i = 0; i < 160 && (h.phase === 'tell' || h.phase === 'strike'); i++) g.update(STEP, idle());
    expect(Math.hypot(f.x - g.player.x, f.y - g.player.y)).toBeLessThan(LASH.near);
    expect(g.events.some((e) => e.t === 'hurt')).toBe(false);
  });
  it('is nowhere left in the fight once he falls', () => {
    const { g, f } = duel(1, 60);
    g.damage(f, { n: 9999, a: 0, zone: 'body', side: 0, blade: true });
    g.update(STEP, idle());
    expect(g.foes.length).toBe(0);
  });
});

describe('fighting him', () => {
  const kits = (Object.keys(GUNS) as GunId[]).flatMap((gun) => (Object.keys(BLADES) as BladeId[]).map((blade) => ({ gun, blade })));
  it.each(Object.keys(BLADES) as BladeId[])('can be beaten with the %s alone and no upgrades, without being hit', (blade) => {
    for (let s = 1; s <= 5; s++) expect(fight(s, bladeOnly, [], { kit: { gun: 'rifle', blade } }), `seed ${s}`).toMatchObject({ dead: true, hits: 0 });
  }, 60000);
  it.each(kits)('can be beaten with the $gun and the $blade', (kit) => {
    for (let s = 1; s <= 3; s++) expect(fight(s, both, [], { kit }), `seed ${s}`).toMatchObject({ dead: true, hits: 0 });
  }, 60000);
  it.each([1, 2, 3])('can be beaten by the river with his crowd around him: seed %i', (seed) => {
    expect(fight(seed, both, [], { crowd: true }).dead).toBe(true);
  }, 60000);
  it('a finished build tears through him', () => {
    expect(fight(1, bladeOnly, ['whetstone', 'rust', 'secondEdge', 'butcher']).time).toBeLessThan(fight(1, bladeOnly).time / 3);
  });
  it.each([[], ['secondEdge'], ['fullTurn', 'fullTurn', 'fullTurn'], ['redSpray'], ['headlong'], ['secondEdge', 'redSpray', 'headlong', 'fullTurn']] as UpgradeId[][])('every swing that lands on him, his hose or both loads exactly one round, and a miss loads none: %s', (...owned) => {
    // Where he stands, and which way he faces: with his back to the player the hose is in the way too.
    for (const [x, a, n] of [[60, Math.PI, 1], [60, 0, 1], [400, Math.PI, 0]] as const) for (const only of [false, true]) {
      if (only && x !== 60) continue;
      const { g, f, h } = duel(1, 60), p = g.player;
      for (const id of owned) g.arsenal.add(id);
      g.weapon = 'hatchet';
      g.arsenal.ammo = 0;
      for (let swing = 1; swing <= 6; swing++) {
        for (let i = 0; i < 100; i++) {
          p.hp = 5;
          Object.assign(f, { x: p.x + (only ? 300 : x), y: p.y, a, hp: h.max }); still(h); h.hose.hp = h.hose.max;
          h.hose.pts = Array.from({ length: 31 }, (_, k) => only ? { x: p.x + 45, y: p.y + (k - 15) * 12 } : { x: f.x - Math.cos(a) * (30 - k) * 12, y: f.y });
          g.update(STEP, { ...idle(), ax: 1, aim: 1, fire: i === 5 });
        }
        expect(g.arsenal.ammo, `after ${swing}, ${x} away, facing ${a}, ${only ? 'hose alone' : ''}`).toBe(Math.min(n * swing, g.arsenal.gunGear.capacity));
      }
    }
  });
  it('pays well and leaves bandages', () => {
    const { g } = fight(2, bladeOnly);
    expect(g.scrip).toBeGreaterThan(1000);
    expect(g.bandages.length).toBeGreaterThanOrEqual(2);
  });
});

describe('no build is wasted on him', () => {
  // These only act when something dies or when a shot misses. test/boss.test.ts shows how each earns its keep on a boss.
  const APART: UpgradeId[] = ['redHarvest', 'boneShrapnel', 'rootRot', 'homingSpores'];
  const pummel = (weapon: 'rifle' | 'hatchet', owned: UpgradeId[]) => {
    let dealt = 0;
    for (const seed of [1, 2, 3, 4]) {
      const { g, f, h } = duel(seed, 60), p = g.player, a = seed * 1.05;
      for (const id of owned) g.arsenal.add(id);
      g.weapon = weapon;
      // Only him: what reaches past him to the hose as well would hide what the upgrade does.
      g.foes = [f];
      for (let i = 0; i < 540; i++) {
        Object.assign(p, { x: 800, y: 500, hp: 5 }); Object.assign(f, { x: weapon === 'rifle' ? 885 : 860, y: 500, a, hp: h.max, vx: 0, vy: 0 }); still(h);
        const swap = i % 120 === 118 || i % 120 === 119;
        if (g.arsenal.ammo < 8) g.arsenal.ammo = 8;
        g.update(STEP, { ...idle(), ax: 1, aim: 1, fire: !swap, swap });
        dealt += h.max - f.hp;
        g.events.length = 0;
      }
    }
    return dealt;
  };
  for (const weapon of ['rifle', 'hatchet'] as const) {
    const plain = pummel(weapon, []);
    it.each(upgradesFor(weapon).filter((id) => !APART.includes(id)))(`${weapon}: %s hurts him more, and a second one more still`, (id) => {
      const one = pummel(weapon, [id]);
      expect(one).toBeGreaterThan(plain * 1.02);
      expect(pummel(weapon, [id, id])).toBeGreaterThan(one * 1.02);
    });
  }
});

describe('how he moves', () => {
  const live = (d = 100) => { const { g, f, h } = duel(1, d), rig = new DiverRig(); const run = () => { g.player.hp = 5; (h as unknown as { cool: number }).cool = 99; g.update(STEP, idle()); rig.update(STEP, f); }; for (let i = 0; i < 90; i++) run(); set(g, f, d, 1); return { g, f, h, rig, run }; };
  const at: Record<'bar' | 'boot' | 'breath' | 'sweep', (r: DiverRig) => number> = { bar: (r) => r.tool.x, boot: (r) => r.lift.x + r.stamp.x * 2, breath: (r) => r.lean.x / 8, sweep: (r) => r.twist.x };
  it.each(['bar', 'boot', 'sweep'] as const)('%s: winds up slowly, strikes faster, and eases back to rest', (move) => {
    const { h, rig, run } = live(), rest = at[move](rig), top = { tell: 0, strike: 0 };
    let was = rest;
    Object.assign(h, { phase: 'tell', move, t: 0 });
    for (let i = 0; i < 260; i++) { run(); const v = Math.abs(at[move](rig) - was); if (h.phase === 'tell' || h.phase === 'strike') top[h.phase] = Math.max(top[h.phase], v); was = at[move](rig); }
    expect(top.strike).toBeGreaterThan(top.tell * 1.8);
    expect(Math.abs(was - rest)).toBeLessThan(0.35);
  });
  it('carries the bar on past the blow by its own weight, and holds it there a moment', () => {
    const { h, rig, run } = live();
    let end = 0, past = 0, held = 0;
    Object.assign(h, { phase: 'tell', move: 'bar', t: 0 });
    for (let i = 0; i < 120; i++) { run(); if (h.phase === 'strike') end = rig.tool.x; else if (h.phase === 'rest') { past = Math.max(past, end - rig.tool.x); if (Math.abs(rig.tool.x - end) < 0.5) held++; } }
    expect(past).toBeGreaterThan(0.2);
    expect(held).toBeGreaterThan(10);
  });
  it('goes over backwards when finished from in front, and onto his face from behind', () => {
    for (const [from, back] of [[Math.PI, true], [Math.PI + 0.9, true], [0, false], [0.9, false]] as const) {
      const { g, f, h } = duel(1, 100);
      g.damage(f, { n: 9999, a: f.a + from, zone: 'body', side: 0, blade: false });
      expect(f.hp).toBeLessThanOrEqual(0);
      expect(h.supine).toBe(back);
    }
  });
  it('comes back to rest from any blow, however it is broken off', () => {
    for (const move of Object.keys(DIVES) as DiverMove[]) for (const t of [0.2, 0.6, 1, 1.2, 1.4]) {
      const { h, rig, run } = live(), hands = () => [rig.right, rig.left].map((q) => ({ x: q.x, y: q.y })), rest = hands();
      Object.assign(h, { phase: 'tell', move, t: 0 });
      let was = hands();
      const step = () => { run(); hands().forEach((q, i) => expect(Math.hypot(q.x - was[i].x, q.y - was[i].y), `${move} at ${t}`).toBeLessThan(16)); was = hands(); };
      for (let k = 0; k < t; k += STEP) step();
      Object.assign(h, { phase: 'reel', t: 0.7 });
      for (let i = 0; i < 150; i++) step();
      hands().forEach((q, i) => expect(Math.hypot(q.x - rest[i].x, q.y - rest[i].y), `${move} at ${t}`).toBeLessThan(7));
      expect(rig.bare).toBe(false);
    }
  });
  it('keeps his boots planted under him', () => {
    const { g, f, rig } = live(300);
    for (let i = 0; i < 300; i++) { g.player.hp = 5; g.update(STEP, { ...idle(), mx: 1, move: 0.4 }); rig.update(STEP, f as Foe); for (const k of [0, 1]) { const q = rig.foot(k, f); expect(Math.hypot(q.x, q.y)).toBeLessThan(56); } }
  });
});
