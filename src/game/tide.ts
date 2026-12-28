import type { Sound } from '../core/audio';
import { clamp } from '../core/math';
import type { Game } from './game';
import type { Canvas, Part } from './parts';
import { place } from './art';

/** Every so many rounds, how long the bell rings before anything moves, and how long the water takes to rise, stands, and takes to drain. */
export const FLOOD = { every: 3, warn: 8, rise: 16, stand: 45, drain: 18 };
/** The bell is struck this many times before the water comes. */
const STROKES = 3;
const LONG = FLOOD.warn + FLOOD.rise + FLOOD.stand + FLOOD.drain;

/** One stroke of a heavy bell, slow to die away. */
export function toll(sound: Sound, loud = 1, pan = 0) {
  for (const [f, k, l] of [[196, 0.26, 3.1], [392, 0.11, 2], [529, 0.08, 1.4], [823, 0.045, 0.7]]) sound.tone('sine', f, f * 0.995, l, k * loud, pan);
  sound.burst('bandpass', 1500, 0.04, 0.34 * loud, pan, 900);
}

/** The river coming up over the low ground and going down again. A map without low ground has none of this. */
export class Tide implements Part {
  /** Seconds since the bell, while a flood is under way. */
  private clock = -1;
  /** The last round looked at. */
  private seen = 0;
  /** Keeps the water up once it has risen. Whoever sets it has to let go again. */
  hold = false;
  /** Lets the rounds that would bring a flood go by without one. */
  skip = false;
  private rung = 0;
  private lap = 0;
  private readonly logs: { x: number; y: number; a: number; k: number }[] = [];
  constructor(private g: Game) {
    // Each line of logs is drawn as short timbers lying across it, the way a raft is lashed.
    for (const line of g.arena.map.rafts ?? []) for (let i = 1; i + 1 < line.length; i += 2) {
      const p = line[i], q = line[i + 1], k = (i * 0.618) % 1;
      this.logs.push({ x: p.x, y: p.y, a: Math.atan2(q.y - p.y, q.x - p.x) + Math.PI / 2 + (k - 0.5) * 0.2, k });
    }
  }
  private get floods() { return !!this.g.arena.map.terrain?.flood; }
  /** Starts one now. */
  begin() { if (this.floods && this.clock < 0) { this.clock = 0; this.rung = 0; } }
  get under() { return this.clock >= 0; }
  /** From the first stroke of the bell until the water begins to fall. */
  get up() { return this.clock >= 0 && this.clock < FLOOD.warn + FLOOD.rise + FLOOD.stand; }
  /** Lets water that has finished rising fall now, rather than when it would have. */
  fall() { this.hold = false; if (this.up && this.clock >= FLOOD.warn + FLOOD.rise) this.clock = FLOOD.warn + FLOOD.rise + FLOOD.stand; }
  /** The weather draws back for the bell, so it is always heard. */
  warns() { return this.clock >= 0 && this.clock < FLOOD.warn; }
  update(dt: number) {
    if (this.clock < 0) {
      if (!this.floods || this.g.round === this.seen) return;
      this.seen = this.g.round;
      if (this.skip || this.seen < 1 || this.seen % FLOOD.every) return;
      this.begin();
    }
    const { warn, rise, stand } = FLOOD, full = warn + rise + 1;
    this.clock = this.hold && this.up ? Math.max(this.clock, Math.min(full, this.clock + dt)) : this.clock + dt;
    const t = this.clock - warn, ease = (k: number) => { const c = clamp(k, 0, 1); return c * c * (3 - 2 * c); };
    let level = t < rise + stand ? ease(t / rise) : 1 - ease((t - rise - stand) / FLOOD.drain), { arena, player, foes } = this.g;
    // Logs never sink from under anyone.
    if (arena.rafting) level = Math.max(level, 0.02);
    if (level > 0 || arena.tide > 0) arena.setTide(level, [player, ...foes]);
    if (this.clock > LONG && !arena.rafting) { arena.setTide(0); this.clock = -1; }
  }
  sounds(sound: Sound, dt: number) {
    if (this.clock < 0) return;
    // A heavy bell somewhere over the water, slow and even.
    if (this.rung < STROKES && this.clock >= this.rung * FLOOD.warn / STROKES) { this.rung++; toll(sound, 1, 0.2); }
    if ((this.lap -= dt) <= 0) { this.lap = 0.5 + Math.random() * 0.8; sound.burst('lowpass', 420, 0.8, 0.1 + 0.25 * this.g.arena.tide, Math.random() * 1.4 - 0.7, 140); }
  }
  below({ gfx, cam, time }: Canvas) {
    const { arena } = this.g, up = clamp((arena.tide - 0.6) / 0.25, 0, 1), held = arena.rafting ? 1 : up;
    if (held > 0) for (const q of this.logs) {
      const x = q.x - cam.x, y = q.y - cam.y;
      if (x < -60 || y < -60 || x > gfx.width + 60 || y > gfx.height + 60) continue;
      const bob = Math.sin(time * 1.3 + q.k * 9) * 1.2;
      place(gfx, q.k < 0.5 ? 'trunk0' : 'trunk1', x, y + bob + (1 - held) * 6, q.a, 0, { sx: 0.52, sy: 0.95, tint: [0.5 + 0.4 * held, 0.5 + 0.4 * held, 0.5 + 0.42 * held], tall: 0.5 * held });
    }
  }
}
