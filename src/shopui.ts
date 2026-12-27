import type { Sound } from './core/audio';
import type { Game } from './game/game';
import { STATIONS, type StationId } from './game/shop';
import { UPGRADES, fusable, fusionOf, fusionsFor, partsOf, stacks, upgradesFor, type FusedId, type UpgradeId } from './game/upgrades';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
export const names = (ids: readonly UpgradeId[]) => [...new Set(ids)].map((id) => {
  const n = ids.filter((o) => o === id).length;
  return UPGRADES[id].name + (n > 1 ? ` x${n}` : '');
}).join(', ');
/** One line for each upgrade owned, saying what the stack does now. What a fusion was made from still counts, so it is listed too. */
export const effects = (ids: readonly UpgradeId[]) => [...new Set(ids.flatMap((id) => [id, ...partsOf(id) ?? []]))].map((id) => {
  const n = stacks(ids, id);
  return `${UPGRADES[id].name}${n > 1 ? ` x${n}` : ''}: ${UPGRADES[id].level(n)}`;
});
/** How a second form changes the first instead of replacing it. */
const JOINS: Partial<Record<UpgradeId, [UpgradeId, string]>> = {
  arcLamp: ['sporeLung', 'Your clouds stay: one grows wherever the beam lands'],
  sporeLung: ['arcLamp', 'Your beam stays: each cloud burns whoever is nearest'],
  chainsaw: ['headlong', 'Headlong stays: the saw hauls you forward and bites harder'],
  headlong: ['chainsaw', 'The saw stays: it grinds everything you charge past'],
};
const tint = (id: UpgradeId) => `rgb(${UPGRADES[id].tint.map((v) => Math.round(60 + v * 195)).join()})`;

function button(text: string, cls: string, onTap?: () => void) {
  const b = Object.assign(document.createElement('button'), { textContent: text, className: cls });
  if (onTap) b.addEventListener('click', onTap);
  return b;
}
function card(id: UpgradeId, feet: string[], onTap?: () => void) {
  const e = button('', 'card', onTap);
  e.style.setProperty('--tint', tint(id));
  for (const [tag, text] of [['b', UPGRADES[id].name], ['span', UPGRADES[id].text], ...feet.map((f) => ['em', f])]) e.append(Object.assign(document.createElement(tag), { textContent: text }));
  return e;
}

/** Names the cards after it, across the whole width. */
function heading(text: string) {
  const e = Object.assign(document.createElement('h2'), { textContent: text });
  e.style.cssText = 'grid-column:1/-1;font:18px/1.2 var(--painted);margin:6px 0 0';
  return e;
}

/** The station screens. The world holds still while one is open, so there is time to read. */
export class ShopUi {
  constructor(private game: () => Game, private sound: Sound, private pause: () => void, private resume: () => void, private gain: (text: string) => void) {
    $('btn-leave').addEventListener('click', () => this.leave());
  }
  /** Uses whichever station is in reach. */
  use() {
    const g = this.game(), at = g.near;
    if (!at || g.over) return;
    if (STATIONS[at.id].weapon) this.choose(at.id);
    else if (at.id === 'still') { if (g.shop.lit) this.still(); else this.sound.deny(); }
    else if (!g.shop.heal()) this.sound.deny();
  }
  private still() {
    const g = this.game(), { shop } = g, { owned } = g.arsenal, price = shop.price('still'), poor = g.scrip < price, ready = fusable(owned);
    // One line for each upgrade still without its partner, so there is something to look for at the other stations.
    const wants = [...new Set(owned)].flatMap((id) => {
      const into = fusionOf(id), other = into && partsOf(into)!.find((o) => o !== id)!;
      return into && !ready.includes(into) ? [`${UPGRADES[id].name} goes with ${UPGRADES[other!].name}, to make ${UPGRADES[into].name}.`] : [];
    });
    // The first few fill the screen, so with fusions for both weapons it says that there are more further down.
    const sides = ([['Gun', 'rifle'], ['Blade', 'hatchet']] as const).map(([name, w]) => ({ name, ids: ready.filter((u) => UPGRADES[u].weapon === w) })).filter((s) => s.ids.length);
    const more = sides.length > 1 ? ` ${sides[0].ids.length} for the gun, then ${sides[1].ids.length} for the blade further down.` : '';
    const note = ready.length ? `${poor ? 'You need' : 'Fuse two for'} ${price} scrip. You have ${g.scrip}. Both keep doing what they did.${more}`
      : owned.length ? 'Nothing you have goes together yet.' : 'It joins two upgrades into something new. You have none yet.';
    const offer = (u: FusedId) => {
      const own = stacks(owned, u), { level } = UPGRADES[u], c = card(u, own ? [`Now: ${level(own)}`, `With ${own + 1}: ${level(own + 1)}`] : [level(1)], () => {
        if (!shop.fuse(u)) return this.sound.deny();
        this.sound.graft();
        this.leave();
        this.gain(UPGRADES[u].name);
      });
      c.prepend(Object.assign(document.createElement('i'), { textContent: partsOf(u)!.map((o) => UPGRADES[o].name).join(' + ') }));
      c.disabled = poor;
      return c;
    };
    this.show(STATIONS.still.name, note, sides.flatMap(({ name, ids }) => [...(more ? [heading(name)] : []), ...ids.map(offer)]), wants);
    $('btn-reroll').hidden = true;
  }
  private choose(id: StationId) {
    const g = this.game(), { shop } = g, price = shop.price(id), poor = g.scrip < price;
    this.show(STATIONS[id].name, `${poor ? 'You need' : 'Break one off for'} ${price} scrip. You have ${g.scrip}.`, shop.offers(id).map((u) => {
      const own = stacks(g.arsenal.owned, u);
      const { level } = UPGRADES[u], join = JOINS[u];
      const feet = own ? [`Now: ${level(own)}`, `With ${own + 1}: ${level(own + 1)}`] : join && stacks(g.arsenal.owned, join[0]) ? [join[1]] : [level(1)];
      const c = card(u, feet, () => {
        if (!shop.buy(id, u)) return this.sound.deny();
        this.sound.graft();
        this.leave();
        this.gain(UPGRADES[u].name);
      });
      c.disabled = poor;
      return c;
    }));
    const again = $<HTMLButtonElement>('btn-reroll');
    again.hidden = false;
    again.disabled = g.scrip < shop.rerollPrice;
    again.textContent = `Three others: ${shop.rerollPrice} scrip`;
    again.onclick = () => { if (shop.reroll(id)) { this.sound.swap(); this.choose(id); } else this.sound.deny(); };
  }
  private show(title: string, note: string, cards: HTMLElement[], hints: string[] = []) {
    this.pause();
    $('shop').hidden = false;
    $('shop-title').textContent = title;
    $('shop-note').textContent = note;
    $('shop-cards').replaceChildren(...cards);
    $('shop-hints').replaceChildren(...hints.map((text) => Object.assign(document.createElement('span'), { textContent: text })));
  }
  private leave() {
    $('shop').hidden = true;
    this.resume();
  }
}

const SETS: [string, UpgradeId[]][] = [
  ['Fan of beams', ['arcLamp', 'splitBarrel', 'splitBarrel', 'ricochet']],
  ['Hunting cloud', ['sporeLung', 'homingSpores']],
  ['Runaway saw', ['headlong', 'chainsaw', 'redSpray']],
  ['Everything burns', ['pitchRounds', 'secondMouth', 'sparkingSteel']],
  ['Every fusion', [...fusionsFor('rifle'), ...fusionsFor('hatchet')]],
];
/** Lets any mix of upgrades be tried from the menu. */
export class Lab {
  picked: UpgradeId[] = [];
  constructor() {
    $('btn-lab').addEventListener('click', () => { $('lab').hidden = false; });
    $('btn-lab-done').addEventListener('click', () => { $('lab').hidden = true; });
    $('btn-lab-clear').addEventListener('click', () => this.pick([]));
    this.pick([]);
  }
  private pick(ids: UpgradeId[]) {
    this.picked = ids;
    $('lab-sets').replaceChildren(...SETS.flatMap(([name, set]) => [button(name, '', () => this.pick([...set])), ' ']));
    $('lab-chips').replaceChildren(...(['rifle', 'hatchet'] as const).flatMap((w) => [
      Object.assign(document.createElement('h2'), { textContent: w === 'rifle' ? 'Gun' : 'Blade' }),
      ...[...upgradesFor(w), ...fusionsFor(w)].map((id) => {
        const n = ids.filter((o) => o === id).length;
        const b = button(UPGRADES[id].name + (n > 1 ? ` x${n}` : ''), `chip${n ? ' on' : ''}${partsOf(id) ? ' fused' : ''}`, () => this.pick([...ids, id]));
        b.style.setProperty('--tint', tint(id));
        return b;
      }),
    ]));
    $('lab-note').textContent = names(ids);
  }
}
