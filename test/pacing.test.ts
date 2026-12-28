import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/math';
import { Game, idle } from '../src/game/game';
import type { Kind } from '../src/game/infected';
import { generate } from '../src/map/generate';
import { camp } from '../src/maps/camp';
import { landing } from '../src/maps/landing';

const STEP = 1 / 60;
const MAPS = { clearing: undefined, camp: (rng: Rng) => generate(camp, rng).map, landing: (rng: Rng) => generate(landing, rng).map };
const begin = (seed: number, round: number, map?: (rng: Rng) => ReturnType<typeof generate>['map']) => { const g = new Game(seed, round, map); while (g.round < round || !g.foes.length) g.update(STEP, idle()); return g; };
const from = (g: Game, f: { x: number; y: number }) => Math.atan2(f.y - g.player.y, f.x - g.player.x);

describe('how a round arrives', () => {
  it.each(Object.entries(MAPS))('%s: nobody is left out, and they keep coming however many are close', (_, map) => {
    const g = begin(3, 4, map);
    let least = g.toSpawn;
    for (let i = 0; i < 60 * 120 && g.toSpawn; i++) { g.player.hp = 5; g.update(STEP, idle()); expect(g.toSpawn).toBeLessThanOrEqual(least); least = g.toSpawn; }
    expect(g.toSpawn).toBe(0);
    expect(g.foes.length).toBeGreaterThanOrEqual(Game.size(4));
  }, 60000);
  it('the rest hold back while the player has his hands full, but not when something else sends them', () => {
    const sent = (away: number, siege: boolean) => {
      let n = 0;
      for (const seed of [1, 2, 3, 4, 5, 6]) {
        const g = begin(seed, 4), p = g.player, stock = Array.from({ length: Game.handful(4) }, () => ({ ...g.foes[0], x: p.x + away, y: p.y, stagger: 99 }));
        g.siege = siege;
        g.toSpawn = 100;
        for (let i = 0; i < 60 * 20; i++) { p.hp = 5; p.safe = 9; g.foes = stock.map((f) => ({ ...f })); g.update(STEP, idle()); }
        n += 100 - g.toSpawn;
      }
      return n;
    };
    const free = sent(600, false), full = sent(100, false);
    expect(full).toBeGreaterThan(0);
    expect(full).toBeLessThan(free * 0.6);
    expect(sent(100, true)).toBeGreaterThan(free);
  });
  it('quick ones on their way together mostly come from one side', () => {
    const wide = (kind: Kind) => {
      let n = 0;
      for (let seed = 1; seed <= 60; seed++) {
        const g = begin(seed, 5);
        g.foes = [];
        g.spawn('runner'); g.spawn(kind);
        const [a, b] = g.foes.map((f) => from(g, f));
        if (Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) > 1.2) n++;
      }
      return n;
    };
    expect(wide('hound')).toBeLessThan(wide('shambler') * 0.5);
  });
});
