import type { Rng } from '../../core/math';
import { gap, nearest, smooth, wobble } from '../../map/shape';
import type { Pt } from '../../map/world';
import type { Land, MapPack } from '../../map/pack';
import * as L from './landmarks';
import { dressed } from './dressing';

const W = 5600, H = 4080;
/** Half the river's width. Its middle runs close to the bottom edge, so only the near half is ever seen. */
const RIVER = 420;
/** How far the levee road keeps from the edge of the river. */
const BANK = 470;
const near = (rng: Rng, x: number, y: number, dx: number, dy: number) => ({ x: x + rng.range(-dx, dx), y: y + rng.range(-dy, dy) });
/** A spot beside the levee, on its land side or its river side, facing it. */
function beside(land: Land, rng: Rng, from: number, to: number, ry: number, side: 'land' | 'river', out = 0) {
  const { road } = land, i = Math.floor(rng.range(from, to) * (road.length - 3)) + 1, p = road[i], a = road[i - 1], b = road[i + 1], l = gap(a, b), way = side === 'river' ? 1 : -1;
  const nx = -(b.y - a.y) / l * way, ny = (b.x - a.x) / l * way, d = ry + land.roadWidth + rng.range(4, 26) + out;
  return { x: p.x + nx * d, y: p.y + ny * d, a: Math.atan2(nx, -ny) };
}

/** The river landing: a wide river along one side, a levee road beside it, a backwater and its lock, and one hill. */
export const landing: MapPack = {
  id: 'landing', name: 'River landing', w: W, h: H,
  start: 'barge', free: ['street'], exit: { id: 'dock', distance: 2700 }, weather: 'storm', art: 'landing', planks: 'pier',
  land(rng) {
    const shore = H - 60 - RIVER, phase = rng.range(0, 6), wave = rng.range(1500, 2300);
    const river = wobble(smooth([{ x: -60, y: H - 60 }, { x: W * 0.35, y: H - 60 + rng.range(-40, 40) }, { x: W * 0.7, y: H - 60 + rng.range(-40, 40) }, { x: W + 60, y: H - 60 }], 14), 46, wave, phase);
    const bank = (x: number) => river[nearest(river, { x, y: H }).i].y - RIVER;
    const pool = { ...near(rng, 3860, 960, 240, 110), rx: rng.range(330, 380), ry: rng.range(215, 250), a: rng.range(-0.3, 0.3) };
    const mouth = { x: 4290 + rng.range(-120, 120), y: H - 120 };
    const hill = { ...near(rng, 900, 830, 230, 150), rx: rng.range(560, 640), ry: rng.range(430, 490), a: rng.range(-0.4, 0.4) };
    const run = (pts: { x: number; y: number }[]) => wobble(smooth(pts, 14), 30, rng.range(320, 460), rng.range(0, 6));
    const down = run([pool, { x: (pool.x + mouth.x) / 2 + rng.range(-110, 110), y: (pool.y + mouth.y) / 2 }, mouth]);
    const at = down[Math.floor(down.length * rng.range(0.3, 0.35))], on = down[Math.floor(down.length * 0.35) + 6];
    const levee: { x: number; y: number }[] = [];
    for (let k = 0; k <= 7; k++) { const x = 580 + (W - 580 - 880) * k / 7; levee.push({ x, y: Math.min(shore, bank(x)) - BANK + rng.range(-70, 40) }); }
    const last = levee[levee.length - 1];
    levee.push({ x: last.x + 190, y: bank(last.x + 190) - 90 });
    return {
      pools: [pool], ridges: [hill], road: wobble(smooth(levee, 14), 30, rng.range(760, 980), rng.range(0, 6)), roadWidth: 64,
      streams: [{ pts: river, r: RIVER }, { pts: run([{ x: pool.x + rng.range(120, 420), y: -40 }, { x: pool.x + rng.range(-60, 200), y: pool.y * 0.5 }, pool]), r: 25 }, { pts: down, r: 34 }],
      fixed: { boom: pool, chapel: { ...near(rng, hill.x, hill.y, 70, 45), a: rng.range(-0.4, 0.4) }, lock: { x: at.x, y: at.y, a: Math.atan2(on.y - at.y, on.x - at.x) - Math.PI / 2 } },
    };
  },
  landmarks: {
    boom: { name: 'Log boom', versions: dressed('boom', L.boom), place: (l) => l.fixed.boom },
    chapel: { name: 'Hill chapel', versions: dressed('chapel', L.chapel), place: (l) => l.fixed.chapel, fog: 0.7 },
    lock: { name: 'Lock house', versions: dressed('lock', L.lock), place: (l) => l.fixed.lock },
    drying: { name: 'Drying yard', versions: dressed('drying', L.drying), place: (_, rng) => ({ ...near(rng, 2330, 1500, 330, 330), a: rng.range(-0.6, 0.6) }) },
    barge: { name: 'Stranded barge', versions: dressed('barge', L.barge), road: 'beside', // As far out as the edge of the map leaves room for.
      place: (l, rng, { ry }) => { const p = beside(l, rng, 0.04, 0.08, ry, 'river', 70); return { ...p, y: Math.min(p.y, H - 140 - ry) }; } },
    dock: { name: 'Cargo dock', versions: dressed('dock', L.dock), road: 'end', upright: true, place: (l) => { const p = l.road[l.road.length - 1]; return { ...p, a: Math.PI }; } },
    warehouse: { name: 'Warehouse', versions: dressed('warehouse', L.warehouse), road: 'beside', place: (l, rng, { ry }) => beside(l, rng, 0.59, 0.67, ry, 'land') },
    boatyard: { name: 'Boatyard', versions: dressed('boatyard', L.boatyard), road: 'beside', place: (l, rng, { ry }) => beside(l, rng, 0.42, 0.48, ry, 'river', rng.range(0, 130)) },
    street: { name: 'Drowned street', versions: dressed('street', L.street), road: 'beside', place: (l, rng, { ry }) => beside(l, rng, 0.23, 0.29, ry, 'land') },
  },
  barrier(c, rng) {
    if (c.road) return rng.chance(0.5) ? 'washout' : 'wreck';
    if (c.bridge) return 'logjam';
    if (c.ridge) return rng.chance(0.6) ? 'rockfall' : 'tree';
    return rng.chance(0.5) ? 'tree' : rng.chance(0.5) ? 'growth' : 'locked';
  },
  finds: L.finds,
  cast: { crowd: ['shambler', 'runner', 'listener', 'drowned', 'heron', 'hooker', 'rat', 'bloat'], boss: 'diver' },
  low: ({ river, place, noise }) => place === 'barge' || place === 'dock' ? river < 60 : place === 'street' || place === 'warehouse' || (place !== 'chapel' && river < 210 + noise * 150),
  // The street never quite drains.
  pools: ({ place, noise }) => place === 'street' ? Math.min(0.42, Math.max(0, (noise - 0.4) * 3.4)) : 0,
  // One string of logs runs along the river from deck to deck, past whatever has been blocked on land.
  rafts(land, sites) {
    const at = (id: string, x: number, y: number) => { const s = sites.find((q) => q.id === id)!, c = Math.cos(s.a), n = Math.sin(s.a), m = s.flip ? -1 : 1; return { x: s.x + x * m * c - y * n, y: s.y + x * m * n + y * c }; };
    const river = land.streams[0], line = (a: Pt, b: Pt) => {
      const mid = [0.3, 0.7].map((t) => { const x = a.x + (b.x - a.x) * t; return { x, y: river.pts[nearest(river.pts, { x, y: H }).i].y - river.r + 55 }; });
      return smooth([a, ...mid, b], 14);
    };
    const yard = [-290, 290].map((x) => at('boatyard', x, -190)).sort((a, b) => a.x - b.x), dock = [-335, 335].map((x) => at('dock', x, -110)).sort((a, b) => a.x - b.x)[0];
    // It leaves the barge square, through the gap in its side nearest the way it goes.
    const [deck, off, past] = [[186, 480], [-305, -560]].map(([x, end]) => [at('barge', x, -118), at('barge', x, -212), at('barge', end, -196)]).sort((a, b) => b[0].x - a[0].x)[0];
    return [[...smooth([deck, off, past], 14).slice(0, -1), ...line(past, yard[0])], line(yard[1], dock)];
  },
};
