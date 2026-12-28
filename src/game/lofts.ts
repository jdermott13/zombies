import type { Sound } from '../core/audio';
import { clamp } from '../core/math';
import { along, onFlight } from '../map/lofts';
import { loftAt, type Line, type Pt, type WorldMap } from '../map/world';
import { place } from './art';
import type { Event, Game } from './game';
import { LOADING } from './holds';
import type { Canvas, Part, Use } from './parts';

/** How far past the middle of a flight someone goes before they count as being on the other floor. */
const OVER = 4;
/** A ride starts at a walk and picks up speed, in pixels a second. */
const PUSH_OFF = 90, GAIN = 620, FASTEST = 560;
/** How near a post he has to be, and how long nothing can touch him after he lets go. */
const REACH = 46, FOOTING = 0.5;

/** How dark someone on the stairs is: they come and go through the dark under the floor above. 1 is out in the open. */
export function gloom({ over }: WorldMap, q: Pt) {
  if (!over) return 1;
  const up = q.y > over.y;
  for (const s of over.stairs) {
    const f = over.floors[s.loft], at = along(s, up ? q.x - f.dx : q.x, up ? q.y - f.dy : q.y);
    if (onFlight(at)) return clamp((up ? at.u + OVER : OVER - at.u) / 34, 0, 1);
  }
  return 1;
}

/** Stairs between the ground and the floors over it, and the lines that run down from them. A map with neither has none of this. */
export class Lofts implements Part {
  private ride?: { line: Line; hp: number; /** How far along, and how fast. Not set until he lets go of the building. */ at?: number; v: number };
  private cues: ('grip' | 'go' | 'land' | 'slip' | 'step')[] = [];
  private whirr = 0;
  constructor(private g: Game) {}
  private get lines() { return this.g.arena.map.over?.lines ?? []; }
  /** Whether he is on a line, with nothing under him. */
  get riding() { return this.ride?.at !== undefined; }

  use(): Use | undefined {
    const { g } = this, p = g.player;
    if (this.ride || g.load || g.aboard) return;
    const line = this.lines.find((l) => Math.hypot(l.high.x - p.x, l.high.y - p.y) < REACH);
    return line && { label: `Ride the line to the ${line.name.toLowerCase()}`, act: () => this.take(line) };
  }
  private take(line: Line) {
    const { g } = this;
    // Both hands go on it, so the weapon goes on his back first.
    g.load = { art: 'hanger', hands: 2, doing: 'take', since: 0, at: line.high };
    this.ride = { line, hp: g.player.hp, v: PUSH_OFF };
    this.cues.push('grip');
  }
  update(dt: number) {
    const { g } = this, p = g.player;
    if (g.arena.map.over) {
      if (!this.riding && this.cross(p)) this.cues.push('step');
      for (const f of g.foes) if (!f.prop && !(f.boss && !f.boss.climbs) && this.cross(f)) { f.sx = f.x; f.sy = f.y; f.stuck = 0; }
    }
    this.carry(dt);
  }
  /** Anyone past the middle of a flight is on its other floor, at the very same spot. */
  private cross(o: Pt) {
    const { floors, stairs, y } = this.g.arena.map.over!, up = o.y > y;
    for (const s of stairs) {
      const { dx, dy } = floors[s.loft], at = along(s, up ? o.x - dx : o.x, up ? o.y - dy : o.y);
      if (!onFlight(at) || (up ? at.u > -OVER : at.u < OVER)) continue;
      o.x += up ? -dx : dx;
      o.y += up ? -dy : dy;
      return true;
    }
    return false;
  }
  private carry(dt: number) {
    const { g, ride } = this, p = g.player, load = g.load;
    // Letting go: his hands come free once he has his feet under him.
    if (load?.art === 'hanger' && !ride) { load.since += dt; if (load.since > LOADING.free) g.load = undefined; return; }
    if (!ride || !load) return;
    const { line } = ride, dx = line.to.x - line.from.x, dy = line.to.y - line.from.y, long = Math.hypot(dx, dy);
    load.since += dt;
    p.vx = p.vy = p.dodge = p.rush = p.tow = 0;
    p.a = Math.atan2(dy, dx);
    if (ride.at === undefined) {
      // Until he is on it this is as dangerous as standing still anywhere else.
      if (p.hp < ride.hp || g.over) { this.ride = undefined; g.load = undefined; this.cues.push('slip'); return; }
      const k = Math.min(1, dt * 12);
      p.x += (line.stand.x - p.x) * k; p.y += (line.stand.y - p.y) * k;
      if (load.since < LOADING.held) return;
      load.doing = 'hold';
      const from = g.ground(p);
      p.x = from.x; p.y = from.y;
      ride.at = 0;
      g.bound = line.land;
      this.cues.push('go');
    }
    ride.v = Math.min(FASTEST, ride.v + GAIN * dt);
    ride.at += ride.v * dt;
    p.safe = Math.max(p.safe, 0.3);
    // From where he stood he swings in under the line, and swings off it again to the ground beside the post.
    const t = clamp(ride.at / long, 0, 1), on = Math.min(1, ride.at / 70), off = clamp((ride.at - long + 60) / 60, 0, 1), foot = loftAt(g.arena.map, line.stand)!;
    const x = line.from.x + dx * t, y = line.from.y + dy * t, sx = line.stand.x - foot.dx, sy = line.stand.y - foot.dy;
    p.x = (sx + (x - sx) * on) * (1 - off) + line.land.x * off;
    p.y = (sy + (y - sy) * on) * (1 - off) + line.land.y * off;
    if (t < 1) return;
    p.x = line.land.x; p.y = line.land.y;
    p.safe = Math.max(p.safe, FOOTING);
    Object.assign(load, { doing: 'put', since: 0, at: { x: line.to.x, y: line.to.y } });
    this.ride = undefined;
    g.bound = undefined;
    g.makeNoise(200);
    this.cues.push('land');
  }

  react(e: Event) { if (e.t === 'death') this.g.bound = undefined; }
  sounds(sound: Sound, dt: number) {
    for (const cue of this.cues.splice(0)) {
      if (cue === 'grip') { sound.burst('bandpass', 1300, 0.05, 0.35, 0, 700, 0.2); sound.tone('triangle', 640, 610, 0.18, 0.08); }
      else if (cue === 'go') sound.burst('bandpass', 700, 0.4, 0.4, 0, 1500);
      else if (cue === 'land') { sound.burst('lowpass', 340, 0.2, 0.9, 0, 100); sound.burst('highpass', 1700, 0.25, 0.12, 0, 900, 0.05); }
      else if (cue === 'slip') sound.burst('bandpass', 700, 0.14, 0.5, 0, 260);
      else sound.burst('lowpass', 420, 0.08, 0.3, 0, 180);
    }
    // The wheel sings on the wire, higher the faster it runs.
    if (this.riding && (this.whirr -= dt) <= 0) { this.whirr = 0.07; const k = this.ride!.v / FASTEST; sound.burst('bandpass', 900 + 1500 * k, 0.12, 0.1 + 0.16 * k, 0, 800 + 1500 * k); }
  }
  /** The lines themselves, over everyone's heads. They are always where they are above the ground, whichever floor is looked from. */
  above({ gfx, yard, time }: Canvas) {
    for (const l of this.lines) {
      const dx = l.to.x - l.from.x, dy = l.to.y - l.from.y, long = Math.hypot(dx, dy), a = Math.atan2(dy, dx), n = Math.ceil(long / 46), hum = this.ride?.line === l ? Math.sin(time * 60) * 0.7 : 0;
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n, x = l.from.x + dx * t - yard.x - Math.sin(a) * hum, y = l.from.y + dy * t - yard.y + Math.cos(a) * hum;
        // Kept low, or it would throw a shadow like a wall.
        gfx.shape(1, x, y, long / n / 2 + 0.5, 1.1, a, 3, 0.4, 0.41, 0.43, 0.8);
      }
    }
    const { ride } = this, p = this.g.player;
    if (ride?.at !== undefined) place(gfx, 'wheel', p.x - yard.x + Math.cos(p.a) * 16, p.y - yard.y + Math.sin(p.a) * 16, p.a + ride.at * 0.09, 4, { sx: 0.42, tall: 0.2 });
  }
}
