import { createHash } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { Rng } from '../src/core/math';
import { grant } from '../src/game/unlocks';
import { generate } from '../src/map/generate';
import type { WorldMap } from '../src/map/world';
import { camp } from '../src/maps/camp';
import { station } from '../src/maps/station';

/**
 * Shared map code changes with every new map, and none of that may move a single tree on the maps already finished.
 * If one is meant to change, put the new print here.
 */
const PRINTS: Record<string, string> = {
  camp1: '05423dc9013da69c', camp2: 'dfb0566649dd9c69', camp3: '3b6a7582b3cc372b', camp4: '991eff02880ae863',
  tunnels1: '8d5fd2a92a554c9f', tunnels2: '612f1763f35d555c', base: '415d7707ef9b9869',
};
const print = (map: WorldMap) => {
  const h = createHash('sha1'), t = map.terrain;
  h.update(JSON.stringify([map.w, map.h, map.start, map.stations, map.places, map.lamps, map.road, map.below, map.blocks.map(({ gate, spin, ...b }) => [b, gate?.x, gate?.y]), map.gates.map(({ blocks, ...g }) => g), map.decor, map.paint], (k, v) => k === 'roof' ? undefined : typeof v === 'number' ? Math.round(v * 1000) / 1000 : v));
  if (t) for (const f of [t.walk, t.hard, t.wet, t.pixels, t.tracks]) h.update(new Uint8Array(f.buffer, f.byteOffset, f.byteLength));
  return h.digest('hex').slice(0, 16);
};
afterAll(() => grant());
describe('finished maps never change by accident', () => {
  it.each([1, 2, 3, 4])('the camp, seed %i', (seed) => { grant(); expect(print(generate(camp, new Rng(seed)).map)).toBe(PRINTS[`camp${seed}`]); }, 20000);
  it.each([1, 2])('the camp with the Tunnels under it, seed %i', (seed) => { grant('tunnels'); expect(print(generate(camp, new Rng(seed)).map)).toBe(PRINTS[`tunnels${seed}`]); }, 20000);
  it('the base', () => { expect(print(station())).toBe(PRINTS.base); });
});
