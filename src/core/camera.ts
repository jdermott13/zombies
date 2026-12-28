const FOLLOW = 9;        // how quickly the view catches up with the player, per second
const LEAD = 26;         // furthest the view drifts toward the aim, in pixels
const LEAD_SPEED = 34;   // the drift never moves faster than this, so flicking the aim cannot whip the view

/** Follows the player's position. Aiming only ever causes a slow, slight drift. */
export class Camera {
  x = 0;
  y = 0;
  /** From 0 to 1, how far the view may follow someone out of the world. */
  roam = 0;
  /** From 0 to 1, how far it may follow someone past the sides of the world, but not its top or bottom. */
  adrift = 0;
  /** How far past the top or bottom it may go, in pixels. */
  slack = 0;
  /** How much of each nudge is felt, from 0 to 1. */
  shake = 1;
  private lx = 0;
  private ly = 0;
  private kx = 0;
  private ky = 0;

  snap(x: number, y: number) { this.x = x; this.y = y; this.lx = this.ly = this.kx = this.ky = 0; }
  /** Moves it along with whatever it is on. */
  shift(dx: number, dy: number) { this.x += dx; this.y += dy; }
  /** A small directional nudge, for recoil and heavy hits. */
  kick(angle: number, pixels: number) { this.kx += Math.cos(angle) * pixels * this.shake; this.ky += Math.sin(angle) * pixels * this.shake; }

  update(dt: number, px: number, py: number, aim: number, aiming: boolean) {
    const f = 1 - Math.exp(-FOLLOW * dt);
    this.x += (px - this.x) * f;
    this.y += (py - this.y) * f;
    const dx = (aiming ? Math.cos(aim) * LEAD : 0) - this.lx, dy = (aiming ? Math.sin(aim) * LEAD * 0.7 : 0) - this.ly;
    const d = Math.hypot(dx, dy), step = Math.min(d, LEAD_SPEED * dt);
    if (d > 0.01) { this.lx += dx / d * step; this.ly += dy / d * step; }
    const k = Math.exp(-16 * dt);
    this.kx *= k;
    this.ky *= k;
  }
  /** Top-left corner of the view, kept inside the world unless it is roaming. */
  corner(viewW: number, viewH: number, worldW: number, worldH: number, /** Where the floor being looked at begins. */ top = 0) {
    const clamp = (v: number, max: number, roam = this.roam, slack = 0) => { const kept = max < 0 ? max / 2 : Math.max(-slack, Math.min(max + slack, v)); return kept + (v - kept) * roam; };
    return {
      x: Math.round(clamp(this.x + this.lx - viewW / 2, worldW - viewW, Math.max(this.roam, this.adrift)) + this.kx),
      y: Math.round(top + clamp(this.y + this.ly - viewH / 2 - top, worldH - viewH, this.roam, this.slack) + this.ky),
    };
  }
}
