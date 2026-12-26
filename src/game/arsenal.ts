import { TAU, angleTo, turn } from '../core/math';
import type { Foe, Game, Limb } from './game';
import { INFECTED } from './infected';
import { UPGRADES, compile, type UpgradeId } from './upgrades';

export const RIFLE = { capacity: 8, damage: 2, headDamage: 4, every: 0.62, range: 640, refill: 4, loud: 620 };
export const HATCHET = { damage: 2.5, every: 0.42, reach: 46, arc: 1.05, drag: 0.32 };
/** Time between ticks of anything continuous: the beam, the saw and rot. */
const TICK = 0.1;
/** Seconds of beam one round buys. */
const BURN_PER_ROUND = 0.55;
const MAX_CLOUDS = 14, MAX_WAVES = 12, MAX_AXES = 5, MAX_BURSTS = 6;

export type PathKind = 'bullet' | 'tooth' | 'shard' | 'beam';
/** A line of travel, bends included, as x,y pairs. */
export interface Path { kind: PathKind; pts: number[]; life: number }
export interface Cloud { x: number; y: number; vx: number; vy: number; r: number; life: number; tick: number; zap: number; power: number; met: Set<Foe> }
export interface Wave { x: number; y: number; a: number; life: number; w: number; power: number; met: Set<Foe> }
export interface Axe { x: number; y: number; a: number; spin: number; mode: 'out' | 'back' | 'orbit'; t: number; wait: number; power: number; edge: number; met: Map<Foe, number> }
interface TraceOptions { kind: PathKind; range: number; damage: number; bend?: number; stop?: number; push?: number; body?: boolean }

/** Both weapons and everything they throw. It reads the compiled build only, so any mix of upgrades works. */
export class Arsenal {
  readonly owned: UpgradeId[] = [];
  gun = compile([]).gun;
  blade = compile([]).blade;
  ammo = RIFLE.capacity;
  cool = 0;
  swing = 0;
  swingSide = 1;
  /** Counts whole swings, so patterns such as every third one carry across forms. */
  swings = 0;
  spinning = 0;
  harvest = 0;
  sawing = 0;
  paths: Path[] = [];
  clouds: Cloud[] = [];
  waves: Wave[] = [];
  axes: Axe[] = [];
  private echoes: { t: number; a: number; round: boolean; power: number }[] = [];
  private bursts: { x: number; y: number; depth: number }[] = [];
  private depth = 0;
  private spent = 0;
  private pulse = 0;
  private grind = 0;

  constructor(private g: Game) {}

  add(id: UpgradeId) {
    this.owned.push(id);
    Object.assign(this, compile(this.owned));
  }
  /** The hatchet is out of the hand while thrown. */
  get empty() { return this.axes.some((x) => x.wait <= 0); }

  attack() {
    if (this.g.weapon === 'rifle') this.fire();
    else if (this.blade.form === 'saw') this.saw();
    else if (this.blade.form === 'thrown') this.hurl();
    else this.chop();
  }

  update(dt: number) {
    this.cool = Math.max(0, this.cool - dt);
    this.swing = Math.max(0, this.swing - dt);
    this.spinning = Math.max(0, this.spinning - dt);
    this.harvest = Math.max(0, this.harvest - dt);
    this.sawing = Math.max(0, this.sawing - dt);
    for (const p of this.paths) p.life -= dt;
    this.paths = this.paths.filter((p) => p.life > 0);
    for (const e of this.echoes) if ((e.t -= dt) <= 0) this.cut(e.a, e.round, e.power);
    this.echoes = this.echoes.filter((e) => e.t > 0);
    this.burst();
    this.moveClouds(dt);
    this.moveWaves(dt);
    this.moveAxes(dt);
    this.afflict(dt);
  }

  // --- rifle ---
  private fire() {
    const { g, gun } = this;
    if (this.ammo <= 0) { this.cool = 0.4; g.emit({ t: 'empty' }); return; }
    const p = g.player;
    if (gun.form === 'lamp') {
      this.cool = TICK / gun.rate;
      if ((this.spent += this.cool * gun.rate ** 0.5) >= BURN_PER_ROUND) { this.spent -= BURN_PER_ROUND; this.ammo--; }
      g.makeNoise(RIFLE.loud * 0.6);
      this.fan((a) => {
        const end = this.trace(p.x, p.y, a, { kind: 'beam', range: 330, damage: (0.62 + gun.add * 0.3) * gun.power, push: 14 });
        if (gun.lung && this.pulse % 4 === 0) this.breathe(end.x, end.y, 0, 0, 0.6 * gun.lung);
      });
      if (this.pulse++ % 5 === 0) this.spit();
      g.emit({ t: 'fx', name: 'beam', x: p.x, y: p.y });
      return;
    }
    this.ammo--;
    g.makeNoise(RIFLE.loud);
    if (gun.form === 'lung') {
      this.cool = 0.5 / gun.rate;
      this.fan((a) => this.breathe(p.x + Math.cos(a) * 26, p.y + Math.sin(a) * 26, a, 300 * (1 + 0.12 * gun.pierce), 1));
      g.emit({ t: 'fx', name: 'breath', x: p.x, y: p.y });
    } else {
      this.cool = RIFLE.every / gun.rate;
      this.fan((a, main) => this.trace(p.x, p.y, a, { kind: 'bullet', range: RIFLE.range, damage: (RIFLE.damage + gun.add) * gun.power * (main ? 1 : 0.75) }));
      g.emit({ t: 'shot', a: p.a, kick: gun.kick });
    }
    this.spit();
  }
  /** Runs once per barrel. The first always goes exactly where you aim, and the rest open out on alternate sides. */
  private fan(each: (a: number, main: boolean) => void) {
    const n = this.gun.pellets, gap = this.gun.form === 'lung' ? 0.34 : 0.13;
    for (let i = 0; i < n; i++) each(this.g.player.a + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * gap, i === 0);
  }
  private spit() {
    const { g, gun } = this, p = g.player;
    for (let i = 0; i < gun.teeth; i++) this.trace(p.x, p.y, p.a + (i % 2 ? -1 : 1) * (0.2 + 0.14 * i) + g.rng.range(-0.05, 0.05), { kind: 'tooth', range: 300, damage: (1 + gun.add * 0.4) * gun.power });
  }
  private breathe(x: number, y: number, a: number, speed: number, power: number) {
    const { gun } = this;
    if (this.clouds.length >= MAX_CLOUDS) this.clouds.shift();
    this.clouds.push({ x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, r: 34 * (1 + 0.1 * gun.pierce), life: 2.2 + 0.35 * gun.bounce, tick: 0, zap: 0.2, power: power * gun.power, met: new Set() });
  }

  /**
   * Sends one shot along its whole path at once: through bodies, off walls and round corners as the build allows.
   * Bullets, teeth, bone shards and beams are all this, which is why they share every path and hit upgrade.
   */
  private trace(x: number, y: number, a: number, o: TraceOptions) {
    const { g, gun } = this, pts = [x, y], met = new Set<Foe>();
    let left = o.range, pierce = gun.pierce, bounce = gun.bounce, damage = o.damage;
    const bend = gun.homing;
    for (let guard = 0; left > 0.5 && guard < 80; guard++) {
      if (bend) {
        const t = this.nearest(x, y, 240, (f) => !met.has(f) && Math.abs(angleTo(a, Math.atan2(f.y - y, f.x - x))) < 1.3 && g.arena.clear(x, y, f.x, f.y));
        if (t) a = turn(a, Math.atan2(t.y - y, t.x - x), 1 - 0.72 ** bend);
      }
      const want = bend ? Math.min(left, 24) : left, ux = Math.cos(a), uy = Math.sin(a), len = g.arena.ray(x, y, a, want);
      const hits: { f: Foe; t: number; side: number }[] = [];
      for (const f of g.foes) {
        if (met.has(f)) continue;
        const t = (f.x - x) * ux + (f.y - y) * uy, side = (x - f.x) * uy - (y - f.y) * ux;
        if (t > 0 && t < len + (len < want ? 0 : bend ? 8 : 0) && Math.abs(side) < INFECTED[f.kind].radius + (f.kind === 'hound' ? 7 : 3)) hits.push({ f, t, side });
      }
      hits.sort((p, q) => p.t - q.t);
      let glanced = false;
      for (const h of hits) {
        met.add(h.f);
        const off = Math.abs(h.side) / INFECTED[h.f.kind].radius;
        const zone: Limb | 'body' = o.kind === 'bullet' && off < 0.36 ? 'head' : off > 0.8 && h.f.kind !== 'hound' ? 'arm' : 'body';
        this.shot(h.f, damage * (zone === 'head' ? RIFLE.headDamage / RIFLE.damage : 1), a, zone, h.side, o.kind === 'beam', o.push);
        if (pierce-- > 0) { damage *= Math.min(1.1, 0.8 + 0.05 * gun.pierce); continue; }
        x += ux * h.t; y += uy * h.t;
        left -= h.t;
        pts.push(x, y);
        // A shot that would stop in a body glances off it into the next one.
        const next = bounce-- > 0 ? this.nearest(x, y, 170 + 25 * gun.bounce, (f) => !met.has(f) && g.arena.clear(x, y, f.x, f.y)) : undefined;
        if (!next) { this.show(o.kind, pts); return { x, y }; }
        a = Math.atan2(next.y - y, next.x - x);
        damage *= 0.75;
        glanced = true;
        break;
      }
      if (glanced) continue;
      x += ux * len; y += uy * len;
      left -= Math.max(len, 1);
      pts.push(x, y);
      if (len < want - 0.01) {
        if (bounce-- <= 0) break;
        const n = g.arena.normal(x, y), dot = ux * n.x + uy * n.y;
        a = Math.atan2(uy - 2 * dot * n.y, ux - 2 * dot * n.x);
        x += n.x * 1.5; y += n.y * 1.5;
        // A ricochet can come back for something it already passed through.
        met.clear();
      }
    }
    this.show(o.kind, pts);
    return { x, y };
  }
  private show(kind: PathKind, pts: number[]) { if (this.paths.length < 60) this.paths.push({ kind, pts, life: kind === 'beam' ? TICK * 1.3 : kind === 'bullet' ? 0.07 : 0.1 }); }
  private nearest(x: number, y: number, range: number, ok: (f: Foe) => boolean = () => true) {
    let best = range, found: Foe | undefined;
    for (const f of this.g.foes) { const d = Math.hypot(f.x - x, f.y - y); if (d < best && ok(f)) { best = d; found = f; } }
    return found;
  }

  /** Anything from the rifle touching a body goes through here, so on-hit upgrades apply to every form. */
  private shot(f: Foe, n: number, a: number, zone: Limb | 'body', side: number, hot: boolean, push = 190, soak = 1) {
    const { gun } = this;
    if (gun.pitch) f.pitch = Math.min(10, Math.max(f.pitch, 5) + gun.pitch * soak);
    if (gun.barbs) f.barbs = Math.min(12, f.barbs + gun.barbs * (hot || soak < 1 ? 0.34 : 1));
    if (hot) this.ignite(f, 0.5, false);
    this.g.damage(f, { n, a, zone, side, blade: false, push });
  }

  // --- clouds ---
  private moveClouds(dt: number) {
    const { g, gun } = this;
    for (const c of this.clouds) {
      c.life -= dt;
      c.vx *= 1 - 1.9 * dt; c.vy *= 1 - 1.9 * dt;
      if (gun.homing) {
        const t = this.nearest(c.x, c.y, 340, (f) => Math.hypot(f.x - c.x, f.y - c.y) > 8);
        if (t) { const a = Math.atan2(t.y - c.y, t.x - c.x), v = 260 * gun.homing * dt; c.vx += Math.cos(a) * v; c.vy += Math.sin(a) * v; }
      }
      const nx = c.x + c.vx * dt, ny = c.y + c.vy * dt, v = Math.hypot(c.vx, c.vy);
      if (v > 1 && g.arena.ray(c.x, c.y, Math.atan2(c.vy, c.vx), v * dt + 10) < v * dt + 10) {
        const n = g.arena.normal(nx, ny), dot = c.vx * n.x + c.vy * n.y, bounce = gun.bounce ? 1.9 : 1;
        if (dot < 0) { c.vx -= bounce * dot * n.x; c.vy -= bounce * dot * n.y; }
      } else { c.x = nx; c.y = ny; }
      if ((c.tick -= dt) <= 0) {
        c.tick += TICK * 2;
        for (const f of [...g.foes]) {
          if (Math.hypot(f.x - c.x, f.y - c.y) > c.r + INFECTED[f.kind].radius) continue;
          const a = Math.atan2(f.y - c.y, f.x - c.x), n = (0.7 + gun.add * 0.3) * c.power;
          // The first breath staggers like any shot. After that it only rots, and rot doesn't stop an attack.
          if (!c.met.has(f)) { c.met.add(f); this.shot(f, n, a, 'body', 0, false, 60); }
          else { this.soak(f); g.damage(f, { n, a, zone: 'body', side: 0, blade: false, dot: true }); }
          f.rot = 0.4;
        }
      }
      if (gun.lamp && gun.form === 'lung' && (c.zap -= dt) <= 0) {
        c.zap = 0.4;
        const t = this.nearest(c.x, c.y, 130, (f) => g.arena.clear(c.x, c.y, f.x, f.y));
        if (t) this.trace(c.x, c.y, Math.atan2(t.y - c.y, t.x - c.x), { kind: 'beam', range: 140, damage: 0.8 * gun.lamp * gun.power, push: 14 });
      }
    }
    this.clouds = this.clouds.filter((c) => c.life > 0);
  }
  private soak(f: Foe) {
    if (this.gun.pitch) f.pitch = Math.min(10, f.pitch + 0.2 * this.gun.pitch);
    if (this.gun.barbs) f.barbs = Math.min(12, f.barbs + 0.12 * this.gun.barbs);
  }

  // --- hatchet ---
  private get tempo() { return this.blade.rate * (this.harvest > 0 ? 1.45 + 0.2 * this.blade.harvest : 1); }
  private get reach() { return HATCHET.reach + this.blade.reach; }
  /** One more whole swing: works out whether it is a full turn and sends off whatever each swing throws. */
  private count() {
    const { blade } = this;
    const round = blade.turn > 0 && ++this.swings % blade.turn === 0;
    if (round) this.spinning = 0.24;
    return round;
  }
  private follow(a: number, round: boolean, power: number) {
    const { blade } = this;
    for (let i = 1; i <= blade.echo; i++) this.echoes.push({ t: 0.15 * i, a, round, power: power * 0.6 });
    if (blade.wave) for (let i = 0, n = round ? 5 : 1; i < n; i++) this.loose(this.g.player.x, this.g.player.y, a + i * TAU / n, power);
  }
  private loose(x: number, y: number, a: number, power: number) {
    if (this.waves.length >= MAX_WAVES) this.waves.shift();
    const { blade } = this;
    this.waves.push({ x: x + Math.cos(a) * 22, y: y + Math.sin(a) * 22, a, life: 0.24 + 0.09 * blade.wave, w: 20 + blade.reach * 0.5, power: power * (0.35 + 0.2 * blade.wave), met: new Set() });
  }
  private drag(t: number) { if (this.harvest <= 0) this.g.player.drag = t; }

  private chop() {
    const { g } = this, p = g.player, round = this.count();
    this.cool = HATCHET.every / this.tempo;
    this.swing = 0.18;
    this.swingSide *= -1;
    this.drag(HATCHET.drag);
    p.vx += Math.cos(p.a) * 110;
    p.vy += Math.sin(p.a) * 110;
    const hit = this.cut(p.a, round, 1);
    this.follow(p.a, round, 1);
    g.emit({ t: 'swing', hit });
  }
  private saw() {
    const { g, blade } = this, p = g.player;
    this.cool = TICK / this.tempo;
    this.sawing = 0.16;
    this.drag(0.2);
    const whole = ++this.grind % 4 === 0, round = whole && this.count();
    const hit = this.cut(p.a, round, round ? 1 : 0.5, round ? undefined : 0.75);
    if (whole) {
      this.follow(p.a, round, 1);
      if (blade.thrown && this.grind % 8 === 0 && this.axes.length < MAX_AXES) this.launch(p.a, 0.5 * blade.thrown, 'out');
    }
    g.emit({ t: 'fx', name: hit ? 'grind' : 'saw', x: p.x, y: p.y });
  }
  private hurl() {
    if (this.axes.length) return;
    const { g, blade } = this, p = g.player, round = this.count();
    this.cool = 0.16 / this.tempo;
    this.swing = 0.12;
    this.drag(0.15);
    this.launch(p.a, 1, round ? 'orbit' : 'out');
    for (let i = 1; i <= Math.min(MAX_AXES - 1, blade.echo); i++) this.launch(p.a + (round ? TAU * i / (blade.echo + 1) : (i % 2 ? 0.22 : -0.22) * Math.ceil(i / 2)), 0.6, round ? 'orbit' : 'out', round ? 0 : 0.08 * i);
    g.emit({ t: 'fx', name: 'throw', x: p.x, y: p.y });
  }
  private launch(a: number, power: number, mode: 'out' | 'orbit', wait = 0) {
    const p = this.g.player;
    this.axes.push({ x: p.x, y: p.y, a, spin: 0, mode, t: 0, wait, power, edge: 0, met: new Map() });
  }

  /** Everything inside a swing. Returns whether it touched anything. */
  private cut(a: number, round: boolean, power: number, arc = HATCHET.arc) {
    const { g, blade } = this, p = g.player, reach = this.reach * (round ? 1.12 : 1);
    let hit = false;
    const inside = (x: number, y: number, r: number) => {
      const d = Math.hypot(x - p.x, y - p.y);
      return d < reach + r && (round || d < 16 || Math.abs(angleTo(a, Math.atan2(y - p.y, x - p.x))) < arc);
    };
    for (const f of [...g.foes]) {
      if (!inside(f.x, f.y, INFECTED[f.kind].radius - 8)) {
        // The hook also catches what the edge can't reach.
        if (blade.hook && inside(f.x, f.y, 26 + 22 * blade.hook)) this.pull(f, 1);
        continue;
      }
      if (!g.arena.clear(p.x, p.y, f.x, f.y)) continue;
      hit = true;
      this.slash(f, power, round ? Math.atan2(f.y - p.y, f.x - p.x) : a);
    }
    if (g.chopBodies((x, y) => inside(x, y, 0), a)) hit = true;
    return hit;
  }
  private pull(f: Foe, k: number) {
    const p = this.g.player, d = Math.hypot(p.x - f.x, p.y - f.y);
    if (d < 34 || f.lunge > 0) return;
    const v = Math.min(d * 5, 120 + 70 * this.blade.hook) * k;
    f.vx = (p.x - f.x) / d * v;
    f.vy = (p.y - f.y) / d * v;
  }
  /** Anything from the hatchet touching a body goes through here, so on-hit upgrades apply to every form. */
  private slash(f: Foe, power: number, a: number) {
    const { g, blade } = this, roll = g.rng.next(), s = blade.sever * Math.min(1, power + 0.1);
    const zone: Limb | 'body' = roll > s ? 'body' : f.kind === 'hound' ? 'leg' : roll < s * 0.22 ? 'head' : roll < s * 0.65 ? 'arm' : 'leg';
    if (blade.bleed) f.bleed = Math.min(10, f.bleed + blade.bleed * Math.max(0.3, power));
    if (blade.spark) this.ignite(f, 0.5 + 0.5 * blade.spark, true);
    g.damage(f, { n: zone === 'head' && power >= 0.5 ? 99 : (HATCHET.damage + blade.add) * blade.power * power, a, zone, side: g.rng.range(-1, 1), blade: true, push: 110 * Math.min(1, power) });
    if (blade.hook) this.pull(f, 0.8);
  }

  private moveWaves(dt: number) {
    const { g } = this;
    for (const w of this.waves) {
      const step = 430 * dt;
      if (g.arena.ray(w.x, w.y, w.a, step) < step) { w.life = 0; continue; }
      w.x += Math.cos(w.a) * step;
      w.y += Math.sin(w.a) * step;
      w.life -= dt;
      const near = (x: number, y: number, r: number) => Math.hypot(x - w.x, y - w.y) < w.w + r;
      for (const f of [...g.foes]) if (!w.met.has(f) && near(f.x, f.y, INFECTED[f.kind].radius - 4)) { w.met.add(f); this.slash(f, w.power, w.a); }
      g.chopBodies((x, y) => near(x, y, 0), w.a);
    }
    this.waves = this.waves.filter((w) => w.life > 0);
  }
  private moveAxes(dt: number) {
    const { g, blade } = this, p = g.player, far = 190 + blade.reach * 1.5, wide = 17 + blade.reach * 0.5;
    for (const x of this.axes) {
      if ((x.wait -= dt) > 0) { x.x = p.x; x.y = p.y; continue; }
      const speed = 520 * (blade.saw ? 0.75 : 1) * Math.min(1.7, this.tempo) * dt;
      x.t += dt;
      x.spin += dt * 24;
      if (x.mode === 'orbit') {
        const around = 9.5 * Math.min(1.7, this.tempo), ring = Math.min(1, x.t * 6) * (46 + this.reach * 0.45);
        x.a += around * dt;
        x.x = p.x + Math.cos(x.a) * ring;
        x.y = p.y + Math.sin(x.a) * ring;
        if (blade.wave && x.t - x.edge > 0.18) { x.edge = x.t; this.loose(x.x, x.y, x.a, x.power * 0.8); }
        if (x.t * around > TAU * 1.5) { x.mode = 'back'; x.met.clear(); }
      } else if (x.mode === 'out') {
        const clear = g.arena.ray(x.x, x.y, x.a, speed + 6);
        x.x += Math.cos(x.a) * Math.min(speed, clear);
        x.y += Math.sin(x.a) * Math.min(speed, clear);
        x.edge += speed;
        if (x.edge >= far || clear < speed + 6) {
          x.mode = 'back';
          x.met.clear();
          if (blade.wave) for (const o of [-0.5, 0, 0.5]) this.loose(x.x, x.y, x.a + o + (clear < speed + 6 ? Math.PI : 0), x.power);
        }
      } else {
        const d = Math.hypot(p.x - x.x, p.y - x.y);
        if (d < speed + 10) { x.t = -1; continue; }
        x.x += (p.x - x.x) / d * speed;
        x.y += (p.y - x.y) / d * speed;
        x.a = Math.atan2(p.y - x.y, p.x - x.x);
      }
      for (const f of [...g.foes]) {
        if (Math.hypot(f.x - x.x, f.y - x.y) > wide + INFECTED[f.kind].radius) continue;
        const last = x.met.get(f);
        // With the saw grown in, the blade keeps biting for as long as it overlaps.
        if (last !== undefined && !(blade.saw && x.t - last > 0.07)) continue;
        x.met.set(f, x.t);
        this.slash(f, x.power * (last === undefined ? 1 : 0.3 * blade.saw), x.a);
      }
      g.chopBodies((bx, by) => Math.hypot(bx - x.x, by - x.y) < wide + 6, x.a);
    }
    this.axes = this.axes.filter((x) => x.t >= 0);
  }

  // --- lasting effects: shared, so one weapon can set up the other ---
  ignite(f: Foe, seconds: number, blade: boolean) {
    const fresh = f.burn <= 0;
    if (f.pitch > 0) { f.burn = Math.max(f.burn, 1.5 + f.pitch * 0.6); f.blaze = 1; f.pitch = 0; this.g.emit({ t: 'fx', name: 'ignite', x: f.x, y: f.y }); }
    else f.burn = Math.max(f.burn, seconds);
    if (fresh) f.lit = blade;
  }
  private afflict(dt: number) {
    const { g } = this;
    for (const f of [...g.foes]) {
      f.rot = Math.max(0, f.rot - dt);
      f.pitch = Math.max(0, f.pitch - dt);
      f.bleed = Math.max(0, f.bleed - dt * 0.7);
      f.burn = Math.max(0, f.burn - dt);
      if (f.burn <= 0) f.blaze = 0;
      if (f.burn <= 0 && f.bleed <= 0) continue;
      if ((f.ache -= dt) > 0) continue;
      f.ache = 0.25;
      if (f.blaze) for (const o of g.foes) if (o !== f && o.pitch > 0 && Math.hypot(o.x - f.x, o.y - f.y) < 48) this.ignite(o, 1, f.lit);
      const burn = f.burn > 0 ? (f.blaze ? 1.5 : 0.4) : 0, bleed = f.bleed * 0.17;
      g.damage(f, { n: burn + bleed, a: g.rng.range(0, TAU), zone: 'body', side: 0, blade: bleed > burn || f.lit, dot: true });
    }
  }
  /** Swapping weapons tears out every barb at once. */
  tear() {
    const { g } = this, p = g.player;
    let any = false;
    for (const f of [...g.foes]) {
      if (f.barbs < 0.5) continue;
      const n = f.barbs;
      f.barbs = 0;
      any = true;
      g.damage(f, { n: n * 1.5, a: Math.atan2(p.y - f.y, p.x - f.x), zone: n >= 2 ? 'arm' : 'body', side: g.rng.range(-1, 1), blade: false, push: 80, cut: true });
    }
    if (any) g.emit({ t: 'fx', name: 'tear', x: p.x, y: p.y });
  }

  killed(f: Foe, blade: boolean) {
    if (blade) {
      if (this.blade.harvest) this.harvest = 1.2 + 0.5 * this.blade.harvest;
      const n = Math.min(RIFLE.refill, RIFLE.capacity - this.ammo);
      if (n > 0) { this.ammo += n; this.g.emit({ t: 'ammo', n }); }
    } else if (this.gun.shards && this.depth < 3 && this.bursts.length < MAX_BURSTS) this.bursts.push({ x: f.x, y: f.y, depth: this.depth + 1 });
  }
  /** Bodies burst a moment after they fall, and shards can set off a few more in turn. */
  private burst() {
    const { g, gun } = this;
    for (const b of this.bursts.splice(0)) {
      this.depth = b.depth;
      const n = Math.min(12, gun.shards), turnBy = g.rng.range(0, TAU);
      for (let i = 0; i < n; i++) this.trace(b.x, b.y, turnBy + i * TAU / n, { kind: 'shard', range: 130, damage: (0.9 + gun.add * 0.3) * gun.power * Math.max(1, gun.shards / 12), push: 90 });
      g.emit({ t: 'fx', name: 'shatter', x: b.x, y: b.y });
    }
    this.depth = 0;
  }
  tints(weapon: 'rifle' | 'hatchet') { return this.owned.filter((id) => UPGRADES[id].weapon === weapon).map((id) => UPGRADES[id].tint); }
}
