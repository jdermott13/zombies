import { Game, idle, type Commands } from '../src/game/game';
import { INFECTED } from '../src/game/infected';
import { upgradesFor, type UpgradeId } from '../src/game/upgrades';

const STEP = 1 / 60;
const ALL = upgradesFor('hatchet'), lead = (id: UpgradeId) => [...ALL.filter((o) => o !== id), id];
/** Every hatchet upgrade, under each way of swinging, and then all of it twice. */
export const BUILDS = {
  allSwing: ALL.filter((id) => id !== 'headlong'),
  allRush: lead('headlong'),
  allTwice: [...ALL, ...lead('headlong')],
} satisfies Record<string, UpgradeId[]>;
const near = (g: Game) => { const p = g.player; let best = 1e9, f; for (const o of g.foes) { const d = Math.hypot(o.x - p.x, o.y - p.y); if (d < best) { best = d; f = o; } } return { f, d: best }; };
/** Walks at whatever is nearest and never lets go of the trigger. */
export const masher = (g: Game): Commands => {
  const c = { ...idle(), swap: g.weapon === 'rifle' }, { f, d } = near(g), p = g.player;
  if (!f || !d) return c;
  const x = (f.x - p.x) / d, y = (f.y - p.y) / d;
  return { ...c, ax: x, ay: y, aim: 1, fire: d < 190, mx: x, my: y, move: d > 30 ? 1 : 0 };
};
/** The same, but with a heavy blade it keeps its distance: in to swing, and back while there is nothing to swing with. */
const patient = (g: Game): Commands => {
  const c = masher(g), { d } = near(g), w = g.arsenal;
  if (!w.bladeGear.wind) return c;
  const ready = w.cool < 0.15 || w.raised;
  // It isn't raised until somebody is about to be in reach, or it would come down on nothing and leave no swing for them.
  if (d > w.reach + 20) c.fire = false;
  return d < 66 ? ready ? { ...c, move: d > 46 ? 1 : 0 } : { ...c, mx: -c.mx, my: -c.my } : c;
};
/** Whether a player who misses some warnings notices this one. The same every time for the same infected and moment. */
const notices = (g: Game, trait: number, share: number) => Math.abs(Math.sin((trait * 997 + Math.floor(g.time / 1.5)) * 12.9898) * 43758.5453) % 1 < share;
/** Presses in and swings, but steps out of the warnings it notices, `late` seconds after they start. */
const evader = (late: number, share: number) => (g: Game): Commands => {
  const c = patient(g), p = g.player, seen = g.foes.filter((o) => (o.lunge > 0 || (o.windup > 0 && o.windup < INFECTED[o.kind].windup - late && Math.hypot(o.x - p.x, o.y - p.y) < 110)) && (share === 1 || notices(g, o.trait, share)));
  if (!seen.length) return c;
  let mx = 0, my = 0;
  for (const o of seen) { const d = Math.hypot(p.x - o.x, p.y - o.y) || 1; mx += (p.x - o.x) / d; my += (p.y - o.y) / d; }
  const m = Math.hypot(mx, my) || 1;
  return { ...c, fire: false, mx: mx / m, my: my / m, move: 1, dodge: seen.some((o) => o.lunge > 0 || o.windup < 0.05) };
};
/** Never misses a warning. */
export const reader = evader(0.2, 1);
/** Closer to a person in the middle of a crowd: slower, and misses four warnings in ten. */
export const human = evader(0.3, 0.6);
/** Hits and kills a minute in one round, with the hatchet alone. The player can't die, so every blow over the whole time is counted. */
export function survey(owned: UpgradeId[], player: (g: Game) => Commands, round: number, seeds = [1, 2, 3, 4, 5, 6], seconds = 60) {
  let hits = 0, kills = 0, time = 0;
  for (const seed of seeds) {
    const g = new Game(seed, round);
    for (const id of owned) g.arsenal.add(id);
    let clock = 0;
    for (let guard = 0; clock < seconds * 60 && guard < seconds * 180; guard++) {
      g.player.hp = 5;
      // Time spent waiting for someone to arrive would only blur the count.
      const busy = near(g).d < 260;
      // Held at one round, so a build that clears faster doesn't also face a harder crowd.
      if (g.round === round && g.toSpawn < 5) g.toSpawn = 20;
      g.update(STEP, player(g));
      if (busy) clock++;
      for (const e of g.events.splice(0)) if (e.t === 'hurt') hits++;
    }
    kills += g.kills;
    time += clock / 3600;
  }
  return { hits: hits / time, kills: kills / time };
}
/** Backs away from whatever is nearest and swings the whole time, never reading a warning. */
export const backer = (g: Game): Commands => {
  const c = masher(g), { d } = near(g);
  return { ...c, mx: -c.mx, my: -c.my, move: d < 110 ? 1 : 0 };
};
/** Seconds and kills from the start of a round until the player dies, up to a limit. */
export function lasts(owned: UpgradeId[], player: (g: Game) => Commands, round: number, seeds = [1, 2, 3, 4, 5, 6], limit = 300) {
  let time = 0, kills = 0, died = 0;
  for (const seed of seeds) {
    const g = new Game(seed, round);
    for (const id of owned) g.arsenal.add(id);
    for (let i = 0; i < limit * 60 && !g.over; i++) { g.update(STEP, player(g)); g.events.length = 0; }
    time += g.time / seeds.length;
    kills += g.kills / seeds.length;
    if (g.over) died++;
  }
  return { time, kills, died };
}
/** Stands its ground and shoots whatever is nearest, and chops only to load the gun again. It never reads a warning. */
export const gunner = (g: Game): Commands => {
  const { f, d } = near(g), p = g.player, w = g.arsenal, rifle = g.weapon === 'rifle';
  if (!f || !d) return idle();
  const x = (f.x - p.x) / d, y = (f.y - p.y) / d, close = !rifle && d > 30;
  return { ...idle(), swap: rifle ? w.ammo <= 0 && w.cool <= 0 : w.ammo >= w.gunGear.capacity / 2, ax: x, ay: y, aim: 1, fire: d < (rifle ? 300 : 75), mx: x, my: y, move: close ? 1 : 0 };
};
