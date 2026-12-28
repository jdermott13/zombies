import type { Sound } from '../core/audio';
import { TAU, angleTo, turn } from '../core/math';
import type { Foe, Game } from './game';
import type { InfectedDef, Want } from './infected';
import type { WorldMap } from '../map/world';
import type { Canvas, Part } from './parts';
import { drawBlasts, drawSwells } from './riverair';

/** The landing's people: the Drowned, the Hooker-on and the Bloat. */
export type RiverKind = 'drowned' | 'hooker' | 'bloat';

const chase = (f: Foe, g: Game) => { const p = g.player; return g.arena.path(f.x, f.y, p.x, p.y) ? Math.atan2(p.y - f.y, p.x - f.x) : g.arena.heading(f.x, f.y); };
const away = (f: Foe, g: Game) => Math.hypot(g.player.x - f.x, g.player.y - f.y);

// --- the Drowned: lies in shallow water until someone comes close ---
/** How near someone has to come, how long it takes to stand up, how deep it needs, and how long it waits before going to look. */
export const LURK = { near: 100, rise: 0.95, deep: 0.25, patience: 18, /** How far it keeps from anything people built. */ apart: 70 };
/** What was there before anybody built anything. */
const NATURE: ReadonlySet<string> = new Set(['tree', 'boulder', 'rock', 'fallen', 'growth']);
interface Made { x: number; y: number; hw: number; hh: number; r: number; a: number; far: number }
const works = new WeakMap<WorldMap, Made[]>();
/** Every floor, wall, post and plank on a map. */
const built = (map: WorldMap) => {
  let l = works.get(map);
  if (!l) works.set(map, l = [...map.blocks.filter((b) => !NATURE.has(b.kind)), ...map.paint].map((q) => { const r = 'r' in q ? q.r : 0; return { x: q.x, y: q.y, hw: q.hw, hh: q.hh, r, a: q.a ?? 0, far: Math.hypot(q.hw, q.hh) + r }; }));
  return l;
};
/** How far a point is from anything people built. Only sure up to 200 px. */
export function apart(map: WorldMap, x: number, y: number) {
  let best = 200;
  for (const q of built(map)) {
    const dx = x - q.x, dy = y - q.y;
    if (Math.abs(dx) - q.far > best || Math.abs(dy) - q.far > best) continue;
    const c = Math.cos(q.a), s = Math.sin(q.a), u = Math.abs(dx * c + dy * s) - q.hw, v = Math.abs(dy * c - dx * s) - q.hh;
    best = Math.min(best, Math.hypot(Math.max(0, u), Math.max(0, v)) + Math.min(0, Math.max(u, v)) - q.r);
  }
  return best;
}
export interface Lurk { under: boolean; /** Seconds until it is on its feet. */ rise: number; waited: number }
/** Going through the spots by this many at a time visits every one, in no order anybody would notice. */
const STRIDE = 7919;
const wild = new WeakMap<WorldMap, { x: number; y: number }[]>();
/** Every spot on a map that is well away from anything built, found once. */
export function wilds(map: WorldMap, w: number, h: number) {
  let l = wild.get(map);
  if (!l) {
    wild.set(map, l = []);
    const D = 20, nx = Math.ceil(w / D), ny = Math.ceil(h / D), used = new Uint8Array(nx * ny);
    for (const q of built(map)) {
      const c = Math.cos(q.a), s = Math.sin(q.a), far = q.far + LURK.apart, near = q.r + LURK.apart;
      for (let j = Math.max(0, Math.ceil((q.y - far) / D)); j < ny && j * D <= q.y + far; j++) for (let i = Math.max(0, Math.ceil((q.x - far) / D)); i < nx && i * D <= q.x + far; i++) {
        const dx = i * D - q.x, dy = j * D - q.y;
        if (Math.hypot(Math.max(0, Math.abs(dx * c + dy * s) - q.hw), Math.max(0, Math.abs(dy * c - dx * s) - q.hh)) <= near) used[j * nx + i] = 1;
      }
    }
    for (let j = 2; j < ny - 2; j++) for (let i = 2; i < nx - 2; i++) if (!used[j * nx + i]) l.push({ x: i * D, y: j * D });
    if (l.length % STRIDE === 0) l.pop();
  }
  return l;
}
/** Which way a body has nothing but water and wild ground around it at some point, starting from `a`. */
const room = (g: Game, x: number, y: number, a: number) => {
  if (apart(g.arena.map, x, y) < LURK.apart) return undefined;
  for (let i = 0; i < 12; i++) {
    const b = (Math.round(a / TAU * 12) + i) * TAU / 12, wet = (d: number) => g.arena.field('wet', x + Math.cos(b) * d, y + Math.sin(b) * d) > 0.15;
    if (wet(-54) && wet(-36) && wet(-18) && wet(20) && wet(40) && [-54, 40].every((d) => apart(g.arena.map, x + Math.cos(b) * d, y + Math.sin(b) * d) > LURK.apart)) return b;
  }
  return undefined;
};
const lurks = new WeakMap<Foe, Lurk>();
export function lurk(f: Foe, g: Game): Lurk {
  let m = lurks.get(f);
  // Only one that began out of sight, in water, can be lying in it.
  if (!m) {
    const a = !f.risen && f.stagger <= 0 && !g.ending && !g.seen(f) && g.arena.field('wet', f.x, f.y) > LURK.deep ? room(g, f.x, f.y, f.a) : undefined;
    f.a = a ?? f.a;
    lurks.set(f, m = { under: a !== undefined, rise: 0, waited: 0 });
  }
  return m;
}
/** What is known of one already met. Drawing never makes up its mind for it. */
export const lying = (f: Foe) => lurks.get(f);
const drowned: InfectedDef = {
  name: 'Drowned', hp: 5, radius: 12, speed: 64, reach: 30, trigger: 58, lunge: 44, windup: 0.64, damage: 1, plain: true,
  limit: (r) => r < 5 ? 4 : 7,
  weight: () => 6,
  // Its legs are full of water, so it comes on in slow heavy surges.
  move(f, g) { return { a: chase(f, g) + Math.sin(f.step * 0.5) * 0.15, speed: this.speed * (0.75 + 0.45 * Math.max(0, Math.sin(f.step * 0.9 + f.trait * 6))) * (0.9 + f.trait * 0.3) }; },
  place(g) {
    const { rng, arena, player } = g, p = g.ground(player);
    const l = wilds(arena.map, arena.w, arena.map.over?.y ?? arena.h), from = Math.floor(rng.range(0, l.length));
    for (let i = 0; i < l.length; i++) {
      const w = l[(from + i * STRIDE) % l.length], at = { x: w.x, y: w.y };
      if (Math.abs(at.x - p.x) > 1100 || Math.abs(at.y - p.y) > 900 || g.foes.some((o) => Math.hypot(o.x - at.x, o.y - at.y) < 90)) continue;
      if (arena.field('wet', at.x, at.y) < LURK.deep + 0.05 || arena.field('hard', at.x, at.y) < 20 || g.seen(at) || arena.steps(at.x, at.y) > 110 || room(g, at.x, at.y, 0) === undefined) continue;
      const was = { ...at };
      arena.push(at, 14, true);
      if (Math.hypot(at.x - was.x, at.y - was.y) < 1) return at;
    }
    return undefined;
  },
  act(f, g, dt) {
    const m = lurk(f, g), still = { a: f.a, speed: 0 };
    if (m.under) {
      m.waited += dt;
      f.stuck = 0;
      const p = g.player, close = away(f, g) < LURK.near && g.arena.clear(f.x, f.y, p.x, p.y);
      // It never waits for ever, nor lies there as the last one left, nor stays once the water has gone.
      if (!close && f.stagger <= 0 && m.waited < LURK.patience && !g.ending && g.arena.field('wet', f.x, f.y) > LURK.deep * 0.6) return still;
      m.under = false;
      m.rise = g.seen(f) ? LURK.rise : 0;
      if (m.rise) cue(g, { what: 'surface', x: f.x, y: f.y });
    }
    if (m.rise <= 0) return undefined;
    m.rise -= dt;
    f.a = turn(f.a, chase(f, g), dt * 4);
    // A blow knocks it about but doesn't put it back down.
    return f.stagger > 0 ? undefined : still;
  },
};

// --- the Hooker-on: throws a cargo hook and hauls whoever it catches to him ---
/** How far he throws from, how fast the hook flies and how near it has to pass. The aim is fixed `lock` seconds before it leaves his hand. */
export const THROW = { from: 105, to: 300, reach: 325, speed: 620, wide: 25, lock: 0.3 };
/** How hard he hauls, for how long at most, and where he lets go. */
export const HAUL = { speed: 112, time: 3.2, near: 46 };
/** How often each hand takes hold, and how much of that time it spends pulling. The hands take turns. */
export const GRIP = { rate: 1.3, pull: 0.58 };
/** How hard the rope is coming in: most in the middle of each pull, and hardly at all as the hands change over. */
const heave = (t: number) => 0.35 + 1.02 * Math.sin((t * GRIP.rate * 2 % 1) * Math.PI);
const REEL = 1.15, AGAIN = 2.6;
export interface Hook { phase: 'walk' | 'whirl' | 'fly' | 'haul' | 'reel'; t: number; /** Which way it was thrown, and how far out it is. */ a: number; far: number; /** Until he can throw again. */ cool: number; most: number; last: number; held: number }
const hooks = new WeakMap<Foe, Hook>();
export function hook(f: Foe): Hook {
  let m = hooks.get(f);
  if (!m) hooks.set(f, m = { phase: 'walk', t: 0, a: 0, far: 0, cool: 0.6 + f.trait, most: 0, last: 0, held: 0 });
  return m;
}
const to = (m: Hook, phase: Hook['phase']) => { m.phase = phase; m.t = 0; };
/** Lets go, and winds in whatever rope is out. */
const loose = (m: Hook) => { m.cool = AGAIN; to(m, m.far > 1 ? 'reel' : 'walk'); };
const hooker: InfectedDef = {
  name: 'Hooker-on', hp: 7, radius: 13, speed: 72, reach: 34, trigger: 62, lunge: 46, windup: 0.85, damage: 1, plain: true,
  limit: (r) => r < 8 ? 1 : r < 14 ? 2 : 3,
  weight: (r) => r < 4 ? 0 : 3,
  move(f, g) { return { a: chase(f, g) + Math.sin(f.step * 0.5) * 0.12, speed: this.speed }; },
  act(f, g, dt): Want | undefined {
    const m = hook(f), p = g.player, d = away(f, g), at = Math.atan2(p.y - f.y, p.x - f.x), still = { a: f.a, speed: 0 };
    m.t += dt;
    m.cool -= dt;
    // Anything that staggers him makes him drop what he was doing.
    if (f.stagger > 0) { if (m.phase !== 'walk' && m.phase !== 'reel') loose(m); else if (m.phase === 'reel') m.far = Math.max(0, m.far - 320 * dt); return undefined; }
    if (m.phase === 'walk') {
      if (m.cool > 0 || f.windup > 0 || f.lunge > 0 || f.cool > 0 || !f.arms[1] || f.crawling || d < THROW.from || d > THROW.to || g.aboard || g.bound || !g.mayAttack() || p.safe >= this.windup
        || !g.arena.clear(f.x, f.y, p.x, p.y) || !g.arena.path(f.x, f.y, p.x, p.y) || Math.abs(angleTo(f.a, at)) > 1.1) return undefined;
      g.windUp(f, this.windup);
      to(m, 'whirl');
      m.a = at;
      return still;
    }
    if (m.phase === 'whirl') {
      // Someone else has knocked it out of him.
      if (f.windup <= 0) { loose(m); return still; }
      f.windup -= dt;
      if (f.windup > THROW.lock) m.a = at;
      f.a = turn(f.a, m.a, dt * 10);
      if (f.windup > 0) return still;
      f.windup = 0;
      f.lunge = 0.1;
      f.a = m.a;
      m.far = 16;
      m.most = g.arena.ray(f.x, f.y, m.a, THROW.reach);
      to(m, 'fly');
      g.emit({ t: 'lunge', x: f.x, y: f.y, kind: f.kind });
      return still;
    }
    if (m.phase === 'fly') {
      if (f.lunge <= 0) { loose(m); return still; }
      const was = m.far, ux = Math.cos(m.a), uy = Math.sin(m.a), on = (p.x - f.x) * ux + (p.y - f.y) * uy, off = Math.abs((p.x - f.x) * uy - (p.y - f.y) * ux);
      m.far = Math.min(m.most, was + THROW.speed * dt);
      if (off < THROW.wide && on > was - 12 && on < m.far + 12 && p.safe <= 0 && !g.bound) {
        m.far = d;
        f.lunge = 0;
        to(m, 'haul');
        m.last = d; m.held = 0;
        g.emit({ t: 'strike', x: f.x, y: f.y, a: m.a, hit: true });
        g.hurt(this.damage, m.a);
        p.vx = p.vy = 0;
        cue(g, { what: 'bite', x: p.x, y: p.y });
      } else if (m.far >= m.most) {
        f.lunge = 0;
        g.emit({ t: 'strike', x: f.x, y: f.y, a: m.a, hit: false });
        cue(g, { what: 'clang', x: f.x + ux * m.far, y: f.y + uy * m.far });
        loose(m);
      }
      return still;
    }
    if (m.phase === 'haul') {
      m.a = f.a = at;
      m.far = d;
      // The rope comes free if it goes round a corner, off the floor, or gets nowhere.
      m.held = m.last - d < 8 * dt ? m.held + dt : 0;
      m.last = d;
      if (d < HAUL.near || d > 430 || m.t > HAUL.time || m.held > 0.5 || !f.arms[1] || f.crawling || g.bound || g.aboard || !g.arena.clear(f.x, f.y, p.x, p.y)) { m.far = Math.min(d, 60); f.cool = 0.3; loose(m); return still; }
      // Hand over hand, so it comes in pulls. A dodge slips against it for as long as it lasts.
      if (p.dodge <= 0) {
        const step = HAUL.speed * heave(m.t) * dt;
        p.x += (f.x - p.x) / d * step;
        p.y += (f.y - p.y) / d * step;
        g.arena.push(p, 12);
      }
      return still;
    }
    m.far = Math.max(0, m.far - 320 * dt);
    if (m.t > REEL && m.far <= 0) to(m, 'walk');
    return still;
  },
};

// --- the Bloat: slow, heavy, and it bursts a moment after it dies ---
/** How long the body swells first, how wide it bursts, and what that does to whoever stands by. */
/** How long what it throws up hangs in the air. */
export const CLOUD = 1.5;
export const BURST = { fuse: 0.8, reach: 78, damage: 1, wound: 6 };
const bloat: InfectedDef = {
  name: 'Bloat', hp: 8, radius: 17, speed: 46, reach: 37, trigger: 64, lunge: 44, windup: 0.8, damage: 1, plain: true, stays: true,
  limit: (r) => r < 9 ? 2 : 4,
  weight: (r) => r < 6 ? 0 : 3,
  move(f, g) { return { a: chase(f, g) + Math.sin(f.step * 0.6) * 0.2, speed: this.speed * (0.85 + f.trait * 0.3) }; },
  fallen(f, g) { of(g).swells.push({ x: f.x, y: f.y, t: 0, wound: BURST.wound * (1 + Math.max(0, g.round - 4) * 0.06) }); cue(g, { what: 'swell', x: f.x, y: f.y }); },
};
export const RIVER: Record<RiverKind, InfectedDef> = { drowned, hooker, bloat };

// --- what outlasts one body ---
interface Cue { what: 'surface' | 'bite' | 'clang' | 'swell' | 'burst'; x: number; y: number }
interface Swell { x: number; y: number; t: number; wound: number }
interface State { swells: Swell[]; cues: Cue[]; /** Bodies that have burst, for as long as it hangs in the air. */ blasts: { x: number; y: number; t: number; seed: number }[] }
const states = new WeakMap<Game, State>();
const of = (g: Game) => { let s = states.get(g); if (!s) states.set(g, s = { swells: [], cues: [], blasts: [] }); return s; };
const cue = (g: Game, c: Cue) => { const { cues } = of(g); if (cues.length < 12) cues.push(c); };

/** Bodies that burst, and the sounds of the river's dead. */
export class River implements Part {
  constructor(private g: Game) {}
  update(dt: number) {
    const { g } = this, s = of(g), p = g.player;
    for (const q of s.blasts) q.t += dt;
    if (s.blasts.length) s.blasts = s.blasts.filter((q) => q.t < CLOUD);
    if (!s.swells.length) return;
    for (const q of s.swells) q.t += dt;
    const ripe = s.swells.filter((q) => q.t >= BURST.fuse);
    s.swells = s.swells.filter((q) => q.t < BURST.fuse);
    for (const q of ripe) {
      g.emit({ t: 'burst', x: q.x, y: q.y });
      cue(g, { what: 'burst', x: q.x, y: q.y });
      if (s.blasts.length < 6) s.blasts.push({ x: q.x, y: q.y, t: 0, seed: (q.x * 0.37 + q.y * 0.61) % 1 });
      for (const f of [...g.foes]) {
        const d = Math.hypot(f.x - q.x, f.y - q.y);
        if (f.prop || d > BURST.reach + 10 || !g.arena.clear(q.x, q.y, f.x, f.y)) continue;
        g.damage(f, { n: q.wound, a: Math.atan2(f.y - q.y, f.x - q.x), zone: 'body', side: 0, blade: false, push: 240 });
      }
      if (!g.aboard && Math.hypot(p.x - q.x, p.y - q.y) < BURST.reach && g.arena.clear(q.x, q.y, p.x, p.y)) g.hurt(BURST.damage, Math.atan2(p.y - q.y, p.x - q.x));
    }
  }
  above({ gfx, cam }: Canvas) { const s = of(this.g); drawSwells(gfx, cam, s.swells); drawBlasts(gfx, cam, s.blasts); }
  /** A body about to burst is a warning like any other. */
  warns() { return of(this.g).swells.length > 0; }
  sounds(sound: Sound) {
    const p = this.g.player;
    for (const c of of(this.g).cues.splice(0)) {
      const pan = Math.max(-1, Math.min(1, (c.x - p.x) / 300)), near = Math.max(0.15, 1 - Math.hypot(c.x - p.x, c.y - p.y) / 700);
      if (c.what === 'surface') {
        // Water pouring off something heavy, over a wet drawn breath.
        sound.burst('bandpass', 480, LURK.rise, 0.6 * near, pan, 1500, 0, true);
        for (let i = 0; i < 5; i++) sound.burst('bandpass', 900 + Math.random() * 900, 0.09, 0.3 * near, pan, 500, 0.1 + i * 0.13);
        sound.tone('sawtooth', 58, 96, LURK.rise, 0.2 * near, pan, 480);
      } else if (c.what === 'bite') { sound.burst('lowpass', 900, 0.14, 0.9, 0, 200); sound.tone('triangle', 1250, 1190, 0.3, 0.1); }
      else if (c.what === 'clang') { sound.tone('triangle', 1480, 1440, 0.55, 0.16 * near, pan); sound.tone('triangle', 2230, 2190, 0.35, 0.08 * near, pan); sound.burst('bandpass', 2600, 0.05, 0.5 * near, pan, 1200); }
      else if (c.what === 'swell') { sound.tone('sawtooth', 70, 230, BURST.fuse, 0.26 * near, pan, 700); sound.burst('bandpass', 300, BURST.fuse, 0.6 * near, pan, 1700, 0, true); }
      else { sound.burst('lowpass', 1500, 0.4, near, pan, 110); sound.tone('sine', 110, 36, 0.32, 0.8 * near, pan); for (let i = 0; i < 6; i++) sound.burst('bandpass', 700 + Math.random() * 900, 0.08, 0.35 * near, pan, 300, 0.08 + i * 0.06); }
    }
  }
}
