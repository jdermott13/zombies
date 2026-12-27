import type { WorldMap } from './map/world';

/** Draws a whole map from above, for judging a layout. A testing aid: in a real run you learn the camp on foot. */
export function drawMap(canvas: HTMLCanvasElement, map: WorldMap, you?: { x: number; y: number }) {
  const t = map.terrain, k = 1200 / map.w, deep = map.over?.y ?? map.h, g = canvas.getContext('2d')!;
  canvas.width = Math.round(map.w * k);
  // Upper floors are laid out past the bottom edge, and would only confuse a map.
  canvas.height = Math.round(deep * k);
  if (t) {
    const land = document.createElement('canvas'), q = land.getContext('2d')!, img = q.createImageData(land.width = t.cols, land.height = t.rows);
    for (let i = 0; i < t.cols * t.rows; i++) {
      const [worn, wet, brush, rock] = t.pixels.subarray(i * 4, i * 4 + 4);
      const c = wet > 150 ? [16, 30, 44] : wet > 14 ? [92, 128, 124] : brush > 128 ? rock > 200 ? [84, 84, 80] : rock > 90 ? [50, 60, 48] : [36, 50, 36] : worn > 130 ? [140, 118, 86] : [104, 92, 68];
      img.data.set([...c, 255], i * 4);
    }
    q.putImageData(img, 0, 0);
    g.drawImage(land, 0, 0, canvas.width, Math.round(map.h * k));
  }
  g.scale(k, k);
  const box = (b: { x: number; y: number; hw: number; hh: number; r?: number; a?: number }, c: string) => {
    const r = b.r ?? 0;
    g.save(); g.translate(b.x, b.y); g.rotate(b.a ?? 0); g.fillStyle = c;
    if (b.hw || b.hh) g.fillRect(-b.hw - r, -b.hh - r, (b.hw + r) * 2, (b.hh + r) * 2); else { g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); }
    g.restore();
  };
  for (const p of map.paint) box(p, '#5a452f');
  for (const b of map.blocks) box(b.kind === 'tree' ? { ...b, r: b.r * 2 } : b, b.gate ? '#d9b25c' : b.kind === 'tree' ? '#1a2a1c' : b.kind === 'giant' ? '#3a281a' : '#b9a583');
  g.textAlign = 'center';
  const label = (text: string, x: number, y: number, size: number, c: string) => { g.font = `600 ${size}px system-ui`; g.lineWidth = 18; g.strokeStyle = '#0a0d0ccc'; g.strokeText(text, x, y); g.fillStyle = c; g.fillText(text, x, y); };
  for (const q of map.gates) label(String(q.price), q.x, q.y - 40, 92, '#f0c868');
  for (const s of map.stations) label({ bench: 'Workbench', grindstone: 'Grindstone', aid: 'First aid', still: 'Mutagen Still' }[s.id], s.x, s.y + 100, 92, '#f0a868');
  for (const p of map.places) label(p.name, p.x, p.y, 112, '#f2efe2');
  for (const l of map.over?.lines ?? []) { g.beginPath(); g.moveTo(l.from.x, l.from.y); g.lineTo(l.to.x, l.to.y); g.lineWidth = 9; g.strokeStyle = '#cfd6dc'; g.stroke(); }
  if (you) { g.beginPath(); g.arc(you.x, you.y, 30, 0, 7); g.fillStyle = '#7dff9a'; g.fill(); }
}
