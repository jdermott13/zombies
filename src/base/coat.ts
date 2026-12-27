import type { Renderer } from '../core/renderer';
import { clamp } from '../core/math';
import { Frame, SIZE, type HoundRig } from '../game/figures';
import type { Foe } from '../game/game';
import { mix } from '../game/motion';

/** Draws what `rig` moves in a coat of its own. `down` is 0 on its feet and 1 lying with its legs folded under. */
export function drawCoat(gfx: Renderer, x: number, y: number, f: Foe, rig: HoundRig, down: number) {
  const root = new Frame(gfx, x, y, f.a, [1, 1, 1]), k = clamp(down, 0, 1), chest = { x: 13 - k * 2, y: rig.curve.x * 0.35 }, rump = { x: -19 + k * 4, y: rig.curve.x * -0.5 + k * 3 }, high = 9 - k * 4;
  for (let i = 0; i < 4; i++) {
    const fore = i < 2, side = i % 2 ? 1 : -1, hip = { x: fore ? chest.x - 1 : rump.x + 2, y: (fore ? chest.y : rump.y) + side * 6 }, p = rig.walk.local(i, f.x, f.y, f.a, SIZE);
    // Lying down, the fore paws go out in front and the hind ones tuck in beside it.
    const foot = { x: mix(p.x, fore ? 31 : -8, k), y: mix(p.y, side * (fore ? 5 : 11), k) };
    root.limb('coat2', hip, { x: (hip.x + foot.x) / 2 + (fore ? -2.5 : mix(3, -7, k)), y: (hip.y + foot.y) / 2 + side * (1.4 + k * (fore ? 2 : 4)) }, foot, [-14, 12], 1.5 + p.lift * 3 * (1 - k), side < 0, 1.2);
  }
  const t = { x: rump.x - 4, y: rump.y }, wag = rig.tail.x;
  root.limb('coat3', t, { x: t.x - 9 + k * 3, y: t.y + wag * 0.5 + k * 5 }, { x: t.x - 17 + k * 11, y: t.y + wag * 1.6 + k * 12 }, [-12, 11], high - 3, false);
  root.limb('coat0', rump, { x: (chest.x + rump.x) / 2, y: -rig.curve.x * 0.9 - k * 2 }, chest, [-19, 13], high, false, 1 + k * 0.08);
  root.turned(rig.head.x, chest.x + 11, chest.y + rig.curve.x * 0.5).put('coat1', 0, 0, high + 1);
}
