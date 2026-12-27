import { describe, expect, it } from 'vitest';
import type { Sound } from '../src/core/audio';
import type { Flashlight, Renderer } from '../src/core/renderer';
import { Game, fogRound } from '../src/game/game';
import { half } from '../src/game/art';
import { SIZE } from '../src/game/figures';
import { View } from '../src/game/view';
import { sample } from '../src/maps/sample';

/** Draws one frame without a screen, and returns where the flashlight was. */
function lamp(angle: number, set: (g: Game) => void = () => {}) {
  let flash: Flashlight | undefined, cam = { x: 0, y: 0 };
  const quiet = () => {};
  const gfx = { width: 874, height: 402, draw: (x: number, y: number, _t: number, f: Flashlight) => { cam = { x, y }; flash = f; } };
  const g = new Game(5, 2, sample);
  const screen = new Proxy(gfx, { get: (o, k) => k in o ? o[k as keyof typeof o] : quiet, set: () => true });
  const view = new View(g, screen as unknown as Renderer, new Proxy({}, { get: () => quiet }) as Sound);
  g.player.a = angle;
  set(g);
  view.draw();
  if (!flash) throw new Error('nothing was drawn');
  return { x: flash.x + cam.x - g.player.x, y: flash.y + cam.y - g.player.y, angle: flash.angle, on: flash.on };
}

describe('the flashlight', () => {
  it('shines from the man himself, whichever way he faces and whatever he holds', () => {
    const body = Math.min(half('coat').w, half('coat').h) * SIZE;
    for (let a = -3; a <= 3; a += 0.5) for (const weapon of ['rifle', 'hatchet'] as const) {
      const at = lamp(a, (g) => { g.weapon = weapon; });
      expect(Math.hypot(at.x, at.y)).toBeLessThan(body);
      expect(at.x * Math.cos(a) + at.y * Math.sin(a)).toBeGreaterThan(0);
      expect(at.angle).toBe(a);
    }
  });
  it('can be switched off, except when driving', () => {
    expect(lamp(0).on).toBe(true);
    expect(lamp(0, (g) => { g.lit = false; }).on).toBe(false);
    expect(lamp(0, (g) => { g.lit = false; g.aboard = true; }).on).toBe(true);
  });
});

describe('fog rounds', () => {
  it('come every fifth round, but never with the boss', () => {
    expect(Array.from({ length: 31 }, (_, i) => i).filter(fogRound)).toEqual([5, 15, 25]);
  });
});
