import { expect } from 'vitest';
import { FIELD, blockDistance, type WorldMap } from '../src/map/world';

/** Nothing on the ground stops the player without being seen, wherever they can get to. */
export function plain(map: WorldMap) {
  const t = map.terrain!, { cols } = t, at = (i: number) => ({ x: (i % cols + 0.5) * FIELD, y: (Math.floor(i / cols) + 0.5) * FIELD });
  const near = (o: { x: number; y: number }, p: { x: number; y: number }, d: number) => Math.abs(o.x - p.x) < d && Math.abs(o.y - p.y) < d;
  // Everywhere the player can get to once every blockage is cleared.
  const stood = new Uint8Array(t.walk.length), queue = [Math.floor(map.start.y / FIELD) * cols + Math.floor(map.start.x / FIELD)], solid = map.blocks.filter((b) => !b.gate);
  stood[queue[0]] = 1;
  for (const c of queue) for (const o of [c - 1, c + 1, c - cols, c + cols]) {
    if (stood[o] || t.walk[o] < 12 || solid.some((b) => near(b, at(o), 210) && blockDistance(b, at(o).x, at(o).y) < 12)) continue;
    stood[o] = 1; queue.push(o);
  }
  const clues = map.decor.filter((d) => ['bush', 'bank', 'crag'].includes(d.kind)), missing: string[] = [];
  for (let i = 0; i < t.walk.length; i++) if (t.walk[i] < -4 && t.walk[i] > -14) {
    let reached = false;
    for (let j = -3; j <= 3; j++) for (let k = -3; k <= 3; k++) reached ||= stood[i + j * cols + k] === 1;
    if (!reached) continue;
    const [, water, growth, rock] = [0, 1, 2, 3].map((k) => t.pixels[i * 4 + k] / 255), p = at(i);
    if (growth < 0.53 && water < 0.6 && rock < 0.6 && !clues.some((d) => near(d, p, 26)) && !map.blocks.some((b) => near(b, p, 210) && blockDistance(b, p.x, p.y) < 16)) missing.push(`${p.x},${p.y}`);
  }
  expect(missing).toEqual([]);
  // Growth that stops you always has a tree standing in it close by, so it never passes for open ground.
  const bald: string[] = [], trees = map.blocks.filter((b) => b.kind === 'tree');
  for (let i = 0; i < t.walk.length; i++) if (t.walk[i] < -28 && t.walk[i] > -40 && t.hard[i] >= 24) {
    const p = at(i), r = t.pixels[i * 4 + 2] / 255;
    if (r < 0.5 || map.road!.some((o) => near(o, p, 110)) || p.x < 60 || p.y < 60 || p.x > map.w - 60 || p.y > map.h - 60) continue;
    if (!trees.some((b) => Math.hypot(b.x - p.x, b.y - p.y) < 105)) bald.push(`${p.x},${p.y}`);
  }
  expect(bald).toEqual([]);
  // No scraps of closed ground too small to read as a thicket.
  const seen = new Uint8Array(t.walk.length);
  for (let s = 0; s < seen.length; s++) if (t.walk[s] < 0 && !seen[s]) {
    const cells = [s];
    seen[s] = 1;
    for (const c of cells) for (const o of [c - 1, c + 1, c - cols, c + cols]) if (o >= 0 && o < seen.length && !seen[o] && t.walk[o] < 0) { seen[o] = 1; cells.push(o); }
    if (cells.every((c) => t.hard[c] > 0)) expect(cells.length, `scrap at ${at(s).x},${at(s).y}`).toBeGreaterThan(160);
  }
}
