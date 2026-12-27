import { TAU, clamp } from '../core/math';
import type { Arsenal } from './arsenal';
import { half, place } from './art';
import type { Foe, Game } from './game';
import type { Canvas, Part } from './parts';
import { drag } from './upgrades';

/** How far roots spread, how long they last, and how long they take to come up and to wither. */
export const SPREAD = 40, LIFE = 9, RISE = 0.7, WITHER = 1.4;
/** A long round leaves many bodies. Past this many, the oldest roots start to wither. */
export const MAX_ROOTS = 14;
/** Bodies that fall this close together share one patch, which starts its time over. */
const SHARE = 22;

export interface Patch { x: number; y: number; age: number; life: number; seed: number }

/** Root Rot. It only ever slows walking: warnings, leaps and blows keep their timing, and the player steps over it all. */
export class Roots {
  patches: Patch[] = [];
  private count = 0;

  constructor(private w: Arsenal) {}

  /** Someone has been cut down here. */
  take(f: { x: number; y: number }) {
    if (!this.w.blade.roots) return;
    const near = this.patches.find((q) => q.life > WITHER && Math.hypot(q.x - f.x, q.y - f.y) < SHARE);
    if (near) { near.life = LIFE; return; }
    const full = this.patches.filter((q) => q.life > WITHER);
    if (full.length >= MAX_ROOTS) full.reduce((a, b) => a.life < b.life ? a : b).life = WITHER;
    // Counted, not rolled, so owning it never changes the luck of anything else.
    this.patches.push({ x: f.x, y: f.y, age: 0, life: LIFE, seed: this.count++ * 0.618 % 1 });
  }
  update(dt: number) {
    for (const q of this.patches) { q.age += dt; q.life -= dt; }
    if (this.patches.some((q) => q.life <= 0)) this.patches = this.patches.filter((q) => q.life > 0);
  }
  /** How far up a patch is, from 0 to 1. */
  static up(q: Patch) { return clamp(Math.min(q.age / RISE, q.life / WITHER), 0, 1); }
  /** What is left of someone's walking speed where they stand. */
  slow(f: Foe) {
    if (!this.patches.length) return 1;
    let deep = 0;
    for (const q of this.patches) if (Math.hypot(q.x - f.x, q.y - f.y) < SPREAD) deep = Math.max(deep, Roots.up(q));
    return 1 - (1 - drag(this.w.blade.roots)) * deep;
  }
}

/** Draws the roots flat on the ground: they creep outward as they come up, and curl back in as they wither. */
export class Undergrowth implements Part {
  constructor(private g: Game) {}
  below({ gfx, cam, time }: Canvas) {
    for (const q of this.g.arsenal.roots.patches) {
      const k = Roots.up(q), dry = clamp(1 - q.life / WITHER, 0, 1), spread = (0.25 + 0.75 * (1 - (1 - k) ** 2)) * (SPREAD + 6) / half('roots0').w;
      place(gfx, q.seed < 0.5 ? 'roots0' : 'roots1', q.x - cam.x, q.y - cam.y, q.seed * TAU + Math.sin(time * 0.7 + q.seed * 9) * 0.012, 0, { sx: spread, tall: 0.25 * k, tint: [1 - dry * 0.45, 1 - dry * 0.5, 1 - dry * 0.5] });
    }
  }
}
