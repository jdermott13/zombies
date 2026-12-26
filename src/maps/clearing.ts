import { Rng, TAU } from '../core/math';
import type { Block, Station, WorldMap } from '../map/world';

/** A bare clearing with a few trees and log piles. The combat tests run here, where nothing else gets in the way. */
export function clearing(rng: Rng): WorldMap {
  const w = 1600, h = 1000, stations: Station[] = [], blocks: Block[] = [], first = rng.range(0, TAU);
  (['bench', 'grindstone', 'aid'] as const).forEach((id, i) => {
    const a = first + i * TAU / 3 + rng.range(-0.3, 0.3), d = rng.range(200, 290), x = w / 2 + Math.cos(a) * d, y = h / 2 + Math.sin(a) * d;
    stations.push({ id, x, y });
    blocks.push({ kind: id, x, y, r: 0, hw: id === 'bench' ? 34 : 18, hh: id === 'grindstone' ? 18 : 13 });
  });
  for (let tries = 0; blocks.length < 33 && tries < 3000; tries++) {
    const tree = blocks.length > 10, r = tree ? rng.range(14, 24) : 0;
    const hw = tree ? 0 : rng.range(45, 85), hh = tree ? 0 : 16, bw = hw + r, bh = hh + r;
    const x = rng.range(70, w - 70), y = rng.range(70, h - 70);
    const room = Math.hypot(x - w / 2, y - h / 2) > 140 + bw
      && blocks.every((b) => Math.abs(x - b.x) > bw + b.hw + b.r + 44 || Math.abs(y - b.y) > bh + b.hh + b.r + 44);
    if (room) blocks.push({ kind: tree ? 'tree' : 'logs', x, y, r, hw, hh });
  }
  return { w, h, start: { x: w / 2, y: h / 2 }, blocks, stations, gates: [], decor: [], paint: [], lamps: [], places: [] };
}
