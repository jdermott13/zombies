import type { Rng } from '../core/math';
import { TAU } from '../core/math';
import { FIELD, type Block, type Pt } from '../map/world';
import { APART, desk, turned, type Clues, type Find, type Spot, type Story } from './clues';
import type { Game } from './game';

export const BILLS = ['bill0', 'bill1', 'bill2'] as const;
/** How far a thing against a wall lies from it. */
const FOOT = 30;

/** Which edge of the map the river runs along, and which way out over it is: down is 1. */
export function river({ arena: { map } }: Game) {
  const t = map.terrain!, h = map.over?.y ?? map.h, wet = (y: number) => { let n = 0; for (let i = 0; i < t.cols; i += 8) n += Number(t.pixels[(Math.floor(y / FIELD) * t.cols + i) * 4 + 1] > 200); return n; };
  return wet(h - 25) > wet(25) ? { y: h, out: 1 } : { y: 0, out: -1 };
}
/** Moves something heard now and then to the far side of the river. Nothing comes across from there, and away from the water it can't be heard. */
export function bankside(g: Game, f: { x: number; y: number; vy: number }, to?: Pt) {
  const p = g.ground(g.player), { y, out } = river(g), far = y + out * 90, off = Math.abs(far - p.y);
  if (off > 860) return false;
  const reach = Math.sqrt(Math.max(0, 880 ** 2 - off ** 2)) * 0.8;
  f.y = far; f.vy = 0;
  f.x = to ? p.x + Math.max(-reach, Math.min(reach, to.x - p.x)) : p.x + (Math.random() * 2 - 1) * reach;
  return true;
}

/** Small things about the landing. */
export function ashore(c: Clues, rng: Rng, story: Story) {
  if (story.last) c.lie(story.last);
  numbers(c); shelves(c, rng); hill(c, rng);
  bills(c, rng, story.found);
  lying(c, rng, 'slip', 'docket', ['dock', 'lock'], 14, 1.1);
  lying(c, rng, 'paper1', 'chart', ['street', 'boatyard'], 18, 0.8);
}
function numbers(c: Clues) {
  const home = c.site('barge'), bunks = home ? c.within(home, 'bunk') : [];
  if (!bunks.length) return;
  const a = bunks[0].a ?? 0, along = (b: Pt) => b.x * Math.cos(a) + b.y * Math.sin(a);
  [...bunks].sort((p, q) => along(p) - along(q)).slice(0, 7).forEach((b, i) => c.things.push({ art: `plate${i}` as 'plate0', ...turned(b.x, b.y, b.a ?? 0, b.hw - 7, 0), a: (b.a ?? 0) + (Math.cos(b.a ?? 0) < 0 ? Math.PI : 0), z: 21, sx: 0.95 }));
}
/** Room to stand along one side of a block. */
function beside(c: Clues, b: Block, r: number, off = FOOT) {
  const a = b.a ?? 0, wide = b.hw >= b.hh, l = wide ? b.hw : b.hh;
  for (const u of [0, -0.4, 0.4, -0.75, 0.75]) for (const s of [1, -1]) {
    const across = s * ((wide ? b.hh : b.hw) + b.r + off), at = turned(b.x, b.y, a, wide ? u * l : across, wide ? across : u * l);
    if (c.free(at, r)) return { at, u: u * l, side: s };
  }
}
function shelves(c: Clues, rng: Rng) {
  const s = c.site('warehouse'), all = s ? c.within(s, 'planks') : [];
  let looked = false;
  for (const b of all.map((q) => ({ q, k: rng.next() })).sort((p, q) => p.k - q.k).map((p) => p.q)) {
    const a = b.a ?? 0, wide = b.hw >= b.hh, l = Math.max(b.hw, b.hh), w = Math.min(b.hw, b.hh), n = Math.max(1, Math.round(l / 36)), turn = wide ? a : a + Math.PI / 2, spot = looked ? undefined : beside(c, b, 13);
    for (let i = 0; i < n; i++) for (const side of [-1, 1]) {
      const at = turned(b.x, b.y, turn, (i * 2 + 1 - n) * l / n, side * w / 2);
      c.things.push({ art: (['row0', 'row1'] as const)[Math.floor(rng.next() * 2)], ...at, a: turn + (side < 0 ? Math.PI : 0), z: 27, sx: l / n / 36, sy: w / 24 });
    }
    if (!spot) continue;
    looked = true;
    c.things.push({ art: 'slip', x: b.x, y: b.y, a: turn + 0.3, z: 36, sx: 0.5, look: 'pairs', at: spot.at });
  }
}
function hill(c: Clues, rng: Rng) {
  const s = c.site('chapel');
  if (!s) return;
  const old = c.within(s, 'stone').filter((b) => b.low && b.hw < 20).map((b) => ({ b, k: rng.next() })).sort((p, q) => p.k - q.k).map((p) => p.b);
  old.slice(0, Math.ceil(old.length * 0.75)).forEach((b, i) => {
    // No wider than what was there, so every way past stays the same.
    b.kind = 'upright'; b.look = undefined;
    const up = (b.a ?? 0) - Math.PI / 2, a = Math.sin(up) < 0 ? up : up + Math.PI;
    if (i < 2) c.things.push({ art: 'mound', ...turned(b.x, b.y, a, -26, 0), a, z: 0.2, sx: 0.8 });
    c.things.push({ art: 'cross', x: b.x, y: b.y, a, z: 6, sx: 1 });
  });
  // The tables first: this has only them to choose from, and the heap keeps clear of it.
  for (const t of c.within(s, 'table').map((b) => ({ b, k: rng.next() })).sort((p, q) => p.k - q.k).map((p) => p.b)) {
    const spot = beside(c, t, 13, 20);
    if (!spot) continue;
    // Offered from all round the table, or only from its clear side when another find lies near.
    const near = c.things.some((q) => q.look && Math.hypot((q.at ?? q).x - t.x, (q.at ?? q).y - t.y) < APART);
    c.things.push({ art: 'linen', x: t.x, y: t.y, a: (t.a ?? 0) + Math.PI / 2 + rng.range(-0.2, 0.2), z: 18, sx: 0.8, look: 'cloth', at: near ? spot.at : undefined });
    break;
  }
  const walls = c.within(s, 'wall').filter((b) => b.hw > 30).map((b) => ({ b, k: rng.next() })).sort((p, q) => p.k - q.k).map((p) => p.b), by = (r: number) => { for (const b of walls) { const spot = beside(c, b, r); if (spot) return { ...spot.at, a: (b.a ?? 0) + rng.range(-0.3, 0.3) }; } };
  const heap = by(22) ?? by(15) ?? (() => { const at = c.spot(rng, ['chapel'], (x, y) => c.free({ x, y }, 20)); return at && { ...at, a: rng.range(0, TAU) }; })();
  if (heap) c.things.push({ art: 'stack', ...heap, z: 0.5, sx: 0.95, look: 'marks' });
}
function bills(c: Clues, rng: Rng, found: readonly Find[]) {
  const order = BILLS.map((id) => ({ id, k: rng.next() + (found.includes(id) ? 1 : 0) })).sort((p, q) => p.k - q.k), where = ['barge', 'dock', 'boatyard', 'lock', 'street', 'drying'];
  for (const { id } of order.slice(0, 2)) for (let set = false; !set && where.length;) {
    const [here] = where.splice(Math.floor(rng.next() * where.length), 1);
    set = lying(c, rng, 'sheet', id, [here], 18, 0.85);
  }
}
function lying(c: Clues, rng: Rng, art: 'sheet' | 'slip' | 'paper1', look: Find, ids: readonly string[], r: number, sx: number) {
  const at: Spot | undefined = c.spot(rng, ids, (x, y) => c.free({ x, y }, r));
  if (at) c.things.push({ art, ...at, a: rng.range(0, TAU), z: 0.5, sx, look });
  return !!at;
}
/** Whether every one of them has been looked at. */
export const counted = () => BILLS.every((id) => desk.known().includes(id));
