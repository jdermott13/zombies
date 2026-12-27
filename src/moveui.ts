import { writeSave } from './core/save';
import { ATLAS } from './game/atlas';
import { combine, pack, unpack, type Save } from './game/progress';

const make = <K extends 'section' | 'div' | 'textarea' | 'p' | 'button' | 'h1'>(tag: K, props: object = {}): HTMLElementTagNameMap[K] => Object.assign(document.createElement(tag), props);

/**
 * Moves what is kept between two copies of the game on one phone, which cannot see each other's saves.
 * Its button goes into `home`. `running` says whether a run is under way, even a paused one, because pasting would end it.
 */
export function moveProgress(save: Save, home: HTMLElement, running: () => boolean) {
  const sheet = make('section', { className: 'sheet', hidden: true }), page = make('div');
  const box = make('textarea', { rows: 2, spellcheck: false, autocapitalize: 'off', placeholder: 'If the paste button does nothing, hold here and choose Paste.' });
  // 16 pixels or more, or the iPhone zooms in on it.
  box.style.cssText = 'width:100%;font:16px/1.3 ui-monospace,monospace;padding:8px;resize:none;color:inherit;background:#12110d;border:1px solid #4a5750;border-radius:8px;user-select:text;-webkit-user-select:text;touch-action:auto';
  const note = make('p', { ariaLive: 'polite' }), row = make('p');
  const button = (text: string, fn: () => void, big = false) => { const b = make('button', { textContent: text, className: big ? 'big' : '' }); b.addEventListener('click', fn); return b; };
  const say = (text: string) => { note.textContent = text; };

  const copy = async () => {
    const line = pack(save);
    try { await navigator.clipboard.writeText(line); say('Copied. Open the other copy of the game, come to this page, and tap Paste progress.'); }
    catch { box.value = line; box.focus(); box.select(); say('The phone would not copy it by itself. Hold on the text above and choose Copy.'); }
  };
  const take = (text: string) => {
    if (running()) return say('End your run first. Nothing was changed.');
    const other = unpack(text);
    if (!other) return say('That is not a whole piece of copied progress. Nothing was changed. Copy it again and try once more.');
    if (!writeSave(combine(save, other, (id) => id in ATLAS))) return say('The phone would not save it. Nothing was changed.');
    // Everything reads the save once, at the start.
    location.reload();
  };
  const paste = async () => {
    if (box.value.trim()) return take(box.value);
    let text = '';
    try { text = await navigator.clipboard.readText(); } catch { return say('The phone would not hand it over. Hold in the box above, choose Paste, then tap Paste progress again.'); }
    take(text);
  };
  row.append(button('Copy progress', () => void copy(), true), ' ', button('Paste progress', () => void paste(), true), ' ', button('Back', () => { sheet.hidden = true; }));
  page.append(make('h1', { textContent: 'Move progress' }),
    make('p', { textContent: 'Copy in the old copy of the game, then paste in the new one. Your best round, journal and unlocks come across. Anything already here is kept.' }), box, row, note);
  sheet.style.background = '#0a0d0c';
  sheet.append(page);
  document.getElementById('menu')!.after(sheet);
  home.prepend(make('p', { textContent: 'Everything is kept on this phone. Moving it copies your best round, unlocks and journal to another copy of the game.' }), button('Move progress', () => { box.value = ''; say(''); sheet.hidden = false; }));
}
