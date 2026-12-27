import { STATION } from '../maps/station';
import type { Block, WorldMap } from '../map/world';
import { place, type Art, type Look } from '../game/art';
import type { Canvas, Part } from '../game/parts';

const pick = (x: number, y: number) => { const v = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return v - Math.floor(v); };
const HALF = Math.PI / 2;
/** Furniture drawn at its own size, right where it stands: the piece and how high it sits. */
const PLAIN: Partial<Record<string, Art>> = { gunRack: 'gunRack', surveyWall: 'surveyWall', noticeBoard: 'noticeBoard', payDesk: 'payDesk', weighBeam: 'weighBeam', cot: 'cot', findShelf: 'findShelf', dummy: 'dummy' };

/** Draws what only the base has. */
export class Yard implements Part {
  private walls: Block[];
  private fog: { x: number; y: number; r: number; k: number }[] = [];
  constructor(private map: WorldMap) {
    this.walls = map.blocks.filter((b) => b.kind === 'siding');
    // Banks of fog stand all along the outside of the fence, and never cross it.
    const { yard: { x1, y1, x2, y2 } } = STATION, STEP = 74;
    for (let y = -40; y < map.h + 60; y += STEP) for (let x = -40; x < map.w + 60; x += STEP) {
      const q = { x: x + (pick(x, y) - 0.5) * 40, y: y + (pick(y, x) - 0.5) * 40 }, d = Math.max(x1 - q.x, q.x - x2, y1 - q.y, q.y - y2);
      if (d > 52) this.fog.push({ ...q, r: 78 + 34 * pick(x + 3, y), k: Math.min(1, (d - 30) / 110) });
    }
  }
  private put({ gfx, cam }: Canvas, art: Art, x: number, y: number, a: number, z: number, look: Look = {}) { place(gfx, art, x - cam.x, y - cam.y, a, z, look); }
  below(c: Canvas) {
    const { deck, rack, radio, range, wallLamp, office } = STATION;
    this.put(c, 'scaleDeck', deck.x - 117, deck.y, 0, 0); this.put(c, 'scaleDeck', deck.x + 117, deck.y, Math.PI, 0);
    for (const b of this.map.blocks) { const art = PLAIN[b.kind]; if (art) this.put(c, art, b.x, b.y, b.a ?? 0, 0, art === 'dummy' ? { rot: 0, flip: b.y > 400, sx: 1 } : {}); }
    this.put(c, 'rifle', rack.x - 37, rack.y + 14, 0, 18, { sx: 1.05 }); this.put(c, 'hatchet', rack.x + 36, rack.y + 14, 0, 18, { sx: 1.05 });
    this.put(c, 'radio', radio.x + 4, radio.y - 2, 0, 18, { sx: 0.9 }); this.put(c, 'lantern', radio.x - 36, radio.y - 14, 0, 18);
    this.put(c, 'lantern', STATION.desk.x + 40, STATION.desk.y + 24, 0.5, 20, { sx: 0.85 });
    this.put(c, 'stationSign', 915, office.y + office.h / 2 + 31, 0, 12);
    this.put(c, 'lantern', wallLamp.x, wallLamp.y + 8, 0, 22);
    for (let i = 0; i < 9; i++) this.put(c, (['bottle0', 'can', 'bottle1'] as const)[Math.floor(pick(i, 4) * 3)], range.rail.x + (pick(i, 2) - 0.5) * 3, range.rail.y - 80 + i * 20, pick(i, 1) * 6, 20);
  }
  above(c: Canvas) {
    const { window: w, barrier, lamps } = STATION;
    for (const b of this.walls) {
      const long = b.hw * 2, n = Math.max(1, Math.round(long / 66)), a = b.a ?? 0;
      for (let i = 0; i < n; i++) { const t = -b.hw + (i + 0.5) * long / n; this.put(c, (['siding0', 'siding1', 'siding2'] as const)[Math.floor(pick(b.x + i * 7, b.y) * 3)], b.x + Math.cos(a) * t, b.y + Math.sin(a) * t, a, 56, { sx: long / n / 67.4 }); }
      for (const s of [-1, 1]) this.put(c, 'sidingEnd', b.x + Math.cos(a) * s * (b.hw - 3), b.y + Math.sin(a) * s * (b.hw - 3), 0, 57);
    }
    this.put(c, 'weighWindow', w.x, w.y, 0, 60);
    this.put(c, 'barrier', barrier.x, barrier.y + 6, HALF, 10);
    for (const q of lamps) this.put(c, 'yardLamp', q.x, q.y - 5, HALF, 30);
    const { gfx, cam, time } = c;
    for (const q of this.fog) gfx.air.add('puff', { x: q.x - cam.x + Math.sin(time * 0.13 + q.y) * 14, y: q.y - cam.y + Math.cos(time * 0.11 + q.x) * 9, hw: q.r, hh: q.r * 0.8, z: 120, c: [0.42, 0.5, 0.52], alpha: 0.85 * q.k, own: 0.14, seed: pick(q.x, q.y) * 9 });
  }
}
