import type { Sound } from '../core/audio';
import { MAX_LIGHTS } from '../core/renderer';
import { HOWLS } from './game';
import type { Event, Game } from './game';
import type { Canvas, Part } from './parts';

/** When he strikes steel on steel, in seconds from the first blow. */
const BLOWS = [0, 0.24, 0.48], SPARK = 0.09;

/** The quiet between rounds: howls out in the dark as it runs out, and the din he makes to cut it short. */
export class Quiet implements Part {
  /** How many howls have gone up since the quiet began. */
  private heard = 0;
  /** Seconds since he began to bang, while the last of it still rings. */
  private din = Infinity;
  private struck = 0;
  constructor(private g: Game) {}
  react(e: Event) { if (e.t === 'call') { this.din = 0; this.struck = 0; } }
  sounds(sound: Sound, dt: number) {
    const { g } = this;
    this.din += dt;
    while (this.struck < BLOWS.length && this.din >= BLOWS[this.struck]) {
      const k = 1 - this.struck++ * 0.12;
      sound.burst('bandpass', 3100, 0.05, 0.9 * k, 0, 2200);
      for (const [f, v, l] of [[1240, 0.2, 0.5], [2090, 0.12, 0.34], [3370, 0.06, 0.2]]) sound.tone('triangle', f * k, f * k * 0.99, l, v * k, 0);
    }
    if (!g.quiet || g.rest > HOWLS[0]) { this.heard = 0; return; }
    // Called in, they all answer at once.
    let next = this.heard;
    while (next < HOWLS.length && g.rest <= HOWLS[next]) next++;
    if (next > this.heard) this.howl(sound, 0.5 + 0.5 * next / HOWLS.length);
    this.heard = next;
  }
  private howl(sound: Sound, loud: number) {
    const pan = Math.random() * 1.6 - 0.8, hz = 205 + Math.random() * 60, long = 1.5 + Math.random() * 0.5;
    sound.tone('sawtooth', hz, hz * 1.75, long, 0.1 * loud, pan, 760);
    sound.tone('triangle', hz * 1.01, hz * 1.78, long, 0.12 * loud, pan, 900);
    sound.burst('bandpass', 520, long, 0.07 * loud, pan, 940, 0.1, true);
  }
  above({ cam, lights }: Canvas) {
    const { din, g } = this, p = g.player;
    if (lights.length < MAX_LIGHTS && BLOWS.some((t) => din >= t && din < t + SPARK)) lights.push({ x: p.x + Math.cos(p.a) * 26 - cam.x, y: p.y + Math.sin(p.a) * 26 - cam.y, radius: 90, r: 0.9, g: 0.62, b: 0.3 });
  }
}
