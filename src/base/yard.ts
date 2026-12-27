import { BLADE_HOLDS, GUN_HOLDS } from '../game/holds';
import type { BladeId, GunId } from '../game/gear';
import { place, type Art, type Look } from '../game/art';
import { desk, type Find } from '../game/clues';
import { has } from '../game/unlocks';
import type { Canvas, Part } from '../game/parts';
import type { Block } from '../map/world';
import { STATION } from '../maps/station';
import type { Home } from './home';

const pick = (x: number, y: number) => { const v = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return v - Math.floor(v); };
const HALF = Math.PI / 2;
/** Furniture drawn at its own size, right where it stands. */
const PLAIN: Partial<Record<string, Art>> = { gunRack: 'gunRack', surveyWall: 'surveyWall', noticeBoard: 'noticeBoard', payDesk: 'payDesk', weighBeam: 'weighBeam', cot: 'cot', findShelf: 'findShelf' };
/** Where each weapon hangs. Its hook stays empty until it is earned, and while it is carried. */
const HOOKS: readonly { id: GunId | BladeId; x: number; y: number }[] = [{ id: 'rifle', x: -37, y: 14 }, { id: 'nailGun', x: -37, y: -5 }, { id: 'hatchet', x: 36, y: 14 }, { id: 'fellingAxe', x: 34, y: -5 }];
const EARNED: Partial<Record<GunId | BladeId, 'nailGun' | 'fellingAxe'>> = { nailGun: 'nailGun', fellingAxe: 'fellingAxe' };
/** How what was found out there looks on the shelf. */
const KEPT: Partial<Record<Find, Art>> = { survey0: 'paper0', survey1: 'paper1', survey2: 'paper2', thimbleBig: 'thimble' };
const OFF: Look = { tint: [0.16, 0.16, 0.17] };

/** Draws the building, its furniture, and everything that hangs, stands or collects there. */
export class Yard implements Part {
  private readonly walls: Block[];
  private readonly parked: Block[];
  private readonly fog: { x: number; y: number; r: number; k: number }[] = [];
  constructor(private h: Home) {
    const { map } = h.g.arena;
    this.walls = map.blocks.filter((b) => b.kind === 'siding');
    this.parked = map.blocks.filter((b) => b.kind === 'cab');
    // Banks of fog stand all along the outside of the fence, and never cross it.
    const { yard: { x1, y1, x2, y2 } } = STATION, STEP = 74;
    for (let y = -40; y < map.h + 60; y += STEP) for (let x = -40; x < map.w + 60; x += STEP) {
      const q = { x: x + (pick(x, y) - 0.5) * 40, y: y + (pick(y, x) - 0.5) * 40 }, d = Math.max(x1 - q.x, q.x - x2, y1 - q.y, q.y - y2);
      if (d > 52) this.fog.push({ ...q, r: 78 + 34 * pick(x + 3, y), k: Math.min(1, (d - 30) / 110) });
    }
  }
  private put({ gfx, cam }: Canvas, art: Art, x: number, y: number, a: number, z: number, look: Look = {}) {
    const u = x - cam.x, v = y - cam.y;
    if (u > -140 && v > -140 && u < gfx.width + 140 && v < gfx.height + 140) place(gfx, art, u, v, a, z, look);
  }
  below(c: Canvas) {
    const { deck, rack, radio, desk: table, wallLamp, shelf, office } = STATION, { on } = this.h.lamps, { kit } = this.h.g.arsenal, lit = (is: boolean, look: Look = {}) => is ? look : { ...look, ...OFF };
    this.put(c, 'scaleDeck', deck.x - 117, deck.y, 0, 0); this.put(c, 'scaleDeck', deck.x + 117, deck.y, Math.PI, 0);
    for (const b of this.h.g.arena.map.blocks) { const art = PLAIN[b.kind]; if (art) this.put(c, art, b.x, b.y, b.a ?? 0, 0); }
    for (const { id, x, y } of HOOKS) {
      const f = EARNED[id];
      if ((!f || has(f)) && id !== kit.gun && id !== kit.blade) this.put(c, id in GUN_HOLDS ? GUN_HOLDS[id as GunId].art : BLADE_HOLDS[id as BladeId].art, rack.x + x, rack.y + y, 0, 18);
    }
    desk.known().forEach((id, i) => { const art = KEPT[id]; if (art) this.put(c, art, shelf.x + 8 + (i % 5) * 7, shelf.y - 5 + (i % 2) * 9, i * 1.3, 19, { sx: 0.42 }); });
    this.put(c, 'radio', radio.x + 4, radio.y - 2, 0, 18, { sx: 0.9 }); this.put(c, 'lantern', radio.x - 36, radio.y - 14, 0, 18, lit(on.table));
    this.put(c, 'lantern', table.x + 40, table.y + 24, 0.5, 20, lit(on.desk, { sx: 0.85 }));
    this.put(c, 'stationSign', 915, office.y + office.h / 2 + 31, 0, 12); this.put(c, 'roadSign', STATION.sign.x, STATION.sign.y, 0, 12);
    this.put(c, 'lantern', wallLamp.x, wallLamp.y + 8, 0, 22, lit(on.wall));
    if (!on.stove) this.put(c, 'stove', STATION.stove.x, STATION.stove.y, pick(STATION.stove.x, STATION.stove.y) * 6, 2, { tint: [0.3, 0.27, 0.27], sx: 15 / 14.6 });
  }
  above(c: Canvas) {
    const { window: w, lamps } = STATION, { on } = this.h.lamps;
    for (const b of this.walls) {
      const long = b.hw * 2, n = Math.max(1, Math.round(long / 66)), a = b.a ?? 0;
      for (let i = 0; i < n; i++) { const t = -b.hw + (i + 0.5) * long / n; this.put(c, (['siding0', 'siding1', 'siding2'] as const)[Math.floor(pick(b.x + i * 7, b.y) * 3)], b.x + Math.cos(a) * t, b.y + Math.sin(a) * t, a, 56, { sx: long / n / 67.4 }); }
      for (const s of [-1, 1]) this.put(c, 'sidingEnd', b.x + Math.cos(a) * s * (b.hw - 3), b.y + Math.sin(a) * s * (b.hw - 3), 0, 57);
    }
    for (const b of this.parked) { const a = b.a ?? 0, fx = 44, fy = 30; this.put(c, 'knock', b.x + Math.cos(a) * fx - Math.sin(a) * fy, b.y + Math.sin(a) * fx + Math.cos(a) * fy, a, 24); }
    this.put(c, 'weighWindow', w.x, w.y, 0, 60);
    for (const q of lamps) this.put(c, 'yardLamp', q.x, q.y - 5, HALF, 30, on.yard ? {} : OFF);
    const { gfx, cam, time } = c;
    for (const q of this.fog) {
      const x = q.x - cam.x + Math.sin(time * 0.13 + q.y) * 14, y = q.y - cam.y + Math.cos(time * 0.11 + q.x) * 9;
      if (x > -q.r && y > -q.r && x < gfx.width + q.r && y < gfx.height + q.r) gfx.air.add('puff', { x, y, hw: q.r, hh: q.r * 0.8, z: 120, c: [0.42, 0.5, 0.52], alpha: 0.85 * q.k, own: 0.14, seed: pick(q.x, q.y) * 9 });
    }
  }
}
