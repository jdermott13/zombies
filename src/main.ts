import { Sound } from './core/audio';
import { Input } from './core/input';
import { Renderer } from './core/renderer';
import { loadSave, writeSave } from './core/save';
import { Scene, WORLD } from './phonetest/scene';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const standalone = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;

interface Save {
  version: number; opens: number; offlineOpen: boolean; bothThumbs: boolean; swapped: boolean; dodged: boolean;
  soundFirst: boolean | null; soundReopened: boolean | null;
  speed: { avg: number; slow: number; worst: number; seconds: number } | null;
}
const save = loadSave<Save>({
  version: 1, opens: 0, offlineOpen: false, bothThumbs: false, swapped: false, dodged: false, soundFirst: null, soundReopened: null, speed: null,
}, (old) => old as Save);
save.opens++;
const saveWorks = writeSave(save);
// HEAD requests skip the offline copy, so this only fails when there is really no connection.
fetch('./', { method: 'HEAD', cache: 'no-store' }).catch(() => { save.offlineOpen = true; writeSave(save); });

const fail = (msg: string) => { $('start').hidden = false; $('start-note').textContent = `Something went wrong: ${msg}`; };
addEventListener('error', (e) => fail(e.message));
addEventListener('unhandledrejection', (e) => fail(String(e.reason)));

$('start-note').textContent = standalone
  ? 'Turn silent mode off and your volume up, then tap Start.'
  : 'You are in a browser tab. For the real test, tap Share, then Add to Home Screen, and open it from there.';

let offlineReady = false;
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
  void navigator.serviceWorker.ready.then(() => { offlineReady = true; });
}
void navigator.storage?.persist?.().catch(() => false);

const gfx = new Renderer($<HTMLCanvasElement>('view'), WORLD);
const sound = new Sound();
const input = new Input($('view'), $('stick-l'), $('stick-r'));
const scene = new Scene(input, sound);
let playing = false;

// --- speed ---
const TARGET_SECONDS = 30;
let frames: number[] = [];
let measured = 0;
function measure(ms: number) {
  if (measured >= TARGET_SECONDS || ms > 1000) return;
  frames.push(ms);
  measured += ms / 1000;
  if (measured < TARGET_SECONDS) return;
  const sorted = [...frames].sort((a, b) => b - a);
  save.speed = {
    avg: Math.round(1000 * frames.length / frames.reduce((a, b) => a + b, 0)),
    slow: Math.round(1000 * frames.filter((f) => f > 25).length / frames.length) / 10,
    worst: Math.round(sorted[0]), seconds: TARGET_SECONDS,
  };
  frames = [];
  writeSave(save);
}

// --- loop: fixed 60 Hz simulation, drawn once per screen refresh ---
const STEP = 1 / 60;
let last = 0, owed = 0, shown = 0, count = 0, fps = 0;
function frame(now: number) {
  requestAnimationFrame(frame);
  const ms = now - last;
  last = now;
  gfx.resize();
  if (playing && innerWidth > innerHeight) {
    measure(ms);
    owed = Math.min(owed + ms / 1000, 0.1);
    while (owed >= STEP) { scene.update(STEP); owed -= STEP; }
    if (input.bothUsed && !save.bothThumbs) { save.bothThumbs = true; writeSave(save); }
  }
  scene.draw(gfx);
  count++;
  if (now - shown > 500) {
    fps = Math.round(count * 1000 / (now - shown));
    shown = now;
    count = 0;
    const left = Math.ceil(TARGET_SECONDS - measured);
    $('hud').textContent = `${fps} fps · ${scene.kills} kills${left > 0 ? ` · measuring speed, ${left}s left` : ' · speed measured'}`;
  }
}
requestAnimationFrame((t) => { last = t; frame(t); });

// --- buttons ---
const tap = (id: string, fn: () => void) => $(id).addEventListener('click', fn);
const press = (id: string, fn: () => void) => $(id).addEventListener('pointerdown', fn);
tap('btn-start', () => { sound.start(); $('start').hidden = true; $('controls').hidden = false; playing = true; });
press('btn-swap', () => { scene.swap(); save.swapped = true; writeSave(save); });
press('btn-dodge', () => { scene.roll(); save.dodged = true; writeSave(save); });
tap('btn-results', () => { playing = false; input.reset(); showResults(); $('results').hidden = false; });
tap('btn-back', () => { $('results').hidden = true; playing = true; });
const heard = (yes: boolean) => { save[save.opens > 1 ? 'soundReopened' : 'soundFirst'] = yes; writeSave(save); showResults(); };
tap('sound-yes', () => heard(true));
tap('sound-no', () => heard(false));
tap('btn-copy', () => {
  void navigator.clipboard.writeText(report().map((r) => `${r.ok === null ? 'TO DO' : r.ok ? 'OK' : 'PROBLEM'}: ${r.text}`).join('\n'))
    .then(() => { $('btn-copy').textContent = 'Copied'; }, () => { $('btn-copy').textContent = 'Take a screenshot instead'; });
});

function report(): { ok: boolean | null; text: string }[] {
  const s = save.speed;
  return [
    { ok: standalone ? true : null, text: standalone ? 'Opened from the Home Screen' : 'Add it to your Home Screen and open it from there' },
    { ok: save.offlineOpen ? true : null, text: save.offlineOpen ? 'Opened with no internet' : `Turn on airplane mode, turn off Wi-Fi and open it again${offlineReady ? '' : ' (still saving for offline)'}` },
    { ok: save.soundFirst, text: save.soundFirst === null ? 'Sound: answer below' : `Sound on first open: ${save.soundFirst ? 'heard' : 'silent'}` },
    { ok: save.soundReopened, text: save.soundReopened === null ? 'Close the app fully, reopen it, then answer about sound again' : `Sound after reopening: ${save.soundReopened ? 'heard' : 'silent'}` },
    { ok: save.bothThumbs || null, text: save.bothThumbs ? 'Moving and aiming at the same time works' : 'Move and aim at the same time' },
    { ok: (save.swapped && save.dodged) || null, text: save.swapped && save.dodged ? 'Swap and dodge buttons work' : 'Press Swap and Dodge' },
    { ok: s ? s.avg >= 57 && s.slow < 3 : null, text: s ? `Speed: ${s.avg} fps average, ${s.slow}% slow frames, worst ${s.worst} ms` : 'Play for 30 seconds to measure speed' },
    { ok: !saveWorks ? false : save.opens > 1 || null, text: save.opens > 1 ? `Saves are kept (opened ${save.opens} times)` : 'Saves: reopen to check' },
    { ok: true, text: `Screen ${gfx.width} x ${gfx.height} at ${devicePixelRatio}x, audio ${sound.state}, ${sound.rebuilds} audio restarts` },
  ];
}
function showResults() {
  $('checks').replaceChildren(...report().map((r) => {
    const li = document.createElement('li'), b = document.createElement('b');
    li.className = r.ok === null ? 'wait' : r.ok ? 'ok' : 'bad';
    b.textContent = r.ok === null ? 'To do' : r.ok ? 'OK' : 'Problem';
    li.append(b, r.text);
    return li;
  }));
}
