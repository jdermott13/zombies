import { Sound } from './core/audio';
import { Input } from './core/input';
import { Renderer } from './core/renderer';
import { loadSave, writeSave } from './core/save';
import { RIFLE } from './game/arsenal';
import { Game, MAX_HP, type Commands } from './game/game';
import { STATIONS } from './game/shop';
import { View } from './game/view';
import { Lab, ShopUi, effects } from './shopui';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

interface Save { version: 2; bestRound: number; bestKills: number }
const fresh: Save = { version: 2, bestRound: 0, bestKills: 0 };
// Version 1 was the phone test, which had nothing worth carrying over.
const save = loadSave<Save>(fresh, (old) => old.version === 2 ? old as Save : fresh);

const fail = (msg: string) => { $('menu').hidden = false; $('menu-note').textContent = `Something went wrong: ${msg}`; };
addEventListener('error', (e) => fail(e.message));
addEventListener('unhandledrejection', (e) => fail(String(e.reason)));

const sound = new Sound();
const input = new Input($('view'), $('stick-l'), $('stick-r'));
const gfx = new Renderer($<HTMLCanvasElement>('view'), { w: 1600, h: 1000 });

const lab = new Lab();
let startRound = 1;
let game: Game, view: View;
let playing = false;
let wantSwap = false, wantDodge = false;
const newRun = () => {
  game = new Game((Math.random() * 2 ** 31) | 0, startRound);
  for (const id of lab.picked) game.arsenal.add(id);
  view = new View(game, gfx, sound);
};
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
pips('ammo', RIFLE.capacity);
let shown = '';
function hud() {
  const g = game, at = g.near, ammo = g.arsenal.ammo, key = [g.player.hp, ammo, g.weapon, g.round, g.scrip, at?.id].join();
  $('pain').style.opacity = String(Math.max(view.pain, g.player.hp === 1 ? 0.35 : 0));
  if (key === shown) return;
  shown = key;
  [...$('hp').children].forEach((e, i) => e.classList.toggle('off', i >= g.player.hp));
  [...$('ammo').children].forEach((e, i) => e.classList.toggle('off', i >= ammo));
  $('ammo').classList.toggle('idle', g.weapon !== 'rifle');
  $('round').textContent = g.round ? `Round ${g.round}` : '';
  $('scrip').textContent = `${g.scrip} scrip`;
  $('btn-use').hidden = !at;
  if (at) {
    const price = g.shop.price(at.id), full = at.id === 'aid' && g.healthy;
    $('btn-use').textContent = full ? `${STATIONS[at.id].name}: not hurt` : `${STATIONS[at.id].name}: ${price} scrip`;
    $('btn-use').classList.toggle('poor', full || g.scrip < price);
  }
  $('btn-swap').textContent = g.weapon === 'rifle' ? 'Hatchet' : 'Rifle';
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
function step() {
  if (view.freeze > 0) { view.freeze -= STEP; return; }
  const l = input.left.value, r = input.right.value;
  const c: Commands = { mx: l.x, my: l.y, move: l.mag, ax: r.x, ay: r.y, aim: r.mag, fire: r.fire, swap: wantSwap, dodge: wantDodge };
  wantSwap = wantDodge = false;
  game.view = { hw: gfx.width / 2, hh: gfx.height / 2 };
  if (!game.over) game.update(STEP, c);
  const events = game.events.splice(0);
  view.react(events);
  view.update(STEP, r.mag > 0);
  for (const e of events) {
    if (e.t === 'round') banner(`Round ${e.n}`);
    else if (e.t === 'clear') banner('Quiet');
    else if (e.t === 'empty') banner('Empty');
    else if (e.t === 'fx' && e.name === 'heal') gain('Patched up');
    else if (e.t === 'ammo') {
      gain(`+${e.n} rounds`);
      pulse('ammo');
    }
    else if (e.t === 'hurt') {
      pulse('hp');
      // Shift the clear middle away from the attacker, so the reddest side is where the hit came from.
      $('pain').style.setProperty('--px', `${50 + Math.cos(e.a) * 28}%`);
      $('pain').style.setProperty('--py', `${50 + Math.sin(e.a) * 28}%`);
    }
    else if (e.t === 'death') setTimeout(ended, 1200);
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
  $('menu-rounds').hidden = $('menu-lab').hidden = paused;
  $('menu-owned').replaceChildren(...(paused ? effects(game.arsenal.owned) : []).map((text) => Object.assign(document.createElement('span'), { textContent: text })));
  $('menu').hidden = false;
  $('controls').hidden = true;
}
const best = () => save.bestRound ? `Best: round ${save.bestRound}, ${save.bestKills} kills.` : '';
function ended() {
  // Runs that skip ahead or start with upgrades are for testing, so they don't set records.
  if (startRound === 1 && !lab.picked.length) {
    save.bestRound = Math.max(save.bestRound, game.round);
    save.bestKills = Math.max(save.bestKills, game.kills);
    writeSave(save);
  }
  menu('You died', `Round ${game.round}, ${game.kills} kills, ${game.scrip} scrip. ${best()}`, 'Try again', false);
  game.over = true;
}
const tap = (id: string, fn: () => void) => $(id).addEventListener('click', fn);
tap('btn-play', () => {
  sound.start();
  if (game.over || game.time === 0) newRun();
  $('menu').hidden = true;
  $('controls').hidden = false;
  playing = true;
});
tap('btn-quit', ended);
const pause = () => { if (playing && !game.over) menu('Paused', best(), 'Resume', true); };
tap('btn-pause', pause);
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
const shopUi = new ShopUi(() => game, sound,
  () => { playing = false; input.reset(); $('controls').hidden = true; },
  () => { playing = true; $('controls').hidden = false; }, gain);
$('btn-use').addEventListener('pointerdown', () => shopUi.use());
$('btn-swap').addEventListener('pointerdown', () => { wantSwap = true; });
$('btn-dodge').addEventListener('pointerdown', () => { wantDodge = true; });
for (const b of document.querySelectorAll<HTMLElement>('[data-round]')) b.addEventListener('click', () => {
  startRound = Number(b.dataset.round);
  document.querySelectorAll('[data-round]').forEach((o) => o.classList.toggle('on', o === b));
});

const standalone = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
menu('Upgrade test', `Spend scrip at the lamps: the workbench changes your rifle, the grindstone your hatchet. ${best()}${standalone ? '' : ' For full screen, add this page to your Home Screen.'}`, 'Start', false);
if (import.meta.env.DEV || location.hash === '#test') Object.assign(globalThis, { test: () => ({ game, view }) });
requestAnimationFrame((t) => { last = t; frame(t); });
