import type { Sound } from '../core/audio';
import type { Light, Renderer } from '../core/renderer';
import { After } from './after';
import { Clues } from './clues';
import { Ebb } from './ebb';
import { truck } from './escape';
import { barge } from './barge';
import type { Frame } from './figures';
import type { Event, Game } from './game';
import { haulPart } from './bossview';
import { diverPart } from './diverview';
import { Quiet } from './quiet';
import { Still } from './still';
import { Storm } from './storm';
import { Growth } from './growth';
import { Undergrowth } from './roots';
import { River } from './river';
import { Beasts } from './beasts';
import { Lofts } from './lofts';
import { Tide } from './tide';
import { Trophies } from './trophies';
import { Tunnels } from './tunnels';

/** Something the player can do where they stand, offered on the same button as stations and blockages. */
export interface Use { label: string; /** Shown greyed out, and does nothing. */ blocked?: boolean; act(): void }
/** What a part gets when it is time to draw. Positions in the world become screen positions by subtracting `cam`. From an upper floor `cam` is for that floor, and `yard` for the ground under it; anywhere else they are the same. */
export interface Canvas { gfx: Renderer; cam: { x: number; y: number }; yard: { x: number; y: number }; time: number; lights: Light[]; /** Flashes are to be toned down. */ soft: boolean }
/**
 * A piece of the game that lives in its own file and plugs into a run. The rules half (`update`, `use`) must not touch
 * sound or pictures; the other half (`react`, `sounds`, `below`, `above`) must not change the rules.
 */
export interface Part {
  update?(dt: number): void;
  /** Asked every frame. Stations and blockages in reach come first. */
  use?(): Use | undefined;
  /** Shown in place of the round number while it lasts. */
  status?(): string | undefined;
  /** Hears everything that happens, for its own looks. */
  react?(e: Event): void;
  /** Whether something of its own is about to hurt the player and has to be heard. The weather draws back for it, as it does for any attack. */
  warns?(): boolean;
  /** Makes its own sounds, once a step. */
  sounds?(sound: Sound, dt: number): void;
  /** Drawn on the ground, before anyone stands on it. */
  below?(c: Canvas): void;
  /** Drawn on the player, over everything he wears and holds. `body` moves, turns and leans with him, so its middle is his. */
  worn?(c: Canvas, body: Frame): void;
  /** Drawn over people's heads. Lights can be added in either. */
  above?(c: Canvas): void;
}
/** Every part, made fresh for each run. Add one line here to plug one in. */
export const PARTS: ((g: Game) => Part)[] = [
  (g) => g.boards,
  (g) => new Clues(g),
  (g) => new After(g),
  (g) => new Ebb(g),
  truck,
  barge,
  haulPart,
  diverPart,
  (g) => new Tunnels(g),
  (g) => new Still(g),
  (g) => new Trophies(g),
  (g) => new Growth(g),
  (g) => new Undergrowth(g),
  (g) => new Tide(g),
  (g) => new Lofts(g),
  (g) => new River(g),
  (g) => new Beasts(g),
  (g) => new Storm(g),
  (g) => new Quiet(g),
];
