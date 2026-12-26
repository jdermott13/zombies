export interface Stick { x: number; y: number; mag: number; active: boolean }

const RADIUS = 52;

/** One floating thumb stick. It re-centres wherever the thumb lands on its half of the screen. */
class TouchStick {
  readonly value: Stick = { x: 0, y: 0, mag: 0, active: false };
  private id = -1;
  private ox = 0;
  private oy = 0;
  constructor(private el: HTMLElement, private restX: () => number) { this.rest(); }

  rest() {
    this.id = -1;
    Object.assign(this.value, { x: 0, y: 0, mag: 0, active: false });
    this.place(this.restX(), innerHeight - 100);
    this.el.classList.remove('on');
    this.knob(0, 0);
  }
  get free() { return this.id < 0; }
  owns(id: number) { return this.id === id; }
  down(id: number, x: number, y: number) {
    this.id = id;
    this.ox = x;
    this.oy = y;
    this.value.active = true;
    this.place(x, y);
    this.el.classList.add('on');
  }
  move(x: number, y: number) {
    const dx = x - this.ox, dy = y - this.oy, d = Math.hypot(dx, dy);
    const mag = Math.min(1, d / RADIUS);
    this.value.mag = mag < 0.12 ? 0 : mag;
    if (d > 0) { this.value.x = dx / d; this.value.y = dy / d; }
    this.knob(this.value.x * mag * RADIUS, this.value.y * mag * RADIUS);
  }
  private place(x: number, y: number) { this.el.style.left = `${x}px`; this.el.style.top = `${y}px`; }
  private knob(x: number, y: number) { (this.el.firstElementChild as HTMLElement).style.transform = `translate(${x}px,${y}px)`; }
}

export class Input {
  readonly left: TouchStick;
  readonly right: TouchStick;
  bothUsed = false;
  constructor(surface: HTMLElement, l: HTMLElement, r: HTMLElement) {
    this.left = new TouchStick(l, () => 130);
    this.right = new TouchStick(r, () => innerWidth - 130);
    surface.addEventListener('pointerdown', (e) => {
      const s = e.clientX < innerWidth / 2 ? this.left : this.right;
      if (s.free) s.down(e.pointerId, e.clientX, e.clientY);
    });
    addEventListener('pointermove', (e) => {
      for (const s of [this.left, this.right]) if (s.owns(e.pointerId)) s.move(e.clientX, e.clientY);
      if (this.left.value.mag > 0.3 && this.right.value.mag > 0.3) this.bothUsed = true;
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
