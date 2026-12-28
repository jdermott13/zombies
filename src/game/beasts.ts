import type { Sound } from '../core/audio';
import { angleTo, turn } from '../core/math';
import type { Foe, Game } from './game';
import type { InfectedDef, Want } from './infected';
import type { Part } from './parts';

/** The landing's animals: the Heron and the Rats. */
export type BeastKind = 'heron' | 'rat';

const chase = (f: Foe, g: Game) => { const p = g.player; return g.arena.path(f.x, f.y, p.x, p.y) ? Math.atan2(p.y - f.y, p.x - f.x) : g.arena.heading(f.x, f.y); };
const away = (f: Foe, g: Game) => Math.hypot(g.player.x - f.x, g.player.y - f.y);

// --- the Heron: stands as still as a post, then stabs in a straight line ---
/** How near someone comes before it draws back, how far the beak goes and how fast, and how wide of it is safe. The aim is fixed `lock` seconds before. */
export const STAB = { from: 150, to: 172, time: 0.13, wide: 22, lock: 0.3, lean: 38 };
/** How long the beak stays stuck in the ground, and how long it stands before it takes a few steps closer. */
export const STUCK = 1, PATIENCE = 2.4;
const NEAR = 250, STEPS = 0.85;
export interface Wait { phase: 'walk' | 'post' | 'draw' | 'stab' | 'stuck'; t: number; /** Which way it stabs, and how far the beak has gone. */ a: number; far: number; /** Whether this one has touched him already. */ hit: boolean; /** Until it can stab again. */ cool: number }
const waits = new WeakMap<Foe, Wait>();
export function wait(f: Foe): Wait {
  let m = waits.get(f);
  if (!m) waits.set(f, m = { phase: 'walk', t: 9, a: f.a, far: 0, hit: false, cool: 0.5 });
  return m;
}
const heron: InfectedDef = {
  // The stab is all its own, so nothing ever sets off the ordinary spring forward.
  name: 'Heron', hp: 5, radius: 14, speed: 104, reach: 0, trigger: 0, lunge: 0, windup: 0.9, damage: 1, plain: true, stays: true, limb: 'arm',
  limit: (r) => r < 6 ? 1 : r < 12 ? 2 : 3,
  weight: (r) => r < 2 ? 0 : 3,
  move(f, g) { return { a: chase(f, g), speed: this.speed }; },
  act(f, g, dt): Want | undefined {
    const m = wait(f), p = g.player, d = away(f, g), at = Math.atan2(p.y - f.y, p.x - f.x), still = { a: f.a, speed: 0 };
    const go = (phase: Wait['phase']) => { m.phase = phase; m.t = 0; };
    m.t += dt;
    m.cool -= dt;
    // Knocked about, it takes a moment to gather itself again.
    if (f.stagger > 0) { if (m.phase !== 'walk') { m.cool = Math.max(m.cool, 0.5); go('walk'); } return undefined; }
    if (m.phase === 'walk' || m.phase === 'post') {
      f.stuck = 0;
      if (m.phase === 'post') { f.vx *= 0.8; f.vy *= 0.8; }
      // The moment it is seen, it stops.
      else if (!g.seen(f)) m.t = 9;
      const open = g.arena.clear(f.x, f.y, p.x, p.y), facing = Math.abs(angleTo(f.a, at)) < 0.6;
      if (open && d < STAB.from) f.a = turn(f.a, at, dt * 3.2);
      if (open && facing && d < STAB.from && m.cool <= 0 && !g.aboard && !g.bound && g.mayAttack() && p.safe < this.windup) {
        g.windUp(f, this.windup);
        m.a = at; m.far = 0; m.hit = false;
        go('draw');
        return { a: f.a, speed: 0 };
      }
      // Out of sight it hurries. In view it stands like a post, and takes a few slow steps only when nobody comes to it.
      if (m.phase === 'post') {
        if (d < STAB.from && open) return { a: f.a, speed: 0 };
        if (g.seen(f) && open && m.t < (g.ending ? PATIENCE * 0.35 : PATIENCE)) return still;
        go('walk');
      }
      if (g.seen(f) && open && (d < STAB.from * 0.9 || (d < NEAR && m.t > STEPS))) { go('post'); return still; }
      const near = open && d < NEAR;
      return { a: chase(f, g), speed: this.speed * (near ? 0.62 : 1) };
    }
    if (m.phase === 'draw') {
      if (f.windup <= 0) { go('walk'); return still; }
      f.windup -= dt;
      if (f.windup > STAB.lock) m.a = at;
      f.a = turn(f.a, m.a, dt * 9);
      if (f.windup > 0) return still;
      f.windup = 0;
      f.lunge = 0.1;
      f.a = m.a;
      go('stab');
      g.emit({ t: 'lunge', x: f.x, y: f.y, kind: f.kind });
      return still;
    }
    if (m.phase === 'stab') {
      if (f.lunge <= 0) { go('walk'); return still; }
      const ux = Math.cos(m.a), uy = Math.sin(m.a), was = m.far, gone = STAB.lean * was / STAB.to;
      m.far = Math.min(STAB.to, was + STAB.to * dt / STAB.time);
      // Measured from where it stood, since the whole body goes forward with the beak.
      const x = f.x - ux * gone, y = f.y - uy * gone, on = (p.x - x) * ux + (p.y - y) * uy, off = Math.abs((p.x - x) * uy - (p.y - y) * ux);
      if (!m.hit && p.safe <= 0 && off < STAB.wide && on > -10 && on < m.far + 12 && g.arena.clear(f.x, f.y, p.x, p.y)) {
        m.hit = true;
        g.emit({ t: 'strike', x: f.x, y: f.y, a: m.a, hit: true });
        g.hurt(this.damage, m.a);
      }
      if (m.far >= STAB.to) {
        f.lunge = 0;
        if (!m.hit) g.emit({ t: 'strike', x: f.x, y: f.y, a: m.a, hit: false });
        knock(g, { x: x + ux * STAB.to, y: y + uy * STAB.to });
        go('stuck');
        return still;
      }
      const step = STAB.lean * dt / STAB.time;
      f.x += ux * step;
      f.y += uy * step;
      g.arena.push(f, this.radius, true);
      return still;
    }
    // The beak is in the boards. It can do nothing until it has worked it loose.
    if (m.t > STUCK) { m.cool = 0.9; go('post'); }
    return still;
  },
};

// --- the Rats: a low, fast pack ---
/** How far the pack hangs together, how near a shot has to pass to make one flinch, the most one blow passes on, and how little health in all of them is none. */
export const PACK = { reach: 240, loose: 38, shy: 50, most: 2, last: 0.75 };
const mates = (f: Foe, g: Game) => g.foes.filter((o) => o !== f && o.kind === f.kind && o.pack === f.pack && o.hp > 0 && Math.hypot(o.x - f.x, o.y - f.y) < PACK.reach);
const rat: InfectedDef = {
  name: 'Rat', hp: 1, radius: 7, speed: 196, reach: 25, trigger: 58, lunge: 46, windup: 0.52, damage: 1, plain: true, stays: true, limb: 'body', worth: 0.34, broad: 9,
  pack: { size: 6, cost: 2 },
  limit: (r) => r < 9 ? 1 : 7,
  weight: (r) => r < 5 ? 0 : 3,
  // One pack, one health: whatever a blow has left over goes on into the nearest of the others, and no straggler is left to hunt down.
  struck(f, g, hit, left) {
    if (hit.dot) return;
    const near = mates(f, g).sort((p, q) => Math.hypot(p.x - f.x, p.y - f.y) - Math.hypot(q.x - f.x, q.y - f.y));
    // A shot into the middle of them breaks up whatever the ones beside it were about to do.
    if (!hit.blade && !hit.light) for (const o of near) if (Math.hypot(o.x - f.x, o.y - f.y) < PACK.shy) { o.stagger = Math.max(o.stagger, 0.18); o.windup = o.lunge = 0; }
    left = Math.min(left, PACK.most);
    if (near[0] && left > 0.01) g.damage(near[0], { ...hit, n: left, a: Math.atan2(near[0].y - f.y, near[0].x - f.x), zone: 'body', light: true, spare: false });
    else {
      const rest = f.hp > 0 ? [f, ...near] : near;
      if (rest.reduce((n, o) => n + o.hp, 0) < PACK.last) for (const o of rest) { o.hp = 0; g.kill(o, hit.a, hit.blade, false, false); }
    }
  },
  // They pour along together, each a little to one side, and run rings round anyone they can't get at yet.
  move(f, g, dt) {
    const d = away(f, g), a = chase(f, g), side = f.trait > 0.5 ? 1 : -1;
    f.clock = Math.min(f.clock, f.mode ? 1.1 : 0.24) - dt;
    if (f.clock <= 0) { f.mode = f.mode ? 0 : 1; f.clock = f.mode ? g.rng.range(0.5, 1.1) : g.rng.range(0.08, 0.24); }
    if (!f.mode && d < 260 && !g.ending) return { a, speed: 14 };
    if (d < 74 && (f.cool > 0 || !g.mayAttack())) return { a: a + side * (d < 46 ? 2.2 : 1.5), speed: this.speed * 0.72 };
    let bend = 0, pace = 1;
    if (d > 90) {
      // Close enough together to be one thing to shoot at: whoever strays leans back in, and whoever is out in front waits.
      const l = mates(f, g), x = l.reduce((n, o) => n + o.x, f.x) / (l.length + 1) - f.x, y = l.reduce((n, o) => n + o.y, f.y) / (l.length + 1) - f.y, off = Math.hypot(x, y);
      if (off > PACK.loose) { bend = Math.max(-0.7, Math.min(0.7, angleTo(a, Math.atan2(y, x)))) * Math.min(1, off / 90); pace = x * Math.cos(a) + y * Math.sin(a) < 0 ? 0.7 : 1.12; }
    }
    return { a: a + bend + Math.sin(f.step * 1.3 + f.trait * 20) * (d > 90 ? 0.42 : 0.12), speed: this.speed * pace * (0.88 + f.trait * 0.24) };
  },
};
export const BEASTS: Record<BeastKind, InfectedDef> = { heron, rat };

// --- sounds that belong to the ground rather than to a voice ---
const knocks = new WeakMap<Game, { x: number; y: number }[]>();
const knock = (g: Game, at: { x: number; y: number }) => { const l = knocks.get(g); if (l) { if (l.length < 6) l.push(at); } else knocks.set(g, [at]); };
/** The knock of a beak going into the ground. */
export class Beasts implements Part {
  constructor(private g: Game) {}
  sounds(sound: Sound) {
    const p = this.g.player;
    for (const c of knocks.get(this.g)?.splice(0) ?? []) {
      const pan = Math.max(-1, Math.min(1, (c.x - p.x) / 300)), near = Math.max(0.2, 1 - Math.hypot(c.x - p.x, c.y - p.y) / 600);
      sound.burst('bandpass', 720, 0.09, near, pan, 260); sound.tone('triangle', 240, 120, 0.12, 0.5 * near, pan);
    }
  }
}
