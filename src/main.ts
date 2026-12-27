import { Sound } from './core/audio';
import { Input } from './core/input';
import { Renderer } from './core/renderer';
import { loadSave, writeSave } from './core/save';
import { desk, remember } from './game/clues';
import { Game, MAX_HP, type Commands } from './game/game';
import { freshSave, migrate } from './game/progress';
import { STATIONS } from './game/shop';
import { Watcher, follow } from './game/unlocks';
import { BARRIERS } from './map/barriers';
import { generate } from './map/generate';
import { camp } from './maps/camp';
import { sample } from './maps/sample';
import { artFiles } from './game/art';
import { drawMap } from './mapview';
import { View } from './game/view';
import { Lab, ShopUi, effects } from './shopui';
import { FoundUi } from './foundui';
import { moveProgress } from './moveui';
import { UnlockUi } from './unlockui';
import { ArmsUi } from './armsui';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const save = loadSave(freshSave(), migrate);
desk.story = save.story;
follow(save.feats, () => writeSave(save));
moveProgress(save);
const unlockUi = new UnlockUi();
const armsUi = new ArmsUi();

const fail = (msg: string) => { $('menu').hidden = false; $('menu-note').textContent = `Something went wrong: ${msg}`; };
addEventListener('error', (e) => fail(e.message));
addEventListener('unhandledrejection', (e) => fail(String(e.reason)));

const sound = new Sound();
const input = new Input($('view'), $('stick-l'), $('stick-r'));
const gfx = new Renderer($<HTMLCanvasElement>('view'));

const lab = new Lab();
let startRound = 1;
let game: Game, view: View, watcher: Watcher;
let playing = false;
let wantSwap = false, wantDodge = false;
let seed = 0;
/** The viewing room: one room, and one infected at a time, each kind in turn. */
let sampling = false;
/** A run begun with a weapon that wasn't unlocked yet. It stays a test run, whatever is unlocked during it. */
let trial = false;
/** Makes a run ready to play. The same seed gives the same map. */
const newRun = (from = (Math.random() * 2 ** 31) | 0) => {
  seed = from;
  game = sampling ? new Game(seed, 2, sample) : new Game(seed, startRound, (rng) => generate(camp, rng).map);
  game.solo = sampling;
  watcher = new Watcher(game, camp.id);
  view = new View(game, gfx, sound);
  named.clear();
};
/** Places already named this run. Each is named once. */
const named = new Set<string>();
newRun();


if ('serviceWorker' in navigator && import.meta.env.PROD) {
  const updating = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('./sw.js').catch(() => {});
  // A new version is ready: load it straight away unless a run is under way.
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (updating && !playing && game.time === 0) location.reload(); });
}
void navigator.storage?.persist?.().catch(() => false);

// --- heads-up display ---
const pips = (id: string, n: number) => { $(id).replaceChildren(...Array.from({ length: n }, () => document.createElement('i'))); };
pips('hp', MAX_HP);
let shown = '';
function hud() {
  const g = game, at = g.near, block = at ? undefined : g.barrier, offer = g.offer, status = g.status, ammo = g.arsenal.ammo, key = [g.player.hp, ammo, g.weapon, g.round, g.scrip, at?.id, block?.x, offer?.label, offer?.blocked, status, g.aboard, g.lit, g.arsenal.gunGear.name, g.arsenal.bladeGear.name].join();
  $('pain').style.opacity = String(Math.max(view.pain, g.player.hp === 1 ? 0.35 : 0));
  $('view').style.opacity = String(1 - g.dim);
  if (key === shown) return;
  shown = key;
  [...$('hp').children].forEach((e, i) => e.classList.toggle('off', i >= g.player.hp));
  if ($('ammo').children.length !== g.arsenal.gunGear.capacity) pips('ammo', g.arsenal.gunGear.capacity);
  [...$('ammo').children].forEach((e, i) => e.classList.toggle('off', i >= ammo));
  $('ammo').classList.toggle('idle', g.weapon !== 'rifle');
  $('round').textContent = status ?? (g.round && !g.solo ? `Round ${g.round}` : '');
  $('controls').classList.toggle('aboard', g.aboard);
  $('btn-light').classList.toggle('off', !g.lit);
  $('scrip').textContent = g.solo ? '' : `${g.scrip} scrip`;
  $('btn-use').hidden = !at && !block && !offer;
  if (offer) { $('btn-use').textContent = offer.label; $('btn-use').classList.toggle('poor', offer.blocked === true); }
  if (block) {
    const { verb = 'Clear', name } = BARRIERS[block.kind];
    $('btn-use').textContent = `${verb} the ${name}: ${block.price} scrip`;
    $('btn-use').classList.toggle('poor', g.scrip < block.price);
  }
  if (at) {
    const price = g.shop.price(at.id), full = at.id === 'aid' && g.healthy;
    $('btn-use').textContent = full ? `${STATIONS[at.id].name}: not hurt` : `${STATIONS[at.id].name}: ${price} scrip`;
    $('btn-use').classList.toggle('poor', full || g.scrip < price);
  }
  $('btn-swap').textContent = g.weapon === 'rifle' ? g.arsenal.bladeGear.name : g.arsenal.gunGear.name;
}
/** Restart a one-shot CSS animation. */
function pulse(id: string) {
  const e = $(id);
  e.classList.remove('on');
  void e.offsetWidth;
  e.classList.add('on');
}
/** Gold text over the player for anything gained. */
function gain(text: string) {
  const c = view.camera.corner(gfx.width, gfx.height, game.arena.w, game.arena.h);
  $('gain').textContent = text;
  $('gain').style.left = `${(game.player.x - c.x) / gfx.width * 100}%`;
  $('gain').style.top = `${(game.player.y - c.y) / gfx.height * 100}%`;
  pulse('gain');
}
let bannerTimer = 0;
function banner(text: string) {
  $('banner').textContent = text;
  $('banner').classList.add('on');
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => $('banner').classList.remove('on'), 1300);
}

// --- loop: fixed 60 Hz simulation, drawn once per screen refresh ---
const STEP = 1 / 60;
let last = 0, owed = 0;
/** Names each place quietly, the first time you walk into it. */
function arrive() {
  const p = game.player, here = game.arena.map.places.find((q) => Math.hypot(q.x - p.x, q.y - p.y) < Math.min(q.rx, q.ry));
  if (!here || game.aboard || named.has(here.id)) return;
  named.add(here.id);
  $('place').textContent = here.name;
  pulse('place');
}
function step() {
  if (view.freeze > 0) { view.freeze -= STEP; return; }
  const l = input.left.value, r = input.right.value;
  const c: Commands = { mx: l.x, my: l.y, move: l.mag, ax: r.x, ay: r.y, aim: r.mag, fire: r.fire, swap: wantSwap, dodge: wantDodge };
  wantSwap = wantDodge = false;
  game.view = { hw: gfx.width / 2, hh: gfx.height / 2 };
  if (!game.over) game.update(STEP, c);
  arrive();
  const events = game.events.splice(0);
  if (counts()) {
    unlockUi.tell(watcher.hear(events));
    // The phone can close the game without warning, so what was counted is kept as each round ends.
    if (events.some((e) => e.t === 'clear' || e.t === 'escape')) writeSave(save);
  }
  view.react(events);
  view.update(STEP, r.mag > 0);
  for (const e of events) {
    if (e.t === 'round') banner(`Round ${e.n}`);
    else if (e.t === 'clear') banner('Quiet');
    else if (e.t === 'empty') banner('Empty');
    else if (e.t === 'fx' && e.name === 'heal') gain('Patched up');
    else if (e.t === 'ammo') {
      gain(`+${e.n} ${game.arsenal.gunGear.round}${e.n === 1 ? '' : 's'}`);
      pulse('ammo');
    }
    else if (e.t === 'hurt') {
      pulse('hp');
      // Shift the clear middle away from the attacker, so the reddest side is where the hit came from.
      $('pain').style.setProperty('--px', `${50 + Math.cos(e.a) * 28}%`);
      $('pain').style.setProperty('--py', `${50 + Math.sin(e.a) * 28}%`);
    }
    else if (e.t === 'death') setTimeout(ended, 1200);
    else if (e.t === 'escape') setTimeout(ended, 600);
  }
}
function frame(now: number) {
  requestAnimationFrame(frame);
  const ms = now - last;
  last = now;
  gfx.resize();
  if (playing && innerWidth > innerHeight) {
    owed = Math.min(owed + ms / 1000, 0.1);
    while (owed >= STEP) { step(); owed -= STEP; }
  }
  view.draw();
  hud();
}

// --- menu ---
function menu(title: string, note: string, button: string, paused: boolean) {
  playing = false;
  input.reset();
  $('menu-title').textContent = title;
  $('menu-note').textContent = note;
  $('btn-play').textContent = button;
  $('btn-quit').hidden = !paused;
  unlockUi.refresh();
  armsUi.refresh(paused);
  $('btn-map-new').hidden = $('btn-sample').hidden = paused;
  $('menu-rounds').hidden = $('menu-lab').hidden = paused;
  $('menu-owned').replaceChildren(...(paused ? effects(game.arsenal.owned) : []).map((text) => Object.assign(document.createElement('span'), { textContent: text })));
  $('menu').hidden = false;
  $('controls').hidden = true;
}
const best = () => save.bestRound ? `Best: round ${save.bestRound}, ${save.bestKills} kills.` : '';
/** Runs that skip ahead or start with upgrades are for testing, so nothing about them is kept. */
const counts = () => startRound === 1 && !lab.picked.length && !sampling && !trial;
function ended() {
  if (counts()) {
    if (game.player.hp <= 0) remember(save.story, game);
    save.bestRound = Math.max(save.bestRound, game.round);
    save.bestKills = Math.max(save.bestKills, game.kills);
    writeSave(save);
  }
  if (sampling) menu('You died', 'Go again, or go back to the camp.', 'Back to the camp', false);
  else menu(game.escaped ? 'You got out' : 'You died', `Round ${game.round}, ${game.kills} kills, ${game.scrip} scrip. ${best()}${unlockUi.note()}`, game.escaped ? 'Go again' : 'Try again', false);
  game.over = true;
}
const showMap = (on: boolean) => {
  $('map').hidden = !on;
  if (on) drawMap($<HTMLCanvasElement>('map-view'), game.arena.map, game.player);
};
const tap = (id: string, fn: () => void) => $(id).addEventListener('click', fn);
/** For buttons used mid-fight. Phones send no click while another finger is down, so with a thumb on a stick a click would be lost. */
const press = (id: string, fn: () => void) => $(id).addEventListener('pointerdown', fn);
const play = (room: boolean) => {
  sound.start();
  if (game.over || sampling !== room) { sampling = room; newRun(); }
  if (game.time === 0) { game.arsenal.equip(armsUi.kit); trial = armsUi.trying; }
  // The map was made ahead of time, so any round or upgrades picked since are added now.
  if (!room && game.time === 0) { game.skipTo(startRound); for (const id of lab.picked) game.arsenal.add(id); }
  $('menu').hidden = true;
  $('controls').hidden = false;
  playing = true;
};
tap('btn-play', () => play(sampling && !game.over));
tap('btn-sample', () => play(true));
tap('btn-map', () => showMap(true));
tap('btn-map-done', () => showMap(false));
tap('btn-map-new', () => { newRun(); showMap(true); });
tap('btn-quit', ended);
/** Only during a run: progress pasted from another copy reloads the page, and must not be written over on the way out. */
const keep = () => { if (playing && counts()) writeSave(save); };
const pause = () => { keep(); if (playing && !game.over) menu('Paused', best(), 'Resume', true); };
press('btn-pause', pause);
document.addEventListener('visibilitychange', () => { if (document.hidden) { keep(); pause(); } });
press('btn-light', () => { if (playing && !game.over) { game.lit = !game.lit; sound.click(); } });
const foundUi = new FoundUi(() => { playing = false; input.reset(); $('controls').hidden = true; }, () => { playing = true; $('controls').hidden = false; });
/** Everything found so far, with the latest last. Test runs add to it until the game is closed, but never to the save. */
const journal = [...save.story.found];
desk.look = (id) => {
  if (!journal.includes(id)) journal.push(id);
  if (counts() && !save.story.found.includes(id)) { save.story.found.push(id); writeSave(save); }
  foundUi.look(id);
};
desk.known = () => journal;
desk.reach = (map) => {
  if (!counts() || save.story.done?.includes(map)) return;
  save.story.done = [...save.story.done ?? [], map];
  writeSave(save);
};
tap('btn-found', () => foundUi.read(journal, false));
press('btn-journal', () => { if (playing && !game.over) foundUi.read(journal, true); });
const shopUi = new ShopUi(() => game, sound,
  () => { playing = false; input.reset(); $('controls').hidden = true; },
  () => { playing = true; $('controls').hidden = false; }, gain);
$('btn-use').addEventListener('pointerdown', () => { const offer = game.offer; if (game.near) shopUi.use(); else if (offer && !offer.blocked) offer.act(); else if (!game.unblock()) sound.deny(); });
$('btn-swap').addEventListener('pointerdown', () => { wantSwap = true; });
$('btn-dodge').addEventListener('pointerdown', () => { wantDodge = true; });
for (const b of document.querySelectorAll<HTMLElement>('[data-round]')) b.addEventListener('click', () => {
  startRound = Number(b.dataset.round);
  document.querySelectorAll('[data-round]').forEach((o) => o.classList.toggle('on', o === b));
});

const standalone = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
menu('Logging camp', `Everything is now drawn at final quality. Meet the infected shows each kind one at a time, in one room. ${best()}${standalone ? '' : ' For full screen, add this page to your Home Screen.'}`, 'Start', false);
if (import.meta.env.DEV || location.hash === '#test') Object.assign(globalThis, { test: () => ({ game, view }) });
void gfx.load(artFiles).then(() => requestAnimationFrame((t) => { last = t; frame(t); }));
