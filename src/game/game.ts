import type { Load } from './holds';
import { Boards } from './boards';
import { Rng, angleTo, clamp, turn, TAU } from '../core/math';
import { Arena, CELL } from '../map/arena';
import { blockDistance, loftAt, type Gate, type Pt, type Station, type WorldMap } from '../map/world';
import { SEAM } from '../map/dig';
import { BRIM } from '../map/deck';
import { along, onFlight } from '../map/lofts';
import { clearing } from '../maps/clearing';
import { Arsenal } from './arsenal';
import { Shop } from './shop';
import { terms, type ContractId } from './contracts';
import { PARTS, type Part, type Use } from './parts';
import { CROWD, INFECTED, bossRound, canStart, connects, type Kind } from './infected';
import type { HaulSign, Job, Move } from './boss';
import type { DiverMove, DiverSign } from './diver';
import { ELITE_PAY, HASTENED, promote, type Elite } from './elites';

/** Everything the player is asking for this step. Keeps the rules free of touch code, so they can be tested alone. */
export interface Commands { mx: number; my: number; move: number; ax: number; ay: number; aim: number; fire: boolean; swap: boolean; dodge: boolean }
export const idle = (): Commands => ({ mx: 0, my: 0, move: 0, ax: 0, ay: 0, aim: 0, fire: false, swap: false, dodge: false });

export type Limb = 'head' | 'arm' | 'leg';
/** Things that happened, for sound and visuals to react to. The rules never touch either directly. */
export type Event =
  | { t: 'shot'; a: number; kick: number }
  | { t: 'fx'; name: 'beam' | 'breath' | 'rush' | 'spray' | 'ignite' | 'tear' | 'shatter' | 'heal'; x: number; y: number; a?: number }
  /** A trophy doing its part. */
  | { t: 'trophy'; what: 'stab' | 'roar' | 'saw' | 'maul' | 'lash' | 'boot' | 'bite'; x: number; y: number; a: number; /** Whom the biting things land on. */ on?: Foe }
  /** `clear` is the last of a round falling. `call` is the player making a noise to bring the next round on. */
  | { t: 'empty' | 'swap' | 'dodge' | 'death' | 'clear' | 'call' | 'escape' }
  | { t: 'swing'; hit: boolean }
  /** A heavy blade going up, how long before it falls, and the swing being thrown away in between. */
  | { t: 'raise'; time: number }
  | { t: 'fumble' }
  | { t: 'wound'; x: number; y: number; a: number; heavy: boolean }
  | { t: 'sever'; x: number; y: number; a: number; limb: Limb; kind: Kind }
  | { t: 'kill'; x: number; y: number; a: number; blade: boolean; head: boolean }
  | { t: 'ammo'; n: number }
  | { t: 'hurt'; a: number }
  | { t: 'strike'; x: number; y: number; a: number; hit: boolean }
  | { t: 'open'; gate: Gate }
  | { t: 'round'; n: number }
  | { t: 'haul'; what: HaulSign; move: Move; job?: Job; x: number; y: number; a: number }
  | { t: 'diver'; what: DiverSign; move: DiverMove; x: number; y: number; a: number }
  | { t: 'elite'; what: 'howl' | 'shriek'; x: number; y: number; kind: Kind }
  /** Something stuffed or wooden was struck. */
  | { t: 'thud'; x: number; y: number; a: number; heavy: boolean }
  /** A dead body going off. */
  | { t: 'burst'; x: number; y: number }
  /** The player has just come out on another floor of the map. */
  | { t: 'floor' }
  | { t: 'voice' | 'windup' | 'lunge' | 'rise'; x: number; y: number; kind: Kind };

export interface Foe {
  kind: Kind; x: number; y: number; vx: number; vy: number; a: number; hp: number; step: number; trait: number;
  /** Which limbs are still there, left then right. A Hound's forelegs count as arms. Losing either leg means crawling. */
  arms: [boolean, boolean]; legs: [boolean, boolean]; crawling: boolean; flash: number; stagger: number; windup: number; lunge: number; swipe: number; cool: number; risen: boolean;
  /** Lasting effects, in seconds or stacks. Either weapon can add them and the other can use them. */
  burn: number; heat: number; scorch: number; bleed: number; barbs: number; rot: number; hooked: number; ache: number;
  mode: number; clock: number; tx: number; ty: number;
  /** Where it last made headway, and how long ago. */
  sx: number; sy: number; stuck: number;
  /** A boss's own mind, which takes over from the ordinary rules. */
  boss?: Boss;
  /** Which of the packs it came with. */
  pack?: number;
  /** One extra move. */
  elite?: Elite;
  /** Time left hurried on by a shriek. */
  haste?: number;
  /** Not alive at all: something to practise on. It takes every hit an infected would, and does nothing else. */
  prop?: Prop;
  /** Following through a hatch: seconds until it is out the other side. */
  climb?: number;
  /** Moved by something else for now, such as while it swims to a barge. It can be hurt, but does nothing of its own and goes where it likes. */
  led?(f: Foe, dt: number): void;
}
/** What every boss has in common. Each lives in a file of its own, with its own moves. */
export interface Boss {
  /** 0 to 1 through the warning before a blow. */
  readonly coil: number;
  /** Uses stairs. One too large for them doesn't. */
  readonly climbs?: boolean;
  /** Tied to where it came from, so it is never set down somewhere else to save time. */
  readonly tied?: boolean;
  update(f: Foe, g: Game, dt: number): void;
  struck(f: Foe, g: Game, hit: Hit): void;
}
export interface Prop { /** Part of a boss, so a swing that lands on it counts as landing on him. */ boss?: boolean; update(f: Foe, g: Game, dt: number): void; struck(f: Foe, g: Game, hit: Hit): void }
const CLEAN = { burn: 0, heat: 0, scorch: 0, bleed: 0, barbs: 0, rot: 0, hooked: 0, ache: 0 };
export interface Hit {
  n: number; a: number; zone: Limb | 'body'; side: number; blade: boolean; push?: number;
  /** Damage over time: it never staggers, shoves or stops an attack. */
  dot?: boolean;
  /** A glancing blade hit: it wounds, but never staggers, shoves or stops an attack. */
  light?: boolean;
  /** Can't finish off someone already attacking, so what an upgrade does by itself never saves the player from a blow. */
  spare?: boolean;
  /** Takes a limb even though it isn't the hatchet. */
  cut?: boolean;
}
export interface Corpse { foe: Foe; x: number; y: number; a: number; head: boolean; whole: boolean; rise: number }

export const MAX_HP = 5;
export const MAX_ALIVE = 24;
/** How long the rest of a group has to join an attack. */
const JOIN = 0.14;
/** How long an infected spends springing forward, and how long it is left open afterwards. */
const LUNGE = 0.18, RECOVER = 0.45;
/** Walking away from where you face is slower, and so is walking while the hatchet is moving. */
const BACKPEDAL = 0.68, SWINGING = 0.5;
const SCRIP = { kill: 60, clear: 100 };
/** Seconds of quiet between rounds. */
export const REST = 30;
/** Once everyone has come and no more than this many are left, how long there is to finish them before the quiet starts without waiting. */
export const FEW = 3, GRACE = 15;
/** How long after being called they set out. */
const CALLED = 1.5;
/** How long before the quiet ends each howl goes up. */
export const HOWLS = [10, 6, 3] as const;
/** Anything this quick runs the player down rather than walking up. After one there is a longer wait. */
const QUICK = 150, AFTER_QUICK = 1.5;
/** Within this, an infected is on top of the player. While that many are, the next hold back, coming at this share of the pace. */
const CLOSE = 320, HELD = 0.35;
/** How many places are weighed up for one to come from. */
const PLACES = 4;
/** Rounds are spaced out in full up to the first of these, and less and less until the second, where they come in a heap again: by then a build has to be able to take it. */
const SPACED = 8, HEAPED = 15;
/** How many of the crowd may stand beside the boss. */
const COMPANY = 8;
const HURRY = 210;
/** How much more the picture keeps to a moving deck than to whoever walks about on it. */
const STEADY = 0.6;
/** Rounds when the fog closes in. It stays until the next one begins. */
export const fogRound = (round: number) => round > 0 && round % 5 === 0 && !bossRound(round);
/** How often something drops a bandage. */
const BANDAGE = 0.03;

export class Game {
  readonly rng: Rng;
  readonly arena: Arena;
  readonly player = { x: 0, y: 0, vx: 0, vy: 0, a: 0, step: 0, hp: MAX_HP, safe: 0, dodge: 0, dodgeCool: 0, da: 0, drag: 0, rush: 0, rushA: 0, rushSpeed: 0, tow: 0, towSpeed: 0 };
  weapon: 'rifle' | 'hatchet' = 'rifle';
  readonly arsenal = new Arsenal(this);
  readonly shop = new Shop(this);
  bandages: { x: number; y: number }[] = [];
  /** Contracts taken on for this run, and what they add up to. */
  contracts: readonly ContractId[] = [];
  terms = terms([]);
  /** Health the infection has been given. It never comes back. */
  given = 0;
  /** A run for trying things out, which earns nothing. */
  testing = false;
  scrip = 0;
  kills = 0;
  round = 0;
  toSpawn = 0;
  rest = 2;
  over = false;
  /** Got out alive. */
  escaped = false;
  /** Whether the flashlight is switched on. */
  lit = true;
  /** Riding in something, so there is nobody on foot to draw. */
  aboard = false;
  /** Set while something is carried. He can still walk, aim and dodge, but the weapon stays on his back. */
  load?: Load;
  /** Where he will be shortly, while something is carrying him there. The infected make for it. */
  bound?: Pt;
  /** From 0 to 1, how far the picture has faded to black. */
  dim = 0;
  readonly parts: Part[];
  readonly boards: Boards;
  /** Nobody comes: no rounds and no infected. */
  calm = false;
  /** Sends a single infected at a time instead of rounds. */
  solo = false;
  time = 0;
  foes: Foe[] = [];
  corpses: Corpse[] = [];
  readonly noise = { x: 0, y: 0, loud: 0, age: 9 };
  /** Set while thunder is loud enough that nothing can hear the player. */
  deafened = false;
  events: Event[] = [];
  /** Half the visible area, so nothing ever appears in view. */
  view = { hw: 437, hh: 201 };
  private spawnClock = 0;
  /** Something other than the rounds is sending the crowd, which then comes as fast as it can. */
  siege = false;
  /** How long there have only been a few left, and whether the quiet began with some of them still about. */
  private dawdled = 0;
  private strays = false;
  /** Time left for others to join the attack that just began, and the pause once it is over. */
  private wave = 0;
  private lull = 0;
  private navClock = 0;
  private voiceClock = 2;

  /** Whether the aim is helped along. */
  helped = true;
  constructor(seed: number, startRound = 1, map: (rng: Rng) => WorldMap = clearing, parts = PARTS) {
    this.rng = new Rng(seed);
    this.arena = new Arena(map(this.rng));
    this.player.x = this.arena.map.start.x;
    this.player.y = this.arena.map.start.y;
    this.skipTo(startRound);
    this.boards = new Boards(this);
    this.parts = parts.map((make) => make(this));
    this.arena.flood(this.player.x, this.player.y);
  }
  /** Starts at a later round, with what the earlier ones would have paid. Only before the run begins. */
  skipTo(round: number) {
    this.round = round - 1;
    this.scrip = 0;
    for (let r = 1; r < round; r++) this.scrip += Game.size(r) * SCRIP.kill + SCRIP.clear;
  }
  emit(e: Event) { this.events.push(e); }
  /** Takes on contracts. Only before the run begins. */
  sign(ids: readonly ContractId[]) {
    this.contracts = ids;
    this.terms = terms(ids);
    if (this.terms.dark) this.lit = false;
  }
  /** The most health there can be now. */
  get fit() { return MAX_HP - this.given; }
  /** Gives one health to the infection for good. The last can't be given. */
  give() {
    if (this.fit <= 1) return false;
    this.given++;
    this.player.hp = Math.min(this.player.hp, this.fit);
    return true;
  }
  /** What a way through costs on this run, given its plain price. */
  toll(price: number) { return price * this.terms.toll; }
  /** Whether the fog has closed in. */
  get thick() { return !this.solo && (fogRound(this.round) || (this.terms.fog && this.round > 0 && !bossRound(this.round))); }
  get healthy() { return this.player.hp >= this.fit; }
  heal(n: number) {
    const p = this.player;
    p.hp = Math.min(this.fit, p.hp + n);
    this.emit({ t: 'fx', name: 'heal', x: p.x, y: p.y });
  }
  /** The station within arm's reach, if any. */
  get near(): Station | undefined {
    if (this.boards.urgent) return undefined;
    const p = this.player;
    return this.arena.stations.find((s) => Math.hypot(s.x - p.x, s.y - p.y) < 62);
  }
  /** The blockage within arm's reach, if any. */
  get barrier(): Gate | undefined {
    if (this.boards.urgent) return undefined;
    const p = this.player;
    return this.arena.gates.find((q) => q.blocks.some((b) => blockDistance(b, p.x, p.y) < 40));
  }
  /** What a part offers here, if no station or blockage is in reach. */
  get offer(): Use | undefined {
    if (this.near || this.barrier) return undefined;
    // Boards are nearly everywhere, so anything rarer comes first, unless he is trying to get out past them.
    if (!this.boards.urgent) for (const q of this.parts) { const use = q !== this.boards && q.use?.(); if (use) return use; }
    return this.parts.includes(this.boards) ? this.boards.use() : undefined;
  }
  get status() { for (const q of this.parts) { const s = q.status?.(); if (s) return s; } return undefined; }
  /** Ends the run alive. */
  escape() { if (this.over) return; this.over = this.escaped = true; this.emit({ t: 'escape' }); }
  /** Pays to clear the blockage in reach. */
  unblock() {
    const gate = this.barrier;
    if (!gate || this.scrip < this.toll(gate.price)) return false;
    this.scrip -= this.toll(gate.price);
    this.arena.open(gate);
    this.navClock = 0;
    this.emit({ t: 'open', gate });
    return true;
  }

  update(dt: number, c: Commands) {
    if (this.over) return;
    this.time += dt;
    this.noise.age += dt;
    this.arsenal.update(dt);
    this.movePlayer(dt, c);
    if ((this.navClock -= dt) <= 0) {
      this.seek();
      this.navClock = 0.2;
      for (const f of this.foes) this.regroup(f);
    }
    this.runRound(dt);
    for (const q of this.parts) q.update?.(dt);
    this.wave = Math.max(0, this.wave - dt);
    this.lull = this.attackers() ? Game.lull(this.round) : Math.max(0, this.lull - dt);
    for (const f of this.foes) this.moveFoe(f, dt);
    this.separate();
    for (const k of this.corpses) if (k.whole && k.rise > 0 && (k.rise -= dt) <= 0) this.raise(k);
    if ((this.voiceClock -= dt) <= 0 && this.foes.length && !this.calm) {
      const f = this.foes[Math.floor(this.rng.next() * this.foes.length)];
      this.emit({ t: 'voice', x: f.x, y: f.y, kind: f.kind });
      this.voiceClock = this.rng.range(0.5, 1.8);
    }
  }

  // --- player ---
  private movePlayer(dt: number, c: Commands) {
    const p = this.player;
    p.safe = Math.max(0, p.safe - dt);
    p.drag = Math.max(0, p.drag - dt);
    p.dodge = Math.max(0, p.dodge - dt);
    p.rush = Math.max(0, p.rush - dt);
    p.tow = Math.max(0, p.tow - dt);
    p.dodgeCool = Math.max(0, p.dodgeCool - dt);
    if (c.swap && !this.load) {
      this.weapon = this.weapon === 'rifle' ? 'hatchet' : 'rifle';
      const w = this.arsenal;
      w.cool = Math.min(Math.max(w.cool, 0.12), 0.2);
      w.tear();
      this.emit({ t: 'swap' });
    }
    if (c.dodge && p.dodgeCool <= 0) {
      p.da = c.move ? Math.atan2(c.my, c.mx) : p.a + Math.PI;
      p.dodge = 0.2;
      p.rush = 0;
      p.dodgeCool = 0.75;
      p.safe = Math.max(p.safe, 0.26);
      this.emit({ t: 'dodge' });
    }
    if (p.dodge > 0) {
      p.vx = Math.cos(p.da) * 430;
      p.vy = Math.sin(p.da) * 430;
    } else if (p.rush > 0) {
      p.vx = Math.cos(p.rushA) * p.rushSpeed;
      p.vy = Math.sin(p.rushA) * p.rushSpeed;
    } else {
      const k = Math.min(1, dt * 14), back = c.aim > 0 && Math.cos(p.a) * c.mx + Math.sin(p.a) * c.my < -0.3;
      const speed = 150 * c.move * (back ? BACKPEDAL : 1) * (p.drag > 0 ? SWINGING : 1);
      const tow = p.tow > 0 ? p.towSpeed : 0;
      p.vx += (c.mx * speed + Math.cos(p.a) * tow - p.vx) * k;
      p.vy += (c.my * speed + Math.sin(p.a) * tow - p.vy) * k;
    }
    const footing = this.arena.footing(p.x, p.y);
    p.x += p.vx * dt * footing;
    p.y += p.vy * dt * footing;
    this.arena.push(p, 12);
    const pace = Math.hypot(p.vx, p.vy);
    p.step += pace * dt * 0.07;
    if (pace > 110) this.makeNoise(110);

    const starting = c.fire && !this.load && this.arsenal.cool <= 0 && p.dodge <= 0, on = this.arsenal.beaming;
    let facing = true;
    if (c.aim) {
      // An attack always goes where it is pointed. It whips round first, and never starts halfway through a turn.
      const to = this.assist(Math.atan2(c.ay, c.ax));
      p.a = turn(p.a, to, dt * (starting && !on ? 60 : 16));
      facing = on || Math.abs(angleTo(p.a, to)) < 0.05;
    } else if (c.move) p.a = turn(p.a, Math.atan2(c.my, c.mx), dt * 7);
    if (starting && facing) this.arsenal.attack();
    if (!this.healthy) for (const b of this.bandages) if (Math.hypot(b.x - p.x, b.y - p.y) < 24) { this.bandages.splice(this.bandages.indexOf(b), 1); this.heal(1); break; }
  }
  makeNoise(loud: number) {
    const n = this.noise;
    if (this.deafened) return;
    if (n.age < 0.1 && n.loud > loud) return;
    Object.assign(n, { x: this.player.x, y: this.player.y, loud, age: 0 });
  }
  /** Bends the aim toward a target already close to the line of attack. */
  private assist(a: number) {
    if (!this.helped) return a;
    const p = this.player, blade = this.weapon === 'hatchet', charge = blade && this.arsenal.blade.form === 'rush';
    // A charge takes the player with it, so it is bent no more than a shot is.
    let best = blade && !charge ? 0.6 : 0.2, out = a;
    for (const f of this.foes) {
      const d = Math.hypot(f.x - p.x, f.y - p.y), diff = angleTo(a, Math.atan2(f.y - p.y, f.x - p.x));
      if (d < (blade ? (charge ? 150 : 34 + this.arsenal.bladeGear.reach) : 420) && Math.abs(diff) < best) { best = Math.abs(diff); out = a + diff * 0.7; }
    }
    return out;
  }
  /** Hacks apart any whole body inside an area, so it can't get up again. */
  chopBodies(inside: (x: number, y: number) => boolean, a: number) {
    let hit = false;
    for (const k of this.corpses) if (k.whole && inside(k.x, k.y)) {
      hit = true;
      k.whole = false;
      const limb = k.foe.trait < 0.5 ? 'arm' : 'leg', side = Math.floor(k.foe.trait * 10) % 2;
      k.foe[limb === 'arm' ? 'arms' : 'legs'] = [side !== 0, side !== 1];
      this.emit({ t: 'sever', x: k.x, y: k.y, a, limb, kind: k.foe.kind });
    }
    return hit;
  }

  // --- damage ---
  damage(f: Foe, hit: Hit) {
    let { n, a, zone, side, blade, push = 190, dot, light, spare, cut: rip } = hit;
    if (f.prop) { f.prop.struck(f, this, { n, a, zone, side, blade, push, dot, light }); return; }
    if (f.boss) { f.boss.struck(f, this, { n, a, zone, side, blade, push, dot, light }); return; }
    if (f.hp <= 0) return;
    const { limb } = INFECTED[f.kind];
    if (limb && zone !== 'head') zone = zone === 'body' ? zone : limb;
    f.hp -= spare && (f.windup > 0 || f.lunge > 0) ? Math.min(n, f.hp - 0.1) : n;
    if (!dot) {
      f.flash = 0.09;
    }
    if (!dot && !light) {
      // Once an attack has begun a blade only stops it by killing. A bullet always does.
      const committed = blade && (f.windup > 0 || f.lunge > 0);
      if (!committed) {
        f.stagger = Math.max(f.stagger, blade ? 0.26 : 0.18);
        f.windup = f.lunge = 0;
      }
      const shove = committed ? Math.min(25, push) : push;
      f.vx += Math.cos(a) * shove;
      f.vy += Math.sin(a) * shove;
    }
    if (!dot || f.hp <= 0) this.emit({ t: 'wound', x: f.x, y: f.y, a, heavy: zone === 'head' });
    const cut = blade || rip || f.hp <= 0;
    let headless = false;
    if ((zone === 'arm' || zone === 'leg') && cut) {
      // Exactly one limb comes off for each one thrown, and the body keeps the rest.
      const from = zone === 'arm' ? 'arms' : 'legs', i = side < 0 ? 0 : 1, lost = f[from][i] ? i : f[from][1 - i] ? 1 - i : -1;
      if (lost >= 0) {
        f[from] = [f[from][0] && lost !== 0, f[from][1] && lost !== 1];
        if (zone === 'leg') f.crawling = true;
        this.emit({ t: 'sever', x: f.x, y: f.y, a, limb: zone, kind: f.kind });
      }
    } else if (zone === 'head' && f.hp <= 0) {
      headless = true;
      this.emit({ t: 'sever', x: f.x, y: f.y, a, limb: 'head', kind: f.kind });
    }
    const left = Math.max(0, -f.hp);
    if (f.hp <= 0) this.kill(f, a, blade, headless, blade && !dot && !light);
    INFECTED[f.kind].struck?.(f, this, hit, left);
  }
  kill(f: Foe, a: number, blade: boolean, headless: boolean, gap = blade) {
    this.foes.splice(this.foes.indexOf(f), 1);
    this.kills++;
    const def = INFECTED[f.kind];
    if (!f.risen) this.scrip += SCRIP.kill * (def.worth ?? 1) * this.terms.pay + (f.elite ? ELITE_PAY : 0);
    this.arsenal.killed(f, blade);
    if (this.rng.chance(BANDAGE * (def.worth ?? 1))) this.bandages.push({ x: f.x, y: f.y });
    // The body goes down into the ones beside it, so a kill from the swing itself opens a gap. Attacks already under way still come.
    const held = this.arsenal.bladeGear;
    if (gap) for (const o of this.foes) {
      if (Math.hypot(o.x - f.x, o.y - f.y) > held.gap || o.windup > 0 || o.lunge > 0) continue;
      o.stagger = Math.max(o.stagger, held.daze);
      const out = Math.atan2(o.y - this.player.y, o.x - this.player.x);
      o.vx += Math.cos(out) * 90;
      o.vy += Math.sin(out) * 90;
    }
    const whole = !headless && !f.led && !f.crawling && f.arms[0] && f.arms[1] && f.kind !== 'hound' && !def.stays && !f.boss && !f.risen && f.burn + f.scorch <= 0;
    this.corpses.push({ foe: f, x: f.x, y: f.y, a: f.a, head: !headless, whole, rise: whole && this.rng.chance(0.6) ? this.rng.range(9, 18) : 0 });
    this.emit({ t: 'kill', x: f.x, y: f.y, a, blade, head: headless });
    def.fallen?.(f, this);
  }
  private raise(k: Corpse) {
    if (this.foes.length >= MAX_ALIVE) { k.rise = 2; return; }
    this.corpses.splice(this.corpses.indexOf(k), 1);
    const def = INFECTED[k.foe.kind];
    this.foes.push({ ...k.foe, ...CLEAN, x: k.x, y: k.y, vx: 0, vy: 0, a: k.a, hp: def.hp * 0.6, arms: [true, true], legs: [true, true], risen: true, elite: undefined, haste: 0, stagger: 0.7, windup: 0, lunge: 0, swipe: 0, cool: 0.5, flash: 0 });
    this.emit({ t: 'rise', x: k.x, y: k.y, kind: k.foe.kind });
  }

  // --- infected ---
  /** How many may be attacking at the same moment. This, more than numbers, is what makes later rounds dangerous. */
  static pressure(round: number) { return Math.min(8, 2 + Math.floor(round / 2)); }
  /** A group attacks together and then hangs back together. The pause is the opening to step in, and it shrinks as rounds go on. */
  static lull(round: number) { return Math.max(0.5, 1.3 - round * 0.08); }
  mayAttack() { return this.wave > 0 ? this.attackers() < Game.pressure(this.round) : this.lull <= 0; }
  attackers() { return this.foes.reduce((n, f) => n + (f.windup > 0 || f.lunge > 0 ? 1 : 0), 0); }
  /** Begins an attack's warning. */
  windUp(f: Foe, length: number) {
    f.windup = length;
    if (this.wave <= 0) this.wave = JOIN;
    // Plants its feet, so the warning is a real chance to step away.
    f.vx *= 0.25;
    f.vy *= 0.25;
    this.emit({ t: 'windup', x: f.x, y: f.y, kind: f.kind });
  }
  private moveFoe(f: Foe, dt: number) {
    const def = INFECTED[f.kind], p = this.player;
    f.flash = Math.max(0, f.flash - dt);
    f.cool = Math.max(0, f.cool - dt);
    f.swipe = Math.max(0, f.swipe - dt);
    if (f.led) { f.led(f, dt); return; }
    if (f.prop) { f.prop.update(f, this, dt); return; }
    if (f.boss) { f.boss.update(f, this, dt); return; }
    if (f.haste) f.haste = Math.max(0, f.haste - dt);
    if (f.elite?.update(f, this, dt)) return;
    const own = def.act?.(f, this, dt);
    let want = own ?? { a: f.a, speed: 0 };
    if (f.stagger > 0) f.stagger -= dt;
    else if (own) { /* Its own mind has seen to everything. */ }
    else if (f.windup > 0) {
      if ((f.windup -= dt) <= 0 && !this.boards.grab(f)) {
        f.cool = 0.8;
        // The direction locks here, so a sidestep or a step back beats it.
        f.a = Math.atan2(p.y - f.y, p.x - f.x);
        f.lunge = LUNGE;
        this.emit({ t: 'lunge', x: f.x, y: f.y, kind: f.kind });
      }
    } else {
      want = def.move(f, this, dt);
      // Nothing starts a blow that would land while the player is still protected: every blow that connects counts.
      if (f.cool <= 0 && this.mayAttack() && p.safe < def.windup && canStart(f, this)) {
        this.windUp(f, def.windup);
        want = { a: want.a, speed: 0 };
      }
      if (Math.hypot(p.x - f.x, p.y - f.y) < def.radius + 13) want.speed = 0;
    }
    want = this.boards.meet(f, want, dt);
    if (f.lunge > 0 && !own) {
      f.vx = Math.cos(f.a) * def.lunge * (f.crawling ? 0.5 : 1) / LUNGE;
      f.vy = Math.sin(f.a) * def.lunge * (f.crawling ? 0.5 : 1) / LUNGE;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      this.arena.push(f, def.radius, true);
      const hit = connects(f, this) && p.safe <= 0;
      f.lunge -= dt;
      if (hit || f.lunge <= 0) {
        f.lunge = 0;
        f.swipe = 0.16;
        f.cool = 0.9;
        f.stagger = RECOVER;
        f.vx *= 0.2;
        f.vy *= 0.2;
        this.emit({ t: 'strike', x: f.x, y: f.y, a: f.a, hit });
        if (hit) this.hurt(def.damage, Math.atan2(p.y - f.y, p.x - f.x));
      }
      return;
    }
    let speed = want.speed * (f.crawling ? 0.42 : 1) * (1 + Math.min(0.6, this.round * 0.03));
    if (speed && f.haste) speed += HASTENED;
    speed *= this.arsenal.roots.slow(f);
    // The last of a round hurry until they come into view, so nobody has to go looking for them.
    if (want.speed && this.ending && !this.seen(f)) speed = Math.max(speed, HURRY);
    const k = Math.min(1, dt * 7);
    f.vx += (Math.cos(want.a) * speed - f.vx) * k;
    f.vy += (Math.sin(want.a) * speed - f.vy) * k;
    const footing = this.arena.footing(f.x, f.y, true);
    f.x += f.vx * dt * footing;
    f.y += f.vy * dt * footing;
    if (speed > 1) f.a = turn(f.a, want.a, dt * 7);
    else if (f.windup > 0 && !own) f.a = turn(f.a, Math.atan2(p.y - f.y, p.x - f.x), dt * 9);
    f.step += Math.hypot(f.vx, f.vy) * dt * 0.08 + dt * 0.6;
    // Going nowhere for a while means it is wedged behind something, so it clambers over.
    if (Math.hypot(f.x - f.sx, f.y - f.sy) > 40 || Math.hypot(f.x - p.x, f.y - p.y) < 90) { f.sx = f.x; f.sy = f.y; f.stuck = 0; } else f.stuck += dt;
    this.arena.push(f, def.radius, true, f.stuck > 2.5 || this.boards.slips(f));
  }
  private separate() {
    for (let i = 0; i < this.foes.length; i++) for (let j = i + 1; j < this.foes.length; j++) {
      const a = this.foes[i], b = this.foes[j], dx = b.x - a.x, dy = b.y - a.y, min = INFECTED[a.kind].radius + INFECTED[b.kind].radius;
      const d = Math.hypot(dx, dy);
      if (d >= min || d === 0 || a.prop?.boss || b.prop?.boss || a.led || b.led) continue;
      const m = (min - d) * 0.25 / d;
      // The boss shoulders everyone else aside.
      if (a.boss || b.boss) { const k = m * (a.boss ? 2 : -2), o = a.boss ? b : a; o.x += dx * k; o.y += dy * k; continue; }
      a.x -= dx * m; a.y -= dy * m; b.x += dx * m; b.y += dy * m;
    }
  }
  hurt(n: number, a: number) {
    const p = this.player;
    if (p.safe > 0) return;
    p.hp = Math.max(0, p.hp - n);
    p.safe = 0.9;
    this.arsenal.fumble();
    p.vx += Math.cos(a) * 260;
    p.vy += Math.sin(a) * 260;
    this.emit({ t: 'hurt', a });
    // A hit throws everything close back a step, which leaves one clear moment to get away.
    for (const f of this.foes) {
      const d = Math.hypot(f.x - p.x, f.y - p.y);
      if (d > 75 || f.boss) continue;
      const out = Math.atan2(f.y - p.y, f.x - p.x);
      f.windup = f.lunge = 0;
      f.stagger = Math.max(f.stagger, 0.35);
      f.vx += Math.cos(out) * 170;
      f.vy += Math.sin(out) * 170;
    }
    if (p.hp === 0) { this.over = true; this.emit({ t: 'death' }); }
  }

  // --- rounds ---
  /** The boss comes with half a crowd. */
  static size(round: number) { return Math.round((5 + round * 2.6) * (bossRound(round) ? 0.5 : 1)); }
  private runRound(dt: number) {
    if (this.calm) return;
    // One at a time, with a breather between.
    if (this.solo) {
      if (this.foes.length) this.rest = 2.5;
      else if ((this.rest -= dt) <= 0) this.spawn((['shambler', 'runner', 'hound', 'listener'] as const)[this.kills % 4]);
      return;
    }
    if (this.rest > 0) {
      if (this.strays && !this.held && !this.foes.length) this.cleared();
      if ((this.rest -= dt) > 0) return;
      this.round++;
      this.dawdled = 0;
      this.strays = false;
      this.toSpawn = Math.round(Game.size(this.round) * this.terms.crowd);
      this.spawnClock = 0.4;
      this.emit({ t: 'round', n: this.round });
    }
    if (this.toSpawn > 0 && this.foes.length < (bossRound(this.round) ? COMPANY : MAX_ALIVE) && (this.spawnClock -= dt * (this.crowded ? 1 - (1 - HELD) * this.spread : 1)) <= 0) {
      const n = this.foes.length;
      this.spawn();
      this.spawnClock = this.gap(this.foes[n]);
    } else if (this.toSpawn === 0 && this.foes.length === 0) {
      this.rest = REST * this.terms.rest;
      this.cleared();
    } else if (this.toSpawn === 0 && !this.held && this.foes.length <= FEW && !this.foes.some((f) => f.boss) && (this.dawdled += dt) >= GRACE) {
      // Keeping a few alive buys no more time than this. The next round comes on top of them.
      this.rest = REST * this.terms.rest;
      this.strays = true;
    }
  }
  /** The last of a round has fallen. */
  private cleared() {
    this.strays = false;
    this.scrip += SCRIP.clear;
    this.emit({ t: 'clear' });
  }
  /** An escape is under way and keeps its own time. */
  private get held() { return this.siege || !!this.deck; }
  /** Between one round and the next. */
  get quiet() { return !this.calm && !this.solo && !this.over && !this.held && !this.aboard && this.round > 0 && this.rest > 0; }
  /** Whether the next round can be brought on early. */
  get waiting() { return this.quiet && this.rest > CALLED; }
  /** Makes enough noise to bring them. */
  call() {
    if (!this.waiting) return false;
    this.rest = CALLED;
    this.makeNoise(900);
    this.emit({ t: 'call' });
    return true;
  }
  /** How far arrivals are kept apart just now, from not at all to fully. */
  private get spread() { return this.siege ? 0 : clamp((HEAPED - this.round) / (HEAPED - SPACED), 0, 1); }
  /** The wait before the next one. Rounds are as big as ever, but they come in a stream rather than a heap. */
  private gap(last?: Foe) {
    const { spread } = this, quick = last && INFECTED[last.kind].speed >= QUICK;
    return this.rng.range(0.5 + 0.4 * spread, 1.5 + 0.2 * spread) * Math.max(0.35, 1 - this.round * 0.04) * (quick ? 1 + (AFTER_QUICK - 1) * spread : 1);
  }
  /** How many may be close by before the rest hold back. */
  static handful(round: number) { return 3 + Math.floor(round / 2); }
  private get crowded() {
    if (!this.spread) return false;
    const p = this.ground(this.player);
    return this.foes.reduce((n, f) => { const q = this.ground(f); return n + (Math.hypot(q.x - p.x, q.y - p.y) < CLOSE ? 1 : 0); }, 0) >= Game.handful(this.round);
  }
  /** Roughly how many seconds away one is. */
  private due(kind: Kind, at: Pt) { return this.arena.steps(at.x, at.y) * CELL / INFECTED[kind].speed; }
  /** Somewhere for one to come from, so that it neither arrives with the others nor makes a second quick one from another side. */
  private entry(kind: Kind) {
    const { radius, speed } = INFECTED[kind];
    // Nobody to keep it apart from.
    if (!this.foes.length) return this.hidden(radius);
    const p = this.ground(this.player), side = (q: Pt) => Math.atan2(q.y - p.y, q.x - p.x);
    const due = this.foes.map((f) => this.due(f.kind, f)), quick = speed >= QUICK ? this.foes.filter((f) => INFECTED[f.kind].speed >= QUICK).map((f) => side(this.ground(f))) : [];
    let best: Pt | undefined, most = -Infinity;
    for (let i = 0; i < PLACES; i++) {
      const at = this.hidden(radius);
      if (!at) continue;
      const t = this.due(kind, at), a = side(at);
      const score = Math.min(3, ...due.map((d) => Math.abs(d - t))) - 2 * Math.max(0, ...quick.map((b) => Math.abs(angleTo(a, b)) - 0.8));
      if (score > most) { most = score; best = at; }
    }
    return best;
  }
  private packs = 0;
  /** Brings one in: out of view somewhere near, unless it is told where. */
  spawn(only?: Kind, where?: Pt) {
    const { rng } = this;
    const kinds = (this.arena.map.cast?.crowd ?? CROWD)
      .filter((k) => this.foes.filter((f) => f.kind === k).length < INFECTED[k].limit(this.round) && (!INFECTED[k].pack || this.foes.length + INFECTED[k].pack!.size <= MAX_ALIVE))
      .map((item) => ({ item, weight: INFECTED[item].weight(this.round) }));
    const kind = only ?? rng.weighted(kinds), def = INFECTED[kind];
    const at = where ?? def.place?.(this) ?? (this.spread ? this.entry(kind) : this.hidden(def.radius)), { size, cost } = def.pack ?? { size: 1, cost: 1 };
    if (at) {
      const first = this.foes.length;
      this.add(kind, at);
      for (let i = 1; i < size; i++) {
        // Spread about, but never so far that one of them would be made in view.
        const by = { x: at.x + rng.range(-20, 20), y: at.y + rng.range(-20, 20) };
        if (!where) this.arena.push(by, def.radius, true);
        this.add(kind, this.seen(by) ? { ...at } : by);
      }
      if (def.pack) { this.packs++; for (const f of this.foes.slice(first)) f.pack = this.packs; }
      this.toSpawn = Math.max(0, this.toSpawn - cost);
    }
  }
  private add(kind: Kind, at: Pt) {
    const { rng } = this, def = INFECTED[kind];
    this.foes.push({
      kind, ...at, vx: 0, vy: 0, a: rng.range(0, TAU), hp: def.hp * (1 + Math.max(0, this.round - 4) * 0.06), step: rng.range(0, 9), trait: rng.next(),
      arms: [true, true], legs: [true, true], crawling: false, flash: 0, stagger: 0, windup: 0, lunge: 0, swipe: 0, cool: 0, risen: false, mode: 0, clock: rng.range(0.2, 1.5), tx: 0, ty: 0, sx: 0, sy: 0, stuck: 0, ...CLEAN,
    });
    if (!def.plain) promote(this.foes[this.foes.length - 1], this);
  }
  /** Whether the player is under the map rather than on it. */
  get below() { const { below } = this.arena.map; return !!below && this.player.y > below.y; }
  /** The part of the world the player's floor takes up, from top to bottom. */
  get floor() { const { arena } = this, { over } = arena.map; if (over) return { y: 0, h: over.y }; const y = arena.map.below?.y; return y === undefined ? { y: 0, h: arena.h } : this.below ? { y: y + SEAM, h: arena.h - y - SEAM } : { y: 0, h: y }; }
  private seek() { const to = this.bound ?? this.player; this.arena.flood(to.x, to.y); }
  /** The upper floor the player is on. */
  get loft() { return loftAt(this.arena.map, this.player); }
  /** What an upper floor stands over at some point of it. Points on the ground stay where they are. */
  ground(q: Pt): Pt { const l = loftAt(this.arena.map, q); return l ? { x: q.x - l.dx, y: q.y - l.dy } : q; }
  /** The upper floor in view: his own, or the one at the top of the stairs he is on. */
  get aloft() {
    const { over } = this.arena.map;
    if (!over) return undefined;
    const s = over.stairs.find((q) => onFlight(along(q, this.player.x, this.player.y)));
    return this.loft ?? (s && over.floors[s.loft]);
  }
  /** Sends everyone left on another floor to find a way to this one, at once. */
  resettle() { this.seek(); for (const f of this.foes) this.regroup(f); }
  /** What the picture is held on: the player, or on a moving deck mostly the deck, so that it stays still under him. */
  get focus(): Pt {
    const at = this.ground(this.player), deck = this.deck;
    if (!deck) return at;
    const k = deck.held * STEADY;
    return { x: at.x + (deck.cx - deck.dx - at.x) * k, y: at.y + (deck.cy - deck.dy - at.y) * k };
  }
  /** How far past the river's edge of the map the picture may follow him. */
  get slack() { return (this.deck?.held ?? 0) * (BRIM - 10); }
  /** The deck the player is riding on. */
  get deck() { const deck = this.arena.map.over?.deck; return deck && this.loft === deck ? deck : undefined; }
  /** Whether a spot is on screen or just off its edge, allowing for the camera stopping at the edge of the world. */
  seen(q: { x: number; y: number }) {
    const { arena, view, floor: { y, h } } = this, p = this.focus, on = loftAt(arena.map, q);
    if (on) { if (on !== this.aloft) return false; q = this.ground(q); }
    return Math.abs(q.x - (this.deck ? p.x : clamp(p.x, view.hw, arena.w - view.hw))) < view.hw + 60 && Math.abs(q.y - clamp(p.y, y + view.hh - this.slack, y + h - view.hh + this.slack)) < view.hh + 60;
  }
  /** A spot out of view, no more than so many steps' walk away. */
  hidden(radius: number, steps = 110) {
    const { rng, arena } = this, p = this.ground(this.player), foot = arena.map.over?.y ?? arena.h;
    for (let i = 0; i < 60; i++) {
      const at = { x: rng.range(Math.max(24, p.x - 780), Math.min(arena.w - 24, p.x + 780)), y: rng.range(Math.max(24, p.y - 780), Math.min(foot - 24, p.y + 780)) };
      if (this.seen(at) || Math.hypot(at.x - p.x, at.y - p.y) > 780 || arena.steps(at.x, at.y) > steps) continue;
      arena.push(at, radius, true);
      if (!this.seen(at)) return at;
    }
    return undefined;
  }
  /** Once these are all that is left of a round, they stop dawdling. */
  get ending() { return this.toSpawn === 0 && this.foes.length <= 4; }
  /** Anything far behind finds another way round, but never while it could be seen going. */
  private regroup(f: Foe) {
    if (f.prop || f.led || f.boss?.tied || f.climb !== undefined || this.seen(f)) return;
    const far = this.arena.steps(f.x, f.y), here = this.ground(f), p = this.ground(this.player);
    if (f.stuck < 6 && far <= (this.ending ? 75 : 130) && Math.hypot(here.x - p.x, here.y - p.y) < 1500) return;
    const at = this.hidden(INFECTED[f.kind].radius, this.ending ? 60 : 110);
    if (at) Object.assign(f, at, { vx: 0, vy: 0, stuck: 0 });
  }
}
