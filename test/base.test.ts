import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Base, returned, type Page } from '../src/base';
import { chosen } from '../src/base/places';
import { Range } from '../src/base/range';
import { Scale } from '../src/base/scale';
import { Small } from '../src/base/small';
import { desk, freshStory } from '../src/game/clues';
import { idle, type Commands } from '../src/game/game';
import { FIRST } from '../src/game/gear';
import { Air, MAX_COVER } from '../src/core/air';
import { Watcher, choose, follow, freshFeats, grant } from '../src/game/unlocks';
import { UPGRADES, type UpgradeId } from '../src/game/upgrades';
import { blockDistance } from '../src/map/world';
import { STATION, mount, station } from '../src/maps/station';

const { look, known } = desk;
beforeEach(() => { desk.story = freshStory(); });
afterEach(() => { desk.look = look; desk.known = known; grant(); });
function open() {
  const pages: Page[] = [], seen = { left: 0, kept: 0 };
  const base = new Base(FIRST, { open: (p) => pages.push(p), leave: () => { seen.left++; }, keep: () => { seen.kept++; } }, { truck: () => 'Go', ledger: () => 'Read', upgrades: () => 1 });
  const g = base.game, part = <T>(kind: abstract new (...a: never[]) => T) => g.parts.find((p): p is T & typeof p => p instanceof kind)!;
  const step = (seconds: number, set: Partial<Commands> = {}) => { for (let i = 0; i < seconds * 60; i++) { g.events.length = 0; g.update(1 / 60, { ...idle(), ...set }); } };
  const stand = (q: { x: number; y: number }) => { Object.assign(g.player, { x: q.x, y: q.y, vx: 0, vy: 0 }); step(0.05); };
  /** Uses what is offered here, and says what it was. */
  const use = (q?: { x: number; y: number }) => { if (q) stand(q); const o = g.offer; if (o && !o.blocked) o.act(); step(0.02); for (let i = 0; i < 90 && g.load && g.load.doing !== 'hold'; i++) step(1 / 60); return o?.label; };
  return { base, g, pages, seen, part, step, stand, use };
}
const AT = { rack: { x: 735, y: 308 }, survey: { x: 906, y: 312 }, ledger: { x: 860, y: 432 }, truck: { x: 664, y: 606 }, stove: { x: 500, y: 372 }, lever: { x: 684, y: 468 }, desk: { x: 941, y: 406 }, wall: { x: 818, y: 306 }, table: { x: 503, y: 455 }, dish: { x: 522, y: 330 }, tin: { x: 566, y: 290 }, step: { x: 238, y: 412 }, sill: { x: 976, y: 456 }, far: { x: 1105, y: 838 } };

describe('the yard', () => {
  it('is the same every time, and all of it can be reached', () => {
    const plain = (m: ReturnType<typeof station>) => m.blocks.map(({ kind, x, y, hw, hh, r }) => [kind, x, y, hw, hh, r]);
    expect(plain(station())).toEqual(plain(station()));
    const { g } = open();
    g.arena.flood(g.player.x, g.player.y);
    // Everything inside can be walked to.
    for (const [name, q] of Object.entries(AT)) { const at = { ...q }; g.arena.push(at, 12); expect(Math.hypot(at.x - q.x, at.y - q.y), name).toBeLessThan(6); expect(g.arena.reachable(q.x, q.y), name).toBe(true); }
  });
  it('never lets anyone out', () => {
    const { g, step } = open();
    for (const [mx, my] of [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]]) for (const from of [AT.truck, { x: 1640, y: 690 }, { x: 240, y: 830 }, { x: 1300, y: 820 }]) {
      Object.assign(g.player, { ...from, vx: 0, vy: 0 });
      step(11, { mx, my, move: 1 });
      expect(g.player.x).toBeGreaterThan(STATION.yard.x1 - 12); expect(g.player.x).toBeLessThan(STATION.yard.x2 + 14);
      expect(g.player.y).toBeGreaterThan(STATION.yard.y1 - 12); expect(g.player.y).toBeLessThan(STATION.yard.y2 + 12);
    }
  });
  it('sends nobody, however long the stay', () => {
    const { g, step } = open();
    step(60);
    expect(g.foes.every((f) => f.prop)).toBe(true);
    expect([g.round, g.player.hp, g.attackers()]).toEqual([0, 5, 0]);
  });
  it('counts only the fog that shows, so there is room for smoke over it', () => {
    const air = new Air(), fog = { x: 300, y: 100, hw: 999, hh: 719, c: [1, 1, 1] as const, alpha: 1, shift: 215 };
    air.begin(874, 402);
    expect(air.add('bank', fog)).toBe(true);
    expect(air.cover).toBe(874 * 402);
    expect(air.add('puff', { ...fog, hw: 60, hh: 60 })).toBe(true);
    expect(air.cover).toBeLessThan(MAX_COVER);
  });
  it('hangs every lamp from a wall or a pole', () => {
    const { blocks } = station();
    for (const q of STATION.lamps) { const at = mount(q); expect(blocks.some((b) => b.kind === (q.pole ? 'lampPole' : 'siding') && blockDistance(b, at.x, at.y) < 6), `${q.x},${q.y}`).toBe(true); }
  });
  it('leaves every way through open, whatever is parked there', () => {
    for (const ends of [0, 4, 40]) {
      desk.story.ends = ends;
      const { g } = open(), cabs = g.arena.blocks.filter((b) => b.kind === 'cab');
      expect(cabs.length).toBe(4 + Math.min(12, ends));
      for (const a of cabs) for (const b of g.arena.blocks) if (a !== b && b.kind !== 'trailer' && b.kind !== 'hitch') expect(blockDistance(b, a.x, a.y), `${b.kind} ${b.x},${b.y}`).toBeGreaterThan(50);
      g.arena.flood(g.player.x, g.player.y);
      for (const q of Object.values(AT)) expect(g.arena.reachable(q.x, q.y)).toBe(true);
    }
  });
});

describe('things to use', () => {
  it('offers each one where it stands', () => {
    const { use, pages, stand, g } = open();
    use(AT.rack); use(AT.survey); use(AT.ledger);
    expect(pages).toEqual(['rack', 'survey', 'ledger']);
    stand({ x: 1300, y: 820 });
    expect(g.offer).toBeUndefined();
  });
  it('has a switch for every light', () => {
    const { use, base, g } = open();
    const all = g.arena.map.lamps.length;
    for (const q of [AT.stove, AT.lever, AT.desk, AT.wall, AT.table]) { expect(base.lamps.out).toBe(false); use(q); }
    expect(base.lamps.out).toBe(true);
    expect(g.arena.map.lamps.length).toBe(0);
    for (const q of [AT.stove, AT.lever, AT.desk, AT.wall, AT.table]) use(q);
    expect(g.arena.map.lamps.length).toBe(all);
  });
  it('never shows where the map stops, all the way down the road', () => {
    const { g, step, stand, use } = open(), banks: { x: number; hw: number; shift?: number }[] = [], trees: number[] = [];
    const gfx = { width: 874, height: 402, sprite: (_r: unknown, x: number, y: number, _w: number, _h: number, _a: number, z: number) => { if (z === 84) trees.push(x + cam.x); void y; }, shape: () => {}, air: { add: (kind: string, p: { x: number; hw: number }) => { if (kind === 'bank') banks.push(p); return true; } } }, cam = { x: 0, y: 489 };
    stand(AT.truck); use(); expect(g.aboard).toBe(true);
    let far = 0;
    for (let i = 0; i < 600 && g.dim < 1; i++) {
      step(1 / 60); cam.x = Math.round(g.player.x + 110 - 437); far = cam.x + 874;
      banks.length = 0;
      for (const p of g.parts) { p.below?.({ gfx, cam, time: i / 60, lights: [] } as never); p.above?.({ gfx, cam, time: i / 60, lights: [] } as never); }
      // The far side of the fog stays out of view.
      expect(banks[0].x + banks[0].hw).toBeGreaterThan(874);
    }
    expect(far).toBeGreaterThan(g.arena.w + 1000);
    // Woods stand beside every stretch of it.
    const past = trees.filter((x) => x > g.arena.w).sort((a, b) => a - b);
    for (let x = g.arena.w; x < far - 120; x += 120) expect(past.some((t) => t >= x && t < x + 120), `${x}`).toBe(true);
  });
  it('drives out once, and can be hurried', () => {
    const a = open();
    a.use(AT.truck);
    expect(a.g.aboard).toBe(true);
    expect(a.g.offer).toBeUndefined();
    a.step(9);
    expect(a.seen.left).toBe(1);
    const b = open();
    b.base.skip();
    expect(b.seen.left).toBe(0);
    b.use(AT.truck); b.step(0.5); b.base.skip(); b.base.skip();
    expect(b.seen.left).toBe(1);
  });
  it('remembers where to go, and ignores places it does not know', () => {
    follow(freshFeats(), () => {});
    choose('map', 'nowhere');
    expect(chosen().id).toBe('camp');
  });
});

describe('the scale', () => {
  it('moves under a load and settles back', () => {
    const { part, step, stand } = open(), scale = part(Scale);
    step(6);
    const rest = scale.tilt;
    stand({ x: 1030, y: 690 }); step(6);
    expect(scale.tilt).toBeLessThan(rest - 0.03);
    expect(scale.tilt).toBeGreaterThan(0.01);
    stand(AT.truck); step(6);
    expect(scale.tilt).toBeCloseTo(rest, 3);
  });
  it('reads the save', () => {
    const rests = [0, 1, 2].map((n) => { desk.story = { ...freshStory(), done: Array.from({ length: n }, (_, i) => `m${i}`) }; return open().part(Scale).rest; });
    expect(rests[0]).toBeGreaterThan(rests[1]);
    expect(rests[0] - rests[1]).toBeCloseTo(rests[1] - rests[2]);
  });
});

describe('the range', () => {
  it('never runs out, and pays nothing', () => {
    const { g, part, step } = open(), range = part(Range);
    Object.assign(g.player, { x: 1300, y: 370, a: 0 });
    for (let i = 0; i < 30; i++) step(0.7, { aim: 1, ax: 1, ay: 0, fire: true });
    expect(g.arsenal.ammo).toBe(g.arsenal.gunGear.capacity);
    expect(g.kills).toBeGreaterThan(2);
    expect([g.scrip, g.bandages.length, g.corpses.length]).toEqual([0, 0, 0]);
    expect(range.bottles.some((b) => !b.up)).toBe(true);
    step(3);
    expect(g.foes.length).toBe(3);
  });
  it('sets the bottles up again', () => {
    const { part, use } = open(), range = part(Range);
    for (const b of range.bottles) b.up = false;
    expect(use({ x: 1420, y: 368 })).toBe('Set them up again');
    expect(range.bottles.every((b) => b.up)).toBe(true);
  });
  it('takes every upgrade, one after another and all at once, and gives them all back', () => {
    const { base, g, step } = open(), ids = Object.keys(UPGRADES) as UpgradeId[];
    const go = (list: UpgradeId[], seconds: number) => {
      base.practise(list);
      expect(g.arsenal.owned).toEqual(list);
      for (const [weapon, x] of [['rifle', 1420], ['hatchet', 1572]] as const) { g.weapon = weapon; Object.assign(g.player, { x, y: 370, a: 0 }); step(seconds, { aim: 1, ax: 1, ay: 0, fire: true }); }
      expect(g.foes.every((f) => f.prop && Number.isFinite(f.hp + f.x + f.y))).toBe(true);
      expect(g.player.hp).toBe(5);
    };
    for (const id of ids) go([id], 1);
    go(ids, 4);
    base.practise([]);
    expect(g.arsenal.gun).toEqual(open().g.arsenal.gun);
  });
});

describe('small things', () => {
  const dark = (h: ReturnType<typeof open>) => { for (const q of [AT.stove, AT.lever, AT.desk, AT.wall, AT.table]) h.use(q); h.g.lit = false; };
  const first = () => { const h = open(); h.use(AT.dish); h.use(AT.dish); h.use(AT.tin); h.use(AT.step); return h; };
  const answer = (h: ReturnType<typeof open>, n?: number) => {
    const s = h.part(Small);
    for (let i = 0; i < 60 * 12 && s.stage !== 'listening'; i++) h.step(1 / 60);
    expect(s.stage).toBe('listening');
    for (let i = 0, m = n ?? s.want; i < m; i++) { h.use(); h.step(0.3); }
    h.step(1.7);
  };
  const ready = () => { desk.story.yard = ['a', 'b']; const h = open(); dark(h); h.use(AT.sill); h.stand(AT.far); return h; };
  it('keep the first step', () => {
    const h = open();
    h.use(AT.dish); h.use(AT.dish); h.use(AT.step);
    expect(desk.story.yard).toBeUndefined();
    h.use(AT.step); h.use(AT.tin); h.use(AT.step);
    expect(desk.story.yard).toEqual(['a']);
    expect(h.seen.kept).toBe(1);
  });
  it('take both hands off the weapon until they are put back', () => {
    const h = open(), { g } = h;
    h.use(AT.dish); h.stand(AT.dish); g.offer!.act();
    // Halfway down there is nothing else to press.
    h.step(0.2); expect(g.offer).toBeUndefined();
    h.step(1); expect(g.load).toMatchObject({ doing: 'hold', hands: 2 });
    const { ammo } = g.arsenal, { weapon } = g;
    h.step(0.5, { fire: true, aim: 1, ax: 1 }); h.step(1 / 60, { swap: true });
    expect([g.arsenal.ammo, g.weapon]).toEqual([ammo, weapon]);
    expect(Math.cos(g.player.a)).toBeGreaterThan(0.9);
    h.use(AT.step); expect(g.load).toBeUndefined();
    h.step(1 / 60, { swap: true }); expect(g.weapon).not.toBe(weapon);
    // Climbing into the truck leaves whatever it was behind.
    h.use(AT.sill); expect(g.load?.hands).toBe(1);
    g.aboard = true; h.step(0.05); expect(g.load).toBeUndefined();
  });
  it('keep the second', () => {
    returned(desk.story);
    expect(desk.story.yard).toBeUndefined();
    const h = first();
    dark(h); h.stand(AT.far); h.step(3);
    expect(h.part(Small).stage).toBe('none');
    returned(desk.story); returned(desk.story);
    expect(desk.story.yard).toEqual(['a', 'b']);
  });
  it('start and stop', () => {
    const h = ready(), s = h.part(Small);
    h.step(0.2);
    expect(s.stage).toBe('calling');
    h.g.lit = true; h.step(0.1);
    expect(s.stage).toBe('none');
    h.g.lit = false; h.base.lamps.turn('stove'); h.step(0.1);
    expect(s.stage).toBe('none');
  });
  it('go through to the end, whatever happens on the way', () => {
    const h = ready(), s = h.part(Small), looked: string[] = [];
    desk.look = (id) => { looked.push(id); };
    answer(h); answer(h);
    expect(s.right).toBe(2);
    answer(h, s.want + 1);
    expect(s.right).toBe(0);
    answer(h, 1);
    expect(s.stage).toBe('shy');
    for (let i = 0; i < 3; i++) answer(h);
    expect(s.stage).toBe('coming');
    h.step(14);
    expect(s.stage).toBe('resting');
    expect(desk.story.yard).toEqual(['a', 'b', 'c']);
    expect(h.use({ x: 1030, y: 824 })).toBe('Look closer');
    expect(looked).toEqual(['below']);
    h.step(25);
    expect(s.stage).toBe('home');
    expect(open().part(Small).stage).toBe('home');
  });
  it('can wait', () => {
    const h = ready(), s = h.part(Small);
    h.step(14);
    expect(['calling', 'listening']).toContain(s.stage);
  });
});

it('counts nothing done here as a feat', () => {
  const feats = freshFeats();
  follow(feats, () => {});
  const { g, step } = open(), w = new Watcher(g, 'camp');
  g.weapon = 'hatchet';
  Object.assign(g.player, { x: 1572, y: 370, a: 0 });
  for (let i = 0; i < 600; i++) { step(1 / 60, { aim: 1, ax: 1, ay: 0, fire: true }); w.hear(g.events); }
  expect([feats.limbs, feats.done]).toEqual([0, []]);
});
