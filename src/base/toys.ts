import type { Sound } from '../core/audio';
import { place } from '../game/art';
import type { Canvas, Part } from '../game/parts';
import { STATION } from '../maps/station';
import { heard, type Home, type LampId } from './home';

/** What the radio finds: notes above A, each with how many beats it lasts, or nothing for a rest. */
type Note = readonly [number | undefined, number];
const TUNES: readonly { beat: number; bass: readonly number[]; notes: readonly Note[] }[] = [
  { beat: 0.42, bass: [-24, -19, -17, -24], notes: [[0, 2], [4, 1], [7, 2], [4, 1], [5, 2], [2, 1], [0, 3], [2, 2], [5, 1], [9, 2], [7, 1], [4, 3], [undefined, 3], [7, 2], [9, 1], [7, 2], [4, 1], [5, 2], [4, 1], [2, 3], [-1, 2], [2, 1], [5, 2], [2, 1], [0, 3], [undefined, 3]] },
  { beat: 0.31, bass: [-24, -24, -17, -19], notes: [[0, 1], [3, 1], [7, 2], [5, 1], [3, 1], [5, 2], [0, 1], [3, 1], [5, 1], [3, 1], [0, 2], [undefined, 2], [-2, 1], [0, 1], [3, 2], [5, 1], [7, 1], [10, 2], [7, 1], [5, 1], [3, 1], [5, 1], [0, 3], [undefined, 1]] },
];
const STATIC = TUNES.length + 1;

/** Things that answer when touched: every lamp, the stove, the radio and the horn. */
export class Toys implements Part {
  /** 0 is off, then each tune, then nothing but static. */
  dial = 0;
  private note = 0;
  private beats = 0;
  private wait = 0;
  private crackle = 0;
  private cues: ('click' | 'lever' | 'stove' | 'horn' | 'dial')[] = [];
  private honk = 9;
  constructor(private h: Home) {
    const { spots, lamps } = h, { stove, lever, desk, wallLamp, radio, truck } = STATION;
    const lamp = (id: LampId, cue: 'click' | 'lever' | 'stove', words: (on: boolean) => string, at: { x: number; y: number }, r?: number) => spots.add({ at: [at], r, label: () => words(lamps.on[id]), act: () => { lamps.turn(id); this.cues.push(cue); } });
    const lantern = (on: boolean) => on ? 'Put out the lantern' : 'Light the lantern';
    lamp('stove', 'stove', (on) => on ? 'Shut the stove' : 'Open the stove', stove, 48);
    lamp('yard', 'lever', (on) => on ? 'Turn off the yard lamps' : 'Turn on the yard lamps', { x: lever.x, y: lever.y - 28 }, 34);
    lamp('desk', 'click', lantern, { x: desk.x + 76, y: desk.y + 18 });
    lamp('wall', 'click', lantern, { x: wallLamp.x, y: wallLamp.y + 46 }, 32);
    lamp('table', 'click', lantern, { x: radio.x - 46, y: radio.y - 34 }, 30);
    spots.add({ at: [{ x: radio.x + 14, y: radio.y - 34 }], r: 34, label: () => this.dial ? 'Turn the dial' : 'Turn on the radio', act: () => { this.dial = (this.dial + 1) % (STATIC + 1); this.note = this.beats = this.wait = 0; this.cues.push('dial'); } });
    spots.add({ at: [{ x: truck.x + 224, y: truck.y + 72 }], r: 44, label: () => 'Sound the horn', act: () => { this.honk = 0; this.cues.push('horn'); } });
  }
  sounds(sound: Sound, dt: number) {
    const { g, lamps } = this.h, { stove, radio, truck } = STATION;
    this.honk += dt;
    for (const cue of this.cues.splice(0)) {
      if (cue === 'click') sound.burst('bandpass', 2100, 0.06, 0.45, 0, 1300);
      else if (cue === 'dial') sound.click();
      else if (cue === 'lever') { sound.burst('lowpass', 1300, 0.1, 0.9, 0, 260); sound.burst('bandpass', 2600, 0.05, 0.4, 0, 1500, 0.05); }
      else if (cue === 'stove') { sound.burst('bandpass', 1500, 0.09, 0.6, 0, 500); sound.tone('triangle', 210, 160, 0.3, 0.2, 0, 1400); }
      else { const { pan } = heard(g, truck); for (const f of [174, 220]) sound.tone('sawtooth', f, f * 0.97, 0.9, 0.16, pan, 1300); }
    }
    if (lamps.on.stove && (this.crackle -= dt) <= 0) {
      const { pan, near } = heard(g, stove, 420);
      this.crackle = 0.07 + Math.random() ** 2 * 0.7;
      if (near > 0.02) { sound.burst('bandpass', 1400 + Math.random() * 1600, 0.02 + Math.random() * 0.03, 0.16 * near, pan, 900); if (Math.random() < 0.3) sound.burst('lowpass', 210, 0.5, 0.18 * near, pan, 130); }
    }
    if (!this.dial || (this.wait -= dt) > 0) return;
    const { pan, near } = heard(g, radio, 760), loud = near * near, tune = TUNES[this.dial - 1];
    if (loud > 0.01) sound.burst('bandpass', 2300, 0.3, (tune ? 0.014 : 0.1) * loud, pan, 1900);
    if (!tune) { this.wait = 0.24; if (Math.random() < 0.12) sound.tone('sine', 700 + Math.random() * 900, 400 + Math.random() * 1200, 0.5, 0.03 * loud, pan, 1800); return; }
    const [n, long] = tune.notes[this.note], pitch = (s: number) => 440 * 2 ** (s / 12), len = long * tune.beat;
    if (n !== undefined) { sound.tone('triangle', pitch(n), pitch(n) * 0.998, len * 1.15, 0.085 * loud, pan, 1500); sound.tone('sine', pitch(n - 12), pitch(n - 12), len, 0.04 * loud, pan, 1200); }
    if (this.beats % 6 < long) sound.tone('triangle', pitch(tune.bass[Math.floor(this.beats / 6) % tune.bass.length]), pitch(tune.bass[Math.floor(this.beats / 6) % tune.bass.length]), tune.beat * 2.6, 0.09 * loud, pan, 700);
    this.beats += long;
    this.note = (this.note + 1) % tune.notes.length;
    this.wait = len;
  }
  below({ gfx, cam }: Canvas) {
    const { lamps } = this.h, { lever } = STATION;
    place(gfx, 'throwSwitch', lever.x - cam.x, lever.y - cam.y, 0, 20, { flip: !lamps.on.yard });
  }
  above({ cam, lights }: Canvas) {
    const { truck } = STATION;
    // The lamps on the cab wink with the horn.
    if (this.honk < 0.9) lights.push({ x: truck.x + 330 - cam.x, y: truck.y - cam.y, radius: 170, r: 0.8, g: 0.7, b: 0.45 });
  }
}
