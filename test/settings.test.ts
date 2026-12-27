import { describe, expect, it } from 'vitest';
import { DEFAULTS, Preferences, RANGES, readSettings } from '../src/core/settings';

const shelf = (first?: string) => { const kept = new Map(first === undefined ? [] : [['game-settings', first]]); return { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) }; };

describe('settings', () => {
  it('start as the game was made, whatever is stored', () => {
    for (const bad of [undefined, '', 'null', '[]', '{"brightness":"high","lefty":1,"shake":null}', '{oops']) expect(new Preferences(shelf(bad)).value).toEqual(DEFAULTS);
  });
  it('keep good values beside damaged ones, inside their range', () => {
    expect(readSettings({ brightness: 99, effects: -4, lefty: true, shake: 'no', extra: 1 })).toEqual({ ...DEFAULTS, brightness: RANGES.brightness[1], effects: 0, lefty: true });
  });
  it('are remembered the next time', () => {
    const s = shelf(), p = new Preferences(s);
    p.step('sticks', 1);
    p.set({ assist: false });
    expect(new Preferences(s).value).toEqual({ ...DEFAULTS, sticks: 1.1, assist: false });
  });
  it('reach both ends of every range by tapping, and stop there', () => {
    const p = new Preferences(shelf());
    for (const [k, [low, high]] of Object.entries(RANGES) as [keyof typeof RANGES, readonly [number, number, number]][]) {
      for (let i = 0; i < 30; i++) p.step(k, 1);
      expect(p.value[k]).toBe(high);
      for (let i = 0; i < 30; i++) p.step(k, -1);
      expect(p.value[k]).toBe(low);
    }
  });
  it('tell whoever follows them at once and on every change', () => {
    const p = new Preferences(shelf()), heard: number[] = [];
    p.follow((s) => heard.push(s.effects));
    p.step('effects', -1);
    p.set({ soft: true });
    p.reset('effects');
    expect(heard).toEqual([1, 0.9, 0.9, 1]);
    expect(p.value.soft).toBe(true);
  });
  it('still apply when the phone will not store them', () => {
    const p = new Preferences({ getItem: () => { throw new Error('no'); }, setItem: () => { throw new Error('full'); } });
    p.set({ soft: true });
    expect(p.value.soft).toBe(true);
  });
});
