/**
 * How the player likes the game to look, sound and handle. Kept apart from progress, because it belongs to the phone:
 * moving progress to another copy leaves that copy's settings alone.
 */
export interface Settings {
  /** Volumes, where 1 is as the game was made. */
  effects: number;
  surroundings: number;
  /** Sizes on screen, where 1 is as drawn. */
  sticks: number;
  buttons: number;
  /** Aim on the left and move on the right. */
  lefty: boolean;
  assist: boolean;
  /** Scales what is already lit. Its range is small, so it can't show what the dark is meant to hide. */
  brightness: number;
  /** How far the view jolts on heavy hits, from none to full. */
  shake: number;
  /** Tones down muzzle flashes and the red of being hurt. */
  soft: boolean;
}
type Key = keyof Settings;
type NumberKey = { [K in Key]: Settings[K] extends number ? K : never }[Key];

export const DEFAULTS: Readonly<Settings> = { effects: 1, surroundings: 1, sticks: 1, buttons: 1, lefty: false, assist: true, brightness: 1, shake: 1, soft: false };
/** Lowest, highest, and how far one tap goes. */
export const RANGES: Readonly<Record<NumberKey, readonly [number, number, number]>> = {
  effects: [0, 1.5, 0.1], surroundings: [0, 1.5, 0.1], sticks: [0.8, 1.3, 0.1], buttons: [0.8, 1.4, 0.1], brightness: [0.8, 1.3, 0.1], shake: [0, 1, 0.25],
};
export const isNumber = (k: Key): k is NumberKey => k in RANGES;
/** Keeps a number inside its range, and free of the dust that adding tenths leaves behind. */
const fit = (k: NumberKey, v: number) => Math.round(Math.max(RANGES[k][0], Math.min(RANGES[k][1], v)) * 100) / 100;

/** Settings read from anywhere. Whatever is missing or damaged goes back to its default. */
export function readSettings(v: unknown): Settings {
  const from = (v && typeof v === 'object' ? v : {}) as Partial<Record<Key, unknown>>;
  const out: Settings = { ...DEFAULTS };
  for (const k of Object.keys(DEFAULTS) as Key[]) {
    const x = from[k];
    if (isNumber(k)) { if (typeof x === 'number' && Number.isFinite(x)) out[k] = fit(k, x); } else if (typeof x === 'boolean') out[k] = x;
  }
  return out;
}

const KEY = 'game-settings';
type Hear = (s: Readonly<Settings>) => void;
/** The settings in use. Everything that follows them is told at once, and again on every change. */
export class Preferences {
  private now: Settings;
  private hears: Hear[] = [];
  constructor(private store: Pick<Storage, 'getItem' | 'setItem'> | undefined = globalThis.localStorage) {
    let saved: unknown;
    try { saved = JSON.parse(store?.getItem(KEY) ?? 'null'); } catch { /* unreadable: use the defaults */ }
    this.now = readSettings(saved);
  }
  get value(): Readonly<Settings> { return this.now; }
  follow(hear: Hear) { this.hears.push(hear); hear(this.now); }
  set(change: Partial<Settings>) {
    this.now = readSettings({ ...this.now, ...change });
    try { this.store?.setItem(KEY, JSON.stringify(this.now)); } catch { /* still applies until the game is closed */ }
    for (const h of this.hears) h(this.now);
  }
  /** One tap up or down. */
  step(k: NumberKey, way: 1 | -1) { this.set({ [k]: this.now[k] + RANGES[k][2] * way }); }
  /** Puts some of them back as the game was made. */
  reset(...keys: Key[]) { this.set(Object.fromEntries(keys.map((k) => [k, DEFAULTS[k]]))); }
}
