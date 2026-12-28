import { artFiles, type Art } from './game/art';
import { ATLAS, HOME, SHEETS, type SheetName } from './game/atlas';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/** The journal: everything found, one picture at a time. Drag across a picture to move the light. */
export class FoundUi {
  private art?: Art;
  private running = false;
  private light = { x: 0.3, y: 0.15 };
  private asked = 0;
  constructor(private pause: () => void, private resume: () => void) {
    $('btn-found-done').addEventListener('click', () => { $('found').hidden = true; if (this.running) this.resume(); });
    const move = (e: PointerEvent) => { const b = $('found-view').getBoundingClientRect(); this.light = { x: (e.clientX - b.left) / b.width, y: (e.clientY - b.top) / b.height }; void this.draw(); };
    $('found-view').addEventListener('pointerdown', move);
    $('found-view').addEventListener('pointermove', move);
  }
  /** Holds up one thing, where it was found. */
  look(art: Art) { this.open([], art, true); }
  /** Opens the journal at the latest thing in it. `running` is whether a run goes on again afterwards. */
  read(found: readonly Art[], running: boolean) { this.open(found, found[found.length - 1], running); }
  private open(strip: readonly Art[], art: Art | undefined, running: boolean) {
    if (running) this.pause();
    this.running = running;
    this.art = art;
    this.light = { x: 0.3, y: 0.15 };
    const small = strip.map((id) => {
      const b = document.createElement('button'), c = document.createElement('canvas');
      b.append(c);
      b.classList.toggle('on', id === art);
      b.addEventListener('click', () => { this.art = id; for (const o of small) o.classList.toggle('on', o === b); void this.draw(); });
      void loadSheets(id).then((s) => light(s, id, c, 0.3, 0.15));
      return b;
    });
    $('found-strip').replaceChildren(...small);
    $('found-view').hidden = !art;
    $('found-none').hidden = !!art;
    $('btn-found-done').textContent = strip.length || !art ? 'Close' : 'Put it down';
    $('found').hidden = false;
    small[small.length - 1]?.scrollIntoView();
    void this.draw();
  }
  private async draw() {
    const ask = ++this.asked, { art } = this;
    if (!art) return;
    const sheets = await loadSheets(art);
    if (ask === this.asked) light(sheets, art, $<HTMLCanvasElement>('found-view'), this.light.x, this.light.y);
  }
}
const sheets: Partial<Record<SheetName, Promise<ImageData[]>>> = {};
/** The sheet a piece is on, read back once so any screen can light it the way the game does. */
export function loadSheets(art: Art) {
  const name = HOME[art] ?? 'all';
  return sheets[name] ??= Promise.all(artFiles(name).map(async (src) => {
    const img = new Image();
    img.src = src;
    await img.decode();
    const c = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height }), q = c.getContext('2d', { willReadFrequently: true })!;
    q.drawImage(img, 0, 0);
    return q.getImageData(0, 0, c.width, c.height);
  })).catch((e) => { sheets[name] = undefined; throw e; });
}
/** Draws one piece as if a lamp stood over it, at a point given as fractions of its size. */
export function light([color, form, extra]: ImageData[], art: Art, canvas: HTMLCanvasElement, u: number, v: number) {
  const [ox, down, w, h] = ATLAS[art], oy = down - SHEETS[HOME[art] ?? 'all'].y, g = canvas.getContext('2d')!;
  canvas.width = w;
  canvas.height = h;
  const out = g.createImageData(w, h), lx = u * w, ly = v * h;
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
