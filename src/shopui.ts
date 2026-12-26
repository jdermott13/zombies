import type { Sound } from './core/audio';
import type { Game } from './game/game';
import { STATIONS, type StationId } from './game/shop';
import { UPGRADES, upgradesFor, type UpgradeId } from './game/upgrades';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
export const names = (ids: readonly UpgradeId[]) => [...new Set(ids)].map((id) => {
  const n = ids.filter((o) => o === id).length;
  return UPGRADES[id].name + (n > 1 ? ` x${n}` : '');
}).join(', ');
const tint = (id: UpgradeId) => `rgb(${UPGRADES[id].tint.map((v) => Math.round(60 + v * 195)).join()})`;

function button(text: string, cls: string, onTap?: () => void) {
  const b = Object.assign(document.createElement('button'), { textContent: text, className: cls });
  if (onTap) b.addEventListener('click', onTap);
  return b;
}
function card(id: UpgradeId, foot: string, onTap?: () => void) {
  const e = button('', 'card', onTap);
  e.style.setProperty('--tint', tint(id));
  for (const [tag, text] of [['b', UPGRADES[id].name], ['span', UPGRADES[id].text], ['em', foot]]) e.append(Object.assign(document.createElement(tag), { textContent: text }));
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
    else if (at.id === 'aid') { if (!g.shop.heal()) this.sound.deny(); }
    else {
      const got = g.shop.open();
      if (!got.length) return this.sound.deny();
      this.sound.graft();
      this.show(STATIONS.locker.name, got.length > 1 ? `${got.length} things were inside.` : 'One thing was inside.',
        got.map((u) => card(u, UPGRADES[u].weapon === 'rifle' ? 'On your rifle' : 'On your hatchet')), 'Take it');
      $('btn-reroll').hidden = true;
    }
  }
  private choose(id: StationId) {
    const g = this.game(), { shop } = g, price = shop.price(id), poor = g.scrip < price;
    this.show(STATIONS[id].name, `${poor ? 'You need' : 'Break one off for'} ${price} scrip. You have ${g.scrip}.`, shop.offers(id).map((u) => {
      const own = g.arsenal.owned.filter((o) => o === u).length;
      const c = card(u, own ? `You have ${own}. Another makes it stronger.` : UPGRADES[u].layer === 'form' ? 'Changes the whole weapon' : 'New', () => {
        if (!shop.buy(id, u)) return this.sound.deny();
        this.sound.graft();
        this.leave();
        this.gain(UPGRADES[u].name);
      });
      c.disabled = poor;
      return c;
    }), 'Leave');
    const again = $<HTMLButtonElement>('btn-reroll');
    again.hidden = false;
    again.disabled = g.scrip < shop.rerollPrice;
    again.textContent = `Three others: ${shop.rerollPrice} scrip`;
    again.onclick = () => { if (shop.reroll(id)) { this.sound.swap(); this.choose(id); } else this.sound.deny(); };
  }
  private show(title: string, note: string, cards: HTMLElement[], leave: string) {
    this.pause();
    $('shop').hidden = false;
    $('shop-title').textContent = title;
    $('shop-note').textContent = note;
    $('shop-cards').replaceChildren(...cards);
    $('btn-leave').textContent = leave;
  }
  private leave() {
    $('shop').hidden = true;
    this.resume();
  }
}

const SETS: [string, UpgradeId[]][] = [
  ['Fan of beams', ['arcLamp', 'splitBarrel', 'splitBarrel', 'ricochet']],
  ['Hunting cloud', ['sporeLung', 'homingSpores']],
  ['Orbiting axe', ['thrownAxe', 'fullTurn', 'rust']],
  ['Soak and ignite', ['pitchRounds', 'sparkingSteel']],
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
      Object.assign(document.createElement('h2'), { textContent: w === 'rifle' ? 'Rifle' : 'Hatchet' }),
      ...upgradesFor(w).map((id) => {
        const n = ids.filter((o) => o === id).length;
        const b = button(UPGRADES[id].name + (n > 1 ? ` x${n}` : ''), n ? 'chip on' : 'chip', () => this.pick([...ids, id]));
        b.style.setProperty('--tint', tint(id));
        return b;
      }),
    ]));
    $('lab-note').textContent = names(ids);
  }
}
