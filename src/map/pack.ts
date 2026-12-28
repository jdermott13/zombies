import type { Rng } from '../core/math';
import type { SheetName } from '../game/atlas';
import type { Noise } from './shape';
import type { Plan } from './plan';
import type { Cast, Pt, Weather } from './world';

export interface Oval extends Pt { rx: number; ry: number; a: number }
/** The land before anything is built on it. */
export interface Land {
  /** Water too quick to cross except by bridge. */
  streams: { pts: Pt[]; r: number }[];
  /** Still water, slow to wade. */
  pools: Oval[];
  /** High ground ringed by a drop. Trails cut ramps through the edge. */
  ridges: Oval[];
  /** The one road. */
  road: Pt[];
  roadWidth: number;
  /** Where some landmarks have to be, given the land. */
  fixed: Record<string, Pt & { a: number }>;
}
export interface Site extends Pt { id: string; name: string; plan: Plan; a: number; flip: boolean; rx: number; ry: number }
export interface Landmark {
  name: string;
  versions: ((p: Plan) => void)[];
  /** Somewhere it would make sense. Called again and again until there is room. */
  place(land: Land, rng: Rng, size: { rx: number; ry: number }): Pt & { a: number };
  /** Stands along the road, or at its end. */
  road?: 'beside' | 'end';
  /** Never mirrored, because one end of it has to face the way out. */
  upright?: boolean;
  /** Shares open water with this one, so no trail or blockage goes between them. */
  shore?: string;
  /** Extra fog, where 1 is normal. */
  fog?: number;
}
/** What a link between two places passes through, for choosing a fitting blockage. */
export interface Crossing { a: string; b: string; road: boolean; bridge: boolean; ridge: boolean }
/** Old workings below a map. */
export interface Under {
  id: string;
  name: string;
  /** Places a hatch may stand. Up to three are used, kept well apart. */
  hatches: readonly string[];
  /** The place its largest room lies beneath. */
  room: string;
  /** What each hatch costs to open. */
  price: number;
}
/** One map's own content. Everything in src/map is shared by all of them. */
export interface MapPack {
  id: string;
  name: string;
  w: number;
  h: number;
  /** Placed in this order, so the pickiest go first. */
  landmarks: Record<string, Landmark>;
  start: string;
  /** Reachable without paying, along with the start. */
  free: string[];
  /** The way out, kept far from the start. */
  exit: { id: string; distance: number };
  land(rng: Rng, noise: Noise): Land;
  /** Names a kind from BARRIERS. */
  barrier(c: Crossing, rng: Rng): string;
  finds: ((p: Plan) => void)[];
  /** Who comes here, if it isn't the camp's crowd. */
  cast?: Cast;
  /** Whether this ground is low enough to flood, given how far it is from the nearest wide river and which place it is in. Boards and the road always stay dry. */
  low?(at: { river: number; place?: string; noise: number }): boolean;
  /** How deep water stands on low ground between floods, up to 1. Anything under 0.55 is waded slowly. */
  pools?(at: { place?: string; noise: number }): number;
  /** Where loose logs float up in a flood, as lines from one deck to another. */
  rafts?(land: Land, sites: readonly Site[]): Pt[][];
  /** What the sky does, where it is more than fog. */
  weather?: Weather;
  /** Its own sheet of art, if it isn't the camp's. */
  art?: SheetName;
  /** What the footbridges are drawn with, where they are laid in proper boards. */
  planks?: string;
  /** What lies beneath, if anything does this run. Asked once the map above is finished, and never changes it. */
  under?(): Under | undefined;
}
