import { owned } from '../armsui';
import { light, loadSheets } from '../foundui';
import type { Art } from '../game/art';
import { BLADES, FIRST, GUNS, kit, type BladeId, type GunId, type Kit } from '../game/gear';
import { BLADE_HOLDS, GUN_HOLDS } from '../game/holds';
import type { Save } from '../game/progress';
import { UNLOCKS, bought, choose, count, escapes, has, listed, loadout, news, seen, type UnlockId } from '../game/unlocks';
import { CONTRACTS, CONTRACT_IDS, MOST, signed, toggle } from '../game/contracts';
import { UPGRADES, fusionsFor, partsOf, trophiesFor, upgradesFor, type UpgradeId } from '../game/upgrades';
import { DESTINATIONS, chosen } from './places';

const make = <K extends 'section' | 'div' | 'p' | 'button' | 'h1' | 'h2' | 'canvas' | 'b' | 'span' | 'em' | 'i'>(tag: K, props: object = {}, ...inside: (Node | string)[]): HTMLElementTagNameMap[K] => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...inside);
  return e;
};
const button = (text: string, fn: () => void, className = '') => { const b = make('button', { textContent: text, className }); b.addEventListener('click', fn); return b; };
const picture = (art: Art, u = 0.35, v = -0.2) => { const c = make('canvas'); void loadSheets(art).then((s) => light(s, art, c, u, v)); return c; };
type ArmId = GunId | BladeId;
const GEAR = { ...GUNS, ...BLADES }, HOLDS = { ...GUN_HOLDS, ...BLADE_HOLDS };
const needs = (id: ArmId): UnlockId | undefined => id === 'nailGun' || id === 'fellingAxe' ? id : undefined;
const progress = (id: UnlockId) => { const sum = count(id); return sum ? `: ${sum[0]} of ${sum[1]}` : ''; };

/** The weapons picked for the next run, from those already earned. */
export const picked = (): Kit => kit(loadout(), owned);
/** Upgrades held in past runs that this version of the game knows. */
export const practice = (): UpgradeId[] => bought().filter((id): id is UpgradeId => Object.hasOwn(UPGRADES, id));

/** Everything in the base that is read or picked from up close. The yard holds still while one is open. */
export class Sheets {
  private readonly sheet = make('section', { id: 'base-sheet', className: 'sheet', hidden: true });
  private readonly page = make('div');
  /** What is being practised with. */
  trying: UpgradeId[] = [];
  constructor(private on: { pause(): void; resume(): void; armed(kit: Kit): void; practise(ids: UpgradeId[]): void }, private save: Save) {
    this.sheet.append(this.page);
    document.getElementById('menu')!.after(this.sheet);
  }
  private show(title: string, note: string, body: HTMLElement, ...tools: HTMLElement[]) {
    if (this.sheet.hidden) this.on.pause();
    this.sheet.hidden = false;
    this.page.replaceChildren(make('div', { className: 'head' }, make('div', {}, make('h1', { textContent: title }), make('p', { textContent: note })), ...tools, button('Done', () => this.close(), 'big')), body);
  }
  close() { if (this.sheet.hidden) return; this.sheet.hidden = true; this.on.resume(); }

  rack() {
    const now = picked(), body = make('div', { className: 'hooks' });
    for (const [slot, ids] of [['gun', Object.keys(GUNS)], ['blade', Object.keys(BLADES)]] as [keyof Kit, ArmId[]][]) for (const id of ids) {
      const f = needs(id), on = now[slot] === id, e = make('button', { className: `card${on ? ' on' : ''}`, disabled: !owned(id) });
      e.setAttribute('aria-pressed', String(on));
      if (owned(id)) {
        e.append(make('b', { textContent: GEAR[id].name }), picture(HOLDS[id].art), make('span', { textContent: GEAR[id].text }));
        e.addEventListener('click', () => { choose(slot, id === FIRST[slot] ? undefined : id); this.on.armed(picked()); this.rack(); });
      } else if (f) e.append(make('b', { textContent: 'Not earned yet' }), make('span', { textContent: `${UNLOCKS[f].goal}${progress(f)}.` }));
      body.append(e);
    }
    this.show('Weapon locker', 'One gun and one blade go with you. Every upgrade works on all of them.', body);
  }
  survey() {
    const now = chosen(), open = DESTINATIONS.filter((d) => d.open()), body = make('div', { className: 'hooks' });
    for (const d of open) {
      const n = escapes(d.id), on = d === now, e = make('button', { className: `card${on ? ' on' : ''}` }, make('b', { textContent: d.name }), picture(d.art), make('span', { textContent: d.text }), make('em', { textContent: n ? `Escaped ${n === 1 ? 'once' : `${n} times`}` : 'Not escaped yet' }));
      e.setAttribute('aria-pressed', String(on));
      e.addEventListener('click', () => { choose('map', d === DESTINATIONS[0] ? undefined : d.id); this.survey(); });
      body.append(e);
    }
    this.show('Survey wall', open.length > 1 ? 'The truck goes to the one you pick.' : 'Only one road has been drawn so far.', body);
  }
  notices() {
    const now = signed(), body = make('div', { className: 'hooks' }), n = now.length;
    for (const id of CONTRACT_IDS) {
      const on = now.includes(id), e = make('button', { className: `card${on ? ' on' : ''}`, disabled: !on && n >= MOST }, make('b', { textContent: CONTRACTS[id].name }), make('span', { textContent: CONTRACTS[id].text }));
      e.setAttribute('aria-pressed', String(on));
      e.addEventListener('click', () => { if (toggle(id)) this.notices(); });
      body.append(e);
    }
    this.show('Notices', n ? `Signed for ${n} of ${MOST}. On your next runs, ${n === MOST ? 'all three growths' : n === 1 ? 'one of the three growths' : 'two of the three growths'} at every station will be rare.` : `Work under harder terms, and one growth at every station will be rare for each one you sign. Up to ${MOST}, and you can take them down again.`, body);
  }
  ledger() {
    const fresh = news(), ids = listed(), body = make('div', { id: 'ledger' }), total = Object.values(this.save.feats.escapes).reduce((n, v) => n + v, 0);
    for (const id of [...ids.filter((q) => fresh.includes(q)), ...ids.filter((q) => has(q) && !fresh.includes(q)), ...ids.filter((q) => !has(q))]) {
      const { name, text, goal } = UNLOCKS[id], own = has(id), sum = count(id);
      const row = make('div', { className: `entry${own ? ' paid' : ''}${fresh.includes(id) ? ' fresh-ink' : ''}` }, picture('mark', 0.5, 0.2), make('div', {}, make('b', { textContent: goal }), make('span', { textContent: `${name}. ${text}` })), make('i', { textContent: own ? 'Paid' : sum ? `${sum[0]} of ${sum[1]}` : 'Owed' }));
      if (sum && !own) row.style.setProperty('--done', `${sum[0] / sum[1] * 100}%`);
      body.append(row);
    }
    seen();
    this.show('Pay ledger', `Best: round ${this.save.bestRound}, ${this.save.bestKills} kills. Escaped ${total === 1 ? 'once' : `${total} times`}.`, body);
  }
  bench() {
    const have = practice(), body = make('div', { id: 'bench' }), pick = (ids: UpgradeId[]) => { this.trying = ids; this.on.practise(ids); this.bench(); };
    for (const w of ['rifle', 'hatchet'] as const) {
      const of = [...upgradesFor(w), ...trophiesFor(w), ...fusionsFor(w)].filter((id) => have.includes(id));
      if (!of.length) continue;
      body.append(make('h2', { textContent: w === 'rifle' ? 'Gun' : 'Blade' }), ...of.map((id) => {
        const n = this.trying.filter((o) => o === id).length, b = button(UPGRADES[id].name + (n > 1 ? ` x${n}` : ''), () => pick([...this.trying, id]), `chip${n ? ' on' : ''}${partsOf(id) ? ' fused' : ''}`);
        b.style.setProperty('--tint', `rgb(${UPGRADES[id].tint.map((v) => Math.round(60 + v * 195)).join()})`);
        return b;
      }));
    }
    this.show('Practice', 'Anything you have had on a run before. Tap one to add it, and again to stack it. None of it goes with you.', body, button('Clear all', () => pick([])));
  }
}
