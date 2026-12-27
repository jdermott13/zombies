import type { Sound } from '../core/audio';
import { Rng, clamp } from '../core/math';
import { place, type Art } from '../game/art';
import type { Canvas, Part } from '../game/parts';
import type { Block } from '../map/world';
import { STATION } from '../maps/station';
import type { Home } from './home';
import type { Scale } from './scale';

/** How long the engine turns over first, how hard it pulls and how fast it gets. */
const START = 0.7, PULL = 210, TOP = 470;
/** Where along the road the picture begins to fade, and how long that takes. */
const FADE = { from: 2480, time: 1.1 };
/** Where the woods beside the road stop, which is further than anyone sees. */
const BEYOND = 3900;

/** The truck out. Climb in, over the scale, under the barrier and into the fog. */
export class Leaving implements Part {
  /** From 0 to 1, how far the barrier has risen. */
  lift = 0;
  private going = false;
  private left = false;
  private clock = 0;
  private speed = 0;
  private beat = 0;
  private cues: ('door' | 'start' | 'lift')[] = [];
  private readonly cab: Block;
  private readonly trailer: Block;
  /** The woods past the edge of the map, drawn only for the drive out. */
  private readonly verge: { art: Art; x: number; y: number; a: number; z: number; size: number; tint: number }[] = [];
  constructor(private h: Home, private scale: Scale, label: () => string) {
    const { blocks } = h.g.arena.map, { truck } = STATION;
    this.cab = blocks.find((b) => b.kind === 'cab' && b.y === truck.y)!;
    this.trailer = blocks.find((b) => b.kind === 'trailer')!;
    this.plant(h.g.arena.w + 24);
    h.spots.add({ at: [{ x: truck.x + 200, y: truck.y - 74 }, { x: truck.x + 254, y: truck.y - 74 }], r: 44, label, act: () => this.go() });
  }
  /** Carries the woods on along both sides of the road, spaced and sized like the ones round the yard. */
  private plant(from: number) {
    const rng = new Rng(11), trees: { x: number; y: number }[] = [], { road } = STATION;
    const add = (kinds: readonly Art[], x: number, y: number, z: number, size: number) => this.verge.push({ art: kinds[Math.floor(rng.next() * kinds.length)], x, y, a: rng.range(0, 6.28), z, size, tint: rng.range(0.78, 1.05) });
    for (let tries = 0; tries < 2600; tries++) {
      const x = rng.range(from, BEYOND), y = road + rng.range(-420, 420);
      if (Math.abs(y - road) < 122 || trees.some((t) => Math.hypot(t.x - x, t.y - y) < 66)) continue;
      trees.push({ x, y }); add(['pine0', 'pine1', 'pine2'], x, y, 84, rng.range(0.95, 1.5));
      if (rng.chance(0.7)) add(['bush0', 'bush1', 'fern0', 'fern1'], x + rng.range(-46, 46), road + Math.sign(y - road) * Math.max(108, Math.abs(y - road) + rng.range(-46, 46)), 4, rng.range(0.5, 0.85));
    }
  }
  private woods({ gfx, cam }: Canvas, trees: boolean) {
    if (this.going) for (const q of this.verge) if (q.z > 50 === trees) {
      const x = q.x - cam.x, y = q.y - cam.y;
      if (x > -90 && y > -90 && x < gfx.width + 90 && y < gfx.height + 90) place(gfx, q.art, x, y, q.a, q.z, { sx: q.size, tint: [q.tint, q.tint, q.tint] });
    }
  }
  go() {
    if (this.going) return;
    this.going = this.h.g.aboard = true;
    this.cues.push('door', 'start');
  }
  /** Straight to the end of it. */
  skip() { if (this.going && this.clock > 0.3) this.finish(); }
  private finish() { if (this.left) return; this.left = true; this.h.g.dim = 1; this.h.hooks.leave(); }
  update(dt: number) {
    if (!this.going || this.left) return;
    const { g } = this.h, { cab, trailer, scale } = this;
    this.clock += dt;
    if (this.clock > START) this.speed = Math.min(TOP, this.speed + PULL * dt);
    cab.x += this.speed * dt;
    trailer.x += this.speed * dt;
    const on = (b: Block) => Math.abs(b.x - STATION.deck.x) < 234 + b.hw * 0.4;
    scale.extra = on(cab) || on(trailer) ? 1 : 0;
    if (on(cab) && !this.lift) this.cues.push('lift');
    if (on(cab) || this.lift) this.lift = Math.min(1, this.lift + dt / 0.9);
    Object.assign(g.player, { x: cab.x + cab.hw * 0.5, y: cab.y, vx: 0, vy: 0, a: 0, dodge: 0 });
    if (cab.x > FADE.from && (g.dim = Math.min(1, g.dim + dt / FADE.time)) >= 1) this.finish();
  }
  sounds(sound: Sound, dt: number) {
    for (const cue of this.cues.splice(0)) {
      if (cue === 'door') { sound.burst('lowpass', 800, 0.13, 1, 0, 140); sound.burst('bandpass', 1500, 0.05, 0.6, 0, 1100, 0.03); }
      else if (cue === 'start') { for (let i = 0; i < 3; i++) sound.burst('bandpass', 420 + i * 20, 0.16, 0.8, 0, 260, 0.1 + i * 0.17); sound.burst('lowpass', 700, 0.7, 1, 0, 80, 0.6); }
      else { sound.tone('triangle', 130, 210, 0.9, 0.16, 0.5, 900); sound.burst('bandpass', 900, 0.12, 0.6, 0.5, 400); }
    }
    if (!this.going || this.clock < START || (this.beat -= dt) > 0) return;
    const rev = this.speed / TOP, loud = 0.8 * (1 - this.h.g.dim), f = 40 + 36 * rev;
    this.beat = 0.13 - 0.05 * rev;
    sound.tone('sawtooth', f * 1.06, f, 0.2, 0.3 * loud, 0, 560 + 300 * rev);
    sound.burst('lowpass', 260 + 160 * rev, 0.11, 0.35 * loud, 0, 90);
  }
  below(c: Canvas) { this.woods(c, false); }
  above(c: Canvas) {
    const { gfx, cam, lights } = c;
    this.woods(c, true);
    const { barrier } = STATION, up = this.lift * this.lift * (3 - 2 * this.lift);
    // Seen from above, a rising pole only gets shorter.
    place(gfx, 'barrier', barrier.x - cam.x, barrier.y + 6 - cam.y - up * 76, Math.PI / 2, 10 + up * 60, { sx: 1 - 0.8 * up, sy: 1 });
    if (!this.going) return;
    const { cab } = this, k = clamp(this.clock / 0.4, 0, 1);
    for (const s of [-1, 1]) { gfx.shape(0, cab.x + cab.hw + 2 - cam.x, cab.y + s * cab.hh * 0.6 - cam.y, 2, 3.4, 0, 14, 1.8 * k, 1.6 * k, k); lights.unshift({ x: cab.x + cab.hw + 62 - cam.x, y: cab.y + s * cab.hh * 0.7 - cam.y, radius: 135, r: 1.1 * k, g: 0.95 * k, b: 0.62 * k }); }
    lights.unshift({ x: cab.x + cab.hw + 170 - cam.x, y: cab.y - cam.y, radius: 190, r: 0.95 * k, g: 0.84 * k, b: 0.56 * k });
  }
}
