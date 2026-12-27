import { beforeEach, describe, expect, it } from 'vitest';
import { Game, idle, type Commands, type Event } from '../src/game/game';
import { LIMBS, UNLOCKS, UNLOCK_IDS, Watcher, choose, count, escapes, follow, freshFeats, grant, has, joinFeats, listed, loadout, news, readFeats, seen, type Feats } from '../src/game/unlocks';
import { generate } from '../src/map/generate';
import { camp } from '../src/maps/camp';
import { masher } from './survive';

let feats: Feats, writes = 0;
beforeEach(() => { grant(); feats = freshFeats(); writes = 0; follow(feats, () => { writes++; }); });
const start = () => { const g = new Game(3); return { g, w: new Watcher(g, 'camp') }; };
const kill = (blade: boolean): Event => ({ t: 'kill', x: 0, y: 0, a: 0, blade, head: false });
const cut = (limb: 'arm' | 'leg' | 'head'): Event => ({ t: 'sever', x: 0, y: 0, a: 0, limb, kind: 'shambler' });
const haul = (what: 'come' | 'torn' | 'fall'): Event => ({ t: 'haul', what, move: 'maul', x: 0, y: 0, a: 0 });

describe('upgrades held before', () => {
  it('keeps each one once, even after it is fused away, and joins two saves', () => {
    const { g, w } = start();
    g.arsenal.add('ricochet'); g.arsenal.add('ricochet'); g.arsenal.add('chainsaw');
    w.hear([]);
    g.arsenal.owned.length = 0;
    w.hear([]);
    expect(feats.bought).toEqual(['ricochet', 'chainsaw']);
    expect(joinFeats(feats, { bought: ['chainsaw', 'somethingNewer', 4] }).bought).toEqual(['ricochet', 'chainsaw', 'somethingNewer']);
    expect(readFeats({ limbs: 3 }).bought).toEqual([]);
  });
});
describe('feats', () => {
  it('sees rounds 5 and 25 begin', () => {
    const { w } = start();
    w.hear([{ t: 'round', n: 4 }]);
    expect(feats.done).toEqual([]);
    w.hear([{ t: 'round', n: 5 }]);
    expect(feats.done).toEqual(['still']);
    w.hear([{ t: 'round', n: 25 }]);
    expect(feats.done).toEqual(['still', 'harsherNight']);
  });
  it('adds up arms and legs over many runs, but not heads', () => {
    for (let run = 0; run < 4; run++) start().w.hear([...Array.from({ length: LIMBS / 4 - 1 }, () => cut('arm')), cut('head')]);
    expect(feats.limbs).toBe(LIMBS - 4);
    expect(count('fellingAxe')).toEqual([LIMBS - 4, LIMBS]);
    expect(feats.done).toEqual([]);
    start().w.hear(Array.from({ length: 9 }, () => cut('leg')));
    expect(feats.done).toEqual(['fellingAxe']);
    expect(count('fellingAxe')).toEqual([LIMBS, LIMBS]);
  });
  it('gives the nail gun for a round with no shot fired and no kill by anything but the blade', () => {
    const go = (during: (g: Game, w: Watcher) => void) => { feats.done.length = 0; const { g, w } = start(); w.hear([{ t: 'round', n: 1 }]); during(g, w); w.hear([kill(true), { t: 'clear' }]); return feats.done.includes('nailGun'); };
    expect(go(() => {})).toBe(true);
    expect(go((g) => { g.arsenal.tally.shots++; })).toBe(false);
    expect(go((_, w) => { w.hear([kill(false)]); })).toBe(false);
  });
  it('starts the blade afresh each round, and ignores shots between rounds', () => {
    const { g, w } = start();
    w.hear([{ t: 'round', n: 1 }]);
    g.arsenal.tally.shots = 9;
    w.hear([kill(false), { t: 'clear' }]);
    expect(feats.done).toEqual([]);
    g.arsenal.tally.shots = 12;
    w.hear([{ t: 'round', n: 2 }]);
    w.hear([kill(true), { t: 'clear' }]);
    expect(feats.done).toEqual(['nailGun']);
  });
  it('tells an escape from one without buying healing, and lets found bandages pass', () => {
    const a = start();
    a.g.scrip = 9999;
    a.g.player.hp = 1;
    expect(a.g.shop.heal()).toBe(true);
    a.g.escape();
    a.w.hear(a.g.events);
    expect(feats.done).toEqual(['contracts', 'base', 'secondMap']);
    const b = start();
    b.g.player.hp = 1;
    b.g.heal(1);
    b.g.escape();
    b.w.hear(b.g.events);
    expect(feats.done).toEqual(['contracts', 'base', 'secondMap', 'infection']);
    expect([escapes('camp'), escapes('elsewhere')]).toEqual([2, 0]);
  });
  it('counts the boss only when the bear itself falls', () => {
    const { w } = start();
    w.hear([haul('come'), haul('torn')]);
    expect(feats.done).toEqual([]);
    w.hear([haul('fall')]);
    expect(feats.done).toEqual(['trophies']);
  });
  it('sees the last paid path of a camp opened', () => {
    const g = new Game(5, 1, (rng) => generate(camp, rng).map), w = new Watcher(g, 'camp');
    expect(g.arena.gates.length).toBeGreaterThan(1);
    while (g.arena.gates.length) {
      expect(feats.done).toEqual([]);
      const gate = g.arena.gates[0], b = gate.blocks[0];
      Object.assign(g.player, { x: b.x, y: b.y });
      g.scrip = 1e5;
      expect(g.unblock()).toBe(true);
      w.hear(g.events.splice(0));
    }
    expect(feats.done).toEqual(['tunnels']);
  }, 30000);
  it('picks up feats from real play, and never changes the run', () => {
    const play = (watched: boolean, player: (g: Game) => Commands) => {
      const g = new Game(11), w = new Watcher(g, 'camp');
      for (let i = 0; i < 60 * 90; i++) { g.player.hp = 5; g.update(1 / 60, player(g)); const e = g.events.splice(0); if (watched) w.hear(e); }
      return [g.time, g.kills, g.scrip, g.round, g.player.x, g.player.y, g.rng.next()];
    };
    const blade = play(true, masher);
    expect(feats.done).toContain('nailGun');
    expect(feats.limbs).toBeGreaterThan(0);
    expect(play(false, masher)).toEqual(blade);
    feats.done.length = 0;
    play(true, (g) => ({ ...idle(), ...masher(g), swap: false }));
    expect(feats.done).not.toContain('nailGun');
  });
});

describe('unlocks', () => {
  it('stay out of sight until they are in the game, though the feat is kept', () => {
    for (const id of UNLOCK_IDS) {
      const was = UNLOCKS[id].ready;
      feats.done = [id];
      UNLOCKS[id].ready = false;
      expect([has(id), listed().includes(id), news().includes(id)]).toEqual([false, false, false]);
      UNLOCKS[id].ready = true;
      expect([has(id), listed().includes(id), news().includes(id)]).toEqual([true, true, true]);
      UNLOCKS[id].ready = was;
    }
  });
  it('are given once, saved at once, and new until seen', () => {
    const was = UNLOCKS.still.ready;
    UNLOCKS.still.ready = true;
    const { w } = start();
    expect(w.hear([{ t: 'round', n: 5 }])).toEqual(['still']);
    expect(writes).toBe(1);
    expect(w.hear([{ t: 'round', n: 6 }])).toEqual([]);
    expect(start().w.hear([{ t: 'round', n: 5 }])).toEqual([]);
    expect(news()).toEqual(['still']);
    seen();
    expect(news()).toEqual([]);
    expect(has('still')).toBe(true);
    UNLOCKS.still.ready = was;
  });
  it('remember the starting weapons', () => {
    expect(loadout()).toEqual({});
    choose('gun', 'nailGun');
    expect(feats.loadout).toEqual({ gun: 'nailGun' });
    choose('gun');
    expect(loadout()).toEqual({});
    choose('map', 'camp');
    expect(loadout()).toEqual({ map: 'camp' });
    expect(writes).toBe(3);
  });
  it('can be granted in tests, and are off otherwise', () => {
    grant('still');
    expect(UNLOCK_IDS.filter(has)).toEqual(['still']);
    grant();
    expect(UNLOCK_IDS.filter(has)).toEqual([]);
  });
});
