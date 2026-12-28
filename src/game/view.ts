import { BLADE_HOLDS, GUN_HOLDS } from './holds';
import { Camera } from '../core/camera';
import { MAX_LIGHTS, type Light, type Renderer } from '../core/renderer';
import type { Sound } from '../core/audio';
import { clamp, TAU, angleTo } from '../core/math';
import type { Corpse, Event, Foe, Game } from './game';
import { INFECTED } from './infected';
import { drawCrest } from './bossview';
import { LOOKS, type Rig } from './looks';
import { Effects } from './effects';
import { Scenery } from './scenery';
import { gloom } from './lofts';
import { CLIMB } from './tunnels';
import { HULL, beam } from '../map/deck';
import { along, onFlight } from '../map/lofts';
import { blockDistance, loftAt, type Block, type Deck, type Loft, type Pt } from '../map/world';
import { place, print, type Art, type Look, type Tint } from './art';
import { DEAD, PlayerRig, SIZE, drawPlayer, type Doing, type Lay, type PlayerState } from './figures';
import type { Canvas } from './parts';

type Rgb = readonly [number, number, number];
interface Gib { x: number; y: number; vx: number; vy: number; a: number; spin: number; life: number; hw: number; hh: number; c: Rgb; /** Splinters and stone, which leave no blood. */ dry?: boolean; art?: Art; size?: number }
interface Drop { x: number; y: number; hw: number; hh: number; a: number; c: Rgb; box?: boolean; art?: Art; size?: number; dark?: number }
/** Something left lying where it fell. */
type Remains = { x: number; y: number; body: Corpse; age: number; /** Which way it is sliding over the side of a deck, and how fast. */ slide?: { a: number; v: number } } | { x: number; y: number; art: Art; a: number; size: number }

const BLOOD: Rgb = [0.15, 0.012, 0.012];
const FLESH: Rgb = [0.36, 0.05, 0.05];
/** Boards laid across a gap in the road. */
const plank = (drops: Drop[], x: number, y: number, a: number) => { drops.push({ x, y, hw: 5.6, hh: 28, a, c: [0.24, 0.18, 0.12], box: true }); };
const rand = (a: number, b: number) => a + Math.random() * (b - a);

/** Most bodies and pieces kept as solid things. Older ones, out of sight first, are flattened into the ground. */
const KEEP = 90;
/** Most bodies left lying on a moving deck. */
const CROWDED = 14;
/** How far in front of the player's middle the flashlight sits: against the chest, so the beam leaves the body itself. */
const LAMP = 9;
const GORE: readonly Art[] = ['chunk0', 'chunk1', 'chunk2'];

/** How thick the air hangs underground, where fog never reaches. */
const BURIED = 0.35;
/** How far down the road the view looks while driving out. */
const AHEAD = 110;

/** Turns the game's state and events into pictures and sound. */
export class View {
  readonly camera = new Camera();
  /** Where the player last stood before climbing into the truck. */
  private door = { x: 0, y: 0 };
  /** Where the deck he rides on lay a step ago. */
  private berth?: { dx: number; dy: number };
  /** Brief freeze on heavy hits, in seconds. */
  freeze = 0;
  /** Keeps a grinding saw from stacking dozens of the same sound. */
  private sprayQuiet = 0;
  /** Tones down flashes. */
  soft = false;
  /** Seconds the picture has drifted on by itself behind a menu, while the run stood still. */
  drift = 0;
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
  private rigs = new WeakMap<Foe, Rig>();
  private me = new PlayerRig();
  /** A freeze that waits until the blade is seen to land. */
  private bite = 0;
  /** Seconds since the last shot, for recoil and the lever. */
  private sinceShot = 9;
  /** Spores breathed out by an infected about to attack. */
  private puffs: { x: number; y: number; vx: number; vy: number; life: number; size: number }[] = [];
  private muzzle = 0;
  private scenery: Scenery;
  private effects: Effects;
  /** How thick the fog is around the player, easing from place to place. */
  private fog = 1;
  /** From 0 to 1, how far a fog round has closed in. */
  private murk = 0;
  private hush = 0;
  /** The upper floor being shown, and from 0 to 1 how much of it. */
  private storey?: { loft: Loft; k: number };

  constructor(private g: Game, private gfx: Renderer, private sound: Sound) {
    this.camera.snap(g.player.x, g.player.y);
    this.show();
    this.scenery = new Scenery(g.arena.map);
    this.effects = new Effects(g, (art, x, y, a, size, dark) => this.drops.push({ x, y, hw: 0, hh: 0, a, c: BLOOD, art, size, dark }));
  }

  /** Puts this run's ground on screen. Only one map is loaded at a time. */
  show() {
    const { map } = this.g.arena;
    this.gfx.setGround({ w: map.w, h: map.h, paint: map.paint, land: map.terrain, deep: map.below?.y, stormy: map.weather === 'storm', art: map.art ?? 'camp', flow: map.over?.deck ? -map.over.deck.way : 1 });
  }

  react(events: Event[]) {
    const { g, sound, camera } = this, p = g.player;
    const pan = (x: number) => Math.max(-1, Math.min(1, (x - p.x) / 300));
    const dist = (e: { x: number; y: number }) => Math.hypot(e.x - p.x, e.y - p.y);
    for (const e of events) { for (const q of g.parts) q.react?.(e); if (e.t === 'trophy' && e.what === 'boot') this.me.stamp(angleTo(g.player.a, e.a)); }
    for (const e of events) this.effects.react(e);
    for (const e of events) switch (e.t) {
      case 'shot':
        // A nail gun gives off no light.
        if (g.arsenal.kit.gun !== 'nailGun') this.muzzle = 0.07;
        this.sinceShot = 0;
        this.me.shot(e.kick);
        camera.kick(e.a + Math.PI, Math.min(8, 4 + e.kick));
        if (g.arsenal.kit.gun === 'nailGun') sound.nail(e.kick); else sound.shot(e.kick);
        break;
      case 'fx':
        if (e.name === 'ignite') sound.ignite(pan(e.x));
        else if (e.name === 'shatter') {
          sound.shatter(pan(e.x));
          for (let i = 0; i < 5; i++) this.throw(e.x, e.y, rand(0, TAU), rand(2, 5), rand(1, 1.8), [0.62, 0.57, 0.46]);
        } else if (e.name === 'spray') {
          const a = e.a ?? 0;
          if (!g.calm) this.spray(e.x, e.y, a, 3);
          if (this.sprayQuiet <= 0) { this.sprayQuiet = 0.12; sound.play('spray'); }
        } else sound.play(e.name);
        if (e.name === 'tear') camera.kick(p.a, 3);
        break;
      case 'empty': sound.click(); break;
      case 'swap': sound.swap(); break;
      case 'dodge': sound.whoosh(); break;
      case 'raise': this.me.raise(); sound.heave(e.time); break;
      case 'fumble': this.me.fumble(); break;
      case 'swing':
        sound.swing(e.hit, g.arsenal.bladeGear.wind > 0);
        this.me.strike(g.arsenal.cool);
        if (e.hit) camera.kick(p.a, 2);
        break;
      case 'wound': this.spray(e.x, e.y, e.a, e.heavy ? 14 : 8); break;
      case 'sever': {
        const part = LOOKS[e.kind].part(e.limb);
        if (!part) break;
        this.spray(e.x, e.y, e.a, 12);
        this.fling(e.x, e.y, e.a, part.art, part.size);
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
      case 'voice': case 'rise': LOOKS[e.kind].voice?.(sound, pan(e.x), dist(e)); break;
      case 'lunge': sound.snap(pan(e.x)); break;
      case 'strike': if (!e.hit) sound.miss(pan(e.x)); break;
      case 'windup': LOOKS[e.kind].coil?.(sound, pan(e.x), INFECTED[e.kind].windup); break;
      case 'haul':
        if (e.what === 'crash' || e.what === 'torn' || e.what === 'fall') { camera.kick(e.a, 6); this.freeze = e.what === 'crash' ? 0 : 0.07; }
        else if (e.what === 'miss' && e.move === 'maul') camera.kick(e.a, 3);
        if (e.what === 'torn' || e.what === 'fall') {
          this.spray(e.x, e.y, e.a, 26);
          for (let i = 0; i < 9; i++) this.fling(e.x, e.y, e.a, GORE[i % 3], rand(0.6, 1.5));
        }
        break;
      case 'diver':
        if (e.what === 'cut' || e.what === 'fall') { camera.kick(e.a, 6); this.freeze = 0.07; this.spray(e.x, e.y, e.a, 20); for (let i = 0; i < 7; i++) this.fling(e.x, e.y, e.a, GORE[i % 3], rand(0.5, 1.3)); }
        else if (e.what === 'miss' && e.move === 'boot') camera.kick(e.a, 4);
        break;
      case 'burst':
        camera.kick(Math.atan2(p.y - e.y, p.x - e.x), Math.max(0, 9 - dist(e) / 45));
        if (dist(e) < 260) this.freeze = Math.max(this.freeze, 0.05);
        for (let a = 0; a < TAU; a += 0.35) this.spray(e.x, e.y, a, 6);
        // Long splashes thrown outward from where it lay, over one wide pool.
        for (let i = 0; i < 7; i++) { const a = i * 0.9 + rand(-0.25, 0.25), d = rand(30, 44); this.drops.push({ x: e.x + Math.cos(a) * d, y: e.y + Math.sin(a) * d, hw: 0, hh: 0, a, c: BLOOD, art: i % 2 ? 'burst0' : 'burst1', size: rand(0.8, 1.25) }); }
        this.drops.push({ x: e.x, y: e.y, hw: 0, hh: 0, a: rand(0, TAU), c: BLOOD, art: 'pool0', size: 1.5 });
        for (let i = 0; i < 20; i++) { this.fling(e.x, e.y, i * 0.32, GORE[i % 3], rand(0.45, 1.5)); const b = this.gibs[this.gibs.length - 1], hard = rand(1, 1.7); b.vx *= hard; b.vy *= hard; }
        break;
      case 'death': sound.voice('listener', 0, 0); break;
      case 'floor': camera.snap(p.x, p.y); this.fog = BURIED; break;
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
    const own = LOOKS[k.foe.kind].lay?.(k);
    if (own) return own;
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
    if (this.g.aboard) {
      // On the way out it glides from the door to the truck, then stays with it, looking a little ahead down the road.
      this.camera.roam = Math.min(1, this.camera.roam + dt / 2.2);
      const k = this.camera.roam ** 2 * (3 - 2 * this.camera.roam), { x, y } = this.door;
      this.camera.update(dt, x + (p.x + Math.cos(p.a) * AHEAD - x) * k, y + (p.y + Math.sin(p.a) * AHEAD - y) * k, p.a, false);
    } else {
      const at = this.g.focus, deck = this.g.deck;
      this.door = { x: p.x, y: p.y };
      // The deck carries the picture along by exactly as much as it moves, so on screen it is the river that goes by.
      if (deck && this.berth) this.camera.shift(this.berth.dx - deck.dx, this.berth.dy - deck.dy);
      this.berth = deck && { dx: deck.dx, dy: deck.dy };
      this.camera.adrift = deck ? 1 : 0;
      this.camera.slack = this.g.slack;
      this.camera.update(dt, at.x, at.y, p.a, aiming && !deck);
    }
    this.pain = Math.max(0, this.pain - dt * 1.4);
    this.muzzle = Math.max(0, this.muzzle - dt);
    this.sinceShot += dt;
    if (this.bite > 0 && (this.bite -= dt) <= 0) this.freeze = 0.05;
    this.me.update(dt, this.stance(), (this.sinceShot - 0.17) / 0.33);
    for (const f of this.g.foes) if (!f.prop) LOOKS[f.kind].move(this.rig(f), dt, f, this.doing(f), this.g);
    for (const b of this.gibs) {
      b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.spin * dt;
      b.vx *= 1 - 3 * dt; b.vy *= 1 - 3 * dt;
      if (!b.dry && Math.random() < dt * 24) this.drops.push({ x: b.x, y: b.y, hw: rand(1, 2.4), hh: 1.2, a: b.a, c: BLOOD });
      // Once settled it becomes part of the ground, so gore can pile up all run at no cost.
      if ((b.life -= dt) <= 0 && b.art) {
        this.drops.push({ x: b.x, y: b.y, hw: 0, hh: 0, a: b.a, c: BLOOD, art: 'pool0', size: rand(0.12, 0.26) });
        this.remains.push(this.drop({ x: b.x, y: b.y, art: b.art, a: b.a, size: b.size ?? 1 }));
      } else if (b.life <= 0) this.drops.push(...(b.dry ? [] : [{ x: b.x, y: b.y, hw: b.hw + 2, hh: b.hh + 2, a: b.a, c: [0.2, 0.02, 0.02] as const }]), { ...b });
    }
    this.gibs = this.gibs.filter((b) => b.life > 0);
    for (const f of this.g.foes) if (f.bleed > 0 && !f.prop && Math.random() < dt * 5) this.drops.push({ x: f.x + rand(-7, 7), y: f.y + rand(-7, 7), hw: rand(1, 2.6), hh: rand(1, 2), a: rand(0, TAU), c: BLOOD });
    for (const f of this.g.foes) if (f.windup > 0 && Math.random() < dt * 34 * Math.min(1, (INFECTED[f.kind].radius / 11) ** 2)) {
      const a = rand(0, TAU), v = rand(10, 34);
      this.puffs.push({ x: f.x + Math.cos(a) * 6, y: f.y + Math.sin(a) * 6, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, size: rand(1, 2.2) });
    }
    this.climb(dt);
    const g = this.g, foot = g.ground(p), here = g.arena.map.places.find((q) => Math.hypot(q.x - foot.x, q.y - foot.y) < Math.min(q.rx, q.ry) + 60);
    this.fog += ((g.below ? BURIED : here?.fog ?? 1.1) - this.fog) * Math.min(1, dt * 0.7);
    const close = Number(g.thick) - this.murk;
    this.murk += Math.sign(close) * Math.min(Math.abs(close), dt / 9);
    // Branches crack when something pushes through the woods nearby.
    if ((this.hush -= dt) <= 0) {
      this.hush = rand(0.18, 0.5);
      const f = g.foes[Math.floor(Math.random() * g.foes.length)], pan = (x: number) => Math.max(-1, Math.min(1, (x - p.x) / 300));
      if (f && Math.hypot(f.vx, f.vy) > 15 && g.arena.field('walk', f.x, f.y) < 0) this.sound.rustle(pan(f.x), Math.hypot(f.x - p.x, f.y - p.y));
      if (Math.hypot(p.vx, p.vy) > 40 && g.arena.field('wet', p.x, p.y) > 0.15) this.sound.wade();
      for (const d of this.g.arena.map.decor) if (d.kind === 'saw') this.sound.blade(pan(d.x), Math.hypot(d.x - p.x, d.y - p.y));
    }
    for (const q of g.parts) q.sounds?.(this.sound, dt);
    this.sprayQuiet = Math.max(0, this.sprayQuiet - dt);
    this.effects.update(dt, this.head());
    for (const q of this.puffs) { q.x += q.vx * dt; q.y += q.vy * dt; q.life -= dt * 1.3; }
    this.puffs = this.puffs.filter((q) => q.life > 0);
    for (const k of this.g.corpses) this.fell.set(k, (this.fell.get(k) ?? 0) + dt);
    // Bodies that can no longer rise are the view's to keep.
    const spent = this.g.corpses.filter((k) => !k.whole || k.rise <= 0);
    if (spent.length) {
      for (const k of spent) this.remains.push({ x: k.x, y: k.y, body: k, age: this.fell.get(k) ?? 0 });
      this.g.corpses = this.g.corpses.filter((k) => k.whole && k.rise > 0);
    }
    for (const k of this.g.corpses) this.risen.set(k.foe.trait, this.lay(k));
    for (const q of this.remains) if ('body' in q) q.age += dt;
    if (g.deck) this.roll(dt);
    while (this.remains.length > KEEP) {
      const far = this.remains.findIndex((q) => !this.g.seen(q)), [q] = this.remains.splice(Math.max(0, far), 1);
      if ('body' in q) this.settle(q.body); else this.drops.push({ x: q.x, y: q.y, hw: 0, hh: 0, a: q.a, c: BLOOD, art: q.art, size: q.size, dark: 0.8 });
    }
  }
  /** An upper floor fades in on the way up its stairs and is all there by the top. */
  private climb(dt: number) {
    const { g } = this, { over } = g.arena.map, p = g.player;
    if (!over) return;
    const on = g.loft, s = on ? undefined : over.stairs.find((q) => onFlight(along(q, p.x, p.y))), loft = on ?? (s && over.floors[s.loft]);
    const want = on ? 1 : s ? clamp((along(s, p.x, p.y).u + 40) / 42, 0, 1) : 0, k = Math.max(want, on ? 1 : (this.storey?.k ?? 0) - dt * 2.5);
    this.storey = k > 0 && (loft ?? this.storey) ? { loft: loft ?? this.storey!.loft, k } : undefined;
  }
  /** A small deck would soon be deep in the dead, so as it rolls the oldest slide over the side. Each leaves its blood behind. */
  private roll(dt: number) {
    const { g } = this, deck = g.deck!;
    const lying = this.remains.filter((q) => q.y > deck.y && 'body' in q) as Extract<Remains, { body: Corpse }>[];
    let over = lying.filter((q) => !q.slide).length - CROWDED;
    for (const q of lying) {
      if (!q.slide && over-- > 0 && lying.filter((o) => o.slide).length < 2) {
        const a = this.overboard(q, deck);
        // Wedged in where nothing gets past, so the next oldest goes instead.
        if (a === undefined) { over++; continue; }
        q.slide = { a, v: 4 };
        this.drops.push({ x: q.x, y: q.y, hw: 0, hh: 0, a: q.body.foe.trait * 6, c: BLOOD, art: 'pool1', size: LOOKS[q.body.foe.kind].pool * 0.9 });
      }
      if (!q.slide) continue;
      q.age = 0;
      q.slide.v += 80 * dt;
      q.x = q.body.x += Math.cos(q.slide.a) * q.slide.v * dt;
      q.y = q.body.y += Math.sin(q.slide.a) * q.slide.v * dt;
      if (Math.abs(q.y - deck.cy) < beam((q.x - deck.cx) * deck.way) + 16 && Math.abs(q.x - deck.cx) < HULL.long + 16) continue;
      q.slide = undefined;
      this.drop(q);
      q.body.x = q.x; q.body.y = q.y;
      this.sound.burst('lowpass', 1000, 0.3, 0.5, Math.max(-1, Math.min(1, (q.x - g.ground(g.player).x) / 300)), 220);
    }
  }
  /** The way a body slides to go over the nearer side, slanting past whatever stands in between. */
  private overboard(q: Pt, deck: Deck) {
    const near = q.y < deck.cy ? -1 : 1, blocks = this.g.arena.blocks.filter((b) => b.y > deck.y);
    for (const room of [18, 8]) for (const side of [near, -near]) for (const tilt of [0, 0.35, -0.35, 0.7, -0.7, 1, -1]) {
      const a = side * Math.PI / 2 + tilt, c = Math.cos(a), s = Math.sin(a);
      // Whatever it lies against already doesn't hold it, as long as it slides away from it.
      const clear = (b: Block) => { for (let d = 12, last = blockDistance(b, q.x, q.y); d < HULL.wide * 2.2; d += 12) { const now = blockDistance(b, q.x + c * d, q.y + s * d); if (now < room && now < last) return false; last = now; } return true; };
      if (blocks.every(clear)) return a;
    }
    return undefined;
  }
  /** What goes over the edge of an upper floor lands in the yard. */
  private drop<T extends Pt>(q: T) {
    const { map } = this.g.arena, l = loftAt(map, q);
    if (l && this.g.arena.field('walk', q.x, q.y) < -4) { q.x -= l.dx; q.y -= l.dy; }
    return q;
  }
  private settle(k: Corpse) {
    this.drops.push({ x: k.x, y: k.y, hw: 0, hh: 0, a: k.foe.trait * 6, c: BLOOD, art: 'pool1', size: LOOKS[k.foe.kind].pool });
    this.pressed.push(k);
  }

  draw() {
    const { g, gfx } = this, p = g.player, time = g.time + this.drift;
    for (const d of this.drops.splice(0).map((q) => this.drop(q))) if (d.art) print(gfx, d.art, d.x, d.y, d.a, d.size, d.dark); else gfx.stamp(d.x, d.y, d.hw, d.hh, d.a, d.c[0], d.c[1], d.c[2], d.box ? 1 : 0);
    for (const k of this.pressed.splice(0)) gfx.onGround(() => this.resting(k.x, k.y, k, 99, [0.55, 0.55, 0.55]));
    const yard = this.camera.corner(gfx.width, gfx.height, g.arena.w, g.floor.h, g.floor.y), up = this.storey, lights: Light[] = [];
    const high = up && { x: yard.x + up.loft.dx, y: yard.y + up.loft.dy }, cam = high && g.loft ? high : yard, canvas: Canvas = { gfx, cam, yard, time, lights, soft: this.soft };
    gfx.begin();
    gfx.tide = g.arena.tide;
    this.scenery.floor(gfx, yard);
    gfx.marks();
    this.standing({ ...canvas, cam: yard });
    // Rings spread from anyone wading, stronger the faster they go, so shallow water reads as something to walk through.
    gfx.wades = [p, ...g.foes].filter((q) => Math.abs(q.x - yard.x - gfx.width / 2) < gfx.width / 2 + 60 && Math.abs(q.y - yard.y - gfx.height / 2) < gfx.height / 2 + 60 && g.arena.field('wet', q.x, q.y) > 0.15)
      .map((q) => [q.x, q.y, 0.35 + 0.65 * Math.min(1, Math.hypot(q.vx, q.vy) / 60)]);
    if (up && high) {
      this.scenery.draw(gfx, yard, time, true);
      gfx.storeyFrom(high.x, high.y, up.k, up.loft === g.arena.map.over?.deck ? g.arena.map.over.deck.dark : undefined);
      this.scenery.floor(gfx, high, true);
      gfx.marks();
      this.standing({ ...canvas, cam: high });
      // While he is still under it, it fades in and out around him.
      if (cam === yard) { this.scenery.draw(gfx, high, time, true); gfx.level(); }
    }
    for (const b of this.gibs) if (b.art) place(gfx, b.art, b.x - cam.x, b.y - cam.y, b.a, 14 + b.life * 30, { sx: b.size }); else gfx.shape(0, b.x - cam.x, b.y - cam.y, b.hw, b.hh, b.a, 14 + b.life * 30, b.c[0], b.c[1], b.c[2], 0.6);
    if (!g.aboard && (!g.over || g.escaped)) this.playerShape(canvas);
    this.effects.solids(gfx, cam);
    if (!up || cam === high) this.scenery.draw(gfx, cam, time, true);
    for (const q of g.parts) q.above?.(canvas);
    const at = (d: number) => ({ x: p.x - cam.x + Math.cos(p.a) * d, y: p.y - cam.y + Math.sin(p.a) * d });
    // Brightest at the instant of the shot, and gone before the eye settles.
    if (this.muzzle > 0) { const k = (0.35 + 0.65 * this.muzzle / 0.07) * (this.soft ? 0.4 : 1); lights.push({ ...at(58), radius: 300, r: 3 * k, g: 2.1 * k, b: 1.1 * k, clear: 34 }); }
    // Foxfire: the opened growth glows faintly, so an attack from outside the flashlight can still be seen coming.
    for (const f of g.foes) {
      const w = this.coil(f);
      if (w > 0 && lights.length < MAX_LIGHTS) lights.push({ x: f.x - cam.x, y: f.y - cam.y, radius: 34 + 16 * w, r: 0.2 * w, g: 0.32 * w, b: 0.23 * w });
    }
    // A lamp burns at each station, so they can be found in the fog.
    for (const q of g.arena.stations) {
      // The still has a fire of its own, or none.
      if (q.id === 'still') continue;
      const from = g.deck ? yard : cam, x = q.x - from.x, y = q.y - from.y;
      if (x > -80 && y > -80 && x < gfx.width + 80 && y < gfx.height + 80) lights.push({ x, y, radius: 95, r: 0.75, g: 0.5, b: 0.24 });
    }
    // Lamps belonging to the map. Some flicker, and some turn.
    g.arena.map.lamps.forEach((q, i) => {
      // From upstairs, a lamp down in the yard lights only the yard.
      const under = cam !== yard && q.y < g.arena.map.over!.y;
      if (under && !g.deck && g.arena.field('walk', q.x + up!.loft.dx, q.y + up!.loft.dy) > -q.radius * 0.6) return;
      const f = 0.86 + 0.09 * Math.sin(time * 7 + i * 3) + 0.05 * Math.sin(time * 23 + i), turn = time * 0.35 + i;
      const from = under ? yard : cam, x = q.x - from.x + Math.cos(turn) * (q.sweep ?? 0), y = q.y - from.y + Math.sin(turn) * (q.sweep ?? 0);
      if (lights.length < MAX_LIGHTS && x > -q.radius && y > -q.radius && x < gfx.width + q.radius && y < gfx.height + q.radius) lights.push({ x, y, radius: q.radius, r: q.r * f, g: q.g * f, b: q.b * f, clear: 19 });
    });
    for (const q of this.puffs) gfx.shape(0, q.x - cam.x, q.y - cam.y, q.size * q.life, q.size * q.life, 0, 40, 0.62, 0.72, 0.55);
    this.arms(cam, lights);
    gfx.draw(yard.x, yard.y, time, { ...at(g.aboard ? 26 : LAMP), angle: p.a, on: g.lit || g.aboard }, lights, this.fog, g.below ? 0 : this.murk * this.murk * (3 - 2 * this.murk), g.below ? 0.42 : 1);
  }

  /** Whatever stands or lies on one floor, all but the player. */
  private standing(canvas: Canvas) {
    const { g, gfx } = this, { cam, time } = canvas;
    this.scenery.draw(gfx, cam, time, false);
    for (const q of g.parts) q.below?.(canvas);
    this.effects.ground(gfx, cam);
    for (const q of g.arena.stations) if (q.id !== 'still') this.station(q.id, q.x - cam.x, q.y - cam.y, q.a ?? 0);
    // Blood spreads from under the dead, then everything they lost, then the bodies themselves.
    for (const q of this.remains) if ('body' in q) this.bleed(cam, q.body, q.age);
    for (const k of g.corpses) this.bleed(cam, k, this.fell.get(k) ?? 0);
    for (const q of this.remains) if ('art' in q) place(gfx, q.art, q.x - cam.x, q.y - cam.y, q.a, 0.5, { sx: q.size });
    for (const q of this.remains) if ('body' in q) this.fallen(cam, q.body, q.age, 0);
    for (const k of g.corpses) this.fallen(cam, k, this.fell.get(k) ?? 0, k.rise < 1.4 ? 1 : 0);
    for (const f of g.foes) this.foe(cam, f);
  }
  /** Everything the weapons have put into the world. */
  private arms(cam: { x: number; y: number }, lights: Light[]) {
    const { g, gfx } = this;
    const glow = (x: number, y: number, radius: number, r: number, gr: number, b: number) => { if (lights.length < MAX_LIGHTS) lights.push({ x: x - cam.x, y: y - cam.y, radius, r, g: gr, b }); };
    for (const b of g.bandages) {
      place(gfx, 'bandage', b.x - cam.x, b.y - cam.y, 0.3 + b.x, 1, { sx: 1.05, tint: [1.2, 1.2, 1.2] });
      glow(b.x, b.y, 38, 0.3, 0.27, 0.18);
    }
    this.effects.draw(gfx.air, cam, lights, MAX_LIGHTS, this.me.trail);
  }
  private station(kind: string, x: number, y: number, a: number) {
    place(this.gfx, kind === 'bench' ? 'workbench' : kind === 'grindstone' ? 'grindstone' : 'aidbox', x, y, a, 0, { sx: kind === 'aid' ? 1.15 : 1.26 });
  }
  /** 0 to 1 as an attack gets closer. The body tells it: it coils back, shudders, and the growth splits open. */
  private coil(f: Foe) { return f.boss ? f.boss.coil : f.lunge > 0 ? 1 : f.windup > 0 ? 1 - f.windup / (f.elite?.act === 'crouch' ? f.elite.long : INFECTED[f.kind].windup) : 0; }
  /** Darkens under a body until the ground around it is soaked. */
  private bleed(cam: { x: number; y: number }, k: Corpse, age: number) {
    const size = LOOKS[k.foe.kind].pool * (1 - Math.exp(-age * 0.9)) + 0.12;
    place(this.gfx, k.foe.trait > 0.5 ? 'pool0' : 'pool1', k.x - cam.x + Math.cos(this.lay(k).a) * 8, k.y - cam.y + Math.sin(this.lay(k).a) * 8, k.foe.trait * 6, 0, { sx: size });
  }
  private fallen(cam: { x: number; y: number }, k: Corpse, age: number, stir: number) {
    this.resting(k.x - cam.x + stir * Math.sin(this.g.time * 40) * 0.9, k.y - cam.y, k, age, DEAD);
  }
  private resting(x: number, y: number, k: Corpse, age: number, tint: Tint) { LOOKS[k.foe.kind].dead(this.gfx, x, y, k, this.rigs.get(k.foe), this.lay(k), age, tint); }
  private lay(k: Corpse): Lay {
    let lay = this.lays.get(k);
    if (!lay) this.lays.set(k, lay = this.falls(k, k.a + Math.PI, false));
    return lay;
  }
  private rig(f: Foe) {
    let rig = this.rigs.get(f);
    if (!rig) this.rigs.set(f, rig = LOOKS[f.kind].rig(f));
    return rig;
  }
  private doing(f: Foe): Doing { return { coil: f.lunge > 0 ? 0 : this.coil(f), leap: f.lunge > 0 || f.swipe > 0, reel: this.waking(f) ? 0 : Math.min(1, f.stagger / 0.16), call: f.elite?.calling ?? 0 }; }
  /** 1 to 0 as someone gets up off the ground. */
  private waking(f: Foe) { return f.risen && f.stagger > 0 && this.risen.has(f.trait) ? f.stagger / 0.7 : 0; }
  private stance(): PlayerState {
    const { player: p, arsenal: w, weapon } = this.g;
    return { x: p.x, y: p.y, a: p.a, vx: p.vx, vy: p.vy, rifle: weapon === 'rifle', rushing: p.rush > 0, turning: w.spinning > 0 ? w.spinning / 0.24 : 0, long: w.blade.reach * 0.7, kit: w.kit, load: this.g.load, shod: w.blade.boots > 0, roll: p.dodge > 0 ? 1 - p.dodge / 0.2 : 0 };
  }
  private foe(cam: { x: number; y: number }, f: Foe) {
    // Whoever set it up draws it. Only what the weapons left standing in it is drawn here.
    if (f.prop) { this.quills(f, f.x - cam.x, f.y - cam.y, 8); return; }
    // Someone climbing out of a hatch comes up out of the dark.
    const out = f.climb === undefined ? gloom(this.g.arena.map, f) : 1 - f.climb / CLIMB;
    if (out < 0) return;
    // Rot yellows whatever it has touched.
    const rot = f.rot > 0 ? 0.6 : 0, tint = [1 + rot * 0.1, 1 + rot * 0.15, 1 - rot * 0.7].map((v, i) => v * out * DEAD[i] * (f.flash > 0 ? this.soft ? 1.25 : 1.7 : 1)) as unknown as Tint, rig = this.rig(f), x = f.x - cam.x, y = f.y - cam.y, wake = this.waking(f);
    const look = LOOKS[f.kind], lay = this.risen.get(f.trait);
    if (!rig.walk.feet.length) look.move(rig, 1 / 60, f, this.doing(f), this.g);
    look.draw(this.gfx, x, y, f, rig, tint, lay && { left: wake, lay });
    if (f.elite) drawCrest(this.gfx, x, y, f, this.g.time, tint);
    this.quills(f, x, y, look.hide);
  }
  /** Barbs left standing in a body. */
  private quills(f: Foe, x: number, y: number, r: number) {
    // A nail right through, which it hangs on until it tears free.
    if (this.g.arsenal.pinned.has(f)) for (const o of [0.4, 2.9]) place(this.gfx, 'nail', x + Math.cos(f.a + o + f.trait) * r * 0.7, y + Math.sin(f.a + o + f.trait) * r * 0.7, f.a + o * 2 + f.trait * 6, 36, { sx: 0.85, tint: [1.25, 1.25, 1.2] });
    for (let i = 0; i < Math.min(5, f.barbs); i++) { const a = i * 2.2 + f.trait * 6; place(this.gfx, 'quill', x + Math.cos(f.a + a) * r, y + Math.sin(f.a + a) * r, f.a + a, 34, { sx: 0.8 }); }
  }
  private playerShape(canvas: Canvas) {
    const { g, gfx } = this, { cam } = canvas, p = g.player, now = this.stance(), blink = p.safe > 0 && p.dodge <= 0 && Math.sin(g.time * 50) > 0 ? this.soft ? 1.25 : 1.7 : 1;
    if (!this.me.walk.feet.length) this.me.update(1 / 60, now, 1);
    drawPlayer(gfx, p.x - cam.x, p.y - cam.y, now, this.me, [blink, blink, blink], (body) => { this.growths(cam, now.long); for (const q of g.parts) q.worn?.(canvas, body); });
  }
  /** Where the hatchet's head is in the world. */
  private head() {
    const { me } = this, p = this.g.player, a = p.a + me.whirl, turn = a + me.axe.x, far = (BLADE_HOLDS[this.g.arsenal.kit.blade].head - 1 + this.g.arsenal.blade.reach * 0.7) * SIZE;
    return { x: p.x + (Math.cos(a) * me.hand.x - Math.sin(a) * me.hand.y) * SIZE + Math.cos(turn) * far, y: p.y + (Math.sin(a) * me.hand.x + Math.cos(a) * me.hand.y) * SIZE + Math.sin(turn) * far };
  }
  /** What the upgrades have grown on the weapon. */
  private growths(cam: { x: number; y: number }, long: number) {
    if (this.me.slung > 0) return;
    const { g, me } = this, p = g.player, w = g.arsenal, tints = w.tints(g.weapon), hold = GUN_HOLDS[w.kit.gun], axe = BLADE_HOLDS[w.kit.blade], rifle = g.weapon === 'rifle';
    // Everything here is measured along the weapon: from the middle of the rifle, or from the hand on the hatchet.
    const at = rifle ? me.gun : me.hand, a = p.a + me.whirl, x = p.x + (Math.cos(a) * at.x - Math.sin(a) * at.y) * SIZE, y = p.y + (Math.sin(a) * at.x + Math.cos(a) * at.y) * SIZE;
    const turn = a + (rifle ? me.gun.turn : me.axe.x), c = Math.cos(turn), s = Math.sin(turn);
    const put = (art: Art, fx: number, fy: number, z: number, look: Look = {}) => place(this.gfx, art, x - cam.x + c * fx - s * fy, y - cam.y + s * fx + c * fy, turn + (look.rot ?? 0), z, look);
    // Every upgrade leaves its own swelling on the weapon, in its own colour.
    const grow = (from: number, to: number, side: number) => tints.forEach((t, i) => put((['bud0', 'bud1', 'bud2'] as const)[i % 3], from + (to - from) * ((i * 0.618) % 1), (i % 2 ? 1 : -1) * side, 27, { rot: i * 1.7, sx: 0.72 + 0.06 * Math.sin(g.time * 2.4 + i * 2), tint: [t[0] * 1.15, t[1] * 1.15, t[2] * 1.15] }));
    if (rifle) {
      const n = w.gun.pellets, lung = w.gun.form === 'lung', lamp = w.gun.form === 'lamp';
      if (n > 1 || lung) for (let i = 0; i < n; i++) put('sidearm', hold.front - 10, (i - (n - 1) / 2) * 3.1, 25, { rot: (i - (n - 1) / 2) * 0.05, sx: 0.85, sy: lung ? 1.3 : 0.9, tint: lung ? [1, 0.75, 0.55] : undefined });
      if (lung) put('lung', -4, 0, 24, { sx: 0.8 + Math.sin(g.time * 3) * 0.08, sy: 0.72 + Math.sin(g.time * 3) * 0.1 });
      if (lamp) put('lens', hold.front, 0, 26, { sx: 0.8 });
      for (let i = 0; i < w.gun.teeth; i++) { const side = i % 2 ? -1 : 1; put('mouth', 5 + i * 5, side * 5.5, 25, { rot: side * 0.35, sx: 0.72, sy: 0.72 + 0.12 * Math.sin(g.time * 5 + i) }); }
      grow(...hold.grow, 3);
    } else {
      const head = (axe.head - 1 + long) * SIZE;
      if (w.harvest > 0) put('veins', head, 0, 28, { sx: 0.8 + 0.08 * Math.sin(g.time * 16), tint: [1.7, 1.9, 0.9] });
      if (w.blade.echo) put('backblade', head, me.edge.x < 0 ? -axe.edge : axe.edge, 26, { sx: 0.8 * axe.edge / 6, flip: me.edge.x > 0 });
      grow(4, head - 4, 2.5);
    }
  }
}
