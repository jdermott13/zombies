const KEY = 'game-save';
/** A second save to try things out with. While there is one, the game plays from it and the real one stays as it was. */
const TRIAL = 'game-save-testing';

/** Small versioned save. `migrate` is where later versions carry old saves forward. */
export function loadSave<T extends { version: number }>(fresh: T, migrate: (old: { version: number }) => T): T { return read(KEY, migrate) ?? fresh; }
export function writeSave(data: unknown): boolean { return write(KEY, data); }

/** The save for testing, or nothing while testing is off. */
export function loadTrial<T>(migrate: (old: { version: number }) => T): T | undefined { return read(TRIAL, migrate); }
/** Stores the save for testing. With nothing to store, testing is off. */
export function writeTrial(data?: unknown): boolean {
  if (data !== undefined) return write(TRIAL, data);
  try { localStorage.removeItem(TRIAL); return true; } catch { return false; }
}

function read<T>(key: string, migrate: (old: { version: number }) => T): T | undefined {
  try {
    const raw = localStorage.getItem(key);
    if (raw) return migrate(JSON.parse(raw));
  } catch { /* unreadable save: as if there were none */ }
  return undefined;
}
function write(key: string, data: unknown): boolean {
  try { localStorage.setItem(key, JSON.stringify(data)); return true; } catch { return false; }
}
