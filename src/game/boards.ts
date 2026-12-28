import type { Sound } from '../core/audio';
import { across } from '../map/holds';
import type { Block, Opening } from '../map/world';
import { place } from './art';
import type { Event, Foe, Game } from './game';
import { INFECTED, type Want } from './infected';
import type { Canvas, Part, Use } from './parts';

/** Boards across one doorway or gap. */
export interface Hold extends Opening {
  /** How many are up, from 0 to 3, and how far the next one to go has been worked loose. */
  planks: number; wear: number;
  /** How hard it is being torn at, added up as each of them has its turn. */
  hands: number;
  /** What stops people while any are up. */
  block: Block;
  /** Torn off since it was last whole, so their ends still hang from the posts. */
  stubs: number;
}
export const PLANKS = 3;
/** Seconds to put one up, and for one infected to tear one off. A crowd is quicker, up to a point. */
export const NAIL = 1, TEAR = 2.6;
const CROWD = 2.4, EXTRA = 0.5;
/** How near he has to stand to work on them, how near is too near while something is on the other side, and how close is touching them. */
const REACH = 46, GRAB = 52, TOUCH = 22;
/** How long he leans on them before it is plain he wants through, and how long after the last nail before they can be pulled down again without that. */
const LEAN = 0.18, PAUSE = 1.2;
/** Whatever is small enough to get through where one is missing. */
const SMALL: ReadonlySet<string> = new Set(['hound', 'rat']);
/** Not much good at tearing wood. */
const WEAK = 0.35;
const DEEP = 6;
/** How many torn boards are left lying about. */
const LITTERED = 40;

/**
 * Doorways and gaps that can be boarded up, and everything that happens to the boards. Putting them up is free and earns
 * nothing. The infected tear them off one at a time, and anyone in the way of an arm that comes through gets hold of him.
 */
export class Boards implements Part {
  readonly holds: Hold[];
  private up: Hold[] = [];
  /** What he is nailing shut, and for how long. */
  private job?: { h: Hold; t: number };
  private lean = 0;
  private pause = 0;
  private reaching = new WeakMap<Foe, Hold>();
  private slipping = new WeakSet<Foe>();
  private torn: { x: number; y: number; a: number; k: number }[] = [];
  private heard: { what: 'nail' | 'crack' | 'smash' | 'scrape'; x: number; y: number; k: number }[] = [];
  private scratch = 0;
  constructor(private g: Game) {
    this.holds = (g.arena.map.openings ?? []).map((o) => ({ ...o, planks: 0, wear: 0, hands: 0, stubs: 0, block: { kind: 'boards', x: o.x, y: o.y, r: 0, hw: o.wide / 2, hh: DEEP, a: o.a, low: true, boards: true } }));
  }

  // --- the player ---
  /** The boards he could work on from here. */
  private get by(): Hold | undefined {
    const p = this.g.player;
    let best: Hold | undefined, d = REACH;
    for (const h of this.holds) { if (Math.abs(h.x - p.x) > 130 || Math.abs(h.y - p.y) > 130) continue; const k = across(h, p).d; if (k < d) { d = k; best = h; } }
    return best;
  }
  /** He is up against boards and pushing, so getting them out of the way comes before anything else there. */
  get urgent() { return this.lean > LEAN && !!this.by?.planks; }
  use(): Use | undefined {
    const h = this.by, { g } = this;
    if (!h || g.aboard) return undefined;
    if (this.urgent || (h.planks === PLANKS && this.pause <= 0)) return { label: 'Pull the boards down', act: () => this.pull(h) };
    if (h.planks === PLANKS || g.load || g.bound) return undefined;
    const label = h.gap ? 'Board up the gap' : 'Board up the doorway';
    return { label: this.job ? 'Boarding up...' : label, act: () => { this.job ??= { h, t: 0 }; } };
  }
  /** Takes every board down at once. Nothing can stop him doing it. */
  pull(h: Hold) {
    this.job = undefined;
    this.lean = 0;
    while (h.planks) this.off(h, 1, 'pull');
    h.stubs = 0;
  }
  /** Puts one up. */
  add(h: Hold) {
    if (h.planks >= PLANKS) return;
    if (!h.planks) { this.g.arena.raise(h.block); this.up.push(h); }
    h.planks++;
    h.stubs = Math.max(0, h.stubs - 1);
    this.heard.push({ what: 'nail', x: h.x, y: h.y, k: 2 });
  }
  private off(h: Hold, side: number, how: 'pull' | 'tear' | 'smash') {
    const { rng } = this, along = (rng() - 0.5) * h.wide * 0.6, out = side * (16 + rng() * 26);
    this.torn.push({ x: h.x + Math.cos(h.a) * along - Math.sin(h.a) * out, y: h.y + Math.sin(h.a) * along + Math.cos(h.a) * out, a: h.a + (rng() - 0.5) * 1.6, k: rng() });
    if (this.torn.length > LITTERED) this.torn.shift();
    h.planks--;
    h.wear = 0;
    h.stubs = Math.min(PLANKS, h.stubs + 1);
    if (!h.planks) { this.up.splice(this.up.indexOf(h), 1); this.g.arena.drop(h.block); }
    if (how !== 'smash') this.heard.push({ what: how === 'tear' ? 'crack' : 'scrape', x: h.x, y: h.y, k: 1 });
  }
  /** Only for looks, so that what is left lying about never changes how a run goes. */
  private rng = Math.random;
  private work(dt: number) {
    const { g } = this, p = g.player, job = this.job;
    this.pause = Math.max(0, this.pause - dt);
    // Walking into them, and held there.
    const near = this.up.find((h) => { const k = across(h, p); return Math.abs(k.off) < TOUCH && k.d < TOUCH && (Math.cos(h.a) * p.vy - Math.sin(h.a) * p.vx) * -Math.sign(k.off) > 55; });
    this.lean = near ? this.lean + dt : 0;
    if (!job) return;
    const { h } = job, k = across(h, p);
    if (k.d > REACH + 8 || p.dodge > 0 || p.rush > 0 || g.arsenal.cool > 0 || g.load || g.bound || g.aboard || h.planks >= PLANKS) { this.job = undefined; return; }
    // Nobody nails himself into the frame.
    const clear = DEEP + 13, inside = Math.abs(k.along) < h.wide / 2 + 12 && Math.abs(k.off) < clear;
    if (!h.planks && inside) { const s = Math.sign(k.off || 1), step = Math.min(clear - Math.abs(k.off) + 0.1, 80 * dt); p.x -= Math.sin(h.a) * s * step; p.y += Math.cos(h.a) * s * step; }
    const was = job.t;
    job.t = Math.min(NAIL, job.t + dt);
    for (const blow of [0.3, 0.62]) if (was < blow && job.t >= blow) { this.heard.push({ what: 'nail', x: h.x, y: h.y, k: 1 }); g.makeNoise(170); }
    if (job.t < NAIL || (!h.planks && (inside || g.foes.some((f) => across(h, f).d < DEEP + INFECTED[f.kind].radius)))) return;
    this.add(h);
    job.t = 0;
    if (h.planks === PLANKS) { this.job = undefined; this.pause = PAUSE; }
  }

  update(dt: number) {
    this.work(dt);
    const { g } = this;
    for (const h of [...this.up]) {
      // A boss doesn't slow down for them.
      const big = g.foes.find((f) => f.boss && !f.led && across(h, f).d < INFECTED[f.kind].radius + DEEP + 12);
      if (big) {
        const side = -Math.sign(across(h, big).off || 1);
        while (h.planks) this.off(h, side, 'smash');
        this.heard.push({ what: 'smash', x: h.x, y: h.y, k: 1 });
        continue;
      }
      if (!h.hands) continue;
      h.wear += dt / TEAR * Math.min(CROWD, 1 + (h.hands - 1) * EXTRA);
      h.hands = 0;
      if ((this.scratch -= dt) <= 0) { this.scratch = 0.34; this.heard.push({ what: 'scrape', x: h.x, y: h.y, k: 0.5 }); }
      if (h.wear >= 1) this.off(h, Math.sign(across(h, g.player).off || 1), 'tear');
    }
  }

  // --- the infected ---
  /** Whether it is getting through where a board is missing. */
  slips(f: Foe) { return this.slipping.has(f); }
  /** What an infected does about boards in its way, given where it wants to go. */
  meet(f: Foe, want: Want, dt: number): Want {
    if (f.windup <= 0) this.reaching.delete(f);
    if (!this.up.length) return want;
    this.slipping.delete(f);
    const def = INFECTED[f.kind], p = this.g.player;
    let h: Hold | undefined, k = { along: 0, off: 0, d: Infinity };
    for (const o of this.up) { if (Math.abs(o.x - f.x) > 130 || Math.abs(o.y - f.y) > 130) continue; const q = across(o, f); if (q.d < k.d) { k = q; h = o; } }
    if (!h || k.d > def.radius + DEEP + 26) return want;
    if (SMALL.has(f.kind) && h.planks < PLANKS) { this.slipping.add(f); return want; }
    if (k.d > def.radius + DEEP + 7 || f.stagger > 0 || f.windup > 0 || f.lunge > 0) return want;
    const side = Math.sign(k.off || 1), into = h.a - side * Math.PI / 2, q = across(h, p), held = Math.hypot(p.x - f.x, p.y - f.y) < GRAB && q.off * side < 0 && Math.abs(q.along) < h.wide / 2 + 8;
    // Anyone right behind them can be reached through the gaps.
    if (held && f.cool <= 0 && (f.arms[0] || f.arms[1]) && !f.crawling && !SMALL.has(f.kind) && this.g.mayAttack() && p.safe < def.windup) {
      this.reaching.set(f, h);
      this.g.windUp(f, def.windup);
      return { a: Math.atan2(p.y - f.y, p.x - f.x), speed: 0 };
    }
    // It is only a matter of time, so nothing here climbs over them or gives up and tries somewhere else.
    if (held || Math.cos(want.a - into) > 0) { f.stuck = 0; f.sx = f.x; f.sy = f.y; }
    if (!held && (want.speed <= 0 || Math.cos(want.a - into) < 0.25)) return want;
    h.hands += SMALL.has(f.kind) || f.crawling || !(f.arms[0] || f.arms[1]) ? WEAK : 1;
    if ((f.step * 1.7 + f.trait * 5) % 2 < 0.35 && f.swipe <= 0) f.swipe = 0.16;
    f.step += dt * 2;
    return { a: into, speed: 0 };
  }
  /** Finishes an arm coming through the gaps. Says whether that is what this attack was. */
  grab(f: Foe) {
    const h = this.reaching.get(f), p = this.g.player;
    if (!h) return false;
    this.reaching.delete(f);
    if (!h.planks) return false;
    const a = Math.atan2(p.y - f.y, p.x - f.x), hit = Math.hypot(p.x - f.x, p.y - f.y) < GRAB && p.safe <= 0;
    f.a = a; f.swipe = 0.16; f.cool = 1; f.stagger = 0.5;
    this.g.emit({ t: 'strike', x: f.x, y: f.y, a, hit });
    if (hit) this.g.hurt(INFECTED[f.kind].damage, a);
    return true;
  }
  react(e: Event) { if (e.t === 'death') this.job = undefined; }

  sounds(sound: Sound) {
    const p = this.g.player;
    for (const s of this.heard.splice(0)) {
      const pan = Math.max(-1, Math.min(1, (s.x - p.x) / 300)), v = Math.max(0, 1 - Math.hypot(s.x - p.x, s.y - p.y) / 720) * s.k;
      if (v <= 0.02) continue;
      if (s.what === 'nail') { sound.burst('bandpass', 1500, 0.05, 0.5 * v, pan, 700); sound.tone('triangle', 330, 170, 0.09, 0.3 * v, pan); }
      else if (s.what === 'scrape') sound.burst('bandpass', 900 + Math.random() * 500, 0.16, 0.35 * v, pan, 500, 0, true);
      else { const big = s.what === 'smash' ? 1.8 : 1; sound.burst('highpass', 1700, 0.06, 0.6 * v * big, pan, 900); sound.burst('bandpass', 620, 0.2 * big, 0.7 * v * big, pan, 210); sound.tone('triangle', 190, 70, 0.16 * big, 0.5 * v * big, pan); }
    }
  }
  below({ gfx, yard }: Canvas) {
    const seen = (x: number, y: number) => x > yard.x - 100 && y > yard.y - 100 && x < yard.x + gfx.width + 100 && y < yard.y + gfx.height + 100;
    for (const t of this.torn) if (seen(t.x, t.y)) place(gfx, t.k < 0.5 ? 'tornPlank0' : 'tornPlank1', t.x - yard.x, t.y - yard.y, t.a, 0, {});
    for (const h of this.up) if (h.gap && seen(h.x, h.y)) for (let i = 0; i < h.planks; i++) place(gfx, (['barrier0', 'barrier1', 'barrier2'] as const)[i], h.x - yard.x + this.shake(h, i), h.y - yard.y, h.a, 0, { sx: h.wide / 128, sy: 1 });
  }
  above({ gfx, yard, cam }: Canvas) {
    if (cam !== yard && (cam.x !== yard.x || cam.y !== yard.y)) return;
    for (const h of this.holds) {
      if (h.gap || (!h.planks && !h.stubs)) continue;
      const x = h.x - cam.x, y = h.y - cam.y;
      if (x < -100 || y < -100 || x > gfx.width + 100 || y > gfx.height + 100) continue;
      const wide = h.wide > 112, k = h.wide / (wide ? 130 : 84), c = Math.cos(h.a), s = Math.sin(h.a);
      if (h.stubs) for (const end of h.stubs > 1 ? [-1, 1] : [1]) place(gfx, 'nailStub', x + c * end * (h.wide / 2 + 4), y + s * end * (h.wide / 2 + 4), h.a + (end < 0 ? Math.PI : 0), 0, {});
      for (let i = 0; i < h.planks; i++) place(gfx, (wide ? ['nailedWide0', 'nailedWide1', 'nailedWide2'] as const : ['nailed0', 'nailed1', 'nailed2'] as const)[i], x + this.shake(h, i), y, h.a, 0, { sx: k, sy: 1 });
    }
  }
  /** The next one to go rattles while it is being worked loose. */
  private shake(h: Hold, i: number) { return h.wear > 0 && i === h.planks - 1 ? Math.sin(h.wear * 90) * 1.3 * h.wear : 0; }
}
