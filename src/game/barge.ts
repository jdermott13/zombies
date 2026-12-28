import type { Sound } from '../core/audio';
import { Rng, clamp, turn } from '../core/math';
import { BRINK, CLEAR, HULL, beam, channel, onDeck } from '../map/deck';
import { blockDistance, loftAt, type Block, type Deck, type Pt } from '../map/world';
import { place, type Art } from './art';
import type { Foe, Game } from './game';
import { INFECTED, type Kind } from './infected';
import type { Canvas, Part, Use } from './parts';
import { hook, lying } from './river';
import { Scenery } from './scenery';
import { CLIMB } from './tunnels';

/** The way out by river: when it floats, what cutting it loose costs, and how long the ride to the bend is. */
export const BARGE = { round: 15, price: 5000, ride: 180 };
/** They come in surges, with a breather after each. */
export const SURGE = 44, BREATHER = 14;
/** Most aboard or on their way in each surge. The deck is small, so it takes far fewer than open ground. */
export const CROWD = [8, 10, 12];
/** Who can swim, and how likely each is to come. */
const SWIMMERS: readonly { item: Kind; weight: number; most: number }[] = [
  { item: 'shambler', weight: 9, most: 9 }, { item: 'drowned', weight: 7, most: 5 }, { item: 'runner', weight: 4, most: 3 }, { item: 'listener', weight: 1.5, most: 1 }, { item: 'rat', weight: 1.2, most: 6 }, { item: 'hooker', weight: 1, most: 1 },
];
const REACH = 94;
/** Seconds the jump aboard takes, and how long nothing can touch him after it. */
const LEAP = 0.5, FOOTING = 1;
/** How fast it drifts, how long it takes to get there, and how quickly it can move across the river. */
const DRIFT = 26, GATHER = 7, ACROSS = 0.42;
/** How far its middle keeps from the bank, and how much more when loose logs are up. */
const OFFING = 150, LOGS = 45;
/** Hands on the side, in full view, before anyone comes over it, and then coming over. */
export const GRIP = 1, OVER = 0.45;
const SWIM = 66;
/** How far outside the deck a body has to lie to be in the river. */
const SPILL = 4;
/** How wide a stretch of the map is looked at in one go. */
const LAP = 40;
/** How close to him nobody climbs aboard, unless he walks up to them himself. */
const BERTH = 85;
/** How long the picture takes to fade past the bend. */
const FADE = 2.6;
/** How far the banks run on past the edge of the map: further than can be seen from the barge. */
const BEYOND = 1500;

/** `aground` until the round comes, `moored` until it is paid for, `leaping` aboard, `adrift`, then `gone`. */
type Phase = 'aground' | 'moored' | 'leaping' | 'adrift' | 'gone';
type Cue = { what: 'lift' | 'cut' | 'land' | 'grip' | 'aboard' | 'splash'; at?: Pt };
/** Someone on their way over the side: where they will hold on, and where they come down. */
interface Boarder { step: 'swim' | 'grip' | 'over'; t: number; hold: Pt; deck: Pt; /** Which way is inboard. */ a: number }

/** The barge at the dock. Its deck is a floor of its own on the sheet, and it drifts by changing what that floor lies over. */
export class Barge implements Part {
  phase: Phase = 'aground';
  /** Seconds since this phase began. */
  clock = 0;
  readonly deck?: Deck;
  /** Where it lies in the river, to a fraction of a pixel. */
  readonly at: Pt = { x: 0, y: 0 };
  private readonly hull?: Block;
  private readonly boarders = new WeakMap<Foe, Boarder>();
  private from: Pt = { x: 0, y: 0 };
  private to: Pt = { x: 0, y: 0 };
  private wait = 3;
  private offing = OFFING;
  private cues: Cue[] = [];
  /** How far in from the river's edge of the map the banks and decks begin, for each stretch of it. */
  private readonly banks: number[] = [];

  constructor(private g: Game) {
    const { map } = g.arena;
    this.deck = map.over?.deck;
    this.hull = map.blocks.find((b) => b.kind === 'scow');
    if (!this.deck || !this.hull) return;
    this.at = { x: this.hull.x, y: this.hull.y };
    for (let x = 0; x < map.w; x += LAP) this.banks.push(Math.min(...[0, 10, 20, 30].map((o) => channel(map, x + o, this.deck!.out))));
    this.extend();
  }
  private go(phase: Phase) { this.phase = phase; this.clock = 0; }
  /** Whether he is on it and it is under way. */
  get riding() { return this.phase === 'adrift' || this.phase === 'gone'; }

  // --- rules ---
  use(): Use | undefined {
    const { g, hull } = this, p = g.player;
    if (!hull || g.aboard || g.load || loftAt(g.arena.map, p) || blockDistance(hull, p.x, p.y) > REACH) return undefined;
    if (this.phase === 'aground') return { label: `Barge: aground until round ${BARGE.round}`, blocked: true, act() {} };
    // With the river gone from under it, it sits on the bottom until the water is back.
    if (g.arena.ebb > 0) return { label: 'Barge: aground until the water is back', blocked: true, act() {} };
    return this.phase === 'moored' ? { label: `Cut the barge loose: ${BARGE.price} scrip`, blocked: g.scrip < BARGE.price, act: () => this.cut() } : undefined;
  }
  status() {
    if (this.phase === 'gone') return ' ';
    if (this.phase !== 'adrift') return undefined;
    const s = Math.max(0, Math.ceil(BARGE.ride - this.clock));
    return `Round the bend in ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }
  /** Where a spot on the deck is on the sheet, from its middle toward the bow and toward the open river. */
  spot(u: number, v: number): Pt { const { cx, cy, way, out } = this.deck!; return { x: cx + u * way, y: cy + v * out }; }
  /** The same, the other way round. */
  measure(q: Pt) { const { cx, cy, way, out } = this.deck!; return { u: (q.x - cx) * way, v: (q.y - cy) * out }; }

  private cut() {
    const { g } = this, deck = this.deck!, p = g.player;
    if (this.phase !== 'moored' || g.arena.ebb > 0 || g.scrip < BARGE.price) return;
    g.scrip -= BARGE.price;
    const { u, v } = this.measure({ x: p.x + deck.dx, y: p.y + deck.dy }), half = HULL.long;
    this.to = this.spot(clamp(u, 62 - half, half - 150), clamp(v, -52, 52));
    g.arena.push(this.to, 14);
    this.from = { x: p.x, y: p.y };
    this.offing = OFFING + (g.arena.tide > 0 ? LOGS : 0);
    this.cues.push({ what: 'cut' });
    // Nobody keeps a hold on him once he is off the quay.
    for (const f of g.foes) if (f.kind === 'hooker') Object.assign(hook(f), { phase: 'walk', far: 0, cool: 9 });
    g.bound = undefined;
    this.go('leaping');
  }
  update(dt: number) {
    const { g, deck } = this;
    if (!deck) return;
    this.clock += dt;
    if (this.phase === 'aground' && g.round >= BARGE.round && g.rest <= 0) { this.go('moored'); this.cues.push({ what: 'lift' }); }
    if (this.phase === 'leaping') this.leap(deck);
    if (!this.riding) return;
    // The rounds stand still. Everyone who comes now comes over the side.
    g.rest = 1;
    g.toSpawn = 0;
    this.drift(deck, dt);
    this.ashore();
    this.overboard(deck);
    if (this.phase === 'gone') {
      g.player.safe = Math.max(g.player.safe, 0.5);
      g.dim = clamp(this.clock / (FADE - 0.3), 0, 1);
      if (this.clock >= FADE) g.escape();
      return;
    }
    if (this.clock >= BARGE.ride) { this.go('gone'); return; }
    if ((this.wait -= dt) <= 0) { this.wait = g.rng.range(0.5, 1.1); if (this.coming() < this.most()) this.send(); }
  }
  /** How many there may be just now. Nobody sets out who couldn't be fought before the bend. */
  private most() {
    const lap = SURGE + BREATHER, t = this.clock;
    return t % lap < SURGE && t < BARGE.ride - 9 ? CROWD[Math.min(CROWD.length - 1, Math.floor(t / lap))] : 0;
  }
  /** How many are aboard or on their way. */
  private coming() { return this.g.foes.filter((f) => this.boarders.has(f) || loftAt(this.g.arena.map, f) === this.deck).length; }
  private leap(deck: Deck) {
    const { g, from, to } = this, p = g.player, k = clamp(this.clock / LEAP, 0, 1), on = k >= 1;
    p.vx = p.vy = p.rush = p.tow = 0;
    p.safe = Math.max(p.safe, on ? FOOTING : 0.3);
    p.a = Math.atan2(to.y - deck.dy - from.y, to.x - deck.dx - from.x);
    p.x = on ? to.x : from.x + (to.x - deck.dx - from.x) * k;
    p.y = on ? to.y : from.y + (to.y - deck.dy - from.y) * k;
    if (!on) return;
    // The boat goes from the river as something solid, and is only a deck from here on.
    g.arena.setBlocks(g.arena.map.blocks.filter((b) => b !== this.hull));
    g.makeNoise(300);
    this.cues.push({ what: 'land' });
    this.go('adrift');
    g.resettle();
  }

  /** How far from the river's edge of the map it wants to be here: off the bank, clear of whatever is built out over the water. */
  private lane(x: number) {
    const { banks, offing } = this, last = banks.length - 1, i = clamp(Math.floor(x / LAP), 0, last), span = Math.ceil((HULL.long + 60) / LAP), b = HULL.wide;
    const near = (k: number) => { let d = Infinity; for (let j = k - span; j <= k + span; j++) d = Math.min(d, banks[clamp(j, 0, last)]); return d; };
    const n = near(i);
    return Math.max(BRINK, Math.min(n - offing, n - b - CLEAR));
  }
  private drift(deck: Deck, dt: number) {
    const { g, at } = this, foot = g.arena.map.over!.y, t = this.phase === 'gone' ? BARGE.ride + this.clock : this.clock, k = clamp(t / GATHER, 0, 1), v = DRIFT * k * k * (3 - 2 * k);
    at.x += deck.way * v * dt;
    // It looks ahead by as much as it takes to get clear, so it never has to hurry.
    const now = deck.out > 0 ? foot - at.y : at.y, want = Math.min(this.lane(at.x), this.lane(at.x + deck.way * 170), this.lane(at.x + deck.way * 340)), off = clamp((want - now) / 24, -1, 1) * ACROSS * v * dt;
    at.y += deck.out > 0 ? -off : off;
    deck.dx = Math.round(deck.cx - at.x);
    deck.dy = Math.round(deck.cy - at.y);
    const settle = clamp(t / 3, 0, 1);
    deck.held = settle * settle * (3 - 2 * settle);
    deck.dark = 0.16 * deck.held;
  }
  /** Whoever was left on land comes to the water's edge and no further, and is forgotten once out of sight. */
  private ashore() {
    const { g } = this, { map } = g.arena;
    if (g.foes.some((f) => loftAt(map, f) !== this.deck && !g.seen(f))) g.foes = g.foes.filter((f) => loftAt(map, f) === this.deck || g.seen(f));
    for (const f of g.foes) if (!f.led && loftAt(map, f) !== this.deck) {
      f.windup = f.lunge = 0;
      f.led = (_, dt) => {
        const to = g.ground(g.player), a = Math.atan2(to.y - f.y, to.x - f.x), def = INFECTED[f.kind];
        f.stagger = Math.max(0, f.stagger - dt);
        if (f.boss || f.prop || lying(f)?.under) return;
        const was = { x: f.x, y: f.y }, v = Math.min(90, def.speed) * (f.crawling ? 0.42 : 1);
        f.x += Math.cos(a) * v * dt; f.y += Math.sin(a) * v * dt;
        g.arena.push(f, def.radius, true);
        const gone = Math.hypot(f.x - was.x, f.y - was.y);
        f.vx = (f.x - was.x) / dt; f.vy = (f.y - was.y) / dt;
        f.a = turn(f.a, a, dt * 5);
        f.step += gone * 0.08 + dt * 0.6;
      };
    }
    for (const k of g.corpses) if (k.rise > 0 && loftAt(map, k) !== this.deck && !g.seen(k)) k.rise = 0;
  }
  /** A body that isn't on the deck is in the river, and the river keeps it. */
  private overboard(deck: Deck) {
    const { g } = this;
    for (const k of g.corpses) if (k.y > deck.y && g.arena.field('walk', k.x, k.y) < -SPILL) { k.x -= deck.dx; k.y -= deck.dy; k.whole = false; k.rise = 0; this.cues.push({ what: 'splash', at: { x: k.x, y: k.y } }); }
  }

  // --- over the side ---
  /** Sends one, from somewhere out of view in the water. */
  private send() {
    const { g } = this, { rng } = g, room = this.most() - this.coming();
    const kinds = SWIMMERS.filter((s) => g.foes.filter((f) => f.kind === s.item).length < s.most && (INFECTED[s.item].pack?.size ?? 1) <= Math.max(1, room + 2) && INFECTED[s.item].weight(g.round) > 0);
    const kind = rng.weighted(kinds), start = this.offshore(), before = g.foes.length;
    if (!start) return;
    g.spawn(kind, start);
    g.toSpawn = 0;
    for (const f of g.foes.slice(before)) {
      const way = this.board(f);
      // Nowhere to come up just now, so it isn't sent.
      if (!way) { g.foes.splice(g.foes.indexOf(f), 1); continue; }
      f.a = Math.atan2(way.hold.y - f.y, way.hold.x - f.x);
      f.cool = 0.7;
      this.boarders.set(f, way);
      f.led = (_, dt) => this.swim(f, way, dt);
      this.wet(f, 1);
    }
  }
  /** Somewhere in the river just past the edge of the picture, in the deck's own measure. */
  private offshore(): Pt | undefined {
    const { g } = this, deck = this.deck!, { rng, view } = g, at = g.focus, foot = g.arena.map.over!.y;
    for (let i = 0; i < 30; i++) {
      const roll = rng.next(), side = roll < 0.4 ? deck.way : roll < 0.62 ? -deck.way : 0, far = rng.range(95, 145);
      const q = side ? { x: at.x + side * (view.hw + far), y: at.y + rng.range(-1, 1) * view.hh } : { x: at.x + rng.range(-1, 1) * view.hw, y: at.y + (rng.chance(0.75) ? deck.out : -deck.out) * (view.hh + far) };
      if (q.y < 24 || q.y > foot - 24 || !g.arena.deep(q.x, q.y) || g.seen(q)) continue;
      return { x: q.x + deck.dx, y: q.y + deck.dy };
    }
    return undefined;
  }
  /** Picks where someone in the water will come over: reached without crossing the hull, clear of him and of everyone else. */
  private board(f: Pt): Boarder | undefined {
    const { g } = this, deck = this.deck!, p = this.measure(g.player), me = this.measure(f), out: { hold: Pt; deck: Pt; d: number }[] = [];
    const taken = g.foes.flatMap((o) => { const b = this.boarders.get(o); return b ? [this.measure(b.hold)] : []; });
    for (const s of [-1, 1]) for (let u = 50 - HULL.long; u < HULL.long - 100; u += 22) {
      const v = s * (beam(u) + 7), inner = s * (beam(u) - 40), down = this.spot(u, inner);
      if (!onDeck(u, inner) || g.arena.blocks.some((b) => b.y > deck.y && blockDistance(b, down.x, down.y) < 15) || Math.hypot(u - p.u, inner - p.v) < BERTH || taken.some((q) => Math.hypot(q.u - u, q.v - v) < 36)) continue;
      const n = Math.ceil(Math.hypot(u - me.u, v - me.v) / 14);
      let dry = true;
      for (let i = 0; i < n - 1 && dry; i++) { const x = me.u + (u - me.u) * i / n, y = me.v + (v - me.v) * i / n; dry = Math.abs(y) > beam(x) + 3 || Math.abs(x) > HULL.long + 8; }
      if (dry) out.push({ hold: this.spot(u, v), deck: down, d: n });
    }
    if (!out.length) return undefined;
    // Any of the nearer ones, or they would all come over at the same corner.
    out.sort((a, b) => a.d - b.d);
    const { hold, deck: down } = out[Math.floor(g.rng.next() * Math.min(out.length, 9))];
    return { step: 'swim', t: 0, hold, deck: down, a: Math.atan2(down.y - hold.y, down.x - hold.x) };
  }
  /** How much of someone is still under water, from 0 to 1. */
  private wet(f: Foe, k: number) { f.climb = k > 0 ? CLIMB * 0.62 * k : undefined; f.crawling = k > 0.6 || !f.legs[0] || !f.legs[1]; }
  private swim(f: Foe, b: Boarder, dt: number) {
    const { g } = this;
    f.stuck = f.windup = f.lunge = 0;
    f.cool = Math.max(f.cool, 0.6);
    f.step += dt * 5;
    if (f.stagger > 0) {
      // Struck in the water it is set back, and struck on the side it loses its hold.
      f.stagger -= dt;
      f.x += f.vx * dt * 0.7; f.y += f.vy * dt * 0.7;
      f.vx *= 1 - Math.min(1, dt * 5); f.vy *= 1 - Math.min(1, dt * 5);
      if (b.step !== 'swim') { b.step = 'swim'; b.t = 0; this.cues.push({ what: 'splash', at: g.ground(f) }); }
      this.wet(f, 1);
      const { u, v } = this.measure(f), w = beam(u) + 7;
      if (Math.abs(v) < w && Math.abs(u) < HULL.long) Object.assign(f, this.spot(u, Math.sign(v || 1) * w));
      return;
    }
    b.t += dt;
    if (b.step === 'swim') {
      const dx = b.hold.x - f.x, dy = b.hold.y - f.y, d = Math.hypot(dx, dy), v = SWIM * (0.85 + f.trait * 0.35) * (0.8 + 0.3 * Math.sin(f.step * 0.9));
      f.a = turn(f.a, Math.atan2(dy, dx), dt * 5);
      f.vx = dx / (d || 1) * v; f.vy = dy / (d || 1) * v;
      f.x += dx / (d || 1) * Math.min(d, v * dt); f.y += dy / (d || 1) * Math.min(d, v * dt);
      if (d < 2) { b.step = 'grip'; b.t = 0; f.vx = f.vy = 0; this.cues.push({ what: 'grip', at: g.ground(f) }); }
      return;
    }
    f.a = turn(f.a, b.a, dt * 9);
    if (b.step === 'grip') {
      this.wet(f, 1 - 0.55 * clamp(b.t / GRIP, 0, 1));
      if (b.t >= GRIP) { b.step = 'over'; b.t = 0; this.cues.push({ what: 'aboard', at: g.ground(f) }); }
      return;
    }
    const k = clamp(b.t / OVER, 0, 1);
    this.wet(f, 0.45 * (1 - k));
    f.x = b.hold.x + (b.deck.x - b.hold.x) * k;
    f.y = b.hold.y + (b.deck.y - b.hold.y) * k;
    if (k < 1) return;
    this.wet(f, 0);
    this.boarders.delete(f);
    f.led = undefined;
    f.sx = f.x; f.sy = f.y;
  }

  // --- sound ---
  private creak = 2;
  private lap = 0;
  sounds(sound: Sound, dt: number) {
    const { g } = this;
    if (!this.deck) return;
    const me = g.ground(g.player), near = (q: Pt) => ({ pan: clamp((q.x - me.x) / 300, -1, 1), loud: Math.max(0, 1 - Math.hypot(q.x - me.x, q.y - me.y) / 620) });
    for (const { what, at } of this.cues.splice(0)) {
      const { pan, loud } = near(at ?? me);
      // Heard all over the map, but quiet far off: the hull coming off the mud, and its chains taking the strain.
      if (what === 'lift') { const k = 0.3 + 0.7 * near(this.at).loud, side = near(this.at).pan; sound.tone('sawtooth', 58, 41, 2.6, 0.3 * k, side, 420); sound.tone('triangle', 131, 96, 2.2, 0.16 * k, side, 900); for (let i = 0; i < 7; i++) sound.burst('bandpass', 1500 - i * 90, 0.07, 0.4 * k, side, 900, 0.5 + i * 0.13); }
      else if (what === 'cut') { sound.burst('lowpass', 900, 0.14, 1, 0, 160); sound.burst('bandpass', 1700, 0.1, 0.8, 0, 500, 0.1); sound.tone('triangle', 240, 70, 0.4, 0.4); }
      else if (what === 'land') { sound.burst('lowpass', 420, 0.26, 1.1, 0, 90); sound.tone('sine', 92, 44, 0.3, 0.6); sound.tone('sawtooth', 66, 48, 1.8, 0.14, 0, 380); }
      else if (what === 'grip') { sound.burst('lowpass', 900, 0.1, 1.1 * loud, pan, 260); sound.burst('bandpass', 2100, 0.3, 0.5 * loud, pan, 900, 0.05); sound.burst('lowpass', 700, 0.1, 0.9 * loud, pan, 200, 0.16); }
      else if (what === 'aboard') { sound.burst('bandpass', 900, 0.35, 0.6 * loud, pan, 2200); sound.burst('lowpass', 500, 0.14, 1 * loud, pan, 110, 0.34); }
      else { sound.burst('lowpass', 1100, 0.3, 0.8 * loud, pan, 240); sound.burst('highpass', 1800, 0.3, 0.2 * loud, pan, 900, 0.06); }
    }
    if (!this.riding || g.dim >= 1) return;
    const k = 1 - g.dim;
    if ((this.lap -= dt) <= 0) { this.lap = 0.35 + Math.random() * 0.5; sound.burst('lowpass', 520, 0.7, 0.16 * k, Math.random() * 1.6 - 0.8, 160); }
    if ((this.creak -= dt) <= 0) { this.creak = 4 + Math.random() * 6; const f = 70 + Math.random() * 40; sound.tone('sawtooth', f, f * 0.72, 0.9 + Math.random() * 0.6, 0.07 * k, Math.random() - 0.5, 360); }
  }

  // --- looks ---
  /** The deck and all that stands on it, for drawing it at the quay from the land. */
  private model?: Scenery;
  /** What grows along the bank past the edge of the map. */
  private readonly verge: { art: Art; x: number; y: number; a: number; z: number; size: number; tint: number }[] = [];
  /** Carries the bank on past the edge of the map, so the river runs between woods all the way to the bend. */
  private extend() {
    const deck = this.deck!, { map } = this.g.arena, rng = new Rng(11), edge = deck.way > 0 ? map.w : 0, foot = map.over!.y, bank = this.banks[deck.way > 0 ? this.banks.length - 1 : 0];
    for (let d = 10; d < BEYOND; d += 52) for (let o = 14; o < 420; o += 74) {
      const put = (tree: boolean) => {
        const kinds: Art[] = tree ? ['pine0', 'pine1', 'pine2'] : ['bush0', 'bush1', 'fern0', 'fern1'], far = bank + o + rng.range(0, 60);
        this.verge.push({ art: kinds[Math.floor(rng.next() * kinds.length)], x: edge + deck.way * (d + rng.range(0, 50)), y: deck.out > 0 ? foot - far : far, a: rng.range(0, 6.28), z: tree ? 84 : 4, size: tree ? rng.range(1, 1.6) : rng.range(0.5, 0.85), tint: rng.range(0.72, 1.05) });
      };
      if (o > 60 && rng.chance(0.5)) put(true);
      if (rng.chance(0.6)) put(false);
    }
    this.verge.sort((a, b) => a.z - b.z);
  }
  below({ gfx, cam, yard, time }: Canvas) {
    const { deck, g } = this;
    if (!deck) return;
    if (cam !== yard) { this.ripples(cam, gfx, time); return; }
    const x = this.at.x - yard.x, y = this.at.y - yard.y, far = HULL.long + 60;
    for (const q of this.verge) { const vx = q.x - yard.x, vy = q.y - yard.y; if (vx > -90 && vy > -90 && vx < gfx.width + 90 && vy < gfx.height + 90) place(gfx, q.art, vx, vy, q.a, q.z, { sx: q.size, tint: [q.tint, q.tint, q.tint] }); }
    if (x < -far || y < -200 || x > gfx.width + far || y > gfx.height + 200) return;
    this.wake(x, y, gfx, time);
    if (g.deck) return;
    this.lines(gfx, yard);
    const from = { x: yard.x + deck.dx, y: yard.y + deck.dy };
    this.drawn.floor(gfx, from, true);
    this.drawn.draw(gfx, from, time, false);
  }
  above({ gfx, cam, yard, time, lights }: Canvas) {
    const { deck, g } = this;
    if (!deck || g.deck) return;
    const x = this.at.x - yard.x, y = this.at.y - yard.y, far = HULL.long + 60;
    if (cam !== yard || x < -far || y < -200 || x > gfx.width + far || y > gfx.height + 200) return;
    const from = { x: yard.x + deck.dx, y: yard.y + deck.dy };
    this.drawn.draw(gfx, from, time, true);
    // Its lamps are the map's, but until he is aboard they have to be lit from here.
    const k = this.phase === 'aground' ? 0.4 : 1, f = 0.9 + 0.07 * Math.sin(time * 6.3) + 0.04 * Math.sin(time * 21);
    for (const q of g.arena.map.lamps) if (q.y > deck.y) lights.push({ x: q.x - from.x, y: q.y - from.y, radius: q.radius * (0.7 + 0.3 * k), r: q.r * f * k, g: q.g * f * k, b: q.b * f * k, clear: 19 });
  }
  private get drawn() {
    const { map } = this.g.arena, { y } = this.deck!, on = <T extends Pt>(list: T[]) => list.filter((o) => o.y > y);
    return this.model ??= new Scenery({ ...map, terrain: undefined, blocks: on(map.blocks), decor: on(map.decor), paint: on(map.paint) });
  }
  /** Broken water: along both sides and off the stern once it is moving, and only a little against the hull while it isn't. */
  private wake(x: number, y: number, gfx: Canvas['gfx'], time: number) {
    const { way, out } = this.deck!, go = this.riding ? clamp((this.phase === 'gone' ? 9 : this.clock) / GATHER, 0, 1) : 0.15, half = HULL.long;
    for (let i = 0; i < 26; i++) {
      const s = i % 2 ? 1 : -1, run = (time * (0.05 + 0.13 * go) + i * 0.618) % 1, u = half - 14 - run * (half * 2 + 90 * go), w = Math.abs(u) < half ? beam(u) : 62, v = s * (w + 5 + 9 * run * go + 3 * Math.sin(i * 7.1)), k = Math.sin(run * Math.PI) * (0.25 + 0.75 * go);
      place(gfx, 'foam', x + u * way, y + v * out, s * out * way * (u > half - 170 ? -0.42 : 0.03), 0, { sx: 0.7 + 0.5 * run, sy: 0.2 + 0.4 * k, tint: [0.2 + 0.5 * k, 0.2 + 0.5 * k, 0.22 + 0.5 * k] });
    }
  }
  /** Whoever is in the water breaks it, so they are seen before they are near. */
  private ripples(cam: Pt, gfx: Canvas['gfx'], time: number) {
    for (const f of this.g.foes) {
      const b = this.boarders.get(f);
      if (!b || b.step === 'over') continue;
      const x = f.x - cam.x, y = f.y - cam.y, a = Math.atan2(f.vy, f.vx), out = Math.min(1, INFECTED[f.kind].radius / 12), still = b.step === 'grip';
      for (let i = 0; i < 5; i++) {
        const run = (time * 0.8 + i * 0.2 + f.trait) % 1, s = i % 2 ? 1 : -1, k = Math.sin(run * Math.PI), back = still ? 0 : 8 - run * 34, off = s * (7 + run * 13) * out;
        place(gfx, 'foam', x + Math.cos(a) * back - Math.sin(a) * off, y + Math.sin(a) * back + Math.cos(a) * off, a + s * 0.35, 0, { sx: (0.25 + 0.3 * run) * out, sy: 0.25 + 0.3 * k, tint: [0.3 + 0.6 * k, 0.3 + 0.6 * k, 0.32 + 0.6 * k] });
      }
    }
  }
  /** What holds it to the quay: from the bitts at its stern to the nearest edge of the dock, and further along it. */
  private ropes?: { from: Pt; to: Pt }[];
  private tie() {
    const { deck, hull, g } = this, { way } = deck!, ends: { from: Pt; to: Pt }[] = [];
    for (const v of [-1, 1]) {
      const from = { x: hull!.x - way * (HULL.long - 53), y: hull!.y + v * 68 };
      let to: Pt | undefined, best = Infinity;
      for (let x = 40; x < 330; x += 5) for (let y = -260; y <= 260; y += 5) {
        const q = { x: hull!.x - way * (HULL.long + x), y: hull!.y + y }, d = Math.hypot(q.x - from.x, q.y - from.y) + (ends.some((o) => Math.hypot(o.to.x - q.x, o.to.y - q.y) < 60) ? 200 : 0);
        if (d < best && g.arena.field('walk', q.x, q.y) > 5) { best = d; to = q; }
      }
      if (to) ends.push({ from, to });
    }
    return ends;
  }
  private lines(gfx: Canvas['gfx'], yard: Pt) {
    // Cut through, they drop back toward the quay.
    const left = this.phase === 'leaping' ? 1 - clamp(this.clock / (LEAP * 0.4), 0, 1) : 1, n = 12;
    if (left <= 0) return;
    for (const { from, to } of this.ropes ??= this.tie()) {
      const dx = (from.x - to.x) * left, dy = (from.y - to.y) * left, long = Math.hypot(dx, dy);
      for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, sag = Math.sin(t * Math.PI) * 5; gfx.shape(1, to.x + dx * t - yard.x, to.y + dy * t + sag - yard.y, long / n / 2 + 1, 1.4, Math.atan2(dy, dx), 6, 0.3, 0.25, 0.16, 0.2); }
    }
  }
}
export const barge = (g: Game): Part => new Barge(g);
