import type { Sound } from '../core/audio';
import { TAU, angleTo } from '../core/math';
import { Frame } from './figures';
import type { Event, Foe, Game } from './game';
import { joint } from './motion';
import type { Canvas, Part, Use } from './parts';
import { PIKE, ROAR, trophiesOf, type TrophyId } from './upgrades';

/** What cutting into a boss opens. The screen sets it, so the rules never touch one. */
export const knife: { open(cut: Trophies): void } = { open() {} };
/** How near its middle to stand. It is a very large animal. */
const REACH = 92;

type Blow = Extract<Event, { t: 'trophy' }>;
interface Seen extends Blow { age: number; seed: number }
const LASTS: Record<Blow['what'], number> = { stab: 0.34, roar: 0.5, saw: 0.24, maul: 0.34 };
const DUST = [0.42, 0.35, 0.27] as const, BREATH = [0.5, 0.5, 0.48] as const, MIST = [0.13, 0.014, 0.012] as const, GORE = [0.17, 0.008, 0.008] as const, BONE = [0.85, 0.78, 0.66] as const;
/** The dead man's upper arm and forearm, a little shorter than the player's own. */
const ARM = [15, 16] as const;
const DEAD = [0.92, 0.92, 0.92] as const;

/** Bosses that can be cut from, and how the parts taken from them look and sound once they are worn. */
export class Trophies implements Part {
  /** Fallen bosses nobody has cut from yet. */
  readonly carcasses: { x: number; y: number; boss: string }[] = [];
  private bosses: Foe[] = [];
  private seen: Seen[] = [];
  private last = 0;
  constructor(private g: Game) {}

  // --- rules ---
  update() {
    const { g } = this;
    for (const f of this.bosses) if (!g.foes.includes(f)) this.carcasses.push({ x: f.x, y: f.y, boss: f.kind });
    this.bosses = g.foes.filter((f) => f.haul);
  }
  private get at() { const p = this.g.player; return this.carcasses.find((q) => Math.hypot(q.x - p.x, q.y - p.y) < REACH); }
  /** Killing the boss is what earns this, so there is nothing more to ask, even in a test run that earns nothing. */
  use(): Use | undefined { return this.at ? { label: 'Cut a part from it', act: () => knife.open(this) } : undefined; }
  /** What can be cut from the one in reach. */
  get parts(): TrophyId[] { const { at } = this; return at ? trophiesOf(at.boss) : []; }
  /** Takes one part. The rest is no good after that. */
  take(id: TrophyId) {
    const { at } = this;
    if (!at || !this.parts.includes(id)) return false;
    this.carcasses.splice(this.carcasses.indexOf(at), 1);
    this.g.arsenal.add(id);
    return true;
  }

  // --- looks ---
  react(e: Event) { if (e.t === 'trophy') { if (this.seen.length > 11) this.seen.shift(); this.seen.push({ ...e, age: 0, seed: Math.random() }); } }
  sounds(sound: Sound) {
    for (const s of this.seen) {
      if (s.age) continue;
      s.age = 1e-6;
      if (s.what === 'roar') { sound.tone('sawtooth', 96, 44, 0.75, 0.5, 0, 620); sound.tone('sawtooth', 143, 61, 0.6, 0.24, 0, 900); sound.burst('bandpass', 420, 0.7, 0.9, 0, 180); }
      else if (s.what === 'stab') { sound.burst('bandpass', 1200, 0.14, 0.6, 0, 2900); sound.burst('lowpass', 800, 0.16, 0.8, 0, 160, 0.06); }
      else if (s.what === 'saw') sound.burst('bandpass', 1500, 0.15, 0.2, 0, 2300);
      else { sound.tone('sine', 88, 34, 0.32, 0.7); sound.burst('lowpass', 520, 0.24, 0.9, 0, 110); }
    }
  }
  private latest(what: Blow['what']) { let found: Seen | undefined; for (const s of this.seen) if (s.what === what && s.age < 1) found = s; return found; }
  below(c: Canvas) {
    const { g } = this, p = g.player, { gun, blade } = g.arsenal, dt = Math.min(0.1, Math.max(0, g.time - this.last));
    this.last = g.time;
    for (const s of this.seen) if (s.age) s.age += dt / LASTS[s.what];
    this.seen = this.seen.filter((s) => s.age < 1);
    if (g.aboard || g.over || g.load || p.dodge > 0) return;
    const f = new Frame(c.gfx, p.x - c.cam.x, p.y - c.cam.y, p.a, DEAD), breath = Math.sin(g.time * 1.9);
    if (blade.sawyer) {
      // It hangs from between the shoulders, and comes round over his side to draw the saw back and forth.
      const { prey } = g.arsenal, busy = prey ? 1 : 0, a = prey ? angleTo(p.a, Math.atan2(prey.f.y - p.y, prey.f.x - p.x)) - 0.16 : Math.PI + 0.55 + breath * 0.06, draw = busy * Math.sin(g.time * 26) * 4;
      const hand = { x: -6 + Math.cos(a) * (21 + 3 * busy + draw), y: -5 * busy + Math.sin(a) * (21 + 3 * busy + draw) }, root = { x: -6, y: -3 };
      f.put('haulSaw', hand.x + Math.cos(a) * 13, hand.y + Math.sin(a) * 13, 9, { rot: a, sx: 0.62 });
      f.limb('haulArm2', root, joint(root, hand, ...ARM, -1), hand, [-21, 14], 8, true, 0.85);
    }
    if (gun.pike && g.weapon === 'rifle') {
      const s = this.latest('stab'), k = s ? s.age : 1, out = s ? (k < 0.3 ? k / 0.3 : 1 - (k - 0.3) / 0.7) : 0;
      // Out past his own right arm, so that it is seen beside the gun and never mistaken for the hand on it.
      const hand = { x: 14 + 15 * out, y: 25 - 9 * out + breath * 0.5 * (1 - out) }, root = { x: 0, y: 13 };
      f.put('haulPike', hand.x + 4 + 34 * out, hand.y, 12, { rot: -0.06 - 0.1 * out, sx: 0.55 + 0.37 * out, sy: 0.85 });
      f.limb('haulArm1', root, joint(root, hand, ...ARM, 1), hand, [-21, 14], 11, false, 0.85);
    }
  }
  above({ gfx: { air }, cam }: Canvas) {
    const { g } = this, p = g.player, reach = g.arsenal.reach;
    for (const s of this.seen) {
      const k = 1 - s.age, out = 1 - k * k;
      if (s.what === 'roar') {
        // Breath and dust driven outward along the ground, thin enough to see through.
        const d = 24 + (ROAR.range - 24) * out, x = s.x - cam.x, y = s.y - cam.y;
        for (let i = 0; i < 16; i++) { const a = i * TAU / 16 + s.seed * 6; air.add('puff', { x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, hw: 11 + 9 * out, hh: 7 + 5 * out, rot: a, c: i % 2 ? DUST : BREATH, alpha: 0.8 * Math.min(1, k * 1.6), age: s.age * 0.55, own: 0.14, seed: s.seed + i * 0.13, z: 20, layer: 0 }); }
        for (let i = 0; i < 10; i++) { const a = i * TAU / 10 + s.seed * 9; air.add('streak', { x: x + Math.cos(a) * d * 0.9, y: y + Math.sin(a) * d * 0.9, hw: 6 + 13 * k, hh: 1.7, rot: a, c: BREATH, alpha: 0.9 * k, own: 0.25, z: 34, layer: 1 }); }
        continue;
      }
      const x = p.x - cam.x, y = p.y - cam.y, c = Math.cos(s.a), n = Math.sin(s.a);
      if (s.what === 'stab') {
        const d = PIKE.reach * Math.min(1, s.age / 0.3);
        air.add('streak', { x: x + c * d * 0.6, y: y + n * d * 0.6, hw: d * 0.42, hh: 2.2, rot: s.a, c: BONE, alpha: 0.8 * k, own: 0.2, z: 34, layer: 1 });
      } else if (s.what === 'saw') {
        // Blood drawn out along the teeth, to both sides.
        for (const side of [-1, 1]) air.add('streak', { x: s.x - cam.x - n * side * (5 + 12 * out), y: s.y - cam.y + c * side * (5 + 12 * out), hw: 2 + 4 * k, hh: 1.1, rot: s.a + side * Math.PI / 2, c: GORE, alpha: k, z: 34, layer: 1 });
      } else {
        // Four claws raked across whatever stood in front: torn open dark, with a pale edge.
        const pull = Math.min(1, s.age * 3), wide = 4 + 20 * pull;
        for (let i = 0; i < 4; i++) {
          const far = reach * 0.62 + i * 8, side = 32 - wide - (i % 2) * 3, bow = s.a - Math.PI / 2 + (i - 1.5) * 0.09, px = x + c * far - n * side, py = y + n * far + c * side;
          air.add('streak', { x: px, y: py, hw: wide, hh: 3.6, rot: bow, c: GORE, alpha: Math.min(1, 2 * k), z: 60, layer: 2 });
          air.add('streak', { x: px + c * 2.4, y: py + n * 2.4, hw: wide * 0.9, hh: 1.2, rot: bow, c: BONE, alpha: Math.min(1, 1.6 * k), own: 0.3, z: 60, layer: 2 });
        }
        for (let i = 0; i < 3; i++) air.add('puff', { x: x + c * reach + (i - 1) * 9 * -n, y: y + n * reach + (i - 1) * 9 * c, hw: 8 + 8 * out, hh: 8 + 8 * out, c: i % 2 ? MIST : DUST, alpha: 0.45, age: s.age, seed: s.seed + i * 0.2, z: 6, layer: 0 });
      }
    }
  }
}
