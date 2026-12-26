import type { Rng } from '../core/math';
import { Plan } from '../map/plan';
import type { WorldMap } from '../map/world';

/** One bunkhouse on open ground, for judging the finished art up close. */
export function sample(rng: Rng): WorldMap {
  const w = 1700, h = 1100, p = new Plan(rng), LOW = { low: true };
  p.room(0, 0, 500, 270, [['s', 130, 84], ['e', -10, 80]]);
  for (const [x, a] of [[-208, 0], [-140, Math.PI], [-72, 0], [70, 0], [138, Math.PI]]) p.box('bunk', x, -112, 27, 14, a, LOW);
  for (const [x, a] of [[-208, 0], [-60, Math.PI]]) p.box('bunk', x, 112, 27, 14, a, LOW);
  p.round('stove', -25, -10, 15).box('table', 128, 22, 31, 14, 0.12, LOW).box('chest', -132, 116, 18, 11, 0, LOW);
  p.lamp(-25, -10, 190, [1.2, 0.45, 0.15]).lamp(134, 20, 270, [1.0, 0.64, 0.3]);
  p.dress('rug', -62, 8, 58, 0.06).dress('litter', 62, 62, 25, 0.5).dress('shoes', -168, -78, 12, 1.2).dress('broken', 196, 86, 37, 0)
    .dress('stain', 40, -58, 27, 2).dress('smear', 86, -30, 40, 0.7).dress('smear', 128, 96, 38, 1.5).dress('stain', -166, 52, 20, 0.4).dress('lantern', 134, 20, 7, 0.6);
  const at = p.placed(w / 2, h / 2, 0, false);
  return { w, h, start: { x: w / 2 + 10, y: h / 2 + 62 }, blocks: at.blocks, stations: [], gates: [], decor: at.decor, paint: at.paint, lamps: at.lamps, places: [{ id: 'sample', name: 'Bunkhouse', x: w / 2, y: h / 2, rx: 250, ry: 135, fog: 0.55 }] };
}
