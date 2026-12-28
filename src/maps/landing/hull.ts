/** The lines of the company's barges, seen from above. The drawings and the solid sides both follow them, so they always agree. */

/** How far out the middle of the bulwark runs at the bow, as a share of the widest part. `t` is 0 where the curve starts and 1 at the stem. */
export const bowLine = (t: number) => Math.max(0.08, 1 - Math.pow(t, 2.4));
/** The same for the stern, which draws in a little and then turns a round corner. */
export const sternLine = (t: number) => (1 - 0.22 * t * t) * (t > 0.7 ? 0.62 + 0.38 * Math.sqrt(Math.max(0, 1 - ((t - 0.7) / 0.3) ** 2)) : 1);
export type End = 'bow' | 'stern';
/** The curve round one end, from one side to the other. x runs from 0 where it leaves the straight to `length` at its tip. */
export function curve(end: End, length: number, half: number, n = 40): { x: number; y: number }[] {
  const line = end === 'bow' ? bowLine : sternLine, side = Array.from({ length: n + 1 }, (_, i) => { const t = Math.sin(i / n * Math.PI / 2); return { x: t * length, y: line(t) * half }; });
  return [...side.map((p) => ({ x: p.x, y: -p.y })), ...side.reverse()];
}
/** Half the thickness of the bulwark that stops people, and how much further out the hull itself reaches. */
export const SIDE = { thick: 6, out: 13 };
/** The stranded barge. */
export const HULL = { half: 150, bow: 250, stern: 130, /** Where the straight sides end. */ x0: -360, x1: 240 };
/** Half the width of a whole barge `x` along from its middle, bow toward +x, for a length, a widest half, and how long each end's curve is. */
export function halfWidth(x: number, length: number, half: number, bow: number, stern: number) {
  const f = length / 2 - x, b = length / 2 + x;
  return f < 0 || b < 0 ? 0 : f < bow ? half * bowLine(1 - f / bow) : b < stern ? half * sternLine(1 - b / stern) : half;
}
/** The one the river takes away: the same boat, smaller. Its deck runs to the bulwark's middle line. */
export const ESCAPE_HULL = { length: 640, half: 95, bow: 160, stern: 85 };
