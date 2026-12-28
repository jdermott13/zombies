import { angleTo, clamp, turn } from '../core/math';
import type { Boss, Event, Foe, Game, Hit } from './game';
import { surface } from './diver';
import { INFECTED, bossRound, girth } from './infected';

/** The three men on its back. Each one swings the tool he died holding, and takes it with him when he is torn out. */
export type Job = 'axe' | 'pike' | 'saw';
export type Move = Job | 'maul' | 'charge';
export type HaulSign = 'come' | 'tell' | 'strike' | 'land' | 'miss' | 'crash' | 'torn' | 'flinch' | 'fall';
export type Phase = 'walk' | 'tell' | 'strike' | 'rest' | 'reel';
export interface Man { job: Job; /** Where he is rooted, from the bear's middle: +x forward, +y right. */ x: number; y: number; hp: number; hurt: number; gone: boolean }

/** Seconds of warning, seconds the blow lasts, how long it is left open after, and what a hit costs. */
export const MOVES: Record<Move, { tell: number; strike: number; rest: number; damage: number }> = {
  maul: { tell: 0.85, strike: 0.2, rest: 0.8, damage: 2 },
  charge: { tell: 0.95, strike: 1.25, rest: 0.7, damage: 2 },
  axe: { tell: 0.95, strike: 0.2, rest: 0.7, damage: 1 },
  pike: { tell: 0.95, strike: 0.16, rest: 0.75, damage: 1 },
  saw: { tell: 0.9, strike: 0.26, rest: 0.7, damage: 1 },
};
/** The arcs the axe and the saw travel, as angles from the way it faces. The axe owns its left side, the saw its back. */
export const ARC = { axe: [-2.35, 0.65], saw: [1.9, Math.PI * 2 - 1.9] } as const;
/** How far each blow reaches: the maul and the axe from its middle, the saw from its rump, the pike along its line. */
export const REACH = { maul: 82, axe: 102, saw: 74, pike: 160 } as const;
/** How wide of the line the pike and the charge still catch someone. */
export const WIDTH = { pike: 22, charge: 42 } as const;
export const RUMP = 41;
/** The aim is fixed this long before the pike or the charge comes, so a sidestep always beats it, even one taken in the middle of a swing. */
export const LOCK = { pike: 0.34, charge: 0.52 } as const;
const MAUL_STEP = 46, CHARGE = 440;
/** How much harder a beheading lands on something with four heads. */
export const BEHEAD = 4;
/** How narrow a gap its body can shoulder through. */
const GIRTH = 20, SQUEEZED = 9;
/** More steps than any walk: there is no route. */
const LOST = 65535;
/** How much of its health each man takes with him. */
const SHARE = 0.2;
/** A burst of damage worth this much of its health makes it flinch, and then not again for a while. */
const POISE = 0.09, STEADY = 4;
const PAY = { man: 150, bear: 1000 };

const inside = (a: number, [from, to]: readonly [number, number]) => { const mid = (from + to) / 2; return Math.abs(angleTo(mid, a)) <= (to - from) / 2; };

/** The mind of The Haul: a bear with three loggers fused into its back. It lives on its entry in `g.foes`. */
export class Haul implements Boss {
  phase: Phase = 'walk';
  move: Move = 'maul';
  /** Time into the current phase. */
  t = 0;
  readonly men: Man[];
  /** Direction of the pike or the charge once it is fixed. */
  aim = 0;
  private cool = 1.6;
  private met = false;
  /** How wide it is holding itself. Caught in a gap others fit through, it draws itself in until it is out. */
  private wide = GIRTH;
  private squeeze = 0;
  private poise = 0;
  private steady = 0;
  private last?: Move;
  /** How long someone has been standing behind it. */
  private behind = 0;
  constructor(/** 0 the first time it comes, 1 the next, and so on. */ readonly visit: number, readonly max: number) {
    this.men = ([['axe', 21, -19], ['pike', 18, 20], ['saw', -23, 0]] as const).map(([job, x, y]) => ({ job, x, y, hp: max * SHARE, hurt: 0, gone: false }));
  }
  get lost() { return this.men.filter((m) => m.gone).length; }
  /** Every man torn off is less for the bear to carry. */
  get speed() { return INFECTED.haul.speed + this.visit * 8 + this.lost * 22; }
  has(job: Job) { return this.men.some((m) => m.job === job && !m.gone); }
  /** 0 to 1 through the warning. */
  get coil() { return this.phase === 'tell' ? clamp(this.t / MOVES[this.move].tell, 0, 1) : 0; }
  /** Where the axe or the saw is in its arc, from 0 to 1. */
  get swept() { return this.phase === 'strike' ? clamp(this.t / MOVES[this.move].strike, 0, 1) : 0; }

  private to(phase: Phase) { this.phase = phase; this.t = 0; }
  private sign(f: Foe, g: Game, what: HaulSign, a = f.a) { g.emit({ t: 'haul', what, move: this.move, x: f.x, y: f.y, a }); }

  update(f: Foe, g: Game, dt: number) {
    const p = g.player, d = Math.hypot(p.x - f.x, p.y - f.y), to = Math.atan2(p.y - f.y, p.x - f.x), blow = MOVES[this.move];
    this.t += dt;
    this.cool -= dt;
    this.steady -= dt;
    this.poise = Math.max(0, this.poise - this.max * POISE * dt * 0.6);
    for (const m of this.men) m.hurt = Math.max(0, m.hurt - dt * 3);
    let speed = 0, way = f.a;
    if (this.phase === 'walk') {
      const straight = g.arena.path(f.x, f.y, p.x, p.y), open = straight && g.arena.clear(f.x, f.y, p.x, p.y);
      // Someone squeezed into a gap no route leads to is still somewhere it can see: it goes straight for them.
      way = straight || g.arena.steps(f.x, f.y) >= LOST ? to : g.arena.heading(f.x, f.y);
      // Only something in between keeps it walking once it is this close: standing off across a log would never end.
      speed = !open || d > girth(f, to) + 16 ? this.speed : 0;
      // It never keeps anyone waiting, but only runs while it can't be seen.
      if (!g.seen(f)) speed = Math.max(speed, 185);
      f.a = turn(f.a, way, dt * (2.1 + this.lost * 0.5));
      // Standing behind it is no refuge while the third man is there: he doesn't wait for the bear.
      this.behind = this.has('saw') && this.back(f, g, angleTo(f.a, to)) ? this.behind + dt : 0;
      const next = this.behind > 0.22 ? 'saw' : this.cool <= 0 && g.attackers() < 2 ? this.choose(f, g, d, angleTo(f.a, to)) : undefined;
      if (next && p.safe < MOVES[next].tell) { this.behind = 0; this.move = this.last = next; this.to('tell'); this.met = false; this.sign(f, g, 'tell'); speed = 0; }
    } else if (this.phase === 'tell') {
      const left = blow.tell - this.t;
      if (this.move === 'pike' || this.move === 'charge') {
        if (left > LOCK[this.move]) this.aim = this.move === 'pike' ? this.line(f, p.x, p.y) : to;
        f.a = turn(f.a, this.aim, dt * (this.move === 'charge' ? 6 : 1.6));
      } else if (this.move === 'maul' && left > 0.2) f.a = turn(f.a, to, dt * 3);
      if (left <= 0) { if (this.move === 'charge') f.a = this.aim; this.to('strike'); this.sign(f, g, 'strike', this.move === 'pike' ? this.aim : f.a); }
    } else if (this.phase === 'strike') {
      this.strike(f, g, dt);
    } else if (this.t > (this.phase === 'reel' ? 1.35 : blow.rest * 0.86 ** this.visit)) {
      this.cool = Math.max(0.3, 0.9 - this.lost * 0.12 - this.visit * 0.15);
      this.to('walk');
    }
    // Other weapons, and the way attacks are shared out, read these two.
    f.windup = this.phase === 'tell' ? Math.max(0.001, blow.tell - this.t) : 0;
    f.lunge = this.phase === 'strike' ? 0.1 : 0;
    f.stagger = f.swipe = 0;
    if (this.phase !== 'strike') this.walk(f, g, dt, way, speed);
    this.shoulder(f, g);
    f.step += Math.hypot(f.vx, f.vy) * dt * 0.05;
  }
  private walk(f: Foe, g: Game, dt: number, way: number, speed: number) {
    // Heavy: shoves and hooks only ever rock it.
    const k = Math.min(1, dt * 5), drag = f.hooked > 0 ? 0.6 : 1, footing = g.arena.footing(f.x, f.y, true);
    // It goes where it faces, and slows to come round.
    const on = speed * drag * Math.max(0.15, Math.cos(angleTo(f.a, way)));
    f.vx += (Math.cos(f.a) * on - f.vx) * k;
    f.vy += (Math.sin(f.a) * on - f.vy) * k;
    f.x += f.vx * dt * footing;
    f.y += f.vy * dt * footing;
    if (Math.hypot(f.x - f.sx, f.y - f.sy) > 40 || speed === 0) { f.sx = f.x; f.sy = f.y; f.stuck = 0; } else f.stuck += dt;
    if (f.stuck > 0.5) this.squeeze = 1.2;
    this.squeeze -= dt;
    this.wide += clamp((this.squeeze > 0 ? SQUEEZED : GIRTH) - this.wide, -dt * 30, dt * 12);
    g.arena.push(f, this.wide, true, true);
  }
  /** Nobody walks through a bear. */
  private shoulder(f: Foe, g: Game) {
    const p = g.player;
    if (p.dodge > 0 || p.rush > 0) return;
    const c = Math.cos(f.a), s = Math.sin(f.a), dx = p.x - f.x, dy = p.y - f.y, on = clamp(dx * c + dy * s, -30, 30), ox = dx - c * on, oy = dy - s * on, gap = Math.hypot(ox, oy) || 1, min = 38;
    if (gap >= min) return;
    p.x += ox / gap * (min - gap);
    p.y += oy / gap * (min - gap);
    g.arena.push(p, 12);
  }
  /** Which way the pike has to point to pass through a spot. */
  private line(f: Foe, x: number, y: number) { const h = this.hand(f); return Math.atan2(y - h.y, x - h.x); }
  /** Where the pike starts from. */
  hand(f: Foe) { const m = this.men[1], c = Math.cos(f.a), s = Math.sin(f.a); return { x: f.x + m.x * c - m.y * s, y: f.y + m.x * s + m.y * c }; }
  private rump(f: Foe, x: number, y: number) { return Math.hypot(x - f.x + Math.cos(f.a) * RUMP, y - f.y + Math.sin(f.a) * RUMP); }

  /** Whether a blow can get from a spot to the player. Pressing up against a corner is never a way to be left alone. */
  private reach(g: Game, from: { x: number; y: number }) { const p = g.player; return g.arena.clear(from.x, from.y, p.x, p.y) || g.arena.path(from.x, from.y, p.x, p.y); }
  private back(f: Foe, g: Game, off: number) { const p = g.player; return Math.abs(off) > ARC.saw[0] + 0.2 && this.rump(f, p.x, p.y) < 66 && this.reach(g, f); }
  /** Whatever could reach the player from here. It avoids doing the same thing twice in a row. */
  private choose(f: Foe, g: Game, d: number, off: number): Move | undefined {
    const can: Move[] = [];
    if (!this.reach(g, f)) return undefined;
    if (d < 106 && Math.abs(off) < 0.6) can.push('maul');
    if (this.has('axe') && d < 96 && off > ARC.axe[0] + 0.2 && off < ARC.axe[1] - 0.2) can.push('axe');
    if (this.has('pike') && d > 86 && d < 152 && Math.abs(off) < 1) can.push('pike');
    // From far off it charges to close in. Up close it runs you over once it has tried something else.
    if ((d > 175 || this.last === 'maul' || this.last === 'axe') && d < 400 && Math.abs(off) < 1.2 && this.lane(f, g, d)) can.push('charge');
    if (!can.length) return undefined;
    const fresh = can.filter((m) => m !== this.last), from = fresh.length ? fresh : can;
    return from[Math.floor(g.rng.next() * from.length)];
  }
  /** Whether there is room to run at the player. */
  private lane(f: Foe, g: Game, d: number) {
    const p = g.player, nx = -(p.y - f.y) / d * 16, ny = (p.x - f.x) / d * 16;
    return [-1, 1].every((s) => g.arena.path(f.x + nx * s, f.y + ny * s, p.x + nx * s, p.y + ny * s));
  }

  private strike(f: Foe, g: Game, dt: number) {
    const p = g.player, { move } = this, blow = MOVES[move], at = clamp(this.t / blow.strike, 0, 1), before = clamp((this.t - dt) / blow.strike, 0, 1);
    let hit = false;
    f.vx = f.vy = 0;
    if (move === 'maul' || move === 'charge') {
      const v = move === 'maul' ? MAUL_STEP / blow.strike : CHARGE, bx = f.x, by = f.y;
      f.vx = Math.cos(f.a) * v; f.vy = Math.sin(f.a) * v;
      f.x += f.vx * dt; f.y += f.vy * dt;
      g.arena.push(f, this.wide, true, true);
      const dx = p.x - f.x, dy = p.y - f.y, ahead = dx * Math.cos(f.a) + dy * Math.sin(f.a), wide = Math.abs(dy * Math.cos(f.a) - dx * Math.sin(f.a));
      if (move === 'maul') hit = Math.hypot(dx, dy) < REACH.maul && Math.abs(angleTo(f.a, Math.atan2(dy, dx))) < 0.95;
      else {
        hit = wide < WIDTH.charge && ahead > -34 && ahead < 72;
        // Something solid in the way ends it, and leaves it wide open.
        if (!hit && (f.x - bx) * Math.cos(f.a) + (f.y - by) * Math.sin(f.a) < v * dt * 0.45) { this.sign(f, g, 'crash'); this.to('reel'); return; }
        if (ahead < -110) this.t = blow.strike;
      }
    } else if (move === 'pike') {
      const h = this.hand(f), dx = p.x - h.x, dy = p.y - h.y, c = Math.cos(this.aim), s = Math.sin(this.aim), on = dx * c + dy * s;
      hit = on > 0 && on < REACH.pike * Math.min(1, at * 1.5) && Math.abs(dy * c - dx * s) < WIDTH.pike && this.reach(g, h);
    } else {
      const arc = ARC[move], off = angleTo(f.a, Math.atan2(p.y - f.y, p.x - f.x)), near = move === 'axe' ? Math.hypot(p.x - f.x, p.y - f.y) < REACH.axe : this.rump(f, p.x, p.y) < REACH.saw;
      const [from, to] = arc, now = [from + (to - from) * before - 0.12, from + (to - from) * at + 0.12] as const;
      hit = near && inside(off, now) && this.reach(g, f);
    }
    if (hit && !this.met && p.safe <= 0) {
      this.met = true;
      this.sign(f, g, 'land');
      g.hurt(blow.damage, Math.atan2(p.y - f.y, p.x - f.x));
      if (move === 'charge') this.t = blow.strike;
    }
    if (this.t < blow.strike) return;
    if (!this.met) this.sign(f, g, 'miss');
    this.to('rest');
  }

  /** Takes a hit. All of it counts against the bear, and the nearest man on that side feels it too. */
  struck(f: Foe, g: Game, h: Hit) {
    if (f.hp <= 0) return;
    f.hp -= h.n;
    const at = this.touched(f, g, h), left = this.men.filter((m) => !m.gone);
    if (!h.dot) {
      f.flash = 0.09;
      g.emit({ t: 'wound', x: at.x, y: at.y, a: h.a, heavy: h.zone === 'head' });
    }
    if (!h.dot && !h.light) {
      f.vx += Math.cos(h.a) * (h.push ?? 190) * 0.12;
      f.vy += Math.sin(h.a) * (h.push ?? 190) * 0.12;
      if (this.steady <= 0 && (this.poise += h.n) > this.max * POISE) {
        this.poise = 0;
        this.steady = STEADY;
        if (this.phase !== 'strike') { this.sign(f, g, 'flinch', h.a); this.to('reel'); this.t = 0.75; }
      }
    }
    if (f.hp <= 0) { this.sign(f, g, 'fall', h.a); this.fall(f, g, h); return; }
    if (!left.length) return;
    const far = (m: Man) => Math.hypot(m.x - at.fx, m.y - at.fy), man = left.reduce((a, b) => far(b) < far(a) ? b : a);
    man.hp -= h.n;
    if (!h.dot) man.hurt = 1;
    if (man.hp <= 0) this.tear(f, g, man, h);
  }
  /** Where a hit landed, in the world and in the bear's own frame. */
  private touched(f: Foe, g: Game, h: Hit) {
    const p = g.player, from = h.blade ? Math.atan2(p.y - f.y, p.x - f.x) : h.a + Math.PI, r = girth(f, from), off = h.blade || h.dot ? 0 : h.side;
    const x = Math.cos(from) * r * 0.8 + Math.sin(h.a) * off, y = Math.sin(from) * r * 0.8 - Math.cos(h.a) * off, c = Math.cos(f.a), s = Math.sin(f.a);
    return { x: f.x + x, y: f.y + y, fx: x * c + y * s, fy: y * c - x * s };
  }
  private tear(f: Foe, g: Game, man: Man, h: Hit) {
    man.gone = true;
    man.hp = 0;
    g.scrip += PAY.man;
    const c = Math.cos(f.a), s = Math.sin(f.a), x = f.x + man.x * c - man.y * s, y = f.y + man.x * s + man.y * c;
    g.emit({ t: 'haul', what: 'torn', job: man.job, move: this.move, x, y, a: h.a });
    // He dies like anyone else, so bodies burst and a kill's upgrades go off. He lands clear of the bear, where shards can fly back into it.
    const out = girth(f, h.a) + 14;
    g.arsenal.killed({ ...f, x: f.x + Math.cos(h.a) * out, y: f.y + Math.sin(h.a) * out }, h.blade);
    if (this.phase !== 'strike' || this.move !== 'charge') this.to('reel');
  }
  private fall(f: Foe, g: Game, h: Hit) {
    g.scrip += PAY.bear;
    for (const s of [-1, 1]) { const b = { x: f.x + Math.cos(f.a + s * 1.57) * 40, y: f.y + Math.sin(f.a + s * 1.57) * 40 }; g.arena.push(b, 12); g.bandages.push(b); }
    g.kill(f, h.a, h.blade, false);
  }
}

/** The bear's mind, if this is the bear. */
export const bear = (f: Foe) => f.boss as Haul;

/** Brings the boss in as its round begins. */
export function arrive(g: Game) {
  const visit = Math.floor(g.round / 10) - 1, max = INFECTED.haul.hp * (1 + 0.9 * visit);
  // It is long, so it needs to be further out than anything else before none of it shows.
  let at: { x: number; y: number } | undefined;
  for (let i = 0; i < 40; i++) {
    const q = g.hidden(GIRTH);
    if (!q) continue;
    at = q;
    if ([[70, 0], [-70, 0], [0, 70], [0, -70]].every(([x, y]) => !g.seen({ x: q.x + x, y: q.y + y }))) break;
  }
  if (!at) return false;
  const f: Foe = {
    kind: 'haul', ...at, vx: 0, vy: 0, a: Math.atan2(g.player.y - at.y, g.player.x - at.x), hp: max, step: 0, trait: g.rng.next(),
    arms: [true, true], legs: [true, true], crawling: false, flash: 0, stagger: 0, windup: 0, lunge: 0, swipe: 0, cool: 0, risen: false, mode: 0, clock: 0, tx: 0, ty: 0, sx: at.x, sy: at.y, stuck: 0,
    burn: 0, heat: 0, scorch: 0, bleed: 0, barbs: 0, rot: 0, hooked: 0, ache: 0, boss: new Haul(visit, max),
  };
  g.foes.push(f);
  g.emit({ t: 'haul', what: 'come', move: 'maul', x: f.x, y: f.y, a: f.a });
  return true;
}
/** Watches the rounds, and brings in the map's own boss on every tenth. */
export function watch(g: Game) {
  let came = g.round;
  const bring = g.arena.map.cast?.boss === 'diver' ? surface : arrive;
  return () => { if (g.round > came && !g.solo && (!bossRound(g.round) || bring(g))) came = g.round; };
}
export type HaulEvent = Extract<Event, { t: 'haul' }>;
