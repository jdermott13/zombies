import { Arsenal } from '../src/game/arsenal';
import { Game, MAX_HP, idle } from '../src/game/game';
import { CROWD } from '../src/game/infected';
import type { UpgradeId } from '../src/game/upgrades';

const STEP = 1 / 60;
const KINDS = CROWD;

/** Fires a build into the same crowd every time: rifle, swap, hatchet, swap. Reports what it did, in enough detail to compare. */
export function range(owned: UpgradeId[], seed = 11, mortal = true, seconds = Arsenal.first.blade === 'hatchet' ? 4 : 24) {
  const g = new Game(seed);
  while (!g.foes.length) g.update(STEP, idle());
  const base = g.foes[0], p = g.player;
  g.toSpawn = 0;
  g.arena.setBlocks([{ kind: 'logs', x: p.x + 190, y: p.y, r: 0, hw: 10, hh: 150 }, { kind: 'logs', x: p.x + 60, y: p.y - 120, r: 0, hw: 120, hh: 10 }]);
  for (const id of owned) g.arsenal.add(id);
  // A few close, a few behind, some about to die, some too tough to.
  const spots = [[36, -28], [44, 0], [70, 26], [35, 29], [105, 6], [140, -44], [-52, 8], [-20, 70], [90, 90], [30, -70]];
  const crowd = spots.map(([x, y], i) => ({ ...base, kind: KINDS[i % 4], x: p.x + x, y: p.y + y, hp: i % 3 || !mortal ? 1e5 : 1.2, stagger: 1e9, trait: 0.5, step: 0 }));
  g.foes = [...crowd];
  const marks: number[] = [];
  let most = 0, dealt = 0;
  for (let i = 0; i < seconds * 120; i++) {
    const swap = i === seconds * 60 || i === seconds * 120 - 10;
    g.arsenal.ammo = 8;
    p.hp = MAX_HP;
    // Put back often, so differences come from the upgrades and not from wandering off.
    if (i % 20 === 0) { p.x = 800; p.y = 500; }
    if (i % 20 === 0) crowd.forEach((f, k) => Object.assign(f, { x: 800 + spots[k][0], y: 500 + spots[k][1], vx: 0, vy: 0, crawling: false, arms: [true, true], legs: [true, true] }));
    // The weak ones come back, so both weapons get kills.
    if (mortal && i % 60 === 0) crowd.forEach((f, k) => { if (k % 3 === 0) { f.hp = 1.2; if (!g.foes.includes(f)) g.foes.push(f); } });
    const before = crowd.map((f) => f.hp);
    g.update(STEP, { ...idle(), ax: 1, ay: Math.sin(i * 0.05) * 1.2, aim: 1, fire: true, swap });
    g.events.length = 0;
    // A beheading counts as an ordinary heavy blow here, or luck would drown out everything else.
    crowd.forEach((f, k) => { dealt += (before[k] - f.hp > 90 ? 4 : Math.max(0, before[k] - Math.max(0, f.hp))); });
    most = Math.max(most, g.arsenal.paths.length + g.arsenal.clouds.length + g.arsenal.patches.length + g.arsenal.roots.patches.length);
    for (const f of crowd) if (!Number.isFinite(f.x + f.y + f.hp + f.vx)) throw new Error(`broken numbers with ${owned}`);
    // Nobody here walks, so what the roots would do to them is noted instead.
    if (i % 15 === 0) marks.push(...crowd.map((f) => Math.round(g.arsenal.roots.slow(f) * 1000)));
    if (i % 15 === 0) marks.push(...crowd.map((f) => Math.round(f.hp * 100) + Math.round(f.x) + Math.round(f.y) + Math.round(f.scorch * 10) + Math.round(f.barbs * 100) + Math.round(f.bleed * 10) + Math.round(f.burn * 10) + (f.crawling ? 1e6 : 0) + (f.arms[0] ? 0 : 2e6) + (f.arms[1] ? 0 : 4e6)));
  }
  return { mark: marks.join(), dealt, most, kills: g.kills };
}

/** Luck decides where the hatchet lands, so strength is averaged over several runs. */
const strengths = new Map<string, number>();
export function strength(owned: UpgradeId[]) {
  const key = owned.join();
  if (!strengths.has(key)) strengths.set(key, [11, 12, 13].reduce((n, seed) => n + range(owned, seed, false).dealt / 3, 0));
  return strengths.get(key)!;
}
const alone = new Map<string, ReturnType<typeof range>>();
export const single = (id?: UpgradeId) => {
  const key = id ?? 'none';
  if (!alone.has(key)) alone.set(key, range(id ? [id] : []));
  return alone.get(key)!;
};


/** How long one of the infected takes to walk through what grew where another fell. */
export const wade = (o: UpgradeId[]) => {
  const g = new Game(5);
  while (!g.foes.length) g.update(STEP, idle());
  const f = g.foes[0], p = g.player;
  g.toSpawn = 0;
  g.arena.setBlocks([]);
  for (const id of o) g.arsenal.add(id);
  g.arsenal.killed({ x: p.x + 160, y: p.y } as never, true);
  for (let i = 0; i < 60; i++) { Object.assign(f, { kind: 'shambler', x: p.x + 205, y: p.y, trait: 0.5, stagger: 0, vx: 0, vy: 0 }); g.update(STEP, idle()); }
  for (let i = 0; i < 1200; i++) { g.update(STEP, idle()); if (f.x < p.x + 118) return i; }
  return 1200;
};
