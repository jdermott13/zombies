import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CONTRACTS, CONTRACT_IDS, MOST, signed, terms, toggle, type ContractId } from '../src/game/contracts';
import { Game, MAX_HP, fogRound, idle } from '../src/game/game';
import { bossRound } from '../src/game/infected';
import { DEEP } from '../src/game/shop';
import { choose, follow, freshFeats, grant } from '../src/game/unlocks';
import { UPGRADES, isTrophy, stacks, type UpgradeId } from '../src/game/upgrades';
import { generate } from '../src/map/generate';
import { camp } from '../src/maps/camp';
import { masher } from './survive';

const STEP = 1 / 60;
beforeEach(() => grant());
afterEach(() => grant());
const run = (ids: ContractId[], round = 1, seed = 3) => { const g = new Game(seed, round); g.sign(ids); return g; };
/** Lets the round begin. */
const begin = (g: Game) => { while (!g.events.some((e) => e.t === 'round')) g.update(STEP, idle()); return g; };
const rare = (id: UpgradeId) => isTrophy(id) || UPGRADES[id].layer === 'form';

describe('the Notices board', () => {
  it('offers nothing until contracts are earned', () => {
    choose('contracts', 'lightsOut');
    expect(signed()).toEqual([]);
    grant('contracts');
    expect(signed()).toEqual([]);
  });
  it('remembers what was signed, takes it down again, and stops at the most allowed', () => {
    grant('contracts');
    for (const id of CONTRACT_IDS.slice(0, MOST)) expect(toggle(id)).toBe(true);
    expect(toggle(CONTRACT_IDS[MOST])).toBe(false);
    expect(signed()).toEqual(CONTRACT_IDS.slice(0, MOST));
    expect(toggle(CONTRACT_IDS[0])).toBe(true);
    expect(signed()).toEqual(CONTRACT_IDS.slice(1, MOST));
  });
  it('leaves out contracts it does not know, and any past the most', () => {
    const feats = { ...freshFeats(), done: ['contracts'], loadout: { contracts: ['somethingNewer', ...CONTRACT_IDS].join() } };
    follow(feats, () => {});
    expect(signed()).toEqual(CONTRACT_IDS.slice(0, MOST));
  });
  it('states every term', () => { for (const id of CONTRACT_IDS) { expect(CONTRACTS[id].text.length).toBeGreaterThan(20); expect(terms([id])).not.toEqual(terms([])); } });
});

describe('terms', () => {
  it('change nothing when none are signed', () => {
    const play = (sign: boolean) => { const g = new Game(11); if (sign) g.sign([]); for (let i = 0; i < 60 * 60; i++) { g.player.hp = 5; g.update(STEP, masher(g)); g.events.length = 0; } return [g.time, g.kills, g.scrip, g.round, g.player.x, g.rng.next()]; };
    expect(play(true)).toEqual(play(false));
  });
  it('lights out keeps the flashlight off', () => { expect(run(['lightsOut']).lit).toBe(false); });
  it('heavy fog closes in every round but the boss\'s', () => {
    for (const round of [1, 2, 5, 9, 10, 11, 20]) expect(begin(run(['heavyFog'], round)).thick, `round ${round}`).toBe(!bossRound(round));
    expect(begin(run([], 2)).thick).toBe(fogRound(2));
  });
  it('double shift leaves three seconds between rounds', () => {
    const g = begin(run(['doubleShift']));
    g.toSpawn = 0; g.foes = [];
    g.update(STEP, idle());
    expect(g.rest).toBeCloseTo(3);
  });
  it('full crew brings half as many again for the same pay', () => {
    for (const round of [1, 4, 9, 14]) {
      const a = begin(run([], round)), b = begin(run(['fullCrew'], round)), left = (g: Game) => g.toSpawn + g.foes.length;
      expect(Math.abs(left(b) - left(a) * 1.5)).toBeLessThan(1);
      const pay = (g: Game) => left(g) * 60 * g.terms.pay;
      expect(Math.abs(pay(b) / pay(a) - 1)).toBeLessThan(0.05);
    }
    const g = begin(run(['fullCrew']));
    while (!g.foes.length) g.update(STEP, idle());
    const was = g.scrip;
    g.kill(g.foes[0], 0, true, false);
    expect(g.scrip - was).toBe(40);
  });
  it('full crew never fills the yard beyond what the phone is built for, and its rounds still end', () => {
    const g = run(['fullCrew'], 12);
    for (const id of ['whetstone', 'secondEdge', 'fullTurn'] as const) g.arsenal.add(id);
    let most = 0, cleared = false;
    for (let i = 0; i < 60 * 400 && !cleared; i++) { g.player.hp = 5; g.update(STEP, masher(g)); most = Math.max(most, g.foes.length); cleared = g.events.splice(0).some((e) => e.t === 'clear'); }
    expect(most).toBeLessThanOrEqual(24);
    expect(cleared).toBe(true);
  });
  it('company roads doubles every path', () => {
    const g = new Game(5, 1, (rng) => generate(camp, rng).map);
    g.sign(['companyRoads']);
    const gate = g.arena.gates[0], b = gate.blocks[0];
    Object.assign(g.player, { x: b.x, y: b.y });
    g.scrip = gate.price * 2 - 1;
    expect(g.unblock()).toBe(false);
    g.scrip++;
    expect(g.unblock()).toBe(true);
    expect(g.scrip).toBe(0);
  });
  it('company roads doubles the hatches as well', () => {
    grant('tunnels');
    const g = new Game(5, 1, (rng) => generate(camp, rng).map), h = g.arena.map.below!.hatches[0];
    g.sign(['companyRoads']);
    Object.assign(g.player, h.top.stand);
    g.resettle();
    g.scrip = h.price * 2 - 1;
    expect(g.offer?.blocked).toBe(true);
    g.scrip++;
    g.offer!.act();
    expect([g.scrip, h.open]).toEqual([0, true]);
  });
  it('no doctor empties first aid but leaves bandages alone', () => {
    const g = run(['noDoctor']);
    g.player.hp = 2; g.scrip = 9999;
    expect(g.shop.heal()).toBe(false);
    expect([g.scrip, g.shop.sign('aid').poor]).toEqual([9999, true]);
    g.bandages.push({ x: g.player.x, y: g.player.y });
    g.update(STEP, idle());
    expect(g.player.hp).toBe(3);
  });
});

describe('what contracts bring', () => {
  it('one rare growth at every station for each contract', () => {
    grant('trophies');
    for (let n = 1; n <= MOST; n++) for (let seed = 1; seed <= 20; seed++) for (const id of ['bench', 'grindstone'] as const) {
      const g = run(CONTRACT_IDS.slice(0, n), 1, seed);
      g.scrip = 1e5;
      for (let k = 0; k < 3; k++) {
        const got = g.shop.offers(id);
        expect(new Set(got).size).toBe(3);
        expect(got.filter(rare).length).toBeGreaterThanOrEqual(n);
        g.shop.reroll(id);
      }
    }
  });
  it('still three growths when no trophy has been earned', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const got = run(CONTRACT_IDS.slice(0, MOST), 1, seed).shop.offers('bench');
      expect(new Set(got).size).toBe(3);
      expect(got.some(isTrophy)).toBe(false);
    }
  });
});

describe('letting the infection in', () => {
  it('waits until it is earned', () => {
    const g = run([]), [u] = g.shop.offers('bench');
    expect([g.shop.open, g.shop.letIn('bench', u), g.fit]).toEqual([false, false, MAX_HP]);
  });
  it('can always be tried in a test run', () => { expect(Object.assign(run([]), { testing: true }).shop.open).toBe(true); });
  it('takes one health for good, costs no scrip, and grows in deeper', () => {
    grant('infection');
    const g = run([]), [u] = g.shop.offers('bench'), price = g.shop.price('bench');
    g.scrip = 70;
    expect(g.shop.letIn('bench', u)).toBe(true);
    expect([g.scrip, g.fit, g.player.hp, stacks(g.arsenal.owned, u), g.shop.price('bench')]).toEqual([70, MAX_HP - 1, MAX_HP - 1, DEEP, price]);
    g.scrip = 9999;
    expect(g.healthy).toBe(true);
    expect(g.shop.heal()).toBe(false);
    g.player.hp = 1;
    g.heal(9);
    expect(g.player.hp).toBe(MAX_HP - 1);
  });
  it('never takes the last of it', () => {
    grant('infection');
    const g = run([]);
    for (let i = 0; i < MAX_HP - 1; i++) expect(g.shop.letIn('grindstone', g.shop.offers('grindstone')[0])).toBe(true);
    expect([g.fit, g.player.hp, g.shop.open]).toEqual([1, 1, false]);
    expect(g.shop.letIn('grindstone', g.shop.offers('grindstone')[0])).toBe(false);
    expect(g.player.hp).toBe(1);
  });
  it('leaves someone already hurt no worse off now, only with less to heal back to', () => {
    grant('infection');
    const g = run([]);
    g.player.hp = 2;
    g.shop.letIn('bench', g.shop.offers('bench')[0]);
    expect([g.player.hp, g.fit]).toEqual([2, MAX_HP - 1]);
  });
});
