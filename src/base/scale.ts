import type { Sound } from '../core/audio';
import { place } from '../game/art';
import type { Canvas, Part } from '../game/parts';
import { STATION } from '../maps/station';
import { heard, type Home } from './home';

const SHARES = 4;
const LOW = 0.15;

/** The weighing deck, and the beam in the window that answers to it. */
export class Scale implements Part {
  /** What else is on the deck, from 0 to 1, where 1 is a full load. */
  extra = 0;
  /** Where the arm is, and how fast it is moving. Zero is level. */
  tilt = LOW;
  private speed = 0;
  private was = false;
  private creak = 0;
  constructor(private h: Home) { this.tilt = this.rest; }
  get rest() { return LOW * Math.max(0, 1 - (this.h.story.done?.length ?? 0) / SHARES); }
  get stood() { const { x, y } = this.h.g.player, { deck } = STATION; return !this.h.g.aboard && Math.abs(x - deck.x) < 228 && Math.abs(y - deck.y) < 66; }
  get own() { return 0.62 + 0.2 * ((this.h.story.ends * 0.618 + 0.3) % 1); }
  update(dt: number) {
    const load = Math.min(1, this.extra + (this.stood ? this.own : 0)), want = this.rest * (1 - load);
    this.speed += ((want - this.tilt) * 30 - this.speed * 2.6) * dt;
    this.tilt += this.speed * dt;
    if (this.stood !== this.was) { this.was = this.stood; this.creak = 1; }
  }
  sounds(sound: Sound) {
    if (!this.creak) return;
    this.creak = 0;
    const { pan, near } = heard(this.h.g, STATION.deck);
    sound.tone('sawtooth', 61, 74, 0.35, 0.09 * near, pan, 420);
    sound.burst('lowpass', 380, 0.2, 0.7 * near, pan, 120);
  }
  below({ gfx, cam }: Canvas) { const { beam } = STATION; place(gfx, 'beamArm', beam.x - cam.x, beam.y - cam.y + 1, this.tilt, 20, { sx: 0.92, sy: 1 }); }
}
