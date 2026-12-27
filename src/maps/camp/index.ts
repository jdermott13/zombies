import type { Rng } from '../../core/math';
import { gap, smooth, wobble } from '../../map/shape';
import type { Land, MapPack } from '../../map/pack';
import * as L from './landmarks';
import { stockyard } from './stockyard';

const W = 4480, H = 3200;
const near = (rng: Rng, x: number, y: number, dx: number, dy: number) => ({ x: x + rng.range(-dx, dx), y: y + rng.range(-dy, dy) });
/** A spot beside the road part way along it, facing it from either side. */
function roadside(land: Land, rng: Rng, from: number, to: number, ry: number) {
  const { road } = land, i = Math.floor(rng.range(from, to) * (road.length - 3)) + 1, p = road[i], a = road[i - 1], b = road[i + 1], l = gap(a, b);
  const side = rng.chance(0.5) ? 1 : -1, nx = -(b.y - a.y) / l * side, ny = (b.x - a.x) / l * side, d = ry + land.roadWidth + rng.range(6, 40);
  return { x: p.x + nx * d, y: p.y + ny * d, a: Math.atan2(nx, -ny) };
}

/** The logging camp: ridge, creek, mill pond and one road out, in fog. */
export const camp: MapPack = {
  id: 'camp', name: 'Logging camp', w: W, h: H,
  start: 'bunkhouse', free: ['mess'], exit: { id: 'loading', distance: 2700 },
  land(rng) {
    const pool = { ...near(rng, 3600, 1300, 260, 230), rx: rng.range(330, 390), ry: rng.range(215, 260), a: rng.range(-0.35, 0.35) };
    const ridge = { ...near(rng, 760, 690, 220, 170), rx: rng.range(500, 600), ry: rng.range(400, 470), a: rng.range(-0.5, 0.5) };
    const grove = { ...near(rng, 2330, 560, 330, 100), a: rng.range(-0.25, 0.25) };
    const from = { x: grove.x + 640, y: grove.y + rng.range(-40, 160) };
    const run = (a: { x: number; y: number }, b: { x: number; y: number }) => {
      const mid = { x: (a.x + b.x) / 2 + rng.range(-130, 130), y: (a.y + b.y) / 2 + rng.range(-90, 90) };
      return wobble(smooth([a, mid, b], 14), 34, rng.range(280, 420), rng.range(0, 6));
    };
    const start = near(rng, 640, 2420, 220, 190), exit = { x: W + 40, y: rng.range(2400, 2780) };
    const road = smooth([start, near(rng, 1450, 2520, 130, 210), near(rng, 2400, 2480, 150, 220), near(rng, 3300, 2560, 130, 150), exit], 14);
    return {
      pools: [pool], ridges: [ridge], road, roadWidth: 66,
      streams: [{ pts: run(from, pool), r: 24 }, { pts: run(pool, { x: W + 40, y: rng.range(1600, 2000) }), r: 27 }],
      fixed: { pond: pool, oldgrowth: grove, lookout: { ...near(rng, ridge.x, ridge.y, 80, 50), a: rng.range(-0.6, 0.6) } },
    };
  },
  landmarks: {
    pond: { name: 'Mill pond', versions: L.pond, place: (l) => l.fixed.pond, fog: 1.25 },
    lookout: { name: 'Fire lookout', versions: L.lookout, place: (l) => l.fixed.lookout, fog: 0.7 },
    oldgrowth: { name: 'Old growth', versions: L.oldgrowth, place: (l) => l.fixed.oldgrowth, fog: 1.8 },
    bunkhouse: { name: 'Bunkhouse', versions: L.bunkhouse, road: 'beside', place: (l, rng, { ry }) => roadside(l, rng, 0.03, 0.08, ry) },
    loading: {
      name: 'Loading road', versions: L.loading, road: 'end', upright: true,
      place(l, rng) { const x = rng.range(3680, 3860), i = l.road.findIndex((q) => q.x > x), p = l.road[i], q = l.road[i + 4]; return { ...p, a: Math.atan2(q.y - p.y, q.x - p.x) }; },
    },
    sawmill: {
      name: 'Sawmill', versions: L.sawmill, shore: 'pond',
      // Its front stands over the water, on whichever bank has room.
      place(l, rng, { ry }) {
        const p = l.pools[0], t = rng.range(1.7, 4.4), rim = Math.hypot(Math.cos(t) * p.rx, Math.sin(t) * p.ry), d = rim + ry - 70;
        return { x: p.x + Math.cos(t) * d, y: p.y + Math.sin(t) * d, a: Math.atan2(Math.cos(t), -Math.sin(t)) + rng.range(-0.2, 0.2) };
      },
    },
    logyard: { name: 'Log yard', versions: L.logyard, road: 'beside', place: (l, rng, { ry }) => roadside(l, rng, 0.46, 0.67, ry) },
    mess: { name: 'Mess hall', versions: L.mess, road: 'beside', place: (l, rng, { ry }) => roadside(l, rng, 0.19, 0.4, ry) },
    stumpfield: { name: 'Stump field', versions: L.stumpfield, place: (_, rng) => ({ ...near(rng, 1780, 1470, 400, 320), a: rng.range(-0.6, 0.6) }) },
    kennels: {
      name: 'Kennels', versions: [...L.kennels, stockyard],
      place: (_, rng) => ({ ...(rng.chance(0.65) ? near(rng, 560, 1600, 230, 240) : near(rng, 1500, 960, 180, 160)), a: rng.range(-0.5, 0.5) }),
    },
  },
  barrier(c, rng) {
    if (c.road) return rng.chance(0.5) ? 'washout' : 'wreck';
    if (c.bridge) return 'logjam';
    if ([c.a, c.b].includes('kennels') && rng.chance(0.5)) return 'locked';
    if (c.ridge) return rng.chance(0.6) ? 'rockfall' : 'tree';
    if ([c.a, c.b].includes('oldgrowth')) return rng.chance(0.65) ? 'growth' : 'tree';
    return rng.chance(0.6) ? 'tree' : 'growth';
  },
  finds: L.finds,
};
