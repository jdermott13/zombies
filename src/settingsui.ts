import { RANGES, isNumber, type Preferences, type Settings } from './core/settings';

const make = <K extends 'section' | 'div' | 'p' | 'button' | 'h1' | 'b' | 'span' | 'nav'>(tag: K, props: object = {}, ...inside: (Node | string)[]): HTMLElementTagNameMap[K] => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...inside);
  return e;
};
const button = (text: string, fn: () => void, className = '') => { const b = make('button', { textContent: text, className }); b.addEventListener('click', fn); return b; };

type Row = [key: keyof Settings, name: string, about?: string];
const ROWS: Record<'Sound' | 'Controls' | 'Picture', Row[]> = {
  Sound: [['effects', 'Effects', 'Weapons, the infected and everything you do'], ['surroundings', 'Surroundings', 'Wind, rain and thunder']],
  Controls: [['sticks', 'Stick size'], ['buttons', 'Button size'], ['lefty', 'Left-handed', 'Aim with the left thumb and move with the right'], ['assist', 'Aim assist', 'Nudges your aim toward an infected close to it']],
  Picture: [['brightness', 'Brightness'], ['shake', 'Screen shake'], ['soft', 'Softer flashes', 'Dims muzzle flashes, lightning and the red when you are hurt']],
};
/** Pages whose contents belong to other screens, which put their own buttons in. */
export type Extra = 'Progress' | 'Testing';
type Page = keyof typeof ROWS | Extra;

/** The settings page: groups down the left, one group at a time beside them. It covers a menu, and closing it goes back there. */
export class SettingsUi {
  private readonly sheet = make('section', { id: 'settings', className: 'sheet', hidden: true });
  private readonly tabs = make('nav');
  private readonly panel = make('div', { id: 'settings-panel' });
  readonly extras: Record<Extra, HTMLElement> = { Progress: make('div', { className: 'extra' }), Testing: make('div', { className: 'extra' }) };
  private page: Page = 'Sound';
  /** Progress stays shut while a run is under way, and so does whatever sets up a new one. */
  private running = false;

  private readonly rows = make('div');
  constructor(private prefs: Preferences, erase: () => void, private closed: () => void) {
    this.panel.append(this.rows, this.extras.Progress, this.extras.Testing);
    this.sheet.append(make('div', {}, this.tabs, this.panel));
    // Before the menu, so the pages opened from here still come out on top of it.
    document.getElementById('menu')!.before(this.sheet);
    this.extras.Progress.append(this.eraser(erase));
  }
  open(running: boolean) {
    this.running = running;
    this.sheet.classList.toggle('running', running);
    if (running && this.page === 'Progress') this.page = 'Sound';
    this.sheet.hidden = false;
    this.show();
  }
  close() { this.sheet.hidden = true; this.closed(); }

  private show() {
    const pages: Page[] = ['Sound', 'Controls', 'Picture', ...(this.running ? [] : ['Progress'] as const), 'Testing'];
    this.tabs.replaceChildren(...pages.map((p) => {
      const b = button(p, () => { this.page = p; this.show(); }, p === this.page ? 'on' : '');
      b.setAttribute('aria-pressed', String(p === this.page));
      return b;
    }), button('Back', () => this.close(), 'back'));
    const { page } = this;
    for (const [name, e] of Object.entries(this.extras)) e.hidden = name !== page;
    this.rows.hidden = page in this.extras;
    if (page !== 'Progress' && page !== 'Testing') this.rows.replaceChildren(...ROWS[page].map((r) => this.row(r)), make('p', {}, button('Reset this page', () => { this.prefs.reset(...ROWS[page].map(([k]) => k)); this.show(); })));
  }
  private row([key, name, about]: Row) {
    const words = make('div', {}, make('b', { textContent: name }), ...(about ? [make('span', { textContent: about })] : [])), tools = make('div', { className: 'tools' }), { prefs } = this;
    if (isNumber(key)) {
      const [low, high] = RANGES[key], value = make('span', { className: 'value' }), less = button('−', () => turn(-1)), more = button('+', () => turn(1));
      const tell = () => { const v = prefs.value[key]; value.textContent = v ? `${Math.round(v * 100)}%` : 'Off'; less.disabled = v <= low; more.disabled = v >= high; };
      const turn = (way: 1 | -1) => { prefs.step(key, way); tell(); };
      less.ariaLabel = `${name}: less`;
      more.ariaLabel = `${name}: more`;
      tools.append(less, value, more);
      tell();
    } else {
      const b = button('', () => { prefs.set({ [key]: !prefs.value[key] }); tell(); }, 'switch'), tell = () => { const on = prefs.value[key]; b.textContent = on ? 'On' : 'Off'; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); };
      b.ariaLabel = name;
      tools.append(b);
      tell();
    }
    return make('div', { className: 'setting' }, words, tools);
  }
  /** Asks twice, and forgets the first answer if the second doesn't follow. */
  private eraser(erase: () => void) {
    const start = 'Erase everything', note = make('span'), b = button(start, () => {
      if (b.textContent !== start) return erase();
      b.textContent = 'Erase for good';
      note.textContent = 'Your best round, unlocks and journal will be gone. Copy your progress first if you might want it back.';
      setTimeout(() => { b.textContent = start; note.textContent = ''; }, 8000);
    });
    return make('p', { id: 'erase' }, b, ' ', note);
  }
}
