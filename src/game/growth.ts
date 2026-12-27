import type { Sound } from '../core/audio';
import { Frame } from './figures';
import type { Game } from './game';
import type { Canvas, Part } from './parts';

/** Where each one the player has let in comes through the coat, from his middle, and which way it leans. */
const SITES = [{ x: -5, y: -10, turn: 2.6, size: 0.36 }, { x: -6, y: 9, turn: -2.4, size: 0.33 }, { x: -11, y: -2, turn: 3.1, size: 0.42 }, { x: 3, y: 12, turn: -1.4, size: 0.3 }] as const;
const PALE = [0.9, 0.95, 0.88] as const, FUNGUS = [0.42, 1, 0.76] as const;
/** Seconds for a new one to push through. */
const GROWS = 1.6;

/** How the infection shows on a player who has let it in: pale growth through the coat, a speck of it alight, and his breath going bad. */
export class Growth implements Part {
  private readonly ages: number[] = [];
  private last = 0;
  private breath = 4;
  constructor(private g: Game) {}
  sounds(sound: Sound, dt: number) {
    const { g } = this;
    if (!g.given || g.over || g.calm || (this.breath -= dt) > 0) return;
    this.breath = 6.5 - g.given;
    sound.burst('bandpass', 520, 0.55, 0.05 + 0.035 * g.given, 0, 310, 0, true);
    for (let i = 0; i < g.given; i++) sound.burst('bandpass', 1300, 0.03, 0.05, 0, 900, 0.6 + i * 0.07);
  }
  above(c: Canvas) {
    const { g } = this, p = g.player, dt = Math.min(0.1, Math.max(0, g.time - this.last));
    this.last = g.time;
    while (this.ages.length < g.given) this.ages.push(0);
    if (g.aboard || (g.over && !g.escaped)) return;
    const f = new Frame(c.gfx, p.x - c.cam.x, p.y - c.cam.y, p.a, PALE);
    this.ages.forEach((age, i) => {
      const s = SITES[i % SITES.length], k = Math.min(1, age / GROWS), stir = Math.sin(g.time * 1.7 + i * 2) * 0.05, at = f.at(s);
      this.ages[i] = age + dt;
      f.put('crest', s.x, s.y, 20, { rot: s.turn + stir, sx: s.size * (0.3 + 0.7 * k) * (1 + stir * 0.6) });
      // As small as the ones the infected carry. Anything over 1 is light of its own.
      const hot = 1 + 0.5 * k * (0.7 + 0.3 * Math.sin(g.time * 1.1 + i * 3));
      c.gfx.shape(0, at.x, at.y, 1, 1, 0, 30, FUNGUS[0] * hot, FUNGUS[1] * hot, FUNGUS[2] * hot);
    });
  }
}
