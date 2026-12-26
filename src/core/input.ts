export interface Stick { x: number; y: number; mag: number; active: boolean; fire: boolean }

interface StickShape {
  /** Thumb travel for full deflection, in screen pixels. */
  radius: number;
  /** Travel at which the outer firing zone begins. Without it the stick never fires. */
  fire?: number;
}
const MOVE: StickShape = { radius: 52 };
const AIM: StickShape = { radius: 92, fire: 62 };
/** Once firing, the thumb must come back this far inside the line to stop, so it never flickers on the edge. */
const RELEASE = 8;
/** The furthest a stick shifts from the thumb to stay fully usable near a screen edge. */
const SHIFT = 36;

/** One floating thumb stick. It re-centres wherever the thumb lands on its half of the screen. */
class TouchStick {
  readonly value: Stick = { x: 0, y: 0, mag: 0, active: false, fire: false };
  private id = -1;
  private ox = 0;
  private oy = 0;
  constructor(private el: HTMLElement, private restX: () => number, private shape: StickShape) { this.rest(); }

  rest() {
    this.id = -1;
    Object.assign(this.value, { x: 0, y: 0, mag: 0, active: false, fire: false });
    this.place(this.restX(), innerHeight - 100);
    this.el.classList.remove('on', 'fire');
    this.knob(0, 0);
  }
  get free() { return this.id < 0; }
  owns(id: number) { return this.id === id; }
  down(id: number, x: number, y: number) {
    this.id = id;
    const room = (this.shape.fire ?? 0) + 18;
    const near = (v: number, size: number) => v + Math.max(-SHIFT, Math.min(SHIFT, Math.max(room, Math.min(size - room, v)) - v));
    this.ox = near(x, innerWidth);
    this.oy = near(y, innerHeight);
    this.value.active = true;
    this.place(this.ox, this.oy);
    this.el.classList.add('on');
    this.move(x, y);
  }
  move(x: number, y: number) {
    const dx = x - this.ox, dy = y - this.oy, d = Math.hypot(dx, dy);
    const mag = Math.min(1, d / this.shape.radius);
    this.value.mag = d < 7 ? 0 : mag;
    if (this.shape.fire) {
      this.value.fire = d >= this.shape.fire - (this.value.fire ? RELEASE : 0);
      this.el.classList.toggle('fire', this.value.fire);
    }
    if (d > 0) { this.value.x = dx / d; this.value.y = dy / d; }
    this.knob(this.value.x * mag * this.shape.radius, this.value.y * mag * this.shape.radius);
  }
  private place(x: number, y: number) { this.el.style.left = `${x}px`; this.el.style.top = `${y}px`; }
  private knob(x: number, y: number) { (this.el.firstElementChild as HTMLElement).style.transform = `translate(${x}px,${y}px)`; }
}

export class Input {
  readonly left: TouchStick;
  readonly right: TouchStick;
  constructor(surface: HTMLElement, l: HTMLElement, r: HTMLElement) {
    this.left = new TouchStick(l, () => 130, MOVE);
    this.right = new TouchStick(r, () => innerWidth - 130, AIM);
    surface.addEventListener('pointerdown', (e) => {
      const s = e.clientX < innerWidth / 2 ? this.left : this.right;
      if (s.free) s.down(e.pointerId, e.clientX, e.clientY);
    });
    addEventListener('pointermove', (e) => {
      for (const s of [this.left, this.right]) if (s.owns(e.pointerId)) s.move(e.clientX, e.clientY);
    });
    const up = (e: PointerEvent) => { for (const s of [this.left, this.right]) if (s.owns(e.pointerId)) s.rest(); };
    addEventListener('pointerup', up);
    addEventListener('pointercancel', up);
    addEventListener('resize', () => this.reset());
    document.addEventListener('visibilitychange', () => this.reset());
    // iOS still zooms and scrolls on some gestures unless touchmove is cancelled outright.
    document.addEventListener('touchmove', (e) => { if (!(e.target as Element).closest?.('.sheet')) e.preventDefault(); }, { passive: false });
    document.addEventListener('gesturestart', (e) => e.preventDefault());
    document.addEventListener('dblclick', (e) => e.preventDefault());
  }
  reset() { this.left.rest(); this.right.rest(); }
}
