import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/math';
import { Game } from '../src/game/game';
import { CROWD } from '../src/game/infected';
import { generate } from '../src/map/generate';
import type { WorldMap } from '../src/map/world';
import { camp } from '../src/maps/camp';
import { clearing } from '../src/maps/clearing';
import { reader } from './survive';

/** Everything that happens in a run, boiled down. New infected must never change a run on a map that doesn't have them. */
const run = (seed: number, round: number, map: (rng: Rng) => WorldMap) => {
  const g = new Game(seed, round, map), h = createHash('sha1');
  for (let i = 0; i < 60 * 50; i++) { g.player.hp = 5; g.update(1 / 60, reader(g)); if (i % 30 === 0) h.update(g.foes.map((f) => `${f.kind}${f.x.toFixed(2)},${f.y.toFixed(2)}`).join() + g.scrip); g.events.length = 0; }
  return h.digest('hex').slice(0, 12);
};
const PRINTS: Record<string, string> = { clearing1: '725b4f2c454d', clearing9: 'f1dc7f67efa0', clearing12: 'bccc60b584ad', camp1: '1780b3248c73', camp9: '4448b7aac025', camp12: '6846bc572d3f' };
describe('who comes', () => {
  it.each([1, 9, 12])('runs without a cast of their own never change by accident: round %i', (round) => {
    expect(run(round, round, clearing)).toBe(PRINTS[`clearing${round}`]);
    expect(run(round, round, (rng) => generate(camp, rng).map)).toBe(PRINTS[`camp${round}`]);
  }, 60000);
});
