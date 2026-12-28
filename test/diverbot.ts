import { angleTo } from '../src/core/math';
import { LASH, diver, surface, type DiverMove, type DiverSign } from '../src/game/diver';
import { Game, idle, type Commands, type Event, type Foe } from '../src/game/game';
import type { Blade, Gun } from '../src/game/gear';
import type { UpgradeId } from '../src/game/upgrades';
import { generate } from '../src/map/generate';
import { landing } from '../src/maps/landing';

export const STEP = 1 / 60;
/** The river landing, with the Diver as its boss. */
export const river = (seed: number, round = 10) => new Game(seed, round, (rng) => { const { map } = generate(landing, rng); map.cast = { crowd: map.cast?.crowd ?? ['shambler', 'runner', 'hound'], boss: 'diver' }; return map; });
/** The Diver alone on open ground, `d` away from the player, with his hose out behind him. */
export function duel(seed: number, d = 260, round = 10) {
  const g = new Game(seed, round);
  g.arena.setBlocks([]);
  g.arena.stations.length = 0;
  g.solo = true;
  g.round = round;
  surface(g);
  const f = g.foes.find((o) => o.boss)!, h = diver(f), a = seed * 1.7;
  set(g, f, d, a);
  g.events.length = 0;
  return { g, f, h };
}
/** Stands him `d` from the player in the direction `a`, facing them, the hose straight out behind. */
export function set(g: Game, f: Foe, d: number, a: number) {
  const p = g.player, x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d;
  Object.assign(f, { x, y, sx: x, sy: y, a: a + Math.PI });
  diver(f).hose.pts = Array.from({ length: 31 }, (_, i) => ({ x: x + Math.cos(a) * (30 - i) * 12, y: y + Math.sin(a) * (30 - i) * 12 }));
}
/** Which way to walk to get out of what is coming, once it has been seen for 0.2 s. Never uses the dodge. */
export function flee(g: Game, f: Foe): { x: number; y: number } | undefined {
  const h = diver(f), p = g.player, from = h.move === 'sweep' ? h.pivot(f) : f, dx = p.x - from.x, dy = p.y - from.y, d = Math.hypot(dx, dy) || 1;
  if (!((h.phase === 'tell' && h.t > 0.2) || h.phase === 'strike')) return undefined;
  if (h.move === 'breath') { const c = Math.cos(h.aim), s = Math.sin(h.aim), side = dy * c - dx * s >= 0 ? 1 : -1; return { x: -s * side, y: c * side }; }
  // In under the hose or out past the end of it, whichever is nearer.
  if (h.move === 'sweep') { const k = d < (h.under + LASH.far) / 2 ? -1 : 1; return k < 0 && d < h.under - 14 ? undefined : { x: k * dx / d, y: k * dy / d }; }
  return { x: dx / d, y: dy / d };
}
/** Blade only, no dodge: steps out of each blow, then goes in while he recovers. */
export function bladeOnly(g: Game): Commands {
  const c = idle(), p = g.player, near = g.foes.filter((o) => !o.prop).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y)), f = near.find((o) => o.boss) ?? near[0];
  c.swap = g.weapon === 'rifle';
  if (!f) return c;
  const other = near.find((o) => !o.boss && Math.hypot(o.x - p.x, o.y - p.y) < 85), aim = other ?? f, dx = aim.x - p.x, dy = aim.y - p.y, d = Math.hypot(dx, dy) || 1, ax = dx / d, ay = dy / d;
  const out = f.boss && flee(g, f), threat = near.find((o) => !o.boss && ((o.windup > 0 && o.windup < 0.45) || o.lunge > 0) && Math.hypot(o.x - p.x, o.y - p.y) < 130);
  if (out) return { ...c, ax, ay, aim: 1, mx: out.x, my: out.y, move: 1 };
  if (threat) { const l = Math.hypot(p.x - threat.x, p.y - threat.y) || 1; return { ...c, ax, ay, aim: 1, mx: (p.x - threat.x) / l, my: (p.y - threat.y) / l, move: 1 }; }
  const touch = aim.boss ? 66 : 44, h = f.boss ? diver(f) : undefined;
  // A heavy blade is only raised when there is time for it to land.
  const open = !h || (g.arsenal.bladeGear.wind ? h.phase === 'rest' || h.phase === 'reel' : h.phase !== 'tell');
  // Anyone being backed into the edge of the map goes round him to the open side.
  const e = Math.min(p.x, p.y, g.arena.w - p.x, g.arena.h - p.y), mid = Math.atan2(g.arena.h / 2 - f.y, g.arena.w / 2 - f.x), off = angleTo(Math.atan2(-dy, -dx), mid);
  if (h && !other && e < 260 && Math.abs(off) > 0.6) { const s = Math.sign(off), k = d > touch + 10 ? 0.6 : 0; return { ...c, ax, ay, aim: 1, fire: d < touch + 26 && open, mx: ay * s + ax * k, my: -ax * s + ay * k, move: 1 }; }
  return { ...c, ax, ay, aim: 1, fire: d < touch + 26 && open, mx: ax, my: ay, move: d > touch ? 1 : 0 };
}
/** The gun while it lasts and the blade after, reading the same warnings. */
export function both(g: Game): Commands {
  const c = bladeOnly(g), p = g.player, f = g.foes.find((o) => o.boss), d = f ? Math.hypot(f.x - p.x, f.y - p.y) : 999;
  if (g.arsenal.ammo > 0 && f) return { ...c, swap: g.weapon !== 'rifle', fire: d < 420, ax: (f.x - p.x) / d, ay: (f.y - p.y) / d, ...(flee(g, f) ? {} : { mx: -(f.x - p.x) / d, my: -(f.y - p.y) / d, move: d < 230 ? 1 : 0 }) };
  return { ...c, swap: g.weapon === 'rifle' };
}
/** Fights to the end, and says how long it took and what it cost. */
export function fight(seed: number, player: (g: Game) => Commands, owned: UpgradeId[] = [], { crowd = false, limit = 400, round = 10, kit = undefined as { gun: Gun; blade: Blade } | undefined } = {}) {
  let g: Game, f: Foe;
  if (crowd) { g = river(seed, round); while (!g.foes.some((o) => o.boss)) g.update(STEP, idle()); f = g.foes.find((o) => o.boss)!; } else ({ g, f } = duel(seed, 260, round));
  if (kit) g.arsenal.equip(kit);
  for (const id of owned) g.arsenal.add(id);
  const log: Event[] = [];
  let i = 0;
  for (; i < limit * 60 && f.hp > 0; i++) { g.player.hp = 5; g.update(STEP, player(g)); log.push(...g.events.splice(0)); }
  return { g, f, log, time: i / 60, dead: f.hp <= 0, hits: log.filter((e) => e.t === 'hurt').length };
}
export const signs = (log: Event[], what: DiverSign) => log.flatMap((e): DiverMove[] => e.t === 'diver' && e.what === what ? [e.move] : []);
