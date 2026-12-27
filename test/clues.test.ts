import { afterEach, describe, expect, it } from 'vitest';
import { Rng } from '../src/core/math';
import { Clues, desk, freshStory, remember, type Find } from '../src/game/clues';
import { Game, idle } from '../src/game/game';
import { attempt, generate, type Draft } from '../src/map/generate';
import { audit } from '../src/map/audit';
import { blockDistance } from '../src/map/world';
import { camp } from '../src/maps/camp';
import { stockyard } from '../src/maps/camp/stockyard';

const run = (seed: number) => new Game(seed, 1, (rng) => generate(camp, rng).map);
const clues = (g: Game) => g.parts.find((q): q is Clues => q instanceof Clues)!;
const strokes = (c: Clues) => c.things.filter((t) => t.art.startsWith('stroke')).length;
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
afterEach(() => { desk.story = freshStory(); desk.look = () => {}; });

describe('things about the camp', () => {
  it('nearly every map has all of them, on clear ground', () => {
    const have: Record<string, number> = {};
    for (const seed of SEEDS) {
      const g = run(seed), c = clues(g);
      for (const art of new Set(c.things.map((t) => t.art))) have[art] = (have[art] ?? 0) + 1;
      for (const t of c.things) if (['paper0', 'paper1', 'paper2', 'paid', 'sleeper'].includes(t.art)) {
        expect(g.arena.field('walk', t.x, t.y)).toBeGreaterThan(8);
        for (const b of g.arena.blocks) expect(blockDistance(b, t.x, t.y)).toBeGreaterThan(8);
      }
      for (const t of c.things) if (['shackle', 'boots'].includes(t.art)) for (const b of g.arena.blocks) expect(blockDistance(b, t.x, t.y), t.art).toBeGreaterThan(12);
      for (const d of g.arena.map.decor) if (d.kind === 'doorDown' || d.kind === 'doorSplit') for (const t of c.things) if (/^(paper|paid|sleeper)/.test(t.art)) expect(Math.hypot(d.x - t.x, d.y - t.y), `${t.art} on a door`).toBeGreaterThan(50);
      const finds = c.things.filter((t) => t.look).map((t) => t.at ?? t);
      finds.forEach((p, i) => finds.slice(i + 1).forEach((q) => expect(Math.hypot(p.x - q.x, p.y - q.y), 'finds too close').toBeGreaterThan(92)));
      expect(c.things.filter((t) => t.art.startsWith('paper')).length).toBe(2);
    }
    for (const art of ['stroke0', 'clearcut', 'paid', 'thimble', 'shackle', 'boots', 'collar']) expect(have[art], art).toBeGreaterThanOrEqual(SEEDS.length - 1);
  }, 60000);
  it('leaves the rules of a run exactly as they were', () => {
    const [a, b] = [run(3), run(3)];
    b.parts.length = 0;
    for (const g of [a, b]) for (let i = 0; i < 600; i++) g.update(1 / 60, { ...idle(), mx: 1, move: 1 });
    expect([a.player.x, a.player.y, a.foes.map((f) => f.x)]).toEqual([b.player.x, b.player.y, b.foes.map((f) => f.x)]);
  }, 30000);
  it('are all within reach of someone standing nearby, and offered there', () => {
    for (const seed of SEEDS.slice(0, 6)) {
      const g = run(seed), c = clues(g), seen: Find[] = [];
      desk.look = (id) => seen.push(id);
      for (const t of c.things) if (t.look) {
        Object.assign(g.player, t.at ?? { x: t.x, y: t.y });
        for (let i = 0; i < 12; i++) g.arena.push(g.player, 12);
        const use = c.use();
        expect(use?.label, `${t.art} on seed ${seed}`).toBe('Look closer');
        use!.act();
        expect(seen.pop()).toBe(t.look);
      }
    }
  }, 60000);
  it('offers whichever of two is nearer', () => {
    const c = clues(run(1)), p = { x: 500, y: 500 }, seen: Find[] = [];
    desk.look = (id) => seen.push(id);
    c.things.splice(0, Infinity, { art: 'paper0', x: 500, y: 500, a: 0, z: 0, look: 'survey0' }, { art: 'thimble', x: 520, y: 500, a: 0, z: 0, look: 'thimbleBig' });
    const { player } = (c as unknown as { g: Game }).g;
    for (const x of [498, 522]) { Object.assign(player, p, { x }); c.use()!.act(); }
    expect(seen).toEqual(['survey0', 'thimbleBig']);
  }, 20000);
  it('carry over from one run to the next', () => {
    const g = run(2), before = strokes(clues(g)), s = g.arena.map.places.find((q) => q.id === 'mess')!;
    Object.assign(g.player, { x: s.x + 40, y: s.y - 30 });
    remember(desk.story, g);
    expect(desk.story).toMatchObject({ ends: 1, last: { place: 'mess' } });
    for (const seed of SEEDS.slice(0, 6)) {
      const next = run(seed), c = clues(next), at = next.arena.map.places.find((q) => q.id === 'mess')!, t = c.things.find((q) => q.art === 'sleeper');
      expect(strokes(c)).toBe(before + 1);
      expect(t && Math.hypot(t.x - at.x, t.y - at.y), `seed ${seed}`).toBeLessThan(at.rx + 260);
    }
  }, 60000);
  it('offers the sheets not yet found before the ones that have been', () => {
    desk.story.found = ['survey0', 'survey1'];
    for (const seed of SEEDS.slice(0, 5)) expect(clues(run(seed)).things.some((t) => t.look === 'survey2')).toBe(true);
  }, 60000);
  it('read the save when they call', () => {
    const c = clues(run(1)), { player: p } = (c as unknown as { g: Game }).g, far = (c as unknown as { far: { x: number; y: number; left: number; wait: number } }).far, heard: number[] = [];
    const sound = { collar: (pan: number) => { heard.push(pan); } } as unknown as Parameters<Clues['sounds']>[0], start = () => { far.left = far.wait = 0; c.sounds(sound, 1 / 60); return Math.atan2(far.y - p.y, far.x - p.x); };
    const ways = () => new Set(Array.from({ length: 12 }, () => start().toFixed(1))).size;
    expect(ways()).toBeGreaterThan(3);
    desk.story.yard = ['c'];
    const next = () => c.things.filter((t) => t.look && !desk.known().includes(t.look)).map((t) => t.at ?? t).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
    const at = next();
    expect(ways()).toBeLessThan(3);
    expect(Math.cos(start() - Math.atan2(at.y - p.y, at.x - p.x))).toBeGreaterThan(0.99);
    // With nothing left to look at, it is anywhere again.
    desk.known = () => c.things.flatMap((t) => t.look ?? []);
    expect(ways()).toBeGreaterThan(3);
  }, 20000);
  it('keeps out of maps without landmarks', () => { expect(clues(new Game(1)).things).toEqual([]); });
});

describe('the stockyard', () => {
  it('passes every check a map must', () => {
    const only = { ...camp, landmarks: { ...camp.landmarks, kennels: { ...camp.landmarks.kennels, versions: [stockyard] } } };
    const rng = new Rng(77), good: Draft[] = [];
    for (let i = 0; i < 400 && good.length < 3; i++) try { const d = attempt(only, new Rng((rng.next() * 2 ** 31) | 0)); if (!audit(d).length) good.push(d); } catch { /* no room this time */ }
    expect(good.length).toBe(3);
  }, 60000);
});
