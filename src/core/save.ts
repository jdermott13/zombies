const KEY = 'game-save';

/** Small versioned save. `migrate` is where later versions carry old saves forward. */
export function loadSave<T extends { version: number }>(fresh: T, migrate: (old: { version: number }) => T): T {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return migrate(JSON.parse(raw));
  } catch { /* unreadable save: start fresh */ }
  return fresh;
}
export function writeSave(data: unknown): boolean {
  try { localStorage.setItem(KEY, JSON.stringify(data)); return true; } catch { return false; }
}
