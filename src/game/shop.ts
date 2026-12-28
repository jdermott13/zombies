import type { Game } from './game';
import { UNLOCKS, has } from './unlocks';
import { UPGRADES, fusable, isTrophy, trophiesFor, trophiesOf, upgradesFor, type FusedId, type UpgradeId, type WeaponId } from './upgrades';

export type StationId = 'bench' | 'grindstone' | 'aid' | 'still';
export const STATIONS: Record<StationId, { name: string; weapon?: WeaponId }> = {
  bench: { name: 'Workbench', weapon: 'rifle' },
  grindstone: { name: 'Grindstone', weapon: 'hatchet' },
  aid: { name: 'First aid' },
  still: { name: 'Mutagen Still' },
};
/** How often a trophy grows at a station by itself, next to 1 for anything common and 0.6 for a form. */
const TROPHY = 0.12;
/** How many stacks deep something grows when it is let into the body instead of paid for. */
export const DEEP = 2;
const AID = 400, AID_RISE = 200, UPGRADE = 500, UPGRADE_RISE = 100, REROLL = 100, FUSE = 600, FUSE_RISE = 200;
export const AID_HEALS = 2;

export class Shop {
  private bought = 0;
  aided = 0;
  private fused = 0;
  private rerolls = 0;
  private round = 0;
  private buds: Partial<Record<StationId, UpgradeId[]>> = {};
  constructor(private g: Game) {}

  price(id: StationId) { return id === 'aid' ? AID + AID_RISE * this.aided : id === 'still' ? FUSE + FUSE_RISE * this.fused : UPGRADE + UPGRADE_RISE * this.bought; }
  /** Whether the still is lit. It stands cold on every map until the player has earned it, even partway through a run.
   *  Test runs earn nothing, so it also goes by the round this run has reached. */
  get lit() { return has('still') || this.g.round >= UNLOCKS.still.round!; }
  /** What to say about a station on the button, and whether it can't be used now. */
  sign(id: StationId): { text: string; poor: boolean } {
    const { name } = STATIONS[id], price = this.price(id);
    if (id === 'still' && !this.lit) return { text: 'A cold still', poor: true };
    if (id === 'aid' && !this.g.terms.aid) return { text: `${name}: emptied`, poor: true };
    if (id === 'aid' && this.g.healthy) return { text: `${name}: not hurt`, poor: true };
    // What goes with what is worth a look even without the scrip.
    if (id === 'still' && !fusable(this.g.arsenal.owned).length) return { text: `${name}: nothing to fuse yet`, poor: false };
    return { text: `${name}: ${price} scrip`, poor: this.g.scrip < price };
  }
  get rerollPrice() {
    if (this.round !== this.g.round) { this.round = this.g.round; this.rerolls = 0; }
    return REROLL * 2 ** this.rerolls;
  }
  /** What a contract brings in: forms, and trophies once the player has earned them. */
  rare(weapon: WeaponId): UpgradeId[] { return [...upgradesFor(weapon).filter((id) => UPGRADES[id].layer === 'form'), ...this.trophies(weapon)]; }
  /** Only what the boss of this map could have left behind. */
  private trophies(weapon: WeaponId): UpgradeId[] { const here: readonly UpgradeId[] = trophiesOf(this.g.arena.map.cast?.boss ?? 'haul'); return has('trophies') ? trophiesFor(weapon).filter((id) => here.includes(id)) : []; }
  /** The three growths on a station, one of them rare for each contract. They stay until one is taken or they are rerolled. */
  offers(id: StationId) {
    const weapon = STATIONS[id].weapon;
    if (!weapon) return [];
    return this.buds[id] ??= this.grow(weapon);
  }
  private grow(weapon: WeaponId) {
    const rare = this.g.contracts.length ? this.pick(this.rare(weapon), Math.min(3, this.g.contracts.length), true) : [];
    return [...rare, ...this.pick([...upgradesFor(weapon), ...this.trophies(weapon)].filter((id) => !rare.includes(id)), 3 - rare.length)];
  }
  private pick(pool: readonly UpgradeId[], n: number, rare = false) {
    const left = [...pool], out: UpgradeId[] = [];
    // Forms are rarer, so finding one feels like an event.
    while (out.length < n && left.length) {
      const id = this.g.rng.weighted(left.map((item) => ({ item, weight: isTrophy(item) && !rare ? TROPHY : UPGRADES[item].layer === 'form' && !rare ? 0.6 : 1 })));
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
  /** Whether there is health left to give for a growth. A test run earns nothing, so it is always offered there. */
  get open() { return (has('infection') || this.g.testing) && this.g.fit > 1; }
  /** Lets a growth into the body instead of paying for it. It takes one health for good, and grows in deeper than any bought one. */
  letIn(id: StationId, upgrade: UpgradeId) {
    if (!this.open || !this.offers(id).includes(upgrade) || !this.g.give()) return false;
    delete this.buds[id];
    this.g.arsenal.add(upgrade, DEEP);
    return true;
  }
  fuse(id: FusedId) {
    if (!this.lit || !fusable(this.g.arsenal.owned).includes(id) || !this.pay(this.price('still'))) return false;
    this.fused++;
    this.g.arsenal.fuse(id);
    return true;
  }
  reroll(id: StationId) {
    if (!this.pay(this.rerollPrice)) return false;
    this.rerolls++;
    delete this.buds[id];
    return true;
  }
  heal() {
    if (!this.g.terms.aid || this.g.healthy || !this.pay(this.price('aid'))) return false;
    this.aided++;
    this.g.heal(AID_HEALS);
    return true;
  }
}
