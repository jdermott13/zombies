import type { Input } from '../core/input';
import type { Light, Renderer } from '../core/renderer';
import type { Sound } from '../core/audio';

/** A plain-shape scene with the full target load: 24 infected, shadows, fog and lasting blood. */
export const WORLD = { w: 1600, h: 1000 };
const CROWD = 24;
const TAU = Math.PI * 2;

interface Foe { x: number; y: number; vx: number; vy: number; a: number; hp: number; step: number; tint: number; flash: number }
interface Block { x: number; y: number; r: number; hw: number; hh: number; tree: boolean }

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const turn = (from: number, to: number, t: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * t;

export class Scene {
  weapon: 'gun' | 'blade' = 'gun';
  kills = 0;
  shots = 0;
  private p = { x: WORLD.w / 2, y: WORLD.h / 2, a: 0, vx: 0, vy: 0, step: 0 };
  private foes: Foe[] = [];
  private blocks: Block[] = [];
  private lamps = [{ x: 420, y: 300 }, { x: 1180, y: 280 }, { x: 1060, y: 760 }, { x: 360, y: 760 }];
  private cool = 0;
  private dodge = 0;
  private dodgeCool = 0;
  private muzzle = 0;
  private swing = 0;
  private shake = 0;
  private groan = 1;
  private tracer = { x: 0, y: 0, a: 0, len: 0, life: 0 };
  private time = 0;

  constructor(private input: Input, private sound: Sound) {
    const clear = (x: number, y: number, r: number) => Math.hypot(x - this.p.x, y - this.p.y) > 150 + r
      && this.blocks.every((b) => Math.hypot(x - b.x, y - b.y) > r + Math.max(b.r, b.hw) + 46);
    for (let tries = 0; this.blocks.length < 26 && tries < 2000; tries++) {
      const tree = this.blocks.length > 6, r = tree ? rand(15, 24) : 0;
      const hw = tree ? r : rand(50, 90), x = rand(80, WORLD.w - 80), y = rand(80, WORLD.h - 80);
      if (clear(x, y, hw)) this.blocks.push({ x, y, r, hw, hh: tree ? r : 16, tree });
    }
    for (let i = 0; i < CROWD; i++) this.foes.push(this.spawn());
  }

  private spawn(): Foe {
    const a = rand(0, TAU), d = rand(480, 620);
    return {
      x: Math.min(WORLD.w - 20, Math.max(20, this.p.x + Math.cos(a) * d)), y: Math.min(WORLD.h - 20, Math.max(20, this.p.y + Math.sin(a) * d)),
      vx: 0, vy: 0, a, hp: 2, step: rand(0, 9), tint: rand(0, 1), flash: 0,
    };
  }
  swap() { this.weapon = this.weapon === 'gun' ? 'blade' : 'gun'; }
  roll() {
    if (this.dodgeCool > 0) return;
    this.dodge = 0.2;
    this.dodgeCool = 0.7;
  }

  update(dt: number) {
    this.time += dt;
    const { p } = this, l = this.input.left.value, r = this.input.right.value;
    for (const k of ['cool', 'dodge', 'dodgeCool', 'muzzle', 'swing', 'shake'] as const) this[k] = Math.max(0, this[k] - dt);
    this.tracer.life = Math.max(0, this.tracer.life - dt);

    if (this.dodge > 0) {
      const a = l.mag ? Math.atan2(l.y, l.x) : p.a;
      p.vx = Math.cos(a) * 420;
      p.vy = Math.sin(a) * 420;
    } else {
      p.vx += (l.x * l.mag * 150 - p.vx) * Math.min(1, dt * 14);
      p.vy += (l.y * l.mag * 150 - p.vy) * Math.min(1, dt * 14);
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.step += Math.hypot(p.vx, p.vy) * dt * 0.07;
    this.collide(p, 13);
    if (r.mag) p.a = turn(p.a, this.assist(Math.atan2(r.y, r.x)), Math.min(1, dt * 18));
    else if (l.mag) p.a = turn(p.a, Math.atan2(l.y, l.x), Math.min(1, dt * 7));
    if (r.mag > 0.85 && this.cool <= 0) this.attack();

    for (const f of this.foes) {
      const dx = p.x - f.x, dy = p.y - f.y, d = Math.hypot(dx, dy) || 1;
      const speed = d < 30 ? 0 : 46 + f.tint * 34;
      let ax = dx / d * speed, ay = dy / d * speed;
      for (const o of this.foes) {
        const ox = f.x - o.x, oy = f.y - o.y, od = ox * ox + oy * oy;
        if (o !== f && od < 784 && od > 0) { const k = 60 / Math.sqrt(od); ax += ox * k * 0.12 * 4; ay += oy * k * 0.12 * 4; }
      }
      f.vx += (ax - f.vx) * Math.min(1, dt * 5);
      f.vy += (ay - f.vy) * Math.min(1, dt * 5);
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.a = turn(f.a, Math.atan2(dy, dx), Math.min(1, dt * 4));
      f.step += dt * (3 + f.tint * 3);
      f.flash = Math.max(0, f.flash - dt);
      this.collide(f, 12);
    }
    this.groan -= dt;
    if (this.groan <= 0) {
      const f = this.foes[Math.floor(Math.random() * this.foes.length)];
      this.sound.groan(Math.max(-1, Math.min(1, (f.x - p.x) / 260)), Math.hypot(f.x - p.x, f.y - p.y));
      this.groan = rand(0.4, 1.6);
    }
  }

  /** Bends the aim gently toward the nearest target already close to the line of fire. */
  private assist(a: number) {
    let best = 0.2, out = a;
    for (const f of this.foes) {
      const d = Math.hypot(f.x - this.p.x, f.y - this.p.y);
      const off = Math.atan2(f.y - this.p.y, f.x - this.p.x) - a;
      const diff = Math.atan2(Math.sin(off), Math.cos(off));
      if (d < 420 && Math.abs(diff) < best) { best = Math.abs(diff); out = a + diff * 0.65; }
    }
    return out;
  }
  private attack() {
    const { p } = this, ux = Math.cos(p.a), uy = Math.sin(p.a);
    if (this.weapon === 'blade') {
      this.cool = 0.38;
      this.swing = 0.18;
      let hit = false;
      for (const f of [...this.foes]) {
        const dx = f.x - p.x, dy = f.y - p.y, d = Math.hypot(dx, dy);
        if (d < 58 && (dx * ux + dy * uy) / (d || 1) > 0.3) { hit = true; this.hurt(f, 2, ux, uy); }
      }
      this.sound.swing(hit);
      if (hit) this.shake = 0.1;
      return;
    }
    this.cool = 0.6;
    this.muzzle = 0.07;
    this.shake = 0.14;
    this.shots++;
    this.sound.shot();
    let len = 700, target: Foe | undefined;
    for (const b of this.blocks) {
      const t = (b.x - p.x) * ux + (b.y - p.y) * uy, side = Math.abs((b.x - p.x) * uy - (b.y - p.y) * ux);
      const reach = b.tree ? b.r : Math.abs(uy) * b.hw + Math.abs(ux) * b.hh;
      if (t > 0 && t < len && side < reach) len = t;
    }
    for (const f of this.foes) {
      const t = (f.x - p.x) * ux + (f.y - p.y) * uy;
      if (t > 0 && t < len && Math.abs((f.x - p.x) * uy - (f.y - p.y) * ux) < 15) { len = t; target = f; }
    }
    this.tracer = { x: p.x, y: p.y, a: p.a, len, life: 0.06 };
    if (target) this.hurt(target, 1, ux, uy);
  }
  private marks: { x: number; y: number; hw: number; hh: number; a: number; c: number[] }[] = [];
  private hurt(f: Foe, dmg: number, ux: number, uy: number) {
    f.hp -= dmg;
    f.flash = 0.08;
    f.vx += ux * 190;
    f.vy += uy * 190;
    const a = Math.atan2(uy, ux);
    for (let i = 0; i < 9; i++) {
      const s = a + rand(-0.5, 0.5), d = rand(8, 60);
      this.marks.push({ x: f.x + Math.cos(s) * d, y: f.y + Math.sin(s) * d, hw: rand(1.5, 5), hh: rand(1, 2.4), a: s, c: [0.3, 0.02, 0.02] });
    }
    if (f.hp > 0) return;
    this.kills++;
    this.marks.push({ x: f.x, y: f.y, hw: 17, hh: 13, a, c: [0.24, 0.02, 0.02] }, { x: f.x, y: f.y, hw: 12, hh: 8, a, c: [0.2, 0.2, 0.15] });
    Object.assign(f, this.spawn());
  }
  private collide(o: { x: number; y: number }, r: number) {
    o.x = Math.max(r, Math.min(WORLD.w - r, o.x));
    o.y = Math.max(r, Math.min(WORLD.h - r, o.y));
    for (const b of this.blocks) {
      const nx = b.tree ? b.x : Math.max(b.x - b.hw, Math.min(b.x + b.hw, o.x)), ny = b.tree ? b.y : Math.max(b.y - b.hh, Math.min(b.y + b.hh, o.y));
      const dx = o.x - nx, dy = o.y - ny, d = Math.hypot(dx, dy), min = r + (b.tree ? b.r : 0);
      if (d < min && d > 0) { o.x = nx + dx / d * min; o.y = ny + dy / d * min; }
    }
  }

  draw(gfx: Renderer) {
    const { p } = this, j = this.shake * 24;
    const look = 70;
    const cx = Math.round(Math.max(0, Math.min(WORLD.w - gfx.width, p.x + Math.cos(p.a) * look - gfx.width / 2)) + rand(-j, j));
    const cy = Math.round(Math.max(0, Math.min(WORLD.h - gfx.height, p.y + Math.sin(p.a) * look * 0.6 - gfx.height / 2)) + rand(-j, j));
    for (const m of this.marks.splice(0)) gfx.stamp(m.x, m.y, m.hw, m.hh, m.a, m.c[0], m.c[1], m.c[2]);
    gfx.begin();
    const body = (x: number, y: number, a: number, step: number, c: number[], skin: number[], armed: boolean) => {
      const at = (fx: number, fy: number): [number, number] => [x - cx + Math.cos(a) * fx - Math.sin(a) * fy, y - cy + Math.sin(a) * fx + Math.cos(a) * fy];
      const s = Math.sin(step) * 7;
      const part = (k: 0 | 1, fx: number, fy: number, hw: number, hh: number, z: number, q: number[], rot = 0, gloss = 0) =>
        gfx.shape(k, ...at(fx, fy), hw, hh, a + rot, z, q[0], q[1], q[2], gloss);
      part(0, s, -5, 8, 4, 6, [0.1, 0.1, 0.12]);
      part(0, -s, 5, 8, 4, 6, [0.1, 0.1, 0.12]);
      part(0, 0, 0, 8, 14, 22, c);
      if (armed) {
        const w = this.weapon === 'gun';
        const sw = this.swing > 0 ? (this.swing / 0.18 - 0.5) * 2.2 : 0;
        part(0, 10, -8, 9, 4, 25, c, 0.5);
        part(0, 8, 8, 8, 4, 25, c, -0.5);
        if (w) part(1, 24, 1, 16, 1.8, 28, [0.3, 0.3, 0.32], 0, 0.8);
        else { const h = at(18 * Math.cos(sw), 18 * Math.sin(sw) + 4); gfx.shape(1, h[0], h[1], 13, 1.8, a + sw, 28, 0.4, 0.28, 0.16); const e = at(29 * Math.cos(sw), 29 * Math.sin(sw) + 4); gfx.shape(1, e[0], e[1], 4, 6, a + sw, 30, 0.6, 0.62, 0.65, 1); }
      } else {
        part(0, 13, -10, 11, 3.4, 24, skin, 0.12 + s * 0.02);
        part(0, 12, 10, 10, 3.4, 24, skin, -0.12 + s * 0.02);
        part(0, -3, 3, 4, 5, 25, [0.35, 0.03, 0.03], 0, 1);
      }
      part(0, 2, 0, 7, 6.5, 32, armed ? [0.26, 0.15, 0.1] : skin);
      if (!armed) { part(0, 0, -3, 4, 5, 34, [0.55, 0.42, 0.2]); part(0, -3, 2, 4, 4, 34, [0.45, 0.3, 0.15]); }
    };
    for (const f of this.foes) {
      const k = f.flash > 0 ? 2.5 : 1;
      body(f.x, f.y, f.a, f.step, [0.26 * k + f.tint * 0.1, 0.14 * k, 0.12 * k], [0.36 * k, 0.36 * k, 0.28 * k], false);
    }
    body(p.x, p.y, p.a, p.step, [0.2, 0.25, 0.2], [0.5, 0.36, 0.28], true);
    for (const b of this.blocks) {
      if (b.tree) {
        gfx.shape(0, b.x - cx, b.y - cy, b.r, b.r, 0, 110, 0.2, 0.14, 0.1);
        for (let i = 0; i < 7; i++) gfx.shape(0, b.x - cx + Math.cos(i * 0.9 + b.x) * b.r * 1.1, b.y - cy + Math.sin(i * 0.9 + b.x) * b.r * 1.1, b.r * 0.8, b.r * 0.45, i * 0.9 + b.x, 120, 0.08, 0.15, 0.1);
      } else for (let i = -1; i <= 1; i++) gfx.shape(1, b.x - cx + i * 5, b.y - cy + i * 10, b.hw - 5, 6, 0, 60, 0.32, 0.22, 0.14);
    }
    const lights: Light[] = this.lamps.map((q, i) => ({ x: q.x - cx, y: q.y - cy, radius: 150 + Math.sin(this.time * 9 + i * 2) * 6, r: 1, g: 0.5, b: 0.2 }));
    const mx = p.x - cx + Math.cos(p.a) * 42, my = p.y - cy + Math.sin(p.a) * 42;
    if (this.muzzle > 0) lights.unshift({ x: mx, y: my, radius: 260, r: 3, g: 2.1, b: 1.1 });
    if (this.tracer.life > 0) {
      const t = this.tracer, m = (t.len + 40) / 2;
      gfx.shape(1, t.x - cx + Math.cos(t.a) * m, t.y - cy + Math.sin(t.a) * m, Math.max(1, (t.len - 40) / 2), 0.8, t.a, 0, 3, 2.4, 1.4);
    }
    gfx.draw(cx, cy, this.time, { x: p.x - cx + Math.cos(p.a) * 30, y: p.y - cy + Math.sin(p.a) * 30, angle: p.a }, lights);
  }
}
