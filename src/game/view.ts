import { Camera } from '../core/camera';
import { MAX_LIGHTS, type Light, type Renderer } from '../core/renderer';
import type { Sound } from '../core/audio';
import { angleTo, TAU } from '../core/math';
import type { Corpse, Event, Foe, Game } from './game';
import { INFECTED, type Kind } from './infected';
import { Scenery } from './scenery';
import { place, print, type Art, type Tint } from './art';
import { DEAD, HoundRig, PlayerRig, SIZE, ShamblerRig, drawDeadHound, drawHound, drawLying, drawPlayer, drawShambler, type Doing, type Lay, type PlayerState } from './figures';

type Rgb = readonly [number, number, number];
interface Gib { x: number; y: number; vx: number; vy: number; a: number; spin: number; life: number; hw: number; hh: number; c: Rgb; /** Splinters and stone, which leave no blood. */ dry?: boolean; art?: Art; size?: number }
interface Drop { x: number; y: number; hw: number; hh: number; a: number; c: Rgb; box?: boolean; art?: Art; size?: number; dark?: number }
/** Something left lying where it fell. */
type Remains = { x: number; y: number; body: Corpse; age: number } | { x: number; y: number; art: Art; a: number; size: number }

const BLOOD: Rgb = [0.15, 0.012, 0.012];
const FLESH: Rgb = [0.36, 0.05, 0.05];
const LOOK: Record<Kind, { coat: Rgb; skin: Rgb; growth: Rgb }> = {
  shambler: { coat: [0.27, 0.15, 0.12], skin: [0.36, 0.36, 0.28], growth: [0.5, 0.38, 0.18] },
  runner: { coat: [0.34, 0.31, 0.2], skin: [0.46, 0.38, 0.31], growth: [0.4, 0.09, 0.08] },
  hound: { coat: [0.2, 0.17, 0.14], skin: [0.3, 0.24, 0.2], growth: [0.45, 0.06, 0.07] },
  listener: { coat: [0.18, 0.2, 0.23], skin: [0.52, 0.5, 0.42], growth: [0.68, 0.56, 0.34] },
};
/** Boards laid across a gap in the road. */
const plank = (drops: Drop[], x: number, y: number, a: number) => { drops.push({ x, y, hw: 5.6, hh: 28, a, c: [0.24, 0.18, 0.12], box: true }); };
const rand = (a: number, b: number) => a + Math.random() * (b - a);

/** Most bodies and pieces kept as solid things. Older ones, out of sight first, are flattened into the ground. */
const KEEP = 90;
/** How long a body takes to fold, and then to hit the ground and settle. */
const FOLD = 0.13, LAND = 0.3;
/** Kinds whose finished art exists. */
const DRAWN = new Set<Kind>(['shambler', 'hound']);
const GORE: readonly Art[] = ['chunk0', 'chunk1', 'chunk2'];

/** Turns the game's state and events into pictures and sound. */
export class View {
  readonly camera = new Camera();
  /** Brief freeze on heavy hits, in seconds. */
  freeze = 0;
  /** Keeps a grinding saw from stacking dozens of the same sound. */
  private sprayQuiet = 0;
  /** 0 to 1, fades after being hurt. */
  pain = 0;
  private gibs: Gib[] = [];
  private drops: Drop[] = [];
  private remains: Remains[] = [];
  /** Bodies about to be flattened into the ground. */
  private pressed: Corpse[] = [];
  /** How long ago each body fell. */
  private fell = new WeakMap<Corpse, number>();
  /** How each body came to rest. */
  private lays = new WeakMap<Corpse, Lay>();
  /** Bodies that got up again, and how they had been lying. */
  private risen = new Map<number, Lay>();
  private rigs = new WeakMap<Foe, ShamblerRig | HoundRig>();
  private me = new PlayerRig();
  /** A freeze that waits until the blade is seen to land. */
  private bite = 0;
  /** Seconds since the last shot, for recoil and the lever. */
  private sinceShot = 9;
  private jets: { x: number; y: number; vx: number; vy: number; life: number }[] = [];
  /** Spores breathed out by an infected about to attack. */
  private puffs: { x: number; y: number; vx: number; vy: number; life: number; size: number }[] = [];
  private muzzle = 0;
  private scenery: Scenery;
  /** How thick the fog is around the player, easing from place to place. */
  private fog = 1;
  private hush = 0;

  constructor(private g: Game, private gfx: Renderer, private sound: Sound) {
    this.camera.snap(g.player.x, g.player.y);
    this.show();
    this.scenery = new Scenery(g.arena.map);
  }

  /** Puts this run's ground on screen. Only one map is loaded at a time. */
  show() {
    const { map } = this.g.arena;
    this.gfx.setGround({ w: map.w, h: map.h, paint: map.paint, land: map.terrain });
  }

  react(events: Event[]) {
    const { g, sound, camera } = this, p = g.player;
    const pan = (x: number) => Math.max(-1, Math.min(1, (x - p.x) / 300));
    const dist = (e: { x: number; y: number }) => Math.hypot(e.x - p.x, e.y - p.y);
    for (const e of events) switch (e.t) {
      case 'shot':
        this.muzzle = 0.07;
        this.sinceShot = 0;
        this.me.shot(e.kick);
        camera.kick(e.a + Math.PI, Math.min(8, 4 + e.kick));
        sound.shot(e.kick);
        break;
      case 'fx':
        if (e.name === 'ignite') sound.ignite(pan(e.x));
        else if (e.name === 'shatter') {
          sound.shatter(pan(e.x));
          for (let i = 0; i < 5; i++) this.throw(e.x, e.y, rand(0, TAU), rand(2, 5), rand(1, 1.8), [0.62, 0.57, 0.46]);
        } else if (e.name === 'spray') {
          const a = e.a ?? 0;
          for (let i = 0; i < 7 && this.jets.length < 70; i++) { const o = a + rand(-0.6, 0.6), v = rand(280, 520); this.jets.push({ x: e.x, y: e.y, vx: Math.cos(o) * v, vy: Math.sin(o) * v, life: 1 }); }
          this.spray(e.x, e.y, a, 3);
          if (this.sprayQuiet <= 0) { this.sprayQuiet = 0.12; sound.play('spray'); }
        } else sound.play(e.name);
        if (e.name === 'tear') camera.kick(p.a, 3);
        break;
      case 'empty': sound.click(); break;
      case 'swap': sound.swap(); break;
      case 'dodge': sound.whoosh(); break;
      case 'swing':
        sound.swing(e.hit);
        this.me.strike(g.arsenal.cool);
        if (e.hit) camera.kick(p.a, 2);
        break;
      case 'wound': this.spray(e.x, e.y, e.a, e.heavy ? 14 : 8); break;
      case 'sever': {
        this.spray(e.x, e.y, e.a, 12);
        const c = e.limb === 'arm' ? LOOK[e.kind].coat : e.limb === 'leg' ? [0.1, 0.1, 0.13] as const : LOOK[e.kind].skin;
        const [hw, hh] = e.limb === 'head' ? [6, 5.5] : e.limb === 'arm' ? [9, 3.2] : [10, 4];
        if (e.kind === 'shambler') this.fling(e.x, e.y, e.a, e.limb === 'arm' ? 'shArm' : e.limb === 'leg' ? 'shLeg' : 'shHead', SIZE);
        else if (e.kind === 'hound') this.fling(e.x, e.y, e.a, e.limb === 'head' ? 'hdHead' : 'hdLeg', SIZE);
        else this.throw(e.x, e.y, e.a, hw, hh, c);
        for (let i = 0; i < 4; i++) this.fling(e.x, e.y, e.a, GORE[i % 3], rand(0.45, 1));
        sound.gore();
        break;
      }
      case 'kill':
        if (e.blade) this.bite = 0.045; else this.freeze = e.head ? 0.045 : 0;
        for (const k of g.corpses) if (!this.lays.has(k)) this.lays.set(k, this.falls(k, e.a, e.blade));
        this.drops.push({ x: e.x + Math.cos(e.a) * 30, y: e.y + Math.sin(e.a) * 30, hw: 0, hh: 0, a: e.a, c: BLOOD, art: Math.random() < 0.5 ? 'burst0' : 'burst1', size: rand(0.7, 1.05) });
        break;
      case 'ammo': sound.load(e.n); break;
      case 'hurt': this.pain = 1; this.freeze = 0.07; camera.kick(e.a, 7); sound.hurt(); break;
      case 'open':
        sound.clear(e.gate.shut === true);
        camera.kick(e.gate.a, 5);
        for (const b of e.gate.blocks) for (let d = -b.hw; d <= b.hw; d += 26) {
          const x = b.x + Math.cos(b.a ?? 0) * d, y = b.y + Math.sin(b.a ?? 0) * d, soft = e.gate.kind === 'growth';
          for (let i = 0; i < 2; i++) this.throw(x, y, rand(0, TAU), rand(4, 13), rand(2, 4), soft ? FLESH : e.gate.kind === 'rockfall' ? [0.3, 0.3, 0.29] : e.gate.kind === 'locked' ? [0.3, 0.3, 0.32] : [0.32, 0.22, 0.14], !soft);
          if (e.gate.kind === 'washout') for (let i = -3; i <= 3; i++) plank(this.drops, x + Math.cos(e.gate.a) * i * 13, y + Math.sin(e.gate.a) * i * 13, e.gate.a);
        }
        break;
      case 'round': sound.whistle(); break;
      case 'voice': case 'rise': sound.voice(e.kind, pan(e.x), dist(e)); break;
      case 'lunge': sound.snap(pan(e.x)); break;
      case 'strike': if (!e.hit) sound.miss(pan(e.x)); break;
      case 'windup': sound.coil(e.kind, pan(e.x), INFECTED[e.kind].windup); break;
      case 'death': sound.voice('listener', 0, 0); break;
    }
  }
  private spray(x: number, y: number, a: number, n: number) {
    for (let i = 0; i < n; i++) {
      const s = a + rand(-0.55, 0.55), d = rand(6, 62);
      this.drops.push({ x: x + Math.cos(s) * d, y: y + Math.sin(s) * d, hw: rand(1, 4.2), hh: rand(0.7, 1.7), a: s, c: BLOOD });
    }
  }
  /** A blow from the front throws a body onto its back, and one from behind drops it on its face. The head always goes the way it was hit. */
  private falls(k: Corpse, a: number, blade: boolean): Lay {
    // A dog just rolls onto its side where it was heading.
    if (k.foe.kind === 'hound') return { a: k.a + (k.foe.trait - 0.5) * 0.5, up: false, pose: Math.floor(k.foe.trait * 997) };
    const front = Math.cos(a - k.a) < 0.2, slump = front && blade && k.foe.trait < 0.35;
    return { a: (slump ? k.a : a) + (k.foe.trait - 0.5) * 0.7, up: front && !slump, pose: Math.floor(k.foe.trait * 997) };
  }
  /** Throws a piece of someone. */
  private fling(x: number, y: number, a: number, art: Art, size: number) {
    this.throw(x, y, a, 4, 3, FLESH);
    Object.assign(this.gibs[this.gibs.length - 1], { art, size });
  }
  private throw(x: number, y: number, a: number, hw: number, hh: number, c: Rgb, dry = false) {
    const s = a + rand(-0.9, 0.9), v = rand(90, 210);
    this.gibs.push({ x, y, vx: Math.cos(s) * v, vy: Math.sin(s) * v, a: rand(0, TAU), spin: rand(-14, 14), life: rand(0.4, 0.65), hw, hh, c, dry });
  }

  update(dt: number, aiming: boolean) {
    const p = this.g.player;
    this.camera.update(dt, p.x, p.y, p.a, aiming);
    this.pain = Math.max(0, this.pain - dt * 1.4);
    this.muzzle = Math.max(0, this.muzzle - dt);
    this.sinceShot += dt;
    if (this.bite > 0 && (this.bite -= dt) <= 0) this.freeze = 0.05;
    this.me.update(dt, this.stance(), (this.sinceShot - 0.17) / 0.33);
    for (const f of this.g.foes) if (DRAWN.has(f.kind)) this.rig(f).update(dt, f, this.doing(f));
    for (const b of this.gibs) {
      b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.spin * dt;
      b.vx *= 1 - 3 * dt; b.vy *= 1 - 3 * dt;
      if (!b.dry && Math.random() < dt * 24) this.drops.push({ x: b.x, y: b.y, hw: rand(1, 2.4), hh: 1.2, a: b.a, c: BLOOD });
      // Once settled it becomes part of the ground, so gore can pile up all run at no cost.
      if ((b.life -= dt) <= 0 && b.art) {
        this.drops.push({ x: b.x, y: b.y, hw: 0, hh: 0, a: b.a, c: BLOOD, art: 'pool0', size: rand(0.12, 0.26) });
        this.remains.push({ x: b.x, y: b.y, art: b.art, a: b.a, size: b.size ?? 1 });
      } else if (b.life <= 0) this.drops.push(...(b.dry ? [] : [{ x: b.x, y: b.y, hw: b.hw + 2, hh: b.hh + 2, a: b.a, c: [0.2, 0.02, 0.02] as const }]), { ...b });
    }
    this.gibs = this.gibs.filter((b) => b.life > 0);
    for (const f of this.g.foes) if (f.bleed > 0 && Math.random() < dt * 5) this.drops.push({ x: f.x + rand(-7, 7), y: f.y + rand(-7, 7), hw: rand(1, 2.6), hh: rand(1, 2), a: rand(0, TAU), c: BLOOD });
    for (const f of this.g.foes) if (f.windup > 0 && Math.random() < dt * 34) {
      const a = rand(0, TAU), v = rand(10, 34);
      this.puffs.push({ x: f.x + Math.cos(a) * 6, y: f.y + Math.sin(a) * 6, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, size: rand(1, 2.2) });
    }
    const g = this.g, here = g.arena.map.places.find((q) => Math.hypot(q.x - p.x, q.y - p.y) < Math.min(q.rx, q.ry) + 60);
    this.fog += ((here?.fog ?? 1.1) - this.fog) * Math.min(1, dt * 0.7);
    // Branches crack when something pushes through the woods nearby.
    if ((this.hush -= dt) <= 0) {
      this.hush = rand(0.18, 0.5);
      const f = g.foes[Math.floor(Math.random() * g.foes.length)], pan = (x: number) => Math.max(-1, Math.min(1, (x - p.x) / 300));
      if (f && Math.hypot(f.vx, f.vy) > 15 && g.arena.field('walk', f.x, f.y) < 0) this.sound.rustle(pan(f.x), Math.hypot(f.x - p.x, f.y - p.y));
      if (Math.hypot(p.vx, p.vy) > 40 && g.arena.field('wet', p.x, p.y) > 0.15) this.sound.wade();
      for (const d of this.g.arena.map.decor) if (d.kind === 'saw') this.sound.blade(pan(d.x), Math.hypot(d.x - p.x, d.y - p.y));
    }
    this.sprayQuiet = Math.max(0, this.sprayQuiet - dt);
    for (const q of this.jets) { q.x += q.vx * dt; q.y += q.vy * dt; q.life -= dt * 7; }
    this.jets = this.jets.filter((q) => q.life > 0);
    for (const q of this.puffs) { q.x += q.vx * dt; q.y += q.vy * dt; q.life -= dt * 1.3; }
    this.puffs = this.puffs.filter((q) => q.life > 0);
    for (const k of this.g.corpses) this.fell.set(k, (this.fell.get(k) ?? 0) + dt);
    // Bodies that can no longer rise are the view's to keep.
    const spent = this.g.corpses.filter((k) => !k.whole || k.rise <= 0);
    if (spent.length) {
      for (const k of spent) { if (DRAWN.has(k.foe.kind)) this.remains.push({ x: k.x, y: k.y, body: k, age: this.fell.get(k) ?? 0 }); else this.settle(k); }
      this.g.corpses = this.g.corpses.filter((k) => k.whole && k.rise > 0);
    }
    for (const k of this.g.corpses) this.risen.set(k.foe.trait, this.lay(k));
    for (const q of this.remains) if ('body' in q) q.age += dt;
    while (this.remains.length > KEEP) {
      const far = this.remains.findIndex((q) => !this.g.seen(q)), [q] = this.remains.splice(Math.max(0, far), 1);
      if ('body' in q) this.settle(q.body); else this.drops.push({ x: q.x, y: q.y, hw: 0, hh: 0, a: q.a, c: BLOOD, art: q.art, size: q.size, dark: 0.8 });
    }
  }
  private settle(k: Corpse) {
    if (DRAWN.has(k.foe.kind)) {
      this.drops.push({ x: k.x, y: k.y, hw: 0, hh: 0, a: k.foe.trait * 6, c: BLOOD, art: 'pool1', size: k.foe.kind === 'hound' ? 0.6 : 0.95 });
      this.pressed.push(k);
      return;
    }
    const look = LOOK[k.foe.kind], put = (fx: number, fy: number, hw: number, hh: number, c: Rgb, r = 0) =>
      this.drops.push({ x: k.x + Math.cos(k.a) * fx - Math.sin(k.a) * fy, y: k.y + Math.sin(k.a) * fx + Math.cos(k.a) * fy, hw, hh, a: k.a + r, c });
    if (k.foe.legs[0]) put(-16, -5, 10, 4, [0.1, 0.1, 0.13], 0.2);
    if (k.foe.legs[1]) put(-16, 6, 10, 4, [0.1, 0.1, 0.13], -0.2);
    if (k.foe.arms[0]) put(5, -16, 9, 3, look.skin, -0.9);
    if (k.foe.arms[1]) put(5, 16, 9, 3, look.skin, 0.9);
    put(0, 0, 11, 13, look.coat);
    put(-1, 2, 5, 7, FLESH);
    if (k.head) put(13, 0, 6.5, 6, look.skin);
  }

  draw() {
    const { g, gfx } = this, p = g.player;
    for (const d of this.drops.splice(0)) if (d.art) print(gfx, d.art, d.x, d.y, d.a, d.size, d.dark); else gfx.stamp(d.x, d.y, d.hw, d.hh, d.a, d.c[0], d.c[1], d.c[2], d.box ? 1 : 0);
    for (const k of this.pressed.splice(0)) gfx.onGround(() => this.resting(k.x, k.y, k, 1, [0.55, 0.55, 0.55]));
    const cam = this.camera.corner(gfx.width, gfx.height, g.arena.w, g.arena.h);
    gfx.begin();
    this.scenery.floor(gfx, cam);
    gfx.marks();
    this.scenery.draw(gfx, cam, g.time, false);
    for (const q of g.arena.stations) this.station(q.id, q.x - cam.x, q.y - cam.y, q.a ?? 0);
    // Rings spread from anyone wading, so shallow water reads as something to walk through.
    for (const q of [p, ...g.foes]) if (g.arena.field('wet', q.x, q.y) > 0.15) for (let i = 0; i < 2; i++) {
      const run = (g.time * 0.9 + i * 0.5 + q.x * 0.001) % 1, r = 13 + run * 17, k = 1 - run;
      for (let j = 0; j < 22; j++) { const a = j * TAU / 22, d = r * (1 + 0.07 * Math.sin(a * 3 + q.x * 0.05 + g.time * 2)); gfx.shape(0, q.x - cam.x + Math.cos(a) * d, q.y - cam.y + Math.sin(a) * d, d * 0.17, 0.7 * k + 0.2, a + Math.PI / 2, 0, 0.15 + 0.1 * k, 0.19 + 0.11 * k, 0.17 + 0.11 * k); }
    }
    // Blood spreads from under the dead, then everything they lost, then the bodies themselves.
    for (const q of this.remains) if ('body' in q) this.bleed(cam, q.body, q.age);
    for (const k of g.corpses) if (DRAWN.has(k.foe.kind)) this.bleed(cam, k, this.fell.get(k) ?? 0);
    for (const q of this.remains) if ('art' in q) place(gfx, q.art, q.x - cam.x, q.y - cam.y, q.a, 0.5, { sx: q.size });
    for (const q of this.remains) if ('body' in q) this.fallen(cam, q.body, q.age, 0);
    for (const k of g.corpses) if (DRAWN.has(k.foe.kind)) this.fallen(cam, k, this.fell.get(k) ?? 0, k.rise < 1.4 ? 1 : 0); else this.body(cam, k.foe, k.x, k.y, k.a, k.rise < 1.4 ? Math.sin(g.time * 40) * 1.2 : 0);
    for (const f of g.foes) this.foe(cam, f);
    for (const b of this.gibs) if (b.art) place(gfx, b.art, b.x - cam.x, b.y - cam.y, b.a, 14 + b.life * 30, { sx: b.size }); else gfx.shape(0, b.x - cam.x, b.y - cam.y, b.hw, b.hh, b.a, 14 + b.life * 30, b.c[0], b.c[1], b.c[2], 0.6);
    if (!g.over) this.playerShape(cam);
    this.scenery.draw(gfx, cam, g.time, true);
    const lights: Light[] = [];
    const at = (d: number) => ({ x: p.x - cam.x + Math.cos(p.a) * d, y: p.y - cam.y + Math.sin(p.a) * d });
    if (this.muzzle > 0) lights.push({ ...at(58), radius: 300, r: 3, g: 2.1, b: 1.1, clear: 34 });
    // Foxfire: the opened growth glows faintly, so an attack from outside the flashlight can still be seen coming.
    for (const f of g.foes) {
      const w = this.coil(f);
      if (w > 0 && lights.length < MAX_LIGHTS) lights.push({ x: f.x - cam.x, y: f.y - cam.y, radius: 34 + 16 * w, r: 0.2 * w, g: 0.32 * w, b: 0.23 * w });
    }
    // A lamp burns at each station, so they can be found in the fog.
    for (const q of g.arena.stations) {
      const x = q.x - cam.x, y = q.y - cam.y;
      if (x > -80 && y > -80 && x < gfx.width + 80 && y < gfx.height + 80) lights.push({ x, y, radius: 95, r: 0.75, g: 0.5, b: 0.24 });
    }
    // Lamps belonging to the map. Some flicker, and some turn.
    g.arena.map.lamps.forEach((q, i) => {
      const f = 0.86 + 0.09 * Math.sin(g.time * 7 + i * 3) + 0.05 * Math.sin(g.time * 23 + i), turn = g.time * 0.35 + i;
      const x = q.x - cam.x + Math.cos(turn) * (q.sweep ?? 0), y = q.y - cam.y + Math.sin(turn) * (q.sweep ?? 0);
      if (lights.length < MAX_LIGHTS && x > -q.radius && y > -q.radius && x < gfx.width + q.radius && y < gfx.height + q.radius) lights.push({ x, y, radius: q.radius, r: q.r * f, g: q.g * f, b: q.b * f, clear: 19 });
    });
    for (const q of this.puffs) gfx.shape(0, q.x - cam.x, q.y - cam.y, q.size * q.life, q.size * q.life, 0, 40, 0.62, 0.72, 0.55);
    this.arms(cam, lights);
    gfx.draw(cam.x, cam.y, g.time, { ...at(26), angle: p.a }, lights, this.fog);
  }

  /** Everything the weapons have put into the world. */
  private arms(cam: { x: number; y: number }, lights: Light[]) {
    const { g, gfx } = this, w = g.arsenal;
    const glow = (x: number, y: number, radius: number, r: number, gr: number, b: number) => { if (lights.length < MAX_LIGHTS) lights.push({ x: x - cam.x, y: y - cam.y, radius, r, g: gr, b }); };
    for (const p of w.paths) {
      const [hh, c]: [number, Rgb] = p.kind === 'beam' ? [1.8 + Math.random(), [3, 2.3, 1.2]] : p.kind === 'bullet' ? [0.8, [3, 2.4, 1.4]] : p.kind === 'tooth' ? [1.2, [1.3, 1.2, 0.9]] : [0.9, [1.1, 1, 0.8]];
      for (let i = 0; i + 3 < p.pts.length; i += 2) {
        let x = p.pts[i], y = p.pts[i + 1];
        const x2 = p.pts[i + 2], y2 = p.pts[i + 3], len = Math.hypot(x2 - x, y2 - y), a = Math.atan2(y2 - y, x2 - x);
        const skip = i === 0 && p.kind !== 'shard' ? Math.min(54, len) : 0;
        if (len - skip < 0.5) continue;
        x += Math.cos(a) * skip; y += Math.sin(a) * skip;
        // Long thin shapes are drawn in pieces so none is culled or stretched off screen.
        for (let d = 0, n = Math.ceil((len - skip) / 80), step = (len - skip) / n; d < n; d++) gfx.shape(1, x - cam.x + Math.cos(a) * step * (d + 0.5), y - cam.y + Math.sin(a) * step * (d + 0.5), step / 2 + 0.5, hh, a, 0, c[0], c[1], c[2]);
      }
      if (p.kind === 'beam') glow(p.pts[p.pts.length - 2], p.pts[p.pts.length - 1], 90, 1.5, 1.05, 0.5);
    }
    for (const c of w.clouds) {
      const fade = Math.min(1, c.life * 1.6);
      for (let i = 0; i < 26; i++) {
        const a = i * 2.4 + g.time * (0.5 + (i % 5) * 0.16) * (i % 2 ? 1 : -1), d = c.r * Math.sqrt((i + 0.5) / 26), z = (1.6 + (i % 4) * 0.9) * fade;
        gfx.shape(0, c.x - cam.x + Math.cos(a) * d, c.y - cam.y + Math.sin(a) * d, z, z, 0, 36, 0.42 + (i % 3) * 0.06, 0.46, 0.24);
      }
      glow(c.x, c.y, c.r * 1.5, 0.16 * fade, 0.2 * fade, 0.07 * fade);
    }
    for (const q of w.patches) {
      const fade = Math.min(1, q.life);
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4 + q.x, d = q.r * Math.sqrt((i + 0.4) / 9), z = rand(1.5, 4.5) * fade;
        gfx.shape(0, q.x - cam.x + Math.cos(a) * d, q.y - cam.y + Math.sin(a) * d - rand(0, 3), z * 0.8, z, 0, 0, 2.6, rand(0.7, 1.5), 0.2);
      }
      glow(q.x, q.y, q.r * 2.6, 1.1 * fade, 0.5 * fade, 0.12 * fade);
    }
    for (const q of this.jets) gfx.shape(1, q.x - cam.x, q.y - cam.y, 5 * q.life + 2, 1.1, Math.atan2(q.vy, q.vx), 0, 0.85, 0.05, 0.05);
    // A blade in motion always leaves a visible edge, even outside the flashlight. It follows exactly where the head has been.
    const p = g.player, trail = this.me.trail;
    for (let i = 0; i + 1 < trail.length; i++) {
      const q = trail[i], r = trail[i + 1], k = 1 - q.age / 0.075;
      const a0 = Math.atan2(q.y, q.x), sweep = angleTo(a0, Math.atan2(r.y, r.x)), r0 = Math.hypot(q.x, q.y), grow = Math.hypot(r.x, r.y) - r0, n = Math.max(1, Math.ceil(Math.abs(sweep) / 0.12));
      for (let j = 0; j < n; j++) {
        const a = a0 + sweep * (j + 0.5) / n, d = r0 + grow * (j + 0.5) / n;
        gfx.shape(1, p.x - cam.x + Math.cos(a) * d, p.y - cam.y + Math.sin(a) * d, Math.abs(sweep) * d / n / 2 + 0.8, 0.5 + 1.8 * k, a + Math.PI / 2, 24, 0.95 * k, k, 1.05 * k);
      }
    }
    if (p.rush > 0) for (let i = 1; i < 6; i++) gfx.shape(0, p.x - cam.x - Math.cos(p.rushA) * i * 11, p.y - cam.y - Math.sin(p.rushA) * i * 11, 9 - i, 11 - i * 1.6, p.rushA, 12, 0.2, 0.25, 0.2);
    for (const f of g.foes) if (f.burn + f.scorch > 0) {
      const hot = f.scorch > 0 || f.heat > 0.5, big = hot ? 4 : 2.4;
      for (let i = 0, n = hot ? 6 : 2; i < n; i++) gfx.shape(0, f.x - cam.x + rand(-9, 9), f.y - cam.y + rand(-11, 7), rand(1.5, big), rand(1.5, big), 0, 0, 3, rand(0.8, 1.7), 0.25);
      glow(f.x, f.y, hot ? 80 : 45, hot ? 1.2 : 0.6, hot ? 0.55 : 0.28, 0.13);
    }
    for (const b of g.bandages) {
      gfx.shape(1, b.x - cam.x, b.y - cam.y, 6, 4.5, 0.3, 5, 0.75, 0.72, 0.62);
      gfx.shape(1, b.x - cam.x, b.y - cam.y, 1.2, 4.5, 0.3, 6, 0.6, 0.08, 0.06);
      glow(b.x, b.y, 38, 0.3, 0.27, 0.18);
    }
  }
  private station(kind: string, x: number, y: number, a: number) {
    const { g } = this, put = this.parts({ x: 0, y: 0 }, x, y, a);
    if (kind === 'bench') {
      put(1, 0, 0, 34, 13, 24, [0.34, 0.23, 0.13]);
      put(1, -6, 0, 18, 1.8, 27, [0.36, 0.36, 0.38], 0.15, 0.8);
      for (let i = 0; i < 3; i++) put(0, 14 + i * 7, -4 + (i % 2) * 7, 3 + Math.sin(g.time * 2 + i) * 0.6, 3, 30, [0.6, 0.42, 0.2], 0, 0.5);
    } else if (kind === 'grindstone') {
      put(1, 0, 0, 18, 7, 18, [0.3, 0.2, 0.12]);
      put(0, 0, 0, 14, 14, 24, [0.42, 0.42, 0.4]);
      put(1, 0, 0, 12, 1.2, 25, [0.3, 0.3, 0.29], g.time * 0.8);
      put(0, 0, 0, 3, 3, 27, [0.6, 0.42, 0.2], 0, 0.5);
    } else {
      put(1, 0, 0, 18, 12, 25, [0.68, 0.66, 0.58]);
      put(1, 0, 0, 7, 2, 27, [0.62, 0.08, 0.06]);
      put(1, 0, 0, 2, 7, 27, [0.62, 0.08, 0.06]);
    }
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
  /** 0 to 1 as an attack gets closer. The body tells it: it coils back, shudders, and the growth splits open. */
  private coil(f: Foe) { return f.lunge > 0 ? 1 : f.windup > 0 ? 1 - f.windup / INFECTED[f.kind].windup : 0; }
  /** Darkens under a body until the ground around it is soaked. */
  private bleed(cam: { x: number; y: number }, k: Corpse, age: number) {
    const size = (k.foe.kind === 'hound' ? 0.6 : 0.95) * (1 - Math.exp(-age * 0.9)) + 0.12;
    place(this.gfx, k.foe.trait > 0.5 ? 'pool0' : 'pool1', k.x - cam.x + Math.cos(this.lay(k).a) * 8, k.y - cam.y + Math.sin(this.lay(k).a) * 8, k.foe.trait * 6, 0, { sx: size });
  }
  private fallen(cam: { x: number; y: number }, k: Corpse, age: number, stir: number) {
    const f = k.foe, rig = this.rigs.get(f), x = k.x - cam.x + stir * Math.sin(this.g.time * 40) * 0.9, y = k.y - cam.y;
    // Knees go first, then the body lands.
    if (rig instanceof ShamblerRig && age < FOLD) drawShambler(this.gfx, x, y, { ...f, x: k.x, y: k.y, a: k.a }, rig, { arms: f.arms, legs: f.legs, head: k.head }, DEAD, age / FOLD, this.lay(k).a - k.a);
    else this.resting(x, y, k, Math.min(1, (age - (rig instanceof ShamblerRig ? FOLD : 0)) / LAND), DEAD);
  }
  private resting(x: number, y: number, k: Corpse, flat: number, tint: Tint) {
    (k.foe.kind === 'hound' ? drawDeadHound : drawLying)(this.gfx, x, y, this.lay(k), flat, { arms: k.foe.arms, legs: k.foe.legs, head: k.head }, tint);
  }
  private lay(k: Corpse): Lay {
    let lay = this.lays.get(k);
    if (!lay) this.lays.set(k, lay = this.falls(k, k.a + Math.PI, false));
    return lay;
  }
  private rig(f: Foe) {
    let rig = this.rigs.get(f);
    if (!rig) this.rigs.set(f, rig = f.kind === 'hound' ? new HoundRig() : new ShamblerRig());
    return rig;
  }
  private doing(f: Foe): Doing { return { coil: f.lunge > 0 ? 0 : this.coil(f), leap: f.lunge > 0 || f.swipe > 0, reel: this.waking(f) ? 0 : Math.min(1, f.stagger / 0.16) }; }
  /** 1 to 0 as someone gets up off the ground. */
  private waking(f: Foe) { return f.risen && f.stagger > 0 && this.risen.has(f.trait) ? f.stagger / 0.7 : 0; }
  private stance(): PlayerState {
    const { player: p, arsenal: w, weapon } = this.g;
    return { x: p.x, y: p.y, a: p.a, vx: p.vx, vy: p.vy, rifle: weapon === 'rifle', sawing: w.sawing > 0, rushing: p.rush > 0, turning: w.spinning > 0 ? w.spinning / 0.24 : 0, long: w.blade.reach * 0.7, roll: p.dodge > 0 ? 1 - p.dodge / 0.2 : 0 };
  }
  private barbs(cam: { x: number; y: number }, f: Foe) {
    const put = this.parts(cam, f.x, f.y, f.a);
    for (let i = 0; i < Math.min(5, f.barbs); i++) put(1, Math.cos(i * 2.2 + f.trait * 6) * 8, Math.sin(i * 2.2 + f.trait * 6) * 9, 5, 0.9, 38, [0.7, 0.62, 0.5], i * 2.2 + f.trait * 6, 0.8);
  }
  private foe(cam: { x: number; y: number }, f: Foe) {
    const lit = f.flash > 0 ? 2.6 : 1, look = LOOK[f.kind], w = this.coil(f), leap = f.lunge > 0 || f.swipe > 0;
    // Rot yellows whatever it has touched.
    const rot = f.rot > 0 ? 0.6 : 0;
    const c = (q: Rgb): Rgb => [(q[0] + rot * (0.36 - q[0])) * lit, (q[1] + rot * (0.38 - q[1])) * lit, (q[2] + rot * (0.12 - q[2])) * lit];
    // The growth pales toward the cold light that rotting wood gives off, and opens like a wound.
    const pale = (q: Rgb): Rgb => [q[0] + (0.75 - q[0]) * w, q[1] + (1 - q[1]) * w, q[2] + (0.72 - q[2]) * w], open = 1 + w * 0.8;
    if (DRAWN.has(f.kind)) {
      const tint = [1 + rot * 0.1, 1 + rot * 0.15, 1 - rot * 0.7].map((v, i) => v * DEAD[i] * (f.flash > 0 ? 1.7 : 1)) as unknown as Tint, rig = this.rig(f), x = f.x - cam.x, y = f.y - cam.y, wake = this.waking(f);
      if (!rig.walk.feet.length) rig.update(1 / 60, f, this.doing(f));
      if (rig instanceof HoundRig) drawHound(this.gfx, x, y, f, rig, true, tint);
      else {
        const has = { arms: f.arms, legs: f.legs, head: true }, lay = this.risen.get(f.trait);
        if (wake > 0.45 && lay) drawLying(this.gfx, x, y, lay, (wake - 0.45) / 0.4, has, tint);
        else drawShambler(this.gfx, x, y, f, rig, has, tint, wake / 0.45, lay ? lay.a - f.a : 0);
      }
      this.barbs(cam, f);
      return;
    }
    const back = leap ? 5 : -8 * Math.min(1, w * 2.2), shake = leap ? 0 : w * 1.5;
    const jx = rand(-shake, shake), jy = rand(-shake, shake), cos = Math.cos(f.a), sin = Math.sin(f.a);
    // Feet stay planted while everything above them draws back.
    const feet = this.parts(cam, f.x, f.y, f.a), put = this.parts(cam, f.x + cos * back + jx, f.y + sin * back + jy, f.a), s = Math.sin(f.step * 1.6);
    this.barbs(cam, f);
    const low = f.crawling ? 0.45 : 1;
    if (!f.crawling) { feet(0, s * 7, -5, 8, 4, 6, [0.1, 0.1, 0.13]); feet(0, -s * 7, 5, 8, 4, 6, [0.1, 0.1, 0.13]); }
    else feet(0, -12, 0, 8, 5, 5, c(FLESH), 0, 1);
    put(0, 0, 0, 8, 14, 22 * low, c(look.coat));
    for (const i of [0, 1]) {
      const side = i ? 1 : -1;
      // Arms drag wide and back while coiling, then snap together out in front.
      if (!f.arms[i]) put(0, 1, side * 13, 3.4, 3.4, 24 * low, c(FLESH), 0, 1);
      else if (leap) put(0, 17, side * 6, 13, 3.4, 26 * low, c(look.skin), side * -0.3);
      else put(0, 13 - w * 15 + s * side * 2 * (1 - w), side * (10 + w * 9), 11, 3.4, 24 * low, c(look.skin), side * (-0.12 + w * 1.5));
    }
    put(0, -3, 3, 4 * open, 5 * open, 25 * low, pale(FLESH), 0, 1);
    put(0, 2 - w * 3, 0, 7, 6.5, 32 * low, c(look.skin));
    if (f.kind === 'listener') {
      for (let i = 0; i < 5; i++) put(0, 3 + Math.cos(i * 1.26) * 6 * open, Math.sin(i * 1.26) * 7 * open, 6, 3, 36 * low, pale(look.growth), i * 1.26 + 1.57);
    } else if (f.kind === 'runner') put(0, 6, 0, 4 * open, 2.4 * open, 34 * low, pale(look.growth), 0, 1);
    else { put(0, 0, -3 * open, 4 * open, 5, 34 * low, pale(look.growth)); put(0, -3, 2 * open, 4 * open, 4, 34 * low, pale(look.growth)); }
  }
  private playerShape(cam: { x: number; y: number }) {
    const { g, gfx } = this, p = g.player, now = this.stance(), blink = p.safe > 0 && p.dodge <= 0 && Math.sin(g.time * 50) > 0 ? 1.7 : 1;
    if (!this.me.walk.feet.length) this.me.update(1 / 60, now, 1);
    drawPlayer(gfx, p.x - cam.x, p.y - cam.y, now, this.me, [blink, blink, blink], () => this.growths(cam, now.long));
    if (this.muzzle > 0.02 && now.rifle) place(gfx, 'flash', p.x - cam.x + Math.cos(p.a) * 74, p.y - cam.y + Math.sin(p.a) * 74, p.a, 24, { sx: 0.75 + Math.random() * 0.3, flip: Math.random() < 0.5 });
  }
  /** What the upgrades have grown on the weapon. Plain shapes until the full set of art is drawn. */
  private growths(cam: { x: number; y: number }, long: number) {
    const { g, me } = this, p = g.player, w = g.arsenal, tints = w.tints(g.weapon), rifle = g.weapon === 'rifle';
    // Everything here is measured along the weapon: from the middle of the rifle, or from the hand on the hatchet.
    const at = rifle ? me.gun : me.hand, a = p.a + me.whirl, x = p.x + (Math.cos(a) * at.x - Math.sin(a) * at.y) * SIZE, y = p.y + (Math.sin(a) * at.x + Math.cos(a) * at.y) * SIZE;
    const put = this.parts(cam, x, y, a + (rifle ? me.gun.turn : me.axe.x));
    const grow = (from: number, to: number, side: number) => tints.forEach((t, i) => put(0, from + (to - from) * ((i * 0.618) % 1), (i % 2 ? 1 : -1) * side, 2.6, 2.1, 30, t, i, 0.6));
    if (rifle) {
      const n = w.gun.pellets, lung = w.gun.form === 'lung', lamp = w.gun.form === 'lamp';
      if (n > 1 || lung || lamp) for (let i = 0; i < n; i++) put(1, 13, (i - (n - 1) / 2) * 3.2, 12, lung ? 2.6 : 1.3, 28, lamp ? [0.75, 0.55, 0.25] : [0.3, 0.3, 0.32], (i - (n - 1) / 2) * 0.05, 0.8);
      if (lung) put(0, -3, 0, 8 + Math.sin(g.time * 3) * 1.2, 6 + Math.sin(g.time * 3), 29, [0.45, 0.4, 0.24], 0, 0.6);
      if (lamp) put(0, 25, 0, 3.5, 3.5, 30, [1.6, 1.2, 0.6]);
      for (let i = 0; i < w.gun.teeth; i++) { put(0, 6 + i * 4, i % 2 ? -6 : 6, 4, 3, 30, [0.5, 0.1, 0.1], 0, 1); put(1, 9 + i * 4, i % 2 ? -6 : 6, 1.4, 2.4, 31, [0.8, 0.76, 0.62]); }
      grow(-14, 16, 3);
    } else {
      const head = (24 + long) * SIZE;
      if (w.blade.form === 'saw') {
        put(1, head, 0, 11, 3.4, 30, [0.55, 0.56, 0.58], 0, 1);
        for (let i = 0; i < 7; i++) put(1, head - 11 + ((i * 3.2 + g.time * (w.sawing > 0 ? 90 : 0)) % 22), 3.8, 1, 1.4, 31, [0.8, 0.8, 0.82], 0, 1);
      } else {
        if (w.harvest > 0) put(0, head, 0, 4, 6, 30, [0.8, 0.12, 0.1], 0, 1);
        if (w.blade.echo) put(1, head - 7, 0, 2.5, 5, 30, [0.5, 0.52, 0.55], 0, 1);
      }
      grow(4, head - 4, 2.5);
    }
  }
}
