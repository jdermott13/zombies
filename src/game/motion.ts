import { clamp } from '../core/math';

export interface Pt { x: number; y: number }
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const ease = (t: number) => { const k = clamp(t, 0, 1); return k * k * (3 - 2 * k); };

/** A value that chases its target the way a body does: it lags, overshoots a little and settles. It can never jump. */
export class Spring {
  v = 0;
  constructor(public x = 0) {}
  /** `quick` is how fast it reacts; `damp` below 1 lets it overshoot. */
  to(target: number, dt: number, quick: number, damp = 1) {
    // Small steps keep a fast spring from shaking itself apart.
    const n = Math.max(1, Math.ceil(quick * dt / 0.2)), h = dt / n;
    for (let i = 0; i < n; i++) {
      this.v += ((target - this.x) * quick * quick - this.v * 2 * damp * quick) * h;
      this.x += this.v * h;
    }
    return this.x;
  }
  set(x: number) { this.x = x; this.v = 0; }
}
export class Spring2 implements Pt {
  private sx: Spring;
  private sy: Spring;
  constructor(x: number, y: number) { this.sx = new Spring(x); this.sy = new Spring(y); }
  get x() { return this.sx.x; }
  get y() { return this.sy.x; }
  to(p: Pt, dt: number, quick: number, damp = 1) { this.sx.to(p.x, dt, quick, damp); this.sy.to(p.y, dt, quick, damp); }
  set(p: Pt) { this.sx.set(p.x); this.sy.set(p.y); }
}

/** Where the middle joint goes for a limb to reach a point. `side` is which way it bends: 1 clockwise, -1 the other. */
export function joint(s: Pt, h: Pt, l1: number, l2: number, side: number): Pt {
  const dx = h.x - s.x, dy = h.y - s.y, d = clamp(Math.hypot(dx, dy), Math.abs(l1 - l2) + 0.5, l1 + l2 - 0.1), a = Math.atan2(dy, dx), b = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1)) * side;
  return { x: s.x + Math.cos(a + b) * l1, y: s.y + Math.sin(a + b) * l1 };
}

export interface FootPlan extends Pt { /** Feet in the same group may be off the ground together. */ group: number; /** Slower and longer steps than the others, for a limp. */ drag?: number }
export interface Foot extends Pt { /** 0 on the ground, 1 at the top of a step. */ lift: number }
interface Step extends Foot { fx: number; fy: number; t: number }
/**
 * Feet that stay where they are planted while the body moves over them, then step to catch up. Works for any number of
 * legs and any direction of travel, so nothing slides. Positions are in the world.
 */
export class Walker {
  readonly feet: Step[] = [];
  constructor(private plan: readonly FootPlan[]) {}
  update(dt: number, x: number, y: number, a: number, vx: number, vy: number, size: number) {
    const c = Math.cos(a), s = Math.sin(a), pace = Math.hypot(vx, vy), ux = pace > 8 ? vx / pace : 0, uy = pace > 8 ? vy / pace : 0;
    // How far a foot is ahead of the hip it belongs to.
    const ahead = (i: number, hx: number, hy: number) => (this.feet[i].x - hx) * ux + (this.feet[i].y - hy) * uy;
    this.plan.forEach((p, i) => {
      const hx = x + (p.x * c - p.y * s) * size, hy = y + (p.x * s + p.y * c) * size, drag = p.drag ?? 1;
      const f = this.feet[i] ??= { x: hx, y: hy, fx: hx, fy: hy, lift: 0, t: 1 };
      // Steps to the side are shorter than steps ahead.
      const time = clamp(0.26 - pace * 0.0009, 0.1, 0.26) * drag, gone = Math.hypot(f.x - hx, f.y - hy), half = Math.min(22, 9 + pace * 0.09) * size * (1 - 0.4 * Math.abs(uy * c - ux * s));
      if (f.t >= 1) {
        // The other side has to be down, and far enough into its own stride, so the two sides alternate evenly.
        const far = pace > 8 ? half : 3.5, wait = this.feet.some((o, j) => this.plan[j].group !== p.group && (o.t < 1 || (pace > 8 && ahead(j, x + (this.plan[j].x * c - this.plan[j].y * s) * size, y + (this.plan[j].x * s + this.plan[j].y * c) * size) > pace * time / 2 + 1)));
        if (gone > far && (pace <= 8 || ahead(i, hx, hy) < 0 || gone > far * 1.5) && (!wait || gone > far * 1.5)) { f.t = 0; f.fx = f.x; f.fy = f.y; }
      }
      if (f.t < 1) {
        f.t = Math.min(1, f.t + dt / time);
        // Lands ahead of where the body will be, so the next stretch of ground is already covered.
        const k = ease(f.t), left = time * (1 - f.t);
        f.x = mix(f.fx, hx + vx * left + ux * half, k);
        f.y = mix(f.fy, hy + vy * left + uy * half, k);
        f.lift = Math.sin(f.t * Math.PI) / drag;
      } else f.lift = 0;
      // A leg only reaches so far, however fast the body is thrown.
      const d = Math.hypot(f.x - hx, f.y - hy), most = 32 * size;
      if (d > most) { f.x = hx + (f.x - hx) * most / d; f.y = hy + (f.y - hy) * most / d; }
    });
  }
  /** A foot seen from the body: +x forward, +y right, at the size the body was sculpted. */
  local(i: number, x: number, y: number, a: number, size: number): Foot {
    const f = this.feet[i], dx = (f.x - x) / size, dy = (f.y - y) / size, c = Math.cos(a), s = Math.sin(a);
    return { x: dx * c + dy * s, y: dy * c - dx * s, lift: f.lift };
  }
}
