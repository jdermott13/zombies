import type { Sound } from '../core/audio';
import { MAX_LIGHTS } from '../core/renderer';
import { TAU } from '../core/math';
import type { Station } from '../map/world';
import { place } from './art';
import type { Sign } from './fusions';
import type { Game } from './game';
import type { Canvas, Part } from './parts';
import { Roots, SPREAD } from './roots';

type Rgb = readonly [number, number, number];
const SIZE = 1.1;
/** Where things are on the still, from its middle: the top of the pot, the mouth of the fire and the jar. */
const POT = [-19, -3], FIRE = [-19, 15], JAR = [31, 20];
const STEAM: Rgb = [0.6, 0.62, 0.52], GORE: Rgb = [0.17, 0.008, 0.008], MIST: Rgb = [0.13, 0.014, 0.012], SPORE: Rgb = [0.27, 0.29, 0.14], WHITE: Rgb = [1, 0.8, 0.5];
/** How long each sign of a fusion takes to pass. */
const LASTS: Record<Sign['t'], number> = { flash: 0.34, limbs: 0.3, clash: 0.2, burr: 0.14, bloom: 0.5 };
const rand = (a: number, b: number) => a + Math.random() * (b - a);

/** Draws the Mutagen Still, and what fused upgrades do that no ordinary effect shows. It never changes the rules. */
export class Still implements Part {
  private readonly at?: Station;
  private steam: { x: number; y: number; age: number; seed: number }[] = [];
  private signs: (Sign & { age: number; seed: number })[] = [];
  private next = 0;
  private bubble = 0;
  /** 0 to 1, as the fire catches. */
  private warm: number;
  private last = 0;

  constructor(private g: Game) {
    this.at = g.arena.stations.find((s) => s.id === 'still');
    this.warm = Number(g.shop.lit);
  }
  /** A point on the still, in the world. */
  private spot([x, y]: readonly number[]) {
    const s = this.at!, a = s.a ?? 0, c = Math.cos(a), n = Math.sin(a);
    return { x: s.x + (x * c - y * n) * SIZE, y: s.y + (x * n + y * c) * SIZE };
  }
  sounds(sound: Sound, dt: number) {
    const { g, at, signs } = this, p = g.player;
    if (at && this.warm > 0.5 && (this.bubble -= dt) <= 0) {
      const far = Math.hypot(at.x - p.x, at.y - p.y);
      this.bubble = rand(0.12, 0.5);
      if (far < 320) sound.tone('sine', rand(90, 140), rand(180, 260), 0.09, 0.14 * (1 - far / 320), Math.max(-1, Math.min(1, (at.x - p.x) / 300)), 700);
    }
    for (const s of signs) if (s.age === 0 && s.t === 'clash') { sound.burst('lowpass', 700, 0.12, 0.7, 0, 180); break; }
  }
  /** Moves everything along. Called once for each frame drawn, so it keeps its own time. */
  private advance(time: number) {
    const dt = Math.min(0.1, Math.max(0, time - this.last)), { g } = this;
    this.last = time;
    this.warm = Math.max(0, Math.min(1, this.warm + (g.shop.lit ? dt : -dt) / 2));
    if (this.at && this.warm > 0.3 && (this.next -= dt) <= 0) { this.next = 0.22; this.steam.push({ ...this.spot(POT), age: 0, seed: Math.random() }); }
    for (const q of this.steam) { q.age += dt / 1.9; q.x += dt * (4 + 9 * q.seed); q.y -= dt * 16; }
    this.steam = this.steam.filter((q) => q.age < 1);
    for (const s of this.signs) s.age += dt / LASTS[s.t];
    this.signs = this.signs.filter((s) => s.age < 1);
    for (const s of g.arsenal.fusions.signs.splice(0)) if (this.signs.length < 30) this.signs.push({ ...s, age: 0, seed: Math.random() });
  }
  below(c: Canvas) {
    this.advance(this.g.time);
    const { at, warm } = this;
    if (!at) return;
    const x = at.x - c.cam.x, y = at.y - c.cam.y;
    if (x < -90 || y < -90 || x > c.gfx.width + 90 || y > c.gfx.height + 90) return;
    // Kept low, so it throws no longer a shadow than it should for something people can see over.
    place(c.gfx, warm > 0.4 ? 'stillLit' : 'still', x, y, at.a ?? 0, 0, { sx: SIZE, tall: 0.62 });
    if (warm <= 0) return;
    const f = this.spot(FIRE), j = this.spot(JAR), beat = 0.88 + 0.08 * Math.sin(c.time * 9) + 0.05 * Math.sin(c.time * 23);
    c.lights.push({ x: f.x - c.cam.x, y: f.y - c.cam.y, radius: 105, r: 0.95 * beat * warm, g: 0.46 * beat * warm, b: 0.14 * warm });
    c.lights.push({ x: j.x - c.cam.x, y: j.y - c.cam.y, radius: 48, r: 0.34 * warm, g: 0.36 * warm, b: 0.1 * warm });
  }
  above({ gfx, cam, time, lights }: Canvas) {
    const { air } = gfx, { arsenal: w, foes } = this.g;
    for (const q of this.steam) air.add('puff', { x: q.x - cam.x, y: q.y - cam.y, hw: 5 + 11 * q.age, hh: 5 + 11 * q.age, c: STEAM, alpha: 0.3 * this.warm, age: q.age, seed: q.seed, z: 60, layer: 0 });
    for (const s of this.signs) {
      const x = s.x - cam.x, y = s.y - cam.y, k = 1 - s.age, out = 1 - k * k;
      if (s.t === 'flash') {
        // It goes up in one breath: a white heart, flames thrown outward to where they burn, and light on everything round it.
        air.add('shine', { x, y, hw: 16 + 30 * out, hh: 16 + 30 * out, c: WHITE, alpha: 0.85 * k, own: 1, z: 60, layer: 2 });
        for (let i = 0; i < 9; i++) { const a = i * TAU / 9 + s.seed * 6, d = 12 + 38 * out; air.add('flame', { x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, hw: 15 * (0.5 + 0.5 * k), hh: 9 * (0.4 + 0.6 * k), rot: a, c: [1, 1, 1], alpha: 0.95 * k, own: 1, age: s.age * 0.8, seed: s.seed + i * 0.13, z: 40, layer: 1 }); }
        if (lights.length < MAX_LIGHTS) lights.push({ x, y, radius: 150, r: 1.7 * k, g: 0.85 * k, b: 0.28 * k });
      } else if (s.t === 'limbs') {
        for (let i = 0; i < 9; i++) { const a = i * TAU / 9 + s.seed * 6, d = 6 + 40 * out; air.add('streak', { x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, hw: 3 + 7 * k, hh: 1.4, rot: a, c: GORE, alpha: Math.min(1, k * 2), z: 34, layer: 1 }); }
        for (let i = 0; i < 3; i++) { const a = i * 2.1 + s.seed * 6, d = 20 * out; air.add('puff', { x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, hw: 9 + 9 * out, hh: 9 + 9 * out, c: MIST, alpha: 0.5, age: s.age, seed: s.seed + i * 0.2, z: 34, layer: 0 }); }
      } else if (s.t === 'clash') {
        for (let i = 0; i < 6; i++) { const a = i * TAU / 6 + s.seed * 6, d = 4 + 17 * out; air.add('streak', { x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, hw: 5 * k + 1, hh: 1.1, rot: a, c: GORE, alpha: k, z: 34, layer: 1 }); }
      } else if (s.t === 'burr') {
        // The quills themselves, crossing the gap.
        const tx = s.tx! - cam.x, ty = s.ty! - cam.y, a = Math.atan2(ty - y, tx - x);
        for (let i = 0; i < 3; i++) { const t = Math.min(1, s.age * 1.1 - i * 0.05), o = (i - 1) * 5 * Math.sin(Math.PI * t); air.add('streak', { x: x + (tx - x) * t - Math.sin(a) * o, y: y + (ty - y) * t + Math.cos(a) * o, hw: 7, hh: 1.1, rot: a, c: [0.7, 0.6, 0.45], alpha: 1, own: 0.15, z: 36, layer: 1 }); }
      } else for (let i = 0; i < 5; i++) { const a = i * TAU / 5 + s.seed * 6, d = 8 + 22 * out; air.add('puff', { x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, hw: 7 + 8 * out, hh: 7 + 8 * out, c: SPORE, alpha: 0.5, age: s.age, seed: s.seed + i * 0.17, z: 34, layer: 0 }); }
    }
    // Root Fire: it creeps along the roots, low enough that whoever stands in it stays in plain view.
    let near = 0;
    for (const q of w.fusions.burning) {
      const x = q.x - cam.x, y = q.y - cam.y, up = Roots.up(q);
      if (x < -80 || y < -80 || x > gfx.width + 80 || y > gfx.height + 80) continue;
      for (let i = 0; i < 7; i++) {
        const a = i * 2.4 + q.seed * 9, d = SPREAD * (0.15 + 0.12 * i), fx = q.x + Math.cos(a) * d, fy = q.y + Math.sin(a) * d;
        const low = foes.some((f) => Math.hypot(f.x - fx, f.y + 8 - fy) < 20) ? 0.5 : 1, size = (11 - i * 0.7) * low * up * (0.8 + 0.2 * Math.sin(time * (6 + i) + q.seed * 30 + i * 2)), lean = -Math.PI / 2 + 0.22 * Math.sin(time * 3 + i + q.seed * 20);
        air.add('flame', { x: fx - cam.x + Math.cos(lean) * size * 0.75, y: fy - cam.y + Math.sin(lean) * size * 0.75, hw: size * 1.1, hh: size * 0.72, rot: lean, c: [1, 1, 1], alpha: 0.95, own: 1, age: 0.6 * (1 - up), seed: q.seed + i * 0.17, z: 12, layer: 1 });
      }
      if (near++ < 2 && lights.length < MAX_LIGHTS) lights.push({ x, y, radius: 80, r: 0.8 * up, g: 0.38 * up, b: 0.1 * up });
    }
  }
}
