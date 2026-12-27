import { afterEach, describe, expect, it } from 'vitest';
import { Game, idle } from '../src/game/game';
import { PARTS } from '../src/game/parts';

const plugged = PARTS.length;
afterEach(() => { PARTS.length = plugged; });

describe('parts', () => {
  it('run with the game, offer something to do, and can end the run alive', () => {
    let ran = 0;
    PARTS.push((g) => ({ update() { ran++; }, use: () => ({ label: 'Leave', act: () => g.escape() }) }));
    const g = new Game(1);
    g.update(1 / 60, idle());
    expect(ran).toBe(1);
    g.arena.stations.length = 0;
    expect(g.offer?.label).toBe('Leave');
    g.offer!.act();
    expect([g.over, g.escaped, g.events.some((e) => e.t === 'escape')]).toEqual([true, true, true]);
  });
});
