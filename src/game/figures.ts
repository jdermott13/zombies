import { GRIP, hook } from './river';
import type { Renderer } from '../core/renderer';
import { TAU, angleTo, clamp } from '../core/math';
import { bend, place, type Art, type Look, type Tint } from './art';
import { Spring, Spring2, Walker, ease, joint, mix, type Pt } from './motion';
import type { Foe } from './game';
import type { Kind } from './infected';
import { FIRST, type Kit } from './gear';
import { BOOTS } from './upgrades';
import { BLADE_HOLDS, GUN_HOLDS, LOADING, SLUNG, inHand, type Load } from './holds';

/** Bodies are drawn a little smaller than they were sculpted. */
export const SIZE = 0.88;
/** The two bones of an arm, shoulder to elbow to palm. */
const ARM = [17, 17.8] as const;

/** Draws parts in a body's own frame: +x is forward and +y is its right hand. */
export class Frame {
  private c: number;
  private s: number;
  constructor(private gfx: Renderer, private x: number, private y: number, readonly a: number, private tint: Tint, private size = SIZE) { this.c = Math.cos(a); this.s = Math.sin(a); }
  at(p: Pt): Pt { const k = this.size; return { x: this.x + (p.x * this.c - p.y * this.s) * k, y: this.y + (p.x * this.s + p.y * this.c) * k }; }
  put(art: Art, fx: number, fy: number, z: number, look: Look = {}) {
    const k = this.size, p = this.at({ x: fx, y: fy });
    place(this.gfx, art, p.x, p.y, this.a + (look.rot ?? 0), z, { ...look, sx: (look.sx ?? 1) * k, sy: (look.sy ?? look.sx ?? 1) * k, tint: look.tint ? [look.tint[0] * this.tint[0], look.tint[1] * this.tint[1], look.tint[2] * this.tint[2]] : this.tint });
  }
  /** One piece bent through three joints. `span` is where the outer two lie along the drawing. */
  limb(art: Art, a: Pt, b: Pt, c: Pt, span: readonly [number, number], z: number, flip: boolean, thick = 1) {
    bend(this.gfx, art, this.at(a), this.at(b), this.at(c), span[0], span[1], z, this.size * thick, this.tint, flip);
  }
  /** A new frame turned about this one's middle. */
  turned(by: number, x = 0, y = 0, size = 1) { const p = this.at({ x, y }); return new Frame(this.gfx, p.x, p.y, this.a + by, this.tint, this.size * size); }
}
export const spin = (p: Pt, a: number): Pt => ({ x: p.x * Math.cos(a) - p.y * Math.sin(a), y: p.x * Math.sin(a) + p.y * Math.cos(a) });

/** The boots he came in, and the Diver's, whose brass would shine like a lamp at his feet. */
const PLAIN = { size: 0.92 }, LEAD = { size: 0.95, tint: [0.5, 0.52, 0.56] as Tint, gloss: 0.3 };
/** Legs that show under a walking body: cloth from hip to ankle, then the boot, which points between the way it faces and the way it goes. */
function legs(f: Frame, walk: Walker, x: number, y: number, a: number, leg: Art, boot: Art, turnOut: readonly [number, number], heading: number, size = SIZE, /** How the boot looks, and one foot that is doing something else: how far it has left its step, where it goes and how high it is. */ shoe: { size: number; tint?: Tint; gloss?: number } = PLAIN, own?: { i: 0 | 1; k: number; at: Pt; lift: number }) {
  for (const i of [0, 1] as const) {
    const side = i ? 1 : -1, step = walk.local(i, x, y, a, size), k = own?.i === i ? own.k : 0, p = own && k ? { x: mix(step.x, own.at.x, k), y: mix(step.y, own.at.y, k), lift: mix(step.lift, own.lift, k) } : step, hip = { x: -1, y: side * 5.5 }, knee = { x: (hip.x + p.x) / 2 + 1, y: (hip.y + p.y) / 2 + side * 0.8 };
    f.limb(leg, hip, knee, { x: p.x - 3, y: p.y }, [-14, 14], 1 + p.lift * 3, side < 0);
    f.put(boot, p.x + 1, p.y, p.lift * 5, { rot: heading + side * turnOut[i], sx: shoe.size * (1 + p.lift * 0.07), sy: shoe.size, flip: side > 0, tint: shoe.tint, gloss: shoe.gloss });
  }
}
/** Feet turn toward the way you walk, but never backward: walking away, they still point ahead. */
export const footing = (vx: number, vy: number, a: number) => {
  const pace = Math.hypot(vx, vy);
  if (pace < 12) return 0;
  const d = angleTo(a, Math.atan2(vy, vx)), ahead = Math.abs(d) > Math.PI / 2 ? angleTo(0, d + Math.PI) : d;
  return clamp(ahead, -0.85, 0.85) * Math.min(1, pace / 60);
};

// --- the player ---
export interface PlayerState { x: number; y: number; a: number; vx: number; vy: number; rifle: boolean; rushing: boolean; /** 1 to 0 through a full turn. */ turning: number; /** Added length of the haft. */ long: number; /** 0 to 1 through a dodge. */ roll: number; /** Which weapons these are. The rifle and the hatchet unless it says otherwise. */ kit?: Kit; /** What he carries instead of a weapon. */ load?: Load; /** In the Diver's boots. */ shod?: boolean }
const READY = { hand: { x: 21, y: 11 }, axe: 0.12, off: { x: 17, y: -15 } };
/** How a swing is timed: the cut itself, then a hold at full stretch, then back to rest. */
/** When a lead boot lands, as the rules have it, and when it leaves again. */
const STAMP = { lands: BOOTS.wait, back: 0.4 };
const CUT = 0.1, HOLD = 0.19, CHAIN = 0.62;
/** The same for a blade that takes two hands. It is slower through the cut and hangs longer at the end of it. */
const HEAVY = { cut: 0.13, hold: 0.27, chain: 1.3 };
/** At rest it is carried across the body, head out to the right. Raised, it goes back over whichever shoulder the swing starts from. */
const CARRY = { x: 19, y: 9, axe: 0.72 }, RAISED = { x: 1, y: 23, axe: 2.15 };
/** Everything about the player's body that has to move smoothly from one moment to the next. */
export class PlayerRig {
  readonly walk = new Walker([{ x: 1, y: -9.5, group: 0 }, { x: 1, y: 9.5, group: 1 }]);
  readonly hand = new Spring2(READY.hand.x, READY.hand.y);
  readonly off = new Spring2(READY.off.x, READY.off.y);
  /** Direction of the hatchet from the aim. */
  readonly axe = new Spring(READY.axe);
  /** Which way its edge faces: 1 and -1 are flat on, and between them it is rolling over. */
  readonly edge = new Spring(-1);
  readonly twist = new Spring(0);
  readonly heading = new Spring(0);
  readonly sway = new Spring2(0, 0);
  private kick = new Spring(0);
  private drawn = 1;
  private rifle = true;
  private since = 9;
  private side = -1;
  private pace = 1;
  private from = { x: 0, y: 0, axe: 0 };
  /** Whether a heavy blade is up and waiting to fall. */
  private up = false;
  private heavy = false;
  whirl = 0;
  time = 0;
  /** Where the hatchet's edge has just been, newest last, from the player's middle. */
  trail: (Pt & { age: number })[] = [];
  gun = { x: 34, y: 5, turn: 0 };

  /** 0 with the weapon in his hands, 1 with it on his back or at his belt. */
  slung = 0;
  /** Where the weapon is on its way there, and where what he carries is, from his middle. */
  stowed = { x: 0, y: 0, turn: 0 };
  readonly item = { x: 0, y: 0, turn: 0 };
  /** How far he bends toward what he reaches for. */
  readonly lean = new Spring2(0, 0);
  private last = { x: 0, y: 0, turn: 0 };

  /** One boot coming down in front of him: which, how long since it left the ground, and which way from the way he faces. */
  private stomp = { i: 1 as 0 | 1, since: 9, a: 0 };
  private readonly stride = new Spring(0);
  private readonly hoist = new Spring(0);
  /** Lifts a boot, to come down `STAMP.lands` later. */
  stamp(a: number) { if (this.stomp.since > STAMP.back) this.stomp.i = this.side > 0 ? 0 : 1; this.stomp.since = 0; this.stomp.a = a; }
  /** Where the boot that is stamping is, or nothing while both feet only walk. */
  get tread() { const { i, a } = this.stomp, k = clamp(this.stride.x, 0, 1.1), out = spin({ x: 34, y: i ? 6 : -6 }, clamp(a, -0.7, 0.7)); return k > 0.01 ? { i, k, at: out, lift: this.hoist.x } : undefined; }

  shot(force: number) { this.kick.v = 90 + force * 14; }
  /** Starts a swing. Chained swings come back the other way; a fresh one always starts from the strong side. */
  strike(every: number) {
    if (!this.up) this.turnOver();
    this.up = false;
    this.pace = clamp(every / 0.42, 0.35, 1);
    this.since = 0;
    this.from = { x: this.hand.x, y: this.hand.y, axe: this.axe.x };
  }
  /** A heavy blade going up. It rises on the side the last swing left it, if that was only just now. */
  raise() { this.turnOver(); this.up = true; }
  /** The swing never came, so it sinks back to rest. */
  fumble() { this.up = false; this.since = 9; }
  private turnOver() { this.side = this.since < (this.heavy ? HEAVY.chain : CHAIN * Math.max(0.6, this.pace)) ? -this.side : -1; }
  private arc(q: number): Pt & { axe: number } {
    if (this.heavy) {
      // Both hands go across in front of the chest, and the head trails them and then runs past.
      const at = this.side * mix(-1.5, 1.2, q), r = 19 + 6 * Math.sin(Math.PI * q);
      return { x: 5 + Math.cos(at) * r, y: this.side * -1 + Math.sin(at) * r, axe: at + this.side * mix(-0.62, 0.42, q) };
    }
    const at = this.side * mix(-1.15, 1.05, q), r = 20 + 7 * Math.sin(Math.PI * q);
    // The wrist trails at first and whips past at the end.
    return { x: 5 + Math.cos(at) * r, y: 5 + Math.sin(at) * r, axe: at * 1.2 + this.side * mix(-0.4, 0.25, q) };
  }
  update(dt: number, p: PlayerState, lever: number) {
    this.time += dt;
    this.since += dt;
    this.walk.update(dt, p.x, p.y, p.a, p.vx, p.vy, SIZE);
    this.heading.to(footing(p.vx, p.vy, p.a), dt, 14);
    const lead = this.stomp.since += dt, down = lead > STAMP.lands - 0.05;
    this.stride.to(lead < STAMP.back ? 1 : 0, dt, lead < STAMP.back ? 26 : 13);
    this.hoist.to(down ? 0 : 1.9, dt, down ? 60 : 24);
    if (lead > STAMP.back) this.hoist.to(0, dt, 30);
    const kit = p.kit ?? FIRST, held = BLADE_HOLDS[kit.blade];
    this.heavy = held.butt > 0;
    if (p.rifle !== this.rifle) { this.rifle = p.rifle; this.drawn = 0; this.trail.length = 0; this.up = false; }
    this.drawn = Math.min(1, this.drawn + dt / 0.18);
    // Weight goes over whichever foot is down, and the shoulders turn against the hips.
    const l = this.walk.local(0, p.x, p.y, p.a, SIZE), r = this.walk.local(1, p.x, p.y, p.a, SIZE), counter = clamp((l.x - r.x) * 0.005, -0.12, 0.12);
    this.sway.to({ x: (l.lift + r.lift) * 0.8, y: (l.lift - r.lift) * 1.3 }, dt, 18);
    const push = this.kick.to(0, dt, 24, 0.8), out = 1 - ease(this.drawn);
    this.whirl = p.turning > 0 ? (1 - p.turning) * TAU * this.side : 0;
    const load = p.load, busy = !!load && (load.doing !== 'put' || load.since < LOADING.drop);
    this.slung = clamp(this.slung + (busy ? dt : -dt) / LOADING.slung, 0, 1);
    if (busy) { this.carry(dt, p, load, (r.x - l.x) * 0.1, counter); return; }
    this.lean.to({ x: 0, y: 0 }, dt, 14);
    this.wield(dt, p, lever, l, r, counter, push, out, held);
    // The weapon comes back to wherever the hands now hold it.
    const now = this.held(p), k = this.slung > 0 ? 1 - Math.exp(-40 * dt) : 1;
    this.last = { x: mix(this.last.x, now.x, k), y: mix(this.last.y, now.y, k), turn: mix(this.last.turn, now.turn, k) };
    this.stow(p);
  }
  /** The middle of the weapon as the hands hold it. */
  private held(p: PlayerState) {
    if (p.rifle) return { ...this.gun };
    const grip = BLADE_HOLDS[(p.kit ?? FIRST).blade].grip + p.long / 2, a = this.axe.x;
    return { x: this.hand.x + Math.cos(a) * grip, y: this.hand.y + Math.sin(a) * grip, turn: a };
  }
  /** Swings the weapon round his right side on its way to his back. */
  private stow(p: PlayerState) {
    const to = p.rifle || BLADE_HOLDS[(p.kit ?? FIRST).blade].butt ? SLUNG.back : SLUNG.belt, k = ease(this.slung), wide = Math.sin(k * Math.PI);
    this.stowed = { x: mix(this.last.x, to.x, k), y: mix(this.last.y, to.y, k) + wide * 9, turn: mix(this.last.turn, to.turn, k) };
  }
  /** Both hands leave the weapon and see to what he carries. */
  private carry(dt: number, p: PlayerState, load: Load, step: number, counter: number) {
    const t = load.since, two = load.hands === 2, away = spin({ x: (load.at.x - p.x) / SIZE, y: (load.at.y - p.y) / SIZE }, -p.a), far = Math.hypot(away.x, away.y) || 1;
    this.since = 9; this.up = false; this.trail.length = 0; this.whirl = 0; this.drawn = 0;
    this.stow(p);
    const { grab, held, drop, filled } = LOADING, own = load.doing === 'take' ? ease(clamp((t - grab) / (held - grab), 0, 1)) : load.doing === 'put' ? 1 - ease(clamp(t / drop, 0, 1)) : 1;
    const shake = load.shaken !== undefined ? Math.exp(-load.shaken * 5) : 0, ring = Math.sin((load.shaken ?? 0) * 34) * shake;
    const rest = two ? { x: 20 - Math.abs(step) * 0.4, y: this.sway.y * 0.6 } : { x: 19 - step + shake * 3, y: 13 + this.sway.y * 0.5 + ring * 1.6 };
    Object.assign(this.item, { x: mix(away.x, rest.x, own), y: mix(away.y, rest.y, own), turn: two ? 0 : mix(-0.7 - p.a, 0.3, own) + ring * 0.75 });
    // He bends to whatever is on the ground, and straightens as he lifts it.
    const dip = load.doing === 'fill' ? 0.5 * Math.sin(clamp(t / filled, 0, 1) * Math.PI) : load.doing === 'take' ? ease(clamp((t - 0.12) / (grab - 0.12), 0, 1)) * (1 - own) : 1 - own, bend = Math.min(9, far * 0.24) * dip;
    this.lean.to({ x: away.x / far * bend, y: away.y / far * bend }, dt, 26);
    this.twist.to(clamp(away.y / far, -1, 1) * 0.3 * dip + counter * (two ? 0.5 : 1.3), dt, 18);
    /** As near as an arm on that side can come. */
    const near = (q: Pt, side: number) => { const s = spin({ x: 3.5, y: side * 13.5 }, this.twist.x), dx = q.x - this.lean.x - s.x, dy = q.y - this.lean.y - s.y, d = Math.hypot(dx, dy), k = Math.min(1, 33 / (d || 1)); return { x: s.x + dx * k, y: s.y + dy * k }; };
    const { item } = this, loose = { x: 12 + step * 1.6, y: -19 }, early = load.doing === 'take' && t < LOADING.slung;
    let right: Pt = near(two ? { x: item.x - 1.5, y: item.y + 7.6 } : item, 1), left: Pt = two ? near({ x: item.x - 1.5, y: item.y - 7.6 }, -1) : loose;
    if (early) { right = { x: mix(this.last.x - 14, 0, this.slung), y: 21 }; left = { x: 15, y: -15 }; }
    else if (load.doing === 'fill') { const k = Math.sin(clamp(t / filled, 0, 1) * Math.PI), to = near(away, 1); right = { x: mix(right.x, to.x, k), y: mix(right.y, to.y, k) }; }
    const firm = own > 0.02 && !early && load.doing !== 'fill' ? 60 : 30;
    this.hand.to(right, dt, firm); this.off.to(left, dt, two ? firm : 14);
    this.axe.to(READY.axe, dt, 14); this.edge.to(-1, dt, 18);
  }
  private wield(dt: number, p: PlayerState, lever: number, l: Pt, r: Pt, counter: number, push: number, out: number, held: (typeof BLADE_HOLDS)[keyof typeof BLADE_HOLDS]) {
    const kit = p.kit ?? FIRST;
    if (p.rifle) {
      const gun = GUN_HOLDS[kit.gun], work = gun.lever ? Math.sin(clamp(lever, 0, 1) * Math.PI) : 0, bob = this.sway;
      this.twist.to(0.34 + counter - push * 0.02, dt, 20);
      this.gun = { x: gun.x - push - out * 14 + bob.x * 0.4, y: 5 + bob.y * 0.4 + out * 4, turn: -0.045 + work * 0.05 + out * 0.5 };
      const on = (d: number, o: number) => { const q = spin({ x: d, y: o }, this.gun.turn); return { x: this.gun.x + q.x, y: this.gun.y + q.y }; };
      this.hand.to(on(gun.right + work * 4.5, 0.6 + work * 2.2), dt, this.slung > 0 ? 27 : 48);
      this.off.to(on(gun.left, 0), dt, this.slung > 0 ? 27 : 48);
      this.axe.set(READY.axe); this.edge.set(-1); this.since = 9;
      return;
    }
    const { cut, hold } = this.heavy ? HEAVY : { cut: CUT, hold: HOLD }, t = this.since / this.pace, cutting = t < hold && !this.up;
    if (cutting || p.turning > 0) {
      const q = p.turning > 0 ? 0.8 : ease(Math.min(1, t / cut)), to = this.arc(q), k = p.turning > 0 ? 1 : ease(this.since / 0.03);
      this.hand.set({ x: mix(this.from.x, to.x, k), y: mix(this.from.y, to.y, k) });
      this.axe.set(mix(this.from.axe, to.axe, k));
      this.edge.to(this.side, dt, 90);
      this.twist.to(this.side * mix(-0.42, 0.45, q), dt, 55);
      this.off.to({ x: 11 - this.side * mix(-7, 7, q), y: -20 }, dt, 24);
    } else if (this.heavy && (this.up || p.rushing)) {
      // Drawn back over the shoulder with the whole body wound up behind it, and held there for as long as it takes.
      const s = this.side, strain = Math.sin(this.time * 31) * 0.35;
      this.hand.to({ x: RAISED.x + (s > 0 ? 7 : 0), y: -s * (RAISED.y - (s > 0 ? 7 : 0)) + strain }, dt, 21, 0.9);
      this.axe.to(-s * RAISED.axe, dt, 19, 0.85); this.edge.to(s, dt, 22); this.twist.to(-s * 0.5, dt, 18);
    } else if (this.heavy) {
      const step = (r.x - l.x) * 0.07;
      this.hand.to({ x: CARRY.x - step - out * 8, y: CARRY.y + this.sway.y * 0.6 + out * 5 }, dt, 13, 0.76);
      this.axe.to(CARRY.axe + Math.sin(this.time * 1.9) * 0.02 + out * 1.1, dt, 11, 0.7);
      this.edge.to(-1, dt, 14);
      this.twist.to(0.06 + counter * 1.4, dt, 13, 0.8);
    } else if (p.rushing) {
      // Carried back over the strong shoulder until the charge ends.
      this.side = 1; this.since = 0.3;
      this.hand.to({ x: 7, y: 25 }, dt, 40); this.axe.to(1.7, dt, 40); this.edge.to(-1, dt, 40); this.twist.to(0.4, dt, 30); this.off.to({ x: 26, y: -12 }, dt, 30);
    } else {
      const step = (r.x - l.x) * 0.1;
      this.hand.to({ x: READY.hand.x - step - out * 10, y: READY.hand.y + this.sway.y * 0.5 + out * 6 }, dt, 17, 0.78);
      this.axe.to(READY.axe + Math.sin(this.time * 2.1) * 0.02 + out * 1.2, dt, 15, 0.72);
      this.edge.to(-1, dt, 18);
      this.off.to({ x: READY.off.x + step * 1.6, y: READY.off.y }, dt, 14, 0.85);
      this.twist.to(-0.06 + counter * 1.6, dt, 15, 0.8);
    }
    if (this.heavy) {
      // The left hand never leaves the haft, once it has found it.
      const grip = { x: this.hand.x - Math.cos(this.axe.x) * held.butt, y: this.hand.y - Math.sin(this.axe.x) * held.butt };
      if (this.drawn < 1 || this.slung > 0) this.off.to(grip, dt, this.slung > 0 ? 27 : 48); else this.off.set(grip);
    }
    for (const q of this.trail) q.age += dt;
    this.trail = this.trail.filter((q) => q.age < 0.075);
    if (p.turning > 0 || (t < cut * 1.15 && !this.up)) {
      const dir = p.a + this.whirl + this.axe.x, h = spin(this.hand, p.a + this.whirl), far = (held.head + p.long) * SIZE;
      this.trail.push({ x: h.x * SIZE + Math.cos(dir) * far, y: h.y * SIZE + Math.sin(dir) * far, age: 0 });
    }
  }
}
export function drawPlayer(gfx: Renderer, x: number, y: number, p: PlayerState, rig: PlayerRig, tint: Tint, extra: (body: Frame) => void) {
  const dip = Math.sin(p.roll * Math.PI), root = new Frame(gfx, x, y, p.a, tint);
  legs(root, rig.walk, p.x, p.y, p.a, 'leg', p.shod ? 'diverBoot' : 'boot', [0.12, 0.12], rig.heading.x, SIZE, p.shod ? LEAD : PLAIN, p.shod ? rig.tread : undefined);
  const breath = Math.sin(rig.time * 2.1) * 0.3, f = root.turned(rig.whirl, rig.sway.x + rig.lean.x + dip * 4, rig.sway.y + rig.lean.y, 1 - dip * 0.08), t = rig.twist.x;
  const right = spin({ x: 3.5, y: 13.5 }, t), left = spin({ x: 3.5, y: -13.5 }, t), hand = { x: rig.hand.x, y: rig.hand.y }, off = { x: rig.off.x, y: rig.off.y };
  // Both arms go under whatever is held, and the coat covers where they join.
  const slack = p.load || p.rifle || BLADE_HOLDS[(p.kit ?? FIRST).blade].butt ? 1 : 0.8;
  f.limb('arm', left, joint(left, off, ARM[0] * slack, ARM[1] * slack, -1), off, [-21, 14], 8, true);
  f.limb('arm', right, joint(right, hand, ...ARM, 1), hand, [-21, 14], 9, false);
  const kit = p.kit ?? FIRST, blade = BLADE_HOLDS[kit.blade], away = rig.slung > 0;
  const stowed = () => f.put(p.rifle ? GUN_HOLDS[kit.gun].art : blade.art, rig.stowed.x, rig.stowed.y, 19, { rot: rig.stowed.turn, gloss: 0.4, flip: !p.rifle });
  if (away) { if (rig.slung < 0.45) stowed(); }
  else if (p.rifle) f.put(GUN_HOLDS[kit.gun].art, rig.gun.x, rig.gun.y, 18, { rot: rig.gun.turn, gloss: 0.4 });
  else {
    const a = rig.axe.x, e = rig.edge.x, grip = blade.grip + p.long / 2;
    f.put(blade.art, hand.x + Math.cos(a) * grip, hand.y + Math.sin(a) * grip, 16, { rot: a, sx: 1 + p.long / (blade.butt ? 58 : 40), sy: Math.max(0.3, Math.abs(e)), flip: e < 0 });
    f.put('fist', hand.x + Math.cos(a) * 0.5, hand.y + Math.sin(a) * 0.5, 17, { rot: a, sx: 0.95 });
    if (blade.butt) f.put('fist', off.x, off.y, 17, { rot: a, sx: 0.95 });
  }
  f.put('coat', breath * 0.3 - 1, 0, 12, { rot: t });
  if (away && rig.slung >= 0.45) stowed();
  if (p.load && inHand(p.load)) {
    // Measured from where he stands, so it doesn't move when he bends. Thumbs come over its edge.
    const { item } = rig, a = item.turn, two = p.load.hands === 2, x = item.x - rig.lean.x, y = item.y - rig.lean.y, d = two ? 0 : 6;
    f.put(p.load.art, x + Math.cos(a) * d, y + Math.sin(a) * d, 20, { rot: a, sx: 1.12 });
    for (const [h, side] of [[hand, 1], [off, -1]] as const) if (two || side > 0) f.put('fist', h.x, h.y, 21, { rot: two ? -side * 0.9 : a, sx: two ? 0.72 : 0.9 });
  }
  f.put('cap', 4 + breath * 0.3, p.rifle ? 1.4 : 0, 21);
  extra(f.turned(t));
}

// --- people, and what each kind of infection has made of them ---
export type Person = Exclude<Kind, 'hound' | 'heron' | 'rat' | 'haul' | 'diver'>;
interface Build {
  body: Art; chest: Art; head: Art; face: Art; arm: Art; thigh: Art; foot: Art; loose: Art; legs: readonly Art[]; oneLeg: readonly Art[]; noLegs: Art;
  size: number; /** How far each foot turns out. */ turnOut: readonly [number, number]; /** Half the width across its shoulders. */ broad: number;
  /** Where the growth splits open before a blow, measured from the middle of the body or of the head, and how wide. */
  bloom: { on: 'body' | 'head'; x: number; y: number; size: number };
}
export const BUILDS: Record<Person, Build> = {
  shambler: {
    body: 'shBody', chest: 'shChest', head: 'shHead', face: 'shFace', arm: 'shArm', thigh: 'shThigh', foot: 'shBoot', loose: 'shLeg', legs: ['legs0', 'legs1', 'legs2'], oneLeg: ['oneLeg0', 'oneLeg1'], noLegs: 'noLegs',
    size: SIZE, turnOut: [0.42, 0.14], broad: 14, bloom: { on: 'body', x: -3, y: 5, size: 0.92 },
  },
  runner: {
    body: 'rnBody', chest: 'rnChest', head: 'rnHead', face: 'rnFace', arm: 'rnArm', thigh: 'rnThigh', foot: 'rnFoot', loose: 'rnLeg', legs: ['rnLegs0', 'rnLegs1'], oneLeg: ['rnOneLeg'], noLegs: 'rnNoLegs',
    size: SIZE * 0.95, turnOut: [0.08, 0.12], broad: 12.5, bloom: { on: 'head', x: 7, y: 0, size: 0.62 },
  },
  listener: {
    body: 'lsBody', chest: 'lsChest', head: 'lsHead', face: 'lsFace', arm: 'lsArm', thigh: 'lsThigh', foot: 'lsFoot', loose: 'lsLeg', legs: ['lsLegs0', 'lsLegs1'], oneLeg: ['lsOneLeg'], noLegs: 'lsNoLegs',
    size: SIZE * 1.1, turnOut: [0.2, 0.3], broad: 14.5, bloom: { on: 'head', x: 2, y: 0, size: 0.86 },
  },
  drowned: {
    body: 'dwBody', chest: 'dwChest', head: 'dwHead', face: 'dwFace', arm: 'dwArm', thigh: 'dwThigh', foot: 'dwFoot', loose: 'dwLeg', legs: ['dwLegs0', 'dwLegs1'], oneLeg: ['dwOneLeg'], noLegs: 'dwNoLegs',
    size: SIZE * 1.02, turnOut: [0.3, 0.24], broad: 14.5, bloom: { on: 'body', x: -4, y: 5, size: 0.86 },
  },
  hooker: {
    body: 'hkBody', chest: 'hkChest', head: 'hkHead', face: 'hkFace', arm: 'hkArm', thigh: 'hkThigh', foot: 'hkBoot', loose: 'hkLeg', legs: ['hkLegs0', 'hkLegs1'], oneLeg: ['hkOneLeg'], noLegs: 'hkNoLegs',
    size: SIZE * 1.1, turnOut: [0.34, 0.34], broad: 15.5, bloom: { on: 'body', x: 2, y: 15, size: 0.8 },
  },
  bloat: {
    body: 'blBody', chest: 'blChest', head: 'blHead', face: 'blFace', arm: 'blArm', thigh: 'blThigh', foot: 'blBoot', loose: 'blLeg', legs: ['blLegs0', 'blLegs1'], oneLeg: ['blOneLeg'], noLegs: 'blNoLegs',
    size: SIZE * 1.1, turnOut: [0.5, 0.5], broad: 18, bloom: { on: 'body', x: -7, y: 1, size: 1.15 },
  },
};

// --- the dead, however they fall ---
/** How a body came to rest: which way its head points, whether it is on its back, and which of the poses it took. */
export interface Lay { a: number; up: boolean; pose: number }
/** Hands of people lying dead, taken from how bodies really come to rest. Right side first; +x is toward the head. */
const POSES: readonly { hands: readonly [Pt, Pt]; nod: number }[] = [
  { hands: [{ x: 27, y: 25 }, { x: 24, y: -26 }], nod: 0.35 },
  { hands: [{ x: 38, y: 19 }, { x: -20, y: -21 }], nod: -0.5 },
  { hands: [{ x: -19, y: 23 }, { x: 14, y: -44 }], nod: 0.6 },
  { hands: [{ x: -8, y: 41 }, { x: 28, y: -23 }], nod: -0.3 },
  { hands: [{ x: -21, y: 20 }, { x: -20, y: -23 }], nod: 0.15 },
];
/** Bends a joint away from the middle of the body, which is the only way it can lie. */
const outward = (s: Pt, h: Pt, bones: readonly [number, number], side: number) => { const p = joint(s, h, ...bones, 1), q = joint(s, h, ...bones, -1); return p.y * side > q.y * side ? p : q; };
/** Hips and legs lying on the ground, one drawing so no joint shows. `left` and `right` say which legs are still there, seen from above with the head forward. */
function lower(f: Frame, b: Build, x: number, y: number, z: number, left: boolean, right: boolean, pose: number, sx: number, sy: number, rot = 0) {
  const both = left && right, bent = pose % 2 as 0 | 1;
  f.put(both ? b.legs[pose % b.legs.length] : left || right ? b.oneLeg[bent % b.oneLeg.length] : b.noLegs, x, y, z, { sx, sy, rot, flip: both ? pose % 5 > 2 : left });
}
export interface Parts { arms: readonly [boolean, boolean]; legs: readonly [boolean, boolean]; head: boolean }
/** `flat` runs from 0, still folding up, to 1, at rest. */
export function drawLying(gfx: Renderer, x: number, y: number, kind: Person, lay: Lay, flat: number, has: Parts, tint: Tint, torso: { art?: Art; size: number } = { size: 1 }) {
  const k = mix(0.5, 1, ease(flat)), late = ease(flat * 1.15 - 0.15), z = (1 - ease(flat)) * 9, pose = POSES[lay.pose % POSES.length], b = BUILDS[kind];
  // Feet stay about where they stood, and the body lengthens away from them.
  const f = new Frame(gfx, x + Math.cos(lay.a) * 13, y + Math.sin(lay.a) * 13, lay.a, tint, b.size), px = (v: number) => (v + 48) * k - 48;
  // Someone on their back has their left hand where their right would be face down.
  const own = (side: number) => (side > 0) !== lay.up ? 1 : 0;
  lower(f, b, px(-42), 0, 0.6 + z * 0.4, has.legs[own(-1)], has.legs[own(1)], lay.pose, k, mix(0.65, 1, late));
  for (const i of [0, 1] as const) {
    const side = i ? -1 : 1, s = { x: px(6), y: side * (b.broad - 1.5) }, to = pose.hands[i], h = { x: mix(px(4), to.x, late), y: mix(side * 24, to.y, late) };
    if (!has.arms[own(side)]) { f.put('stub', s.x, side * 17, 2, { rot: side * 1.3, sx: 1.15 }); continue; }
    f.limb(b.arm, s, outward(s, h, ARM, side), h, [-21, 15], 0.8 + z, side < 0 !== lay.up);
  }
  if (lay.up || torso.art) f.put(torso.art ?? b.chest, px(0), 0, 1.5 + z, { sx: k * torso.size, sy: torso.size }); else f.put(b.body, px(2), 0, 1 + z, { sx: k * torso.size, sy: torso.size, tall: 0.8 });
  const head = lay.up ? 20 : 15;
  if (!has.head) f.put('stub', px(head - 4), 0, 4 + z, { sx: 1.1 });
  else f.put(lay.up ? b.face : b.head, px(head) , pose.nod * 4, 2.5 + z, { rot: pose.nod * late });
}

// --- infected ---
/** What a body is doing, worked out from the rules, before it is smoothed. */
export interface Doing { coil: number; leap: boolean; reel: number; /** Below 0 drawing breath to call the others, 1 letting it out. */ call: number; /** Where its hands go, when what it is doing decides that. The left comes first. */ hands?: readonly [Pt, Pt] }
export const DEAD: Tint = [0.74, 0.74, 0.74];
/** Where someone's hands want to be, and how their weight sits, while they are not attacking. `i` is 0 for the left. */
interface Carriage { hands: [Pt, Pt]; sway: Pt; twist: number; nod: number }
type Gait = (r: PersonRig, f: Foe, l: { x: number; lift: number }, g: { x: number; lift: number }) => Carriage;
const GAITS: Record<Person, Gait> = {
  // Falls onto the good leg and hauls the bad one after it, like someone very drunk. The arms just hang and swing.
  shambler: ({ time }, { trait }, l, r) => ({
    hands: [{ x: 21 + trait * 5 + clamp(l.x * 0.22, -5, 5), y: -14 - trait * 3 }, { x: 17 + trait * 5 + clamp(r.x * 0.22, -5, 5), y: 16 + trait * 3 }],
    sway: { x: (r.lift - l.lift) * 1.2, y: l.lift * 3.4 - r.lift * 2 },
    twist: (r.x - l.x) * -0.007 + Math.sin(time * 0.9 + trait * 40) * 0.06,
    nod: Math.sin(time * 1.1 + trait * 25) * 0.28,
  }),
  // Flat out, thrown forward over its feet with its arms sawing. Between bursts it stands shaking, head jerking from side to side.
  runner: ({ time, rush }, { trait }, l, r) => {
    const s = clamp((l.x - r.x) / 26, -1, 1) * rush, idle = 1 - rush, jerk = Math.round(Math.sin(time * 2.7 + trait * 30) * 1.4 + Math.sin(time * 4.3 + trait * 11));
    return {
      hands: [{ x: 13 - s * 17 + idle * 4, y: -15 + Math.max(0, -s) * 6 - idle * 2 }, { x: 13 + s * 17 + idle * 1, y: 15 - Math.max(0, s) * 6 + idle * 4 }],
      sway: { x: 7 * rush + idle * (2 + jerk * 0.6), y: (l.lift - r.lift) * 1.4 * rush + idle * jerk * 1.1 },
      twist: s * 0.2 + idle * jerk * 0.1, nod: s * -0.12 + idle * jerk * 0.42,
    };
  },
  // Feels its way with long slow sweeps of its hands and cocks its head to listen. Once it has heard you both arms go straight out.
  listener: ({ time }, { trait, mode }, l, r) => {
    const t = time * 1.25 + trait * 30, cock = Math.sin(t * 0.7) + Math.sin(t * 1.9) * 0.5, sure = mode === 1 ? 1 : 0;
    return {
      hands: [
        { x: mix(24 + Math.sin(t) * 9, 32 + l.lift * 3, sure), y: mix(-13 + Math.sin(t * 0.8 + 1) * 9, -11, sure) },
        { x: mix(24 + Math.sin(t + 2.6) * 9, 32 + r.lift * 3, sure), y: mix(13 + Math.sin(t * 0.7 + 3) * 9, 11, sure) },
      ],
      sway: { x: sure * 7 + (r.lift + l.lift) * 0.8, y: (l.lift - r.lift) * 1.8 }, twist: (r.x - l.x) * -0.006 + cock * 0.05 * (1 - sure), nod: cock * 0.42 * (1 - sure),
    };
  },
  // Full of water. The weight goes over late, drags the arms after it and rolls the head from one shoulder to the other.
  drowned: ({ time }, { trait, step }, l, r) => {
    const surge = Math.max(0, Math.sin(step * 0.9 + trait * 6));
    return {
      hands: [{ x: 15 + surge * 9 - l.x * 0.2, y: -18 - Math.sin(time * 1.3 + trait * 9) * 3 }, { x: 12 + surge * 10 - r.x * 0.2, y: 19 + Math.sin(time * 1.1 + trait * 5) * 3 }],
      sway: { x: surge * 5 - 1, y: l.lift * 3.6 - r.lift * 3.2 }, twist: (r.x - l.x) * -0.009 + Math.sin(time * 0.8 + trait * 30) * 0.08, nod: Math.sin(time * 0.95 + trait * 18) * 0.45,
    };
  },
  // Feet wide and weight low, the way anyone walks who has spent his life on wet decks.
  hooker: ({ time }, f, l, r) => {
    const m = hook(f), hauling = m.phase === 'haul' || (m.phase === 'reel' && m.far > 0), hands: [Pt, Pt] = [{ x: 16, y: -13 }, { x: 19, y: 18 }];
    // Hauling, he throws his whole back into every pull, one shoulder and then the other.
    if (hauling) { const t = m.t * GRIP.rate * TAU, heavy = m.phase === 'haul' ? 1 : 0.5; return { hands, sway: { x: (-5 - 5 * Math.sin(t * 2 - 1.2)) * heavy, y: Math.sin(t - 0.6) * -2.5 * heavy }, twist: Math.sin(t - 0.6) * -0.42 * heavy, nod: Math.sin(t - 0.6) * 0.3 * heavy }; }
    return { hands, sway: { x: 1.5, y: l.lift * 2.8 - r.lift * 2.8 }, twist: (r.x - l.x) * -0.006 + 0.06, nod: Math.sin(time * 0.9 + f.trait * 22) * 0.2 };
  },
  // It waddles. The belly goes first, swings to whichever side is down, and holds both arms off it.
  bloat: ({ time }, { trait }, l, r) => ({
    hands: [{ x: 14 - l.x * 0.25, y: -30 - l.lift * 2 }, { x: 14 - r.x * 0.25, y: 30 + r.lift * 2 }],
    sway: { x: (l.lift + r.lift) * 1.6, y: l.lift * 5 - r.lift * 5 }, twist: (r.lift - l.lift) * 0.13, nod: Math.sin(time * 0.7 + trait * 15) * 0.16,
  }),
};
/** The smooth body of one infected person. */
export class PersonRig {
  readonly walk: Walker;
  readonly hands = [new Spring2(20, -15), new Spring2(17, 17)] as const;
  readonly coil = new Spring(0);
  readonly leap = new Spring(0);
  readonly reel = new Spring(0);
  readonly call = new Spring(0);
  readonly nod = new Spring(0);
  readonly sway = new Spring2(0, 0);
  readonly twist = new Spring(0);
  private haste = new Spring(0);
  time = 0;
  private facing: number | undefined;
  constructor(readonly kind: Person) { this.walk = new Walker([{ x: 0, y: -9, group: 0, drag: kind === 'shambler' ? 1.45 : 1 }, { x: kind === 'shambler' ? 3 : 0, y: kind === 'runner' ? 7 : 8, group: 1 }].map((q) => kind === 'bloat' || kind === 'hooker' ? { ...q, y: q.y * 1.3 } : q)); }
  /** 0 standing about, 1 running flat out. */
  get rush() { return clamp(this.haste.x, 0, 1); }
  update(dt: number, f: Foe, now: Doing) {
    this.time += dt;
    const { trait } = f, turned = angleTo(this.facing ?? f.a, f.a) / dt, { size, broad } = BUILDS[this.kind], quick = this.kind === 'runner' ? 1.7 : 1;
    this.facing = f.a;
    this.walk.update(dt, f.x, f.y, f.a, f.vx, f.vy, size);
    this.haste.to(clamp((Math.hypot(f.vx, f.vy) - 50) / 90, 0, 1), dt, 14);
    const w = this.coil.to(now.leap ? 0 : now.coil, dt, now.leap ? 40 : 22), up = this.leap.to(now.leap ? 1 : 0, dt, now.leap ? 42 : 13), hurt = this.reel.to(now.reel, dt, now.reel > this.reel.x ? 45 : 14);
    const l = this.walk.local(0, f.x, f.y, f.a, size), r = this.walk.local(1, f.x, f.y, f.a, size), call = this.call.to(now.call, dt, 17, 0.6), out = Math.max(0, call), gasp = Math.max(0, -call), calm = 1 - Math.min(1, w + up + Math.abs(call)), at = GAITS[this.kind](this, f, l, r);
    this.sway.to({ x: -9 * w + 8 * up - 6 * hurt - 8 * out + 5 * gasp + at.sway.x * calm, y: at.sway.y * calm }, dt, up > 0.4 ? 30 : 10 * quick, 0.8);
    this.twist.to(at.twist * calm + hurt * (trait > 0.5 ? 0.5 : -0.5), dt, 11 * quick, 0.7);
    this.nod.to(at.nod * calm - clamp(turned * 0.06, -0.4, 0.4) + hurt * (trait > 0.5 ? -0.9 : 0.9) + Math.sin(this.time * 23) * 0.3 * out, dt, 8 * quick, 0.55);
    for (const i of [0, 1] as const) {
      const side = i ? 1 : -1, crawl = f.crawling ? Math.sin(f.step * 1.6 + i * Math.PI) * 9 : 0, tremble = Math.sin(this.time * 41 + i * 2) * w * 0.9;
      // On the ground only the arms pull. They draw back like a cat's before a spring, then reach out together.
      let x = f.crawling ? 22 + crawl : at.hands[i].x, y = f.crawling ? side * 16 : at.hands[i].y;
      x = mix(x, 5, w) + tremble; y = mix(y, side * (broad + 13), w);
      x = mix(x, 37, up); y = mix(y, side * 7, up);
      // Curls round the breath, then flings its arms back and wide as it comes out.
      x = mix(x, 17, gasp); y = mix(y, side * 5, gasp);
      x = mix(x, -7, out) + Math.sin(this.time * 37 + i * 2) * out; y = mix(y, side * (broad + 18), out);
      if (now.hands && !f.crawling) ({ x, y } = now.hands[i]);
      x = mix(x, 3, hurt * 0.8); y = mix(y, side * 30, hurt * 0.8);
      this.hands[i].to({ x, y }, dt, now.hands ? 26 : now.leap ? 40 : w > 0.1 || call ? 18 : this.kind === 'shambler' ? 10 : mix(9, 26, this.rush), 0.72);
    }
  }
}
/** A point of light on a body: an eye that catches what light there is, or a small fungus that makes its own. */
/** Every kind that gives itself away with a few small lights. */
export type Glowing = Person | 'hound' | 'heron' | 'rat';
export interface Glint { eye: boolean; on: 'head' | 'body'; x: number; y: number; size: number }
const eye = (x: number, y: number, size = 0.95): Glint => ({ eye: true, on: 'head', x, y, size });
const cap = (on: Glint['on'], x: number, y: number, size: number): Glint => ({ eye: false, on, x, y, size });
/** All that gives an infected away in the dark. Keep these few and small: the body itself must stay unseen. */
export const GLINTS: Record<Glowing, readonly Glint[]> = {
  shambler: [eye(8, -2.3), eye(8, 2.3), cap('body', -5, 5, 1.15), cap('body', -7.5, 2.5, 0.7)],
  runner: [eye(8, -2.2), eye(8, 2.2), cap('body', -6, -3, 0.75)],
  hound: [eye(2.5, -3.2), eye(2.5, 3.2)],
  heron: [eye(-4.8, -3, 0.9), eye(-4.8, 3, 0.9), cap('body', -4, 7.4, 1.1)],
  rat: [eye(2, -2, 0.5), eye(2, 2, 0.5)],
  // Blind, with nothing left where its eyes were.
  listener: [cap('head', 3, -3, 1.2), cap('head', -1, 2.5, 0.8), cap('body', -8, -4, 0.7)],
  drowned: [eye(8.2, -2.2), eye(8.2, 2.2), cap('body', -6, 6, 1)],
  hooker: [eye(9, -2.3), eye(9, 2.3), cap('body', 4, 17, 1.1)],
  bloat: [eye(8.8, -2.4, 0.85), eye(8.8, 2.4, 0.85), cap('body', -14, 9, 1), cap('body', 0, -14, 0.8)],
};
/** Which of them this one has. Some of the dead have only one good eye. */
export const glints = (kind: Glowing, trait: number) => {
  const one = kind === 'shambler' ? trait < 0.6 : kind === 'runner' && trait < 0.25, lost = Math.floor(trait * 997) % 2;
  return GLINTS[kind].filter((g, i) => !(one && g.eye && i === lost));
};
/** 0 to 1. Eyes hold steady and now and then blink; fungus swells and fades like slow breath. */
export const shine = (g: Glint, trait: number, time: number) => {
  if (!g.eye) return 0.7 + 0.3 * Math.sin(time * 1.1 + trait * 40 + g.x);
  const every = 2.6 + trait * 3.1, t = (time + trait * 50) % every;
  return clamp(Math.abs(t - 0.12) / 0.05 - 1, 0, 1);
};
const EYE = [1, 0.8, 0.34] as const, FUNGUS = [0.42, 1, 0.76] as const;
export function shineOut(gfx: Renderer, kind: Glowing, trait: number, time: number, on: Glint['on'], f: Frame, z: number, dim: number) {
  for (const g of glints(kind, trait)) {
    const k = shine(g, trait, time) * dim;
    if (g.on !== on || k < 0.05) continue;
    // Anything over 1 is light of its own, and how far over is how strong.
    const p = f.at(g), c = g.eye ? EYE : FUNGUS, hot = 1 + (g.eye ? 0.56 : 0.63) * k;
    gfx.shape(0, p.x, p.y, g.size, g.size, 0, z, c[0] * hot, c[1] * hot, c[2] * hot);
  }
}
/** `sink` runs from 0, standing, to 1, knees gone and about to hit the ground, toward `toward` in the body's own frame. */
export function drawPerson(gfx: Renderer, x: number, y: number, f: Foe, rig: PersonRig, has: Parts, tint: Tint, sink = 0, toward = 0) {
  const b = BUILDS[rig.kind], crawl = !has.legs[0] || !has.legs[1], root = new Frame(gfx, x, y, f.a, tint, b.size), low = Math.max(sink * 0.6, crawl ? 0.8 : 0), base = mix(12, 1, low), up = clamp(rig.leap.x, 0, 1), w = clamp(rig.coil.x, 0, 1), out = clamp(rig.call.x, 0, 1.2);
  if (!crawl) legs(root, rig.walk, f.x, f.y, f.a, b.thigh, b.foot, b.turnOut, 0, b.size);
  else { const drag = Math.sin(f.step * 1.6) * 0.05; lower(root, b, -38, drag * 38, 1, has.legs[0], has.legs[1], Math.floor(f.trait * 997), 0.95, 1, drag); }
  const g = root.turned(rig.twist.x, rig.sway.x + Math.cos(toward) * sink * 9, rig.sway.y + Math.sin(toward) * sink * 9, 1 - 0.05 * w - 0.08 * sink + 0.04 * out);
  for (const i of [0, 1] as const) {
    const side = i ? 1 : -1, s = { x: 3 - w * 2 + up * 4, y: side * b.broad };
    if (!has.arms[i]) { g.put('stub', s.x + 1, side * (b.broad + 3.5), base + 3, { rot: side * 1.1, sx: 1.15 }); continue; }
    const h = { x: rig.hands[i].x, y: rig.hands[i].y };
    // Hanging arms look short from above, and lengthen as they lift to grab.
    const seen = mix(0.76, 1, Math.max(up, w * 0.8, crawl || rig.kind === 'listener' ? 1 : 0));
    g.limb(b.arm, s, joint(s, h, ARM[0] * seen, ARM[1] * seen, side), h, [-21, 15], base - 2, side < 0);
  }
  g.put(b.body, 0, 0, base + 1, { tall: mix(1, 0.8, low) });
  const nose = { x: 11 - w * 5 + up * 4 - out * 7, y: rig.nod.x * 3.4 };
  if (has.head) g.put(b.head, nose.x, nose.y, mix(18, 5, low), { rot: rig.nod.x });
  const alive = 1 - clamp(sink, 0, 1);
  shineOut(gfx, rig.kind, f.trait, rig.time, 'body', g, base + 13, alive * (1 - 0.7 * w));
  if (has.head) shineOut(gfx, rig.kind, f.trait, rig.time, 'head', g.turned(rig.nod.x, nose.x, nose.y), mix(27, 14, low), alive);
  else g.put('stub', 8, 0, base + 7, { sx: 1.1 });
  // The growth splits open, wider and paler as the blow comes.
  const open = Math.max(w, up, out * 0.55), at = b.bloom.on === 'head' ? nose : { x: 0, y: 0 };
  if (open > 0.04 && !sink && (has.head || b.bloom.on === 'body')) g.put('bloom', at.x + b.bloom.x, at.y + b.bloom.y, base + 14, { rot: f.trait * 6 + open * 0.5, sx: b.bloom.size * (0.33 + 0.67 * ease(open * 1.2)) });
}

/** Where a dog's paws belong: fore left, fore right, hind left, hind right. */
const PAWS = [{ x: 16, y: -8, group: 0 }, { x: 16, y: 8, group: 1 }, { x: -17, y: -8, group: 1 }, { x: -17, y: 8, group: 0 }] as const;
/** When each paw lands in a gallop, as a share of the stride: one hind, the other hind, then across to the fore pair. */
const FALLS = [0.52, 0.64, 0.12, 0] as const;
/** The smooth body of one Hound. It walks on planted paws, and at speed its back folds and unfolds in a gallop. */
export class HoundRig {
  readonly walk = new Walker(PAWS);
  readonly coil = new Spring(0);
  readonly leap = new Spring(0);
  readonly reel = new Spring(0);
  readonly call = new Spring(0);
  readonly gait = new Spring(0);
  readonly curve = new Spring(0);
  readonly head = new Spring(0);
  readonly tail = new Spring(0);
  stride = 0;
  time = 0;
  private facing: number | undefined;
  update(dt: number, f: Foe, now: Doing) {
    this.time += dt;
    const pace = Math.hypot(f.vx, f.vy), turned = clamp(angleTo(this.facing ?? f.a, f.a) / dt, -7, 7);
    this.facing = f.a;
    this.walk.update(dt, f.x, f.y, f.a, f.vx, f.vy, SIZE);
    this.stride = (this.stride + pace * dt / 84) % 1;
    this.gait.to(pace > 95 && !now.coil ? 1 : 0, dt, 12);
    this.coil.to(now.leap ? 0 : now.coil, dt, now.leap ? 40 : 20);
    this.leap.to(now.leap ? 1 : 0, dt, now.leap ? 45 : 12);
    this.reel.to(now.reel, dt, 30);
    this.call.to(now.call, dt, 15, 0.6);
    // The head turns first, the back bends after it and the tail comes round last.
    this.head.to(turned * 0.09 + Math.sin(this.time * 1.7 + f.trait * 20) * 0.12 * (1 - this.gait.x), dt, 16, 0.7);
    this.curve.to(turned * 1.1, dt, 9, 0.7);
    this.tail.to(-turned * 1.7 + Math.sin(this.time * 5 + f.trait * 9) * 2, dt, 7, 0.45);
  }
}
export function drawHound(gfx: Renderer, x: number, y: number, f: Foe, rig: HoundRig, hasHead: boolean, tint: Tint) {
  const root = new Frame(gfx, x, y, f.a, tint), w = clamp(rig.coil.x, 0, 1), up = clamp(rig.leap.x, 0, 1), run = clamp(rig.gait.x, 0, 1) * (1 - up), turn = rig.stride * TAU, out = clamp(rig.call.x, 0, 1.2), gasp = clamp(-rig.call.x, 0, 1.2);
  // Longest just after the hind legs push off, shortest as they swing under to land again.
  const reach = Math.sin(turn - 0.6) * 0.15 * run + up * 0.2 - w * 0.17, chest = { x: 13 * (1 + reach) - w * 2 + up * 5 - out * 4 + gasp * 2, y: rig.curve.x * 0.35 }, rump = { x: -19 * (1 + reach) - w * 3 + up * 5 + out * 7, y: rig.curve.x * -0.5 };
  const mid = { x: (chest.x + rump.x) / 2, y: -rig.curve.x * 0.9 + rig.reel.x * 5 }, high = 9 - w * 4 + run * Math.max(0, Math.sin(turn + 2.4)) * 3 + up * 4;
  PAWS.forEach((home, i) => {
    const fore = i < 2, side = i % 2 ? 1 : -1, hip = fore ? { x: chest.x - 1, y: chest.y + side * 6 } : { x: rump.x + 2, y: rump.y + side * 6 };
    if (!(fore ? f.arms : f.legs)[i % 2]) { root.put('stub', hip.x - (fore ? -2 : 2), hip.y + side, 3, { rot: fore ? side * 0.9 : Math.PI, sx: 0.65 }); return; }
    const p = rig.walk.local(i, f.x, f.y, f.a, SIZE), t = (rig.stride - FALLS[i] + 1) % 1;
    // On the ground a paw is swept back under the body, then it swings forward quickly for the next stride.
    const down = t < 0.34, gx = down ? mix(13, -13, t / 0.34) : mix(-13, 13, ease((t - 0.34) / 0.66)), lift = down ? 0 : Math.sin((t - 0.34) / 0.66 * Math.PI);
    let px = mix(p.x, home.x + gx * (fore ? 1 : 1.1), run), py = mix(p.y, home.y * (1 - 0.25 * lift), run);
    px = mix(px, fore ? 33 : -37, up); py = mix(py, home.y * 0.85, up); px += (fore ? 3 : 4) * w; py *= 1 + w * 0.45;
    // Sits back on its haunches to howl, with its hind feet spread under it.
    if (!fore) { px += out * 9; py *= 1 + out * 0.45; }
    const foot = { x: px, y: py }, z = mix(p.lift, lift, run) * 3 + up * 4;
    root.limb('hdLeg', hip, { x: (hip.x + px) / 2 + (fore ? -2.5 : 3), y: (hip.y + py) / 2 + side * (1.4 + w * 3) }, foot, [-14, 12], 1.5 + z, side < 0, 1.35);
  });
  const t0 = { x: rump.x - 4, y: rump.y }, wag = rig.tail.x * (1 - 0.8 * Math.min(1, out));
  root.limb('hdTail', t0, { x: t0.x - 9, y: t0.y + wag * 0.5 }, { x: t0.x - 17 + w * 3, y: t0.y + wag * 1.6 }, [-12, 11], high - 3, false);
  root.limb('hdBody', rump, mid, chest, [-19, 13], high, false, 1 + w * 0.1 - up * 0.06);
  const h = root.turned(rig.head.x + rig.reel.x * 0.7, chest.x + 11 - w * 3 + up * 2 - out * 7 + gasp * 4, chest.y + rig.curve.x * 0.5), gape = Math.max(w * 0.85, up, out * (0.5 + 0.06 * Math.sin(rig.time * 31)));
  if (!hasHead) { h.put('stub', -4, 0, high + 1, { sx: 0.8 }); return; }
  for (const s of [-1, 1]) { const o = 0.03 + gape * 0.62; h.put('hdJaw', 1 + Math.cos(o) * 5.5, s * (0.6 + Math.sin(o) * 6), high - 1, { rot: s * o, flip: s < 0, sx: 0.85, sy: 0.95 }); }
  // The top of the muzzle folds away as it tears down the middle.
  if (gape < 0.7) h.put('hdSnout', 7, 0, high, { sy: 1 - gape * 1.35, sx: 1 - out * 0.35 });
  if (gape > 0.05) h.put('bloom', 5, 0, high - 1, { sx: 0.16 + 0.27 * ease(gape * 1.2), rot: f.trait * 6 });
  // Thrown back, a head is shorter from above.
  h.put('hdHead', 0, 0, high + 1 + out * 5, { sx: 1.12 - out * 0.26, sy: 1 + out * 0.08 });
  shineOut(gfx, 'hound', f.trait, rig.time, 'head', h, high + 10 + out * 5, 1);
}
/** A dog lies on its side, seen in profile, with its legs out to one side and its head thrown back. */
export function drawDeadHound(gfx: Renderer, x: number, y: number, lay: Lay, flat: number, has: Parts, tint: Tint) {
  // `s` is the side its legs fall to. That is also the side left facing up.
  const k = ease(flat), s = lay.pose % 2 ? 1 : -1, near = s > 0 ? 1 : 0, f = new Frame(gfx, x, y, lay.a, tint), limp = (lay.pose % 5) * 0.07, z = (1 - k) * 7, roll = mix(0.6, 1, k);
  const leg = (fore: boolean, i: number, hx: number, hy: number, turn: number, high: number) => {
    const there = (fore ? has.arms : has.legs)[i], long = mix(0.45, 1, k), from = spin({ x: 0, y: -15 * long }, turn), art = fore ? there ? 'hdFore' : 'hdForeCut' : there ? 'hdHind' : 'hdHindCut';
    f.put(art, hx - from.x, (hy - from.y) * s, high, { rot: turn * s, sy: long, sx: 1, flip: s < 0 });
  };
  leg(false, 1 - near, -14, 2, -0.2 + limp, 0.2);
  leg(true, 1 - near, 14, 2, -0.5 - limp, 0.2);
  f.limb('hdTail', { x: -23, y: -1 * s }, { x: -32, y: 2 * s }, { x: -39, y: (8 - limp * 30) * s }, [-12, 11], 0.5, false);
  f.put('hdSide', 0, 0, 1 + z, { sy: roll, sx: 1, flip: s < 0 });
  leg(false, near, -18, 1, 0.3 - limp, 1.6 + z);
  leg(true, near, 11, 2, -0.12 + limp, 1.6 + z);
  if (!has.head) { f.put('stub', 28, -5 * s, 2 + z, { sx: 0.8, rot: -0.3 * s }); return; }
  f.put('hdProfile', 35, (-7.5 - limp * 4) * s, 2 + z, { rot: (-0.35 - limp) * s * k, flip: s < 0, sy: mix(0.75, 1, k), sx: 1 });
}
