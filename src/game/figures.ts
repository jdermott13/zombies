import type { Renderer } from '../core/renderer';
import { TAU, clamp } from '../core/math';
import { half, place, type Art, type Look, type Tint } from './art';

interface Pt { x: number; y: number }
/** Bodies are drawn a little smaller than they were sculpted. */
const SIZE = 0.88;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => { const k = clamp(t, 0, 1); return k * k * (3 - 2 * k); };

/** Draws parts in a body's own frame: +x is forward and +y is its right hand. */
class Frame {
  private c: number;
  private s: number;
  constructor(private gfx: Renderer, private x: number, private y: number, private a: number, private tint: Tint, private size = SIZE) { this.c = Math.cos(a); this.s = Math.sin(a); }
  put(art: Art, fx: number, fy: number, z: number, look: Look = {}) {
    const k = this.size, t = look.tint, tint: Tint = t ? [t[0] * this.tint[0], t[1] * this.tint[1], t[2] * this.tint[2]] : this.tint;
    place(this.gfx, art, this.x + (fx * this.c - fy * this.s) * k, this.y + (fx * this.s + fy * this.c) * k, this.a + (look.rot ?? 0), z, { ...look, sx: (look.sx ?? 1) * k, sy: (look.sy ?? look.sx ?? 1) * k, tint });
  }
  /** Stretches a piece between two points. `from` and `to` are where its joints lie along its own length. */
  bone(art: Art, a: Pt, b: Pt, from: number, to: number, z: number, look: Look = {}) {
    const l = Math.hypot(b.x - a.x, b.y - a.y), turn = Math.atan2(b.y - a.y, b.x - a.x), sx = clamp(l / (to - from), 0.55, 1.2), mid = (from + to) / 2 * sx;
    this.put(art, (a.x + b.x) / 2 - Math.cos(turn) * mid, (a.y + b.y) / 2 - Math.sin(turn) * mid, z, { ...look, rot: turn, sx, sy: 1 });
  }
}
/** Where the elbow goes for a hand to reach a point. `side` picks which way it bends. */
function elbow(s: Pt, h: Pt, l1: number, l2: number, side: number): Pt {
  const dx = h.x - s.x, dy = h.y - s.y, d = clamp(Math.hypot(dx, dy), Math.abs(l1 - l2) + 0.5, l1 + l2 - 0.2), a = Math.atan2(dy, dx), b = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1)) * side;
  return { x: s.x + Math.cos(a + b) * l1, y: s.y + Math.sin(a + b) * l1 };
}

export interface PlayerPose {
  x: number; y: number; a: number; step: number; time: number; tint: Tint; rifle: boolean;
  /** 1 as a shot goes off, fading to 0; then how far through working the lever, 0 to 1. */
  recoil: number; lever: number;
  /** Direction of the hatchet from the aim, which side it swings from, and how much longer than usual it reaches. */
  swing: number; side: number; long: number; swinging: boolean;
  /** 0 to 1 through a dodge. */
  roll: number;
}
/** Draws the player and returns where the weapon sits, so growths can be added to it. */
export function drawPlayer(gfx: Renderer, p: PlayerPose, extra: () => void) {
  const stride = Math.sin(p.step), breath = Math.sin(p.time * 2.1) * 0.35, dip = Math.sin(p.roll * Math.PI);
  const feet = new Frame(gfx, p.x, p.y, p.a, p.tint), twist = p.rifle ? 0 : clamp(p.swing, -1.6, 1.6) * 0.16;
  feet.put('boot', 1 + stride * 11, -6.5, 0, { rot: -0.08 });
  feet.put('boot', 1 - stride * 11, 6.5, 0, { rot: 0.08, flip: true });
  const f = new Frame(gfx, p.x, p.y, p.a + twist + stride * 0.03, p.tint, SIZE * (1 - dip * 0.12));
  const arm = (s: Pt, h: Pt, side: number, z: number, flip: boolean) => {
    const e = elbow(s, h, 13, 15.5, side);
    f.bone('sleeve', s, e, -6, 6.5, z, { flip });
    f.bone('glove', e, h, -8, 6.6, z + 1, { flip });
  };
  const right = { x: 5, y: 13.5 }, left = { x: 5, y: -13.5 };
  if (p.rifle) {
    const kick = p.recoil * 4.5, work = Math.sin(clamp(p.lever, 0, 1) * Math.PI), rx = 31 - kick, ry = 5 + work, turn = -0.03 + work * 0.07;
    arm(left, { x: rx - 1.5, y: ry - 2 }, -1, 11, false);
    f.put('rifle', rx, ry, 17, { rot: turn, gloss: 0.4 });
    arm(right, { x: rx - 14 - work * 5, y: ry + 2.6 + work * 4 }, 1, 11, true);
  } else {
    const a = p.swing, out = p.swinging ? 21 : 15, hx = 7 + Math.cos(a) * out, hy = 4 + Math.sin(a) * out;
    f.put('hatchet', hx + Math.cos(a) * (13 + p.long / 2), hy + Math.sin(a) * (13 + p.long / 2), 17, { rot: a, sx: 1 + p.long / 40, sy: 1, flip: p.side < 0 });
    arm(right, { x: hx, y: hy }, 1, 13, true);
    arm(left, p.swinging ? { x: 12, y: -21 } : { x: 21 + stride, y: -10 }, -1, 11, false);
  }
  f.put('coat', breath * 0.3 - 1, 0, 12);
  f.put('cap', 4 + breath * 0.4, 0, 21, { rot: -twist * 0.7 });
  extra();
}

export interface ShamblerPose {
  x: number; y: number; a: number; step: number; trait: number; time: number; tint: Tint; arms: readonly [boolean, boolean]; legs: boolean; head: boolean;
  /** 0 to 1 as an attack gathers, and 0 to 1 while it springs. */
  coil: number; leap: number;
  /** 0 to 1 while reeling from a hit. */
  reel: number;
  /** 0 standing, 1 flat on the ground. */
  down: number;
}
/** One worker, standing, crawling, reeling, attacking or dead. Every state blends into the next. */
export function drawShambler(gfx: Renderer, given: ShamblerPose) {
  // Dead skin and filthy cloth give back little light.
  const p = { ...given, tint: given.tint.map((v) => v * 0.74) as unknown as Tint };
  const { coil: w, leap, trait } = p, down = ease(p.down), up = 1 - down, crawl = !p.legs, low = Math.max(down, crawl ? 0.8 : 0);
  const wild = (n: number) => { const v = Math.sin(trait * 97.3 + n * 41.7) * 43758.5; return v - Math.floor(v) - 0.5; };
  const s = Math.sin(p.step * 1.6), calm = (1 - w) * up;
  // One leg swings and the other is dragged after it.
  const feet = new Frame(gfx, p.x, p.y, p.a, p.tint);
  if (p.legs) {
    const spread = down * 0.5;
    feet.put('shBoot', mix(2 + s * 11 * (1 - w) + leap * 6, -21, down), mix(-7, -9 + wild(1) * 8, down), 0, { rot: mix(-0.1, spread + wild(2) * 0.7, down) });
    feet.put('shBoot', mix(-3 - s * 5 * (1 - w) - leap * 9, -22, down), mix(7, 9 + wild(3) * 8, down), 0, { rot: mix(0.38, -spread + wild(4) * 0.7, down), flip: true });
  } else for (const y of [-6, 6]) feet.put('stub', -16, y, 1, { rot: Math.PI + y * 0.05, sx: 1.05 });
  // Everything above the feet draws back, shudders, then throws itself forward.
  const back = (-8 * Math.min(1, w * 2.2) * (1 - leap) + 7 * leap) * up - p.reel * 5, shake = w * (1 - leap) * 1.4, jx = (Math.random() - 0.5) * 2 * shake, jy = (Math.random() - 0.5) * 2 * shake;
  const sway = (s * 0.13 * calm) * (crawl ? 1.6 : 1) + p.reel * (trait > 0.5 ? 0.5 : -0.5) + down * wild(5) * 0.5, lean = s * 1.8 * calm;
  const cx = Math.cos(p.a), sy = Math.sin(p.a), f = new Frame(gfx, p.x + cx * (back + jx) - sy * (lean + jy), p.y + sy * (back + jx) + cx * (lean + jy), p.a + sway, p.tint, SIZE * (1 - 0.07 * w * (1 - leap)));
  const base = mix(12, 1, low);
  for (const i of [0, 1] as const) {
    const side = i ? 1 : -1, sh = { x: 3 - w * 3 * (1 - leap) + leap * 3, y: side * 14.5 };
    if (!p.arms[i]) { f.put('stub', sh.x + 1, side * 17.5, base + 3, { rot: side * 1.1, sx: 1.15 }); continue; }
    // Arms hang forward unevenly, drag wide while it coils, then snap together out in front.
    const drag = crawl && !p.down ? Math.sin(p.step * 1.6 + i * Math.PI) * 8 : 0;
    let hx = (i ? 24 : 29) + s * side * 3.5 * calm + drag, hy = side * ((i ? 15 : 11) + trait * 5);
    hx = mix(hx, -9, w * (1 - leap)); hy = mix(hy, side * 34, w * (1 - leap));
    hx = mix(hx, 36, leap); hy = mix(hy, side * 7, leap);
    hx = mix(hx, 4 + wild(6 + i) * 10, p.reel * 0.8); hy = mix(hy, side * 33, p.reel * 0.8);
    hx = mix(hx, 6 + wild(8 + i) * 44, down); hy = mix(hy, side * (30 + wild(10 + i) * 10), down);
    const h = { x: hx, y: hy }, e = elbow(sh, h, 13.5, 18, (w > 0.3 && leap < 0.5) || down > 0.5 ? -side : side);
    f.bone('shFore', e, h, -13, 5, base - 1, { flip: !i });
    f.bone('shUpper', sh, e, -7, 6.5, base, { flip: !i });
  }
  f.put('shBody', 0, 0, base + 1, { tall: mix(1, 0.8, low) });
  const nod = p.reel * wild(12) * 1.6 + down * wild(13) * 1.9 + Math.sin(p.time * 1.3 + trait * TAU) * 0.13 * calm + Math.sin(p.step * 0.8) * 0.1 * calm;
  const hx = 10.5 - w * 5 * (1 - leap) + leap * 3 + down * 3;
  if (p.head) f.put('shHead', hx, nod * 3, mix(18, 3, low), { rot: nod });
  else f.put('stub', 8, 0, base + 7, { sx: 1.1 });
  // The growth splits open, wider and paler as the blow comes.
  if (w > 0.03 && !p.down) { const o = ease(w * 1.25) * (1 + Math.sin(p.time * 31) * 0.04); f.put('bloom', -3, 5, base + 14, { rot: trait * 6 + w * 0.5, sx: 0.3 + 0.62 * o }); }
}
export { half };
