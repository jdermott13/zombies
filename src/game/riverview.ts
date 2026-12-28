import type { Sound } from '../core/audio';
import type { Renderer } from '../core/renderer';
import { TAU, angleTo, clamp } from '../core/math';
import { place, type Tint } from './art';
import { BUILDS, Frame, PersonRig, drawLying, drawPerson, type Doing, type Lay, type Person } from './figures';
import type { Foe } from './game';
import type { Look } from './looks';
import { ease, mix, type Pt } from './motion';
import { BURST, GRIP, LURK, hook, lying, type Hook } from './river';

type Sounds = Pick<Look, 'voice' | 'coil'>;
type Make = (kind: Person, sounds: Sounds, make?: () => PersonRig) => Look<PersonRig>;
const whole = (f: Foe) => ({ arms: f.arms, legs: f.legs, head: true });
const shade = (t: Tint, r: number, g = r, b = r): Tint => [t[0] * r, t[1] * g, t[2] * b];
/** How loud something is, and how much of its top end carries, at a distance. */
const carry = (s: Sound, d: number) => { const near = Math.max(0, 1 - s.far(d) / 620); return { gain: 0.05 + 0.22 * near, cut: 260 + 1100 * near }; };

// --- the Drowned ---
/** Keeps the way it lay from the water to its feet. */
class DrownedRig extends PersonRig {
  lay?: Lay;
  constructor() { super('drowned'); }
  override update(dt: number, f: Foe, now: Doing) {
    if (lying(f)?.under) this.lay = { a: f.a, up: f.trait > 0.4, pose: Math.floor(f.trait * 997) };
    super.update(dt, f, now);
  }
}
/** Bubbles that come up in ones and twos and burst. They come faster as it stirs. */
function bubbles(gfx: Renderer, x: number, y: number, trait: number, time: number, stir: number) {
  for (let i = 0; i < 8 + stir * 5; i++) {
    const every = 1.1 + ((trait * 7 + i * 0.37) % 1) * 0.9, n = (time * (1 + stir) + i * 0.41 + trait * 9) / every, t = n % 1, seed = Math.floor(n) * 2.4 + i * 1.7 + trait * 20;
    const r = (1 + ((seed * 0.37) % 1) * 1.9) * ease(t * 1.6), a = seed % TAU, d = 3 + (seed * 1.3) % 10, px = x + Math.cos(a) * d, py = y + Math.sin(a) * d;
    if (t > 0.86) { const o = (t - 0.86) / 0.14; for (let k = 0; k < 5; k++) gfx.shape(0, px + Math.cos(k * 1.26) * (2 + 3 * o), py + Math.sin(k * 1.26) * (2 + 3 * o), 0.7 * (1 - o * 0.6), 0.7 * (1 - o * 0.6), 0, 2, 0.42, 0.47, 0.44, 0.9); continue; }
    gfx.shape(0, px, py, r, r, 0, 2, 0.3, 0.36, 0.33, 1);
    gfx.shape(0, px - r * 0.3, py - r * 0.3, r * 0.4, r * 0.4, 0, 3, 0.78, 0.84, 0.8, 1);
  }
}
/** Water thrown off as it stands. */
function pour(gfx: Renderer, x: number, y: number, trait: number, k: number) {
  for (let i = 0; i < 16; i++) {
    const a = i * 2.4 + trait * 9, t = clamp(k * 1.5 - (i % 5) * 0.1, 0, 1), d = 8 + 30 * t * (0.6 + (i * 0.37) % 0.6);
    if (t > 0 && t < 1) gfx.shape(0, x + Math.cos(a) * d, y + Math.sin(a) * d, 1.7 * (1 - t) + 0.5, 1, a, 3 + 22 * Math.sin(t * Math.PI), 0.36, 0.42, 0.39, 1);
  }
}

// --- the Hooker-on ---
class HookerRig extends PersonRig {
  constructor() { super('hooker'); }
  override update(dt: number, f: Foe, now: Doing) {
    super.update(dt, f, { ...now, hands: hands(hook(f), now) });
  }
}
/** Two hands on a rope, one after the other. A hand takes hold as far out as it can, draws straight back to the hip, lets go, and comes round wide for the next hold. */
const over = (t: number, side: number): Pt => {
  const k = (t % 1 + 1) % 1;
  if (k < GRIP.pull) { const p = ease(k / GRIP.pull); return { x: mix(42, 3, p), y: mix(1, side * 11, p * p) }; }
  const o = ease((k - GRIP.pull) / (1 - GRIP.pull)), wide = Math.sin(o * Math.PI);
  return { x: mix(3, 42, o), y: mix(side * 11, 1, o) + side * wide * 15 };
};
/** Whether a hand has hold of the rope. */
const holds = (t: number) => (t % 1 + 1) % 1 < GRIP.pull;
/** Which hands have hold of it, so many seconds into a haul. */
export const grips = (t: number) => [holds(t * GRIP.rate), holds(t * GRIP.rate + 0.5)] as const;
function hands(m: Hook, now: Doing): readonly [Pt, Pt] | undefined {
  if (m.phase === 'whirl') return [{ x: 27, y: -9 }, { x: 9 + Math.cos(spin(m)) * 3, y: 20 + Math.sin(spin(m)) * 3 }];
  if (m.phase === 'fly') return [{ x: 14, y: -22 }, { x: 38, y: 4 }];
  if (m.phase === 'haul' || (m.phase === 'reel' && m.far > 0)) return [over(m.t * GRIP.rate, -1), over(m.t * GRIP.rate + 0.5, 1)];
  return now.leap || now.coil > 0 ? undefined : [{ x: 16, y: -13 }, { x: 19, y: 18 }];
}
/** Where the hook is on its circle, from straight ahead. It ends a quarter turn short of the throw. */
const spin = (m: Hook) => { const left = Math.max(0, 0.85 - m.t); return -1.2 - left * (9 + (0.85 - left) * 9); };
function rope(gfx: Renderer, a: Pt, b: Pt, z: number, tint: Tint, slack: number, time: number) {
  const dx = b.x - a.x, dy = b.y - a.y, long = Math.hypot(dx, dy), n = Math.max(1, Math.ceil(long / 20)), nx = -dy / (long || 1), ny = dx / (long || 1);
  // Slack runs out toward both ends, where it is held.
  const at = (i: number) => { const t = i / n, w = Math.sin(t * Math.PI) * slack * Math.sin(t * 9 + time * 21); return { x: a.x + dx * t + nx * w, y: a.y + dy * t + ny * w }; };
  for (let i = 0; i < n; i++) { const p = at(i), q = at(i + 1), l = Math.hypot(q.x - p.x, q.y - p.y); place(gfx, 'hkRope', (p.x + q.x) / 2, (p.y + q.y) / 2, Math.atan2(q.y - p.y, q.x - p.x), z, { sx: (l + 0.8) / 28, sy: 0.85, tint, tall: 0.6 }); }
}
/** The hook by its grip, pointing `a`. */
const iron = (gfx: Renderer, p: Pt, a: number, z: number, tint: Tint) => place(gfx, 'hkHook', p.x + Math.cos(a) * 9, p.y + Math.sin(a) * 9, a, z, { sx: 0.95, tint });
function drawHook(gfx: Renderer, x: number, y: number, f: Foe, rig: PersonRig, tint: Tint) {
  if (!f.arms[1]) return;
  const m = hook(f), body = new Frame(gfx, x, y, f.a, tint, BUILDS.hooker.size).turned(rig.twist.x, rig.sway.x, rig.sway.y), right = body.at(rig.hands[1]), left = body.at(rig.hands[0]);
  if (m.phase === 'whirl') {
    // Round and round above his head on a short length, faster and wider until he lets go.
    const a = f.a + spin(m), r = mix(14, 34, ease(m.t / 0.5)), p = { x: right.x + Math.cos(a) * r, y: right.y + Math.sin(a) * r };
    rope(gfx, right, p, 40, tint, 0, 0); iron(gfx, p, a + 0.5, 41, tint);
    if (f.arms[0]) rope(gfx, left, right, 14, tint, 5, 0);
  } else if (m.far > 0 && m.phase !== 'walk') {
    const end = { x: x + Math.cos(m.a) * m.far, y: y + Math.sin(m.a) * m.far }, taut = m.phase === 'haul', pulling = m.phase !== 'fly' && f.arms[0], first = pulling && holds(m.t * GRIP.rate) && (!holds(m.t * GRIP.rate + 0.5) || rig.hands[0].x > rig.hands[1].x), from = first ? left : right, back = first ? right : left;
    rope(gfx, from, taut ? { x: end.x - Math.cos(m.a) * 17, y: end.y - Math.sin(m.a) * 17 } : end, taut ? 30 : 11, tint, taut ? 0.4 : m.phase === 'fly' ? 5 * (1 - m.far / 400) : 3, rig.time);
    iron(gfx, { x: end.x - Math.cos(m.a) * (taut ? 19 : 4), y: end.y - Math.sin(m.a) * (taut ? 19 : 4) }, m.a, taut ? 46 : 14, tint);
    if (pulling) {
      // Past the hand that pulls it goes through the other, or straight to his hip, and what he has drawn in piles up beside him.
      const hip = body.at({ x: -2, y: 15 }), both = grips(m.t).every(Boolean), much = taut ? Math.min(6, m.t * 5) : 6 * Math.min(1, m.far / 60);
      if (both) rope(gfx, from, back, 13, tint, 0.6, 0);
      rope(gfx, both ? back : from, hip, 6, tint, 1.2, 0);
      if (much > 0.4) {
        const at = (n: number) => { const a = n * 0.62 + f.trait * 6, r = (6.5 + 2.6 * Math.sin(n * 0.37 + f.trait * 9)) * Math.min(1, 0.5 + much / 6); return body.at({ x: -7 + Math.cos(a) * r * 1.25 + Math.sin(n * 0.11) * 3, y: 30 + Math.sin(a) * r }); };
        rope(gfx, hip, at(0), 4, tint, 2, 1);
        for (let n = 0; n < much * 10; n++) rope(gfx, at(n), at(n + 1), 0.6 + n * 0.05, tint, 0, 0);
      }
    }
  } else {
    iron(gfx, right, f.a + rig.twist.x + 0.5 + Math.sin(rig.time * 1.7 + f.trait * 9) * 0.12, 15, tint);
    if (f.arms[0]) rope(gfx, left, right, 9, tint, 6, f.trait);
  }
}

// --- all three ---
export const riverLooks = (person: Make) => {
  const dw = person('drowned', {
    // Air coming up through water.
    voice(s, pan, d) { const { gain, cut } = carry(s, d); s.tone('sawtooth', 74 + Math.random() * 26, 52, 0.8, gain * 0.9, pan, cut * 0.7); for (let i = 0; i < 5; i++) s.burst('bandpass', 380 + Math.random() * 420, 0.07, gain * 1.5, pan, 900, i * (0.07 + Math.random() * 0.07)); },
    coil(s, pan, long) { s.tone('sawtooth', 54, 132, long, 0.22, pan, 620); s.burst('bandpass', 260, long, 0.6, pan, 1250, 0, true); for (let i = 0; i < 7; i++) s.burst('bandpass', 500 + i * 110, 0.05, 0.4, pan, 1100, long * (1 - (1 - i / 7) ** 1.6)); },
  }, () => new DrownedRig()), hk = person('hooker', {
    voice(s, pan, d) { const { gain, cut } = carry(s, d); s.tone('sawtooth', 66 + Math.random() * 20, 49, 0.9, gain, pan, cut * 0.8); s.tone('triangle', 1900 + Math.random() * 300, 1850, 0.16, gain * 0.35, pan); },
    // The hook going round, each pass shorter than the last.
    coil(s, pan, long) { s.tone('sawtooth', 50, 104, long, 0.2, pan, 560); for (let i = 0; i < 6; i++) s.burst('bandpass', 380 + i * 130, 0.15, 0.4 + i * 0.07, pan, 1000 + i * 180, long * (1 - (1 - i / 6) ** 1.4), true); },
  }, () => new HookerRig()), bl = person('bloat', {
    voice(s, pan, d) { const { gain, cut } = carry(s, d); s.tone('sawtooth', 46 + Math.random() * 12, 38, 1.3, gain * 1.2, pan, cut * 0.6); s.burst('lowpass', 240, 0.9, gain, pan, 120, 0.1, true); },
    coil(s, pan, long) { s.tone('sawtooth', 40, 84, long, 0.34, pan, 420); s.burst('lowpass', 260, long, 0.8, pan, 900, 0, true); },
  });
  const drowned: Look<PersonRig> = {
    ...dw,
    draw(gfx, x, y, f, rig, tint, waking) {
      const m = lying(f), lay = (rig as DrownedRig).lay;
      if (!m || !lay || (!m.under && m.rise <= 0)) { dw.draw(gfx, x, y, f, rig, tint, waking); return; }
      const k = m.under ? 1 : m.rise / LURK.rise, up = clamp((1 - k) * 2, 0, 1), mid = { x: x + Math.cos(lay.a) * 16, y: y + Math.sin(lay.a) * 16 };
      // Seen through brown water it is hardly more than a stain.
      if (k > 0.52) drawLying(gfx, x, y, 'drowned', lay, 1, whole(f), shade(tint, mix(0.3, 0.8, up), mix(0.33, 0.8, up), mix(0.28, 0.8, up)));
      else drawPerson(gfx, x, y, f, rig, whole(f), shade(tint, mix(1, 0.8, k / 0.52)), k / 0.52, lay.a - f.a);
      if (k > 0.4) bubbles(gfx, mid.x, mid.y, f.trait, rig.time, m.under ? 0 : 1);
      if (!m.under) pour(gfx, x, y, f.trait, 1 - k);
    },
  };
  const hooker: Look<PersonRig> = {
    ...hk,
    draw(gfx, x, y, f, rig, tint, waking) { hk.draw(gfx, x, y, f, rig, tint, waking); if (!waking?.left) drawHook(gfx, x, y, f, rig, tint); },
    dead(gfx, x, y, k, rig, lay, age, tint) {
      if (k.foe.arms[1]) {
        const s = lay.up ? -1 : 1, out = ease(age / 0.4), long = mix(20, 32, out), p = { x: x + Math.cos(lay.a + s * 1.5) * long, y: y + Math.sin(lay.a + s * 1.5) * long }, q = { x: x + Math.cos(lay.a + s * 2.4) * 40, y: y + Math.sin(lay.a + s * 2.4) * 40 };
        rope(gfx, { x, y }, q, 0.4, tint, 5, 1); rope(gfx, q, p, 0.4, tint, 4, 2); iron(gfx, p, mix(k.a, k.a + angleTo(k.a, lay.a + s * 0.6), out), mix(12, 0.5, out), tint);
      }
      hk.dead(gfx, x, y, k, rig, lay, age, tint);
    },
  };
  const bloat: Look<PersonRig> = {
    ...bl, pool: 1.25, hide: 13,
    dead(gfx, x, y, k, rig, lay, age, tint) {
      const has = { arms: k.foe.arms, legs: k.foe.legs, head: k.head };
      if (age < 0.13 && rig) { bl.dead(gfx, x, y, k, rig, lay, age, tint); return; }
      // It fills until the skin shines and shudders, and then there is only the rind.
      const t = clamp(age / BURST.fuse, 0, 1), swell = 1 + 0.3 * ease(t) + Math.sin(age * 52) * 0.035 * t;
      if (age < BURST.fuse) drawLying(gfx, x, y, 'bloat', lay, Math.min(1, age / 0.35), has, [tint[0] * (1 + 0.5 * t), tint[1] * (1 + 0.32 * t), tint[2] * (1 + 0.2 * t)], { size: swell });
      else drawLying(gfx, x, y, 'bloat', lay, 1, has, tint, { art: 'blHusk', size: 1 });
    },
  };
  return { drowned, hooker, bloat };
};
