import type { Rng } from '../core/math';
import type { Block, Gate } from './world';

interface Barrier {
  /** Reads as "Clear the fallen tree". */
  name: string;
  verb?: string;
  /** Infected can't get past it either. */
  shut?: boolean;
  /** What fills the gap. The trail runs along gate.a, and the gap reaches gate.span either side. */
  build(g: Gate, rng: Rng): Block[];
}
const across = (g: Gate, o: number, along = 0) => ({ x: g.x - Math.sin(g.a) * o + Math.cos(g.a) * along, y: g.y + Math.cos(g.a) * o + Math.sin(g.a) * along });
const line = (g: Gate, kind: string, r: number, more: Partial<Block> = {}, tilt = 0, along = 0): Block => ({ kind, ...across(g, 0, along), r, hw: (g.span + 26) / Math.cos(tilt), hh: 0, a: g.a + Math.PI / 2 + tilt, ...more });
/** A row of round things close enough together that nobody fits between them. */
const row = (g: Gate, kind: string, r: number, rng: Rng, more: Partial<Block> = {}) => {
  const n = Math.ceil((g.span + 20) * 2 / (r * 1.6));
  return Array.from({ length: n + 1 }, (_, i): Block => ({ kind, ...across(g, -g.span - 20 + i * (g.span + 20) * 2 / n, rng.range(-7, 7)), r: r * rng.range(0.9, 1.1), hw: 0, hh: 0, ...more }));
};

/** Every kind of paid blockage. Map packs choose among these. */
export const BARRIERS: Record<string, Barrier> = {
  tree: { name: 'fallen tree', build: (g, rng) => [line(g, 'fallen', 17, { low: true }, rng.range(-0.3, 0.3))] },
  growth: { name: 'growth', build: (g, rng) => row(g, 'growth', 25, rng) },
  logjam: { name: 'log jam', build: (g) => [line(g, 'jam', 11, { low: true }, 0.12, -18), line(g, 'jam', 12, { low: true }, -0.1, 4), line(g, 'jam', 11, { low: true }, 0.05, 25)] },
  rockfall: { name: 'rockfall', build: (g, rng) => row(g, 'boulder', 21, rng, { low: true }) },
  washout: { verb: 'Bridge', name: 'washed-out road', build: (g, rng) => row(g, 'washout', 34, rng, { low: true }) },
  wreck: { name: 'spilled logs', build: (g, rng) => [line(g, 'jam', 14, { low: true }, rng.range(-0.3, 0.3), -14), line(g, 'jam', 13, { low: true }, rng.range(-0.25, 0.25), 18)] },
  locked: { verb: 'Break', name: 'locked gate', shut: true, build: (g) => [line(g, 'bars', 5, { low: true })] },
};
