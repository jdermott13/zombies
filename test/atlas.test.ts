import { describe, expect, it } from 'vitest';
import { ATLAS, SHEET } from '../src/game/atlas';

describe('the art sheet', () => {
  it('keeps every piece on the sheet and clear of the others', () => {
    const all = Object.entries(ATLAS), bad: string[] = [];
    for (const [i, [name, [x, y, w, h]]] of all.entries()) {
      if (x < 6 || y < 6 || x + w > SHEET.w - 6 || y + h > SHEET.h) bad.push(`${name} is off the sheet`);
      for (const [other, [ox, oy, ow, oh]] of all.slice(i + 1)) if (x < ox + ow + 6 && ox < x + w + 6 && y < oy + oh + 6 && oy < y + h + 6) bad.push(`${name} is too close to ${other}`);
    }
    expect(bad).toEqual([]);
  });
  it('is no bigger than the phone can take', () => { expect(SHEET.w).toBe(2048); expect(SHEET.h).toBeLessThanOrEqual(4096); });
});
