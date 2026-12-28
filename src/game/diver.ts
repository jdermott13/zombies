import { angleTo, clamp, turn } from '../core/math';
import { along } from '../map/lofts';
import { loftAt, type Loft, type Pt } from '../map/world';
import type { Boss, Event, Foe, Game, Hit, Prop } from './game';
import { INFECTED, girth } from './infected';

export type DiverMove = 'bar' | 'boot' | 'breath' | 'sweep';
export type DiverSign = 'come' | 'surface' | 'tell' | 'strike' | 'land' | 'miss' | 'cut' | 'flinch' | 'fall';
export type DiverPhase = 'walk' | 'tell' | 'strike' | 'rest' | 'reel';

/** Seconds of warning, seconds the blow lasts, how long he is left open after, and what a hit costs. */
export const DIVES: Record<DiverMove, { tell: number; strike: number; rest: number; damage: number }> = {
  bar: { tell: 1.15, strike: 0.24, rest: 0.8, damage: 1 },
  boot: { tell: 1.0, strike: 0.18, rest: 0.85, damage: 2 },
  breath: { tell: 1.1, strike: 1.05, rest: 0.8, damage: 1 },
  sweep: { tell: 1.2, strike: 0.5, rest: 0.7, damage: 1 },
};
/** The path of the bar, from over his right shoulder round to his left, as angles from the way he faces. */
export const SWING = [1.9, -1.35] as const;
export const FAR = { boot: 92, bar: 124, breath: 168 } as const;
/** The breath widens as it goes: half its width where it leaves him, and how fast that grows. */
export const SPEW = { wide: 16, spread: 0.3 } as const;
/** The hose goes over the head of anyone inside `near`, and never gets past `far`. `half` is how far it swings to each side of the aim. */
export const LASH = { near: 76, far: 204, half: 1.45 } as const;
/** Upstairs it lies along the floor, so only right on top of it is out of its way. */
const COILED = 26;
/** The aim is fixed this long before each of these comes, so moving off it always works. */
export const FIX = { bar: 0.25, boot: 0.2, breath: 0.6, sweep: 0.3 } as const;
const STEP_IN = 34;
/** How narrow a gap he can shoulder through, and how small he makes himself for one. */
const GIRTH = 22, SQUEEZED = 16;
/** The furthest whatever he is squeezed between may throw him in one step while anyone is watching, on top of his own walking. */
const NUDGE = 4;
/** More steps than any walk: there is no route. */
const LOST = 65535;
/** How much of his health the hose is worth. What is done to it is done to him. */
const SHARE = 0.16;
const POISE = 0.09, STEADY = 4;
const PAY = { hose: 150, diver: 1000 };
/** Room between the marks he leaves along the hose, and the most it keeps. */
const LINK = 12, LONGEST = 520;
/** How close to a flight of stairs he stands to send the hose up it, and how fast it goes. */
const FOOT = 64, CREEP = 125;

const same = (g: Game, a: Pt, b: Pt) => loftAt(g.arena.map, a) === loftAt(g.arena.map, b);

/** The living hose. It lies where he has walked, back to the river he came out of. */
export class Hose {
  /** The river end first and his back last. */
  pts: Pt[] = [];
  hp: number;
  cut = false;
  /** The part of it that has gone up a flight of stairs without him, from the top step to its end. */
  up: { loft: Loft; pts: Pt[]; a: number } | undefined;
  /** Where on it the player can best be reached, and reach it. */
  near: Pt = { x: 0, y: 0 };
  readonly foe: Foe;
  constructor(readonly owner: Foe, readonly max: number) {
    this.hp = max;
    const body: Prop = { boss: true, update: (f, g) => this.follow(f, g), struck: (f, g, h) => (this.owner.boss as Diver).snag(f, g, h) };
    this.foe = { ...owner, kind: 'shambler', hp: max, boss: undefined, prop: body, arms: [true, true], legs: [true, true] };
  }
  get tip() { return this.up?.pts[this.up.pts.length - 1]; }
  /** Follows him a step, and draws out the slack behind him. */
  drag(g: Game, f: Foe) {
    const { pts } = this, last = pts[pts.length - 1];
    if (!last || Math.hypot(f.x - last.x, f.y - last.y) > LINK) pts.push({ x: f.x, y: f.y });
    for (let i = Math.max(1, pts.length - 45); i < pts.length - 1; i++) {
      const a = pts[i - 1], b = pts[i + 1], q = pts[i], dx = (a.x + b.x) / 2 - q.x, dy = (a.y + b.y) / 2 - q.y;
      if (Math.abs(dx) + Math.abs(dy) < 0.4) continue;
      q.x += dx * 0.16; q.y += dy * 0.16;
      g.arena.push(q, 5, true, false, true);
      if (Math.hypot(q.x - a.x, q.y - a.y) < LINK * 0.45) pts.splice(i, 1);
    }
    if (pts.length > LONGEST) pts.splice(0, LONGEST / 2, ...pts.slice(0, LONGEST / 2).filter((_, i) => i % 2 === 0));
  }
  private follow(f: Foe, g: Game) {
    const p = g.player, line = this.up && g.loft ? this.up.pts : this.pts;
    let best = Infinity;
    for (let i = Math.max(0, line.length - 90); i < line.length - (line === this.pts ? 3 : 0); i++) { const q = line[i], d = Math.hypot(q.x - p.x, q.y - p.y); if (d < best) { best = d; this.near = q; } }
    f.x = this.near.x; f.y = this.near.y;
    f.vx = f.vy = f.stagger = f.windup = f.lunge = 0;
    f.hp = this.hp;
  }
}

/** The mind of the Diver. It lives on his entry in `g.foes`. */
export class Diver implements Boss {
  phase: DiverPhase = 'walk';
  move: DiverMove = 'bar';
  /** Time into the current phase. */
  t = 0;
  hose!: Hose;
  /** Direction of the breath or the middle of the sweep once it is fixed. */
  aim = 0;
  /** Which way round the hose comes. */
  side = 1;
  /** Seconds since the hose was cut. */
  flooded = -1;
  /** Which way he went down: onto his back if the last of it came from in front. */
  supine = false;
  private cool = 1.4;
  private met = false;
  private wide = GIRTH;
  private squeeze = 0;
  private poise = 0;
  private steady = 0;
  private last?: DiverMove;
  private wet = true;
  private bank?: Pt;
  private look = 0;
  private barred = false;
  constructor(/** 0 the first time he comes, 1 the next, and so on. */ readonly visit: number, readonly max: number) {}
  get cut() { return this.hose.cut; }
  /** With his suit full he has nothing left to be careful of. */
  get speed() { return (this.cut ? 132 : INFECTED.diver.speed) + this.visit * 7; }
  get climbs() { return this.cut; }
  get tied() { return !this.cut; }
  get coil() { return this.phase === 'tell' ? clamp(this.t / DIVES[this.move].tell, 0, 1) : 0; }
  /** How far through a blow he is, from 0 to 1. */
  get swept() { return this.phase === 'strike' ? clamp(this.t / DIVES[this.move].strike, 0, 1) : 0; }
  /** Where the hose swings from: his own back, or wherever its end has got to upstairs. */
  pivot(f: Foe): Pt { return this.hose.tip ?? f; }
  /** Which way the hose points in the middle of a sweep, `k` of the way through. */
  lash(k: number) { return this.aim + this.side * LASH.half * (2 * k - 1); }
  /** Nobody nearer than this is in the way of a sweep. */
  get under() { return this.hose.up ? COILED : LASH.near; }

  private to(phase: DiverPhase) { this.phase = phase; this.t = 0; }
  private sign(f: Pt & { a: number }, g: Game, what: DiverSign, a = f.a) { g.emit({ t: 'diver', what, move: this.move, x: f.x, y: f.y, a }); }

  update(f: Foe, g: Game, dt: number) {
    const p = g.player, here = same(g, f, p), d = Math.hypot(p.x - f.x, p.y - f.y), to = Math.atan2(p.y - f.y, p.x - f.x), blow = DIVES[this.move];
    this.t += dt;
    this.cool -= dt;
    this.steady -= dt;
    if (this.flooded >= 0) this.flooded += dt;
    this.poise = Math.max(0, this.poise - this.max * POISE * dt * 0.6);
    let speed = 0, way = f.a;
    if (this.phase === 'walk') {
      const open = here && g.arena.clear(f.x, f.y, p.x, p.y) && g.arena.ford(f.x, f.y, p.x, p.y), stairs = here || this.cut ? undefined : this.flight(f, g);
      // Close by with no way up, he tries the straight line once. If something is in it he goes round by the bank.
      if (g.arena.steps(f.x, f.y) < LOST) this.barred = false; else if (f.stuck > 1) this.barred = true;
      way = open || (here && d < 200 && !this.barred && g.arena.steps(f.x, f.y) >= LOST) ? to : this.route(f, g, dt);
      speed = (open && d < girth(f, to) + 18) || stairs ? 0 : this.speed;
      // He never keeps anyone waiting, but only hurries while he can't be seen.
      if (speed && !g.seen(f)) speed = Math.max(speed, d > 900 ? 300 : 190);
      if (stairs) way = stairs.a;
      f.a = turn(f.a, way, dt * (this.cut ? 3.2 : 2.2));
      this.creep(g, dt, stairs);
      const next = this.cool <= 0 && g.attackers() < 2 ? this.choose(f, g, here, d, angleTo(f.a, to)) : undefined;
      if (next && p.safe < DIVES[next].tell) {
        this.move = this.last = next;
        this.met = false;
        this.side = angleTo(f.a, to) > 0 ? -1 : 1;
        this.to('tell');
        this.sign(f, g, 'tell');
        speed = 0;
      }
    } else if (this.phase === 'tell') {
      const left = blow.tell - this.t, from = this.move === 'sweep' ? this.pivot(f) : f;
      // Whoever left the floor it was meant for has got away from it.
      if (this.move === 'sweep' && !same(g, from, p)) this.to('walk');
      else {
        if (left > FIX[this.move]) this.aim = Math.atan2(p.y - from.y, p.x - from.x);
        if (!this.hose.up || this.move !== 'sweep') f.a = turn(f.a, this.aim, dt * (this.move === 'sweep' ? 2 : 3.4));
        if (left <= 0) { this.to('strike'); this.sign(f, g, 'strike'); }
      }
    } else if (this.phase === 'strike') this.strike(f, g, dt);
    else if (this.t > (this.phase === 'reel' ? 1.3 : blow.rest * 0.86 ** this.visit)) {
      this.cool = Math.max(0.3, 0.9 - (this.cut ? 0.2 : 0) - this.visit * 0.15);
      this.to('walk');
    }
    // Other weapons, and the way attacks are shared out, read these.
    f.windup = this.phase === 'tell' ? Math.max(0.001, blow.tell - this.t) : 0;
    f.lunge = this.phase === 'strike' ? 0.1 : 0;
    f.stagger = f.swipe = 0;
    if (this.phase !== 'strike' || this.move !== 'boot') this.walk(f, g, dt, way, speed);
    this.shoulder(f, g);
    if (!this.cut) this.hose.drag(g, f);
    f.step += Math.hypot(f.vx, f.vy) * dt * 0.05;
    const wet = g.arena.deep(f.x, f.y);
    if (this.wet && !wet) this.sign(f, g, 'surface');
    this.wet = wet;
  }

  // --- getting about ---
  /** The way to walk when he can't go straight there. In the river that is toward the best place to climb out. */
  private route(f: Foe, g: Game, dt: number) {
    if (g.arena.steps(f.x, f.y) < LOST) { this.bank = undefined; return g.arena.heading(f.x, f.y); }
    if (!this.bank || (this.look -= dt) <= 0) { this.look = 1.5; this.bank = this.ashore(f, g) ?? this.bank; }
    return this.bank ? Math.atan2(this.bank.y - f.y, this.bank.x - f.x) : Math.atan2(g.player.y - f.y, g.player.x - f.x);
  }
  private ashore(f: Foe, g: Game) {
    let best = Infinity, at: Pt | undefined;
    for (let r = 40; r <= 1400; r += 40) for (let i = 0; i < 20; i++) {
      const a = i * Math.PI / 10 + r, q = { x: f.x + Math.cos(a) * r, y: f.y + Math.sin(a) * r };
      if (r > best || q.x < 40 || q.y < 40 || q.x > g.arena.w - 40 || q.y > g.arena.h - 40 || loftAt(g.arena.map, q)) continue;
      const left = g.arena.steps(q.x, q.y);
      if (left >= LOST || g.arena.field('hard', q.x, q.y) < 30 || r + left * 20 >= best || !g.arena.ford(f.x, f.y, q.x, q.y)) continue;
      best = r + left * 20;
      at = q;
    }
    return at;
  }
  /** The stairs he has come to, with whoever he is after somewhere above them. */
  private flight(f: Foe, g: Game) { return g.loft && g.arena.map.over?.stairs.find((s) => { if (g.arena.map.over!.floors[s.loft] !== g.loft) return false; const { u, v } = along(s, f.x, f.y); return Math.abs(u) < FOOT && Math.abs(v) < 40; }); }
  /** Sends the hose up the stairs after them, or draws it back down. */
  private creep(g: Game, dt: number, stairs?: { x: number; y: number; a: number; loft: number }) {
    const { hose } = this, p = g.player, { over } = g.arena.map;
    if (stairs && over && !hose.up) {
      const loft = over.floors[stairs.loft];
      if (loft === g.loft) hose.up = { loft, pts: [{ x: stairs.x + loft.dx, y: stairs.y + loft.dy }], a: stairs.a };
    }
    const { up } = hose;
    if (!up) return;
    const tip = up.pts[up.pts.length - 1];
    if (!stairs || up.loft !== g.loft) {
      up.pts.splice(Math.max(0, up.pts.length - Math.ceil(dt * 40)));
      if (!up.pts.length) hose.up = undefined;
      return;
    }
    const d = Math.hypot(p.x - tip.x, p.y - tip.y), open = g.arena.path(tip.x, tip.y, p.x, p.y);
    if (d < 115 && open) return;
    up.a = turn(up.a, open ? Math.atan2(p.y - tip.y, p.x - tip.x) : g.arena.heading(tip.x, tip.y), dt * 7);
    const q = { x: tip.x + Math.cos(up.a) * CREEP * dt, y: tip.y + Math.sin(up.a) * CREEP * dt }, back = up.pts[up.pts.length - 2];
    g.arena.push(q, 8, true);
    if (back && Math.hypot(back.x - q.x, back.y - q.y) < LINK) Object.assign(tip, q); else up.pts.push(q);
  }
  private walk(f: Foe, g: Game, dt: number, way: number, speed: number) {
    const k = Math.min(1, dt * 5), drag = f.hooked > 0 ? 0.6 : 1, deep = g.arena.deep(f.x, f.y), footing = deep ? 1 : g.arena.footing(f.x, f.y, true);
    const on = speed * drag * Math.max(0.12, Math.cos(angleTo(f.a, way)));
    f.vx += (Math.cos(f.a) * on - f.vx) * k;
    f.vy += (Math.sin(f.a) * on - f.vy) * k;
    const { x, y } = f;
    f.x += f.vx * dt * footing;
    f.y += f.vy * dt * footing;
    if (Math.hypot(f.x - f.sx, f.y - f.sy) > 40 || speed === 0) { f.sx = f.x; f.sy = f.y; f.stuck = 0; } else f.stuck += dt;
    // Wedged, and nobody watching: he goes back a little way along his own hose and tries again.
    if (this.tied && f.stuck > 5 && !g.seen(f) && this.hose.pts.length > 40) { this.hose.pts.length -= 25; Object.assign(f, this.hose.pts[this.hose.pts.length - 1], { stuck: 0 }); }
    if (f.stuck > 0.5 || g.arena.map.over?.stairs.some((s) => Math.hypot(s.x - g.ground(f).x, s.y - g.ground(f).y) < 90)) this.squeeze = 0.8;
    this.squeeze -= dt;
    this.wide += clamp((this.squeeze > 0 ? SQUEEZED : GIRTH) - this.wide, -dt * 30, dt * 12);
    g.arena.push(f, this.wide, true, true, true);
    // Squeezed out from between two things he comes free over a few steps, not in one jump. The longer he is wedged, the harder it may be.
    const gone = Math.hypot(f.x - x, f.y - y), most = NUDGE + Math.min(4, f.stuck) + Math.hypot(f.vx, f.vy) * dt;
    if (gone > most && g.seen(f)) { f.x = x + (f.x - x) * most / gone; f.y = y + (f.y - y) * most / gone; }
  }
  /** Nobody walks through him. */
  private shoulder(f: Foe, g: Game) {
    const p = g.player, dx = p.x - f.x, dy = p.y - f.y, gap = Math.hypot(dx, dy) || 1, min = 44;
    if (p.dodge > 0 || p.rush > 0 || gap >= min) return;
    p.x += dx / gap * (min - gap);
    p.y += dy / gap * (min - gap);
    g.arena.push(p, 12);
  }

  // --- blows ---
  /** Whether a blow can get from a spot to the player. Pressing up against a corner is never a way to be left alone. */
  private reach(g: Game, from: Pt) { const p = g.player; return same(g, from, p) && (g.arena.clear(from.x, from.y, p.x, p.y) || g.arena.path(from.x, from.y, p.x, p.y)); }
  /** Whatever could reach the player from here. He avoids doing the same thing twice in a row. */
  private choose(f: Foe, g: Game, here: boolean, d: number, off: number): DiverMove | undefined {
    const p = g.player, can: DiverMove[] = [], { tip } = this.hose;
    // Nothing he does comes up out of the river.
    if (tip) { const far = Math.hypot(p.x - tip.x, p.y - tip.y); return far > COILED + 12 && far < LASH.far - 30 && this.reach(g, tip) ? 'sweep' : undefined; }
    if (!here || g.arena.deep(f.x, f.y) || !this.reach(g, f)) return undefined;
    if (d < 96 && Math.abs(off) < 1) can.push('boot');
    if (d < 112) can.push('bar');
    if (d > 40 && d < 150 && Math.abs(off) < 1) can.push('breath');
    if (!this.cut && d > LASH.near + 12 && d < LASH.far - 14) can.push('sweep');
    if (!can.length) return undefined;
    const fresh = can.filter((m) => m !== this.last), from = fresh.length ? fresh : can;
    return from[Math.floor(g.rng.next() * from.length)];
  }
  private strike(f: Foe, g: Game, dt: number) {
    const p = g.player, { move } = this, blow = DIVES[move], at = clamp(this.t / blow.strike, 0, 1), before = clamp((this.t - dt) / blow.strike, 0, 1);
    const from = move === 'sweep' ? this.pivot(f) : f, dx = p.x - from.x, dy = p.y - from.y, d = Math.hypot(dx, dy), to = Math.atan2(dy, dx);
    let hit = false;
    if (move === 'boot') {
      f.vx = Math.cos(f.a) * STEP_IN / blow.strike; f.vy = Math.sin(f.a) * STEP_IN / blow.strike;
      f.x += f.vx * dt; f.y += f.vy * dt;
      g.arena.push(f, this.wide, true, true, true);
      hit = d < FAR.boot && Math.abs(angleTo(f.a, to)) < 0.95;
    } else if (move === 'bar') {
      const mid = f.a + SWING[0] + (SWING[1] - SWING[0]) * (at + before) / 2, half = Math.abs(SWING[1] - SWING[0]) * (at - before) / 2 + 0.12;
      hit = d < FAR.bar && Math.abs(angleTo(mid, to)) < half;
    } else if (move === 'breath') {
      const c = Math.cos(this.aim), s = Math.sin(this.aim), on = dx * c + dy * s;
      hit = on > 0 && on < FAR.breath * Math.min(1, at * 4.5) && Math.abs(dy * c - dx * s) < SPEW.wide + on * SPEW.spread;
    } else hit = d > this.under && d < LASH.far && Math.abs(angleTo(this.lash((at + before) / 2), to)) < LASH.half * (at - before) + 0.12;
    if (hit && !this.met && p.safe <= 0 && this.reach(g, from)) {
      this.met = true;
      this.sign(f, g, 'land');
      g.hurt(blow.damage, move === 'sweep' ? to + this.side * 1.2 : to);
    }
    if (this.t < blow.strike) return;
    if (!this.met) this.sign(f, g, 'miss');
    this.to('rest');
  }

  // --- being hurt ---
  struck(f: Foe, g: Game, h: Hit) {
    if (f.hp <= 0) return;
    f.hp -= h.n;
    if (!h.dot) {
      const p = g.player, from = h.blade ? Math.atan2(p.y - f.y, p.x - f.x) : h.a + Math.PI, r = girth(f, from) * 0.8, off = h.blade ? 0 : h.side;
      f.flash = 0.09;
      g.emit({ t: 'wound', x: f.x + Math.cos(from) * r + Math.sin(h.a) * off, y: f.y + Math.sin(from) * r - Math.cos(h.a) * off, a: h.a, heavy: h.zone === 'head' });
    }
    if (!h.dot && !h.light) {
      f.vx += Math.cos(h.a) * (h.push ?? 190) * 0.12;
      f.vy += Math.sin(h.a) * (h.push ?? 190) * 0.12;
      if (this.steady <= 0 && (this.poise += h.n) > this.max * POISE) {
        this.poise = 0;
        this.steady = STEADY;
        if (this.phase !== 'strike') { this.sign(f, g, 'flinch', h.a); this.to('reel'); this.t = 0.7; }
      }
    }
    if (f.hp <= 0) this.fall(f, g, h);
  }
  /** A hit on the hose. All of it counts against him too, so no shot at it is ever wasted. */
  snag(at: Foe, g: Game, h: Hit) {
    const { hose } = this, f = hose.owner, n = Math.min(h.n, hose.hp);
    if (hose.cut || f.hp <= 0) return;
    hose.hp -= n;
    f.hp -= n;
    if (!h.dot) g.emit({ t: 'wound', x: at.x, y: at.y, a: h.a, heavy: false });
    if (f.hp <= 0) this.fall(f, g, h);
    else if (hose.hp <= 0) this.sever(f, g, at, h);
  }
  private sever(f: Foe, g: Game, at: Foe, h: Hit) {
    g.scrip += PAY.hose;
    this.loose(g);
    this.flooded = 0;
    this.sign(at, g, 'cut', h.a);
    // It dies like anyone, so whatever a kill sets off goes off where it was cut.
    g.arsenal.killed({ ...at, boss: f.boss, x: at.x + Math.cos(h.a) * 14, y: at.y + Math.sin(h.a) * 14 }, h.blade);
    if (this.phase !== 'strike' || this.move === 'sweep') this.to('reel');
  }
  /** Takes the hose out of play. What is left of it is only for looking at. */
  private loose(g: Game) {
    const { hose } = this, i = g.foes.indexOf(hose.foe);
    hose.cut = true;
    if (i >= 0) g.foes.splice(i, 1);
  }
  private fall(f: Foe, g: Game, h: Hit) {
    this.supine = Math.cos(h.a - f.a) < 0;
    this.sign(f, g, 'fall', h.a);
    this.loose(g);
    g.scrip += PAY.diver;
    for (const s of [-1, 1]) { const b = { x: f.x + Math.cos(f.a + s * 1.57) * 40, y: f.y + Math.sin(f.a + s * 1.57) * 40 }; g.arena.push(b, 12); g.bandages.push(b); }
    g.kill(f, h.a, h.blade, false);
  }
}
/** His mind, if this is him. */
export const diver = (f: Foe) => f.boss as Diver;

/** Deep water out of view, as near the player as there is. */
function water(g: Game): Pt | undefined {
  const { arena, rng } = g, p = g.ground(g.player), foot = arena.map.over?.y ?? arena.h;
  let best = Infinity, at: Pt | undefined;
  for (let i = 0; i < 900; i++) {
    const r = 300 + i * 4, a = rng.range(0, Math.PI * 2), q = { x: p.x + Math.cos(a) * r, y: p.y + Math.sin(a) * r }, d = r + rng.range(0, 200);
    if (q.x < 60 || q.y < 60 || q.x > arena.w - 60 || q.y > foot - 60 || d >= best || !arena.deep(q.x, q.y) || arena.field('hard', q.x, q.y) > -26) continue;
    if ([[0, 0], [70, 0], [-70, 0], [0, 70], [0, -70]].some(([x, y]) => g.seen({ x: q.x + x, y: q.y + y }))) continue;
    best = d;
    at = q;
  }
  return at;
}
/** Brings him in as his round begins: out of the river where there is one. */
export function surface(g: Game) {
  const visit = Math.floor(g.round / 10) - 1, max = INFECTED.diver.hp * (1 + 0.9 * visit), at = water(g) ?? g.hidden(GIRTH);
  if (!at) return false;
  const mind = new Diver(visit, max), f: Foe = {
    kind: 'diver', ...at, vx: 0, vy: 0, a: Math.atan2(g.player.y - at.y, g.player.x - at.x), hp: max, step: 0, trait: g.rng.next(),
    arms: [true, true], legs: [true, true], crawling: false, flash: 0, stagger: 0, windup: 0, lunge: 0, swipe: 0, cool: 0, risen: false, mode: 0, clock: 0, tx: 0, ty: 0, sx: at.x, sy: at.y, stuck: 0,
    burn: 0, heat: 0, scorch: 0, bleed: 0, barbs: 0, rot: 0, hooked: 0, ache: 0, boss: mind,
  };
  mind.hose = new Hose(f, max * SHARE);
  // What is already out behind him runs back to deeper water, or away from whoever he is after.
  for (let i = 30; i >= 0; i--) mind.hose.pts.push({ x: clamp(at.x - Math.cos(f.a) * i * LINK, 10, g.arena.w - 10), y: clamp(at.y - Math.sin(f.a) * i * LINK, 10, g.arena.h - 10) });
  g.foes.push(f, mind.hose.foe);
  g.emit({ t: 'diver', what: 'come', move: 'bar', x: f.x, y: f.y, a: f.a });
  return true;
}
export type DiverEvent = Extract<Event, { t: 'diver' }>;
