import type { Sound } from '../core/audio';
import { Spring } from '../game/motion';
import { place, type Art } from '../game/art';
import type { Event, Foe, Game, Hit, Prop } from '../game/game';
import type { Canvas, Part } from '../game/parts';
import { STATION } from '../maps/station';
import { heard, type Home } from './home';

/** What a dummy takes before it goes over, and how long it stays down. */
const HOLDS = 16, DOWN = 2.6;
const pick = (x: number, y: number) => { const v = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return v - Math.floor(v); };
const CLEAN = { burn: 0, heat: 0, scorch: 0, bleed: 0, barbs: 0, rot: 0, hooked: 0, ache: 0 };
interface Bit { x: number; y: number; vx: number; vy: number; a: number; life: number; art?: Art }

/** One stuffed dummy on its post. It rocks when hit, falls when it has had enough, and stands up again. */
class Dummy implements Prop {
  readonly sway = new Spring(0);
  readonly turn = new Spring(0);
  readonly foe: Foe;
  down = 0;
  constructor(readonly x: number, readonly y: number, private hit: (x: number, y: number, a: number, much: number) => void) {
    this.foe = { kind: 'shambler', x, y, vx: 0, vy: 0, a: Math.PI, hp: HOLDS, step: 0, trait: pick(x, y), arms: [true, true], legs: [true, true], crawling: false, flash: 0, stagger: 0, windup: 0, lunge: 0, swipe: 0, cool: 9, risen: true, mode: 0, clock: 0, tx: 0, ty: 0, sx: x, sy: y, stuck: 0, ...CLEAN, prop: this };
  }
  update(f: Foe) { f.x = this.x; f.y = this.y; f.vx = f.vy = 0; f.stagger = 0; }
  struck(f: Foe, g: Game, { n, a, side, blade, dot }: Hit) {
    if (f.hp <= 0) return;
    f.hp -= n;
    if (!dot) {
      this.sway.v += Math.cos(a) * Math.min(9, 2 + n);
      this.turn.v += Math.sign(side || 1) * Math.min(7, 1.5 + n * 0.6);
      this.hit(f.x, f.y, a, Math.min(9, 2 + n));
      g.emit({ t: 'thud', x: f.x, y: f.y, a, heavy: f.hp <= 0 });
    }
    if (f.hp > 0) return;
    g.foes.splice(g.foes.indexOf(f), 1);
    g.kills++;
    this.down = DOWN;
    g.arsenal.killed(f, blade);
  }
  tick(g: Game, dt: number) {
    this.sway.to(this.down > 0.35 ? 1.45 : 0, dt, this.down > 0 ? 11 : 9, 0.35);
    this.turn.to(0, dt, 10, 0.3);
    if (this.down > 0 && (this.down -= dt) <= 0) { Object.assign(this.foe, CLEAN, { hp: HOLDS }); g.foes.push(this.foe); }
  }
}

/** Somewhere to try things: dummies, bottles on a rail, and rounds that never run out. */
export class Range implements Part {
  readonly dummies: Dummy[];
  readonly bottles: { x: number; y: number; art: Art; a: number; up: boolean }[];
  private readonly seen = new WeakSet<object>();
  private swings = 0;
  private bits: Bit[] = [];
  private broke: { x: number; y: number; tin: boolean }[] = [];
  private set = false;
  constructor(private h: Home, upgrades: () => number) {
    const { rail, far } = STATION.range, { bench } = STATION, { g, spots, hooks } = h;
    this.dummies = [272, 370, 464].map((y) => new Dummy(far - 25, y, (x, by, a, much) => { for (let i = 0; i < much; i++) this.fling(x, by, a, 'tuft'); }));
    g.foes.push(...this.dummies.map((d) => d.foe));
    this.bottles = Array.from({ length: 9 }, (_, i) => ({ x: rail.x + (pick(i, 2) - 0.5) * 3, y: rail.y - 80 + i * 20, art: (['bottle0', 'can', 'bottle1'] as const)[Math.floor(pick(i, 4) * 3)], a: pick(i, 1) * 6, up: true as boolean }));
    spots.add(
      { at: [-70, -25, 20, 65].flatMap((d) => [-30, 30].map((o) => ({ x: rail.x + o, y: rail.y + d }))), r: 30, label: () => this.bottles.some((b) => !b.up) ? 'Set them up again' : undefined, act: () => { for (const b of this.bottles) b.up = true; this.set = true; } },
      { at: [bench], r: 54, label: () => upgrades() ? 'Pick upgrades to practice with' : 'No upgrades to practice with yet', blocked: () => !upgrades(), act: () => hooks.open('bench') },
    );
  }
  private fling(x: number, y: number, a: number, art?: Art) { const s = a + (Math.random() - 0.5) * 1.6, v = 50 + Math.random() * 130; if (this.bits.length < 90) this.bits.push({ x, y, vx: Math.cos(s) * v, vy: Math.sin(s) * v, a: Math.random() * 6, life: 0.5 + Math.random() * 0.5, art }); }
  private smash(b: Range['bottles'][number]) { b.up = false; this.broke.push({ x: b.x, y: b.y, tin: b.art === 'can' }); }
  update(dt: number) {
    const { g } = this.h, w = g.arsenal, p = g.player;
    w.ammo = w.gunGear.capacity;
    for (const d of this.dummies) d.tick(g, dt);
    // Every shot leaves its path behind for a moment, so whatever flew over the rail can be found from that.
    for (const path of w.paths) {
      if (this.seen.has(path)) continue;
      this.seen.add(path);
      for (let i = 0; i + 3 < path.pts.length; i += 2) for (const b of this.bottles) {
        if (!b.up) continue;
        const [x, y, x2, y2] = path.pts.slice(i, i + 4), dx = x2 - x, dy = y2 - y, t = Math.max(0, Math.min(1, ((b.x - x) * dx + (b.y - y) * dy) / (dx * dx + dy * dy || 1)));
        if (Math.hypot(b.x - x - dx * t, b.y - y - dy * t) < 6) this.smash(b);
      }
    }
    if (w.tally.swings !== this.swings) {
      this.swings = w.tally.swings;
      for (const b of this.bottles) if (b.up && Math.hypot(b.x - p.x, b.y - p.y) < w.reach + 8 && Math.cos(Math.atan2(b.y - p.y, b.x - p.x) - p.a) > 0.4) this.smash(b);
    }
  }
  react(e: Event) { if (e.t === 'thud') this.hits.push(e); if (e.t === 'fx' && e.name === 'spray') for (let i = 0; i < 4; i++) this.fling(e.x, e.y, e.a ?? 0, 'tuft'); }
  private hits: { heavy: boolean; x: number; y: number }[] = [];
  sounds(sound: Sound, dt: number) {
    const { g } = this.h;
    for (const b of this.broke.splice(0)) {
      const { pan, near } = heard(g, b, 900);
      if (b.tin) { sound.burst('bandpass', 2700, 0.09, 0.7 * near, pan, 1500); sound.tone('triangle', 890, 620, 0.22, 0.14 * near, pan, 4000); }
      else { sound.burst('highpass', 3800, 0.2, 0.7 * near, pan, 2600); for (let i = 0; i < 4; i++) sound.burst('bandpass', 4200 + i * 500, 0.04, 0.35 * near, pan, 3600, 0.05 + i * 0.045); }
      for (let i = 0; i < (b.tin ? 2 : 9); i++) this.fling(b.x, b.y, g.player.a);
    }
    if (this.set) { this.set = false; for (let i = 0; i < 4; i++) sound.burst('bandpass', 3100 + i * 200, 0.03, 0.3, 0, 2600, i * 0.08); }
    for (const q of this.hits.splice(0)) { const { pan, near } = heard(g, q, 800); sound.burst('lowpass', 620, 0.13, (q.heavy ? 1 : 0.7) * near, pan, 140); if (q.heavy) sound.burst('bandpass', 900, 0.16, 0.6 * near, pan, 300, 0.12); }
    for (const b of this.bits) { b.x += b.vx * dt; b.y += b.vy * dt; b.vx *= 1 - 4 * dt; b.vy *= 1 - 4 * dt; b.life -= dt; }
    this.bits = this.bits.filter((b) => b.life > 0);
  }
  below({ gfx, cam }: Canvas) {
    for (const b of this.bottles) if (b.up) place(gfx, b.art, b.x - cam.x, b.y - cam.y, b.a, 20);
    // Knocked back, it lies away from the line; from above that only slides it over and flattens it.
    for (const d of this.dummies) { const k = Math.max(-0.5, Math.min(1.45, d.sway.x)); place(gfx, 'dummy', d.x + Math.sin(k) * 14 - cam.x, d.y - cam.y, Math.PI + d.turn.x * 0.35, 0, { sx: 1 + Math.abs(Math.sin(k)) * 0.25, tall: 1 - Math.min(0.75, Math.abs(k) * 0.5) }); }
    for (const b of this.bits) if (b.art) place(gfx, b.art, b.x - cam.x, b.y - cam.y, b.a, 6 + b.life * 20); else gfx.shape(1, b.x - cam.x, b.y - cam.y, 1.3, 0.7, b.a + b.life * 9, 6 + b.life * 20, 0.35, 0.5, 0.4, 1);
  }
}
