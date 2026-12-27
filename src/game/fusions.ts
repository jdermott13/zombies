import type { Arsenal } from './arsenal';
import type { Foe, Game } from './game';
import { RISE, Roots, SPREAD, type Patch } from './roots';
import { BLADE_LIMIT, CHATTER, MAX_VOLLEY, WEIGHTS, WOUNDS } from './upgrades';

/** Fruiting Bodies stop adding clouds here, so they never push out the ones the gun breathes itself. */
const ROOM = 8;
/** How far a killing shot, a splinter and a barb will carry, and how far a burst reaches. */
const CARRY = 150, SPLINTER = 180, LEAP = 170, BLAST = 62, BURST = 46, CLASH = 38;
/** How long before the same two bodies can be broken against each other again. */
const CLASH_REST = 0.8;
/** How long roots go on burning once nobody in them does, and how often fire passes between them and whoever is in them. */
const EMBERS = 2, CATCH = 0.2;

/** Someone in the middle of an attack, whom nothing extra from the blade may finish off. */
const striking = (f: Foe) => !f.boss && (f.windup > 0 || f.lunge > 0);
const within = (q: Patch, f: Foe) => Math.hypot(q.x - f.x, q.y - f.y) < SPREAD + (f.boss ? 30 : 0);

/** Something to do once the bodies in hand are dealt with, so one death can set off the next without tangling. */
type Next = { t: 'carry'; x: number; y: number; n: number } | { t: 'bloom'; x: number; y: number } | { t: 'flash'; x: number; y: number } | { t: 'burr'; x: number; y: number; barbs: number } | { t: 'ember'; x: number; y: number };
/** Something a fusion did, for `still.ts` to draw. */
export interface Sign { t: 'flash' | 'limbs' | 'clash' | 'burr' | 'bloom'; x: number; y: number; tx?: number; ty?: number }

/**
 * What fused upgrades add. The arsenal calls in here whenever something is touched, dragged or killed, whatever did it.
 * What it sends flying is a shot like any other. Everything else only wounds: it never staggers, shoves or stops an attack.
 */
export class Fusions {
  signs: Sign[] = [];
  /** Counts of what each one did, for tests. */
  readonly tally = { carry: 0, chatter: 0, splinter: 0, bloom: 0, flash: 0, burr: 0, limbs: 0, undertow: 0, ember: 0 };
  private next: Next[] = [];
  /** Set while a fusion's own shots land, so they never set themselves off. */
  private busy = false;
  private taste = 0;
  /** Bodies the swing under way has gone through. */
  private through = 0;
  /** Roots on fire, and when each goes out. */
  private embers = new Map<Patch, number>();
  private caught = 0;
  private clashed = new WeakMap<Foe, number>();

  constructor(private g: Game, private w: Arsenal) {}

  private sign(s: Sign) { if (this.signs.length < 24) this.signs.push(s); }
  private around(x: number, y: number, range: number, not?: Foe) {
    return this.g.foes.filter((f) => f !== not && Math.hypot(f.x - x, f.y - y) < range + (f.boss ? 30 : 0) && this.g.arena.clear(x, y, f.x, f.y)).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y));
  }
  /** A wound no one flinches from. The blade's can't finish off someone already attacking, or a crowd would die before it ever landed a blow. */
  private wound(f: Foe, n: number, x: number, y: number, blade: boolean) {
    if (blade && striking(f)) n = Math.min(n, f.hp - 0.1);
    if (n > 0) this.g.damage(f, { n, a: Math.atan2(f.y - y, f.x - x), zone: 'body', side: 0, blade, light: true });
  }

  update() {
    for (const q of this.next.splice(0)) this.act(q);
    this.kindle();
  }
  private act(q: Next) {
    const { g, w } = this, { fused, pitch } = w.gun;
    if (q.t === 'carry') {
      const [f] = this.around(q.x, q.y, CARRY);
      if (!f) return;
      this.tally.carry++;
      w.mark('bullet', [q.x, q.y, f.x, f.y]);
      this.quietly(() => w.hit(f, q.n, Math.atan2(f.y - q.y, f.x - q.x)));
    } else if (q.t === 'bloom') {
      if (w.clouds.length >= ROOM) return;
      this.tally.bloom++;
      this.sign({ t: 'bloom', x: q.x, y: q.y });
      w.breathe(q.x, q.y, 0, 0, 0.2 + 0.25 * fused.bloom);
    } else if (q.t === 'ember') {
      // They come up already burning. Bodies that fall together share one patch, so it may not be right under this one.
      const [at] = w.roots.patches.filter((o) => Math.hypot(o.x - q.x, o.y - q.y) < SPREAD).sort((a, b) => Math.hypot(a.x - q.x, a.y - q.y) - Math.hypot(b.x - q.x, b.y - q.y));
      if (at) this.light(at, RISE + EMBERS);
    } else if (q.t === 'flash') {
      this.tally.flash++;
      this.sign({ t: 'flash', x: q.x, y: q.y });
      g.emit({ t: 'fx', name: 'ignite', x: q.x, y: q.y });
      for (const f of this.around(q.x, q.y, BLAST)) {
        // It leaves them burning, so the next to die goes up as well.
        f.burn = Math.max(f.burn, 1.2);
        f.heat = Math.max(f.heat, 0.8 + 0.8 * pitch);
        this.wound(f, 2 + 2 * fused.flash, q.x, q.y, false);
      }
    } else for (const f of this.around(q.x, q.y, LEAP).slice(0, fused.burr + 1)) {
      this.tally.burr++;
      this.sign({ t: 'burr', x: q.x, y: q.y, tx: f.x, ty: f.y });
      f.barbs = Math.max(f.barbs, Math.min(6 + 6 * w.gun.barbs, f.barbs + q.barbs));
      this.wound(f, 0.4 * fused.burr * q.barbs, q.x, q.y, false);
    }
  }
  private quietly(fn: () => void) { const was = this.busy; this.busy = true; fn(); this.busy = was; }

  // --- gun ---
  /** Anything from the gun has touched a body: a shot, a beam, or a moment inside a cloud. */
  touched(f: Foe, n: number) {
    const { w } = this, { fused } = w.gun;
    if (this.busy) return;
    if (fused.splinter) {
      const [to] = this.around(f.x, f.y, SPLINTER, f);
      if (to) { this.tally.splinter++; this.quietly(() => w.throw('shard', f.x, f.y, Math.atan2(to.y - f.y, to.x - f.x), SPLINTER + 20, n * (0.1 + 0.2 * fused.splinter))); }
    }
    // One mouthful at a time: a wound that would have earned several earns the most it can hold.
    if (fused.chatter && (this.taste += Math.min(n, CHATTER)) >= CHATTER) {
      this.taste -= CHATTER;
      this.tally.chatter++;
      const p = this.g.player, teeth = Math.min(MAX_VOLLEY, 2 + fused.chatter), power = 1 + 0.25 * Math.max(0, fused.chatter + 2 - MAX_VOLLEY);
      this.quietly(() => { for (let i = 0; i < teeth; i++) w.tooth(p.a + (i - (teeth - 1) / 2) * 0.17, power); });
    }
  }

  // --- blade ---
  /** A new swing, bite, charge or echo starts with no weight behind it. */
  swing() { this.through = 0; }
  /** How much harder a cut lands on this body, before it does. `extra` is for spray, which adds no weight of its own. */
  edge(f: Foe, extra: boolean) {
    const { blade } = this.w, { wound, millstone } = blade.fused;
    const k = (wound ? 1 + 0.04 * wound * Math.min(WOUNDS, f.bleed / blade.bleed) : 1) * (millstone ? 1 + 0.15 * millstone * Math.min(WEIGHTS, this.through) : 1);
    if (!extra) this.through++;
    return k;
  }
  /** A cut has landed. `limb` is whether something came off. */
  cut(f: Foe, x: number, y: number, n: number, limb: boolean) {
    const { blade } = this.w, { limbs } = blade.fused, p = this.g.player;
    if (!limbs || !limb) return;
    this.tally.limbs++;
    this.sign({ t: 'limbs', x, y });
    // Only two of them. Reaching the whole crowd cleared so much of it that careless play hardly ever died.
    for (const o of this.around(x, y, BURST, f).slice(0, 2)) if (Math.hypot(o.x - p.x, o.y - p.y) < BLADE_LIMIT) this.wound(o, n * (0.1 + 0.15 * limbs), x, y, true);
  }
  /** Root Fire. Only a burning body lights the roots, so it always goes back to something the blade has cut. */
  private kindle() {
    const { g, w, embers } = this;
    if (g.time < this.caught) return;
    this.caught = g.time + CATCH;
    for (const [q, end] of embers) if (end <= g.time || !w.roots.patches.includes(q)) embers.delete(q);
    if (!w.blade.fused.ember) return;
    for (const q of w.roots.patches) {
      const inside = Roots.up(q) > 0.5 ? g.foes.filter((f) => within(q, f)) : [];
      if (inside.some((f) => f.scorch > 0)) this.light(q, EMBERS);
      if (embers.has(q)) for (const f of inside) if (!striking(f)) f.scorch = Math.max(f.scorch, 0.6);
    }
  }
  private light(q: Patch, seconds: number) {
    const { g, embers } = this;
    if (!embers.has(q)) { this.tally.ember++; g.emit({ t: 'fx', name: 'ignite', x: q.x, y: q.y }); }
    embers.set(q, Math.max(embers.get(q) ?? 0, g.time + seconds));
  }
  /** Roots on fire, for drawing. */
  get burning(): Iterable<Patch> { return this.embers.keys(); }
  /** How much hotter this body burns than the blade alone would make it. */
  fire(f: Foe) {
    const { ember } = this.w.blade.fused;
    if (ember && !striking(f)) for (const q of this.embers.keys()) if (within(q, f)) return 1 + 0.4 * ember;
    return 1;
  }
  dragged(f: Foe) {
    const { g } = this, { undertow } = this.w.blade.fused, p = g.player;
    if (!undertow) return;
    const near = (o: Foe) => Math.hypot(o.x - p.x, o.y - p.y) < BLADE_LIMIT, rested = (o: Foe) => g.time - (this.clashed.get(o) ?? -9) > CLASH_REST;
    if (!near(f) || !rested(f)) return;
    const [o] = this.around(f.x, f.y, CLASH, f);
    if (!o || !near(o)) return;
    this.tally.undertow++;
    this.clashed.set(f, g.time);
    this.sign({ t: 'clash', x: (f.x + o.x) / 2, y: (f.y + o.y) / 2 });
    const n = 1.2 * undertow, { x, y } = f;
    this.wound(f, n, o.x, o.y, true);
    this.wound(o, n, x, y, true);
  }

  // --- deaths ---
  killed(f: Foe, blade: boolean) {
    const { fused } = this.w.gun, { x, y } = f;
    if (!blade && fused.carry) this.next.push({ t: 'carry', x, y, n: Math.min(12, -f.hp) + 2 * fused.carry });
    if (!blade && fused.bloom) this.next.push({ t: 'bloom', x, y });
    if (fused.flash && f.burn + f.scorch > 0) this.next.push({ t: 'flash', x, y });
    if (blade && this.w.blade.fused.ember && f.scorch > 0) this.next.push({ t: 'ember', x, y });
    if (fused.burr && f.barbs >= 0.5) this.next.push({ t: 'burr', x, y, barbs: f.barbs });
  }
}
