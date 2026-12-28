import type { Kind } from '../game/infected';
import type { StationId } from '../game/shop';
import type { SheetName } from '../game/atlas';

export interface Pt { x: number; y: number }
/**
 * Anything solid: a box turned by `a` with its corners rounded by `r`. With no box it is a circle.
 * `low` things stop bodies but not bullets, light or sight.
 */
export interface Block extends Pt { kind: string; /** Drawn as this instead. It changes nothing but the picture. */ look?: string; r: number; hw: number; hh: number; a?: number; low?: boolean; /** Can be torn down by the infected, so they count on getting through. */ boards?: boolean; /** Runs off into the woods: no ground is cleared for it. */ wild?: boolean; gate?: Gate; /** Remembered sine and cosine of `a`, since this is asked millions of times. */ spin?: { a: number; c: number; s: number } }
export interface Station extends Pt { id: StationId; a?: number }
/** A paid blockage. Infected climb over or push through it, unless it is `shut` to them too. */
export interface Gate extends Pt { kind: string; a: number; span: number; price: number; blocks: Block[]; shut?: boolean }
/** Paint on the ground: floorboards, planks, stains. */
export interface Paint extends Pt { hw: number; hh: number; a: number; c: readonly [number, number, number]; round?: boolean; /** Drawn as floorboards, not paint. */ boards?: boolean; /** Part of a room nobody can get into when a run begins. */ closed?: boolean; /** Has a roof over it. */ roof?: boolean; /** What the boards are like, if not plain. */ look?: string }
/** A doorway, or a gap between big things, that can be boarded up. `a` runs along the wall. */
export interface Opening extends Pt { a: number; wide: number; gap?: boolean }
/** Scenery that is only ever looked at. */
export interface Decor extends Pt { kind: string; r: number; a: number }
export interface Lamp extends Pt { radius: number; r: number; g: number; b: number; /** Sweeps in a circle this wide. */ sweep?: number }
export interface Place extends Pt { id: string; name: string; rx: number; ry: number; fog: number }

/** One end of a way between two floors: the thing itself, and where someone stands to use it. */
export interface HatchEnd { block: Block; stand: Pt; lamp: Lamp }
export interface Hatch { price: number; open: boolean; top: HatchEnd; foot: HatchEnd }
/** What the sky does, where it is more than fog. */
export type Weather = 'storm';
/** A floor beneath the map. It is laid out past the bottom edge, from `y` down, and only hatches join the two. */
export interface Below { y: number; hatches: Hatch[]; /** The middle line of every gallery. */ galleries: Pt[][] }

/** What stands over one place, drawn round the same middle, before it is laid out. */
export interface Upper { id: string; blocks: Block[]; paint: Paint[]; lamps: Lamp[]; decor: Decor[] }
/** An upper floor, laid out past the bottom edge. Take `dx` and `dy` off any point on it to get what it stands over. */
export interface Loft { id: string; dx: number; dy: number; /** The stretch of the sheet that is its own. */ x0: number; x1: number }
/** A flight of stairs: its middle on the ground, the way it climbs, and which upper floor it comes out on. */
export interface Stairs extends Pt { a: number; loft: number }
/** A line down from an upper floor. `from` is over the ground and `high` is the same post upstairs. */
export interface Line { from: Pt; high: Pt; to: Pt; stand: Pt; land: Pt; name: string }
/** The deck of something afloat. Its `dx` and `dy` change as it moves, and everyone and everything on it goes with it. Its own row of the sheet starts at `y`. */
export interface Deck extends Loft {
  y: number;
  /** Its middle on the sheet. */
  cx: number; cy: number;
  /** Which way along x it heads, and which way along y the open water lies. */
  way: 1 | -1; out: 1 | -1;
  /** From 0 to 1, how far it has settled under someone's feet, and how much of the ground's light is lost beside it. */
  held: number; dark: number;
}
/** Everything above the ground. The sheet belongs to it from `y` down. */
export interface Over { y: number; floors: Loft[]; stairs: Stairs[]; lines: Line[]; deck?: Deck }

export const FIELD = 10;
/** The shape of the land, sampled every FIELD pixels. */
export interface Terrain {
  cols: number;
  rows: number;
  /** Distance to where the player can't walk; negative inside woods, water and rock. */
  walk: Float32Array;
  /** Distance to where nothing can walk. Infected push through undergrowth, but not through a creek or a cliff. */
  hard: Float32Array;
  /** How deep the water is, 0 to 1. */
  wet: Float32Array;
  /** For drawing: worn earth, water, undergrowth, rock. */
  pixels: Uint8Array;
  /** For drawing the road's ruts, two values a cell: how far to one side of its middle, and how much of it is road. */
  tracks: Uint8Array;
  /** On a map that floods: how far inside the low ground each cell is, in pixels, up to SWELL. Negative stays dry. */
  flood?: Float32Array;
  /** Distance to the edge of whatever floats up in a flood and can be walked on; negative elsewhere. */
  raft?: Float32Array;
}
/** How far the edge of the water travels between low water and the height of a flood. */
export const SURGE = 170;
/** How far in from its edge high water can still be waded. Past that it is too deep, and drawn black. */
export const FORD = 40;
/** The most `flood` ever holds, so nothing at all is under water when the tide is out. */
export const SWELL = SURGE - 40;
export interface Cast { crowd: readonly Kind[]; boss: Kind }
export interface WorldMap {
  w: number;
  h: number;
  start: Pt;
  blocks: Block[];
  stations: Station[];
  gates: Gate[];
  openings?: Opening[];
  decor: Decor[];
  paint: Paint[];
  lamps: Lamp[];
  places: Place[];
  /** The one road, from the start to the way out and past the edge of the world. */
  road?: Pt[];
  terrain?: Terrain;
  /** Who comes here. Without one it is the camp's crowd and its boss. */
  cast?: Cast;
  below?: Below;
  over?: Over;
  /** The middle line of each string of logs that floats up in a flood. */
  rafts?: Pt[][];
  weather?: Weather;
  /** Which map's sheet of art it is drawn with. Without one it is the camp's. */
  art?: SheetName;
}

/** The upper floor a point is on, if it is on one. */
export const loftAt = ({ over }: WorldMap, p: Pt): Loft | undefined => over && p.y > over.y ? over.deck && p.y > over.deck.y ? over.deck : over.floors.find((f) => p.x < f.x1) ?? over.floors[over.floors.length - 1] : undefined;

/** Distance from a point to a block's surface; negative inside. */
export function blockDistance(b: Block, x: number, y: number) {
  let dx = x - b.x, dy = y - b.y;
  if (b.a) { if (b.spin?.a !== b.a) b.spin = { a: b.a, c: Math.cos(b.a), s: Math.sin(b.a) }; const { c, s } = b.spin, t = dx * c + dy * s; dy = dy * c - dx * s; dx = t; }
  const ox = Math.abs(dx) - b.hw, oy = Math.abs(dy) - b.hh;
  return Math.hypot(Math.max(0, ox), Math.max(0, oy)) + Math.min(0, Math.max(ox, oy)) - b.r;
}
/** Things with a front, which has to point the other way in a mirrored place. */
export const FRONTED: ReadonlySet<string> = new Set(['stairs', 'hullBow', 'hullStern', 'foresteps', 'hold', 'derrick', 'gangplank', 'jib', 'rudder', 'tiller']);
/** Things drawn with an outer side, such as the edge of a dock, by what they are or what they are drawn as. Mirrored, their ends change places but the same side still faces out. */
export const SIDED: ReadonlySet<string> = new Set(['bulwark', 'dockEdge', 'tyre', 'nameboard', 'ribband', 'grave', 'rib', 'ribFar']);
/** Whether a thing keeps its outer side when the map is flipped. */
export const sided = (o: { kind: string; look?: string }) => SIDED.has(o.look ?? o.kind);
