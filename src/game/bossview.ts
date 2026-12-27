import type { Sound } from '../core/audio';
import type { Renderer } from '../core/renderer';
import { TAU, angleTo, clamp } from '../core/math';
import { place, print, type Tint } from './art';
import { ARC, MOVES, bear, watch, type HaulEvent, type Man, type Move } from './boss';
import { Frame, spin } from './figures';
import type { Event, Foe, Game } from './game';
import { Spring, Spring2, Walker, ease, joint, mix, type Pt } from './motion';
import type { Part } from './parts';

/** Where its paws belong: fore left, fore right, hind left, hind right. A bear moves both feet of a side together, so it rolls as it walks. */
const PAWS = [{ x: 40, y: -25, group: 0, drag: 1.5 }, { x: 40, y: 25, group: 1, drag: 1.5 }, { x: -35, y: -25, group: 0, drag: 1.7 }, { x: -35, y: 25, group: 1, drag: 1.7 }] as const;
/** When each paw lands at a gallop, as a share of the stride. */
const FALLS = [0.5, 0.62, 0.1, 0] as const;
/** The Walker thinks in people-sized steps, so the bear's are measured in bigger units. */
const STEP = 1.7;
/** How much larger it is than it was sculpted. The men on its back are the size of men. */
const BIG = 1.2, MAN = 0.72, SAWYER = 0.8;
const ARM = [17, 17.8] as const;
const NUMBER = { axe: 0, pike: 1, saw: 2 } as const;
type N = 0 | 1 | 2;
const art = <T extends string>(name: T, n: N) => `${name}${n}` as `${T}${N}`;
/** Which way each man leans out of it when nothing is happening. */
const LEAN = { axe: -0.55, pike: 0.4, saw: Math.PI } as const;
/** The saw is carried crosswise, teeth outward. Pointing straight back it would look like part of the bear. */
const CARRY = -1.3;
/** Half the length of each tool as drawn, and how large. */
const TOOL = { axe: { art: 'haulAxe', half: 34, size: 0.96 }, pike: { art: 'haulPike', half: 73, size: 0.94 }, saw: { art: 'haulSaw', half: 44, size: 0.85 } } as const;

/** One man's body: which way he is turned, and where his tool points and how far out it is held. */
class ManRig {
  readonly turn: Spring;
  readonly tool: Spring;
  /** From his middle to the near end of the tool. */
  readonly out = new Spring(10);
  /** 1 while he carries the tool across his chest with a hand on each half, 0 when he has it by the end. */
  readonly across = new Spring(0);
  readonly lean = new Spring2(0, 0);
  readonly nod = new Spring(0);
  constructor(readonly job: Man['job']) { const a = LEAN[job]; this.turn = new Spring(a); this.tool = new Spring(job === 'saw' ? a + CARRY : a); if (job === 'saw') { this.across.set(1); this.out.set(-37); } }
}
/** The smooth body of The Haul. */
export class HaulRig {
  readonly walk = new Walker(PAWS.map((p) => ({ ...p, x: p.x * BIG / STEP, y: p.y * BIG / STEP })));
  readonly men = [new ManRig('axe'), new ManRig('pike'), new ManRig('saw')] as const;
  /** Rearing before a maul, coming down with it, crouching before a charge, and running. */
  readonly rear = new Spring(0);
  readonly slam = new Spring(0);
  readonly crouch = new Spring(0);
  readonly run = new Spring(0);
  readonly reel = new Spring(0);
  readonly gape = new Spring(0);
  readonly curve = new Spring(0);
  readonly head = new Spring(0);
  readonly roll = new Spring(0);
  stride = 0;
  time = 0;
  /** Toward the player, for the head to follow. */
  look = 0;
  private facing: number | undefined;
  update(dt: number, f: Foe) {
    const h = bear(f), on = (m: Move, phase: string) => h.move === m && h.phase === phase, pace = Math.hypot(f.vx, f.vy), turned = clamp(angleTo(this.facing ?? f.a, f.a) / dt, -5, 5);
    this.time += dt;
    this.facing = f.a;
    this.walk.update(dt, f.x, f.y, f.a, f.vx, f.vy, STEP);
    const charging = on('charge', 'strike'), k = h.coil;
    this.stride = (this.stride + pace * dt / 150) % 1;
    this.run.to(charging ? 1 : 0, dt, charging ? 16 : 7);
    this.rear.to(on('maul', 'tell') ? ease(k * 1.5) : 0, dt, on('maul', 'strike') ? 40 : 11);
    this.slam.to(on('maul', 'strike') || (on('maul', 'rest') && h.t < 0.25) ? 1 : 0, dt, on('maul', 'strike') ? 42 : 8);
    this.crouch.to(on('charge', 'tell') ? ease(k * 1.8) : 0, dt, 12);
    this.reel.to(h.phase === 'reel' ? 1 : 0, dt, h.phase === 'reel' ? 20 : 6, 0.7);
    const roar = on('maul', 'tell') || on('charge', 'tell') ? ease(k * 2) : charging || on('maul', 'strike') ? 0.8 : h.phase === 'reel' ? 0.7 : 0.05 + 0.05 * Math.sin(this.time * 1.9);
    this.gape.to(roar, dt, 16, 0.8);
    this.curve.to(turned * 2.4, dt, 6, 0.8);
    this.head.to(clamp(this.look, -0.55, 0.55) * (1 - this.run.x) + clamp(turned * 0.12, -0.25, 0.25) + Math.sin(this.time * 1.3) * 0.07 + this.reel.x * Math.sin(this.time * 7) * 0.3, dt, 8, 0.75);
    const l = this.foot(0, f), r = this.foot(1, f);
    this.roll.to((l.lift - r.lift) * 2.6, dt, 8);
    h.men.forEach((man, i) => this.pose(dt, f, man, this.men[i], pace));
  }
  /** A planted paw, in the bear's own frame. */
  foot(i: number, f: Foe) { const p = this.walk.local(i, f.x, f.y, f.a, STEP); return { x: p.x * STEP / BIG, y: p.y * STEP / BIG, lift: p.lift }; }
  private pose(dt: number, f: Foe, man: Man, rig: ManRig, pace: number) {
    const h = bear(f), { job } = man, mine = h.move === job, k = mine ? h.coil : 0, i = NUMBER[job], drift = Math.sin(this.time * (1.1 + i * 0.23) + i * 2), jolt = man.hurt * Math.sin(this.time * 31) * 0.12;
    let tool: number = LEAN[job] + (job === 'saw' ? CARRY : 0) + drift * 0.14, out = job === 'saw' ? -37 + drift * 3 : 10 + drift * 1.5, across = job === 'saw' ? 1 : 0, turn = LEAN[job] + drift * 0.12 + jolt, quick = 7, lean = { x: 2 + Math.sin(this.time * 2 + i) * (1 + pace * 0.012), y: this.roll.x * 0.4 };
    const swing = mine && h.phase === 'strike', after = mine && h.phase === 'rest' && h.t < 0.26;
    if (job === 'pike') {
      const aim = angleTo(f.a, h.aim);
      if (mine && h.phase === 'tell') { tool = aim; out = mix(10, -52, ease(k * 1.5)); turn = aim + 0.35 * ease(k * 1.5); lean = { x: -7 * ease(k * 1.4), y: 0 }; quick = 12; }
      // Tip to where the blow reaches: the pole is twice its half length, less what he keeps hold of.
      else if (swing || after) { tool = aim; out = 41; turn = aim; lean = { x: 15, y: 0 }; quick = 46; }
      else out = -30 + drift * 2;
    } else {
      const [from, to] = ARC[job], over = job === 'saw' ? 0.25 : 0.3;
      if (mine && h.phase === 'tell') { const q = ease(k * 1.6); tool = mix(tool, from - over, q); turn = mix(turn, from * (job === 'axe' ? 0.75 : 1), q); lean = { x: -5 * q, y: 0 }; out = mix(out, 14, q); across *= 1 - q; quick = 11; tool += Math.sin(this.time * 38) * 0.02 * q; }
      else if (swing) {
        // The blade is exactly where the rules say it is.
        const at = mix(from, to, h.swept);
        rig.tool.set(at); rig.out.to(20, dt, 45); rig.across.to(0, dt, 45);
        // It keeps its speed past the end of the blow, so the weight of it carries him round before he can stop it.
        rig.tool.v = (to - from) / MOVES[job].strike;
        rig.turn.to(at * (job === 'axe' ? 0.8 : 1), dt, 40); rig.lean.to({ x: 10, y: 0 }, dt, 30);
        return;
      } else if (after) { tool = to + over * 0.6; turn = to * (job === 'axe' ? 0.7 : 0.97); out = 19; across = 0; lean = { x: 7, y: 0 }; quick = 16; }
    }
    rig.across.to(across, dt, quick);
    rig.tool.to(tool, dt, quick, h.phase === 'rest' || h.phase === 'walk' ? 0.62 : 0.8); rig.out.to(out, dt, quick, 0.85); rig.turn.to(turn, dt, quick * 0.9, 0.75); rig.lean.to(lean, dt, 11, 0.7);
    rig.nod.to(drift * 0.35 + jolt * 3 - this.curve.x * 0.03, dt, 6, 0.5);
  }
}

/** What the bear is made of at this moment: its spine, and how high it stands. */
function spine(rig: HaulRig) {
  const up = clamp(rig.rear.x, 0, 1), down = clamp(rig.slam.x, 0, 1.2), low = clamp(rig.crouch.x, 0, 1), run = clamp(rig.run.x, 0, 1), turn = rig.stride * TAU, hurt = rig.reel.x;
  const reach = Math.sin(turn - 0.6) * 0.13 * run - up * 0.16 + down * 0.08 - low * 0.07;
  const chest = { x: 26 * (1 + reach) - up * 9 + down * 7 - low * 5 - hurt * 3, y: rig.curve.x * 0.5 + rig.roll.x }, rump = { x: -34 * (1 + reach) - low * 3 + up * 4, y: -rig.curve.x * 0.7 - rig.roll.x * 0.7 };
  return { up, down, low, run, turn, chest, rump, mid: { x: (chest.x + rump.x) / 2, y: -rig.curve.x * 0.9 + hurt * 2.4 * Math.sin(rig.time * 9) }, high: 9 + up * 9 - low * 3 + run * Math.max(0, Math.sin(turn + 2.4)) * 4 };
}
type Spine = Pick<ReturnType<typeof spine>, 'chest' | 'rump' | 'high'>;
/** Where a man is rooted once the spine has flexed under him. */
const seat = (s: Spine, m: Man): Pt => m.job === 'saw' ? { x: s.rump.x + 34 + m.x / BIG, y: s.rump.y + m.y / BIG } : { x: s.chest.x - 26 + m.x / BIG, y: s.chest.y + m.y / BIG };

function drawMan(root: Frame, s: Spine, man: Man, rig: ManRig, dead: number) {
  const n = NUMBER[man.job], at = seat(s, man), z = s.high + 17 - dead * 8, f = root.turned(rig.turn.x, at.x, at.y, man.job === 'saw' ? SAWYER : MAN), lean = { x: rig.lean.x * (1 - dead) + dead * 9, y: rig.lean.y };
  const { art: tool, half, size } = TOOL[man.job], a = rig.tool.x - rig.turn.x, near = rig.out.x, c = Math.cos(a), q = Math.sin(a), held = rig.across.x, base = 4 + held * 27;
  // Both hands on the tool, one near its end and one further up. The dead let go.
  const along = (d: number): Pt => ({ x: base + c * (near + d), y: q * (near + d) });
  const grip = man.job === 'pike' ? clamp(24 - near, 5, 64) : man.job === 'saw' ? 2 : 7, wide = man.job === 'saw' ? 5 : 0;
  const hands = [-1, 1].map((side) => { const p = along(man.job === 'saw' ? mix(grip, 37 - side * 14, held) : grip + (side > 0 ? 0 : 13)), w = side * wide * (1 - held), h = { x: p.x - q * w, y: p.y + c * w }; return { x: mix(h.x, 24, dead), y: mix(h.y, side * 21, dead) }; });
  if (dead < 0.3) f.put(tool, base + c * (near + half * size), q * (near + half * size), z + 3, { rot: a, sx: size, sy: size, gloss: 0.8 });
  for (const i of [0, 1] as const) {
    const side = i ? 1 : -1, sh = { x: 5 + lean.x, y: lean.y + side * 11.8 };
    f.limb(art('haulArm', n), sh, joint(sh, hands[i], ...ARM, side), hands[i], [-21, 14], z + 1, side < 0);
  }
  f.put(art('haulMan', n), 4 + lean.x * 0.75, lean.y, z + 4);
  f.put(art('haulFace', n), 14 + lean.x - dead * 1.5, lean.y + rig.nod.x * 4, z + 12 - dead * 5, { rot: rig.nod.x + dead * 0.6 });
}
/** Growth that has closed over it between one visit and the next. */
function overgrown(root: Frame, s: Spine, f: Foe) {
  const n = Math.min(3, bear(f).visit);
  for (let i = 0; i < n; i++) root.put('haulPlates', (s.chest.x + s.rump.x) / 2 + 2 - i * 5, (s.chest.y + s.rump.y) / 2, s.high + 1 + i, { flip: i % 2 === 1, rot: i * 0.12, sx: 1 + i * 0.04 });
}

export function drawHaul(gfx: Renderer, x: number, y: number, f: Foe, rig: HaulRig, tint: Tint) {
  const h = bear(f), root = new Frame(gfx, x, y, f.a, tint, BIG), s = spine(rig), { chest, rump, high, up, down, low, run } = s;
  PAWS.forEach((home, i) => {
    const fore = i < 2, side = i % 2 ? 1 : -1, hip = fore ? { x: chest.x - 2, y: chest.y + side * 13 } : { x: rump.x + 5, y: rump.y + side * 12 }, p = rig.foot(i, f);
    const t = (rig.stride - FALLS[i] + 1) % 1, flat = t < 0.34, gx = flat ? mix(26, -26, t / 0.34) : mix(-26, 26, ease((t - 0.34) / 0.66)), lift = flat ? 0 : Math.sin((t - 0.34) / 0.66 * Math.PI);
    let px = mix(p.x, home.x + gx, run), py = mix(p.y, home.y * (1 - 0.15 * lift), run), z = mix(p.lift, lift, run) * 5;
    if (fore) {
      // Up on its hind legs with its claws spread, then down with both together.
      px = mix(px, 40, up); py = mix(py, side * 45, up); px = mix(px, 64, Math.min(1, down)); py = mix(py, side * 15, Math.min(1, down)); z += up * 15;
      // Rakes the ground with one paw before it runs.
      if (side > 0) { const rake = Math.sin(rig.time * 10); px += low * (rake * 11 - 4); z += low * Math.max(0, Math.cos(rig.time * 10)) * 4; }
    }
    const far = Math.hypot(px - hip.x, py - hip.y);
    if (far > 54) { px = hip.x + (px - hip.x) * 54 / far; py = hip.y + (py - hip.y) * 54 / far; }
    root.limb(fore ? 'haulFore' : 'haulHind', hip, { x: (hip.x + px) / 2 - (fore ? 1 : -2), y: (hip.y + py) / 2 + side * 3.5 }, { x: px, y: py }, [-26, 24], 1 + z, side < 0, 0.92);
  });
  const nose = root.turned(rig.head.x, chest.x + 27 - up * 5 + down * 8 + low * 3, chest.y + rig.curve.x * 0.7 + rig.head.x * 8, 1 + up * 0.06), gape = clamp(rig.gape.x, 0, 1), hz = high + 1 + up * 7 - low * 4;
  for (const side of [-1, 1]) { const o = 0.05 + gape * 0.5; nose.put('haulJaw', 3 + Math.cos(o) * 10, side * (3 + Math.sin(o) * 12), hz - 3, { rot: side * o, flip: side < 0 }); }
  if (gape > 0.4) nose.put('bloom', 15, 0, hz - 2, { sx: 0.5 * ease(gape), rot: 1 });
  nose.put('haulHead', 0, 0, hz, { sx: 1.06, sy: 1.1 });
  root.limb('haulBody', rump, s.mid, chest, [-34, 26], high, false, 1 + up * 0.15 - run * 0.03);
  overgrown(root, s, f);
  h.men.forEach((man) => { if (man.gone) { const p = seat(s, man); root.put('haulPit', p.x, p.y, high + 15, { rot: man.x, sx: 0.92 }); } });
  h.men.forEach((man, i) => { if (!man.gone) drawMan(root, s, man, rig.men[i], 0); });
}
/** It goes down on its belly with its legs thrown out, and whoever is left on its back hangs off it. */
export function drawDeadHaul(gfx: Renderer, x: number, y: number, f: Foe, rig: HaulRig | undefined, a: number, flat: number, tint: Tint) {
  const h = bear(f), k = ease(flat), root = new Frame(gfx, x, y, a, tint, BIG), high = mix(11, 3, k), tilt = f.trait > 0.5 ? 1 : -1;
  const s = { chest: { x: 26 + 5 * k, y: 2 * tilt * k }, rump: { x: -34, y: -3 * tilt * k }, high };
  const rest: Pt[] = [{ x: 57, y: -33 }, { x: 47, y: 42 }, { x: -58, y: -34 }, { x: -49, y: 38 }];
  rest.forEach((p, i) => {
    const fore = i < 2, side = i % 2 ? 1 : -1, hip = fore ? { x: s.chest.x - 2, y: side * 14 } : { x: s.rump.x + 5, y: side * 12 }, home = PAWS[i], q = { x: mix(home.x, p.x, k), y: mix(home.y, p.y * (tilt > 0 ? 1 : 0.94), k) };
    root.limb(fore ? 'haulFore' : 'haulHind', hip, { x: (hip.x + q.x) / 2 - (fore ? 2 : -2), y: (hip.y + q.y) / 2 + side * 5 }, q, [-26, 24], 0.5, side < 0, 0.96);
  });
  const nose = root.turned(0.62 * tilt * k, s.chest.x + 28, (3 + 9 * k) * tilt);
  for (const side of [-1, 1]) { const o = 0.05 + 0.4 * k; nose.put('haulJaw', 3 + Math.cos(o) * 10, side * (3 + Math.sin(o) * 12), 0.5, { rot: side * o, flip: side < 0 }); }
  nose.put('haulHead', 0, 0, mix(10, 1.5, k), { sx: 1.06, sy: 1.1 });
  root.limb('haulBody', s.rump, { x: -4, y: 2.5 * tilt * k }, s.chest, [-34, 26], high, false, 1 + 0.05 * k);
  overgrown(root, s, f);
  h.men.forEach((man) => { if (man.gone) { const p = seat(s, man); root.put('haulPit', p.x, p.y, high + 13, { rot: man.x, sx: 0.92 }); } });
  if (rig) h.men.forEach((man, i) => { if (!man.gone) drawMan(root, s, man, rig.men[i], k); });
}

/** Pale growth standing out of an elite's back. It stirs as the extra move comes. */
export function drawCrest(gfx: Renderer, x: number, y: number, f: Foe, time: number, tint: Tint) {
  const e = f.elite!, busy = e.act === 'none' ? 0 : Math.min(1, e.t / e.long * 1.6), size = (f.kind === 'hound' ? 0.52 : 0.8) * (1 + 0.16 * busy), back = f.kind === 'hound' ? -3 : -8, shake = Math.sin(time * 2.3 + f.trait * 20) * 0.06 + busy * Math.sin(time * 34) * 0.05;
  const p = spin({ x: back, y: 0 }, f.a);
  place(gfx, 'crest', x + p.x, y + p.y, f.a + shake, f.crawling ? 10 : 22, { sx: size, tint });
}

// --- sound ---
const near = (d: number, far: number) => Math.max(0, 1 - d / far);
function haulSound(s: Sound, e: HaulEvent, pan: number, d: number) {
  const v = 0.35 + 0.65 * near(d, 700);
  if (e.what === 'come') { s.tone('sawtooth', 62, 34, 2.6, 0.5, pan, 420); s.tone('sawtooth', 93, 47, 2.2, 0.28, pan, 700); s.burst('lowpass', 500, 2.2, 0.7, pan, 130); }
  else if (e.what === 'tell') {
    if (e.move === 'maul') { s.tone('sawtooth', 48, 104, 0.85, 0.45 * v, pan, 620); s.burst('bandpass', 260, 0.85, 0.7 * v, pan, 900, 0, true); }
    else if (e.move === 'charge') { for (const t of [0, 0.3, 0.6]) { s.burst('bandpass', 420, 0.2, 0.9 * v, pan, 210, t); s.burst('highpass', 1500, 0.12, 0.3 * v, pan, 900, t + 0.12); } s.tone('sawtooth', 40, 74, 0.95, 0.4 * v, pan, 480); }
    else if (e.move === 'axe') { s.tone('sawtooth', 104, 176, 0.9, 0.24 * v, pan, 900); for (let i = 0; i < 5; i++) s.burst('bandpass', 520 + i * 90, 0.05, 0.5 * v, pan, 420, i * 0.15); }
    else if (e.move === 'pike') { s.tone('sawtooth', 150, 232, 0.9, 0.17 * v, pan, 1200); s.burst('bandpass', 1500, 0.9, 0.32 * v, pan, 3300, 0, true); }
    else { s.tone('sine', 410, 760, 0.88, 0.26 * v, pan); s.tone('triangle', 618, 1130, 0.88, 0.1 * v, pan); s.burst('highpass', 2600, 0.85, 0.16 * v, pan, 4200, 0, true); }
  } else if (e.what === 'strike') {
    if (e.move === 'charge') s.tone('sawtooth', 96, 52, 1, 0.45 * v, pan, 700);
    else s.burst('bandpass', e.move === 'saw' ? 1700 : e.move === 'pike' ? 1200 : 480, 0.24, 0.8 * v, pan, e.move === 'maul' ? 1300 : 2900);
  } else if (e.what === 'miss') { if (e.move === 'maul' || e.move === 'axe') { s.tone('sine', 74, 28, 0.4, 0.8 * v, pan); s.burst('lowpass', 800, 0.25, 0.8 * v, pan, 120); } }
  else if (e.what === 'land') { s.tone('sine', 88, 26, 0.45, 1, pan); s.burst('lowpass', 1200, 0.2, 0.9, pan, 160); }
  else if (e.what === 'crash') { s.tone('sine', 66, 24, 0.7, 1, pan); s.burst('lowpass', 1500, 0.5, 1 * v, pan, 140); for (let i = 0; i < 5; i++) s.burst('bandpass', 1300 - i * 130, 0.08, 0.7 * v, pan, 500, 0.03 + i * 0.05); }
  else if (e.what === 'torn') { s.gore(); s.tone('sawtooth', 330, 92, 0.9, 0.3 * v, pan, 1500); s.tone('sawtooth', 70, 128, 0.8, 0.4 * v, pan, 700); s.burst('bandpass', 1500, 0.24, 0.9, pan, 400, 0.04); }
  else if (e.what === 'flinch') s.tone('sawtooth', 120, 62, 0.35, 0.35 * v, pan, 800);
  else { s.tone('sawtooth', 84, 27, 2.4, 0.5, pan, 520); s.tone('sine', 60, 22, 0.9, 1, pan); s.burst('lowpass', 700, 0.6, 1, pan, 90, 0.1); }
}

/** One of them after he has been torn off: thrown through the air, then left lying where he lands. */
interface Lost { x: number; y: number; vx: number; vy: number; a: number; spin: number; t: number; n: N; wet: boolean }
const FLY = 0.42;
/** Plugs the boss into a run: brings it in on its rounds, and gives it its noises and the pieces it loses. */
export function haulPart(g: Game): Part {
  const update = watch(g), lost: Lost[] = [], heard: Event[] = [];
  let paced = 0, called = 4;
  const pan = (x: number) => clamp((x - g.player.x) / 300, -1, 1), away = (q: Pt) => Math.hypot(q.x - g.player.x, q.y - g.player.y);
  return {
    update,
    react(e) {
      if (e.t !== 'haul' && e.t !== 'elite') return;
      heard.push(e);
      if (e.t === 'haul' && e.job) { const a = e.a + (Math.random() - 0.5) * 0.7; lost.push({ x: e.x, y: e.y, vx: Math.cos(a) * 165, vy: Math.sin(a) * 165, a: a + 1, spin: (Math.random() < 0.5 ? -1 : 1) * 5, t: 0, n: NUMBER[e.job], wet: false }); }
    },
    sounds(s, dt) {
      for (const e of heard.splice(0)) {
        if (e.t === 'haul') haulSound(s, e, pan(e.x), away(e));
        else if (e.t === 'elite') { const v = 0.3 + 0.7 * near(away(e), 600); if (e.what === 'howl') { s.tone('sawtooth', 240, 430, 1.1, 0.26 * v, pan(e.x), 1300); s.tone('triangle', 246, 440, 1.1, 0.2 * v, pan(e.x)); } else { s.tone('sawtooth', 880, 1240, 0.75, 0.16 * v, pan(e.x), 3200); s.burst('bandpass', 2300, 0.75, 0.5 * v, pan(e.x), 3400); } }
      }
      for (const q of lost) if (q.t < FLY) { q.t += dt; q.x += q.vx * dt; q.y += q.vy * dt; q.a += q.spin * dt; q.vx *= 1 - 2 * dt; q.vy *= 1 - 2 * dt; }
      const f = g.foes.find((o) => o.kind === 'haul');
      if (!f) return;
      // Its weight is heard well before it is seen.
      const v = near(away(f), 950);
      if ((paced += Math.hypot(f.vx, f.vy) * dt) > (bear(f).move === 'charge' && bear(f).phase === 'strike' ? 60 : 30)) { paced = 0; s.tone('sine', 58, 27, 0.2, 0.55 * v, pan(f.x)); s.burst('lowpass', 260, 0.12, 0.45 * v, pan(f.x), 90); }
      if ((called -= dt) <= 0) { called = 3 + Math.random() * 4; s.tone('sawtooth', 58 + Math.random() * 12, 41, 1.1, 0.1 + 0.2 * v, pan(f.x), 300 + 500 * v); if (bear(f).lost < 3) s.tone('sawtooth', 128, 104, 0.8, 0.08 * v, pan(f.x), 900); }
    },
    below({ gfx, cam }) {
      for (const q of lost) if (q.t >= FLY) {
        if (!q.wet) { q.wet = true; print(gfx, 'pool0', q.x - Math.cos(q.a) * 12, q.y - Math.sin(q.a) * 12, q.a, 1.1); print(gfx, 'burst1', q.x, q.y, Math.atan2(q.vy, q.vx), 1.1); }
        place(gfx, art('haulTorn', q.n), q.x - cam.x, q.y - cam.y, q.a, 0.5, { sx: 0.86, tint: [0.74, 0.74, 0.74] });
      }
    },
    above({ gfx, cam, lights, time }) {
      for (const q of lost) if (q.t < FLY) { const up = Math.sin(q.t / FLY * Math.PI); place(gfx, art('haulTorn', q.n), q.x - cam.x, q.y - cam.y, q.a, 8 + up * 34, { sx: 0.86 + up * 0.12 }); }
      // The crest's tips are faintly alight, so an elite can be told from the rest in the fog.
      for (const f of g.foes) if (f.elite && lights.length < 9) { const k = 0.09 + (f.elite.act === 'none' ? 0 : 0.14) + 0.02 * Math.sin(time * 3 + f.trait * 9); lights.push({ x: f.x - cam.x - Math.cos(f.a) * 8, y: f.y - cam.y - Math.sin(f.a) * 8, radius: 34, r: k * 0.8, g: k * 1.25, b: k * 0.95 }); }
    },
  };
}
