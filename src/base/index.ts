import { Game } from '../game/game';
import { desk } from '../game/clues';
import type { Kit } from '../game/gear';
import { signed } from '../game/contracts';
import { Trophies } from '../game/trophies';
import { has } from '../game/unlocks';
import { compile, type UpgradeId } from '../game/upgrades';
import { station } from '../maps/station';
import { Lamps, Spots, type Hooks, type Home } from './home';
import { Leaving } from './leaving';
import { Pinned } from './bill';
import { Range } from './range';
import { Scale } from './scale';
import { Small } from './small';
import { Toys } from './toys';
import { Yard } from './yard';
import { STATION } from '../maps/station';

export { returned } from './small';
export type { Hooks, Page } from './home';

/** What the base shows of everything done so far. */
export interface Words { /** Where the truck goes, and with what. */ truck(): string; ledger(): string; /** Upgrades there are to practise with. */ upgrades(): number }

/**
 * The place to be between runs. It is an ordinary game on a map of its own, with its own parts and nobody in it,
 * so walking, weapons, light and sound are the same as anywhere else.
 */
export class Base {
  readonly game: Game;
  readonly lamps: Lamps;
  private readonly leaving: Leaving;
  constructor(kit: Kit, hooks: Hooks, words: Words) {
    const { story } = desk, extra = Math.min(STATION.spare.length, story.ends);
    const g = this.game = new Game(1, 1, () => station(undefined, extra), []);
    g.solo = g.calm = true;
    g.arsenal.equip(kit);
    this.lamps = new Lamps(g.arena.map);
    const h: Home = { g, story, lamps: this.lamps, spots: new Spots(g), hooks }, { rack, survey, notices, desk: ledger, shelf } = STATION, scale = new Scale(h);
    this.leaving = new Leaving(h, scale, words.truck);
    h.spots.add(
      { at: [-36, 26].map((o) => ({ x: rack.x + o, y: rack.y + 44 })), label: () => 'Choose your weapons', act: () => hooks.open('rack') },
      { at: [-30, 34].map((o) => ({ x: survey.x + o, y: survey.y + 46 })), label: () => 'Choose where to go', act: () => hooks.open('survey') },
      { at: [-20, 20].map((o) => ({ x: notices.x + o, y: notices.y + 44 })), label: () => { const n = signed().length; return has('contracts') ? n ? `Read the notices: ${n} signed` : 'Read the notices' : undefined; }, act: () => hooks.open('notices') },
      { at: [-30, 14].flatMap((o) => [-44, 44].map((s) => ({ x: ledger.x + o, y: ledger.y + s }))), label: words.ledger, act: () => hooks.open('ledger') },
      { at: [-34, 14].map((o) => ({ x: shelf.x + o, y: shelf.y + 38 })), label: () => desk.known().length ? 'Look through your finds' : undefined, act: () => hooks.open('journal') },
    );
    const toys = new Toys(h), range = new Range(h, words.upgrades), small = new Small(h, scale);
    g.parts.push(new Yard(h), new Trophies(g), scale, toys, range, small, new Pinned(h), this.leaving, h.spots);
  }
  /** Takes up other weapons. */
  arm(kit: Kit) { this.game.arsenal.equip(kit); }
  /** Tries these upgrades out on the range, in place of whatever was there before. */
  practise(ids: readonly UpgradeId[]) {
    const w = this.game.arsenal;
    w.owned.splice(0, w.owned.length, ...ids);
    Object.assign(w, compile(w.owned));
  }
  /** Cuts the drive out short. */
  skip() { this.leaving.skip(); }
}
