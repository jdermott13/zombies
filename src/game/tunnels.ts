import type { Sound } from '../core/audio';
import { MAX_LIGHTS } from '../core/renderer';
import type { Hatch, HatchEnd } from '../map/world';
import type { Event, Foe, Game } from './game';
import type { Canvas, Part, Use } from './parts';

/** Seconds spent taking hold of the ladder, when a hit still knocks him off it, then how long the picture takes to go dark, stay dark and come back. */
const GRIP = 0.45, SINK = 0.3, DARK = 0.2, RISE = 0.45;
/** Whoever was this close, in steps and in a straight line, comes through after him. */
const HEEL = 22, NEAR = 330, MOST = 6;
/** How long before the first of them is through, and between one and the next. */
const LAG = 1.1, NEXT = 0.55;
/** How long one takes to climb out of the dark. */
export const CLIMB = 0.6;
type Cue = 'lift' | 'grip' | 'land' | 'slip';

/** The ways between the camp and what lies under it. A map with nothing beneath it has none, and this does nothing. */
export class Tunnels implements Part {
  private readonly hatches: readonly Hatch[];
  private trip?: { from: HatchEnd; to: HatchEnd; t: number; hp: number; moved: boolean };
  /** Where those still on their way through will come out. */
  private mouth?: HatchEnd;
  private cues: Cue[] = [];
  private drip = 1;
  private groan = 9;
  private puffs: { x: number; y: number; age: number; seed: number }[] = [];
  private last = 0;

  constructor(private g: Game) { this.hatches = g.arena.map.below?.hatches ?? []; }
  /** Whether the player is on the lower floor. */
  get down() { return this.g.below; }
  get travelling() { return !!this.trip; }
  /** The hatch in reach, and which end of it. */
  private get here() {
    const p = this.g.player, side = this.down ? 'foot' : 'top';
    for (const h of this.hatches) { const { block: b } = h[side]; if (Math.hypot(b.x - p.x, b.y - p.y) < b.hw + 34) return { h, from: h[side], to: h[side === 'top' ? 'foot' : 'top'] }; }
  }
  use(): Use | undefined {
    const { g, down } = this, at = this.here;
    if (!at || this.trip || g.aboard || g.load) return;
    if (at.h.open) return { label: down ? 'Climb up' : 'Climb down', act: () => this.climb(at.from, at.to) };
    return { label: `${down ? 'Force' : 'Lift'} the hatch: ${g.toll(at.h.price)} scrip`, blocked: g.scrip < g.toll(at.h.price), act: () => this.lift(at.h) };
  }
  private lift(h: Hatch) {
    const { g } = this;
    const price = g.toll(h.price);
    if (h.open || g.scrip < price) return;
    g.scrip -= price;
    h.open = true;
    h.top.block.kind = 'hatchOpen';
    h.foot.block.kind = 'shaftOpen';
    // More of the night falls down it.
    const l = h.foot.lamp;
    l.radius = 235; l.r *= 1.35; l.g *= 1.35; l.b *= 1.35;
    g.makeNoise(300);
    this.cues.push('lift');
  }
  private climb(from: HatchEnd, to: HatchEnd) {
    this.trip = { from, to, t: 0, hp: this.g.player.hp, moved: false };
    this.cues.push('grip');
  }
  update(dt: number) {
    const { g, trip } = this, p = g.player;
    this.follow(dt);
    if (!trip) return;
    trip.t += dt;
    p.vx = p.vy = p.dodge = p.rush = p.tow = 0;
    g.arsenal.cool = Math.max(g.arsenal.cool, 0.1);
    if (!trip.moved && trip.t < GRIP) {
      // Until he is on the ladder this is as dangerous as standing still anywhere else.
      if (p.hp < trip.hp || g.over) { this.trip = undefined; this.cues.push('slip'); return; }
      const { stand, block } = trip.from, k = Math.min(1, dt * 12);
      p.x += (stand.x - p.x) * k; p.y += (stand.y - p.y) * k;
      p.a = Math.atan2(block.y - p.y, block.x - p.x);
      return;
    }
    p.safe = Math.max(p.safe, 0.3);
    if (!trip.moved && trip.t >= GRIP + SINK + DARK / 2) this.arrive(trip);
    const at = trip.t - GRIP;
    g.dim = at < SINK ? at / SINK : at < SINK + DARK ? 1 : Math.max(0, 1 - (at - SINK - DARK) / RISE);
    if (at >= SINK + DARK + RISE) { g.dim = 0; this.trip = undefined; }
    const { stand } = (trip.moved ? trip.to : trip.from);
    p.x = stand.x; p.y = stand.y;
  }
  /** Moves everyone to the other floor while the picture is dark. */
  private arrive(trip: { from: HatchEnd; to: HatchEnd; moved: boolean }) {
    const { g } = this, p = g.player, { from, to } = trip;
    // Anyone already on their way through turns back, and has not gone far.
    for (const f of g.foes) f.climb = undefined;
    const far = (f: Foe) => Math.hypot(f.x - from.stand.x, f.y - from.stand.y);
    const heel = g.foes.filter((f) => !f.boss && !f.prop && far(f) < NEAR && g.arena.steps(f.x, f.y) < HEEL).sort((a, b) => far(a) - far(b)).slice(0, MOST);
    heel.forEach((f, i) => { f.climb = CLIMB + LAG + i * NEXT; });
    this.mouth = to;
    trip.moved = true;
    p.x = to.stand.x; p.y = to.stand.y;
    p.a = Math.atan2(to.stand.y - to.block.y, to.stand.x - to.block.x);
    this.cues.push('land');
    g.emit({ t: 'floor' });
    // Everyone else is out of reach now, so they find other ways in, out of sight.
    g.resettle();
  }
  /** Brings those at his heels through, one at a time. */
  private follow(dt: number) {
    const { g, mouth } = this;
    if (!mouth) return;
    for (const f of g.foes) if (f.climb !== undefined) {
      const was = f.climb;
      f.climb -= dt;
      f.windup = f.lunge = f.vx = f.vy = 0;
      f.stagger = Math.max(f.stagger, 0.05);
      f.stuck = 0;
      if (was > CLIMB && f.climb <= CLIMB) {
        Object.assign(f, { x: mouth.stand.x, y: mouth.stand.y, sx: mouth.stand.x, sy: mouth.stand.y, a: Math.atan2(g.player.y - mouth.stand.y, g.player.x - mouth.stand.x) });
        g.emit({ t: 'rise', x: f.x, y: f.y, kind: f.kind });
        this.puffs.push({ x: f.x, y: f.y, age: 0, seed: f.trait });
      }
      if (f.climb <= 0) f.climb = undefined;
    }
  }

  react(e: Event) { if (e.t === 'death') this.g.dim = 0; }
  sounds(sound: Sound, dt: number) {
    for (const cue of this.cues.splice(0)) {
      if (cue === 'lift') { sound.clear(true); sound.tone('sawtooth', 70, 118, 0.9, 0.12, 0, 700); sound.burst('lowpass', 300, 0.4, 1, 0, 90, 0.85); }
      else if (cue === 'grip') for (let i = 0; i < 3; i++) sound.burst('bandpass', 900 - i * 90, 0.06, 0.4, 0, 500, 0.12 + i * 0.2);
      else if (cue === 'land') { sound.burst('lowpass', 360, 0.18, 0.8, 0, 110); sound.burst('highpass', 1800, 0.3, 0.12, 0, 900, 0.08); }
      else sound.burst('bandpass', 700, 0.14, 0.5, 0, 260);
    }
    if (!this.down) return;
    // Water dripping somewhere off in the dark, and now and then the timber taking the weight.
    if ((this.drip -= dt) <= 0) {
      this.drip = 0.5 + Math.random() * 2.6;
      const pan = Math.random() * 1.6 - 0.8, k = 0.03 + Math.random() * 0.06;
      sound.tone('sine', 1500 - Math.random() * 500, 620, 0.06, k, pan); sound.tone('sine', 1300, 560, 0.05, k * 0.3, -pan);
    }
    if ((this.groan -= dt) <= 0) { this.groan = 14 + Math.random() * 22; sound.tone('sawtooth', 58 + Math.random() * 16, 44, 1.5, 0.07, Math.random() - 0.5, 260); }
  }
  above({ gfx: { air }, cam, time, lights }: Canvas) {
    const dt = Math.min(0.1, Math.max(0, time - this.last));
    this.last = time;
    for (const q of this.puffs) {
      q.age += dt / 0.9;
      for (let i = 0; i < 5; i++) { const a = i * 1.26 + q.seed * 6, d = 8 + 20 * q.age; air.add('puff', { x: q.x - cam.x + Math.cos(a) * d, y: q.y - cam.y + Math.sin(a) * d, hw: 8 + 10 * q.age, hh: 8 + 10 * q.age, c: DUST, alpha: 0.4, age: Math.min(1, q.age), seed: q.seed + i * 0.2, z: 30, layer: 0 }); }
    }
    this.puffs = this.puffs.filter((q) => q.age < 1);
    // Light from below, once a hatch stands open.
    if (!this.down) for (const h of this.hatches) if (h.open && lights.length < MAX_LIGHTS) lights.push({ x: h.top.block.x - cam.x, y: h.top.block.y - cam.y, radius: 60, r: 0.16, g: 0.12, b: 0.07 });
  }
}
const DUST = [0.3, 0.26, 0.2] as const;
