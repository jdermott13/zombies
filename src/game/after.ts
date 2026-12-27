import type { Sound } from '../core/audio';
import { MAX_LIGHTS } from '../core/renderer';
import { TAU, angleTo } from '../core/math';
import { blockDistance, type Block, type Paint } from '../map/world';
import { HATCHET } from './arsenal';
import { place } from './art';
import { Clues, SHEETS, desk } from './clues';
import type { Game } from './game';
import type { Canvas, Part, Use } from './parts';
import { UPGRADES } from './upgrades';

type Cue = 'struck' | 'latch' | 'door';
/** How far a door swings, and how long it takes. */
const WIDE = 1.5, SWING = 1.3;
export const within = (f: Paint, x: number, y: number, pad = 0) => {
  const dx = x - f.x, dy = y - f.y, c = Math.cos(f.a), s = Math.sin(f.a);
  return Math.abs(dx * c + dy * s) < f.hw + pad && Math.abs(dy * c - dx * s) < f.hh + pad;
};

/** What follows, one step after another. */
export class After implements Part {
  /** 0 before anything, 1 begun, 2 under way, 3 over, 4 opened, 5 been inside. */
  stage = 0;
  /** From 0 to 1. */
  weep = 0;
  /** Every bed is taken. */
  full = false;
  readonly tree?: Block;
  readonly door?: Block;
  readonly beds: Block[];
  private readonly floor: Paint[];
  private round = 0;
  private swung = 0;
  private from = { x: 0, y: 0, a: 0 };
  private cues: Cue[] = [];
  private drip = 0;
  private breath = 1;

  constructor(private g: Game) {
    const { blocks, paint } = g.arena.map;
    this.tree = blocks.find((b) => b.kind === 'clearcut');
    this.door = blocks.find((b) => b.kind === 'doorShut');
    this.floor = paint.filter((f) => f.closed);
    this.beds = blocks.filter((b) => b.kind === 'bunk' && this.floor.some((f) => within(f, b.x, b.y, 2)));
  }
  private get ready() {
    const { g } = this, found = desk.known();
    return this.stage === 0 && g.thick && !g.lit && !g.solo && SHEETS.every((id) => found.includes(id)) && !g.arsenal.owned.some((id) => UPGRADES[id].weapon === 'hatchet');
  }
  update(dt: number) {
    const { g, tree } = this, p = g.player;
    if (!tree || !this.door) return;
    const ready = this.ready;
    this.weep = Math.max(0, Math.min(1, this.weep + (ready || this.stage ? dt : -dt) / 2.5));
    if (ready && this.weep > 0.5 && g.weapon === 'hatchet' && g.arsenal.kit.blade === 'hatchet' && g.events.some((e) => e.t === 'swing') && blockDistance(tree, p.x, p.y) < HATCHET.reach && Math.abs(angleTo(p.a, Math.atan2(tree.y - p.y, tree.x - p.x))) < HATCHET.arc) {
      this.stage = 1;
      this.round = g.round;
      this.cues.push('struck');
      const a = Math.atan2(p.y - tree.y, p.x - tree.x);
      for (const o of [-0.5, 0, 0.5]) g.emit({ t: 'wound', x: tree.x + Math.cos(a) * tree.r * 0.7, y: tree.y + Math.sin(a) * tree.r * 0.7, a: a + o, heavy: true });
    }
    if (this.stage === 1 && g.round > this.round) this.stage = 2;
    else if (this.stage === 2 && g.events.some((e) => e.t === 'clear')) { this.stage = 3; this.cues.push('latch'); }
    // Never while anyone could be watching.
    if (this.stage && !this.full && this.beds.every((b) => !g.seen(b))) this.full = true;
    if (this.stage === 4 && this.swung < 1) {
      this.swung = Math.min(1, this.swung + dt / SWING);
      this.hang(this.swung);
      // Out of the way while it moves, and solid again once it has come to rest.
      if (this.swung === 1) g.arena.setBlocks([...g.arena.map.blocks, this.door]);
    }
    if (this.stage === 4 && this.floor.some((f) => within(f, p.x, p.y, 1)) && Math.hypot(p.x - this.from.x, p.y - this.from.y) > 40) { this.stage = 5; desk.reach('camp'); }
  }
  use(): Use | undefined {
    const { door, g } = this;
    if (!door || this.stage > 3 || blockDistance(door, g.player.x, g.player.y) > 34) return;
    return this.stage === 3 && this.full ? { label: 'Open the door', act: () => this.open() } : { label: 'The door won’t open', blocked: true, act() {} };
  }
  private open() {
    const { door, g } = this;
    if (!door || this.stage !== 3) return;
    this.stage = 4;
    this.from = { x: door.x, y: door.y, a: door.a ?? 0 };
    g.arena.setBlocks(g.arena.map.blocks.filter((b) => b !== door));
    this.cues.push('door');
  }
  /** Turns the door about whichever post leaves it clear of the beds. */
  private hang(t: number) {
    const door = this.door!, { x, y, a } = this.from, room = this.floor.reduce((q, f) => ({ x: q.x + f.x / this.floor.length, y: q.y + f.y / this.floor.length }), { x: 0, y: 0 });
    const into = -Math.sin(a) * (room.x - x) + Math.cos(a) * (room.y - y) > 0 ? 1 : -1, k = t * t * (3 - 2 * t) * WIDE;
    const [best] = [-1, 1].map((end) => {
      // `end` is the side its hinges are on, and the leaf reaches the other way when shut.
      const at = (q: number) => { const lie = (end < 0 ? a : a + Math.PI) + into * -end * q, hx = x + Math.cos(a) * end * door.hw, hy = y + Math.sin(a) * end * door.hw; return { x: hx + Math.cos(lie) * door.hw, y: hy + Math.sin(lie) * door.hw, a: lie }; };
      const rest = at(WIDE);
      return { at, room: Math.min(...this.beds.map((b) => blockDistance(b, rest.x, rest.y))) };
    }).sort((p, q) => q.room - p.room);
    Object.assign(door, best.at(k));
  }

  sounds(sound: Sound, dt: number) {
    const { g, tree, door } = this, p = g.player, clues = g.parts.find((q): q is Clues => q instanceof Clues), sounding = this.stage === 2 && !g.over;
    if (!tree || !door) return;
    if (clues) clues.held = sounding;
    if (sounding) sound.hold();
    const side = (q: { x: number }) => Math.max(-1, Math.min(1, (q.x - p.x) / 300));
    for (const cue of this.cues.splice(0)) {
      if (cue === 'struck') { sound.gore(); sound.tone('sawtooth', 74, 31, 2.6, 0.4, side(tree), 420); sound.tone('sine', 52, 38, 3, 0.5); }
      else if (cue === 'latch') { sound.burst('bandpass', 1500, 0.06, 0.5, side(door), 900, 0.9); sound.burst('lowpass', 380, 0.3, 0.9, side(door), 120, 0.98); }
      else { sound.tone('sawtooth', 96, 163, SWING, 0.1, 0, 900); sound.burst('bandpass', 700, SWING, 0.16, 0, 1250, 0, true); }
    }
    const away = Math.hypot(tree.x - p.x, tree.y - p.y);
    if (this.weep > 0.25 && away < 330 && (this.drip -= dt) <= 0) {
      this.drip = 0.55 + Math.random() * 0.5;
      sound.tone('sine', 1150 - Math.random() * 300, 380, 0.07, 0.16 * this.weep * (1 - away / 330), side(tree));
    }
    if (this.stage >= 4 && (this.breath -= dt) <= 0) {
      this.breath = BREATH;
      const near = 1 - Math.min(...this.beds.map((b) => Math.hypot(b.x - p.x, b.y - p.y))) / 420;
      if (near > 0) { sound.burst('bandpass', 420, 1.5, 0.34 * near, side(this.beds[0]), 760, 0, true); sound.burst('lowpass', 620, 1.7, 0.3 * near, side(this.beds[0]), 200, 1.7); }
    }
  }
  below({ gfx, cam, time, lights }: Canvas) {
    const { tree, weep } = this;
    if (tree && weep > 0) {
      const x = tree.x - cam.x, y = tree.y - cam.y, r = tree.r + tree.hw;
      if (x > -160 && y > -160 && x < gfx.width + 160 && y < gfx.height + 160) {
        const k = 0.3 + 0.7 * weep, wet = 0.9 + 0.1 * Math.sin(time * 2.1);
        place(gfx, 'pool0', x, y, tree.x, 24, { sx: r / 34 * k * 0.8, tint: [0.85, 0.5, 0.5], gloss: 1.8 });
        for (let i = 0; i < 5; i++) {
          const a = tree.y + i * TAU / 5 + Math.sin(i * 9.7) * 0.5, run = r * (0.35 + 0.75 * weep);
          place(gfx, 'burst1', x + Math.cos(a) * run, y + Math.sin(a) * run, a, 6, { sx: 0.5 * k, sy: 0.3, tint: [0.8, 0.5, 0.5], gloss: 1.8 });
        }
        if (lights.length < MAX_LIGHTS) lights.push({ x, y, radius: r + 60, r: 0.3 * weep * wet, g: 0.11 * weep, b: 0.09 * weep });
      }
    }
    if (this.full) this.beds.forEach((b, i) => {
      const x = b.x - cam.x, y = b.y - cam.y, up = 1 + 0.02 * Math.sin((BREATH - this.breath) / BREATH * TAU - 1.2);
      if (x > -80 && y > -80 && x < gfx.width + 80 && y < gfx.height + 80) place(gfx, 'sleeper', x, y, (b.a ?? 0) + Math.sin(i * 5.3) * 0.05, 12, { sx: 0.78, sy: 0.78 * up, tint: [1.15, 1.15, 1.15] });
    });
  }
}
/** Seconds from one breath to the next. */
const BREATH = 4.4;
