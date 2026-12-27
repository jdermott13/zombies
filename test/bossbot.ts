import { arrive, bear, type Move } from '../src/game/boss';
import { Game, idle, type Commands, type Event, type Foe } from '../src/game/game';
import type { UpgradeId } from '../src/game/upgrades';

export const STEP = 1 / 60;
/** The boss alone on open ground, `d` away from the player. */
export function duel(seed: number, d = 260, round = 10) {
  const g = new Game(seed, round);
  g.arena.setBlocks([]);
  g.arena.stations.length = 0;
  g.solo = true;
  g.round = round;
  arrive(g);
  const f = g.foes[0], a = seed * 1.7;
  Object.assign(f, { x: g.player.x + Math.cos(a) * d, y: g.player.y + Math.sin(a) * d, a: a + Math.PI });
  g.events.length = 0;
  return { g, f, h: bear(f)! };
}
/** Which way to walk to get out of what is coming, once it has been seen for 0.2 s. Never uses the dodge. */
export function flee(g: Game, f: Foe): { x: number; y: number } | undefined {
  const h = bear(f), p = g.player, dx = p.x - f.x, dy = p.y - f.y, d = Math.hypot(dx, dy) || 1;
  if (!((h.phase === 'tell' && h.t > 0.2) || h.phase === 'strike')) return undefined;
  if (h.move === 'pike' || h.move === 'charge') {
    // Across the line, to whichever side is nearer.
    const from = h.move === 'pike' ? h.hand(f) : f, c = Math.cos(h.aim), s = Math.sin(h.aim), side = (p.y - from.y) * c - (p.x - from.x) * s >= 0 ? 1 : -1;
    return { x: -s * side, y: c * side };
  }
  return { x: dx / d, y: dy / d };
}
/** Hatchet only, no dodge: steps out of each blow, then goes in while the bear recovers. */
export function bladeOnly(g: Game): Commands {
  const c = idle(), p = g.player, near = [...g.foes].sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y)), f = near.find((o) => o.boss) ?? near[0];
  c.swap = g.weapon === 'rifle';
  if (!f) return c;
  const other = near.find((o) => !o.boss && Math.hypot(o.x - p.x, o.y - p.y) < 85), aim = other ?? f, dx = aim.x - p.x, dy = aim.y - p.y, d = Math.hypot(dx, dy) || 1, ax = dx / d, ay = dy / d;
  const out = f.boss && flee(g, f), threat = g.foes.find((o) => !o.boss && ((o.windup > 0 && o.windup < 0.45) || o.lunge > 0) && Math.hypot(o.x - p.x, o.y - p.y) < 130);
  if (out) return { ...c, ax, ay, aim: 1, mx: out.x, my: out.y, move: 1 };
  if (threat) { const l = Math.hypot(p.x - threat.x, p.y - threat.y) || 1; return { ...c, ax, ay, aim: 1, mx: (p.x - threat.x) / l, my: (p.y - threat.y) / l, move: 1 }; }
  const touch = aim.boss ? 62 : 44, held = g.arsenal.bladeGear;
  // A heavy blade is only raised when there is time for it to land.
  const open = !f.boss || (held.wind ? bear(f).phase === 'rest' || bear(f).phase === 'reel' || (bear(f).phase === 'walk' && bear(f).cool > 0.3) : bear(f).phase !== 'tell');
  return { ...c, ax, ay, aim: 1, fire: d < touch + 26 && open, mx: ax, my: ay, move: d > touch ? 1 : 0 };
}
/** Rifle while it lasts and the hatchet after, reading the same warnings. */
export function both(g: Game): Commands {
  const c = bladeOnly(g), p = g.player, f = g.foes.find((o) => o.boss), d = f ? Math.hypot(f.x - p.x, f.y - p.y) : 999;
  if (g.arsenal.ammo > 0 && f) return { ...c, swap: g.weapon !== 'rifle', fire: d < 420, ax: (f.x - p.x) / d, ay: (f.y - p.y) / d, ...(flee(g, f) ? {} : { mx: -(f.x - p.x) / d, my: -(f.y - p.y) / d, move: d < 230 ? 1 : 0 }) };
  return { ...c, swap: g.weapon === 'rifle' };
}
/** Fights to the end, and says how long it took and what it cost. */
export function fight(seed: number, player: (g: Game) => Commands, owned: UpgradeId[] = [], { crowd = false, limit = 400, round = 10 } = {}) {
  let g: Game, f: Foe;
  if (crowd) { g = new Game(seed, round); while (!g.foes.some((o) => o.boss)) g.update(STEP, idle()); f = g.foes.find((o) => o.boss)!; } else ({ g, f } = duel(seed, 260, round));
  for (const id of owned) g.arsenal.add(id);
  const log: Event[] = [];
  let i = 0;
  for (; i < limit * 60 && f.hp > 0; i++) { g.player.hp = 5; g.update(STEP, player(g)); log.push(...g.events.splice(0)); }
  return { g, f, log, time: i / 60, dead: f.hp <= 0, hits: log.filter((e) => e.t === 'hurt').length };
}
export const tells = (log: Event[], what: string) => log.flatMap((e): Move[] => e.t === 'haul' && e.what === what ? [e.move] : []);

/** Damage a build does in a few seconds to a boss that only stands there, using one weapon throughout. */
export function pummel(weapon: 'rifle' | 'hatchet', owned: UpgradeId[], seconds = 9) {
  let dealt = 0, torn = 0;
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const { g, f, h } = duel(seed, 60), p = g.player, a = seed * 1.05;
    for (const id of owned) g.arsenal.add(id);
    g.weapon = weapon;
    for (let i = 0; i < seconds * 60; i++) {
      Object.assign(p, { x: 800, y: 500, hp: 5 });
      Object.assign(f, { x: 800 + 60, y: 500, a, hp: h.max, vx: 0, vy: 0 });
      Object.assign(h, { phase: 'rest', move: 'maul', t: 0 });
      // Barbs only pay when they are torn out.
      const swap = i % 120 === 118 || i % 120 === 119;
      if (g.arsenal.ammo < 8) g.arsenal.ammo = 8;
      g.update(STEP, { ...idle(), ax: 1, aim: 1, fire: !swap, swap });
      dealt += h.max - f.hp;
      torn += tells(g.events.splice(0), 'torn').length;
    }
  }
  return { dealt: dealt / 6, torn };
}
