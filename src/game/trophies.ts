import type { Sound } from '../core/audio';
import { MAX_LIGHTS } from '../core/renderer';
import { TAU, angleTo, clamp } from '../core/math';
import { bend, half, place, print } from './art';
import { ATLAS, SHEET } from './atlas';
import { SIZE, type Frame } from './figures';
import { INFECTED } from './infected';
import type { Event, Foe, Game } from './game';
import { Spring, Spring2, ease, joint, mix, type Pt } from './motion';
import type { Canvas, Part, Use } from './parts';
import { BOOTS, HOSE, LAMP, PIKE, ROAR, trophiesOf, type TrophyId } from './upgrades';

/** What cutting into a boss opens. The screen sets it, so the rules never touch one. */
export const knife: { open(cut: Trophies): void } = { open() {} };
/** How near its middle to stand. It is a very large animal. */
const REACH = 92;

type Blow = Extract<Event, { t: 'trophy' }> & { what: Exclude<Extract<Event, { t: 'trophy' }>['what'], 'bite'> };
interface Seen extends Blow { age: number; seed: number; /** Which way round the blade went, and whether the ground is torn yet. */ side: number; torn: boolean }
const LASTS: Record<Blow['what'], number> = { stab: 0.34, roar: 0.32, saw: 0.24, maul: 0.34, lash: 0.4, boot: 0.5 };
const DUST = [0.42, 0.35, 0.27] as const, BREATH = [0.5, 0.5, 0.48] as const, GORE = [0.17, 0.008, 0.008] as const, BONE = [0.85, 0.78, 0.66] as const, HORN = [0.045, 0.014, 0.01] as const;
/** The bear's four claws: how far out each one runs as a share of the blade's reach, and where in the sweep it bites and lets go. */
const CLAWS = [{ r: 0.5, from: 0.16, to: 0.8 }, { r: 0.66, from: 0.04, to: 0.95 }, { r: 0.82, from: 0, to: 1 }, { r: 0.97, from: 0.12, to: 0.9 }] as const;
/** How far to either side of the aim they rake. */
const RAKE = 0.82;
/** The dead men's upper arms and forearms, long enough to come from the back over a shoulder. */
const ARM = [18, 19] as const;
/** Measured from his middle, facing right. The saw keeps to his left and the pike to his right. */
const SAW = { root: { x: -9, y: -5 }, rest: { x: -13, y: -25 }, turn: -2.55, over: { x: 3, y: -18 } } as const;
const POLE = {
  /** The pike has snapped short, so he can jab with it. `slide` is how far its middle is past the fist. */
  long: 66,
  root: { x: -9, y: 6 },
  ready: { hand: { x: 6, y: 21 }, slide: 13, turn: -0.05 },
  /** Drawn back out of the way of the blade. */
  stowed: { hand: { x: -3, y: 22 }, slide: -15, turn: 0.2 },
  out: { hand: { x: 27, y: 13 }, slide: 26 },
} as const;

/** The Diver's hose: where it is rooted in his back, its bends, how thick it is, how long it hangs, and how long a whip round takes. */
const TAIL = { root: { x: -10, y: 1 }, bends: 8, thick: 0.7, hangs: 58, round: 0.42 } as const;
/** A thinner length of it, from his back over the left shoulder and into the gun. */
const PIPE = { root: { x: -10, y: -7 }, over: { x: 3, y: -13 }, gun: { x: 22, y: 2 }, away: { x: 5, y: -19 } } as const;
const LANTERN = { x: 10, y: -7 } as const;
/** How long they take to reach a body, and how many hang on one. */
const LEAP = 0.18, HANGERS = 3;
/** Darker than the ones that come out of him, or they would look like sparks in the light of a gun. */
const SLIME = [0.42, 0.52, 0.42] as const;
const RIVER = [0.34, 0.4, 0.36] as const;
const PLAIN = [1, 1, 1] as const;

/** Only the head end of the boss's pike. */
const HEAD = (() => { const [x, y, w, h] = ATLAS.haulPike, share = POLE.long * SHEET.fine / w; return [(x + w * (1 - share)) / SHEET.w, y / SHEET.h, (x + w) / SHEET.w, (y + h) / SHEET.h] as const; })();

/** Bosses that can be cut from, and how the parts taken from them look and sound once they are worn. */
export class Trophies implements Part {
  /** Fallen bosses nobody has cut from yet. */
  readonly carcasses: { x: number; y: number; boss: string }[] = [];
  private bosses: Foe[] = [];
  private seen: Seen[] = [];
  private last = 0;
  private moved = 0;
  private readonly saw = { hand: new Spring2(SAW.rest.x, SAW.rest.y), turn: new Spring(SAW.turn) };
  private readonly pike = { hand: new Spring2(POLE.ready.hand.x, POLE.ready.hand.y), slide: new Spring(POLE.ready.slide), turn: new Spring(POLE.ready.turn) };
  /** Which way each bend of the hose points in the world, and how long it is stretched. */
  private readonly tail = { bends: [] as Spring[], long: new Spring(TAIL.hangs), from: 0, side: 1, since: 9 };
  private readonly pipe = new Spring2(PIPE.gun.x, PIPE.gun.y);
  /** What hangs on each body: where it leapt from, and how long ago. */
  private readonly nips = new Map<Foe, { x: number; y: number; age: number; seed: number; heard: boolean }>();
  constructor(private g: Game) {}

  // --- rules ---
  update() {
    const { g } = this;
    for (const f of this.bosses) if (!g.foes.includes(f) && trophiesOf(f.kind).length) this.carcasses.push({ x: f.x, y: f.y, boss: f.kind });
    this.bosses = g.foes.filter((f) => f.boss);
  }
  private get at() { const p = this.g.player; return this.carcasses.find((q) => Math.hypot(q.x - p.x, q.y - p.y) < REACH); }
  /** Killing the boss is what earns this, so there is nothing more to ask, even in a test run that earns nothing. */
  use(): Use | undefined { return this.at ? { label: 'Cut a part from it', act: () => knife.open(this) } : undefined; }
  /** What can be cut from the one in reach. */
  get parts(): TrophyId[] { const { at } = this; return at ? trophiesOf(at.boss) : []; }
  /** Takes one part. The rest is no good after that. */
  take(id: TrophyId) {
    const { at } = this;
    if (!at || !this.parts.includes(id)) return false;
    this.carcasses.splice(this.carcasses.indexOf(at), 1);
    this.g.arsenal.add(id);
    return true;
  }

  // --- looks ---
  react(e: Event) {
    if (e.t !== 'trophy') return;
    const { what } = e, { g } = this;
    if (what === 'bite') {
      // Out of the gun's mouth, or off the body before.
      const mine = Math.hypot(e.x - g.player.x, e.y - g.player.y) < 1, out = mine ? 42 : 0;
      if (e.on) this.nips.set(e.on, { x: e.x + Math.cos(e.a) * out, y: e.y + Math.sin(e.a) * out, age: 0, seed: Math.random() * 6, heard: false });
      return;
    }
    if (what === 'lash') Object.assign(this.tail, { from: e.a, side: g.arsenal.swingSide, since: 0 });
    { if (this.seen.length > 11) this.seen.shift(); this.seen.push({ ...e, what, age: 0, seed: Math.random(), side: this.g.arsenal.swingSide, torn: false }); } }
  sounds(sound: Sound) {
    let chirps = 0;
    for (const n of this.nips.values()) if (!n.heard) { n.heard = true; if (chirps++ < 2) { for (let i = 0; i < 3; i++) sound.burst('bandpass', 2600 - i * 300, 0.03, 0.16, 0, 3400, 0.1 + i * 0.035); sound.burst('lowpass', 900, 0.09, 0.14, 0, 260); } }
    for (const s of this.seen) {
      // Lead on the ground, when the boot is down and not before.
      if (s.what === 'boot' && !s.torn && s.age * LASTS.boot >= BOOTS.wait) { s.torn = true; sound.tone('sine', 78, 27, 0.34, 0.75); sound.burst('lowpass', 620, 0.18, 0.7, 0, 100); sound.tone('triangle', 400, 372, 0.22, 0.05, 0, 1500); }
      if (s.age) continue;
      s.age = 1e-6;
      if (s.what === 'roar') { sound.tone('sawtooth', 96, 50, 0.3, 0.2, 0, 560); sound.burst('bandpass', 420, 0.28, 0.32, 0, 180); }
      else if (s.what === 'stab') { sound.burst('bandpass', 1200, 0.14, 0.6, 0, 2900); sound.burst('lowpass', 800, 0.16, 0.8, 0, 160, 0.06); }
      else if (s.what === 'boot') sound.burst('lowpass', 260, 0.16, 0.25, 0, 520);
      else if (s.what === 'lash') { sound.burst('bandpass', 380, 0.26, 0.5, 0, 1500); sound.burst('lowpass', 900, 0.12, 0.35, 0, 220, 0.09); sound.tone('sawtooth', 190, 92, 0.2, 0.08, 0, 800); }
      else if (s.what === 'saw') sound.burst('bandpass', 1500, 0.15, 0.2, 0, 2300);
      else { sound.tone('sine', 88, 34, 0.32, 0.7); sound.burst('lowpass', 520, 0.24, 0.9, 0, 110); }
    }
  }
  private latest(what: Blow['what']) { let found: Seen | undefined; for (const s of this.seen) if (s.what === what && s.age < 1) found = s; return found; }
  below({ gfx }: Canvas) {
    const { g } = this, p = g.player, dt = Math.min(0.1, Math.max(0, g.time - this.last));
    this.last = g.time;
    for (const s of this.seen) {
      if (s.what === 'maul' && !s.torn) {
        // The swing carries him forward, and the claws with him. In a charge they only come down where it ends.
        s.x = p.x; s.y = p.y;
        if (p.rush > 0) { s.a = p.rushA; continue; }
      }
      if (s.age) s.age += dt / LASTS[s.what];
      if (s.what === 'maul' && !s.torn && s.age > 0.34) {
        s.torn = true;
        const size = g.arsenal.reach * 1.12 / 54, far = 38 * size;
        gfx.onGround(() => place(gfx, 'rake', s.x + Math.cos(s.a) * far, s.y + Math.sin(s.a) * far, s.a, 0, { sx: size, flip: s.side < 0 }));
      }
    }
    this.seen = this.seen.filter((s) => s.age < 1);
    this.creep(gfx, dt);
  }
  /** Lets go of whatever has finished feeding. They don't last long out of the water, and lie where they drop. */
  private creep(gfx: Canvas['gfx'], dt: number) {
    for (const [f, n] of this.nips) {
      n.age += dt / LEAP;
      if (this.g.arsenal.bitten.has(f)) continue;
      if (n.age > 1) { const q = this.perch(f, n, 0); print(gfx, 'nipper0', q.x, q.y, q.a, 0.7, 0.5); }
      this.nips.delete(f);
    }
  }
  /** Where one of them is: leaping across, then hanging on by its teeth and thrashing. */
  private perch(f: Foe, n: { x: number; y: number; age: number; seed: number }, i: number) {
    const late = clamp(n.age * 1.3 - i * 0.15, 0, 1), k = ease(late), o = n.seed + i * 2.2 + f.a, r = Math.min(20, INFECTED[f.kind].radius * 0.95), to = { x: f.x + Math.cos(o) * r, y: f.y + Math.sin(o) * r };
    return { x: mix(n.x, to.x, k), y: mix(n.y, to.y, k), a: late < 1 ? Math.atan2(to.y - n.y, to.x - n.x) : o + Math.PI + Math.sin(this.g.time * 26 + i * 2 + n.seed) * 0.4, up: Math.sin(late * Math.PI) };
  }
  /** The hose hangs from his back and drags, alive enough to wander. After a swing it goes all the way round him with the blade, and its end comes last. */
  private whip(c: Canvas, f: Frame, dt: number) {
    const { g, tail } = this, back = f.a + Math.PI, t = tail.since += dt, whipping = t < TAIL.round, n = TAIL.bends;
    const far = (g.arsenal.slack + 12), root = f.at(TAIL.root);
    tail.long.to(whipping && t < TAIL.round * 0.7 ? far : TAIL.hangs, dt, whipping ? 34 : 9, 0.9);
    while (tail.bends.length < n) tail.bends.push(new Spring(back));
    const pts: Pt[] = [root], step = tail.long.x / n;
    tail.bends.forEach((b, i) => {
      const u = i / (n - 1);
      if (whipping) {
        // Ahead of him just as it strikes, then on round to where it hung.
        const late = t - u * 0.03 + 0.02, k = late < HOSE.wait ? ease(late / HOSE.wait) * 0.5 : 0.5 + 0.5 * ease((late - HOSE.wait) / (TAIL.round - HOSE.wait - 0.03)), to = tail.from + tail.side * Math.PI * (2 * k - 1);
        // The same way round, however many times it has been before.
        b.to(b.x + (k < 0.12 ? angleTo(b.x, to) : tail.side * ((((to - b.x) * tail.side + Math.PI) % TAU + TAU) % TAU - Math.PI)), dt, 85, 0.95);
      } else b.to(b.x + angleTo(b.x, back + Math.sin(g.time * 1.5 - u * 6.2) * 0.75 * Math.min(1, u * 2.5) + Math.sin(g.time * 0.63 + u * 2) * 0.35 * u), dt, 15 - 10 * u, 0.8);
      const at = pts[i]; pts.push({ x: at.x + Math.cos(b.x) * step, y: at.y + Math.sin(b.x) * step });
    });
    const high = (i: number) => mix(24, whipping ? 21 : 3, Math.min(1, i / 4));
    for (let i = 0; i + 2 <= n; i += 2) bend(c.gfx, 'diverHose', pts[i], pts[i + 1], pts[i + 2], -29, 29, high(i + 1), TAIL.thick * (1 + 0.1 * Math.max(0, Math.sin(i * 0.9 - g.time * 3.4)) ** 4), PLAIN, false);
    place(c.gfx, 'diverHoseEnd', pts[n].x, pts[n].y, tail.bends[n - 1].x, high(n), { sx: TAIL.thick });
    f.put('diverGrowth', TAIL.root.x + 1, TAIL.root.y, 25, { rot: Math.PI, sx: 0.2 });
  }
  /** Both arms come out of his back and over a shoulder, on top of him, and keep to their own side whatever he holds. */
  worn(c: Canvas, f: Frame) {
    const { g } = this, p = g.player, { gun, blade, prey } = g.arsenal, dt = Math.min(0.1, Math.max(0, g.time - this.moved)), breath = Math.sin(g.time * 1.9);
    /** A place in the world as he would point at it, however he is turned and bent. */
    const mine = (x: number, y: number): Pt => { const dx = x - p.x, dy = y - p.y, k = Math.cos(f.a), n = Math.sin(f.a); return { x: (dx * k + dy * n) / SIZE, y: (dy * k - dx * n) / SIZE }; };
    this.moved = g.time;
    if (blade.hose) this.whip(c, f, dt);
    if (gun.breath) {
      // It breathes through him into the gun, and swells each time something goes down it.
      const ready = g.weapon === 'rifle' && !g.load, end = this.pipe, fresh = Math.min(1, ...[...this.nips.values()].map((n) => n.age));
      end.to(ready ? { x: PIPE.gun.x, y: PIPE.gun.y + breath * 0.3 } : PIPE.away, dt, 15, 0.85);
      f.put('diverGrowth', PIPE.root.x, PIPE.root.y, 21, { rot: 2.6, sx: 0.3 * (1 + breath * 0.04) });
      f.limb('diverHose', PIPE.root, PIPE.over, { x: end.x, y: end.y }, [-29, 29], 22, false, 0.52 * (1 + 0.3 * (1 - fresh)));
    }
    if (gun.lantern) {
      f.put('diverLamp', LANTERN.x, LANTERN.y, 19, { rot: -0.1, sx: 0.8 });
      const at = f.at(LANTERN), k = 1.25 + 0.12 * Math.sin(g.time * 7) * Math.sin(g.time * 3.1);
      c.gfx.shape(0, at.x, at.y, 2.6, 2.6, 0, 26, 0.95 * k, 0.86 * k, 0.5 * k);
    }
    if (blade.sawyer) {
      const { saw } = this;
      let turn = SAW.turn + breath * 0.05, to: Pt = { x: SAW.rest.x, y: SAW.rest.y + breath * 0.6 };
      if (prey) {
        // Up over the shoulder, and drawn back and forth across them.
        const at = mine(prey.f.x, prey.f.y), stroke = 5 + Math.sin(g.time * 24) * 6;
        turn = Math.atan2(at.y - SAW.over.y, at.x - SAW.over.x);
        to = { x: SAW.over.x + Math.cos(turn) * stroke, y: SAW.over.y + Math.sin(turn) * stroke };
      }
      saw.hand.to(to, dt, prey ? 38 : 13, 0.8);
      saw.turn.to(saw.turn.x + angleTo(saw.turn.x, turn), dt, prey ? 26 : 11, 0.8);
      const a = saw.turn.x, hand = { x: saw.hand.x, y: saw.hand.y };
      f.put('haulSaw', hand.x + Math.cos(a) * 24, hand.y + Math.sin(a) * 24, 23, { rot: a, sx: 0.62 });
      this.arm(f, 'haulArm2', SAW.root, hand, -1);
    }
    if (gun.pike) {
      const { pike } = this, s = this.latest('stab'), out = s && s.age * LASTS.stab < Math.min(0.17, g.arsenal.tempo * 0.4) ? 1 : 0, ready = g.weapon === 'rifle' && !g.load, rest = ready ? POLE.ready : POLE.stowed;
      // It strikes where he aims. At the ready it lies along the gun, though his shoulders are turned from it.
      const tip = mine(p.x + Math.cos(p.a) * PIKE.reach, p.y + Math.sin(p.a) * PIKE.reach), aim = Math.atan2(tip.y - POLE.out.hand.y, tip.x - POLE.out.hand.x);
      pike.hand.to(out ? POLE.out.hand : { x: rest.hand.x, y: rest.hand.y + breath * 0.5 }, dt, out ? 46 : 14, 0.82);
      // The pole runs through the fist, so it goes further than the arm does.
      pike.slide.to(out ? POLE.out.slide : rest.slide, dt, out ? 46 : 14, 0.82);
      pike.turn.to(out ? aim : rest.turn + (ready ? clamp(angleTo(f.a, p.a), -0.6, 0.6) : 0), dt, out ? 40 : 12, 0.85);
      const a = pike.turn.x, d = pike.slide.x, hand = { x: pike.hand.x, y: pike.hand.y };
      const at = f.at({ x: hand.x + Math.cos(a) * d, y: hand.y + Math.sin(a) * d });
      c.gfx.sprite(HEAD, at.x, at.y, POLE.long / 2 * SIZE, half('haulPike').h * SIZE, f.a + a, 23);
      this.arm(f, 'haulArm1', POLE.root, hand, 1);
    }
  }
  private arm(f: Frame, art: 'haulArm1' | 'haulArm2', root: Pt, hand: Pt, side: number) {
    // Where it has come through the coat.
    f.put('crest', root.x, root.y, 20, { rot: Math.PI, sx: 0.3 });
    f.limb(art, root, joint(root, hand, ...ARM, side), hand, [-21, 14], 24, side < 0);
  }
  above({ gfx, cam, lights }: Canvas) {
    const { g } = this, { air } = gfx, p = g.player, reach = g.arsenal.reach;
    if (g.arsenal.gun.lantern) {
      // As far ahead as it counts, and no further.
      const flick = 1 + 0.05 * Math.sin(g.time * 7) * Math.sin(g.time * 3.1), c = Math.cos(p.a), s = Math.sin(p.a);
      for (const [d, radius, k] of [[LAMP.range * 0.62, 100, 0.95], [52, 62, 0.75]] as const) if (lights.length < MAX_LIGHTS) lights.push({ x: p.x + c * d - cam.x, y: p.y + s * d - cam.y, radius, r: k * flick, g: 0.92 * k * flick, b: 0.5 * k * flick });
    }
    for (const [f, n] of this.nips) for (let i = 0; i < HANGERS; i++) {
      const q = this.perch(f, n, i), x = q.x - cam.x, y = q.y - cam.y;
      place(gfx, i % 2 ? 'nipper1' : 'nipper0', x, y, q.a, 35, { sx: 0.8 * (1 + 0.25 * q.up), tint: SLIME, gloss: 0.5 });
      if (q.up > 0.05) air.add('streak', { x: x - Math.cos(q.a) * 7, y: y - Math.sin(q.a) * 7, hw: 8 * q.up, hh: 1.2, rot: q.a, c: RIVER, alpha: 0.5 * q.up, own: 0.2, z: 34, layer: 1 });
    }
    for (const s of this.seen) {
      const k = 1 - s.age, out = 1 - k * k;
      if (s.what === 'boot') {
        // The ground jumps where the lead comes down.
        const t = (s.age * LASTS.boot - BOOTS.wait) / (LASTS.boot - BOOTS.wait);
        if (t < 0) { s.x = p.x; s.y = p.y; continue; }
        const x = s.x + Math.cos(s.a) * 27 - cam.x, y = s.y + Math.sin(s.a) * 27 - cam.y, fade = 1 - t, wide = 1 - fade * fade;
        for (let i = 0; i < 8; i++) { const a = i * TAU / 8 + s.seed * 6, d = 9 + 20 * wide; air.add('puff', { x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, hw: 6 + 8 * wide, hh: 5 + 5 * wide, rot: a, c: DUST, alpha: 0.9 * fade, age: t * 0.7, seed: s.seed + i * 0.17, z: 6, layer: 0 }); }
        continue;
      }
      if (s.what === 'lash') {
        // River water thrown off its end.
        const { bends, side } = this.tail, a = bends[bends.length - 1]?.x ?? s.a, far = g.arsenal.slack;
        if (s.age < 0.75) for (let i = 1; i < 5; i++) { const o = a - side * i * 0.13; air.add('streak', { x: p.x + Math.cos(o) * (far - i * 2) - cam.x, y: p.y + Math.sin(o) * (far - i * 2) - cam.y, hw: 6, hh: 1.5 - i * 0.2, rot: o + Math.PI / 2, c: RIVER, alpha: 0.6 * k * (1 - i / 6), own: 0.2, z: 34, layer: 1 }); }
        continue;
      }
      if (s.what === 'roar') {
        // Breath and dust driven outward along the ground. It comes with every round, so it stays faint.
        const d = 24 + (ROAR.range - 24) * out, x = s.x - cam.x, y = s.y - cam.y;
        for (let i = 0; i < 9; i++) { const a = i * TAU / 9 + s.seed * 6; air.add('puff', { x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, hw: 11 + 9 * out, hh: 7 + 5 * out, rot: a, c: i % 2 ? DUST : BREATH, alpha: 0.42 * Math.min(1, k * 1.6), age: s.age * 0.55, own: 0.14, seed: s.seed + i * 0.13, z: 20, layer: 0 }); }
        for (let i = 0; i < 5; i++) { const a = i * TAU / 5 + s.seed * 9; air.add('streak', { x: x + Math.cos(a) * d * 0.9, y: y + Math.sin(a) * d * 0.9, hw: 6 + 13 * k, hh: 1.7, rot: a, c: BREATH, alpha: 0.5 * k, own: 0.25, z: 34, layer: 1 }); }
        continue;
      }
      const x = p.x - cam.x, y = p.y - cam.y, c = Math.cos(s.a), n = Math.sin(s.a);
      if (s.what === 'stab') {
        const d = PIKE.reach * Math.min(1, s.age / 0.3);
        air.add('streak', { x: x + c * d * 0.6, y: y + n * d * 0.6, hw: d * 0.42, hh: 2.2, rot: s.a, c: BONE, alpha: 0.8 * k, own: 0.2, z: 34, layer: 1 });
      } else if (s.what === 'saw') {
        // Blood drawn out along the teeth, to both sides.
        for (const side of [-1, 1]) air.add('streak', { x: s.x - cam.x - n * side * (5 + 12 * out), y: s.y - cam.y + c * side * (5 + 12 * out), hw: 2 + 4 * k, hh: 1.1, rot: s.a + side * Math.PI / 2, c: GORE, alpha: k, z: 34, layer: 1 });
      } else {
        // Four claws raked round with the blade. Each is a curved slit, sharp at both ends, that runs on and closes behind itself.
        const t = s.age, front = clamp((t - 0.09) / 0.28, 0, 1), back = clamp((t - 0.2) / 0.8, 0, 1) ** 0.8, x = s.x - cam.x, y = s.y - cam.y, bits = 8;
        if (p.rush > 0 && !s.torn) continue;
        for (const claw of CLAWS) {
          const from = claw.from + (claw.to - claw.from) * back, to = claw.from + (claw.to - claw.from) * front, long = to - from, r = reach * claw.r * 1.12;
          if (long < 0.02) continue;
          for (let i = 0; i < bits; i++) {
            const v = (i + 0.5) / bits, o = s.a + s.side * RAKE * (2 * (from + long * v) - 1), wide = 2.7 * Math.min(1, long * 2.2) * v ** 0.75 * (1 - v) ** 0.4;
            const piece = { hw: RAKE * long * r / bits + 0.4, rot: o + Math.PI / 2, seed: s.seed, z: 60, layer: 2 } as const;
            air.add('cord', { ...piece, x: x + Math.cos(o) * r, y: y + Math.sin(o) * r, hh: wide, c: HORN, alpha: Math.min(1, 2.4 * k) });
            air.add('cord', { ...piece, x: x + Math.cos(o) * (r + wide + 0.3), y: y + Math.sin(o) * (r + wide + 0.3), hh: 0.65, c: BONE, alpha: Math.min(1, 1.8 * k) * v, own: 0.22 });
          }
        }
        // What they tear out of the ground rolls away the way they went.
        for (let i = 0; i < 6; i++) {
          const o = s.a + s.side * RAKE * (i / 2.5 - 1 + 0.35 * out), d = reach * (0.7 + 0.32 * out + (i % 2) * 0.14), at = Math.min(1, Math.max(0, front * 6 - i));
          air.add('puff', { x: x + Math.cos(o) * d, y: y + Math.sin(o) * d, hw: 6 + 9 * out, hh: 5 + 7 * out, rot: o, c: DUST, alpha: 0.6 * at, age: t * 0.8, seed: s.seed + i * 0.2, z: 6, layer: 0 });
        }
      }
    }
  }
}
