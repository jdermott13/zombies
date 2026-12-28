import { place } from '../game/art';
import { desk } from '../game/clues';
import type { Canvas, Part } from '../game/parts';
import type { Home } from './home';
import { DESTINATIONS } from './places';

const AT = { x: 988, y: 250 }, STAND = { x: 984, y: 312 };

/** One more sheet on the office wall, from when there is somewhere else to go. */
export class Pinned implements Part {
  readonly up = DESTINATIONS.some((d) => d.id === 'landing' && d.open());
  constructor(h: Home) { if (this.up) h.spots.add({ at: [STAND], r: 30, label: () => 'Look closer', act: () => desk.look('roll') }); }
  below({ gfx, cam }: Canvas) { if (this.up) place(gfx, 'sheet', AT.x - cam.x, AT.y - cam.y, 0.05, 20, { sx: 0.9 }); }
}
