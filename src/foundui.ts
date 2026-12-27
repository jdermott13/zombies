import { artFiles, type Art } from './game/art';
import { ATLAS } from './game/atlas';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/** Holds something up to the light. Drag across it to move the light. */
export class FoundUi {
  private sheets?: Promise<ImageData[]>;
  private shown: Art[] = [];
  private at = 0;
  private running = false;
  private light = { x: 0.3, y: 0.15 };
  private asked = 0;
  constructor(private pause: () => void, private resume: () => void) {
    $('btn-found-done').addEventListener('click', () => { $('found').hidden = true; if (this.running) this.resume(); });
    $('btn-found-next').addEventListener('click', () => { this.at = (this.at + 1) % this.shown.length; void this.draw(); });
    const move = (e: PointerEvent) => { const b = $('found-view').getBoundingClientRect(); this.light = { x: (e.clientX - b.left) / b.width, y: (e.clientY - b.top) / b.height }; void this.draw(); };
    $('found-view').addEventListener('pointerdown', move);
    $('found-view').addEventListener('pointermove', move);
  }
  /** `running` is whether a run goes on again afterwards. */
  open(ids: readonly Art[], running: boolean) {
    if (!ids.length) return;
    if (running) this.pause();
    this.running = running;
    this.shown = [...ids];
    this.at = 0;
    this.light = { x: 0.3, y: 0.15 };
    $('btn-found-next').hidden = ids.length < 2;
    $('btn-found-done').textContent = running ? 'Put it down' : 'Back';
    $('found').hidden = false;
    void this.draw();
  }
  /** The baked art, read back once so it can be lit here the way the game lights it. */
  private load() {
    return this.sheets ??= Promise.all(artFiles.map(async (src) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const c = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height }), q = c.getContext('2d', { willReadFrequently: true })!;
      q.drawImage(img, 0, 0);
      return q.getImageData(0, 0, c.width, c.height);
    })).catch((e) => { this.sheets = undefined; throw e; });
  }
  private async draw() {
    const ask = ++this.asked, [color, form, extra] = await this.load();
    if (ask !== this.asked) return;
    const [ox, oy, w, h] = ATLAS[this.shown[this.at]], canvas = $<HTMLCanvasElement>('found-view'), g = canvas.getContext('2d')!;
    canvas.width = w;
    canvas.height = h;
    const out = g.createImageData(w, h), lx = this.light.x * w, ly = this.light.y * h;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4, s = ((oy + y) * color.width + ox + x) * 4;
      if (extra.data[s + 2] < 128) continue;
      const nx = form.data[s] / 127.5 - 1, ny = form.data[s + 1] / 127.5 - 1, nz = Math.sqrt(Math.max(0.05, 1 - nx * nx - ny * ny)), dx = lx - x, dy = ly - y, dz = 120 - form.data[s + 2] / 4, l = Math.hypot(dx, dy, dz);
      const lit = Math.max(0, (nx * dx + ny * dy + nz * dz) / l) * (1.5 / (1 + (l / 260) ** 2)), hz = dz / l + 1, shine = Math.max(0, (nx * dx / l + ny * dy / l + nz * hz) / Math.hypot(dx / l, dy / l, hz)) ** 26 * extra.data[s] / 255 * 0.7;
      for (let e = 0; e < 3; e++) { const v = color.data[s + e] / 255 * ([0.14, 0.17, 0.2][e] + lit * [1.35, 1.12, 0.8][e]) + shine * [1, 0.86, 0.6][e]; out.data[i + e] = 255 * Math.min(1, (v / (v + 0.62) * 1.5) ** 0.85); }
      out.data[i + 3] = 255;
    }
    g.putImageData(out, 0, 0);
  }
}
