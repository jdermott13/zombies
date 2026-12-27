import { angleTo, turn } from '../core/math';
import type { Foe, Game } from './game';
import { INFECTED, connects } from './infected';

/** From this round a few of the crowd come changed: the same body and the same health, with one extra move. */
export const ELITES_FROM = 10;
export const ELITE_PAY = 120;
const FLIGHT = 0.3;
/** The landing spot is fixed this long before it leaves the ground, so moving off it always works. */
const LOCK = 0.12;
const HASTE = 3;
/** Added to the pace of anything roused by a shriek. */
export const HASTENED = 45;

type Act = 'none' | 'crouch' | 'flight' | 'howl' | 'shriek';
/** The extra move of one elite. A Shambler grabs again after a miss, a Runner leaps, a Hound calls its pack and a Listener rouses the rest. */
export class Elite {
  act: Act = 'none';
  t = 0;
  /** How long the current act lasts. */
  long = 1;
  private cool = 1.5;
  private x = 0;
  private y = 0;
  private sprang = false;
  private heard = false;

  /** Runs before its ordinary behaviour. Returns true while the extra move has hold of it. */
  update(f: Foe, g: Game, dt: number): boolean {
    this.cool -= dt;
    if (this.act !== 'none') return this.carryOn(f, g, dt);
    const p = g.player, d = Math.hypot(p.x - f.x, p.y - f.y), sprang = this.sprang;
    this.sprang = f.lunge > 0;
    if (f.kind === 'shambler') {
      // Its first grab has just missed.
      if (sprang && f.lunge <= 0 && f.swipe > 0 && p.safe <= 0 && d < 150) { f.stagger = 0; return this.crouch(f, g, 0.55); }
      return false;
    }
    if (f.stagger > 0 || f.windup > 0 || f.lunge > 0 || f.crawling) return false;
    const heard = f.kind === 'listener' && f.mode === 1, fresh = heard && !this.heard;
    this.heard = heard;
    if (this.cool > 0) return false;
    if (f.kind === 'runner') return d > 105 && d < 215 && g.mayAttack() && p.safe < 0.6 && this.open(f, g) ? this.crouch(f, g, 0.62) : false;
    if (f.kind === 'hound' && d < 420 && g.toSpawn > 0 && g.seen(f)) return this.call(f, g, 'howl', 1.1);
    if (fresh) return this.call(f, g, 'shriek', 0.75);
    return false;
  }
  /** How its body follows a howl or a shriek: below 0 as it draws breath, then 1 while it lets it out. */
  get calling() { const k = this.t / this.long; return this.act !== 'howl' && this.act !== 'shriek' ? 0 : k < 0.24 ? -Math.sin(k / 0.24 * Math.PI / 2) : 1; }
  private open(f: Foe, g: Game) { const p = g.player; return g.arena.clear(f.x, f.y, p.x, p.y) && g.arena.path(f.x, f.y, p.x, p.y); }
  private begin(act: Act, long: number) { this.act = act; this.t = 0; this.long = long; }
  private crouch(f: Foe, g: Game, long: number) {
    this.begin('crouch', long);
    this.cool = 5;
    g.windUp(f, long);
    return true;
  }
  private call(f: Foe, g: Game, act: 'howl' | 'shriek', long: number) {
    this.begin(act, long);
    this.cool = 13;
    g.emit({ t: 'elite', what: act, x: f.x, y: f.y, kind: f.kind });
    return true;
  }

  private carryOn(f: Foe, g: Game, dt: number) {
    const p = g.player, to = Math.atan2(p.y - f.y, p.x - f.x);
    this.t += dt;
    // Any hit that would stop an ordinary attack stops this too.
    if (f.stagger > 0 || (this.act === 'crouch' && f.windup <= 0) || (this.act === 'flight' && f.lunge <= 0)) { this.act = 'none'; return false; }
    if (this.act === 'flight') return this.fly(f, g, dt);
    f.vx *= 1 - Math.min(1, dt * 10);
    f.vy *= 1 - Math.min(1, dt * 10);
    f.x += f.vx * dt;
    f.y += f.vy * dt;
    g.arena.push(f, INFECTED[f.kind].radius, true);
    if (this.act === 'crouch') {
      const left = f.windup = Math.max(0, f.windup - dt);
      if (left > LOCK) { f.a = turn(f.a, to, dt * 9); this.x = p.x; this.y = p.y; }
      if (left > 0) return true;
      f.a = Math.atan2(this.y - f.y, this.x - f.x);
      f.lunge = FLIGHT;
      this.begin('flight', FLIGHT);
      g.emit({ t: 'lunge', x: f.x, y: f.y, kind: f.kind });
      return true;
    }
    f.a = turn(f.a, to, dt * 4);
    if (this.t < this.long) return true;
    if (this.act === 'howl') {
      // They were already on their way, so a call never makes a round longer.
      for (let i = 0; i < 2; i++) if (g.toSpawn > 0 && g.foes.length < 24) g.spawn('hound');
      for (const o of g.foes) if (o.kind === 'hound' && o !== f) { o.mode = 1; o.clock = 0.9; }
    } else for (const o of g.foes) if (o !== f && !o.boss && Math.hypot(o.x - f.x, o.y - f.y) < 380) o.haste = HASTE;
    this.act = 'none';
    return true;
  }
  private fly(f: Foe, g: Game, dt: number) {
    const p = g.player, def = INFECTED[f.kind], left = Math.max(dt, FLIGHT - this.t + dt), far = Math.hypot(this.x - f.x, this.y - f.y);
    // It comes down just short, with its hands on whatever is there.
    const v = Math.max(0, far - 12) / left;
    f.a += angleTo(f.a, Math.atan2(this.y - f.y, this.x - f.x)) * (far > 20 ? 1 : 0);
    f.vx = Math.cos(f.a) * v; f.vy = Math.sin(f.a) * v;
    f.x += f.vx * dt; f.y += f.vy * dt;
    g.arena.push(f, def.radius, true);
    f.lunge = Math.max(0.001, f.lunge - dt);
    const hit = this.t > FLIGHT * 0.5 && connects(f, g) && p.safe <= 0;
    if (!hit && this.t < FLIGHT) return true;
    this.act = 'none';
    this.sprang = false;
    f.lunge = 0; f.swipe = 0.16; f.cool = 1.1; f.stagger = 0.6;
    f.vx *= 0.2; f.vy *= 0.2;
    g.emit({ t: 'strike', x: f.x, y: f.y, a: f.a, hit });
    if (hit) g.hurt(def.damage, Math.atan2(p.y - f.y, p.x - f.x));
    return true;
  }
}
/** Now and then makes a newcomer an elite, never more than a few at once. */
export function promote(f: Foe, g: Game) {
  if (g.round < ELITES_FROM || f.kind === 'haul') return;
  if (g.foes.filter((o) => o.elite).length < 2 + Math.floor((g.round - ELITES_FROM) / 5) && g.rng.chance(0.12)) f.elite = new Elite();
}
