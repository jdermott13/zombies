import { TAU, angleTo, turn } from '../core/math';
import type { Foe, Game, Limb } from './game';
import { BEHEAD } from './boss';
import { BLADES, FIRST, GUNS, type Kit } from './gear';
import { INFECTED, girth } from './infected';
import { Fusions } from './fusions';
import { Roots } from './roots';
import { BLADE_LIMIT, BOOTS, CHEST, HOSE, LAMP, NIPS, PAW, PIKE, ROAR, SAWYER, UPGRADES, compile, fuse, type FusedId, type UpgradeId } from './upgrades';

/** What a shot and a cut do before any weapon or upgrade changes them. */
const SHOT = 2, CUT = 2.5;
export const RIFLE = GUNS.rifle, HATCHET = BLADES.hatchet;
/** Time between ticks of anything continuous: the beam and rot. */
const TICK = 0.1;
/** How long a full turn takes to draw. */
const SPIN = 0.24;
const MAX_CLOUDS = 14, MAX_PATCHES = 12, MAX_BURSTS = 6;
/** A headlong swing: how long it carries you and how fast. You stay planted from then until the next one. */
const RUSH_TIME = 0.16, RUSH_SPEED = 480;
/** How long after a swing is thrown away before another can begin. */
const FUMBLE = 0.3;
/** How long a kill keeps the next swing primed. */
const PRIMED = 4;

export type PathKind = 'bullet' | 'tooth' | 'shard' | 'beam';
/** A line of travel, bends included, as x,y pairs. */
export interface Path { kind: PathKind; pts: number[]; life: number }
export interface Cloud { x: number; y: number; vx: number; vy: number; r: number; life: number; tick: number; zap: number; power: number; met: Set<Foe> }
/** Burning pitch on the ground. */
export interface Patch { x: number; y: number; r: number; life: number; tick: number }
interface TraceOptions { kind: PathKind; range: number; damage: number; push?: number; /** Goes from body to body instead of through them, so whatever would have pierced glances once more. */ glance?: boolean }

/**
 * Both weapons and everything they throw. It reads the compiled build only, so any mix of upgrades works.
 * One press must do the same as the last: where it carries the player, its shape and its reach depend on the build alone, never on
 * chance or on a count of presses. What it hits may set off more, and a kill or a wait may make the next one harder, but not different.
 */
export class Arsenal {
  /** What a new run holds until `equip` says otherwise. Tests change it to put every weapon through the same checks. */
  static first: Kit = FIRST;
  readonly owned: UpgradeId[] = [];
  kit = Arsenal.first;
  /** The weapons themselves. Upgrades never change these; they are added up in `gun` and `blade`. */
  gunGear = GUNS[Arsenal.first.gun];
  bladeGear = BLADES[Arsenal.first.blade];
  gun = compile([]).gun;
  blade = compile([]).blade;
  ammo = this.gunGear.capacity;
  cool = 0;
  swing = 0;
  swingSide = 1;
  spinning = 0;
  /** Time left in which the next swing lands harder, because the last one killed. */
  harvest = 0;
  /** A swing raised and not yet landed: how long is left. */
  raised?: { t: number };
  /** Bodies nailed to the spot, and for how much longer. */
  readonly pinned = new Map<Foe, number>();
  paths: Path[] = [];
  clouds: Cloud[] = [];
  patches: Patch[] = [];
  /** Counts of what the weapons actually did, so tests can check that no combination drops a part of itself. */
  readonly tally = { swings: 0, rounds: 0, rushes: 0, echoes: 0, touches: 0, sprays: 0, pulls: 0, shots: 0, main: 0, teeth: 0, splashes: 0, stabs: 0, roars: 0, saws: 0, mauls: 0, bites: 0, lashes: 0, boots: 0 };
  readonly fusions: Fusions;
  readonly roots: Roots;
  /** Swings the last kill still feeds. */
  private feeds = 0;
  private dash?: { a: number; round: boolean; m: number; met: Set<Foe>; kills: number };
  private echoes: { t: number; a: number; power: number }[] = [];
  private bursts: { x: number; y: number; depth: number }[] = [];
  private depth = 0;
  /** Who the arm out of your back is sawing at, and for how much longer. */
  prey?: { f: Foe; t: number; tick: number; fury: boolean };
  /** Bodies with something from the river hanging on them, and for how much longer. */
  readonly bitten = new Map<Foe, { t: number; tick: number }>();
  /** What still follows the last swings: the hose, then the boot. */
  private trailing: { what: 'lash' | 'boot'; t: number; a: number; power: number }[] = [];
  /** Whom the hose has caught, and until when. */
  private caught = new WeakMap<Foe, number>();
  /** How long the blade has been held still. */
  still = 0;
  /** Whether the swing under way, or the last one, was waited for. */
  private waited = false;
  /** How much longer the round now in the beam burns, and how long the beam lasts without another tick. Once it goes out, the rest of that round is lost. */
  private burning = 0;
  private alight = 0;
  private pulse = 0;
  /** Whether the swing under way has touched the boss. */
  private bit = false;
  /** Whether the last whole swing did. */
  private fed = false;

  constructor(private g: Game) { this.fusions = new Fusions(g, this); this.roots = new Roots(this); }

  /** Sets which weapons the run is played with. Only before it begins. */
  equip(kit: Kit) {
    this.kit = kit;
    this.gunGear = GUNS[kit.gun];
    this.bladeGear = BLADES[kit.blade];
    this.ammo = this.gunGear.capacity;
  }

  /** Grows an upgrade on, as many stacks deep as asked. */
  add(id: UpgradeId, deep = 1) {
    for (let i = 0; i < deep; i++) this.owned.push(id);
    Object.assign(this, compile(this.owned));
  }

  /** Swaps one of each part for the fusion they make. */
  fuse(id: FusedId) {
    if (fuse(this.owned, id)) Object.assign(this, compile(this.owned));
  }

  /** Whether the next swing has been waited for long enough to come down like the bear's. */
  get mauling() { return this.blade.paw > 0 && this.still >= PAW.wait; }

  attack() {
    if (this.g.weapon === 'rifle') this.fire();
    else if (this.bladeGear.wind) this.raise();
    else this.land();
  }
  private land() { if (this.blade.form === 'rush') this.rush(); else this.chop(); }
  /** A heavy blade goes up first. Your feet drag while it does, and the aim stays free until it falls. */
  private raise() {
    const p = this.g.player, t = this.bladeGear.wind / this.blade.rate;
    this.raised = { t };
    this.cool = this.every;
    p.drag = t + 0.02;
    this.g.emit({ t: 'raise', time: t });
  }
  /** Throws away a swing that is still going up. */
  fumble() {
    if (!this.raised) return;
    this.raised = undefined;
    this.cool = Math.min(this.cool, FUMBLE);
    this.g.emit({ t: 'fumble' });
  }
  private lift(dt: number) {
    const { g, raised } = this, p = g.player;
    if (!raised) return;
    // A dodge only puts the swing off: it comes down as you come out of it. Being hit throws it away.
    if (p.dodge > 0) return;
    if (g.weapon !== 'hatchet') { this.fumble(); return; }
    if ((raised.t -= dt) > 0) return;
    this.raised = undefined;
    // Time spent dodging doesn't bring the next swing any closer to this one.
    const cool = Math.max(this.cool, this.every - this.bladeGear.wind / this.blade.rate);
    const { kills } = g;
    this.land();
    this.cool = this.blade.form === 'rush' ? cool : cool * this.rest(kills);
  }
  /** Time from the start of one swing to the start of the next, however it swings. */
  private get every() { return (this.blade.form === 'rush' ? this.bladeGear.rush : this.bladeGear.every) / this.blade.rate; }

  update(dt: number) {
    this.cool = Math.max(0, this.cool - dt);
    this.swing = Math.max(0, this.swing - dt);
    this.worry(dt);
    if (this.g.weapon === 'rifle' || (this.cool <= 0 && !this.raised && !this.dash)) this.still += dt;
    this.spinning = Math.max(0, this.spinning - dt);
    this.harvest = Math.max(0, this.harvest - dt);
    if ((this.alight -= dt) <= 0 || this.g.weapon !== 'rifle') this.burning = 0;
    this.lift(dt);
    this.hold(dt);
    for (const p of this.paths) p.life -= dt;
    this.paths = this.paths.filter((p) => p.life > 0);
    for (const e of this.echoes) if ((e.t -= dt) <= 0) { this.tally.echoes++; const { bit } = this; this.cut(e.a, false, e.power, this.bladeGear.arc, true); this.bit = bit; }
    this.echoes = this.echoes.filter((e) => e.t > 0);
    for (const e of this.trailing) if ((e.t -= dt) <= 0) { const { bit } = this; if (e.what === 'lash') this.lash(e.a, e.power); else this.stamp(e.a, e.power); this.bit = bit; }
    this.trailing = this.trailing.filter((e) => e.t > 0);
    this.gnaw(dt);
    this.burst();
    this.fusions.update();
    this.roots.update(dt);
    this.moveClouds(dt);
    this.carry(dt);
    this.smoulder(dt);
    this.afflict(dt);
  }

  // --- rifle ---
  private fire() {
    const { g, gun, gunGear: held } = this;
    if (this.ammo <= 0 && this.burning <= 0) { this.cool = 0.4; g.emit({ t: 'empty' }); return; }
    const p = g.player;
    this.tally.shots++;
    if (gun.form === 'lamp') {
      this.cool = TICK / gun.rate;
      // The round is paid for when it starts to burn, like any other shot.
      // Every beam starts from the beginning, so what comes with it always comes at the same moment.
      if (this.alight <= 0) this.pulse = 0;
      if (this.burning <= 0) { this.burning += held.burn; this.use(); }
      this.burning -= this.cool * gun.rate ** 0.5;
      this.alight = this.cool + 0.05;
      g.makeNoise(held.loud * 0.6);
      this.fan((a) => {
        // It never finds the head, so a second of it has to be worth more than a second of shots that all do.
        const end = this.trace(p.x, p.y, a, { kind: 'beam', range: 330, damage: (0.9 + gun.add * 0.3) * gun.power * held.beam, push: 14 });
        if (gun.lung && this.pulse % 4 === 0) this.breathe(end.x, end.y, 0, 0, 0.6 * gun.lung * held.beam);
      });
      if (this.pulse++ % 5 === 0) this.spit();
      g.emit({ t: 'fx', name: 'beam', x: p.x, y: p.y });
      return;
    }
    this.use();
    g.makeNoise(held.loud);
    if (gun.form === 'lung') {
      this.cool = held.breath / gun.rate;
      this.fan((a) => this.breathe(p.x + Math.cos(a) * 26, p.y + Math.sin(a) * 26, a, 300 * (1 + 0.12 * gun.pierce), held.breathe));
      g.emit({ t: 'fx', name: 'breath', x: p.x, y: p.y });
    } else {
      this.cool = held.every / gun.rate;
      this.fan((a, main) => this.trace(p.x, p.y, a, { kind: 'bullet', range: held.range, damage: (SHOT + gun.add) * held.heft * gun.power * (main ? 1 : 0.75) }));
      g.emit({ t: 'shot', a: p.a, kick: gun.kick });
    }
    this.spit();
  }
  /** Spends one round, whatever form it leaves in. The pike and the roar go with every one of them. */
  private use() {
    this.ammo--;
    const run = this.gun.pike ? this.stab() : 0;
    if (this.gun.roar) this.roar(run);
  }
  /** Whether a beam is already burning, which follows the aim instead of starting anew. */
  get beaming() { return this.gun.form === 'lamp' && this.g.weapon === 'rifle' && this.alight > 0; }
  /** Seconds one round lasts, whatever form it leaves in. */
  get tempo() {
    const { form, rate } = this.gun, held = this.gunGear;
    return form === 'lamp' ? held.burn / rate ** 0.5 : (form === 'lung' ? held.breath : held.every) / rate;
  }
  /** What a trophy's blow is measured against: one ordinary shot from this gun with this build. */
  private get blow() { return (SHOT + this.gun.add) * this.gunGear.heft * this.gun.power; }
  /** Pushes back everyone close. `run` is how many the pike has just gone through. It never stops an attack, or a full magazine would hold a crowd off for good. */
  private roar(run: number) {
    const { g } = this, p = g.player, n = this.blow * ROAR.hit(this.gun.roar) * (1 + CHEST.each * this.gun.fused.chest * Math.min(CHEST.most, run));
    this.tally.roars++;
    g.emit({ t: 'trophy', what: 'roar', x: p.x, y: p.y, a: p.a });
    for (const f of [...g.foes]) {
      const a = Math.atan2(f.y - p.y, f.x - p.x);
      if (Math.hypot(f.x - p.x, f.y - p.y) > ROAR.range + girth(f, a + Math.PI) || !g.arena.clear(p.x, p.y, f.x, f.y)) continue;
      this.shot(f, n, a, 'body', 0, false, 0, ROAR.soak, true);
      if (f.boss || f.windup > 0 || f.lunge > 0) continue;
      f.vx += Math.cos(a) * ROAR.push;
      f.vy += Math.sin(a) * ROAR.push;
    }
  }
  /** The pike under the barrel. It only comes out for someone close enough to be run through. Returns how many were. */
  private stab() {
    const { g, gun } = this, p = g.player, c = Math.cos(p.a), s = Math.sin(p.a);
    const line = g.foes.map((f) => { const dx = f.x - p.x, dy = f.y - p.y; return { f, on: dx * c + dy * s, off: dx * s - dy * c }; })
      .filter(({ f, on, off }) => on > 0 && on < PIKE.reach + girth(f, p.a + Math.PI) && Math.abs(off) < PIKE.wide + girth(f, p.a + Math.PI / 2) && g.arena.clear(p.x, p.y, f.x, f.y));
    if (!line.length) return 0;
    this.tally.stabs++;
    g.emit({ t: 'trophy', what: 'stab', x: p.x, y: p.y, a: p.a });
    for (const { f, off } of line) this.shot(f, this.blow * PIKE.hit(gun.pike), p.a, 'body', off, false, 240);
    return line.length;
  }
  /** Runs once per barrel. The first always goes exactly where you aim, and the rest open out on alternate sides. */
  private fan(each: (a: number, main: boolean) => void) {
    const n = this.gun.pellets, gap = this.gun.form === 'lung' ? 0.34 : 0.13;
    for (let i = 0; i < n; i++, this.tally.main++) each(this.g.player.a + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * gap, i === 0);
  }
  private spit() {
    const { gun } = this, p = this.g.player;
    for (let i = 0; i < gun.teeth; i++, this.tally.teeth++) this.tooth(p.a + (i % 2 ? -1 : 1) * (0.2 + 0.14 * i));
  }
  tooth(a: number, power = 1) {
    const { gun } = this, p = this.g.player;
    this.trace(p.x, p.y, a, { kind: 'tooth', range: 300, damage: (1 + gun.add * 0.4) * gun.power * gun.bite * power * this.gunGear.tooth });
  }
  breathe(x: number, y: number, a: number, speed: number, power: number) {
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
    let left = o.range, pierce = o.glance ? 0 : gun.pierce, bounce = gun.bounce + (o.glance ? gun.pierce : 0), damage = o.damage;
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
        const t = (f.x - x) * ux + (f.y - y) * uy, side = (x - f.x) * uy - (y - f.y) * ux, wide = girth(f, a + Math.PI / 2);
        if (t > 0 && t < len + (len < want ? 0 : bend ? 8 : 0) && Math.abs(side) < wide + (f.kind === 'hound' ? 7 : 3) + (INFECTED[f.kind].broad ?? 0)) hits.push({ f, t, side });
      }
      hits.sort((p, q) => p.t - q.t);
      let glanced = false;
      for (const h of hits) {
        met.add(h.f);
        const off = Math.abs(h.side) / girth(h.f, a + Math.PI / 2);
        // There is a great deal of the boss for a beam to play over, and for a cloud to eat into.
        if (h.f.boss && o.kind === 'beam') damage *= 1.4;
        const zone: Limb | 'body' = o.kind === 'bullet' && off < 0.36 ? 'head' : off > 0.8 && h.f.kind !== 'hound' ? 'arm' : 'body';
        this.shot(h.f, damage * (zone === 'head' ? this.gunGear.head : 1), a, zone, h.side, o.kind === 'beam', o.push);
        if (o.kind === 'bullet') this.pin(h.f);
        // The boss is several bodies in one: a shot that goes through or glances off one of them finds another.
        if (h.f.boss && pierce + bounce > 0) this.shot(h.f, damage * (pierce > 0 && bounce > 0 ? 0.8 : 0.5), a, 'body', -h.side, o.kind === 'beam', 0);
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

  /** Holds a body to the spot. It can't walk or strike until the nail gives, and nothing but the hook pulls it off. */
  private pin(f: Foe) {
    const { pin } = this.gunGear;
    if (!pin || f.hp <= 0 || f.boss) return;
    this.pinned.set(f, pin);
    f.stagger = Math.max(f.stagger, pin);
  }
  private hold(dt: number) {
    for (const [f, t] of this.pinned) {
      if (t <= dt || f.hp <= 0) { this.pinned.delete(f); continue; }
      this.pinned.set(f, t - dt);
      f.vx = f.vy = 0;
    }
  }

  /** Anything from the rifle touching a body goes through here, so on-hit upgrades apply to every form. */
  private shot(f: Foe, n: number, a: number, zone: Limb | 'body', side: number, hot: boolean, push = 190, soak = 1, light = false) {
    const { gun } = this;
    n *= this.glare(f);
    if (gun.breath && !light) this.infest(f, this.g.player);
    if (gun.pitch) this.splash(f.x, f.y);
    if (gun.barbs) f.barbs = Math.min(6 + 6 * gun.barbs, f.barbs + gun.barbs * (hot || soak < 1 ? 0.34 : 1));
    if (hot) { f.burn = Math.max(f.burn, 0.5); f.heat = Math.max(f.heat, 0.4); }
    this.g.damage(f, { n, a, zone, side, blade: false, push, light });
    this.fusions.touched(f, n);
  }
  /** Whether the lamp on your chest lights it. */
  lit(f: Foe) {
    const p = this.g.player, a = Math.atan2(f.y - p.y, f.x - p.x);
    return this.gun.lantern > 0 && Math.hypot(f.x - p.x, f.y - p.y) < LAMP.range + girth(f, a + Math.PI) && Math.abs(angleTo(p.a, a)) < LAMP.wide && this.g.arena.clear(p.x, p.y, f.x, f.y);
  }
  /** What the lamp makes of anything the gun does to a body. */
  private glare(f: Foe) { return this.lit(f) ? 1 + LAMP.hit(this.gun.lantern) : 1; }
  /** Sets what the round carried on a body. A second lot only makes them hang on for longer, so quick guns and slow ones bite alike. */
  private infest(f: Foe, from: { x: number; y: number }, on = true) {
    const { g, bitten } = this, was = bitten.get(f);
    if (was) was.t = NIPS.time;
    else if (f.hp > 0) { bitten.set(f, { t: NIPS.time, tick: NIPS.tick }); g.emit({ t: 'trophy', what: 'bite', x: from.x, y: from.y, a: Math.atan2(f.y - from.y, f.x - from.x), on: f }); }
    if (!on || !this.gun.fused.feed) return;
    const next = this.nearest(f.x, f.y, NIPS.leap, (o) => o !== f && !bitten.has(o) && this.lit(o));
    if (next) this.infest(next, f, false);
  }
  /** Teeth never stop an attack. */
  private gnaw(dt: number) {
    const { g, gun, bitten } = this;
    for (const [f, b] of [...bitten]) {
      if (f.hp <= 0 || !g.foes.includes(f)) {
        bitten.delete(f);
        const next = this.nearest(f.x, f.y, NIPS.leap, (o) => !bitten.has(o) && g.arena.clear(f.x, f.y, o.x, o.y));
        if (next) this.infest(next, f, false);
        continue;
      }
      if ((b.t -= dt) <= 0) { bitten.delete(f); continue; }
      if ((b.tick -= dt) > 0) continue;
      b.tick += NIPS.tick;
      this.tally.bites++;
      g.damage(f, { n: this.blow * NIPS.hit(gun.breath) * NIPS.tick * this.glare(f) * (gun.fused.feed && this.lit(f) ? 1 + 0.6 * gun.fused.feed : 1), a: f.a, zone: 'body', side: 0, blade: false, dot: true });
    }
  }
  // What fused upgrades may set off by themselves.
  hit(f: Foe, n: number, a: number) { this.shot(f, n, a, 'body', 0, false); }
  mark(kind: PathKind, pts: number[]) { this.show(kind, pts); }
  throw(kind: PathKind, x: number, y: number, a: number, range: number, damage: number) { this.trace(x, y, a, { kind, range, damage, push: 20, glance: true }); }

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
          if (Math.hypot(f.x - c.x, f.y - c.y) > c.r + girth(f, Math.atan2(c.y - f.y, c.x - f.x))) continue;
          const a = Math.atan2(f.y - c.y, f.x - c.x); let n = (0.7 + gun.add * 0.3) * c.power * (f.boss ? 1.4 : 1);
          // The first breath staggers like any shot. After that it only rots, and rot doesn't stop an attack.
          if (!c.met.has(f)) { c.met.add(f); this.shot(f, n, a, 'body', 0, false, 60); }
          else { this.soak(f); n *= this.glare(f); g.damage(f, { n, a, zone: 'body', side: 0, blade: false, dot: true }); this.fusions.touched(f, n); }
          f.rot = 0.4;
        }
      }
      if (gun.lamp && gun.form === 'lung' && (c.zap -= dt) <= 0) {
        c.zap = 0.4;
        const t = this.nearest(c.x, c.y, 130, (f) => g.arena.clear(c.x, c.y, f.x, f.y));
        if (t) this.trace(c.x, c.y, Math.atan2(t.y - c.y, t.x - c.x), { kind: 'beam', range: 140, damage: 0.8 * gun.lamp * gun.power * this.gunGear.beam, push: 14 });
      }
    }
    this.clouds = this.clouds.filter((c) => c.life > 0);
  }
  private soak(f: Foe) {
    if (this.gun.breath) this.infest(f, f);
    if (this.gun.pitch) this.splash(f.x, f.y);
    if (this.gun.barbs) f.barbs = Math.min(6 + 6 * this.gun.barbs, f.barbs + 0.12 * this.gun.barbs);
  }

  // --- hatchet ---
  /** How far the edge gets from the player's middle. */
  get reach() { return this.bladeGear.reach * (1 + this.blade.reach / BLADES.hatchet.reach); }
  /** One more whole swing. Returns whether it goes all the way round, which is the same for every swing of a build. */
  private count() {
    const round = this.blade.turn > 0;
    this.tally.swings++;
    if (round) this.tally.rounds++;
    return round;
  }
  /** Repeats only go over what was ahead, never all the way round. With both, a crowd would be cut from every side so often that careless play is safe. */
  private follow(a: number, power: number) {
    const { blade } = this;
    if (blade.hose) this.trail('lash', HOSE.wait, a, power);
    if (blade.boots) this.trail('boot', BOOTS.wait, a, power);
    for (let i = 1; i <= blade.echo; i++) this.echoes.push({ t: this.bladeGear.echo * i, a, power: power * blade.echoPower });
  }
  private trail(what: 'lash' | 'boot', t: number, a: number, power: number) {
    const p = this.g.player, held = this.bladeGear;
    // A charge comes less often than a swing, and what follows it makes up for exactly that much.
    if (this.blade.form === 'rush') power *= held.rush / held.every / held.charge;
    this.trailing.push({ what, t, a, power });
    this.g.emit({ t: 'trophy', what, x: p.x, y: p.y, a });
  }
  /** Everyone ahead within `far` of the player, by the same measure as a swing. */
  private ahead(a: number, far: number, arc: number) {
    const { g } = this, p = g.player;
    return g.foes.filter((f) => { const d = Math.hypot(f.x - p.x, f.y - p.y), to = Math.atan2(f.y - p.y, f.x - p.x); return d < far + girth(f, to + Math.PI) - 8 && (d < 16 || Math.abs(angleTo(a, to)) < arc) && g.arena.clear(p.x, p.y, f.x, f.y); });
  }
  /** How far out the hose reaches. */
  get slack() { return Math.max(this.reach, Math.min(this.reach + HOSE.further, BLADE_LIMIT - 20)); }
  /** Whatever follows a swing only wounds. It never staggers anyone or finishes off an attacker. */
  private lash(a: number, power: number) {
    const { g, blade } = this, p = g.player;
    this.tally.lashes++;
    for (const f of this.ahead(a, this.slack, this.bladeGear.arc)) {
      if (blade.fused.keel) {
        this.caught.set(f, g.time + BOOTS.held);
        const d = Math.hypot(p.x - f.x, p.y - f.y);
        if (!f.boss && !f.prop && f.windup <= 0 && f.lunge <= 0 && d > BOOTS.range) { const v = Math.min(BOOTS.haul, (d - BOOTS.range + 6) * 18); f.vx = (p.x - f.x) / d * v; f.vy = (p.y - f.y) / d * v; }
      }
      this.slash(f, power * HOSE.hit(blade.hose), a, true, true, true);
    }
  }
  private stamp(a: number, power: number) {
    const { g, blade } = this;
    this.tally.boots++;
    for (const f of this.ahead(a, BOOTS.range, BOOTS.arc)) this.slash(f, power * BOOTS.hit(blade.boots) * ((this.caught.get(f) ?? 0) > g.time ? 1 + BOOTS.crush(blade.fused.keel) : 1), a, true, true, true);
  }
  /** The strength of a whole swing. A kill just before it is spent here: once, unless a fusion makes it last. */
  private might() {
    let m = this.harvest > 0 ? 1 + 0.6 * this.blade.harvest : 1;
    this.waited = this.mauling;
    if (this.waited) { m *= PAW.hit(this.blade.paw); this.tally.mauls++; this.g.emit({ t: 'trophy', what: 'maul', x: this.g.player.x, y: this.g.player.y, a: this.g.player.a }); }
    this.still = 0;
    if (--this.feeds <= 0) this.harvest = 0;
    return m;
  }

  /** How much of the wait is left after a swing, given the kills before it. The boss takes too many to be counted by kills. */
  private rest(kills: number) { return this.g.kills > kills || this.fed ? this.bladeGear.carry : 1; }

  private chop() {
    const { g } = this, p = g.player, round = this.count(), m = this.might();
    this.cool = this.every;
    this.swing = 0.18;
    this.swingSide *= -1;
    p.drag = this.bladeGear.drag;
    p.vx += Math.cos(p.a) * 110;
    p.vy += Math.sin(p.a) * 110;
    if (round) this.spinning = SPIN;
    const hit = this.cut(p.a, round, m);
    this.drink();
    this.follow(p.a, m);
    g.emit({ t: 'swing', hit });
  }
  /** Hurls you along the aim. Everything passed is cut once, and the swing itself lands where you stop. */
  private rush() {
    const { g } = this, p = g.player, round = this.count();
    this.cool = this.every;
    this.swing = RUSH_TIME;
    this.swingSide *= -1;
    p.rush = RUSH_TIME;
    p.rushA = p.a;
    p.rushSpeed = RUSH_SPEED;
    this.dash = { a: p.a, round, m: this.bladeGear.charge * this.might(), met: new Set(), kills: g.kills };
    this.fusions.swing();
    this.tally.rushes++;
    g.emit({ t: 'fx', name: 'rush', x: p.x, y: p.y });
  }
  private carry(dt: number) {
    const { g, blade, dash } = this, p = g.player;
    if (!dash) return;
    for (const f of [...g.foes]) {
      if (Math.hypot(f.x - p.x, f.y - p.y) > 20 + blade.reach * 0.5 + girth(f, Math.atan2(p.y - f.y, p.x - f.x))) continue;
      if (dash.met.has(f)) continue;
      dash.met.add(f);
      if (f.boss || f.prop?.boss) this.bit = true;
      this.slash(f, dash.m, dash.a, false, true);
    }
    if (p.rush > 0) return;
    this.dash = undefined;
    if (dash.round) this.spinning = SPIN;
    const hit = this.cut(dash.a, dash.round, dash.m * (dash.met.size ? 0.6 : 1));
    this.drink();
    const rest = this.rest(dash.kills);
    this.cool *= rest;
    p.drag = (this.bladeGear.rush - this.bladeGear.wind - RUSH_TIME) * rest;
    this.follow(dash.a, dash.m);
    g.emit({ t: 'swing', hit: hit || dash.met.size > 0 });
  }

  /** Everything inside a swing. Returns whether it touched anything. `light` is for whatever an upgrade adds to the swing itself. */
  private cut(a: number, round: boolean, power: number, arc = this.bladeGear.arc, light = false) {
    const { g, blade } = this, p = g.player, reach = this.reach;
    let hit = false;
    this.fusions.swing();
    const inside = (x: number, y: number, r: number) => {
      const d = Math.hypot(x - p.x, y - p.y);
      return d < reach + r && (round || d < 16 || Math.abs(angleTo(a, Math.atan2(y - p.y, x - p.x))) < arc);
    };
    for (const f of [...g.foes]) {
      if (!inside(f.x, f.y, girth(f, Math.atan2(p.y - f.y, p.x - f.x)) - 8)) {
        // The hook also catches what the edge can't reach.
        if (blade.hook && inside(f.x, f.y, 26 + 22 * blade.hook)) this.pull(f, 1);
        continue;
      }
      if (!g.arena.clear(p.x, p.y, f.x, f.y)) continue;
      hit = true;
      if (f.boss || f.prop?.boss) this.bit = true;
      // Whoever a full turn adds is only wounded, and less than those ahead, like everything else an upgrade adds.
      const out = Math.atan2(f.y - p.y, f.x - p.x), ahead = Math.hypot(f.x - p.x, f.y - p.y) < 16 || Math.abs(angleTo(a, out)) < arc;
      this.slash(f, power * (ahead ? 1 : blade.turnPower), round ? out : a, false, light || !ahead, !ahead);
      // A full turn passes through more than one of the bodies the boss is made of.
      if (round && f.boss) this.slash(f, power * blade.turnPower * 0.5, a, true);
    }
    if (g.chopBodies((x, y) => inside(x, y, 0), a)) hit = true;
    return hit;
  }
  /** The arm out of your back goes on sawing at whoever the swing last cut, for as long as they stay within the blade's own reach. */
  private worry(dt: number) {
    const { g, blade, prey } = this, p = g.player;
    if (!prey) return;
    const { f } = prey, d = Math.hypot(f.x - p.x, f.y - p.y), a = Math.atan2(f.y - p.y, f.x - p.x);
    if ((prey.t -= dt) <= 0 || f.hp <= 0 || !g.foes.includes(f)) { this.prey = undefined; return; }
    // The swing itself knocks them back a step, so the saw waits for them to come on again.
    if (d > this.reach + girth(f, a + Math.PI) - 8 || !g.arena.clear(p.x, p.y, f.x, f.y)) return;
    if ((prey.tick -= dt) > 0) return;
    prey.tick += SAWYER.tick;
    this.tally.saws++;
    g.damage(f, { n: (CUT + blade.add) * this.bladeGear.heft * blade.power * SAWYER.hit(blade.sawyer) * (prey.fury ? 1 + blade.fused.fury : 1) * SAWYER.tick, a, zone: 'body', side: 0, blade: true, dot: true, spare: true });
    g.emit({ t: 'trophy', what: 'saw', x: f.x, y: f.y, a });
  }
  private pull(f: Foe, k: number) {
    const p = this.g.player, d = Math.hypot(p.x - f.x, p.y - f.y);
    this.tally.pulls++;
    f.hooked = 1;
    this.pinned.delete(f);
    this.fusions.dragged(f);
    if (d < 34 || f.lunge > 0) return;
    const v = Math.min(d * 5, 120 + 70 * this.blade.hook) * k;
    f.vx = (p.x - f.x) / d * v;
    f.vy = (p.y - f.y) / d * v;
  }
  /** Anything from the hatchet touching a body goes through here, so on-hit upgrades apply to every form. `spare` never finishes off someone mid-attack. */
  private slash(f: Foe, power: number, a: number, spray = false, light = spray, spare = false) {
    const { g, blade } = this, roll = g.rng.next(), s = blade.sever * Math.min(1, power + 0.1);
    const zone: Limb | 'body' = roll > s ? 'body' : f.kind === 'hound' ? 'leg' : roll < s * (blade.maim ? 0.28 : 0.22) ? 'head' : roll < s * 0.65 ? 'arm' : 'leg';
    const edge = this.fusions.edge(f, spray), { arms, legs } = f, stood = f.hp > 0;
    if (blade.bleed) f.bleed = Math.min(10 * blade.bleed, f.bleed + blade.bleed * Math.max(0.3, power));
    if (blade.spark) this.scorch(f, 2);
    if (!spray) this.tally.touches++;
    const { x, y } = f;
    // A beheading kills outright. The boss has heads to spare, so there it is a terrible wound instead.
    const n = (CUT + blade.add) * this.bladeGear.heft * blade.power * power * edge * (1 + (zone === 'body' ? 0 : blade.maim)) * (f.hooked > 0 ? 1 + 0.2 * blade.hook : 1), heads = zone === 'head' && power >= 0.5;
    g.damage(f, { n: !heads ? n : f.boss || f.prop?.boss ? n * BEHEAD : 99, a, zone, side: g.rng.range(-1, 1), blade: true, push: this.bladeGear.shove * Math.min(1, power), light, spare });
    if (!light && blade.sawyer && f.hp > 0) { const was = this.prey?.f === f ? this.prey : undefined; this.prey = { f, t: SAWYER.time, tick: was?.tick ?? SAWYER.tick, fury: this.waited || !!was?.fury }; }
    if (!light && f.stagger > 0 && !f.boss) f.stagger = Math.max(f.stagger, this.bladeGear.reel);
    this.fusions.cut(f, x, y, n, stood && (f.boss ? zone !== 'body' : f.arms !== arms || f.legs !== legs || (heads && f.hp <= 0)));
    if (blade.hook && !spray) this.pull(f, 0.8);
    if (blade.spray && !spray) this.spurt(f, x, y, a, power);
  }
  /** Blood thrown off a cut. It only ever starts from a body the blade has touched. */
  private spurt(from: Foe, x: number, y: number, a: number, power: number) {
    const { g, blade } = this, range = 58 + 12 * Math.min(4, blade.spray);
    this.tally.sprays++;
    g.emit({ t: 'fx', name: 'spray', x, y, a });
    for (const f of [...g.foes]) {
      const d = Math.hypot(f.x - x, f.y - y);
      if ((f !== from || f.boss) && d < range && (d < 14 || Math.abs(angleTo(a, Math.atan2(f.y - y, f.x - x))) < 0.75)) this.slash(f, power * (0.25 + 0.15 * blade.spray), a, true);
    }
  }

  // --- lasting effects. Each weapon keeps its own, so two at once always add up ---
  private splash(x: number, y: number) {
    this.tally.splashes++;
    const old = this.patches.find((q) => Math.hypot(q.x - x, q.y - y) < 22);
    if (old) { old.life = Math.max(old.life, 2.6); old.r = Math.min(38, old.r + 1); return; }
    if (this.patches.length >= MAX_PATCHES) this.patches.shift();
    this.patches.push({ x, y, r: 26, life: 3, tick: 0 });
  }
  private smoulder(dt: number) {
    const { g, gun } = this;
    for (const q of this.patches) {
      q.life -= dt;
      if ((q.tick -= dt) > 0) continue;
      q.tick = 0.2;
      for (const f of g.foes) if (Math.hypot(f.x - q.x, f.y - q.y) < q.r + (f.boss ? 30 : 6)) { f.burn = Math.max(f.burn, 0.8); f.heat = Math.max(f.heat, 0.8 + 0.8 * gun.pitch); }
    }
    this.patches = this.patches.filter((q) => q.life > 0);
  }
  private scorch(f: Foe, seconds: number) {
    if (f.scorch <= 0) this.g.emit({ t: 'fx', name: 'ignite', x: f.x, y: f.y });
    f.scorch = Math.max(f.scorch, seconds);
  }
  private afflict(dt: number) {
    const { g, blade } = this;
    for (const f of [...g.foes]) {
      f.rot = Math.max(0, f.rot - dt);
      // The hook's hold outlasts a swing, however slow that is, or the next cut would never feel it.
      f.hooked = Math.max(0, f.hooked - dt * Math.min(1, 0.8 / this.every));
      f.bleed = Math.max(0, f.bleed - dt * 0.7);
      f.burn = Math.max(0, f.burn - dt);
      f.scorch = Math.max(0, f.scorch - dt);
      if (f.burn <= 0) f.heat = 0;
      if (f.burn + f.scorch + f.bleed + f.barbs <= 0 || (f.ache -= dt) > 0) continue;
      f.ache = 0.25;
      if (f.scorch > 0.7) for (const o of g.foes) if (o !== f && o.scorch <= 0 && Math.hypot(o.x - f.x, o.y - f.y) < 34) this.scorch(o, f.scorch - 0.5);
      const gun = f.heat * 0.25 + f.barbs * 0.04, cut = f.bleed * 0.17 + (0.2 + 0.15 * blade.spark) * this.fusions.fire(f) * Number(f.scorch > 0);
      const hurt = (n: number, byBlade: boolean) => { if (n > 0) g.damage(f, { n, a: g.rng.range(0, TAU), zone: 'body', side: 0, blade: byBlade, dot: true }); };
      hurt(gun, false);
      hurt(cut, true);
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

  /** The hatchet drinks from the boss: one round for each swing that lands, however many times that swing cuts it. */
  private drink() {
    if (this.fed = this.bit) this.load();
    this.bit = false;
  }
  private load() {
    const n = Math.min(this.gunGear.refill, this.gunGear.capacity - this.ammo);
    if (n > 0) { this.ammo += n; this.g.emit({ t: 'ammo', n }); }
  }
  killed(f: Foe, blade: boolean) {
    this.fusions.killed(f, blade);
    if (blade) {
      this.roots.take(f);
      if (this.blade.harvest) { this.feeds = this.blade.fed; this.harvest = PRIMED + this.feeds - 1; }
      // The boss pays by the swing instead, so there is always a way to load the rifle once its crowd is dead.
      if (!f.boss) this.load();
    } else if (this.gun.shards && this.depth < 3 && this.bursts.length < MAX_BURSTS) this.bursts.push({ x: f.x, y: f.y, depth: this.depth + 1 });
  }
  /** Bodies burst a moment after they fall, and shards can set off a few more in turn. */
  private burst() {
    const { g, gun } = this;
    for (const b of this.bursts.splice(0)) {
      this.depth = b.depth;
      const n = gun.shards, turnBy = g.rng.range(0, TAU);
      for (let i = 0; i < n; i++) this.trace(b.x, b.y, turnBy + i * TAU / n, { kind: 'shard', range: 130, damage: (0.9 + gun.add * 0.3) * gun.power * gun.shardPower, push: 90 });
      g.emit({ t: 'fx', name: 'shatter', x: b.x, y: b.y });
    }
    this.depth = 0;
  }
  tints(weapon: 'rifle' | 'hatchet') { return this.owned.filter((id) => UPGRADES[id].weapon === weapon).map((id) => UPGRADES[id].tint); }
}
