import type { Rng } from '../../core/math';
import { gap, smooth, wobble } from '../../map/shape';
import type { Land, MapPack } from '../../map/pack';
import { has } from '../../game/unlocks';
import * as L from './landmarks';
import { loading } from './loading';
import { stockyard } from './stockyard';

const W = 5120, H = 3660;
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
  start: 'bunkhouse', free: ['mess'], exit: { id: 'loading', distance: 3050 },
  land(rng) {
    const pool = { ...near(rng, 4110, 1490, 290, 250), rx: rng.range(330, 390), ry: rng.range(215, 260), a: rng.range(-0.35, 0.35) };
    const ridge = { ...near(rng, 860, 790, 240, 180), rx: rng.range(550, 650), ry: rng.range(430, 500), a: rng.range(-0.5, 0.5) };
    const grove = { ...near(rng, 2660, 690, 360, 110), a: rng.range(-0.25, 0.25) };
    const from = { x: grove.x + 640, y: grove.y + rng.range(-40, 160) };
    const run = (a: { x: number; y: number }, b: { x: number; y: number }) => {
      const mid = { x: (a.x + b.x) / 2 + rng.range(-130, 130), y: (a.y + b.y) / 2 + rng.range(-90, 90) };
      return wobble(smooth([a, mid, b], 14), 34, rng.range(280, 420), rng.range(0, 6));
    };
    const start = near(rng, 740, 2770, 230, 200), exit = { x: W + 40, y: rng.range(2750, 3170) };
    // It winds the way a road does when it was cut round stumps and wet ground, but runs true where the truck stands and through the gate, and leaves the map squarely.
    const lane = smooth([start, near(rng, 1660, 2880, 140, 230), near(rng, 2740, 2840, 160, 240), near(rng, 3770, 2930, 140, 160), { x: W - 170, y: exit.y }, exit], 14);
    const yard = lane.findIndex((p) => p.x > 4060), gate = lane.findIndex((p) => p.x > 4850);
    const road = [...wobble(lane.slice(0, yard), 38, rng.range(740, 980), rng.range(0, 6)), ...lane.slice(yard, gate), ...wobble(lane.slice(gate), 40, 700, rng.range(0, 6))];
    return {
      pools: [pool], ridges: [ridge], road, roadWidth: 66,
      streams: [{ pts: run(from, pool), r: 24 }, { pts: run(pool, { x: W + 40, y: rng.range(1830, 2280) }), r: 27 }],
      fixed: { pond: pool, oldgrowth: grove, lookout: { ...near(rng, ridge.x, ridge.y, 80, 50), a: rng.range(-0.6, 0.6) } },
    };
  },
  landmarks: {
    pond: { name: 'Mill pond', versions: L.pond, place: (l) => l.fixed.pond, fog: 1.25 },
    lookout: { name: 'Fire lookout', versions: L.lookout, place: (l) => l.fixed.lookout, fog: 0.7 },
    oldgrowth: { name: 'Old growth', versions: L.oldgrowth, place: (l) => l.fixed.oldgrowth, fog: 1.8 },
    bunkhouse: { name: 'Bunkhouse', versions: L.bunkhouse, road: 'beside', place: (l, rng, { ry }) => roadside(l, rng, 0.03, 0.08, ry) },
    loading: {
      name: 'Loading road', versions: loading, road: 'end', upright: true,
      place(l, rng) { const x = rng.range(4180, 4400), i = l.road.findIndex((q) => q.x > x), p = l.road[i], q = l.road[i + 4]; return { ...p, a: Math.atan2(q.y - p.y, q.x - p.x) }; },
    },
    sawmill: {
      name: 'Sawmill', versions: L.sawmill, shore: 'pond',
      // Its front stands over the water, on whichever bank has room.
      place(l, rng, { ry }) {
        const p = l.pools[0], t = rng.range(1.7, 4.4), rim = Math.hypot(Math.cos(t) * p.rx, Math.sin(t) * p.ry), d = rim + ry - 70;
        return { x: p.x + Math.cos(t) * d, y: p.y + Math.sin(t) * d, a: Math.atan2(Math.cos(t), -Math.sin(t)) + rng.range(-0.2, 0.2) };
      },
    },
    kennels: {
      name: 'Kennels', versions: [...L.kennels, stockyard],
      place: (_, rng) => ({ ...(rng.chance(0.6) ? near(rng, 800, 1860, 330, 250) : near(rng, 1800, 1130, 260, 230)), a: rng.range(-0.5, 0.5) }),
    },
    logyard: { name: 'Log yard', versions: L.logyard, road: 'beside', place: (l, rng, { ry }) => roadside(l, rng, 0.52, 0.66, ry) },
    mess: { name: 'Mess hall', versions: L.mess, road: 'beside', place: (l, rng, { ry }) => roadside(l, rng, 0.23, 0.42, ry) },
    stumpfield: { name: 'Stump field', versions: L.stumpfield, place: (_, rng) => ({ ...near(rng, 2250, 1780, 720, 430), a: rng.range(-0.6, 0.6) }) },
  },
  barrier(c, rng) {
    if (c.road) return rng.chance(0.5) ? 'washout' : 'wreck';
    if (c.bridge) return 'logjam';
    if ([c.a, c.b].includes('kennels') && rng.chance(0.5)) return 'locked';
    if (c.ridge) return rng.chance(0.6) ? 'rockfall' : 'tree';
    if ([c.a, c.b].includes('oldgrowth')) return rng.chance(0.6) ? 'growth' : 'tree';
    return rng.chance(0.6) ? 'tree' : 'growth';
  },
  finds: L.finds,
  under: () => has('tunnels') ? { id: 'tunnels', name: 'The Tunnels', hatches: ['kennels', 'lookout', 'stumpfield', 'logyard', 'sawmill'], room: 'oldgrowth', price: 750 } : undefined,
};
