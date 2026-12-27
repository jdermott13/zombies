import { writeTrial } from './core/save';
import { unlockAll, type Save } from './game/progress';

const make = <K extends 'div' | 'b' | 'span' | 'button'>(tag: K, props: object = {}, ...inside: Node[]): HTMLElementTagNameMap[K] => { const e = Object.assign(document.createElement(tag), props); e.append(...inside); return e; };

/** The switch that opens everything for testing. It plays from a copy of the save, so real progress waits untouched until it is off again. */
export function testSwitch(home: HTMLElement, real: Save, on: boolean) {
  const b = make('button', { textContent: on ? 'On' : 'Off', className: on ? 'switch on' : 'switch', ariaLabel: 'Unlock everything' });
  const about = make('span', { textContent: on ? 'You are playing from a test copy. Your real progress is safe, and comes back when this is off.' : 'Plays from a test copy with every unlock open. Your real progress waits until this is off again.' });
  b.setAttribute('aria-pressed', String(on));
  b.addEventListener('click', () => {
    // Everything reads the save once, at the start.
    if (writeTrial(on ? undefined : unlockAll(real))) location.reload();
    else about.textContent = 'The phone would not save it. Nothing was changed.';
  });
  // Hidden during a run, because changing it starts the game over.
  home.prepend(make('div', { className: 'setting fresh' }, make('div', {}, make('b', { textContent: 'Unlock everything' }), about), make('div', { className: 'tools' }, b)));
}
