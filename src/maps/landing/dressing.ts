import type { Plan } from '../../map/plan';
import type { Version } from './landmarks';

/**
 * What the landing is made of, and everything lying about it that nobody can bump into. Where the solid things stand is
 * decided in landmarks.ts, and nothing here moves them. For edges over the water, the water is toward -y of the piece.
 */
interface Dressing { /** What each kind of thing is drawn as here, and `floor` for the boards. */ looks: Record<string, string>; /** The same for the floor above. */ up?: Record<string, string>; /** Boards under the open sky, where they differ. */ walk?: string; /** One for each version. */ add?: ((p: Plan) => void)[]; /** The same for the floor above. */ aloft?: ((p: Plan) => void)[] }
const BACK = Math.PI;
/** Something along a straight edge, from one end to the other, with its water side to the left of the way it runs. */
const edge = (p: Plan, kind: string, x1: number, y1: number, x2: number, y2: number) => p.dress(kind, (x1 + x2) / 2, (y1 + y2) / 2, Math.hypot(x2 - x1, y2 - y1) / 2, Math.atan2(y2 - y1, x2 - x1));
const all = (p: Plan, kind: string, r: number, at: readonly (readonly [x: number, y: number, a?: number])[]) => { for (const [x, y, a] of at) p.dress(kind, x, y, r, a); };

/** The beams under an open stage: its four edges, and joists across it. */
const trestle = (p: Plan, x: number, y: number, w: number, h: number) => {
  for (const s of [-1, 1]) p.dress('trestle', x, y + s * (h / 2 - 3), w / 2);
  for (let i = 0, n = Math.round(w / 62); i <= n; i++) p.dress('trestle', x + (i / n - 0.5) * (w - 8), y, h / 2, Math.PI / 2);
};

const DRESSING: Record<string, Dressing> = {
  barge: {
    looks: { wall: 'cabin', floor: 'deck' },
    add: [
      (p) => {
        all(p, 'tyre', 15, [[-210, -174], [-98, -174], [108, -174]]); p.dress('nameboard', 20, -171, 63, BACK).dress('nameboard', 46, 171, 63);
        p.dress('derrick', 98, -14, 100, BACK + 0.14).dress('anchorIron', 404, -26, 34, 0.5).dress('coil', -432, 52, 17).dress('coil', 262, 34, 16);
        all(p, 'silt', 44, [[-250, 178, 0.1], [30, 180, 3.2], [100, 176, 0], [300, 172, 2.9], [400, 128, 2.6], [-392, 170, 0.2]]);
      },
      (p) => {
        all(p, 'tyre', 15, [[-200, -174], [-100, -174]]); p.dress('nameboard', -196, 171, 63);
        p.dress('breach', -18, -116, 44, 1.45).dress('breach', -14, 128, 40, 1.7).dress('coil', -432, 52, 17).dress('anchorIron', 400, 40, 34, 0.4);
        all(p, 'silt', 44, [[-330, 178, 0.1], [90, 206, 3.2], [350, 212, 2.9], [-392, 170, 0.2]]);
      },
    ],
  },
  dock: {
    looks: { floor: 'pier', crate: 'freight', crane: 'dockCrane', leg: 'pile' },
    up: { floor: 'deck' },
    add: [
      (p) => {
        edge(p, 'dockEdge', -380, -322, 380, -322); edge(p, 'dockEdge', 387, -314, 387, -40); edge(p, 'dockEdge', -387, -40, -387, -314);
        all(p, 'pilehead', 15, [[-388, -324], [-232, -332], [-78, -333], [84, -332], [236, -333], [388, -324], [396, -180], [-396, -186], [394, -48], [-394, -48]]);
        all(p, 'cleat', 18, [[-156, -320], [10, -320], [166, -320]]); all(p, 'tyre', 15, [[-310, -335], [-4, -335], [312, -335]]);
        trestle(p, 290, -275, 190, 80); p.dress('net', -112, -112, 54, 0.16).dress('coil', 336, -28, 18).dress('coil', -120, -286, 16, 2);
      },
      (p) => {
        for (const x of [-240, 230]) { const w = x < 0 ? 110 : 120; edge(p, 'dockEdge', x - w, -357, x + w, -357); all(p, 'pilehead', 15, [[x - w - 6, -358], [x + w + 6, -358], [x - w - 10, -200], [x + w + 10, -200]]); all(p, 'cleat', 18, [[x - 50, -355], [x + 50, -355]]); p.dress('tyre', x, -370, 15); }
        edge(p, 'dockEdge', -357, -30, -357, -348); edge(p, 'dockEdge', 357, -348, 357, -30); edge(p, 'dockEdge', -123, -348, -123, -86); edge(p, 'dockEdge', 103, -86, 103, -348); edge(p, 'dockEdge', -118, -87, 98, -87);
        trestle(p, 230, -336, 200, 80); p.dress('net', -238, -36, 50, 0.2).dress('coil', 324, -30, 18);
      },
    ],
  },
  warehouse: {
    looks: { wall: 'brick', planks: 'rack', crate: 'freight' },
    add: [
      (p) => {
        all(p, 'handTruck', 33, [[-60, 132, 0.5], [286, -128, 1.9]]); p.dress('net', 176, 118, 46, 0.3).dress('coil', 262, 150, 16).dress('coil', -330, 150, 15);
        all(p, 'flotsam', 36, [[-200, 236, 0.1], [20, 232, 3], [330, 232, 0.2]]);
      },
      (p) => {
        all(p, 'strake', 44, [[120, 100, 0.5], [286, -20, 1.4], [150, -130, 2.7]]); p.dress('handTruck', -190, 130, 33, 2.4).dress('coil', -320, 150, 16);
        all(p, 'flotsam', 36, [[150, 150, 0.4], [110, -120, 2.8], [310, 120, 1.4]]);
      },
    ],
    aloft: [(q) => { q.dress('handTruck', -230, -60, 33, 0.9).dress('coil', 300, -160, 16).dress('net', 250, 60, 46, 0.4); }, (q) => { q.dress('coil', -300, 140, 16).dress('handTruck', -100, -120, 33, 2.8); }],
  },
  street: {
    looks: { stove: 'stove' }, walk: 'pier',
    add: [0, 1].map(() => (p: Plan) => {
      // Every house in its own paint. A wall belongs to the house whose lamp is nearest, as each has just the one.
      const homes = [...p.lamps];
      for (const b of p.blocks) if (b.kind === 'wall') { const near = homes.reduce((o, l, i) => Math.hypot(l.x - b.x, l.y - b.y) < Math.hypot(homes[o].x - b.x, homes[o].y - b.y) ? i : o, 0); b.look = ['clapLime', 'clapBlue', 'clapRed'][near % 3]; }
      homes.forEach((l, i) => { p.dress('flotsam', l.x + (i % 2 ? 128 : -128), l.y + (l.y > 40 ? 104 : -104), 38, i * 1.3); if (i % 2) p.dress('coil', l.x + 62, l.y + (l.y > 40 ? 40 : -40), 14); });
    }),
  },
  boatyard: {
    looks: { wall: 'clapBlue', leg: 'rib', logs: 'skiff' }, walk: 'pier',
    add: [
      (p) => {
        for (const b of p.blocks) if (b.kind === 'leg' && b.y > -110) b.look = 'ribFar';
        for (let i = 0; i < 6; i++) p.dress('floorTimber', -225 + i * 90, -110, 60 + 26 * Math.sin((i + 0.5) / 6 * Math.PI), Math.PI / 2);
        // Light battens bent round the feet of the ribs, to show the shape she would have had.
        const line = [-292, ...Array.from({ length: 6 }, (_, i) => -225 + i * 90), 290].map((x, i) => ({ x, w: i % 7 ? 97 + 26 * Math.sin((i - 0.5) / 6 * Math.PI) : 8 }));
        for (const s of [-1, 1]) for (let i = 0; i < 7; i++) edge(p, 'ribband', line[i].x, -110 + s * line[i].w, line[i + 1].x, -110 + s * line[i + 1].w);
        edge(p, 'dockEdge', -300, -222, 300, -222);
        all(p, 'strake', 46, [[-150, -160, 0.16], [40, -62, -0.1], [160, -150, 0.3]]); p.dress('oars', -112, 90, 66, 0.3).dress('tarPot', 206, 72, 26).dress('coil', 262, -30, 17).dress('coil', -100, 190, 15);
      },
      (p) => {
        edge(p, 'dockEdge', -330, -213, 330, -213); all(p, 'pilehead', 15, [[-334, -214], [0, -218], [334, -214]]);
        all(p, 'oars', 66, [[-120, -62, 0.7], [70, -78, 2.9]]); p.dress('tarPot', 116, -62, 26, 0.6).dress('tarPot', -60, 148, 24, 2).dress('coil', -262, 170, 16); all(p, 'strake', 46, [[-40, -180, 0.1], [262, 60, 0.9]]);
      },
    ],
  },
  lock: {
    looks: { wall: 'brick', machine: 'pump', stone: 'abutment', floor: 'plain' }, walk: 'pier',
    add: [
      (p) => {
        for (const [a, b] of [[-164, -66], [66, 210]]) { edge(p, 'dockEdge', a, -37, b, -37); edge(p, 'dockEdge', b, 77, a, 77); }
        // The gates hang shut under the walkway, meeting in a point against the stream.
        all(p, 'lockLeaf', 34, [[-32, -46, -0.16], [32, -46, 0.16], [-32, 84, -0.1], [32, 84, 0.1]]);
        p.dress('coil', 110, -8, 16).dress('coil', -380, 120, 16).dress('flotsam', -230, 188, 36, 0.2); },
      (p) => { edge(p, 'dockEdge', -210, 3, -44, 3); edge(p, 'dockEdge', 90, 97, -210, 97); edge(p, 'dockEdge', 92, -87, 152, -87); all(p, 'lockLeaf', 34, [[-6, -98, 0.3], [60, -92, -0.12], [-4, 112, 0.42]]); p.dress('coil', -160, 70, 16).dress('coil', 380, 100, 16); },
    ],
  },
  boom: {
    looks: { post: 'pile', floor: 'pier' },
    add: [
      (p) => { p.dress('chain', -5, 15, 302, -0.05); all(p, 'flotsam', 38, [[-330, -110, 1.3], [330, 120, 1.7]]); },
      (p) => { p.dress('chain', -60, 14, 70, 0.4).dress('coil', 80, -20, 16).dress('cleat', 0, 40, 18, 0.2).dress('net', 20, -6, 40, 0.5); all(p, 'flotsam', 38, [[-320, 110, 1.3], [330, -90, 1.7]]); },
    ],
  },
  chapel: {
    looks: { wall: 'fieldstone', table: 'pew', stone: 'grave', floor: 'flag' }, up: { wall: 'fieldstone' },
    add: [
      (p: Plan) => { p.dress('aisle', -40, -58, 200); },
      (p: Plan) => { p.dress('aisle', -40, -40, 160); all(p, 'flotsam', 36, [[-210, -20, 0.4], [80, -160, 2]]); },
    ].map((more: (p: Plan) => void) => (p: Plan) => { more(p); for (const b of p.blocks) if (b.kind === 'stone') p.dress('mound', b.x, b.y + 45, 36, b.a); }),
  },
  drying: {
    looks: { wall: 'clapRed', planks: 'stack' },
    add: [
      (p) => { all(p, 'handTruck', 33, [[-140, 60, 0.7], [180, 100, 2.6]]); all(p, 'strake', 40, [[-300, 10, 0.4], [320, 20, 1.2]]); },
      (p) => { p.dress('handTruck', -60, -60, 33, 1.1).dress('coil', 52, 60, 16); all(p, 'strake', 40, [[-40, 170, 0.8], [140, 40, 2.2]]); },
    ],
  },
};

/** Every version of a place, with its materials and its clutter. */
export const dressed = (id: string, versions: Version[]): Version[] => versions.map((version, i) => (p) => {
  version(p);
  const { looks, up = looks, walk, add, aloft } = DRESSING[id];
  p.looks = looks;
  if (walk) for (const f of p.paint) if (!f.roof) f.look = walk;
  // A dock crane's jib is drawn with the house that turns with it. The yard's hand crane has a plain spar, drawn from its middle.
  for (const d of p.decor) if (d.kind === 'boom') { if (id === 'dock') d.kind = 'jib'; else Object.assign(d, { kind: 'derrick', x: d.x + Math.cos(d.a) * d.r / 2, y: d.y + Math.sin(d.a) * d.r / 2, r: d.r / 2 }); }
  add?.[i]?.(p);
  // Every light comes from something.
  const lamps = (q: Plan) => { for (const l of q.lamps) q.dress('stormLamp', l.x, l.y, 9); }, { above } = p;
  lamps(p);
  if (above) p.above = (q) => { above(q); q.looks = up; aloft?.[i]?.(q); lamps(q); };
});
