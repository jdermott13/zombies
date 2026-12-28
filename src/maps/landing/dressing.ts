import type { Plan } from '../../map/plan';
import type { Version } from './landmarks';

/**
 * What the landing is made of, and everything lying about it that nobody can bump into. Where the solid things stand is
 * decided in landmarks.ts, and nothing here moves them. For edges over the water, the water is toward -y of the piece.
 */
interface Dressing { /** What each kind of thing is drawn as here, and `floor` for the boards. */ looks: Record<string, string>; /** The same for the floor above. */ up?: Record<string, string>; /** One for each version. */ add?: ((p: Plan) => void)[] }
const UP = Math.PI / 2, BACK = Math.PI;
/** Something along a straight edge, from one end to the other, with its water side to the left of the way it runs. */
const edge = (p: Plan, kind: string, x1: number, y1: number, x2: number, y2: number) => p.dress(kind, (x1 + x2) / 2, (y1 + y2) / 2, Math.hypot(x2 - x1, y2 - y1) / 2, Math.atan2(y2 - y1, x2 - x1));
const all = (p: Plan, kind: string, r: number, at: readonly (readonly [x: number, y: number, a?: number])[]) => { for (const [x, y, a] of at) p.dress(kind, x, y, r, a); };

const DRESSING: Record<string, Dressing> = {
  barge: {
    looks: { wall: 'cabin', floor: 'deck' },
    add: [
      (p) => {
        // The river side is whole. The land side has silted up, except along the cabin.
        edge(p, 'gutter', -470, -108, -350, -108); edge(p, 'gutter', 350, -108, 470, -108); edge(p, 'wale', -462, -122, 462, -122);
        for (const [a, b] of [[-346, -266], [-174, 144], [236, 346]]) edge(p, 'wale', b, 122, a, 122);
        edge(p, 'headlog', 477, -100, 477, 98); edge(p, 'headlog', -477, 20, -477, -100);
        p.dress('hullCorner', 472, -114, 15, UP).dress('hullCorner', -472, -114, 15);
        all(p, 'bitts', 16, [[404, -106], [-404, -106]]); all(p, 'tyre', 15, [[-250, -132], [-118, -132], [130, -132], [262, -132]]);
        p.dress('nameboard', 4, -128, 63, BACK).dress('hatchCover', 96, 26, 56).dress('coil', -438, -12, 17);
        all(p, 'silt', 44, [[-306, 142, 0.1], [-60, 144, 3.2], [92, 140, 0], [300, 142, 3], [424, 112, 0.1], [-408, 34, 0]]);
      },
      (p) => {
        edge(p, 'wale', -376, -132, -24, -132); edge(p, 'wale', 54, -97, 372, -97); edge(p, 'wale', -484, -98, -386, -98); edge(p, 'wale', 386, -103, 484, -103);
        for (const [a, b] of [[-376, -264], [-168, -24]]) edge(p, 'wale', b, 112, a, 112);
        for (const [a, b] of [[54, 229], [321, 376]]) edge(p, 'wale', b, 137, a, 137);
        edge(p, 'headlog', 492, -92, 492, 54); edge(p, 'headlog', -492, 50, -492, -88);
        p.dress('hullCorner', 490, -100, 15, UP).dress('hullCorner', -490, -96, 15).dress('nameboard', -200, -138, 63, BACK);
        all(p, 'tyre', 15, [[-316, -142], [-96, -142], [130, -107], [300, -107]]);
        p.dress('breach', 14, -78, 46, 1.35).dress('breach', 18, 110, 34, 1.7).dress('coil', 440, -58, 17).dress('hatchCover', -292, -8, 50);
        all(p, 'silt', 44, [[-312, 132, 0.1], [-92, 132, 3.1], [130, 158, 0.1], [352, 156, 3], [-428, 62, 0.1]]);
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
        p.dress('net', -112, -112, 54, 0.16).dress('coil', 336, -28, 18).dress('coil', -120, -286, 16, 2);
      },
      (p) => {
        for (const x of [-240, 230]) { const w = x < 0 ? 110 : 120; edge(p, 'dockEdge', x - w, -357, x + w, -357); all(p, 'pilehead', 15, [[x - w - 6, -358], [x + w + 6, -358], [x - w - 10, -200], [x + w + 10, -200]]); all(p, 'cleat', 18, [[x - 50, -355], [x + 50, -355]]); p.dress('tyre', x, -370, 15); }
        edge(p, 'dockEdge', -357, -30, -357, -348); edge(p, 'dockEdge', 357, -348, 357, -30); edge(p, 'dockEdge', -123, -348, -123, -86); edge(p, 'dockEdge', 103, -86, 103, -348); edge(p, 'dockEdge', -118, -87, 98, -87);
        p.dress('net', -238, -36, 50, 0.2).dress('coil', 324, -30, 18);
      },
    ],
  },
};
/** The jib of a dock crane is drawn with its house, not as a bare boom. */
const RENAMED: Record<string, Record<string, string>> = { dock: { boom: 'jib' } };

/** Every version of a place, with its materials and its clutter. */
export const dressed = (id: string, versions: Version[]): Version[] => versions.map((version, i) => (p) => {
  version(p);
  const { looks, up = looks, add } = DRESSING[id] ?? { looks: {} };
  p.looks = looks;
  for (const d of p.decor) d.kind = RENAMED[id]?.[d.kind] ?? d.kind;
  add?.[i]?.(p);
  // Every light comes from something.
  const lamps = (q: Plan) => { for (const l of q.lamps) q.dress('stormLamp', l.x, l.y, 9); }, { above } = p;
  lamps(p);
  if (above) p.above = (q) => { above(q); q.looks = up; lamps(q); };
});
