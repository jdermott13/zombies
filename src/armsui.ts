import { light, loadSheets } from './foundui';
import { BLADES, FIRST, GUNS, kit, type BladeId, type GunId, type Kit } from './game/gear';
import { BLADE_HOLDS, GUN_HOLDS } from './game/holds';
import { UNLOCKS, choose, count, has, loadout } from './game/unlocks';

type Slot = keyof Kit;
type ArmId = GunId | BladeId;
const make = <K extends 'section' | 'div' | 'p' | 'button' | 'h1' | 'canvas' | 'b' | 'span' | 'em'>(tag: K, props: object = {}): HTMLElementTagNameMap[K] => Object.assign(document.createElement(tag), props);
const GEAR = { ...GUNS, ...BLADES }, HOLDS = { ...GUN_HOLDS, ...BLADE_HOLDS };
const IDS: Record<Slot, readonly ArmId[]> = { gun: Object.keys(GUNS) as GunId[], blade: Object.keys(BLADES) as BladeId[] };
/** What earns a weapon, for those that have to be earned. */
const feat = (id: ArmId) => id === 'nailGun' || id === 'fellingAxe' ? id : undefined;
export const owned = (id: ArmId) => { const f = feat(id); return !f || has(f); };

/**
 * Picks the weapons a run starts with. This is only the screen: `gear.ts` settles what is held and `unlocks.ts` keeps the choice,
 * so another place to choose can take over from it. A weapon not earned yet can be tried, but that isn't saved.
 */
export class ArmsUi {
  private trial: Partial<Record<Slot, ArmId>> = {};
  private readonly sheet = make('section', { id: 'arms', className: 'sheet', hidden: true });
  private readonly rows = make('div', { id: 'arms-rows' });
  private readonly note = make('span');
  private readonly open = make('button');
  private readonly done = make('button', { className: 'big' });
  private readonly back = make('button', { textContent: 'Back' });
  /** What to do once the weapons are picked, when a run is waiting on it. Only weapons already earned are offered then. */
  private start?: () => void;
  /** The button that opens it for trying out any weapon goes into `home`. */
  constructor(home: HTMLElement) {
    const page = make('div'), foot = make('p');
    this.done.addEventListener('click', () => { this.shut(); this.start?.(); });
    this.back.addEventListener('click', () => this.shut());
    foot.append(this.done, ' ', this.back, ' ', this.note);
    page.append(make('h1', { textContent: 'Starting weapons' }), this.rows, foot);
    this.sheet.append(page);
    document.getElementById('menu')!.after(this.sheet);
    home.append(' ', this.open);
    this.open.addEventListener('click', () => this.show());
    this.refresh();
  }
  /** Whether there is anything to pick between. */
  get choice() { return (['gun', 'blade'] as const).some((slot) => IDS[slot].filter(owned).length > 1); }
  /** Picks the weapons for a run about to begin. */
  ask(start: () => void) { this.show(start); }
  private shut() { this.sheet.hidden = true; this.refresh(); }
  /** What the next run starts with. */
  get kit(): Kit { return kit({ ...loadout(), ...this.trial }, (id) => owned(id) || this.trying); }
  /** Whether a weapon that hasn't been earned is being tried out. Such a run doesn't count. */
  get trying() { return Object.values(this.trial).some((id) => !owned(id)); }
  private refresh() {
    const { gun, blade } = this.kit;
    this.open.textContent = `Weapons: ${GUNS[gun].name}, ${BLADES[blade].name.toLowerCase()}`;
  }
  private pick(slot: Slot, id: ArmId) {
    if (owned(id)) { delete this.trial[slot]; choose(slot, id === FIRST[slot] ? undefined : id); } else this.trial[slot] = id;
    this.show(this.start);
  }
  private show(start?: () => void) {
    const now = this.kit;
    this.start = start;
    this.sheet.hidden = false;
    this.back.hidden = !start;
    this.done.textContent = start ? 'Start' : 'Done';
    this.rows.replaceChildren(...(['gun', 'blade'] as const).flatMap((slot) => IDS[slot].filter((id) => !start || owned(id)).map((id) => {
      const on = now[slot] === id, f = feat(id), sum = f && count(f), e = make('button', { className: on ? 'card on' : 'card' }), pic = make('canvas');
      e.setAttribute('aria-pressed', String(on));
      e.append(make('b', { textContent: GEAR[id].name }), pic, make('span', { textContent: GEAR[id].text }));
      if (f && !owned(id)) e.append(make('em', { textContent: `Locked. ${UNLOCKS[f].goal}${sum ? `: ${sum[0]} of ${sum[1]}` : ''}.` }));
      void loadSheets(HOLDS[id].art).then((s) => light(s, HOLDS[id].art, pic, 0.35, -0.2));
      e.addEventListener('click', () => this.pick(slot, id));
      return e;
    })));
    this.note.textContent = this.trying ? 'With a locked weapon the next run is a test run. Nothing from it is saved.' : start ? 'Every upgrade works on every weapon.' : 'Tap a locked weapon to try it.';
  }
}
