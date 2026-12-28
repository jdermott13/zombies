import { Sound } from './core/audio';
import { Input } from './core/input';
import { Renderer } from './core/renderer';
import { loadSave, loadTrial, writeSave, writeTrial } from './core/save';
import { Preferences } from './core/settings';
import { BLADES, GUNS } from './game/gear';
import { desk, remember } from './game/clues';
import { Game, MAX_HP, type Commands } from './game/game';
import { freshSave, migrate, unlockAll } from './game/progress';
import { signed } from './game/contracts';
import { Watcher, follow, has, news } from './game/unlocks';
import { BARRIERS } from './map/barriers';
import { Base, returned, type Page } from './base';
import { EARLY, chosen, type Destination } from './base/places';
import { Sheets, picked, practice } from './base/sheets';
import { sample } from './maps/sample';
import { book } from './game/art';
import { drawMap } from './mapview';
import { View } from './game/view';
import { Lab, ShopUi, effects } from './shopui';
import { FoundUi } from './foundui';
import { moveProgress } from './moveui';
import { UnlockUi } from './unlockui';
import { ArmsUi } from './armsui';
import { SettingsUi } from './settingsui';
import { testSwitch } from './testui';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/** The player's own progress. While everything is unlocked for testing, the game plays from a copy and never writes this one. */
const real = loadSave(freshSave(), migrate), trialSave = loadTrial((old) => unlockAll(migrate(old)));
const save = trialSave ?? real, store = () => trialSave ? writeTrial(save) : writeSave(save);
desk.story = save.story;
follow(save.feats, store);
const prefs = new Preferences();
/** What the menu is over: nothing yet, a run under way, or one that has ended. */
type Mode = 'main' | 'run' | 'ended' | 'base';
let mode: Mode = 'main';
const settingsUi = new SettingsUi(prefs, () => { writeSave(freshSave()); location.reload(); }, () => { $('menu').hidden = false; refresh(); });
settingsUi.extras.Testing.append($('testing'));
testSwitch(settingsUi.extras.Testing, real, !!trialSave);
moveProgress(real, settingsUi.extras.Progress, () => mode === 'run');
const unlockUi = new UnlockUi();
const armsUi = new ArmsUi($('testing-kit'));

const fail = (msg: string) => { $('menu').hidden = false; $('menu-note').textContent = `Something went wrong: ${msg}`; };
addEventListener('error', (e) => fail(e.message));
addEventListener('unhandledrejection', (e) => fail(String(e.reason)));

const lab = new Lab();
const sound = new Sound();
const input = new Input($('view'), $('stick-l'), $('stick-r'));
const gfx = new Renderer($<HTMLCanvasElement>('view'));

let startRound = 1;
let game: Game, view: View, watcher: Watcher;
let playing = false;
let wantSwap = false, wantDodge = false;
let seed = 0;
/** The viewing room: one room, and one infected at a time, each kind in turn. */
let sampling = false;
/** A run begun with a weapon that wasn't unlocked yet. It stays a test run, whatever is unlocked during it. */
let trial = false;
/** A place being tried before it is finished. It stays a test run too. */
let early: Destination | undefined;
/** The base, while the player is in it rather than on a run. */
let base: Base | undefined;
/** Makes a run ready to play. The same seed gives the same map. */
const newRun = (from = (Math.random() * 2 ** 31) | 0) => {
  seed = from;
  base = undefined;
  $('controls').classList.remove('home');
  const to = early ?? chosen();
  game = sampling ? new Game(seed, 2, sample) : new Game(seed, startRound, to.make);
  game.solo = sampling;
  watcher = new Watcher(game, to.id);
  view = new View(game, gfx, sound);
  suit();
  named.clear();
};
/** Goes to the base, set out afresh with whatever has changed since the last time. */
const goHome = () => {
  sampling = false;
  sheets.trying = [];
  base = new Base(picked(), {
    open: (page) => pages[page](),
    leave: () => { base = undefined; newRun(); play(false); },
    keep: () => { if (has('base')) store(); },
  }, {
    truck: () => { const { gun, blade } = armsUi.trying ? armsUi.kit : picked(); return `Drive to the ${(early ?? chosen()).name.toLowerCase()}: ${GUNS[gun].name.toLowerCase()}, ${BLADES[blade].name.toLowerCase()}${signed().length ? `, ${signed().length} contract${signed().length > 1 ? 's' : ''}` : ''}`; },
    ledger: () => { const n = news().length; return n ? `Read the pay ledger: ${n} new` : 'Read the pay ledger'; },
    upgrades: () => practice().length,
  });
  game = base.game;
  view = new View(game, gfx, sound);
  $('controls').classList.add('home');
  suit();
  named.clear();
};
/** Places already named this run. Each is named once. */
const named = new Set<string>();
/** Fits the run in hand to the player's settings. */
function suit() {
  const s = prefs.value;
  game.helped = s.assist;
  view.camera.shake = s.shake;
  view.soft = s.soft;
}
prefs.follow((s) => {
  if (game) suit();
  sound.level(s.effects, s.surroundings);
  gfx.brightness = s.brightness;
  input.arrange(s.sticks, s.lefty);
  const { style, classList } = $('controls');
  style.setProperty('--sticks', String(s.sticks));
  style.setProperty('--buttons', String(s.buttons));
  classList.toggle('lefty', s.lefty);
});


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
  const g = game, at = g.near, block = at ? undefined : g.barrier, offer = g.offer, status = g.status, ammo = g.arsenal.ammo, key = [g.player.hp, g.given, g.terms.dark, ammo, g.weapon, g.round, g.scrip, at?.id, block?.x, offer?.label, offer?.blocked, status, g.aboard, g.waiting, g.lit, g.shop.lit, g.arsenal.gunGear.name, g.arsenal.bladeGear.name].join();
  $('pain').style.opacity = String(Math.max(view.pain * (view.soft ? 0.45 : 1), g.player.hp === 1 ? 0.35 : 0));
  $('view').style.opacity = String(1 - g.dim);
  if (key === shown) return;
  shown = key;
  [...$('hp').children].forEach((e, i) => { e.classList.toggle('off', i >= g.player.hp && i < g.fit); e.classList.toggle('taken', i >= g.fit); });
  if ($('ammo').children.length !== g.arsenal.gunGear.capacity) pips('ammo', g.arsenal.gunGear.capacity);
  [...$('ammo').children].forEach((e, i) => e.classList.toggle('off', i >= ammo));
  $('ammo').classList.toggle('idle', g.weapon !== 'rifle');
  $('round').textContent = status ?? (g.round && !g.solo ? `Round ${g.round}` : '');
  $('controls').classList.toggle('aboard', g.aboard);
  $('btn-light').classList.toggle('off', !g.lit);
  $('btn-light').hidden = g.terms.dark;
  $('scrip').textContent = g.solo ? '' : `${g.scrip} scrip`;
  $('btn-call').hidden = !g.waiting;
  $('btn-use').hidden = !at && !block && !offer;
  if (offer) { $('btn-use').textContent = offer.label; $('btn-use').classList.toggle('poor', offer.blocked === true); }
  if (block) {
    const { verb = 'Clear', name } = BARRIERS[block.kind];
    $('btn-use').textContent = `${verb} the ${name}: ${g.toll(block.price)} scrip`;
    $('btn-use').classList.toggle('poor', g.scrip < g.toll(block.price));
  }
  if (at) {
    const { text, poor } = g.shop.sign(at.id);
    $('btn-use').textContent = text;
    $('btn-use').classList.toggle('poor', poor);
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
  const c = view.camera.corner(gfx.width, gfx.height, game.arena.w, game.floor.h, game.floor.y);
  $('gain').textContent = text;
  const at = game.ground(game.player);
  $('gain').style.left = `${(at.x - c.x) / gfx.width * 100}%`;
  $('gain').style.top = `${(at.y - c.y) / gfx.height * 100}%`;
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
  const l = input.move.value, r = input.aim.value;
  const c: Commands = { mx: l.x, my: l.y, move: l.mag, ax: r.x, ay: r.y, aim: r.mag, fire: r.fire, swap: wantSwap, dodge: wantDodge };
  wantSwap = wantDodge = false;
  game.view = { hw: gfx.width / 2, hh: gfx.height / 2 };
  if (!game.over) game.update(STEP, c);
  arrive();
  const events = game.events.splice(0);
  if (counts()) {
    unlockUi.tell(watcher.hear(events));
    // The phone can close the game without warning, so what was counted is kept as each round ends.
    if (events.some((e) => e.t === 'clear' || e.t === 'round' || e.t === 'escape')) store();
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
  if (playing && gfx.ready && innerWidth > innerHeight) {
    owed = Math.min(owed + ms / 1000, 0.1);
    while (owed >= STEP) { step(); owed -= STEP; }
  }
  // Behind the main menu the fog still drifts and the lamps still burn, with the man off to one side of the buttons.
  if (mode === 'main') { view.drift += Math.min(ms, 100) / 1000; view.camera.snap(game.player.x - gfx.width * 0.2, game.player.y); }
  view.draw();
  hud();
}

// --- menu ---
function menu(now: Mode, title: string, note: string, button: string) {
  playing = false;
  mode = now;
  input.reset();
  $('menu').dataset.mode = now;
  $('menu-title').textContent = title;
  $('menu-note').textContent = note;
  $('btn-play').textContent = button;
  $('btn-quit').hidden = now !== 'run';
  $('btn-main').hidden = now !== 'ended' && now !== 'base';
  $('btn-quick').hidden = !(now === 'main' || now === 'base') || !base;
  $('btn-base').hidden = now !== 'ended' || !has('base');
  $('btn-map-new').hidden = now === 'run';
  $('menu-owned').replaceChildren(...(now === 'run' ? effects(game.arsenal.owned) : []).map((text) => Object.assign(document.createElement('span'), { textContent: text })));
  $('menu').hidden = false;
  $('controls').hidden = true;
  refresh();
}
/** Brings what other pages can change up to date. */
function refresh() {
  unlockUi.refresh();
  $('menu-test').hidden = mode === 'run' || !trialSave;
}
/** Back to the start, with a new camp waiting. */
function mainMenu() {
  if (has('base')) goHome();
  else if (!game || base || game.over || game.solo) { sampling = false; newRun(); }
  menu('main', 'Zombies', `${best()}${standalone ? '' : ' For full screen, add this page to your Home Screen.'}`, 'Play');
}
const best = () => save.bestRound ? `Best: round ${save.bestRound}, ${save.bestKills} kills.` : '';
/** Runs that skip ahead or start with upgrades are for testing, so nothing about them is kept. */
const counts = () => startRound === 1 && !lab.picked.length && !sampling && !trial && !early && !base;
function ended() {
  if (counts()) {
    if (game.player.hp <= 0) remember(save.story, game);
    if (game.player.hp <= 0 || game.escaped) returned(save.story);
    save.bestRound = Math.max(save.bestRound, game.round);
    save.bestKills = Math.max(save.bestKills, game.kills);
    store();
  }
  menu('ended', game.escaped ? 'You got out' : game.player.hp > 0 ? 'Run ended' : 'You died', sampling ? '' : `Round ${game.round}, ${game.kills} kills, ${game.scrip} scrip. ${best()}${unlockUi.note()}`, 'Go again');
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
  if (base || game.over || sampling !== room) { sampling = room; newRun(); }
  if (game.time === 0) { game.arsenal.equip(armsUi.kit); trial = armsUi.trying; if (!room) game.sign(signed()); game.testing = !counts(); }
  // The map was made ahead of time, so any round or upgrades picked since are added now.
  if (!room && game.time === 0) { game.skipTo(startRound); for (const id of lab.picked) game.arsenal.add(id); }
  enter('run');
};
for (const b of document.querySelectorAll<HTMLElement>('[data-place]')) b.addEventListener('click', () => {
  early = EARLY.find((d) => d.id === b.dataset.place);
  for (const o of document.querySelectorAll('[data-place]')) o.classList.toggle('on', o === b);
  if (!base) newRun();
});
/** Puts away the menu and lets the player walk. */
function enter(now: Mode) {
  mode = now;
  $('menu').hidden = true;
  $('controls').hidden = false;
  playing = true;
}
/** Straight to the base, wherever the player is. */
const visit = () => { sound.start(); if (!base) goHome(); enter('base'); };
/** The main menu's Play, before there is a base. Once there is more than one weapon to take, it asks first. */
const begin = () => { if (armsUi.choice && !armsUi.trying) armsUi.ask(() => play(false)); else play(false); };
tap('btn-play', () => { if (mode === 'base' || (mode === 'main' && has('base'))) visit(); else if (mode === 'main') begin(); else play(sampling); });
tap('btn-main', mainMenu);
tap('btn-quick', () => play(false));
tap('btn-base', visit);
tap('btn-visit', () => { settingsUi.close(); goHome(); visit(); });
// Nobody has to sit through the drive out twice.
$('view').addEventListener('pointerdown', () => { if (playing) base?.skip(); });
tap('btn-settings', () => { sound.start(); $('menu').hidden = true; settingsUi.open(mode === 'run'); });
tap('btn-sample', () => { settingsUi.close(); play(true); });
tap('btn-map', () => showMap(true));
tap('btn-map-done', () => showMap(false));
tap('btn-map-new', () => { newRun(); showMap(true); });
tap('btn-quit', ended);
/** Only during a run: progress pasted from another copy reloads the page, and must not be written over on the way out. */
const keep = () => { if (playing && counts()) store(); };
const pause = () => { keep(); if (!playing || game.over) return; if (base) menu('base', 'Weigh station', best(), 'Resume'); else menu('run', 'Paused', best(), 'Resume'); };
press('btn-pause', pause);
document.addEventListener('visibilitychange', () => { if (document.hidden) { keep(); pause(); } });
press('btn-call', () => { if (playing) game.call(); });
press('btn-light', () => { if (playing && !game.over && !game.terms.dark) { game.lit = !game.lit; sound.click(); } });
const foundUi = new FoundUi(() => { playing = false; input.reset(); $('controls').hidden = true; }, () => { playing = true; $('controls').hidden = false; });
/** Everything found so far, with the latest last. Test runs add to it until the game is closed, but never to the save. */
const journal = [...save.story.found];
desk.look = (id) => {
  if (!journal.includes(id)) journal.push(id);
  if ((counts() || base && has('base')) && !save.story.found.includes(id)) { save.story.found.push(id); store(); }
  foundUi.look(id);
};
desk.known = () => journal;
desk.reach = (map) => {
  if (!counts() || save.story.done?.includes(map)) return;
  save.story.done = [...save.story.done ?? [], map];
  store();
};
tap('btn-found', () => foundUi.read(journal, false));
press('btn-journal', () => { if (playing && !game.over) foundUi.read(journal, true); });
const sheets: Sheets = new Sheets({
  pause: () => { playing = false; input.reset(); $('controls').hidden = true; },
  resume: () => { playing = true; $('controls').hidden = false; },
  armed: (kit) => base?.arm(kit),
  practise: (ids) => base?.practise(ids),
}, save);
const pages: Record<Page, () => void> = { rack: () => sheets.rack(), survey: () => sheets.survey(), ledger: () => sheets.ledger(), bench: () => sheets.bench(), journal: () => foundUi.read(journal, true), notices: () => sheets.notices() };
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

/** Whether it was opened from the Home Screen. */
const standalone = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
mainMenu();
if (import.meta.env.DEV || location.hash === '#test') Object.assign(globalThis, { test: () => ({ game, view }) });
void gfx.load(book).then(() => requestAnimationFrame((t) => { last = t; frame(t); }));
