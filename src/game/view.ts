import { Camera } from '../core/camera';
import type { Light, Renderer } from '../core/renderer';
import type { Sound } from '../core/audio';
import { TAU } from '../core/math';
import type { Corpse, Event, Foe, Game } from './game';
import { INFECTED, type Kind } from './infected';

type Rgb = readonly [number, number, number];
interface Gib { x: number; y: number; vx: number; vy: number; a: number; spin: number; life: number; hw: number; hh: number; c: Rgb }
interface Drop { x: number; y: number; hw: number; hh: number; a: number; c: Rgb }

const BLOOD: Rgb = [0.3, 0.02, 0.02];
const FLESH: Rgb = [0.36, 0.05, 0.05];
const LOOK: Record<Kind, { coat: Rgb; skin: Rgb; growth: Rgb }> = {
  shambler: { coat: [0.27, 0.15, 0.12], skin: [0.36, 0.36, 0.28], growth: [0.5, 0.38, 0.18] },
  runner: { coat: [0.34, 0.31, 0.2], skin: [0.46, 0.38, 0.31], growth: [0.4, 0.09, 0.08] },
  hound: { coat: [0.2, 0.17, 0.14], skin: [0.3, 0.24, 0.2], growth: [0.45, 0.06, 0.07] },
  listener: { coat: [0.18, 0.2, 0.23], skin: [0.52, 0.5, 0.42], growth: [0.68, 0.56, 0.34] },
};
const rand = (a: number, b: number) => a + Math.random() * (b - a);

/** Turns the game's state and events into pictures and sound. Placeholder shapes until the art stage. */
export class View {
  readonly camera = new Camera();
  /** Brief freeze on heavy hits, in seconds. */
  freeze = 0;
  /** 0 to 1, fades after being hurt. */
  pain = 0;
  private gibs: Gib[] = [];
  private drops: Drop[] = [];
  private muzzle = 0;
  private tracer = { x: 0, y: 0, a: 0, len: 0, life: 0 };
  private root = 0;

  constructor(private g: Game, private gfx: Renderer, private sound: Sound) {
    this.camera.snap(g.player.x, g.player.y);
    gfx.clearStamps();
  }

  react(events: Event[]) {
    const { g, sound, camera } = this, p = g.player;
    const pan = (x: number) => Math.max(-1, Math.min(1, (x - p.x) / 300));
    const dist = (e: { x: number; y: number }) => Math.hypot(e.x - p.x, e.y - p.y);
    for (const e of events) switch (e.t) {
      case 'shot':
        this.muzzle = 0.07;
        this.tracer = { ...e, life: 0.06 };
        camera.kick(e.a + Math.PI, 4);
        sound.shot();
        break;
      case 'empty': sound.click(); break;
      case 'swap': sound.swap(); break;
      case 'dodge': sound.whoosh(); break;
      case 'swing':
        sound.swing(e.hit);
        if (e.hit) camera.kick(p.a, 2);
        break;
      case 'wound': this.spray(e.x, e.y, e.a, e.heavy ? 14 : 8); break;
      case 'sever': {
        this.spray(e.x, e.y, e.a, 12);
        const c = e.limb === 'arm' ? LOOK[e.kind].coat : e.limb === 'leg' ? [0.1, 0.1, 0.13] as const : LOOK[e.kind].skin;
        const [hw, hh] = e.limb === 'head' ? [6, 5.5] : e.limb === 'arm' ? [9, 3.2] : [10, 4];
        this.throw(e.x, e.y, e.a, hw, hh, c);
        for (let i = 0; i < 3; i++) this.throw(e.x, e.y, e.a, rand(1.5, 3.5), rand(1.5, 2.5), FLESH);
        sound.gore();
        break;
      }
      case 'kill':
        this.freeze = e.blade ? 0.05 : e.head ? 0.045 : 0;
        this.drops.push({ x: e.x, y: e.y, hw: 17, hh: 12, a: e.a, c: [0.24, 0.02, 0.02] });
        break;
      case 'ammo': this.root = 0.5; sound.load(e.n); break;
      case 'hurt': this.pain = 1; this.freeze = 0.07; camera.kick(e.a, 7); sound.hurt(); break;
      case 'round': sound.whistle(); break;
      case 'voice': case 'rise': sound.voice(e.kind, pan(e.x), dist(e)); break;
      case 'strike': if (!e.hit) sound.miss(pan(e.x)); break;
      case 'windup': sound.lunge(pan(e.x)); break;
      case 'death': sound.voice('listener', 0, 0); break;
    }
  }
  private spray(x: number, y: number, a: number, n: number) {
    for (let i = 0; i < n; i++) {
      const s = a + rand(-0.55, 0.55), d = rand(6, 62);
      this.drops.push({ x: x + Math.cos(s) * d, y: y + Math.sin(s) * d, hw: rand(1.4, 5), hh: rand(1, 2.4), a: s, c: BLOOD });
    }
  }
  private throw(x: number, y: number, a: number, hw: number, hh: number, c: Rgb) {
    const s = a + rand(-0.9, 0.9), v = rand(90, 210);
    this.gibs.push({ x, y, vx: Math.cos(s) * v, vy: Math.sin(s) * v, a: rand(0, TAU), spin: rand(-14, 14), life: rand(0.4, 0.65), hw, hh, c });
  }

  update(dt: number, aiming: boolean) {
    const p = this.g.player;
    this.camera.update(dt, p.x, p.y, p.a, aiming);
    this.pain = Math.max(0, this.pain - dt * 1.4);
    this.muzzle = Math.max(0, this.muzzle - dt);
    this.tracer.life = Math.max(0, this.tracer.life - dt);
    this.root = Math.max(0, this.root - dt);
    for (const b of this.gibs) {
      b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.spin * dt;
      b.vx *= 1 - 3 * dt; b.vy *= 1 - 3 * dt;
      if (Math.random() < dt * 24) this.drops.push({ x: b.x, y: b.y, hw: rand(1, 2.4), hh: 1.2, a: b.a, c: BLOOD });
      // Once settled it becomes part of the ground, so gore can pile up all run at no cost.
      if ((b.life -= dt) <= 0) this.drops.push({ x: b.x, y: b.y, hw: b.hw + 2, hh: b.hh + 2, a: b.a, c: [0.2, 0.02, 0.02] }, { ...b });
    }
    this.gibs = this.gibs.filter((b) => b.life > 0);
    // Bodies that can no longer rise are also painted into the ground.
    const spent = this.g.corpses.filter((k) => !k.whole || k.rise <= 0);
    if (spent.length) {
      for (const k of spent) this.settle(k);
      this.g.corpses = this.g.corpses.filter((k) => k.whole && k.rise > 0);
    }
  }
  private settle(k: Corpse) {
    const look = LOOK[k.foe.kind], put = (fx: number, fy: number, hw: number, hh: number, c: Rgb, r = 0) =>
      this.drops.push({ x: k.x + Math.cos(k.a) * fx - Math.sin(k.a) * fy, y: k.y + Math.sin(k.a) * fx + Math.cos(k.a) * fy, hw, hh, a: k.a + r, c });
    if (!k.foe.crawling) { put(-16, -5, 10, 4, [0.1, 0.1, 0.13], 0.2); put(-16, 6, 10, 4, [0.1, 0.1, 0.13], -0.2); }
    if (k.foe.arms[0]) put(5, -16, 9, 3, look.skin, -0.9);
    if (k.foe.arms[1]) put(5, 16, 9, 3, look.skin, 0.9);
    put(0, 0, 11, 13, look.coat);
    put(-1, 2, 5, 7, FLESH);
    if (k.head) put(13, 0, 6.5, 6, look.skin);
  }

  draw() {
    const { g, gfx } = this, p = g.player;
    for (const d of this.drops.splice(0)) gfx.stamp(d.x, d.y, d.hw, d.hh, d.a, d.c[0], d.c[1], d.c[2]);
    const cam = this.camera.corner(gfx.width, gfx.height, g.arena.w, g.arena.h);
    gfx.begin();
    for (const k of g.corpses) this.body(cam, k.foe, k.x, k.y, k.a, k.rise < 1.4 ? Math.sin(g.time * 40) * 1.2 : 0);
    for (const f of g.foes) this.foe(cam, f);
    for (const b of this.gibs) gfx.shape(0, b.x - cam.x, b.y - cam.y, b.hw, b.hh, b.a, 14 + b.life * 30, b.c[0], b.c[1], b.c[2], 0.6);
    if (!g.over) this.playerShape(cam);
    for (const b of g.arena.blocks) {
      const x = b.x - cam.x, y = b.y - cam.y;
      if (b.kind === 'tree') {
        gfx.shape(0, x, y, b.r, b.r, 0, 110, 0.2, 0.14, 0.1);
        for (let i = 0; i < 7; i++) {
          const a = i * 0.9 + b.x;
          gfx.shape(0, x + Math.cos(a) * b.r * 1.1, y + Math.sin(a) * b.r * 1.1, b.r * 0.8, b.r * 0.45, a, 120, 0.08, 0.15, 0.1);
        }
      } else for (let i = -1; i <= 1; i++) gfx.shape(1, x + i * 4, y + i * 10, b.hw - 4, 6, 0, 60, 0.32, 0.22, 0.14);
    }
    const lights: Light[] = [];
    const at = (d: number) => ({ x: p.x - cam.x + Math.cos(p.a) * d, y: p.y - cam.y + Math.sin(p.a) * d });
    if (this.muzzle > 0) lights.push({ ...at(44), radius: 280, r: 3, g: 2.1, b: 1.1 });
    if (this.root > 0) lights.push({ ...at(10), radius: 70, r: 1.6 * this.root * 2, g: 0.1, b: 0.1 });
    // The warning glow has to read outside the flashlight too, since attacks also come from behind.
    for (const f of g.foes) if (f.windup > 0 && lights.length < 8) lights.push({ x: f.x - cam.x, y: f.y - cam.y, radius: 58, r: 0.6 + 1.6 * this.rage(f), g: 0.12, b: 0.08 });
    if (this.tracer.life > 0) {
      const t = this.tracer, from = Math.min(42, t.len), m = (from + t.len) / 2;
      gfx.shape(1, t.x - cam.x + Math.cos(t.a) * m, t.y - cam.y + Math.sin(t.a) * m, Math.max(1, (t.len - from) / 2), 0.8, t.a, 0, 3, 2.4, 1.4);
    }
    gfx.draw(cam.x, cam.y, g.time, { ...at(26), angle: p.a }, lights);
  }

  private parts(cam: { x: number; y: number }, x: number, y: number, a: number) {
    return (kind: 0 | 1, fx: number, fy: number, hw: number, hh: number, z: number, c: Rgb, rot = 0, gloss = 0) => this.gfx.shape(
      kind, x - cam.x + Math.cos(a) * fx - Math.sin(a) * fy, y - cam.y + Math.sin(a) * fx + Math.cos(a) * fy, hw, hh, a + rot, z, c[0], c[1], c[2], gloss);
  }
  private body(cam: { x: number; y: number }, f: Foe, x: number, y: number, a: number, twitch: number) {
    const look = LOOK[f.kind], put = this.parts(cam, x + twitch, y, a);
    put(0, -16, -5, 10, 4, 4, [0.1, 0.1, 0.13], 0.2);
    put(0, -16, 6, 10, 4, 4, [0.1, 0.1, 0.13], -0.2);
    put(0, 5, -16, 9, 3, 5, look.skin, -0.9 + twitch * 0.1);
    put(0, 5, 16, 9, 3, 5, look.skin, 0.9);
    put(0, 0, 0, 11, 13, 9, look.coat);
    put(0, 13, 0, 6.5, 6, 9, look.skin);
    put(0, 12, -2, 4, 4, 10, look.growth);
  }
  /** 0 to 1 as a strike gets closer to landing. */
  private rage(f: Foe) { return f.windup > 0 ? 1 - 0.6 * f.windup / INFECTED[f.kind].windup : 0; }
  private foe(cam: { x: number; y: number }, f: Foe) {
    const lit = f.flash > 0 ? 2.6 : 1, look = LOOK[f.kind], rage = this.rage(f);
    const c = (q: Rgb): Rgb => [q[0] * lit + rage * 0.7, q[1] * lit * (1 - rage * 0.6), q[2] * lit * (1 - rage * 0.6)];
    const put = this.parts(cam, f.x, f.y, f.a), s = Math.sin(f.step * 1.6);
    const strike = f.windup > 0 ? 1 : f.swipe > 0 ? -1 : 0;
    if (f.kind === 'hound') {
      for (const [fx, fy, k] of [[9, -5, 1], [9, 5, -1], [-9, -5, -1], [-9, 5, 1]] as const) if (!f.crawling || fx > 0) put(0, fx + s * 5 * k, fy, 5, 2, 6, c(look.skin));
      put(0, -1, 0, 14, 6.5, 16, c(look.coat));
      put(0, -5, 1, 6, 3, 18, c(FLESH), 0, 1);
      put(0, 14, -2.2 - strike * 2, 7, 2.6, 19, c(look.skin), -0.2 - strike * 0.3);
      put(0, 14, 2.2 + strike * 2, 7, 2.6, 19, c(look.skin), 0.2 + strike * 0.3);
      put(0, 13, 0, 4, 1.6, 20, c(look.growth), 0, 1);
      return;
    }
    const low = f.crawling ? 0.45 : 1;
    if (!f.crawling) { put(0, s * 7, -5, 8, 4, 6, [0.1, 0.1, 0.13]); put(0, -s * 7, 5, 8, 4, 6, [0.1, 0.1, 0.13]); }
    else put(0, -12, 0, 8, 5, 5, c(FLESH), 0, 1);
    put(0, 0, 0, 8, 14, 22 * low, c(look.coat));
    const reach = 13 - strike * 7;
    for (const i of [0, 1]) {
      const side = i ? 1 : -1;
      if (f.arms[i]) put(0, reach + s * side * 2, side * (10 + strike * 3), 11, 3.4, 24 * low, c(look.skin), side * (-0.12 + strike * 0.7));
      else put(0, 1, side * 13, 3.4, 3.4, 24 * low, c(FLESH), 0, 1);
    }
    put(0, -3, 3, 4, 5, 25 * low, c(FLESH), 0, 1);
    put(0, 2, 0, 7, 6.5, 32 * low, c(look.skin));
    if (f.kind === 'listener') {
      for (let i = 0; i < 5; i++) put(0, 3 + Math.cos(i * 1.26) * 6, Math.sin(i * 1.26) * 7, 6, 3, 36 * low, c(look.growth), i * 1.26 + 1.57);
    } else if (f.kind === 'runner') put(0, 6, 0, 4, 2.4, 34 * low, c(look.growth), 0, 1);
    else { put(0, 0, -3, 4, 5, 34 * low, c(look.growth)); put(0, -3, 2, 4, 4, 34 * low, c(look.growth)); }
  }
  private playerShape(cam: { x: number; y: number }) {
    const { g } = this, p = g.player, s = Math.sin(p.step) * 7, put = this.parts(cam, p.x, p.y, p.a);
    const coat: Rgb = [0.2, 0.25, 0.2], blink: number = p.safe > 0 && p.dodge <= 0 && Math.sin(g.time * 50) > 0 ? 2 : 1;
    const c = (q: Rgb): Rgb => [q[0] * blink, q[1] * blink, q[2] * blink];
    put(0, s, -5, 8, 4, 6, [0.1, 0.1, 0.12]);
    put(0, -s, 5, 8, 4, 6, [0.1, 0.1, 0.12]);
    put(0, 0, 0, 8, 14, 22, c(coat));
    put(0, 10, -8, 9, 4, 25, c(coat), 0.5);
    put(0, 8, 8, 8, 4, 25, c(coat), -0.5);
    if (g.weapon === 'rifle') {
      put(1, 24, 1, 16, 1.8, 28, [0.3, 0.3, 0.32], 0, 0.8);
      put(1, 11, 1, 6, 2.6, 28, [0.3, 0.18, 0.1]);
    } else {
      const sw = g.swing > 0 ? (0.5 - g.swing / 0.18) * 2.6 * g.swingSide : g.swingSide * 1.1;
      const cx = Math.cos(sw), sy = Math.sin(sw);
      put(1, 6 + 16 * cx, 16 * sy, 12, 1.8, 28, [0.4, 0.28, 0.16], sw);
      put(1, 6 + 27 * cx, 27 * sy, 4, 6.5, 30, [0.6, 0.62, 0.65], sw, 1);
    }
    if (this.root > 0) put(1, 6, 9, 11, 1, 27, [0.9, 0.05, 0.05], -0.6, 1);
    put(0, 2, 0, 7, 6.5, 32, c([0.26, 0.15, 0.1]));
  }
}
