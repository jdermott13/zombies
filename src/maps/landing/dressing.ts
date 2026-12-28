import type { Plan } from '../../map/plan';
import type { Version } from './landmarks';

/**
 * What the landing is made of, and everything lying about it that nobody can bump into. Where the solid things stand is
 * decided in landmarks.ts, and nothing here moves them. For edges over the water, the water is toward -y of the piece.
 */
interface Dressing { /** What each kind of thing is drawn as here, and `floor` for the boards. */ looks: Record<string, string>; /** The same for the floor above. */ up?: Record<string, string>; /** One for each version. */ add?: ((p: Plan) => void)[] }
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
        all(p, 'tyre', 15, [[-200, -174], [-40, -174], [80, -174]]); p.dress('nameboard', 20, -171, 63, BACK).dress('nameboard', 46, 171, 63);
        p.dress('derrick', 98, -14, 100, BACK + 0.14).dress('anchorIron', 404, -26, 34, 0.5).dress('coil', -432, 52, 17).dress('coil', 262, 34, 16);
        all(p, 'silt', 44, [[-250, 178, 0.1], [30, 180, 3.2], [100, 176, 0], [300, 172, 2.9], [400, 128, 2.6], [-392, 170, 0.2]]);
      },
      (p) => {
        all(p, 'tyre', 15, [[-200, -174], [-100, -174]]); p.dress('nameboard', -196, 171, 63);
        p.dress('breach', -18, -116, 44, 1.45).dress('breach', -14, 128, 40, 1.7).dress('coil', -432, 52, 17).dress('anchorIron', 400, 40, 34, 0.4);
        all(p, 'silt', 44, [[-250, 178, 0.1], [90, 206, 3.2], [350, 212, 2.9], [-392, 170, 0.2]]);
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
