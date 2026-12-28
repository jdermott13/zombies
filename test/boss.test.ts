import { describe, expect, it } from 'vitest';
import { MOVES, type Move } from '../src/game/boss';
import { ELITE_PAY, ELITES_FROM, Elite } from '../src/game/elites';
import { Game, idle, type Event, type Foe } from '../src/game/game';
import { CROWD, INFECTED, bossRound, type Kind } from '../src/game/infected';
import { upgradesFor, type UpgradeId } from '../src/game/upgrades';
import { Rng } from '../src/core/math';
import { generate } from '../src/map/generate';
import { camp } from '../src/maps/camp';
import { STEP, bladeOnly, both, duel, fight, flee, pummel, tells } from './bossbot';

const bosses = (g: Game) => g.foes.filter((f) => f.boss);
/** Lets a round come round to the boss's, and stops the moment it is there. */
const summon = (seed: number, round = 10) => { const g = new Game(seed, round); for (let i = 0; i < 3000 && !bosses(g).length; i++) { g.player.hp = 5; g.update(STEP, idle()); } return { g, f: bosses(g)[0] }; };

describe('when The Haul comes', () => {
  it('comes on every tenth round and no other', () => {
    for (let n = 1; n <= 40; n++) expect(bossRound(n), `round ${n}`).toBe(n % 10 === 0);
  });
  it.each([10, 20, 30])('arrives once in round %i, never in view', (round) => {
    for (let seed = 1; seed <= 12; seed++) {
      const { g, f } = summon(seed, round);
      expect(f, `seed ${seed}`).toBeDefined();
      expect(g.round).toBe(round);
      expect(g.seen(f)).toBe(false);
      for (let i = 0; i < 300; i++) { g.player.hp = 5; g.update(STEP, idle()); expect(bosses(g).length).toBeLessThanOrEqual(1); }
    }
  });
  it('comes back tougher and quicker each time', () => {
    const [a, b, c] = [10, 20, 30].map((r) => duel(1, 260, r));
    expect(b.f.hp).toBeGreaterThan(a.f.hp);
    expect(c.f.hp).toBeGreaterThan(b.f.hp);
    expect(b.h.speed).toBeGreaterThan(a.h.speed);
  });
  it('leaves ordinary rounds alone', () => {
    for (const round of [1, 5, 9]) {
      const g = new Game(3, round);
      for (let i = 0; i < 1200; i++) { g.player.hp = 5; g.update(STEP, idle()); expect(g.foes.some((f) => f.boss || f.elite)).toBe(false); }
    }
  });
  it('finds its way to the player and does not stand off', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const { g } = summon(seed);
      let met = false;
      for (let i = 0; i < 45 * 60 && !met; i++) { g.player.hp = 5; g.update(STEP, idle()); met = g.events.splice(0).some((e) => e.t === 'haul' && e.what === 'tell'); }
      expect(met, `seed ${seed}`).toBe(true);
    }
  });
});

describe('in the camp', () => {
  it.each([2, 5, 10])('reaches a player waiting at any place, again and again: seed %i', (seed) => {
    let tried = 0;
    for (const { x, y } of generate(camp, new Rng(seed)).sites) {
      const g = new Game(seed, 10, () => generate(camp, new Rng(seed)).map), p = g.player;
      Object.assign(p, { x, y });
      for (let i = 0; i < 9; i++) g.arena.push(p, 12);
      g.update(STEP, idle());
      // Whether a place can be walked to at all is the map's business, and checked there.
      if (!g.hidden(12)) continue;
      tried++;
      let hits = 0;
      for (let i = 0; i < 60 * 60 && hits < 3; i++) {
        p.hp = 5;
        g.toSpawn = Math.min(g.toSpawn, 1);
        g.update(STEP, idle());
        g.foes = g.foes.filter((f) => f.boss);
        hits += tells(g.events.splice(0), 'land').length;
      }
      expect(hits, `at ${Math.round(x)},${Math.round(y)}`).toBe(3);
    }
    expect(tried).toBeGreaterThan(5);
  }, 60000);
});

describe('the blows', () => {
  /** Puts the boss right where one of its moves is the natural one, and lets the player do as asked. */
  const SETUP: Record<Move, { d: number; off: number }> = { maul: { d: 85, off: 0 }, charge: { d: 240, off: 0 }, axe: { d: 70, off: -1.6 }, pike: { d: 125, off: 0.3 }, saw: { d: 80, off: Math.PI } };
  const blow = (move: Move, seed: number, run: boolean) => {
    const { g, f, h } = duel(seed, 200), p = g.player, a = seed * 0.9, { d, off } = SETUP[move], log: Event[] = [];
    Object.assign(f, { a, x: p.x - Math.cos(a + off) * d, y: p.y - Math.sin(a + off) * d });
    Object.assign(h, { phase: 'tell', move, t: 0, aim: a + off });
    let warned = 0;
    for (let i = 0; i < 240 && (h.phase === 'tell' || h.phase === 'strike'); i++) {
      if (h.phase === 'tell') warned += STEP;
      const out = run ? flee(g, f) : undefined, at = Math.atan2(f.y - p.y, f.x - p.x);
      g.update(STEP, out ? { ...idle(), mx: out.x, my: out.y, move: 1, ax: Math.cos(at), ay: Math.sin(at), aim: 1 } : idle());
      log.push(...g.events.splice(0));
    }
    return { land: tells(log, 'land').length, hurt: log.filter((e) => e.t === 'hurt').length, warned };
  };
  const moves = Object.keys(MOVES) as Move[], seeds = Array.from({ length: 14 }, (_, i) => i + 1);

  it.each(moves)('%s: always warns, and always lands on someone standing still', (move) => {
    for (const s of seeds) {
      const r = blow(move, s, false);
      expect(r, `seed ${s}`).toMatchObject({ land: 1, hurt: 1 });
      expect(r.warned).toBeGreaterThan(0.8);
    }
  });
  it.each(moves)('%s: walking out of it 0.2 s after the warning starts always works, with no dodge', (move) => {
    for (const s of seeds) expect(blow(move, s, true).hurt, `seed ${s}`).toBe(0);
  });
  it('uses the saw on anyone who stays behind it', () => {
    const { g, f, h } = duel(2, 200), p = g.player, log: Event[] = [];
    for (let i = 0; i < 240; i++) {
      p.hp = 5;
      if (h.phase === 'walk') Object.assign(f, { x: p.x + Math.cos(f.a) * 80, y: p.y + Math.sin(f.a) * 80 });
      g.update(STEP, idle());
      log.push(...g.events.splice(0));
    }
    expect(tells(log, 'tell')).toContain('saw');
  });
});

describe('fighting it', () => {
  it('can be beaten with the hatchet alone and no upgrades, without being hit', () => {
    for (let s = 1; s <= 6; s++) expect(fight(s, bladeOnly), `seed ${s}`).toMatchObject({ dead: true, hits: 0 });
  });
  it('can be beaten with its crowd around it', () => {
    for (let s = 1; s <= 4; s++) for (const p of [bladeOnly, both]) expect(fight(s, p, [], { crowd: true }).dead, `seed ${s}`).toBe(true);
  });
  it('a finished build tears through it', () => {
    const plain = fight(1, bladeOnly).time, built = fight(1, bladeOnly, ['whetstone', 'rust', 'secondEdge', 'butcher']).time;
    expect(built).toBeLessThan(plain / 3);
  });
  it('each man torn off takes his attack with him, and makes the bear faster', () => {
    const { g, f, h } = duel(4), seen: number[] = [h.speed], before = g.scrip;
    while (h.lost < 3) {
      const man = h.men.find((m) => !m.gone)!, c = Math.cos(f.a), s = Math.sin(f.a);
      f.hp = h.max;
      // Stand beside him, so that he is the one who takes it.
      Object.assign(g.player, { x: f.x + (man.x * c - man.y * s) * 2.5, y: f.y + (man.x * s + man.y * c) * 2.5 });
      const a = Math.atan2(f.y - g.player.y, f.x - g.player.x), n = h.lost;
      for (let i = 0; i < 40 && h.lost === n; i++) g.damage(f, { n: h.max * 0.05, a, zone: 'body', side: 0, blade: true });
      expect(h.lost).toBe(n + 1);
      seen.push(h.speed);
    }
    for (let i = 1; i < seen.length; i++) expect(seen[i]).toBeGreaterThan(seen[i - 1]);
    expect(h.has('axe') || h.has('pike') || h.has('saw')).toBe(false);
    expect(g.scrip).toBeGreaterThan(before);
    g.events.length = 0;
    const log: Event[] = [];
    for (let i = 0; i < 1800; i++) { g.player.hp = 5; f.hp = h.max; g.update(STEP, idle()); log.push(...g.events.splice(0)); }
    expect(new Set(tells(log, 'tell'))).toEqual(new Set(['maul', 'charge']));
  });
  it.each([[], ['secondEdge'], ['fullTurn', 'fullTurn', 'fullTurn'], ['redSpray'], ['headlong'], ['secondEdge', 'redSpray', 'headlong', 'fullTurn']] as UpgradeId[][])('every swing that lands loads exactly one round, and a miss loads none: %s', (...owned) => {
    for (const near of [true, false]) {
      const { g, f, h } = duel(1, 60), p = g.player;
      for (const id of owned) g.arsenal.add(id);
      g.weapon = 'hatchet';
      g.arsenal.ammo = 0;
      for (let swing = 1; swing <= 6; swing++) {
        // One press, then long enough for every echo of it to finish.
        for (let i = 0; i < 100; i++) {
          Object.assign(p, { hp: 5 }); Object.assign(f, { x: p.x + (near ? 60 : 400), y: p.y, a: 0, hp: h.max }); Object.assign(h, { phase: 'rest', t: 0, move: 'maul' });
          for (const m of h.men) m.hp = h.max;
          g.update(STEP, { ...idle(), ax: 1, aim: 1, fire: i === 0 });
        }
        expect(g.arsenal.ammo, `after ${swing}`).toBe(near ? Math.min(swing, g.arsenal.gunGear.capacity) : 0);
      }
    }
  });
  it('tearing a man off is still one swing and one round', () => {
    const { g, f, h } = duel(1, 60);
    g.weapon = 'hatchet';
    g.arsenal.ammo = 0;
    Object.assign(f, { x: g.player.x + 60, y: g.player.y, a: 0 }); Object.assign(h, { phase: 'rest', t: 0 });
    for (const m of h.men) m.hp = 0.1;
    for (let i = 0; i < 40; i++) g.update(STEP, { ...idle(), ax: 1, aim: 1, fire: i === 0 });
    expect(h.lost).toBe(1);
    expect(g.arsenal.ammo).toBe(1);
  });
  it('can always be shot again once its crowd is dead', () => {
    const { log } = fight(1, both);
    expect(log.filter((e) => e.t === 'shot').length).toBeGreaterThan(12);
  });
  it('pays well and leaves bandages', () => {
    const { g, f } = fight(2, bladeOnly);
    expect(f.hp).toBeLessThanOrEqual(0);
    expect(g.scrip).toBeGreaterThan(1000);
    expect(g.bandages.length).toBeGreaterThanOrEqual(2);
  });
});

describe('no build is wasted on it', () => {
  // These only ever act when something dies, which the training dummy never does. Tearing a man off counts as a death.
  const ON_KILL: UpgradeId[] = ['redHarvest', 'boneShrapnel', 'rootRot'];
  // Homing shots earn their keep by finding a target the player missed, and a dummy can't be missed.
  const ON_MISS: UpgradeId[] = ['homingSpores'];
  const plain = { rifle: pummel('rifle', []).dealt, hatchet: pummel('hatchet', []).dealt };
  for (const weapon of ['rifle', 'hatchet'] as const) {
    it.each(upgradesFor(weapon).filter((id) => ![...ON_KILL, ...ON_MISS].includes(id)))(`${weapon}: %s hurts it more, and a second one more still`, (id) => {
      const one = pummel(weapon, [id]).dealt;
      expect(one).toBeGreaterThan(plain[weapon] * 1.02);
      expect(pummel(weapon, [id, id]).dealt).toBeGreaterThan(one * 1.02);
    });
  }
  it('homing shots find it when the aim is off', () => {
    const reach = (owned: UpgradeId[]) => {
      const { g, f, h } = duel(3, 200), p = g.player;
      for (const id of owned) g.arsenal.add(id);
      for (let i = 0; i < 240; i++) {
        Object.assign(f, { x: p.x + 200, y: p.y, a: 0 }); Object.assign(h, { phase: 'rest', t: 0, move: 'maul' });
        g.arsenal.ammo = 8;
        g.update(STEP, { ...idle(), ax: Math.cos(0.42), ay: Math.sin(0.42), aim: 1, fire: true });
      }
      return h.max - f.hp;
    };
    expect(reach(['homingSpores'])).toBeGreaterThan(reach([]));
  });
  it('takes root where a man is torn out of it', () => {
    const { g, f, h } = duel(1, 60);
    g.arsenal.add('rootRot');
    g.weapon = 'hatchet';
    Object.assign(f, { x: g.player.x + 60, y: g.player.y, a: 0 }); Object.assign(h, { phase: 'rest', t: 0 });
    for (const m of h.men) m.hp = 0.1;
    for (let i = 0; i < 40; i++) g.update(STEP, { ...idle(), ax: 1, aim: 1, fire: i === 0 });
    expect(h.lost).toBe(1);
    expect(g.arsenal.roots.patches.length).toBe(1);
  });
  // Roots are for the crowd it brings: it is too heavy for them to hold.
  it.each(ON_KILL.filter((id) => id !== 'rootRot'))('%s goes off when a man is torn out of it', (id) => {
    const weapon = id === 'boneShrapnel' ? 'rifle' : 'hatchet';
    const after = (owned: UpgradeId[]) => {
      let total = 0;
      for (const seed of [1, 2, 3, 4, 5, 6]) {
        const { g, f, h } = duel(seed, 70);
        for (const o of owned) g.arsenal.add(o);
        g.weapon = weapon;
        const p = g.player, a = seed * 1.05;
        for (let i = 0; i < 600; i++) {
          Object.assign(p, { x: 800, y: 500, hp: 5 }); Object.assign(f, { x: 860, y: 500, a, hp: h.max }); Object.assign(h, { phase: 'rest', t: 0, move: 'maul' });
          if (i % 90 === 0) for (const m of h.men) { m.gone = false; m.hp = 2; }
          g.arsenal.ammo = Math.max(g.arsenal.ammo, 8);
          g.update(STEP, { ...idle(), ax: 1, aim: 1, fire: true });
          total += h.max - f.hp;
        }
      }
      return total;
    };
    expect(after([id])).toBeGreaterThan(after([]) * 1.02);
  });
});

describe('elites', () => {
  const lone = (kind: Kind, seed: number, d: number) => {
    const { g, f } = duel(seed, d);
    g.toSpawn = 0;
    f.boss = undefined;
    Object.assign(f, { kind, hp: INFECTED[kind].hp, elite: new Elite() });
    (f.elite as unknown as { cool: number }).cool = 0;
    return { g, f };
  };
  const away = (g: Game, f: Foe) => { const p = g.player, d = Math.hypot(p.x - f.x, p.y - f.y) || 1, x = (p.x - f.x) / d, y = (p.y - f.y) / d; return { ...idle(), mx: x, my: y, move: 1, ax: -x, ay: -y, aim: 1 }; };

  it(`never come before round ${ELITES_FROM}, and stay a few among many after it`, () => {
    let seen = 0, all = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const g = new Game(seed, 11), met = new Set<object>();
      for (let i = 0; i < 40 * 60; i++) {
        g.player.hp = 5;
        g.update(STEP, bladeOnly(g));
        g.events.length = 0;
        for (const f of g.foes) if (!met.has(f)) { met.add(f); all++; if (f.elite) seen++; }
        expect(g.foes.filter((f) => f.elite).length).toBeLessThanOrEqual(3);
      }
    }
    expect(seen).toBeGreaterThan(0);
    expect(seen / all).toBeLessThan(0.3);
  });
  it.each(CROWD)('%s: no tougher than any other, and pays extra', (kind) => {
    const { g, f } = lone(kind, 1, 200), before = g.scrip;
    expect(f.hp).toBe(INFECTED[kind].hp);
    g.damage(f, { n: 99, a: 0, zone: 'body', side: 0, blade: true });
    expect(g.scrip - before).toBeGreaterThanOrEqual(ELITE_PAY);
  });
  it('Runner: leaps, always lands on someone standing still, and never on someone who moves in time', () => {
    for (let s = 1; s <= 12; s++) for (const run of [false, true]) {
      const { g, f } = lone('runner', s, 160), e = f.elite!;
      let leapt = false, hurt = 0;
      for (let i = 0; i < 180; i++) {
        const act = e.act;
        // Sideways or back makes no difference: the landing spot is fixed before it jumps.
        const warned = (act === 'crouch' && e.t > 0.2) || act === 'flight', to = Math.atan2(g.player.y - f.y, g.player.x - f.x) + (s % 2 ? 1.57 : 0);
        g.update(STEP, run && warned ? { ...idle(), mx: Math.cos(to), my: Math.sin(to), move: 1 } : idle());
        leapt ||= e.act === 'flight';
        hurt += g.events.splice(0).filter((x) => x.t === 'hurt').length;
        if (leapt && e.act === 'none') break;
      }
      expect(leapt, `seed ${s}`).toBe(true);
      expect(hurt, `seed ${s}, moving ${run}`).toBe(run ? 0 : 1);
    }
  });
  it('Shambler: grabs a second time after a miss, and backing off again avoids that too', () => {
    let again = 0;
    for (let s = 1; s <= 12; s++) {
      const { g, f } = lone('shambler', s, 60), e = f.elite!;
      let hurt = 0;
      for (let i = 0; i < 300; i++) {
        const was = e.act, long = was === 'crouch' ? e.long : INFECTED.shambler.windup;
        g.update(STEP, (f.windup > 0 && f.windup < long - 0.2) || f.lunge > 0 ? away(g, f) : idle());
        if (was === 'none' && e.act === 'crouch') again++;
        hurt += g.events.splice(0).filter((x) => x.t === 'hurt').length;
        if (was === 'flight' && e.act === 'none') break;
      }
      expect(hurt, `seed ${s}`).toBe(0);
    }
    expect(again).toBeGreaterThan(6);
  });
  it('Hound: the pack it calls was already coming, so the round is no longer', () => {
    const g = new Game(5, 11);
    while (!g.foes.length || g.toSpawn < 6) { g.player.hp = 5; g.update(STEP, idle()); }
    g.arena.setBlocks([]);
    const f = g.foes[0], total = g.foes.length + g.toSpawn, p = g.player;
    Object.assign(f, { kind: 'hound', elite: new Elite(), x: p.x + 230, y: p.y, windup: 0, lunge: 0, stagger: 0 });
    Object.assign(p, { a: 0 });
    (f.elite as unknown as { cool: number }).cool = 0;
    let howled = false;
    for (let i = 0; i < 240 && !(howled && f.elite!.act === 'none'); i++) { p.hp = 5; g.update(STEP, { ...idle(), ax: 1, aim: 1 }); howled ||= f.elite!.act === 'howl'; }
    expect(howled).toBe(true);
    expect(g.foes.length + g.toSpawn).toBe(total);
    expect(g.foes.filter((o) => o.kind === 'hound').length).toBeGreaterThan(1);
  });
  it('Listener: its shriek hurries the others for a moment', () => {
    const { g, f } = lone('listener', 1, 150), other: Foe = { ...f, elite: undefined, kind: 'shambler', x: f.x + 60, arms: [true, true], legs: [true, true] };
    g.foes.push(other);
    let quick = false;
    for (let i = 0; i < 900 && !quick; i++) { g.player.hp = 5; if (i === 5) { f.mode = 1; f.clock = 3; } g.update(STEP, idle()); quick = (other.haste ?? 0) > 0; }
    expect(quick).toBe(true);
    for (let i = 0; i < 60 * 4 && other.haste; i++) g.update(STEP, idle());
    expect(other.haste).toBe(0);
  });
});
