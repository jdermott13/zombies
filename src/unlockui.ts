import { UNLOCKS, count, has, listed, news, seen, type UnlockId } from './game/unlocks';

const make = <K extends 'section' | 'div' | 'p' | 'button' | 'h1' | 'b' | 'span' | 'em'>(tag: K, props: object = {}): HTMLElementTagNameMap[K] => Object.assign(document.createElement(tag), props);

/** Shows what has been unlocked and what earns the rest. Everything it knows comes from `unlocks.ts`, so another screen can take its place. */
export class UnlockUi {
  private readonly sheet = make('section', { className: 'sheet', hidden: true });
  private readonly cards = make('div', { id: 'unlock-cards' });
  private readonly open = make('button');
  private readonly line = make('div', { id: 'unlocked', ariaLive: 'polite' });
  constructor() {
    const page = make('div'), row = make('p'), back = make('button', { textContent: 'Back', className: 'big' });
    back.addEventListener('click', () => { this.sheet.hidden = true; this.refresh(); });
    row.append(back);
    page.append(make('h1', { textContent: 'Unlocks' }), this.cards, row);
    this.sheet.style.background = '#0a0d0c';
    this.sheet.append(page);
    document.getElementById('menu')!.after(this.sheet);
    document.getElementById('lab-note')!.before(this.open, ' ');
    document.getElementById('controls')!.append(this.line);
    this.open.addEventListener('click', () => this.show());
    this.refresh();
  }
  /** Brings the menu button up to date. While nothing can be unlocked yet, there is no button. */
  refresh() {
    const n = news().length;
    this.open.hidden = !listed().length;
    this.open.textContent = n ? `Unlocks: ${n} new` : 'Unlocks';
    this.open.classList.toggle('new', n > 0);
  }
  private show() {
    const fresh = news(), ids = listed();
    this.cards.replaceChildren(...[...ids.filter(has), ...ids.filter((id) => !has(id))].map((id) => {
      const { name, text, goal } = UNLOCKS[id], own = has(id), sum = own ? undefined : count(id), e = make('div', { className: own ? 'card own' : 'card' });
      e.append(make('b', { textContent: name }), make('span', { textContent: text }), make('em', { textContent: own ? fresh.includes(id) ? 'New' : 'Unlocked' : `${goal}${sum ? `: ${sum[0]} of ${sum[1]}` : ''}` }));
      return e;
    }));
    seen();
    this.sheet.hidden = false;
  }
  /** One quiet line during a run, late enough not to talk over a new round. */
  tell(ids: readonly UnlockId[]) {
    if (!ids.length) return;
    this.line.textContent = `Unlocked: ${ids.map((id) => UNLOCKS[id].name).join(', ')}`;
    this.line.classList.remove('on');
    void this.line.offsetWidth;
    this.line.classList.add('on');
  }
  /** For the end of a run: whatever is new and not looked at yet. */
  note() { const n = news(); return n.length ? ` Unlocked: ${n.map((id) => UNLOCKS[id].name).join(', ')}.` : ''; }
}
