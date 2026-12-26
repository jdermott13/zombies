import type { Game } from './game';
import { ALL, UPGRADES, upgradesFor, type UpgradeId, type WeaponId } from './upgrades';

export type StationId = 'bench' | 'grindstone' | 'locker' | 'aid';
export interface Station { id: StationId; x: number; y: number }
export const STATIONS: Record<StationId, { name: string; weapon?: WeaponId }> = {
  bench: { name: 'Workbench', weapon: 'rifle' },
  grindstone: { name: 'Grindstone', weapon: 'hatchet' },
  locker: { name: 'Lost property' },
  aid: { name: 'First aid' },
};
const BOX = 950, AID = 400, AID_RISE = 200, UPGRADE = 500, UPGRADE_RISE = 100, REROLL = 100;
export const AID_HEALS = 2;

export class Shop {
  private bought = 0;
  private aided = 0;
  private rerolls = 0;
  private round = 0;
  private buds: Partial<Record<StationId, UpgradeId[]>> = {};
  constructor(private g: Game) {}

  price(id: StationId) { return id === 'locker' ? BOX : id === 'aid' ? AID + AID_RISE * this.aided : UPGRADE + UPGRADE_RISE * this.bought; }
  get rerollPrice() {
    if (this.round !== this.g.round) { this.round = this.g.round; this.rerolls = 0; }
    return REROLL * 2 ** this.rerolls;
  }
  /** The three growths on a station. They stay until one is taken or they are rerolled. */
  offers(id: StationId) {
    const weapon = STATIONS[id].weapon;
    return weapon ? this.buds[id] ??= this.pick(upgradesFor(weapon), 3) : [];
  }
  private pick(pool: readonly UpgradeId[], n: number) {
    const left = [...pool], out: UpgradeId[] = [];
    // Forms are rarer, so finding one feels like an event.
    while (out.length < n && left.length) {
      const id = this.g.rng.weighted(left.map((item) => ({ item, weight: UPGRADES[item].layer === 'form' ? 0.6 : 1 })));
      out.push(id);
      left.splice(left.indexOf(id), 1);
    }
    return out;
  }
  private pay(n: number) {
    if (this.g.scrip < n) return false;
    this.g.scrip -= n;
    return true;
  }
  buy(id: StationId, upgrade: UpgradeId) {
    if (!this.offers(id).includes(upgrade) || !this.pay(this.price(id))) return false;
    this.bought++;
    delete this.buds[id];
    this.g.arsenal.add(upgrade);
    return true;
  }
  reroll(id: StationId) {
    if (!this.pay(this.rerollPrice)) return false;
    this.rerolls++;
    delete this.buds[id];
    return true;
  }
  /** One, two or three random upgrades for either weapon. */
  open() {
    if (!this.pay(BOX)) return [];
    const n = this.g.rng.weighted([{ item: 1, weight: 30 }, { item: 2, weight: 48 }, { item: 3, weight: 22 }]), got = this.pick(ALL, n);
    for (const u of got) this.g.arsenal.add(u);
    return got;
  }
  heal() {
    if (this.g.healthy || !this.pay(this.price('aid'))) return false;
    this.aided++;
    this.g.heal(AID_HEALS);
    return true;
  }
}
