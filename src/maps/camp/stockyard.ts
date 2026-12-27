import type { Plan } from '../../map/plan';

/** Two broad pens and a pair of stalls, all opening onto one wide lane where the feed was carted through. */
export const stockyard = (p: Plan) => {
  p.margin = 72;
  const pen = (x: number, y: number, w: number, h: number, side: 'n' | 's' | 'e' | 'w', at = 0) => p.room(x, y, w, h, [[side, at, 80]], 'fence', null);
  pen(-190, -90, 330, 220, 's', 60); pen(220, -110, 280, 180, 's', -40);
  for (const x of [-290, -190, -90]) p.box('trough', x, -178, 42, 12, 0, { low: true }).dress('straw', x + 10, -100, 32, x);
  for (const x of [160, 275]) p.box('trough', x, -178, 42, 12, 0, { low: true }).dress('straw', x, -110, 32, x);
  pen(130, 165, 130, 120, 'n'); pen(325, 160, 130, 120, 'w');
  p.dress('straw', 130, 180, 30).dress('straw', 330, 160, 30, 1);
  p.box('cart', -60, 115, 52, 30, 0.3).round('barrel', -300, 130, 16).round('barrel', -264, 150, 16).lamp(20, 50, 240, [0.5, 0.62, 0.72]);
  p.spot(-170, 175, 0).spot(-20, 205, 0);
};
