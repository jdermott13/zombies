import type { Sound } from '../core/audio';
import type { Renderer } from '../core/renderer';
import { TAU, angleTo, clamp } from '../core/math';
import { slice, type Tint } from './art';
import { STAB, wait, type Wait } from './beasts';
import { DEAD, Frame, shineOut, type Doing, type Lay, type Parts } from './figures';
import type { Corpse, Foe } from './game';
import type { Look } from './looks';
import { Spring, Spring2, Walker, ease, mix, type Pt } from './motion';

const has = (k: Corpse): Parts => ({ arms: k.foe.arms, legs: k.foe.legs, head: k.head });
const carry = (s: Sound, d: number) => { const near = Math.max(0, 1 - s.far(d) / 620); return { gain: 0.05 + 0.22 * near, cut: 260 + 1100 * near }; };

// --- the Heron ---
const TALL = 1.02;
const LEGS = [{ x: 9, y: -9, group: 0, drag: 1.5 }, { x: 9, y: 9, group: 1, drag: 1.5 }] as const;
export class HeronRig {
  readonly walk = new Walker(LEGS);
  /** Where the head is, seen from the body, and how far to one side the neck bends on its way there. */
  readonly head = new Spring2(60, 0);
  readonly bend = new Spring(1);
  readonly coil = new Spring(0);
  readonly stab = new Spring(0);
  readonly gape = new Spring(0);
  readonly reel = new Spring(0);
  readonly wings = new Spring(0);
  readonly nod = new Spring(0);
  readonly sway = new Spring(0);
  time = 0;
  update(dt: number, f: Foe, now: Doing, m: Wait = wait(f)) {
    this.time += dt;
    this.walk.update(dt, f.x, f.y, f.a, f.vx, f.vy, TALL);
    const pace = Math.hypot(f.vx, f.vy), [l, r] = this.walk.feet, still = m.phase === 'post', w = now.coil, out = m.phase === 'stab', stuck = m.phase === 'stuck';
    this.coil.to(out || stuck ? 0 : w, dt, out ? 50 : 13);
    // It goes out like something let off a spring, and comes back slowly, once the beak is free.
    this.stab.to(out || (stuck && m.t < 0.72) ? 1 : 0, dt, out ? 46 : stuck && m.t < 0.72 ? 60 : 9, 0.9);
    this.gape.to(w > 0.15 && !out ? 0.35 + w * 0.65 : 0, dt, out ? 60 : 12);
    this.reel.to(now.reel, dt, 28);
    // Wings lift off the back as it winds up, spread to steady it, and beat while it pulls.
    this.wings.to(w * 0.75 + (out ? 1.1 : 0) + (stuck ? 0.55 + 0.35 * Math.sin(m.t * 24) * (m.t < 0.72 ? 1 : 0) : 0) + now.reel * 0.8, dt, out ? 34 : 14, 0.6);
    // A walking heron's head stops in the air while the body catches up, then shoots forward.
    const step = pace > 10 && !still ? Math.max(l?.lift ?? 0, r?.lift ?? 0) : 0;
    this.sway.to(((l?.lift ?? 0) - (r?.lift ?? 0)) * 2.2, dt, 10);
    const tug = stuck && m.t < 0.72 ? Math.sin(m.t * 27) * 2.6 : 0;
    this.head.to(out || stuck ? { x: 26, y: 0 } : { x: mix(60 + step * 9 + (still ? 2 : 0), 13, w), y: Math.sin(this.time * 0.6 + f.trait * 9) * (still ? 0.5 : 1.6) * (1 - w) }, dt, 11, 0.75);
    this.bend.to((f.trait > 0.5 ? 1 : -1) * (8 + w * 9) + tug, dt, 14, 0.7);
    this.nod.to(still || w > 0 || out || stuck ? 0 : Math.sin(this.time * 0.8 + f.trait * 21) * 0.3, dt, 9);
  }
}
/** Three points of a bent piece, taken off a curve. */
const curve = (a: Pt, b: Pt, c: Pt, d: Pt, t: number): Pt => { const u = 1 - t, p = u * u * u, q = 3 * u * u * t, r = 3 * u * t * t, s = t * t * t; return { x: a.x * p + b.x * q + c.x * r + d.x * s, y: a.y * p + b.y * q + c.y * r + d.y * s }; };
/** One drawing laid along the whole curve in slices too short to see, so the neck is a single unbroken piece however it bends. */
const NECK = { from: -50, to: 50, n: 34 };
function neck(gfx: Renderer, root: Frame, at: (t: number) => Pt, z: (t: number) => number, tint: Tint) {
  const pts = Array.from({ length: NECK.n + 1 }, (_, i) => root.at(at(i / NECK.n))), run = [0];
  for (let i = 1; i < pts.length; i++) run.push(run[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  const all = run[NECK.n] || 1, where = (d: number) => mix(NECK.from, NECK.to, d / all), step = Math.max(1.5, all / NECK.n);
  for (let i = 0; i < NECK.n; i++) {
    const p = pts[i], q = pts[i + 1], prev = pts[Math.max(0, i - 1)], next = pts[Math.min(NECK.n, i + 2)], mid = (run[i] + run[i + 1]) / 2, over = step * 0.85;
    slice(gfx, 'hrNeck', (p.x + q.x) / 2, (p.y + q.y) / 2, Math.atan2(next.y - prev.y, next.x - prev.x), where(Math.max(0, mid - over)), where(Math.min(all, mid + over)), over * 2, TALL, z((i + 0.5) / NECK.n), tint);
  }
}
/** Where its head is while the neck is fully out, from the body's middle. The point of the beak lies `BEAK` further on. */
const BEAK = 34, OUT = (STAB.to - STAB.lean) / TALL - BEAK;
export function heronHead(rig: HeronRig): Pt { const k = clamp(rig.stab.x, 0, 1.06); return { x: mix(rig.head.x, OUT, k), y: mix(rig.head.y, 0, k) }; }
export function drawHeron(gfx: Renderer, x: number, y: number, f: Foe, rig: HeronRig, whole: Parts, tint: Tint) {
  const root = new Frame(gfx, x, y, f.a, tint, TALL), w = clamp(rig.coil.x, 0, 1), k = clamp(rig.stab.x, 0, 1.06), body = root.turned(rig.reel.x * 0.25, -w * 7 + k * 9, rig.sway.x + rig.reel.x * 3), high = 24 - w * 5 - k * 7;
  LEGS.forEach((home, i) => {
    const s = i ? 1 : -1, p = rig.walk.local(i, f.x, f.y, f.a, TALL), hip = { x: -4 - w * 7 + k * 8, y: s * 4.5 }, foot = { x: p.x + 4, y: p.y };
    // The knee of a bird goes backward, and out.
    root.limb('hrLeg', hip, { x: (hip.x + foot.x) / 2 - 8 - w * 7, y: (hip.y + foot.y) / 2 + s * (3 + w * 5) }, foot, [-24, 23], 5 + p.lift * 5, i === 0);
    // A lifted foot closes.
    root.put('hrFoot', foot.x + 1, foot.y, 1 + p.lift * 7, { rot: s * 0.1, sx: 1 - p.lift * 0.35, sy: 1 - p.lift * 0.6 });
    void home;
  });
  body.put('hrBody', 0, 0, high);
  for (const [i, s] of [[0, -1], [1, 1]] as const) {
    if (!whole.arms[i]) { body.put('stub', 9, s * 9, high + 5, { sx: 0.85, rot: s * 1.3 }); continue; }
    const o = clamp(rig.wings.x, -0.1, 1.4);
    body.put('hrWing', -1 - o * 2, s * (8.4 + o * 9), high + 4 - o * 2, { rot: -s * (0.1 + o * 0.62) * -1, flip: s < 0, sx: 1 + o * 0.12, sy: 1 + o * 0.5 });
  }
  if (w > 0.04 || k > 0.1) body.put('bloom', -4, -2, high + 8, { sx: 0.12 + 0.5 * ease(Math.max(w, k)), rot: f.trait * 6 });
  const h = heronHead(rig), from = { x: 17 - w * 7 + k * 9, y: rig.sway.x * 0.6 }, side = rig.bend.x * (1 - k * 0.94);
  if (!whole.head) { root.put('stub', from.x + 4, from.y, high + 2, { sx: 0.9 }); return; }
  // Folded, the neck doubles back on itself, so from above it is an S. Straight out, it is a spear.
  const c1 = { x: from.x + mix(20, (h.x - from.x) * 0.33, k), y: from.y + side * 1.8 }, c2 = { x: h.x - mix(24, (h.x - from.x) * 0.33, k), y: h.y - side * 1.5 }, back = { x: h.x - 8, y: h.y }, at = (t: number) => curve(from, c1, c2, back, t), up = high + 3 + (1 - k) * (6 + w * 5);
  neck(gfx, root, at, (t) => mix(mix(high + 1, up, ease(t * 1.6)), 9, k * t), tint);
  // Out at full stretch, the point is down in the ground.
  const skull = root.turned(rig.nod.x + side * 0.006 + rig.reel.x * 0.5, h.x, h.y), g = clamp(rig.gape.x, 0, 1.1), z = mix(up + 3, 9, k);
  if (g > 0.02) for (const s of [-1, 1]) skull.put('hrJaw', 9, s * g * 3.4, z - 2, { rot: s * g * 0.2, flip: s < 0 });
  skull.put('hrHead', 4, 0, z, { sy: 1 + g * 0.1 });
  shineOut(gfx, 'heron', f.trait, rig.time, 'head', skull.turned(0, 4, 0), z + 9, 1);
  shineOut(gfx, 'heron', f.trait, rig.time, 'body', body, high + 14, 1);
}
export function drawDeadHeron(gfx: Renderer, x: number, y: number, lay: Lay, flat: number, whole: Parts, tint: Tint) {
  const k = ease(flat), s = lay.pose % 2 ? 1 : -1, f = new Frame(gfx, x, y, lay.a, tint, TALL), z = (1 - k) * 12, lost = !whole.arms[0] || !whole.arms[1];
  f.put(lost ? 'hrDeadCut' : 'hrDead', 0, 0, 0.5 + z, { flip: s < 0, sy: mix(0.55, 1, k), sx: mix(0.8, 1, k) });
  if (whole.head) f.turned((1 - k) * -s * 0.8, 20, 1.5 * s).put('hrLimp', 31, 6 * s, 0.5 + z * 0.6, { flip: s < 0, sx: mix(0.7, 1, k), sy: mix(0.8, 1, k) });
  else f.put('stub', 24, 2 * s, 1 + z, { sx: 0.8 });
}

// --- the Rats ---
const PAWS = [{ x: 6, y: -4.4, group: 0 }, { x: 6, y: 4.4, group: 1 }, { x: -6, y: -5, group: 1 }, { x: -6, y: 5, group: 0 }] as const;
const SMALL = 0.86;
export class RatRig {
  readonly walk = new Walker(PAWS);
  readonly coil = new Spring(0);
  readonly leap = new Spring(0);
  readonly reel = new Spring(0);
  readonly head = new Spring(0);
  readonly tail = new Spring2(0, 0);
  stride = 0;
  time = 0;
  private facing: number | undefined;
  update(dt: number, f: Foe, now: Doing) {
    this.time += dt;
    const pace = Math.hypot(f.vx, f.vy), turned = clamp(angleTo(this.facing ?? f.a, f.a) / dt, -9, 9);
    this.facing = f.a;
    this.walk.update(dt, f.x, f.y, f.a, f.vx, f.vy, SMALL);
    this.stride = (this.stride + pace * dt / 34) % 1;
    this.coil.to(now.leap ? 0 : now.coil, dt, now.leap ? 45 : 20);
    this.leap.to(now.leap ? 1 : 0, dt, now.leap ? 45 : 13);
    this.reel.to(now.reel, dt, 30);
    // Standing, it is all nose: quick small jerks from side to side.
    this.head.to(turned * 0.07 + (pace < 40 ? Math.round(Math.sin(this.time * 3.1 + f.trait * 30) * 1.3) * 0.4 : 0), dt, 20, 0.8);
    this.tail.to({ x: -turned * 1.6, y: -turned * 2.6 + Math.sin(this.time * 6 + f.trait * 30) * 2.4 }, dt, 8, 0.5);
  }
}
export function drawRat(gfx: Renderer, x: number, y: number, f: Foe, rig: RatRig, whole: Parts, tint: Tint) {
  const root = new Frame(gfx, x, y, f.a, tint, SMALL), w = clamp(rig.coil.x, 0, 1), up = clamp(rig.leap.x, 0, 1), run = Math.min(1, Math.hypot(f.vx, f.vy) / 120) * (1 - up), hop = Math.sin(rig.stride * TAU) * run;
  PAWS.forEach((home, i) => {
    const p = rig.walk.local(i, f.x, f.y, f.a, SMALL), fore = i < 2, s = i % 2 ? 1 : -1;
    root.put('rtFoot', clamp(mix(p.x, fore ? 14 : -14, up), home.x - 8, home.x + 8), mix(p.y, home.y, 0.5) + s * w * 2, 1 + p.lift * 2 + up * 5, { rot: s * 0.35 + (fore ? 0 : up * Math.PI * -s * 0.8), sx: 1.05 });
  });
  const long = 1 + hop * 0.12 + up * 0.2 - w * 0.16, body = root.turned(rig.tail.x * 0.008 + rig.reel.x * 0.4, -w * 2.5 + up * 2, 0), rump = -10 * long, high = 1.6 + Math.max(0, hop) * 1.6 + up * 5;
  root.limb('rtTail', { x: rump - w * 2, y: 0 }, { x: rump - 10, y: rig.tail.x * 0.6 + rig.tail.y * 0.3 }, { x: rump - 21 + w * 4, y: rig.tail.y }, [-19, 19], 1.4 + up * 3, f.trait > 0.5);
  body.put('rtBody', 0, 0, high, { sx: long, sy: 1 + w * 0.14 - up * 0.08 });
  if (w > 0.04 || up > 0.1) body.put('bloom', -2, 0, high + 5, { sx: 0.07 + 0.24 * ease(Math.max(w, up)), rot: f.trait * 6 });
  const h = body.turned(rig.head.x, 10 * long + up * 2 - w, 0);
  if (!whole.head) { h.put('stub', -2, 0, high, { sx: 0.45 }); return; }
  h.put('rtHead', 3, 0, high + 0.8 + w * 2.5, { sx: 1 - w * 0.1 });
  shineOut(gfx, 'rat', f.trait, rig.time, 'head', h.turned(0, 3, 0), high + 7 + w * 2.5, 1);
}
export function drawDeadRat(gfx: Renderer, x: number, y: number, lay: Lay, flat: number, whole: Parts, tint: Tint) {
  const k = ease(flat), s = lay.pose % 2 ? 1 : -1, f = new Frame(gfx, x, y, lay.a, tint, SMALL);
  f.put('rtDead', 0, 0, 0.5 + (1 - k) * 6, { flip: s < 0, sy: mix(0.7, 1, k), sx: 1 });
  if (!whole.head) f.put('stub', 16, 0, 4, { sx: 0.5 });
}

export const heron: Look<HeronRig> = {
  rig: () => new HeronRig(),
  move: (rig, dt, f, now) => rig.update(dt, f, now),
  draw: (gfx, x, y, f, rig, tint) => drawHeron(gfx, x, y, f, rig, { arms: f.arms, legs: f.legs, head: true }, tint),
  dead(gfx, x, y, k, rig, lay, age, tint) {
    // The legs give way under it before the rest comes down.
    if (rig && age < 0.12) { drawHeron(gfx, x, y, { ...k.foe, x: k.x, y: k.y, a: k.a }, rig, has(k), DEAD); return; }
    drawDeadHeron(gfx, x, y, lay, Math.min(1, (age - (rig ? 0.12 : 0)) / 0.34), has(k), tint);
  },
  lay: (k) => ({ a: k.a + (k.foe.trait - 0.5) * 0.7, up: false, pose: Math.floor(k.foe.trait * 997) }),
  part: (limb) => limb === 'arm' ? { art: 'hrWing', size: TALL } : limb === 'head' ? { art: 'hrHead', size: TALL } : { art: 'hrLeg', size: TALL },
  pool: 0.85, hide: 9,
  // A dry croak, with the bill clapping shut on it.
  voice(s, pan, d) { const { gain, cut } = carry(s, d); s.tone('sawtooth', 190 + Math.random() * 40, 92, 0.34, gain * 0.9, pan, cut * 1.6); s.burst('bandpass', 1300, 0.04, gain * 2.4, pan, 700, 0.4); s.burst('bandpass', 1250, 0.04, gain * 1.8, pan, 700, 0.5); },
  // The neck drawing back: a creak that climbs, the way a bow does, with clicks that crowd together.
  coil(s, pan, long) { s.tone('triangle', 130, 470, long, 0.26, pan); s.tone('sawtooth', 65, 235, long, 0.12, pan, 900); for (let i = 0; i < 9; i++) s.burst('bandpass', 900 + i * 160, 0.025, 0.34 + i * 0.03, pan, 1600 + i * 120, long * (1 - (1 - i / 9) ** 1.7)); },
};
export const rat: Look<RatRig> = {
  rig: () => new RatRig(),
  move: (rig, dt, f, now) => rig.update(dt, f, now),
  draw: (gfx, x, y, f, rig, tint) => drawRat(gfx, x, y, f, rig, { arms: f.arms, legs: f.legs, head: true }, tint),
  dead: (gfx, x, y, k, _, lay, age, tint) => drawDeadRat(gfx, x, y, lay, Math.min(1, age / 0.22), has(k), tint),
  lay: (k) => ({ a: k.a + (k.foe.trait - 0.5) * 1.6, up: false, pose: Math.floor(k.foe.trait * 997) }),
  part: () => undefined,
  pool: 0.34, hide: 4,
  // Claws on boards, and a squeal now and then.
  voice(s, pan, d) { const { gain } = carry(s, d); for (let i = 0; i < 9; i++) s.burst('bandpass', 2300 + Math.random() * 1500, 0.02, gain * 1.1, pan, 2600, i * 0.045 + Math.random() * 0.02); if (Math.random() < 0.5) s.tone('triangle', 1700 + Math.random() * 500, 2300, 0.13, gain * 0.4, pan); },
  // A squeal that goes up and up.
  coil(s, pan, long) { s.tone('triangle', 620, 2100, long, 0.13, pan); s.tone('sawtooth', 310, 1050, long, 0.05, pan, 1800); for (let i = 0; i < 6; i++) s.burst('bandpass', 2600, 0.02, 0.2, pan, 2500, long * (1 - (1 - i / 6) ** 1.5)); },
};

