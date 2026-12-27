import { place, type Art, type Look } from '../game/art';
import { desk, type Find } from '../game/clues';
import type { Canvas, Part } from '../game/parts';
import type { Block, Pt } from '../map/world';
import { STATION, mount } from '../maps/station';
import { has } from '../game/unlocks';
import type { Home } from './home';

const pick = (x: number, y: number) => { const v = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return v - Math.floor(v); };
const HALF = Math.PI / 2;
/** Furniture drawn at its own size, right where it stands. */
const PLAIN: Partial<Record<string, Art>> = { armsLocker: 'armsLocker', bareTable: 'bareTable', hitch: 'hitch', surveyWall: 'surveyWall', noticeBoard: 'noticeBoard', payDesk: 'payDesk', weighBeam: 'weighBeam', cot: 'cot', findShelf: 'findShelf' };
/** How what was found out there looks on the shelf. */
const KEPT: Partial<Record<Find, Art>> = { survey0: 'paper0', survey1: 'paper1', survey2: 'paper2', thimbleBig: 'thimble' };
/** How far beyond the fence the fog begins, and how much further on it is thickest. */
const FOG = { off: 14, deep: 215 } as const;
/** Driving out, how far ahead of the cab the fog hangs back, and how deep it is by then: enough that its far side is never in view. */
const ROAD = { clear: 150, deep: 500 } as const;
const OFF: Look = { tint: [0.16, 0.16, 0.17] };

/** Draws the building, its furniture, and everything that hangs, stands or collects there. */
export class Yard implements Part {
  private readonly walls: Block[];
  private readonly parked: Block[];
  /** The truck that leaves. */
  private readonly out: Block;
  private readonly wires: (readonly [Pt, Pt])[];
  constructor(private h: Home) {
    const { map } = h.g.arena;
    this.walls = map.blocks.filter((b) => b.kind === 'siding');
    this.parked = map.blocks.filter((b) => b.kind === 'cab');
    this.out = this.parked.find((b) => b.y === STATION.truck.y)!;
    const [gate, range, middle, trucks, west] = STATION.lamps.filter((q) => q.pole).map(mount), { office: o } = STATION, wall = (x: number) => ({ x, y: o.y + o.h / 2 });
    this.wires = [[wall(1118), middle], [middle, range], [middle, gate], [wall(1062), trucks], [wall(452), west]];
  }
  private put({ gfx, cam }: Canvas, art: Art, x: number, y: number, a: number, z: number, look: Look = {}) {
    const u = x - cam.x, v = y - cam.y;
    if (u > -140 && v > -140 && u < gfx.width + 140 && v < gfx.height + 140) place(gfx, art, u, v, a, z, look);
  }
  below(c: Canvas) {
    const { deck, radio, hook, desk: table, wallLamp, shelf, office, mount: peg } = STATION, { on } = this.h.lamps, lit = (is: boolean, look: Look = {}) => is ? look : { ...look, ...OFF };
    this.put(c, 'scaleDeck', deck.x - 117, deck.y, 0, 0); this.put(c, 'scaleDeck', deck.x + 117, deck.y, Math.PI, 0);
    for (const b of this.h.g.arena.map.blocks) { const art = PLAIN[b.kind]; if (art) this.put(c, art, b.x, b.y, b.a ?? 0, 0); }
    desk.known().forEach((id, i) => { const art = KEPT[id]; if (art) this.put(c, art, shelf.x + 8 + (i % 5) * 7, shelf.y - 5 + (i % 2) * 9, i * 1.3, 19, { sx: 0.42 }); });
    if (has('trophies')) {
      // What was left of the bear, on a board on the wall with its jaws hung open.
      this.put(c, 'board1', peg.x, peg.y - 6, 0, 8, { sx: 0.8, sy: 1.6 });
      for (const s of [-1, 1]) this.put(c, 'haulJaw', peg.x - s * 6, peg.y + 14, HALF + s * 0.3, 14, { flip: s < 0 });
      this.put(c, 'haulHead', peg.x, peg.y + 6, HALF, 18);
    }
    this.put(c, 'radio', radio.x, radio.y - 1, 0, 16, { sx: 0.9 }); this.put(c, 'lantern', hook.x, hook.y, 0, 22, lit(on.table));
    this.put(c, 'lantern', table.x + 43, table.y + 10, 0.5, 20, lit(on.desk, { sx: 0.85 }));
    this.put(c, 'stationSign', 915, office.y + office.h / 2 + 31, 0, 12); this.put(c, 'roadSign', STATION.sign.x, STATION.sign.y, 0, 12);
    this.put(c, 'hanger', wallLamp.x, wallLamp.y - 5, HALF, 0); this.put(c, 'hanger', hook.x, hook.y + 5, -HALF, 0);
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
    // Wires from the building to each pole, then every pole and arm. They are marked as low, or each would throw a shadow like a wall's.
    for (const [from, to] of this.wires) {
      const l = Math.hypot(to.x - from.x, to.y - from.y), a = Math.atan2(to.y - from.y, to.x - from.x), n = Math.ceil(l / 76);
      for (let i = 0; i < n; i++) this.put(c, 'wire', from.x + (to.x - from.x) * (i + 0.5) / n, from.y + (to.y - from.y) * (i + 0.5) / n, a, 2, { sx: l / n / 80, sy: 1, tall: 0.2 });
    }
    for (const q of lamps) {
      const at = mount(q);
      if (q.pole) this.put(c, 'lampPole', at.x, at.y, q.a, 0, { tall: 0.3 });
      this.put(c, 'yardLamp', q.x - Math.cos(q.a) * 5, q.y - Math.sin(q.a) * 5, q.a, 0, { ...(on.yard ? {} : OFF), tall: 0.3 });
    }
    // Fog stands in the trees all round. It starts outside the fence, so the fence itself always shows.
    const { gfx, cam } = c, { yard: { x1, y1, x2, y2 } } = STATION, x = (x1 + x2) / 2;
    // It gives way before the truck, and its middle stays put, so its folds don't slide along with it.
    const cab = this.h.g.aboard ? this.out.x : 0, deep = FOG.deep + (ROAD.deep - FOG.deep) * Math.max(0, Math.min(1, (cab - 1000) / 400)), hw = Math.max(x2 + FOG.off, cab + ROAD.clear) - x + deep, hh = (y2 - y1) / 2 + FOG.off + deep;
    gfx.air.add('bank', { x: x - cam.x, y: (y1 + y2) / 2 - cam.y, hw, hh, z: 120, c: [0.42, 0.5, 0.53], alpha: 0.92, own: 0.34, shift: deep });
  }
}
