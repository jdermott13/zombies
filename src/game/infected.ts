import { angleTo } from '../core/math';
import type { Game, Foe, Hit } from './game';
import { BEASTS, type BeastKind } from './beasts';
import { RIVER, type RiverKind } from './river';

export type Kind = 'shambler' | 'runner' | 'hound' | 'listener' | 'haul' | 'diver' | RiverKind | BeastKind;
/** The boss comes on every tenth round. */
export const bossRound = (round: number) => round > 0 && round % 10 === 0;

export interface InfectedDef {
  name: string;
  hp: number;
  radius: number;
  speed: number;
  /** How close a blow has to get to connect. */
  reach: number;
  /** How far away it starts an attack, and how far it then springs forward. */
  trigger: number;
  lunge: number;
  /** Length of the visible warning before it springs. */
  windup: number;
  damage: number;
  /** Most that may be alive at once in a given round. */
  limit(round: number): number;
  /** How likely this kind is in a given round; 0 keeps it out. */
  weight(round: number): number;
  /** Returns the direction and speed it wants. New infected are added by writing one of these. */
  move(f: Foe, g: Game, dt: number): Want;
  /**
   * A mind of its own, for attacks that aren't a plain spring forward. Asked every step, even while it is staggered.
   * Whatever it returns replaces `move` and the ordinary attack for that step; nothing leaves it to the ordinary rules.
   * It keeps `windup` and `lunge` set through its warnings and blows, since everything else reads those.
   */
  act?(f: Foe, g: Game, dt: number): Want | undefined;
  /** Somewhere out of view for it to begin. Nothing sends it wherever the others come from. */
  place?(g: Game): { x: number; y: number } | undefined;
  /** Runs as it dies. */
  fallen?(f: Foe, g: Game): void;
  /** Comes this many at a time, and together they count as `cost` of the round. */
  pack?: { size: number; cost: number };
  /** What one is worth next to an ordinary kill, in scrip and in the chance of a bandage. */
  worth?: number;
  /** How much further out than its body a shot still catches it. */
  broad?: number;
  /** Runs once it has been struck, with whatever was left of the blow when it died. */
  struck?(f: Foe, g: Game, hit: Hit, left: number): void;
  /** Whose arms and legs aren't a person's: what comes off when one would. */
  limb?: 'arm' | 'body';
  /** Never gets up again once it is dead. */
  stays?: boolean;
  /** Never comes changed, with an extra move. */
  plain?: boolean;
}
export interface Want { a: number; speed: number }

const chase = (f: Foe, g: Game) => {
  const p = g.player;
  return g.arena.path(f.x, f.y, p.x, p.y) ? Math.atan2(p.y - f.y, p.x - f.x) : g.arena.heading(f.x, f.y);
};
const away = (f: Foe, g: Game) => Math.hypot(g.player.x - f.x, g.player.y - f.y);

export const INFECTED: Record<Kind, InfectedDef> = {
  shambler: {
    name: 'Shambler', hp: 4, radius: 12, speed: 62, reach: 30, trigger: 58, lunge: 44, windup: 0.62, damage: 1, limit: () => 24,
    weight: () => 10,
    move(f, g) { return { a: chase(f, g) + Math.sin(f.step * 0.7) * 0.25, speed: this.speed * (0.8 + f.trait * 0.5) }; },
  },
  runner: {
    name: 'Runner', hp: 3, radius: 11, speed: 205, reach: 28, trigger: 64, lunge: 52, windup: 0.46, damage: 1, limit: () => 8,
    weight: (r) => r < 3 ? 0 : Math.min(8, r),
    // Sprints in bursts with a jerky pause between them, which is the moment to hit it.
    move(f, g, dt) {
      f.clock -= dt;
      if (f.clock <= 0) { f.mode = f.mode ? 0 : 1; f.clock = f.mode ? g.rng.range(0.55, 0.9) : g.rng.range(0.35, 0.65); }
      return { a: chase(f, g), speed: f.mode ? this.speed : 24 };
    },
  },
  hound: {
    name: 'Hound', hp: 2, radius: 10, speed: 165, reach: 26, trigger: 72, lunge: 54, windup: 0.5, damage: 1, limit: (r) => r < 10 ? 3 : 8,
    weight: (r) => r < 5 ? 0 : r % 5 === 0 && !bossRound(r) ? 40 : 4,
    // Circles just outside the light, then lunges.
    move(f, g, dt) {
      const d = away(f, g), a = chase(f, g);
      f.clock -= dt;
      if (f.mode === 1) {
        if (f.clock <= 0) { f.mode = 0; f.clock = g.rng.range(1.2, 2.6); }
        return { a, speed: 250 };
      }
      if (d > 190) return { a, speed: this.speed };
      if (f.clock <= 0) { f.mode = 1; f.clock = 0.7; g.emit({ t: 'voice', x: f.x, y: f.y, kind: 'hound' }); }
      const side = f.trait > 0.5 ? 1 : -1;
      return { a: a + side * (d < 130 ? 1.9 : 1.35), speed: this.speed * 0.85 };
    },
  },
  listener: {
    name: 'Listener', hp: 6, radius: 13, speed: 185, reach: 32, trigger: 70, lunge: 56, windup: 0.52, damage: 2, limit: () => 3,
    weight: (r) => r < 6 ? 0 : 3,
    // Blind. It walks until it is close, then creeps until it hears something and charges the place the sound came from.
    move(f, g, dt) {
      const n = g.noise;
      if (n.age < 0.1 && Math.hypot(n.x - f.x, n.y - f.y) < n.loud) {
        if (f.mode === 0) g.emit({ t: 'voice', x: f.x, y: f.y, kind: 'listener' });
        f.mode = 1;
        f.clock = 2.2;
        f.tx = n.x;
        f.ty = n.y;
      }
      f.clock -= dt;
      if (f.mode === 1) {
        const d = Math.hypot(f.tx - f.x, f.ty - f.y);
        if (d < 18 || f.clock <= 0) { f.mode = 0; f.clock = 0; }
        return { a: g.arena.path(f.x, f.y, f.tx, f.ty) ? Math.atan2(f.ty - f.y, f.tx - f.x) : g.arena.heading(f.x, f.y), speed: this.speed };
      }
      if (!g.seen(f)) return { a: chase(f, g), speed: 95 };
      // Alone, it searches with more purpose.
      return { a: chase(f, g) + Math.sin(f.step * 0.4 + f.trait * 9) * (g.ending ? 0.6 : 1.1), speed: g.ending ? 58 : 26 };
    },
  },
  // The boss. Its fight is in boss.ts, so most of this only describes its body.
  haul: {
    name: 'The Haul', hp: 460, radius: 34, speed: 74, reach: 0, trigger: 0, lunge: 0, windup: 0.95, damage: 2, limit: () => 1,
    weight: () => 0,
    move: (f) => ({ a: f.a, speed: 0 }),
  },
  // The river landing's boss. His fight is in diver.ts.
  diver: {
    name: 'The Diver', hp: 370, radius: 31, speed: 64, reach: 0, trigger: 0, lunge: 0, windup: 0.95, damage: 2, limit: () => 1,
    weight: () => 0,
    move: (f) => ({ a: f.a, speed: 0 }),
  },
  ...RIVER,
  ...BEASTS,
};
/** The camp's crowd, and that of any map without a cast of its own. */
export const CROWD: readonly Kind[] = ['shambler', 'runner', 'hound', 'listener'];
/** How far the Haul's body runs ahead of and behind its middle, on top of its radius. */
const LONG = 30;
/** Half the size of a body, measured along direction `a`. Everyone is round but the Haul, which is long. */
export const girth = (f: Foe, a: number) => INFECTED[f.kind].radius + (f.kind === 'haul' ? LONG * Math.abs(Math.cos(a - f.a)) : 0);

/** Whether it is close enough, and facing the player, to begin an attack. */
export function canStart(f: Foe, g: Game) {
  const p = g.player;
  return away(f, g) < INFECTED[f.kind].trigger * (f.crawling ? 0.6 : 1) && Math.abs(angleTo(f.a, Math.atan2(p.y - f.y, p.x - f.x))) < 1.1
    && g.arena.clear(f.x, f.y, p.x, p.y) && g.arena.path(f.x, f.y, p.x, p.y);
}
/** Whether a blow under way touches the player. */
export function connects(f: Foe, g: Game) {
  const armed = f.arms[0] || f.arms[1] || f.kind === 'hound';
  return away(f, g) < INFECTED[f.kind].reach * (armed ? 1 : 0.8);
}
