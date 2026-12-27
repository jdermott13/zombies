import type { Story } from '../game/clues';
import type { Game } from '../game/game';
import type { Part, Use } from '../game/parts';
import { STATION } from '../maps/station';
import type { Lamp, Pt, WorldMap } from '../map/world';

/** The screens that open from things in the yard. */
export type Page = 'rack' | 'survey' | 'ledger' | 'bench' | 'journal' | 'notices';
/** What the base asks of whoever runs it. */
export interface Hooks { open(page: Page): void; /** The truck has gone. */ leave(): void; /** Something worth keeping has changed. */ keep(): void }
/** What every part of the base works with. */
export interface Home { g: Game; story: Story; lamps: Lamps; spots: Spots; hooks: Hooks }

/** Something to use, from any of the places to stand for it. It is only offered while it has a label. */
export interface Spot { at: readonly Pt[]; r?: number; label(): string | undefined; act(): void; blocked?(): boolean }
/** Offers whatever is nearest. */
export class Spots implements Part {
  readonly all: Spot[] = [];
  /** Offered where nothing else is. */
  spare?: Spot;
  constructor(private g: Game) {}
  add(...s: Spot[]) { this.all.push(...s); }
  use(): Use | undefined {
    const p = this.g.player;
    if (this.g.aboard) return;
    let best: Spot | undefined = this.spare, near = Infinity;
    for (const s of this.all) for (const q of s.at) { const d = Math.hypot(q.x - p.x, q.y - p.y); if (d < (s.r ?? 38) && d < near && s.label()) { near = d; best = s; } }
    const label = best?.label();
    return best && label ? { label, blocked: best.blocked?.(), act: () => best.act() } : undefined;
  }
}

export type LampId = 'yard' | 'desk' | 'wall' | 'table' | 'stove';
/** Every light in the base, each on its own switch. */
export class Lamps {
  readonly on: Record<LampId, boolean> = { yard: true, desk: true, wall: true, table: true, stove: true };
  private readonly all: readonly Lamp[];
  constructor(private map: WorldMap) { this.all = map.lamps; }
  private id(i: number): LampId { return (['stove', 'desk', 'table', 'wall'] as const)[i] ?? 'yard'; }
  turn(id: LampId) {
    this.on[id] = !this.on[id];
    this.map.lamps = this.all.filter((_, i) => this.on[this.id(i)]);
  }
  /** Not one left burning. */
  get out() { return !Object.values(this.on).some(Boolean); }
}
export const inside = ({ x, y }: Pt) => { const { office: o } = STATION; return Math.abs(x - o.x) < o.w / 2 && Math.abs(y - o.y) < o.h / 2; };
/** How far to one side something is heard, and how loud. */
export const heard = (g: Game, q: Pt, reach = 620) => ({ pan: Math.max(-1, Math.min(1, (q.x - g.player.x) / 300)), near: Math.max(0, 1 - Math.hypot(q.x - g.player.x, q.y - g.player.y) / reach) });
