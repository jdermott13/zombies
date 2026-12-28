import { camp } from '../maps/camp';
import { landing } from '../maps/landing';
import { generate } from '../map/generate';
import type { Rng } from '../core/math';
import type { WorldMap } from '../map/world';
import type { Art } from '../game/art';
import { loadout } from '../game/unlocks';

/** Somewhere a run can go. A new map needs one entry here. */
export interface Destination { id: string; name: string; text: string; /** Drawn on its card. */ art: Art; open(): boolean; make(rng: Rng): WorldMap }
export const DESTINATIONS: readonly Destination[] = [
  { id: camp.id, name: 'Logging camp', text: 'Bunkhouses, a sawmill and a lot of dark timber. The road out is long.', art: 'sawbench', open: () => true, make: (rng) => generate(camp, rng).map },
];
/** Places still being built. They can only be tried from the Testing page, and nothing done there is kept. */
export const EARLY: readonly Destination[] = [
  { id: landing.id, name: landing.name, text: '', art: 'crane', open: () => true, make: (rng) => generate(landing, rng).map },
];
/** Where the next run goes: the last place picked, or the first one there is. */
export const chosen = () => DESTINATIONS.find((d) => d.id === loadout().map && d.open()) ?? DESTINATIONS[0];
