export const TAU = Math.PI * 2;
export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
/** Shortest signed difference between two angles. */
export const angleTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
export const turn = (from: number, to: number, t: number) => from + angleTo(from, to) * clamp(t, 0, 1);

/** Seeded random numbers, so any run or map can be replayed from its seed. */
export class Rng {
  constructor(private s: number) {}
  next() {
    this.s = (this.s + 0x6d2b79f5) | 0;
    let t = Math.imul(this.s ^ (this.s >>> 15), 1 | this.s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(a: number, b: number) { return a + this.next() * (b - a); }
  chance(p: number) { return this.next() < p; }
  weighted<T>(items: readonly { item: T; weight: number }[]): T {
    let r = this.next() * items.reduce((a, i) => a + i.weight, 0);
    for (const i of items) if ((r -= i.weight) <= 0) return i.item;
    return items[items.length - 1].item;
  }
}
