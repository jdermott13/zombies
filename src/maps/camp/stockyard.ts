import type { Plan } from '../../map/plan';

/** Two broad pens and a pair of stalls, all opening onto one wide lane where the feed was carted through. */
export const stockyard = (p: Plan) => {
  p.margin = 72;
  const pen = (x: number, y: number, w: number, h: number, side: 'n' | 's' | 'e' | 'w', at = 0) => p.room(x, y, w, h, [[side, at, 80]], 'fence', null);
  pen(-175, -75, 290, 200, 's', 50); pen(200, -95, 230, 160, 's', -40);
  for (const x of [-265, -175, -85]) p.box('trough', x, -152, 34, 9, 0, { low: true }).dress('straw', x + 10, -90, 24, x);
  for (const x of [150, 245]) p.box('trough', x, -152, 34, 9, 0, { low: true }).dress('straw', x, -95, 24, x);
  pen(130, 135, 84, 80, 'n'); pen(265, 135, 84, 80, 'w');
  p.dress('straw', 130, 145, 22).dress('straw', 268, 135, 22, 1);
  p.box('cart', -40, 85, 30, 17, 0.3).round('barrel', -250, 130, 11).round('barrel', -228, 142, 11).lamp(20, 40, 220, [0.5, 0.62, 0.72]);
  p.spot(-140, 130, 0).spot(30, 150, 0);
};
