import type { Sound } from '../core/audio';
import { Rng, clamp } from '../core/math';
import type { Game } from './game';
import type { Canvas, Part } from './parts';
import type { Paint } from '../map/world';

/** Seconds between one strike and the next, how long its thunder takes to arrive, and how long it rolls. */
export const STRIKE = { every: [15, 30], after: [0.7, 2.2], rolls: [4, 5.5] } as const;
/** How hard it rains: as a rule, and on the rounds when other maps have their fog close in. */
export const RAIN = { usual: 0.7, worst: 1 };
/** How loud thunder has to be, from 0 to 1, to hide the noise the player makes. */
export const HIDES = 0.4;
/** How long a flash is on screen, in seconds. */
export const FLASH = 0.9;
/** How much softer flashes keep of one. */
const SOFT = 0.42;

const ease = (k: number) => { const c = clamp(k, 0, 1); return c * c * (3 - 2 * c); };
/**
 * How bright a flash is, from 0 to 1, so long after it began. It strikes twice, never more, and then fades, which leaves
 * time to look round. The soft one is dimmer, swells instead of striking, and does it once.
 */
export function flash(t: number, soft = false) {
  if (t < 0 || t >= FLASH) return 0;
  const end = 1 - ease((t - 0.55) / (FLASH - 0.55));
  if (soft) return SOFT * ease(t / 0.18) * Math.exp(-Math.max(0, t - 0.2) * 2.6) * end;
  const first = Math.min(1, t / 0.034) * Math.exp(-Math.max(0, t - 0.05) * 13), second = 0.85 * ease((t - 0.15) / 0.05) * Math.exp(-Math.max(0, t - 0.22) * 3.6);
  return Math.max(first, second) * end;
}
/** How loud thunder is, from 0 to 1, so long after it is first heard: a crack, then a roll that heaves and dies away. */
export function roll(t: number, long: number, seed = 0) {
  if (t < 0 || t >= long) return 0;
  const k = t / long, heave = 0.86 + 0.14 * Math.sin(t * 4.1 + seed) * Math.sin(t * 2.3 + seed * 2);
  return Math.min(1, t / 0.05) * (1 - 0.35 * k) * heave * (1 - ease((k - 0.68) / 0.32));
}

interface Strike { age: number; after: number; long: number; seed: number; /** Which way the light comes from. */ a: number }

/** A thunderstorm: rain, lightning, and thunder to shoot under. A map without that weather has none of it. */
export class Storm implements Part {
  /** From 0 to 1, how hard it is raining. */
  rain = RAIN.usual;
  /** The last strike, until its thunder is over. */
  strike?: Strike;
  /** Its own chances, so nothing else in a run is changed by the weather. */
  private readonly rng: Rng;
  private wait: number;
  private readonly slant: number;
  /** How far rain and thunder have drawn back to let a warning through. */
  private hush = 0;
  /** From 0 to 1, how far inside he is by the sound of the rain, and where that is heading. */
  private indoors = 0;
  private inward = 0;
  private look = 0;
  /** The game's clock when last drawn, and the real time it last moved. */
  private seen = { time: -1, at: 0 };
  private readonly on: boolean;
  private readonly roofs;
  constructor(private g: Game) {
    const { map } = g.arena;
    this.on = map.weather === 'storm';
    this.rng = new Rng((map.start.x * 7919 + map.start.y * 104729) | 0);
    this.wait = this.rng.range(6, 12);
    this.slant = this.rng.range(0.16, 0.34) * (this.rng.chance(0.5) ? 1 : -1);
    this.roofs = this.on ? map.paint.filter((p) => p.roof) : [];
  }
  /** Brings the next strike on now. */
  begin() { if (this.on) this.wait = 0; }
  /** How loud the thunder is. */
  get thunder() { const s = this.strike; return s ? roll(s.age - s.after, s.long, s.seed) : 0; }
  update(dt: number) {
    if (!this.on) return;
    const { g, rng } = this;
    this.rain += clamp((g.thick ? RAIN.worst : RAIN.usual) - this.rain, -dt / 9, dt / 9);
    if (this.strike && (this.strike.age += dt) > this.strike.after + this.strike.long) this.strike = undefined;
    if ((this.wait -= dt) <= 0 && !this.strike) {
      this.strike = { age: 0, after: rng.range(...STRIKE.after), long: rng.range(...STRIKE.rolls), seed: rng.range(0, 6), a: rng.range(0, 6.283) };
      this.wait = rng.range(...STRIKE.every);
    }
    g.deafened = this.thunder > HIDES;
  }
  /** Whether anyone is about to attack. */
  private get warned() { return this.g.parts.some((q) => q.warns?.()) || this.g.foes.some((f) => !f.prop && (f.windup > 0 || f.lunge > 0 || (f.boss?.coil ?? 0) > 0 || !!f.elite?.calling)); }
  /** How much of what is round a spot has a roof over it, from 0 to 1. It changes little by little on the way through a door. */
  private covered(x: number, y: number) {
    const near = this.roofs.filter((p) => Math.abs(p.x - x) < p.hw + 90 && Math.abs(p.y - y) < p.hw + 90);
    if (!near.length) return 0;
    let n = Number(this.under(near, x, y));
    for (let i = 0; i < 16; i++) { const a = i * Math.PI / 4 + (i > 7 ? 0.39 : 0), d = i > 7 ? 80 : 42; n += Number(this.under(near, x + Math.cos(a) * d, y + Math.sin(a) * d)); }
    return ease((n / 17 - 0.1) / 0.6);
  }
  private under(roofs: readonly Paint[], x: number, y: number) {
    return roofs.some((p) => { const c = Math.cos(p.a), s = Math.sin(p.a), dx = x - p.x, dy = y - p.y; return Math.abs(dx * c + dy * s) < p.hw + 6 && Math.abs(dy * c - dx * s) < p.hh + 2; });
  }
  sounds(sound: Sound, dt: number) {
    if (!this.on) return;
    const { g } = this;
    if ((this.look -= dt) <= 0) { this.look = 0.1; this.inward = g.below ? 1 : this.covered(g.player.x, g.player.y); }
    this.indoors += (this.inward - this.indoors) * Math.min(1, dt * 3.5);
    this.hush = this.warned ? Math.min(1, this.hush + dt / 0.06) : Math.max(0, this.hush - dt / 0.7);
    const s = this.strike, late = s ? s.age - s.after : -1;
    sound.weather({ rain: g.below ? 0 : this.rain, thunder: this.thunder, crack: s && late >= 0 && late < 0.5 ? Math.exp(-late * 9) * clamp(1.5 - s.after * 0.5, 0.3, 1) : 0, indoors: this.indoors, hush: this.hush });
  }
  above({ gfx, yard, soft }: Canvas) {
    if (!this.on || this.g.below) return;
    const s = this.strike, now = performance.now();
    if (this.g.time !== this.seen.time) this.seen = { time: this.g.time, at: now };
    // A flash dies away behind a menu, too, or pausing would leave the lights on.
    const still = clamp(1 - (now - this.seen.at - 150) / 300, 0, 1);
    gfx.storm = { x: yard.x, y: yard.y, rain: this.rain, slant: this.slant, flash: s ? flash(s.age, soft) * still : 0, from: s?.a ?? 0 };
  }
}
