import { describe, expect, it } from 'vitest';
import type { Sound } from '../src/core/audio';
import type { Ground, Renderer } from '../src/core/renderer';
import { Rng } from '../src/core/math';
import { Base } from '../src/base';
import { DESTINATIONS, EARLY } from '../src/base/places';
import { ATLAS, HOME, SHEET, SHEETS, type Art, type SheetName } from '../src/game/atlas';
import { Game } from '../src/game/game';
import { View } from '../src/game/view';
import { desk } from '../src/game/clues';
import { freshSave } from '../src/game/progress';

const all = Object.entries(ATLAS) as unknown as [Art, readonly [number, number, number, number]][];

describe('the art sheets', () => {
  it('keep every piece on its own sheet and clear of the others', () => {
    const bad: string[] = [], home = (name: Art) => HOME[name] ?? 'all';
    for (const [i, [name, [x, y, w, h]]] of all.entries()) {
      const own = SHEETS[home(name)];
      if (x < 6 || y < own.y + 6 || x + w > SHEET.w - 6 || y + h > own.y + own.h) bad.push(`${name} is off its sheet`);
      for (const [other, [ox, oy, ow, oh]] of all.slice(i + 1)) if (home(name) === home(other) && x < ox + ow + 6 && ox < x + w + 6 && y < oy + oh + 6 && oy < y + h + 6) bad.push(`${name} is too close to ${other}`);
    }
    expect(bad).toEqual([]);
  });
  it('are no bigger together than the phone can take, whichever map is loaded', () => {
    expect(SHEET.w).toBe(2048);
    for (const s of Object.values(SHEETS)) expect(s.y + s.h).toBeLessThanOrEqual(SHEET.h);
    expect(SHEET.h).toBeLessThanOrEqual(4096);
  });
});

/** Every place a piece can be told by, since pieces of different maps may share one. */
const spots = new Map<string, Art[]>();
for (const [name, [x, y, w, h]] of all) { const k = [x / SHEET.w, y / SHEET.h, (x + w) / SHEET.w, (y + h) / SHEET.h].join(); spots.set(k, [...spots.get(k) ?? [], name]); }

/** The pieces a slice could be cut from: boards are cut short where a floor ends. */
const within = ([u, v, p, q]: readonly number[]) => all.filter(([, [x, y, w, h]]) => u * SHEET.w > x - 0.01 && v * SHEET.h > y - 0.01 && p * SHEET.w < x + w + 0.01 && q * SHEET.h < y + h + 0.01).map(([n]) => n);

/** Looks over the whole of a map, and returns what was drawn from a sheet that map does not load. */
function strays(g: Game) {
  let sheet = '', drawn = 0;
  const out = new Set<string>(), quiet = () => {}, see = (r: readonly number[]) => {
    drawn++;
    const loaded = (n: Art) => (HOME[n] ?? 'all') === 'all' || HOME[n] === sheet, found = spots.get(r.join());
    if (found ? found.some(loaded) : r[1] * SHEET.h < SHEETS.all.h || within(r).some(loaded)) return;
    out.add(found?.join(' or ') ?? `part of ${within(r).join(' or ') || 'nothing'}`);
  };
  const gfx = { width: 1400, height: 1000, sprite: see, limb: see, onGround: (draw: () => void) => draw(), setGround: (m: Ground) => { sheet = m.art!; }, air: new Proxy({}, { get: () => () => true }) };
  const screen = new Proxy(gfx, { get: (o, k) => k in o ? o[k as keyof typeof o] : quiet, set: () => true });
  const view = new View(g, screen as unknown as Renderer, new Proxy({}, { get: () => quiet }) as Sound), { w, h } = g.arena.map;
  for (let y = 400; y < h; y += 800) for (let x = 600; x < w; x += 1200) { g.player.x = x; g.player.y = y; view.camera.snap(x, y); view.draw(); }
  return { sheet, drawn, out: [...out] };
}

describe('a map', () => {
  it('has a sheet of its own to be drawn with, and uses no other map\'s', () => {
    desk.story = freshSave().story;
    for (const [place, sheet] of [[DESTINATIONS.find((d) => d.id === 'camp')!, 'camp'], [EARLY.find((d) => d.id === 'landing')!, 'landing']] as [typeof DESTINATIONS[number], SheetName][]) for (const seed of [3, 8]) {
      const g = new Game(seed, 10, (rng: Rng) => place.make(rng)), seen = strays(g);
      expect(seen.sheet).toBe(sheet);
      expect(seen.drawn).toBeGreaterThan(500);
      expect(seen.out).toEqual([]);
    }
  });
  it('is no different at the base', () => {
    const base = new Base({ gun: 'rifle', blade: 'hatchet' }, { open() {}, leave() {}, keep() {} }, { truck: () => '', ledger: () => '', upgrades: () => 0 }), seen = strays(base.game);
    expect(seen.sheet).toBe('station');
    expect(seen.drawn).toBeGreaterThan(100);
    expect(seen.out).toEqual([]);
  });
});
