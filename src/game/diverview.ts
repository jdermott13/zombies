import type { Sound } from '../core/audio';
import type { Renderer } from '../core/renderer';
import { TAU, angleTo, clamp } from '../core/math';
import { loftAt } from '../map/world';
import { bend, place, print, type Tint } from './art';
import { DIVES, FAR, LASH, SPEW, SWING, diver, type Diver, type DiverEvent, type DiverMove, type Hose } from './diver';
import { Frame, footing } from './figures';
import type { Event, Foe, Game } from './game';
import { Spring, Spring2, Walker, ease, joint, mix, type Pt } from './motion';
import type { Canvas, Part } from './parts';

/** He thinks in people-sized steps, so his are measured in bigger units. */
const STEP = 1.75;
/** How much larger he is than he was sculpted. */
const BIG = 1.3;
const FEET = [{ x: -2, y: -15, group: 0, drag: 1.75 }, { x: -2, y: 15, group: 1, drag: 1.6 }] as const;
/** The two bones of his arm, and where each is rooted. The left shoulder has swollen further out. */
const ARM = [21, 21] as const, ROOT = [{ x: 3, y: -27 }, { x: 3, y: 24 }] as const;
/** The bar as drawn: half its length, how large, and where along it his right hand holds. */
const BAR = { half: 59.5, size: 0.84, grip: -34, other: -12 } as const;
/** Dragged behind him as he walks, claw on the ground. */
const TRAIL = { hand: { x: -1, y: 35 }, tool: 2.72 } as const;
const NECK = { x: 4, y: 0 } as const;
/** How far apart the bends of the hose are drawn. */
const BENDS = 22;
const HOSE = 0.98;
/** How many marks of what lies behind him he can throw, and how far off the ground it is once it goes over everything else. */
const SLACK = 9, LIFTED = 0.4;

/** The smooth body of the Diver. */
export class DiverRig {
  readonly walk = new Walker(FEET.map((p) => ({ ...p, x: p.x * BIG / STEP, y: p.y * BIG / STEP })));
  readonly right = new Spring2(TRAIL.hand.x, TRAIL.hand.y);
  readonly left = new Spring2(17, -31);
  /** Which way the bar points, from the way he faces. */
  readonly tool = new Spring(TRAIL.tool);
  /** 1 with both hands on the bar. */
  readonly both = new Spring(0);
  readonly twist = new Spring(0);
  readonly lean = new Spring2(0, 0);
  readonly head = new Spring(0);
  /** How high the right boot is, and how far it has come forward. */
  readonly lift = new Spring(0);
  readonly stamp = new Spring(0);
  readonly heading = new Spring(0);
  readonly sag = new Spring(0);
  /** Whether the faceplate is off, and in his hand. */
  bare = false;
  time = 0;
  /** Toward the player, for the helmet to follow. */
  look = 0;
  private facing: number | undefined;
  update(dt: number, f: Foe) {
    const h = diver(f), on = (m: DiverMove, phase: string) => h.move === m && h.phase === phase, k = h.coil, run = h.cut ? 1 : 0, turned = clamp(angleTo(this.facing ?? f.a, f.a) / dt, -5, 5);
    this.time += dt;
    this.facing = f.a;
    this.walk.update(dt, f.x, f.y, f.a, f.vx, f.vy, STEP);
    const l = this.foot(0, f), r = this.foot(1, f), t = this.time, breath = Math.sin(t * (1.5 + run)), roll = (l.lift - r.lift), after = h.phase === 'rest' && h.t < 0.28;
    // At rest: rolling from boot to boot, bar dragging, the free arm hanging and swinging against the step.
    let right: Pt = { x: TRAIL.hand.x + roll * 2 + run * 4, y: TRAIL.hand.y }, left: Pt = { x: 15 + roll * 5 + run * 9 * Math.sin(t * 9), y: -33 + breath }, tool = TRAIL.tool + roll * 0.06, both = 0, twist = roll * 0.13 + run * 0.12 * Math.sin(t * 9), lean: Pt = { x: 2 + breath * 0.7 + run * 7, y: roll * 2.6 }, lift = 0, stamp = 0, sag = run * 0.25, quick = 8, bare = false;
    if (on('bar', 'tell')) {
      // Hauls it up off the ground behind him, with his other hand out ready to take hold of it.
      const q = ease(k * 1.5); tool = mix(TRAIL.tool, SWING[0] + 0.4, q) + Math.sin(t * 36) * 0.012 * q; right = { x: mix(0, -13, q), y: mix(35, 41, q) }; left = { x: mix(15, 17, q), y: mix(-33, -2, q) }; twist = 0.62 * q; lean = { x: -5 * q, y: 4 * q }; quick = 11;
    } else if (on('bar', 'strike')) {
      const at = mix(SWING[0], SWING[1], h.swept);
      // The claw is exactly where the rules say it is, and the weight of it pulls the rest of him round after it.
      this.tool.set(at); this.tool.v = (SWING[1] - SWING[0]) / DIVES.bar.strike;
      right = { x: 15 * Math.cos(at * 0.55) + 8, y: 20 * Math.sin(at * 0.7) + 5 }; tool = at; both = 1; twist = at * 0.38; lean = { x: 8, y: -3 }; quick = 32;
    } else if (on('bar', 'rest') && h.t < 0.34) { tool = SWING[1] - 0.32; right = { x: 18, y: -11 }; both = 1; twist = -0.66; lean = { x: 5, y: -4 }; quick = 13; }
    else if (on('boot', 'tell')) { const q = ease(k * 1.6); lift = q; lean = { x: -7 * q, y: -7 * q }; twist = -0.22 * q; left = { x: 4, y: -40 }; right = { x: -6, y: 37 }; quick = 10; }
    else if (on('boot', 'strike') || (on('boot', 'rest') && after)) { stamp = 1; lean = { x: 12, y: 4 }; twist = 0.3; left = { x: -6, y: -38 }; quick = 30; }
    else if (on('breath', 'tell')) {
      // Reaches up, works the plate round, and swings it aside while he draws in a breath he can't use.
      const q = ease(k * 2.2), off = ease((k - 0.58) * 5); left = { x: mix(mix(15, 25, q), 6, off) + (1 - off) * q * Math.sin(t * 15) * 2, y: mix(mix(-33, -3, q), -42, off) + (1 - off) * q * Math.cos(t * 15) * 2.4 }; twist = 0.34 * q * (1 - off) - 0.1 * off; lean = { x: 3 * q - 10 * off, y: 0 }; bare = k > 0.6; sag = 0.3 * off; quick = 14;
    } else if (on('breath', 'strike') || (on('breath', 'rest') && h.t < 0.4)) { bare = true; left = { x: 3, y: -43 }; lean = { x: 13 + Math.sin(t * 23) * 1.4, y: Math.sin(t * 17) * 1.2 }; sag = 0.5; quick = 20; }
    else if (on('sweep', 'tell')) { const q = ease(k * 1.5), s = h.side; twist = -s * 0.75 * q; lean = { x: -3 * q, y: -s * 5 * q }; left = { x: mix(15, -14, q), y: mix(-33, -25, q) }; sag = 0.6 * q; quick = 9; }
    else if (on('sweep', 'strike') || (on('sweep', 'rest') && after)) { const s = h.side; twist = s * 0.85; lean = { x: 6, y: s * 7 }; left = { x: 24, y: -26 }; sag = 0.3; quick = 22; }
    else if (h.phase === 'reel') { const w = Math.max(0, 1 - h.t / 1.3); twist = Math.sin(t * 13) * 0.3 * w; lean = { x: -9 * w, y: Math.sin(t * 9) * 5 * w }; left = { x: 21, y: -20 + 5 * Math.sin(t * 12) }; right = { x: 6, y: 33 }; sag = 0.6 * w; quick = 13; }
    this.bare = bare;
    this.right.to(right, dt, quick, 0.8); this.left.to(left, dt, quick, 0.8); this.tool.to(tool, dt, quick, h.phase === 'rest' || h.phase === 'walk' ? 0.72 : 0.85); this.both.to(both, dt, quick);
    this.twist.to(twist, dt, quick, 0.75); this.lean.to(lean, dt, quick, 0.75); this.lift.to(lift, dt, lift ? 11 : 26); this.stamp.to(stamp, dt, stamp ? 34 : 8); this.sag.to(sag, dt, 8);
    this.head.to(clamp(this.look, -0.6, 0.6) * (h.phase === 'strike' ? 0.2 : 1) + clamp(turned * 0.1, -0.2, 0.2) + Math.sin(t * 1.1) * 0.05 - this.twist.x * 0.5 + (h.phase === 'reel' ? Math.sin(t * 11) * 0.35 : 0), dt, 7, 0.7);
    this.heading.to(footing(f.vx, f.vy, f.a) * 0.6, dt, 8);
  }
  /** A planted boot, in his own frame. */
  foot(i: number, f: Foe) { const p = this.walk.local(i, f.x, f.y, f.a, STEP); return { x: p.x * STEP / BIG, y: p.y * STEP / BIG, lift: p.lift }; }
}

function drawLegs(root: Frame, f: Foe, rig: DiverRig, dead: number) {
  const up = clamp(rig.lift.x, 0, 1.1), down = clamp(rig.stamp.x, 0, 1.1), lean = rig.lean;
  for (const i of [0, 1] as const) {
    const side = i ? 1 : -1, p = rig.foot(i, f), hip = { x: -7 + lean.x * 0.2, y: side * 11 + lean.y * 0.3 };
    let { x, y } = p, z = p.lift * 6;
    if (i) { x = mix(mix(x, 23, up), 47, Math.min(1, down)); y = mix(mix(y, 17, up), 8, Math.min(1, down)); z = Math.max(z, up * 17 * (1 - Math.min(1, down))); }
    x = mix(x, -34 - i * 6, dead); y = mix(y, side * (17 + i * 6), dead);
    const d = Math.hypot(x - hip.x, y - hip.y), most = 52;
    if (d > most) { x = hip.x + (x - hip.x) * most / d; y = hip.y + (y - hip.y) * most / d; }
    const a = d > 14 ? Math.atan2(y - hip.y, x - hip.x) : 0, ahead = Math.abs(a) > Math.PI / 2 ? 0 : a * 0.4;
    root.limb('diverLeg', hip, { x: (hip.x + x) / 2 + 3, y: (hip.y + y) / 2 + side * 2.5 }, { x: x - 3, y }, [-20, 16], 1 + z, side < 0);
    root.put('diverBoot', x + 2, y, z, { rot: mix(rig.heading.x + side * 0.16 + ahead, Math.PI + side * 0.5, dead), sx: 0.96 * (1 + z * 0.007), flip: side > 0 });
  }
}
/** `sway` is how far he has gone over backwards while still on his feet. */
function drawUpper(root: Frame, f: Foe, rig: DiverRig, dead: number, sway = 0) {
  const lean = { x: rig.lean.x - sway, y: rig.lean.y }, h = diver(f), top = root.turned(rig.twist.x * (1 - dead), lean.x + dead * 6, lean.y), back = (p: Pt): Pt => { const c = Math.cos(-rig.twist.x), s = Math.sin(-rig.twist.x), x = p.x - lean.x, y = p.y - lean.y; return { x: x * c - y * s, y: x * s + y * c }; };
  const right = back({ x: rig.right.x, y: rig.right.y }), a = rig.tool.x - rig.twist.x, c = Math.cos(a), s = Math.sin(a), held = clamp(rig.both.x, 0, 1);
  const along = (d: number): Pt => ({ x: right.x + c * (d - BAR.grip) * BAR.size, y: right.y + s * (d - BAR.grip) * BAR.size });
  const free = back({ x: rig.left.x, y: rig.left.y }), other = along(BAR.other), left = { x: mix(free.x, other.x, held), y: mix(free.y, other.y, held) };
  // The claw end scrapes along the ground until he lifts it.
  const mid = along(0), high = mix(6, 24, held);
  // It falls where he was holding it.
  if (!dead) top.put('diverBar', mid.x, mid.y, high, { rot: a, sx: BAR.size, gloss: 0.9 });
  else root.put('diverBar', rig.right.x - Math.cos(rig.tool.x) * BAR.grip * BAR.size, rig.right.y - Math.sin(rig.tool.x) * BAR.grip * BAR.size + 6 * dead, mix(high, 1, Math.min(1, dead * 2)), { rot: rig.tool.x, sx: BAR.size });
  [left, right].forEach((hand, i) => {
    const side = i ? 1 : -1, sh = ROOT[i], to = { x: mix(hand.x, i ? 26 : -8, dead), y: mix(hand.y, side * (i ? 34 : 46), dead), }, far = Math.hypot(to.x - sh.x, to.y - sh.y), most = ARM[0] + ARM[1] - 0.6;
    if (far > most) { to.x = sh.x + (to.x - sh.x) * most / far; to.y = sh.y + (to.y - sh.y) * most / far; }
    if (!i && rig.bare && dead < 0.1) top.put('diverVisor', to.x + 5, to.y - 3, 30, { rot: 1.1, sx: 0.95 });
    top.limb(i ? 'diverArm1' : 'diverArm0', sh, joint(sh, to, ...ARM, side), to, [-24, 18], mix(14, 2, dead), side < 0);
  });
  const swell = 1 + 0.012 * Math.sin(rig.time * 1.9) + (h.move === 'breath' && h.phase === 'tell' ? 0.07 * ease((h.coil - 0.5) * 2) : 0);
  top.put('diverBody', 0, 0, mix(12, 3, dead), { sx: swell });
  // Each time he comes back, more has closed over him.
  for (let i = 0; i < Math.min(3, h.visit); i++) top.put('diverGrowth', -3 - i * 3, i % 2 ? 3 : -2, mix(23 + i, 6, dead), { rot: i * 0.24, sx: 0.92 + i * 0.12, flip: i % 2 === 1 });
  if (dead < 1) top.put('diverLamp', 20 - dead * 3, 13, 20, { rot: -0.2, sx: 0.85, tall: 1 });
  const nod = rig.head.x + dead * 0.9;
  top.put(rig.bare || dead > 0.3 ? 'diverOpen' : 'diverHelm', NECK.x + rig.sag.x * 5 + dead * 14, NECK.y + rig.head.x * 3 + dead * 7, mix(28, 5, dead), { rot: nod, sx: 0.96 });
  if (h.visit) top.put('diverGrowth', NECK.x - 5 + rig.sag.x * 5 + dead * 14, NECK.y - 5 + rig.head.x * 3 + dead * 7, mix(37, 12, dead), { rot: nod + 0.7, sx: 0.3 + 0.07 * Math.min(3, h.visit) });
}
export function drawDiver(gfx: Renderer, x: number, y: number, f: Foe, rig: DiverRig, tint: Tint) {
  const root = new Frame(gfx, x, y, f.a, tint, BIG);
  drawLegs(root, f, rig, 0);
  drawUpper(root, f, rig, 0);
}
/** How far into the fall he tips past the point of standing. */
const TIPS = 0.38;
/** He goes down away from whatever finished him: to his knees and over on his front, or straight back like a felled tree. The sea runs out of him either way. */
export function drawDeadDiver(gfx: Renderer, x: number, y: number, f: Foe, rig: DiverRig, a: number, flat: number, tint: Tint) {
  const k = ease(flat), root = new Frame(gfx, x, y, a, tint, BIG);
  if (!diver(f).supine) { drawLegs(root, f, rig, k); drawUpper(root, f, rig, k); return; }
  // His knees lock and his heels hold while the weight of the helmet takes him over.
  if (k < TIPS) { drawLegs(root, f, rig, 0); drawUpper(root, f, rig, 0, (k / TIPS) ** 2 * 17); return; }
  drawSupine(root, f, rig, ease((k - TIPS) / (1 - TIPS)));
}
/** On his back, `k` of the way to flat. Everything is measured with his head toward +x, so his left is on the other side from when he stood. */
function drawSupine(stood: Frame, f: Foe, rig: DiverRig, k: number) {
  const root = stood.turned(Math.PI, mix(-6, -4, k), 0), h = diver(f), bar = { x: rig.right.x - Math.cos(rig.tool.x) * BAR.grip * BAR.size, y: rig.right.y - Math.sin(rig.tool.x) * BAR.grip * BAR.size + 6 * k };
  stood.put('diverBar', bar.x, bar.y, 1, { rot: rig.tool.x, sx: BAR.size });
  for (const side of [-1, 1]) {
    const hip = { x: mix(4, -17, k), y: side * 11 }, foot = { x: mix(-4, -52, k), y: side * mix(14, side > 0 ? 24 : 19, k) };
    root.limb('diverLeg', hip, { x: (hip.x + foot.x) / 2, y: (hip.y + foot.y) / 2 + side * 3 }, { x: foot.x + 4, y: foot.y }, [-20, 16], 2, side > 0);
    // Toes up, and the weight of the lead turning them out.
    root.put('diverBoot', foot.x - 4, foot.y + side * 2, 4, { rot: Math.PI - side * 0.95, sx: mix(0.7, 0.92, k), flip: side < 0 });
  }
  const shoulder = mix(6, 10, k);
  for (const side of [-1, 1]) {
    const left = side > 0, sh = { x: shoulder, y: side * (left ? 26 : 24) }, to = { x: mix(16, left ? 27 : -8, k), y: side * mix(38, left ? 55 : 57, k) };
    root.limb(left ? 'diverArm0' : 'diverArm1', sh, joint(sh, to, ...ARM, left ? -1 : 1), to, [-24, 18], mix(12, 2, k), side < 0);
  }
  root.put('diverChest', mix(4, 0, k), 0, mix(12, 3, k), { sx: mix(0.86, 1, k) });
  if (h.visit) root.put('diverGrowth', mix(6, 2, k), 0, mix(18, 8, k), { sx: 0.9 });
  root.put('diverLamp', mix(6, 1, k), -14, mix(20, 14, k), { sx: 0.85 });
  root.put('diverFace', mix(12, 24, k), mix(0, 3, k), mix(24, 6, k), { rot: mix(0, 0.3, k), sx: 0.96 });
}

// --- the hose ---
/** Lays the hose along a line of points, `from` pixels down its length so it never slides under its own rings. */
function lay(c: Canvas, g: Game, line: readonly Pt[], z: (k: number) => number, live: number, thick = 1) {
  const { gfx, cam, time } = c;
  if (line.length < 2) return;
  // Even bends along it, whatever the spacing of the marks.
  const bends: Pt[] = [];
  let left = 0, run = 0;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i], d = Math.hypot(b.x - a.x, b.y - a.y);
    for (; left <= d; left += BENDS) {
      const t = d ? left / d : 0, at = run + left, w = live * (Math.sin(at * 0.045 - time * 2.6) * 3.4 + Math.sin(at * 0.021 + time * 1.3) * 4), end = Math.min(1, bends.length / 3);
      bends.push({ x: a.x + (b.x - a.x) * t - (b.y - a.y) / (d || 1) * w * end, y: a.y + (b.y - a.y) * t + (b.x - a.x) / (d || 1) * w * end });
    }
    left -= d; run += d;
  }
  bends.push(line[line.length - 1]);
  for (let i = 0; i + 2 < bends.length + 1; i += 2) {
    const a = bends[i], b = bends[i + 1], e = bends[i + 2] ?? b, m = bends[i + 2] ? b : { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    if (!b) break;
    const x = m.x - cam.x, y = m.y - cam.y;
    if (x < -70 || y < -70 || x > gfx.width + 70 || y > gfx.height + 70) continue;
    const deep = depth(g, m);
    if (deep > 0.92) continue;
    // A pulse goes down it toward him.
    const beat = 1 + 0.16 * live * Math.max(0, Math.sin(i * 0.55 - time * 3.4)) ** 4, k = i / bends.length;
    bend(gfx, 'diverHose', { x: a.x - cam.x, y: a.y - cam.y }, { x, y }, { x: e.x - cam.x, y: e.y - cam.y }, -29, 29, z(k), HOSE * thick * beat, wet(deep), false);
  }
}
/** 0 on land, 1 where the river has closed over whatever is there. */
const depth = (g: Game, q: Pt) => g.arena.field('wet', q.x, q.y) > 0.5 ? clamp(-g.arena.field('hard', q.x, q.y) / 46, 0, 1) : 0;
const wet = (k: number): Tint => [mix(1, 0.1, k), mix(1, 0.17, k), mix(1, 0.17, k)];

const near = (d: number, far: number) => Math.max(0, 1 - d / far);
function diverSound(s: Sound, e: DiverEvent, pan: number, d: number) {
  const v = 0.35 + 0.65 * near(d, 700);
  // A bell under the water, and the air going down to him.
  if (e.what === 'come') { for (const t of [0, 1.1]) { s.tone('sine', 98, 96, 2.4, 0.55, pan, 900); s.tone('sine', 233, 229, 1.5, 0.16, pan, 1400); s.burst('lowpass', 380, 1.6, 0.6, pan, 90, t); } }
  else if (e.what === 'surface') { s.burst('lowpass', 1100, 1.2, 0.9 * v, pan, 240, 0, true); s.burst('bandpass', 900, 0.9, 0.5 * v, pan, 420, 0.5); s.tone('sine', 70, 38, 0.7, 0.6 * v, pan); }
  else if (e.what === 'tell') {
    if (e.move === 'bar') { s.burst('bandpass', 1900, 0.5, 0.42 * v, pan, 3300, 0, true); s.tone('triangle', 520, 700, 0.9, 0.12 * v, pan, 2600); s.tone('sawtooth', 62, 104, 0.92, 0.36 * v, pan, 520); }
    else if (e.move === 'boot') { s.tone('sawtooth', 48, 88, 0.88, 0.45 * v, pan, 420); s.burst('lowpass', 420, 0.85, 0.8 * v, pan, 900, 0, true); s.tone('triangle', 260, 180, 0.3, 0.14 * v, pan, 1200); }
    else if (e.move === 'breath') { for (let i = 0; i < 5; i++) s.burst('bandpass', 2500 - i * 160, 0.09, 0.5 * v, pan, 1500, i * 0.12); s.tone('sine', 880, 1240, 0.5, 0.07 * v, pan); s.burst('lowpass', 300, 0.5, 1 * v, pan, 900, 0.62, true); for (let i = 0; i < 4; i++) s.tone('sine', 190 + i * 40, 330, 0.12, 0.3 * v, pan); }
    else { s.tone('sawtooth', 84, 236, 1.18, 0.26 * v, pan, 760); s.burst('bandpass', 340, 1.18, 0.8 * v, pan, 1500, 0, true); for (let i = 0; i < 6; i++) s.burst('bandpass', 700 + i * 130, 0.05, 0.4 * v, pan, 500, 0.1 + i * 0.16); }
  } else if (e.what === 'strike') {
    if (e.move === 'breath') { s.burst('lowpass', 1700, 1.05, 1 * v, pan, 500); s.burst('bandpass', 700, 1, 0.8 * v, pan, 320); for (let i = 0; i < 7; i++) s.burst('highpass', 4200, 0.03, 0.18 * v, pan, 5200, 0.2 + i * 0.11); }
    else if (e.move === 'sweep') { s.burst('bandpass', 420, 0.5, 1 * v, pan, 1700); s.tone('sawtooth', 210, 74, 0.45, 0.3 * v, pan, 900); }
    else s.burst('bandpass', e.move === 'bar' ? 700 : 380, 0.25, 0.85 * v, pan, e.move === 'bar' ? 2100 : 900);
  } else if (e.what === 'miss') {
    if (e.move === 'boot') { s.tone('sine', 72, 25, 0.5, 1 * v, pan); s.burst('lowpass', 900, 0.3, 0.9 * v, pan, 110); s.tone('triangle', 410, 380, 0.5, 0.1 * v, pan, 1500); }
    else if (e.move === 'bar') { s.tone('triangle', 1250, 1190, 0.6, 0.12 * v, pan, 4000); s.burst('bandpass', 1800, 0.1, 0.5 * v, pan, 900); }
    else if (e.move === 'sweep') s.burst('lowpass', 700, 0.3, 0.7 * v, pan, 150);
  } else if (e.what === 'land') { s.tone('sine', 88, 26, 0.45, 1, pan); s.burst('lowpass', 1200, 0.2, 0.9, pan, 160); }
  else if (e.what === 'cut') { s.gore(); s.burst('highpass', 1500, 1.3, 0.55 * v, pan, 600); s.tone('sawtooth', 520, 130, 1.1, 0.3 * v, pan, 1700); s.burst('lowpass', 900, 1.8, 0.9 * v, pan, 240, 0.25); s.tone('sine', 110, 54, 1.3, 0.5 * v, pan); }
  else if (e.what === 'flinch') { s.tone('triangle', 330, 300, 0.5, 0.2 * v, pan, 1500); s.tone('sawtooth', 96, 58, 0.4, 0.35 * v, pan, 600); }
  else { s.tone('sine', 98, 30, 2.8, 0.8, pan, 700); s.tone('triangle', 233, 210, 2, 0.2, pan, 1300); s.burst('lowpass', 1300, 2.2, 1, pan, 160, 0.15); s.tone('sine', 58, 22, 0.9, 1, pan); }
}

interface Drop { x: number; y: number; vx: number; vy: number; t: number; long: number; size: number; high: number }
interface Nipper { x: number; y: number; vx: number; vy: number; a: number; t: number; n: 0 | 1 }
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const RIVER = [0.34, 0.4, 0.36] as const, SILT = [0.2, 0.21, 0.16] as const;

/** Everything about him that is not his body: the hose, the river he brings with him, his lamp and his noises. */
export function diverPart(g: Game): Part {
  const heard: Event[] = [], drops: Drop[] = [], nippers: Nipper[] = [], stub: Pt[] = [];
  /** What the river takes back once the hose is cut, its cut end last. */
  let gone: Pt[] = [], known: Hose | undefined, shed = false, spill = 0, paced = 0, called = 3, bubbles = 0, scrape = 0, last = 0, rippled = 0;
  const pan = (x: number) => clamp((x - g.player.x) / 300, -1, 1), away = (q: Pt) => Math.hypot(q.x - g.player.x, q.y - g.player.y);
  const him = () => g.foes.find((f) => f.kind === 'diver');
  const splash = (x: number, y: number, a: number, n: number, speed: number, open = 0.6) => { for (let i = 0; i < n && drops.length < 170; i++) { const b = a + rand(-open, open), v = speed * rand(0.35, 1); drops.push({ x, y, vx: Math.cos(b) * v, vy: Math.sin(b) * v, t: 0, long: rand(0.3, 0.75), size: rand(1.2, 3.4), high: rand(6, 26) }); } };
  /**
   * The slack of the one hose there is, thrown at somebody. It leaves the ground where it lay behind him, runs out to its furthest bend and back to his own back,
   * and falls where it was again after. `out` is how far it has got from lying still.
   */
  const thrown = (f: Foe, h: Diver, back: Pt): { line: Pt[]; out: number } | undefined => {
    if (h.move !== 'sweep' || h.cut || !(h.phase === 'tell' || h.phase === 'strike' || (h.phase === 'rest' && h.t < 0.62))) return undefined;
    const tell = h.phase === 'tell', rest = h.phase === 'rest', out = tell ? ease(h.coil * 1.1) : rest ? 1 - ease(h.t / 0.62) : 1, { pts, up } = h.hose;
    // Drawn right back past where it starts, then through, and on a little by its own weight.
    const k = tell ? mix(0.12, -0.13, ease(h.coil * 1.2)) : rest ? 1 + 0.12 * ease(h.t * 4) : h.swept, trail = tell ? 0.1 : rest ? 0.15 : 0.5 * Math.sin(Math.min(1, h.swept * 1.4) * Math.PI * 0.6), long = LASH.far * (tell ? mix(0.4, 0.78, h.coil) : rest ? mix(1, 0.6, h.t / 0.62) : mix(0.78, 1, Math.min(1, h.swept * 5)));
    const from = up ? h.pivot(f) : back, at = (u: number, side: number): Pt => { const a = h.lash(k) - h.side * trail * u * u + (tell ? Math.sin(u * 7 - g.time * 9) * 0.05 * h.coil : 0), w = side * 6.5 * Math.sin(Math.min(1, u * 1.6) * Math.PI * 0.5) * (u > 0.94 ? 0.5 : 1); return { x: from.x + Math.cos(a) * long * u - Math.sin(a) * w, y: from.y + Math.sin(a) * long * u + Math.cos(a) * w }; };
    const n = 10, line: Pt[] = [];
    // Upstairs it is the end of what has already come up that swings.
    if (up) { for (let i = 0; i <= 2 * n; i++) { const u = i <= n ? i / n : 2 - i / n, q = at(u, i <= n ? -1 : 1); line.push({ x: mix(from.x, q.x, out), y: mix(from.y, q.y, out) }); } return { line, out }; }
    const lies = [...pts.slice(-SLACK - 2, -2), back], start = lies[0];
    for (let i = 0; i <= 2 * n; i++) {
      const s = i / (2 * n) * (lies.length - 1), a = lies[Math.floor(s)], b = lies[Math.min(lies.length - 1, Math.floor(s) + 1)], t = s % 1, u = i <= n ? i / n : 2 - i / n, q = at(u, i <= n ? -1 : 1), join = i <= n ? ease(Math.min(1, u / 0.6)) : 1;
      line.push({ x: mix(mix(a.x, b.x, t), mix(start.x, q.x, join), out), y: mix(mix(a.y, b.y, t), mix(start.y, q.y, join), out) });
    }
    return { line, out };
  };
  /** The last of a throw, for when it is broken off: it drops from wherever it had got to. `t` is how far it has dropped. */
  let held: { line: Pt[]; out: number; t: number } | undefined;
  const spine = (f: Foe): Pt => ({ x: f.x - Math.cos(f.a) * 17, y: f.y - Math.sin(f.a) * 17 });
  /** The slack as it is now, in the air or on its way down. */
  const slack = (f: Foe, h: Diver, back: Pt): { line: Pt[]; out: number } | undefined => {
    const live = thrown(f, h, back);
    if (live || !held || h.cut) return live;
    const { line, out } = held, k = ease(held.t), { pts, up } = h.hose, lies = up ? [h.pivot(f), h.pivot(f)] : [...pts.slice(-SLACK - 2, -2), back];
    return { out: out * (1 - k), line: line.map((q, i) => { const s = i / (line.length - 1) * (lies.length - 1), a = lies[Math.floor(s)], b = lies[Math.min(lies.length - 1, Math.floor(s) + 1)]; return { x: mix(q.x, mix(a.x, b.x, s % 1), k), y: mix(q.y, mix(a.y, b.y, s % 1), k) }; }) };
  };
  /** The whole hose from the river to his back, with whatever of it is in the air. */
  const whole = (hose: Hose): Pt[] => held && !hose.up && held.out > 0.1 ? [...hose.pts.slice(0, -SLACK - 2), ...held.line] : hose.pts;
  /** Up the stairs goes a bend of the same hose, so there are always two of it side by side. */
  const doubled = (line: readonly Pt[]): Pt[] => {
    const side = (s: number) => line.map((q, i) => { const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], d = Math.hypot(b.x - a.x, b.y - a.y) || 1, w = s * 6 * (i === line.length - 1 ? 0.4 : 1); return { x: q.x - (b.y - a.y) / d * w, y: q.y + (b.x - a.x) / d * w }; });
    return [...side(-1), ...side(1).reverse()];
  };
  return {
    react(e) {
      if (e.t !== 'diver') return;
      heard.push(e);
      const f = him(), h = f && diver(f);
      if (e.what === 'cut' || e.what === 'fall') {
        const hose = h?.hose ?? undefined;
        if (e.what === 'cut' && hose) part(hose, e);
        else if (!shed && known) { gone = whole(known).slice(); shed = true; }
        held = undefined;
        splash(e.x, e.y, e.a, e.what === 'cut' ? 36 : 70, e.what === 'cut' ? 190 : 150, e.what === 'cut' ? 1 : 3.1);
        if (e.what === 'fall') { stub.length = 0; for (let i = 0; i < 9; i++) crawl(e.x, e.y, rand(0, TAU), rand(20, 90)); }
      } else if (e.what === 'surface') splash(e.x, e.y, 0, 46, 130, 3.1);
      else if (e.what === 'miss' && e.move === 'boot') splash(e.x + Math.cos(e.a) * 58, e.y + Math.sin(e.a) * 58, 0, 14, 110, 3.1);
      else if (e.what === 'flinch') splash(e.x, e.y, e.a, 12, 130);
    },
    sounds(s, dt) {
      for (const e of heard.splice(0)) if (e.t === 'diver') diverSound(s, e, pan(e.x), away(e));
      for (const q of drops) { q.t += dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= 1 - 2.2 * dt; q.vy *= 1 - 2.2 * dt; }
      for (let i = drops.length; i--;) if (drops[i].t > drops[i].long) drops.splice(i, 1);
      for (const q of nippers) { q.t += dt; q.a += Math.sin(q.t * 21 + q.vx) * dt * 5; const v = Math.hypot(q.vx, q.vy) * dt; q.x += Math.cos(q.a) * v; q.y += Math.sin(q.a) * v; q.vx *= 1 - 1.3 * dt; q.vy *= 1 - 1.3 * dt; }
      const f = him();
      if (!f) return;
      const h = diver(f), v = near(away(f), 950), deep = depth(g, f);
      const throwing = thrown(f, h, spine(f));
      if (throwing) held = { ...throwing, t: 0 }; else if (held && (held.t += dt / 0.36) >= 1) held = undefined;
      if (known !== h.hose) { known = h.hose; shed = false; }
      // Lead on the ground, or on the bed of the river.
      if ((paced += Math.hypot(f.vx, f.vy) * dt) > (h.cut ? 44 : 33)) { paced = 0; s.tone('sine', deep > 0.5 ? 46 : 64, 25, 0.24, 0.6 * v, pan(f.x)); s.burst('lowpass', deep > 0.5 ? 160 : 340, 0.14, 0.5 * v, pan(f.x), 90); if (deep < 0.5) s.tone('triangle', 390, 370, 0.12, 0.05 * v, pan(f.x), 1600); }
      if (deep < 0.3 && h.phase === 'walk' && !h.cut && Math.hypot(f.vx, f.vy) > 20 && (scrape -= dt) <= 0) { scrape = rand(0.5, 1.1); s.burst('bandpass', 2300, 0.35, 0.09 * v, pan(f.x), 2900); }
      // His breathing: in through the hose, and out as bubbles.
      if ((called -= dt) <= 0) { called = h.cut ? rand(0.7, 1.2) : rand(2.2, 3.2); if (h.cut) { s.burst('lowpass', 800, 0.5, 0.4 * v, pan(f.x), 300); s.tone('sawtooth', 92, 66, 0.5, 0.16 * v, pan(f.x), 500); } else { s.burst('bandpass', 480, 1, 0.28 * v, pan(f.x), 820, 0, true); for (let i = 0; i < 4; i++) s.burst('bandpass', 260 + i * 60, 0.09, 0.3 * v, pan(f.x), 420, 1.1 + i * 0.13); } }
      const mouth = { x: f.x + Math.cos(f.a) * 24, y: f.y + Math.sin(f.a) * 24 };
      if (h.move === 'breath' && h.phase === 'strike') {
        for (spill += dt * 105; spill > 1; spill--) splash(mouth.x, mouth.y, h.aim, 1, FAR.breath * 3.1, Math.atan(SPEW.spread) * 1.05);
        if (Math.random() < dt * 22) crawl(mouth.x, mouth.y, h.aim + rand(-0.3, 0.3), rand(110, 260));
      } else if (h.move === 'breath' && h.phase === 'tell' && h.coil > 0.6 && Math.random() < dt * 40) splash(mouth.x, mouth.y, f.a, 1, 60, 0.8);
      // Full to the neck, and running out of every split in the canvas. The worse he is hurt, the more there is.
      const leak = h.cut ? 26 : 9 * (1 - f.hp / h.max);
      if (deep < 0.4 && Math.random() < dt * leak) splash(f.x + rand(-20, 20), f.y + rand(-22, 22), rand(0, TAU), 1, 46, 0.4);
    },
    below(c) {
      const { gfx, cam, time } = c, dt = clamp(time - last, 0, 0.1);
      const f = him();
      if (cam === c.yard) last = time;
      // Taken back into the river, faster than anyone could follow.
      if (gone.length > 1) {
        if (cam === c.yard) gone.splice(Math.max(1, gone.length - Math.ceil(dt * 46)));
        lay(c, g, gone, () => 1, 0.5);
        end(c, gone[gone.length - 1], gone[Math.max(0, gone.length - 4)], 1);
      }
      // They don't last long out of the water, and lie where they stop.
      for (let i = nippers.length; i--;) { const q = nippers[i], art = q.n ? 'nipper1' : 'nipper0'; if (q.t > 2.6) { print(gfx, art, q.x, q.y, q.a, 0.95, 0.5); nippers.splice(i, 1); } else place(gfx, art, q.x - cam.x, q.y - cam.y, q.a, 1, { sx: 0.95 }); }
      if (!f) return;
      const h = diver(f), back = spine(f);
      if (cam === c.yard) bubble(f, dt);
      if (!h.cut) {
        const loop = slack(f, h, back), { up, pts } = h.hose, taut = h.move === 'sweep' && h.phase === 'tell' ? 1 - h.coil * 0.8 : 1;
        const lies = loop && !up ? [...pts.slice(0, -SLACK - 2), loop.line[0]] : [...pts.slice(0, -2), back];
        lay(c, g, lies, loop && !up ? () => 1 : (k) => 1 + Math.max(0, k - 0.97) * 700, taut);
        // From his shoulder, up the stairwell and on across the floor.
        if (up && c.cam !== c.yard) lay(c, g, doubled([{ x: f.x + up.loft.dx - Math.cos(f.a) * 4, y: f.y + up.loft.dy - Math.sin(f.a) * 4 }, ...up.pts]), (k) => 2 + 10 * Math.abs(1 - 2 * k), 0.35);
        if (loop && loop.out <= LIFTED) lay(c, g, loop.line, (k) => 1 + loop.out * 12 + 20 * Math.max(0, k - 0.9) * 10, 0.2);
      } else if (stub.length) {
        // A yard or two of it still hangs from his helmet, emptying itself.
        stub[0] = back;
        for (let i = 1; i < stub.length; i++) { const a = stub[i - 1], b = stub[i], d = Math.hypot(b.x - a.x, b.y - a.y) || 1; if (d > 10) { b.x = a.x + (b.x - a.x) * 10 / d; b.y = a.y + (b.y - a.y) * 10 / d; } }
        lay(c, g, stub, (k) => 1 + 18 * (1 - k), 0);
        end(c, stub[stub.length - 1], stub[stub.length - 3], 2);
        if (Math.random() < dt * 30) splash(stub[stub.length - 1].x, stub[stub.length - 1].y, Math.atan2(stub[8].y - stub[6].y, stub[8].x - stub[6].x), 1, 80, 0.5);
      }
    },
    above(c) {
      const { gfx, cam, lights, time } = c, f = him();
      const h = f && diver(f);
      if (f && h) {
        const loop = h.cut ? undefined : slack(f, h, spine(f));
        if (loop && loop.out > LIFTED) lay(c, g, loop.line, (k) => 6 + 30 * loop.out * Math.max(0, 2 * k - 1), 0, 1.04);
        const deep = depth(g, f), x = f.x - cam.x + Math.cos(f.a + 0.55) * 25, y = f.y - cam.y + Math.sin(f.a + 0.55) * 25, flick = 0.88 + 0.08 * Math.sin(time * 5.1) + 0.04 * Math.sin(time * 17), storey = loftAt(g.arena.map, f) === loftAt(g.arena.map, g.player);
        // The lamp on his chest. Under the river it is all there is of him.
        if (storey && lights.length < 11) lights.push({ x, y, radius: mix(92, 120, deep), r: mix(0.5, 0.16, deep) * flick, g: mix(0.52, 0.5, deep) * flick, b: mix(0.27, 0.36, deep) * flick, clear: deep > 0.5 ? undefined : 16 });
        if (deep > 0.5) for (const [r, k] of [[34, 0.16], [13, 0.4]] as const) gfx.air.add('shine', { x, y, hw: r, hh: r, z: 2, c: [0.55, 0.85, 0.6], alpha: k * flick * deep, own: 1, layer: 0 });
      }
      for (const q of drops) {
        const k = q.t / q.long, z = q.high * (1 - k), v = Math.hypot(q.vx, q.vy);
        gfx.air.add('streak', { x: q.x - cam.x, y: q.y - cam.y - z * 0.2, hw: q.size + v * 0.028, hh: q.size * 0.75, rot: Math.atan2(q.vy, q.vx), z: z + 4, c: RIVER, alpha: 0.85 * (1 - k * k), own: 0.12, layer: 1 });
      }
      if (f && h && h.move === 'breath' && h.phase === 'strike') {
        // The body of the water itself, thick with silt.
        const far = FAR.breath * Math.min(1, h.swept * 4.5), fade = Math.min(1, (1 - h.swept) * 6);
        for (let i = 0; i < 9; i++) { const u = ((i / 9 + time * 1.7) % 1), d = 26 + far * u, w = SPEW.wide + d * SPEW.spread; if (d > far) continue; const o = Math.sin(i * 2.4 + time * 6) * w * 0.45; gfx.air.add('puff', { x: f.x - cam.x + Math.cos(h.aim) * d - Math.sin(h.aim) * o, y: f.y - cam.y + Math.sin(h.aim) * d + Math.cos(h.aim) * o, hw: w * 0.95, hh: w * 0.8, rot: h.aim, z: 12, c: SILT, alpha: 0.62 * fade * (1 - u * 0.5), age: u * 0.6, seed: i * 0.37, layer: 1 }); }
      }
    },
  };
  function end({ gfx, cam }: Canvas, at: Pt, from: Pt, z: number) { if (depth(g, at) < 0.6) place(gfx, 'diverHoseEnd', at.x - cam.x, at.y - cam.y, Math.atan2(at.y - from.y, at.x - from.x), z, { sx: HOSE * 1.1 }); }
  function crawl(x: number, y: number, a: number, v: number) { if (nippers.length < 26) nippers.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, a, t: rand(0, 0.6), n: Math.random() < 0.5 ? 0 : 1 }); }
  /** Splits the hose where it was cut: the river's half goes home, and his stays on his back. */
  function part(hose: Hose, at: Pt) {
    const line = whole(hose), i = line.reduce((b, q, k) => Math.hypot(q.x - at.x, q.y - at.y) < Math.hypot(line[b].x - at.x, line[b].y - at.y) ? k : b, 0);
    gone = line.slice(0, i + 1);
    stub.length = 0;
    for (let k = 0; k < 9; k++) stub.push({ ...line[Math.max(0, line.length - 1 - k)] });
    shed = true;
  }
  /** Air coming up from wherever he is under the river, so nobody has to guess. */
  function bubble(f: Foe, dt: number) {
    if (depth(g, f) < 0.4) return;
    if ((bubbles -= dt) <= 0) { bubbles = rand(0.05, 0.16); splash(f.x + rand(-9, 9), f.y + rand(-9, 9), rand(0, TAU), 1, 18, 1); }
    if ((rippled -= dt) <= 0) { rippled = 0.5; splash(f.x, f.y, 0, 5, 40, 3.1); }
  }
}
