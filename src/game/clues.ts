import type { Sound } from '../core/audio';
import { Rng, TAU } from '../core/math';
import { blockDistance, type Block, type Place } from '../map/world';
import { place, type Art, type Look } from './art';
import type { Event, Game } from './game';
import { within } from './after';
import { ashore, bankside } from './landing';
import type { Canvas, Part, Use } from './parts';

/** Something that can be held up close, named after its drawing. */
export type Find = 'survey0' | 'survey1' | 'survey2' | 'thimbleBig' | 'palm' | 'slips' | 'tag' | 'below'
  | 'bill0' | 'bill1' | 'bill2' | 'roll' | 'pairs' | 'docket' | 'marks' | 'cloth' | 'chart' | 'berth';
export const SHEETS = ['survey0', 'survey1', 'survey2'] as const;

/** What carries over from one run to the next. */
export interface Story { ends: number; last?: { place: string; x: number; y: number }; found: Find[]; /** Maps with nothing left to find out. */ done?: string[]; /** What has been done at the base. */ yard?: string[] }
export const freshStory = (): Story => ({ ends: 0, found: [] });
/** What a run reads when it begins, and who to tell when something is looked at. */
export const desk: { story: Story; look(id: Find): void; /** Everything looked at so far. */ known(): readonly Find[]; reach(map: string): void } = { story: freshStory(), look: () => {}, known: () => desk.story.found, reach: () => {} };
/** Notes where a run came to its end, measured from the nearest landmark, because landmarks move. */
export function remember(story: Story, g: Game) {
  const p = g.ground(g.player), near = [...g.arena.map.places].sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
  if (!near) return;
  story.ends++;
  story.last = { place: near.id, x: Math.round(p.x - near.x), y: Math.round(p.y - near.y) };
}

export interface Thing extends Look { art: Art; x: number; y: number; a: number; z: number; over?: boolean; /** Offered for a closer look, from this spot. */ look?: Find; at?: { x: number; y: number } }
const FIRST = 17, GROUP = 18, REACH = 46;
/** Finds lie far enough apart that only one is ever in reach. */
export const APART = REACH * 2 + 8;
/** How long the rope is held down. */
const PULL = 1.7;
export type Spot = { x: number; y: number };
export const turned = (x: number, y: number, a: number, fx: number, fy: number): Spot => ({ x: x + Math.cos(a) * fx - Math.sin(a) * fy, y: y + Math.sin(a) * fx + Math.cos(a) * fy });
/** Where someone lying down needs clear ground, along the body and out to each hand. */
const LONG: readonly Spot[] = [{ x: -44, y: 0 }, { x: -18, y: 0 }, { x: 8, y: 0 }, { x: 32, y: 0 }];

/** Small things about the camp. Everything is set down before the run begins, and stays where it is. */
export class Clues implements Part {
  readonly things: Thing[] = [];
  private readonly doors: readonly Spot[];
  private rope?: { x: number; y: number; a: number; side: number };
  private pulled = 9;
  /** The rope is kept down. */
  held = false;
  /** Heard now and then beyond the edge of sight. */
  private far = { x: 0, y: 0, vx: 0, vy: 0, left: 0, wait: 40 + Math.random() * 50, beat: 0 };

  constructor(readonly g: Game) {
    const { map } = g.arena;
    this.doors = map.decor.filter((d) => d.kind === 'doorDown' || d.kind === 'doorSplit');
    if (!map.places.length) return;
    // Its own luck, so nothing else about a seed changes.
    const rng = new Rng((Math.round(map.start.x * 7919) ^ Math.round(map.start.y * 104729) ^ map.blocks.length) | 0), { story } = desk;
    if (this.site('barge')) { ashore(this, rng, story); return; }
    this.count(FIRST + story.ends);
    this.cut();
    if (story.last) this.lie(story.last);
    // The one that can only go on a table is set down first, and the rest keep away from it.
    this.small(rng);
    this.hand(rng);
    this.sheets(rng, story.found);
    this.whistle(rng);
    this.pens(rng);
  }
  site(id: string) { return this.g.arena.map.places.find((q) => q.id === id); }
  within(q: Place, kind: string, much = 1.15) { return this.g.arena.map.blocks.filter((b) => b.kind === kind && Math.abs(b.x - q.x) < q.rx * much && Math.abs(b.y - q.y) < q.ry * much); }
  /** Dry, open ground, clear of anything solid, of fallen doors, of stations and of what is already here. */
  free({ x, y }: Spot, r: number) {
    const { arena } = this.g;
    return !arena.map.paint.some((f) => f.closed && Math.hypot(f.x - x, f.y - y) < f.hw + 40 && within(f, x, y, 20)) && arena.field('walk', x, y) > r && arena.field('wet', x, y) < 0.05 && arena.stations.every((s) => Math.hypot(s.x - x, s.y - y) > 80 + r)
      && !this.doors.some((d) => Math.hypot(d.x - x, d.y - y) < 44 + r) && this.things.every((t) => t.over || Math.hypot((t.at ?? t).x - x, (t.at ?? t).y - y) > (t.look ? APART : 60)) && arena.blocks.every((b) => Math.abs(b.x - x) > 260 || Math.abs(b.y - y) > 260 || blockDistance(b, x, y) > r);
  }
  private lies(x: number, y: number, a: number, more: readonly Spot[] = []) { return [...LONG, ...more].every((q) => this.free(turned(x, y, a, q.x, q.y), 13)); }
  /** Somewhere open at one of these places, by lamplight if there is any. */
  spot(rng: Rng, ids: readonly string[], ok: (x: number, y: number) => boolean) {
    const sites = ids.flatMap((id) => this.site(id) ?? []);
    let best: Spot | undefined, top = -Infinity;
    for (let i = 0; i < 260 && sites.length; i++) {
      const s = sites[i % sites.length], q = rng.range(0, TAU), d = Math.sqrt(rng.next()) * 0.85, x = s.x + Math.cos(q) * d * s.rx, y = s.y + Math.sin(q) * d * s.ry;
      const lit = this.g.arena.map.lamps.reduce((n, l) => Math.max(n, 1 - Math.hypot(l.x - x, l.y - y) / l.radius), 0), score = Math.min(0.6, lit) + rng.next() * 0.35;
      if (score > top && ok(x, y)) { best = { x, y }; top = score; }
    }
    return best;
  }

  /** Strokes cut along the tops of the walls, spreading out from one bunk. */
  private count(n: number) {
    const home = this.site('bunkhouse'), bunk = home && this.within(home, 'bunk')[0];
    if (!home || !bunk) return;
    const slots = this.within(home, 'wall').flatMap((b) => {
      const room = Math.floor((b.hw * 2 - 14) / GROUP), a = b.a ?? 0;
      return Array.from({ length: Math.max(0, room) }, (_, i) => ({ ...turned(b.x, b.y, a, (i - (room - 1) / 2) * GROUP, 0), a }));
    }).sort((p, q) => Math.hypot(p.x - bunk.x, p.y - bunk.y) - Math.hypot(q.x - bunk.x, q.y - bunk.y));
    for (let i = 0; i < n; i++) {
      const s = slots[Math.floor(i / 5)], k = i % 5;
      if (!s) return;
      // The latest is still pale. The rest have weathered.
      const v = i === n - 1 ? 1.5 : 0.62 + 0.3 * Math.min(1, i / n);
      this.things.push({ art: (['stroke0', 'stroke1', 'stroke2'] as const)[(i * 7) % 3], ...turned(s.x, s.y, s.a, k < 4 ? (k - 1.5) * 3.4 : 0, 0), a: s.a + (k < 4 ? 0 : 1.05), z: 67, over: true, sx: 1, sy: k < 4 ? 0.95 : 1.35, tint: [v, v, v] });
    }
  }
  private cut() {
    const grove = this.site('oldgrowth');
    const tree = grove && this.within(grove, 'giant').filter((b) => b.r > 28).sort((p, q) => Math.hypot(p.x - grove.x, p.y - grove.y) - Math.hypot(q.x - grove.x, q.y - grove.y))[0];
    if (!tree) return;
    // As wide as it ever was, so every way around it stays the same.
    tree.kind = 'clearcut';
    tree.low = true;
    this.things.push({ art: 'clearcut', x: tree.x, y: tree.y, a: tree.x, z: 0, sx: tree.r / 40, tint: [0.66, 0.66, 0.66] });
  }
  lie(last: NonNullable<Story['last']>) {
    const s = this.site(last.place);
    if (!s) return;
    const { w, h } = this.g.arena, tx = s.x + last.x, ty = s.y + last.y;
    for (let d = 0; d < 520; d += 14) for (let i = 0, n = Math.max(1, Math.round(d / 9)); i < n; i++) {
      const q = i * TAU / n + d, x = tx + Math.cos(q) * d, y = ty + Math.sin(q) * d;
      if (x < 60 || y < 60 || x > w - 60 || y > h - 60 || !this.free({ x, y }, 13)) continue;
      for (let k = 0; k < 8; k++) { const a = last.x + k * TAU / 8; if (this.lies(x, y, a, [{ x: 40, y: 26 }, { x: 2, y: -27 }, { x: -36, y: -16 }])) { this.things.push({ art: 'sleeper', x, y, a, z: 0.4, sx: 0.88 }); return; } }
    }
  }
  private hand(rng: Rng) {
    let a = 0;
    const at = this.spot(rng, ['logyard', 'loading', 'sawmill', 'mess'], (x, y) => { a = rng.range(0, TAU); return this.lies(x, y, a, [{ x: 24, y: 38 }]); });
    // The turn that was tried last may not be the one that fitted, so look again from the place that did.
    if (at) for (let k = 0; k < 24; k++) if (this.lies(at.x, at.y, a = k * TAU / 24, [{ x: 24, y: 38 }])) { this.things.push({ art: 'paid', ...at, a, z: 0.4, sx: 0.88, look: 'palm', at: turned(at.x, at.y, a, 25, 36) }); break; }
  }
  private sheets(rng: Rng, found: readonly Find[]) {
    const order = [...SHEETS].map((id) => ({ id, k: rng.next() + (found.includes(id) ? 1 : 0) })).sort((p, q) => p.k - q.k), where = ['lookout', 'loading', 'mess', 'sawmill', 'logyard', 'stumpfield'];
    for (const { id } of order.slice(0, 2)) {
      const [here] = where.splice(Math.floor(rng.next() * where.length), 1), at = this.spot(rng, [here], (x, y) => this.free({ x, y }, 18));
      if (at) this.things.push({ art: (['paper0', 'paper1', 'paper2'] as const)[SHEETS.indexOf(id)], ...at, a: rng.range(0, TAU), z: 0.5, sx: 0.8, look: id });
    }
  }
  private small(rng: Rng) {
    const tables = ['mess', 'lookout', 'bunkhouse'].flatMap((id) => { const s = this.site(id); return s ? this.within(s, 'table') : []; }), t: Block | undefined = tables[Math.floor(rng.next() * tables.length)], a = rng.range(0, TAU);
    if (t) this.things.push({ art: 'thimble', ...turned(t.x, t.y, t.a ?? 0, t.hw * rng.range(-0.7, 0.7), t.hh * 0.45), a, z: 18, sx: 0.62, look: 'thimbleBig' });
    else { const at = this.spot(rng, ['mess', 'bunkhouse'], (x, y) => this.free({ x, y }, 14)); if (at) this.things.push({ art: 'thimble', ...at, a, z: 0.6, sx: 0.62, look: 'thimbleBig' }); }
  }
  private whistle(rng: Rng) {
    const mill = this.site('sawmill'), walls = mill ? this.within(mill, 'wall').filter((b) => b.hw > 40) : [], b = walls[Math.floor(rng.next() * walls.length)];
    if (!mill || !b) return;
    const a = b.a ?? 0, side = -Math.sin(a) * (mill.x - b.x) + Math.cos(a) * (mill.y - b.y) > 0 ? 1 : -1;
    this.rope = { ...turned(b.x, b.y, a, rng.range(-0.4, 0.4) * b.hw, 0), a, side };
  }
  private pens(rng: Rng) {
    const s = this.site('kennels');
    if (!s) return;
    const { map } = this.g.arena, about = (kind: string) => map.decor.filter((d) => d.kind === kind && Math.abs(d.x - s.x) < s.rx && Math.abs(d.y - s.y) < s.ry), ties = about('tether');
    // Inside the pens first. Bedding out in the yard has a dog's own chain on it.
    const beds = about('straw').map((d) => ({ d, k: rng.next() + (ties.some((t) => Math.hypot(t.x - d.x, t.y - d.y) < 60) ? 1 : 0) })).sort((p, q) => p.k - q.k).map((q) => q.d);
    const drop = (art: Art, d: Spot, sx: number) => {
      for (let i = 0; i < 60; i++) {
        const q = rng.range(0, TAU), o = 6 + i * 0.8, x = d.x + Math.cos(q) * o, y = d.y + Math.sin(q) * o;
        if (map.blocks.some((b) => Math.abs(b.x - x) < 260 && Math.abs(b.y - y) < 260 && blockDistance(b, x, y) < 17) || this.things.some((t) => Math.hypot(t.x - x, t.y - y) < 20)) continue;
        this.things.push({ art, x, y, a: rng.range(0, TAU), z: 1.2, sx });
        return;
      }
    };
    for (const d of beds.slice(0, 3)) drop('shackle', d, 0.72);
    if (beds[0]) drop('boots', beds[0], 0.85);
    // Two, hung side by side.
    const rails = this.within(s, 'fence').filter((b) => b.hw > 34), b = rails[Math.floor(rng.next() * rails.length)];
    if (b) for (const o of [-15, 15]) this.things.push({ art: 'collar', ...turned(b.x, b.y, b.a ?? 0, o, 0), a: (b.a ?? 0) + 1.57 + o * 0.01, z: 30, sx: 0.8 });
  }

  use(): Use | undefined {
    const p = this.g.player, away = (q: Thing) => Math.hypot((q.at ?? q).x - p.x, (q.at ?? q).y - p.y);
    // The nearest, or something lying beside another could never be picked.
    const t = this.things.filter((q) => q.look && !this.sunk(q) && away(q) < REACH).sort((a, b) => away(a) - away(b))[0];
    return t && { label: 'Look closer', act: () => desk.look(t.look!) };
  }
  /** High water covers whatever lies on the ground. */
  private sunk(t: Thing) { const { arena } = this.g; return arena.tide > 0 && t.z < 4 && arena.field('wet', t.x, t.y) > 0.3; }
  react(e: Event) { if (e.t === 'round') this.pulled = 0; }
  sounds(sound: Sound, dt: number) {
    this.pulled = this.held ? Math.min(this.pulled + dt, PULL - 0.1) : this.pulled + dt;
    const f = this.far, p = this.g.player;
    if (!this.things.length) return;
    if (f.left <= 0) {
      if ((f.wait -= dt) > 0) return;
      const a = this.toward() ?? Math.random() * TAU, way = a + (Math.random() < 0.5 ? 1.7 : -1.7);
      Object.assign(f, { x: p.x + Math.cos(a) * 600, y: p.y + Math.sin(a) * 600, vx: Math.cos(way) * 85, vy: Math.sin(way) * 85, left: 3 + Math.random() * 3, wait: 80 + Math.random() * 110, beat: 0 });
      if (this.site('barge') && !bankside(this.g, f, this.next())) { f.left = 0; f.wait = 6; return; }
    }
    f.left -= dt; f.x += f.vx * dt; f.y += f.vy * dt;
    const d = Math.hypot(f.x - p.x, f.y - p.y);
    // Never let anyone catch up with it.
    if (d < 480) f.left = 0;
    else if ((f.beat -= dt) <= 0) { f.beat = 0.24 + Math.random() * 0.1; sound.collar(Math.max(-1, Math.min(1, (f.x - p.x) / 500)), d); }
  }

  /** Which way to come from, once there is a reason to. */
  private toward() {
    const p = this.g.player, to = this.next();
    return to && Math.atan2(to.y - p.y, to.x - p.x);
  }
  private next(): Spot | undefined {
    if (!desk.story.yard?.includes('c')) return;
    const p = this.g.player, known = desk.known(), left = this.things.flatMap((t) => t.look && !known.includes(t.look) ? [t.at ?? t] : []);
    return left.sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
  }

  private put({ gfx, cam }: Canvas, t: Thing) { place(gfx, t.art, t.x - cam.x, t.y - cam.y, t.a, t.z, t); }
  below(c: Canvas) { for (const t of this.things) if (!t.over && !this.sunk(t)) this.put(c, t); }
  above(c: Canvas) {
    for (const t of this.things) if (t.over) this.put(c, t);
    const r = this.rope;
    if (!r) return;
    const { gfx, cam } = c, x = r.x - cam.x, y = r.y - cam.y;
    if (x < -120 || y < -120 || x > gfx.width + 120 || y > gfx.height + 120) return;
    // Hauled down hard, held, let go, and then it swings itself quiet.
    const t = this.pulled, held = t < PULL ? Math.min(1, t / 0.12) : Math.max(0, 1 - (t - PULL) / 0.2), swing = 0.05 * Math.sin(c.time * 1.1) + (t > PULL ? 0.55 * Math.exp(-(t - PULL) * 0.9) * Math.sin((t - PULL) * 5) : 0.03 * Math.sin(t * 40));
    const head = turned(x, y, r.a, 10, 0), out = r.a + r.side * Math.PI / 2, tip = 29 - held * 4, end = turned(head.x, head.y, out + swing * 0.12, tip, 0);
    place(gfx, 'pull', end.x + Math.cos(out + swing * 3) * 6 * (1 - held * 0.5), end.y + Math.sin(out + swing * 3) * 6 * (1 - held * 0.5), out + swing * 3, 44 - held * 14, { sx: 0.9 });
    place(gfx, 'whistle', x, y, r.a, 60, { sx: 0.9 });
    place(gfx, 'lever', head.x + Math.cos(out + swing * 0.12) * tip / 2, head.y + Math.sin(out + swing * 0.12) * tip / 2, out + swing * 0.12, 64 - held * 6, { sx: tip / 32, sy: 0.9 });
    if (t < PULL + 1) for (let i = 0; i < 26; i++) {
      const born = i * PULL / 26, age = this.held ? (c.time + born / PULL) % 1 : t - born;
      if (age < 0 || age > 1) continue;
      const q = i * 2.4, s = 1 + age * 4 * (1 - age * 0.7), v = 0.24 * (1 - age);
      gfx.shape(0, head.x + Math.cos(q) * age * 17 + age * 9, head.y + Math.sin(q) * age * 13 - age * 12, s, s * 0.8, q, 80, 0.16 + v, 0.18 + v, 0.19 + v);
    }
  }
}
