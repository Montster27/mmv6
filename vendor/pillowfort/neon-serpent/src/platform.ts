const HIGH_SCORE_KEY = 'neon_serpent_high_score';
const MUTE_KEY = 'neon_serpent_muted';
const memoryFallback = new Map<string, unknown>();

function readFallback<T>(key: string, defaultValue: T): T {
  if (memoryFallback.has(key)) {
    return memoryFallback.get(key) as T;
  }
  try {
    const raw = window.localStorage.getItem(key);
    if (raw !== null) {
      return JSON.parse(raw) as T;
    }
  } catch {
    // Ignore SecurityError inside sandboxed iframes
  }
  return defaultValue;
}

function writeFallback<T>(key: string, value: T): void {
  memoryFallback.set(key, value);
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore SecurityError inside sandboxed iframes
  }
}

export async function loadHighScore(): Promise<number> {
  const storage = window.pillowfort?.storage;
  if (storage) {
    try {
      const val = await Promise.race([
        storage.get<number>(HIGH_SCORE_KEY, 0),
        new Promise<number>((resolve) => setTimeout(() => resolve(0), 600)),
      ]);
      return typeof val === 'number' && Number.isFinite(val) && val >= 0 ? Math.floor(val) : 0;
    } catch {
      return readFallback(HIGH_SCORE_KEY, 0);
    }
  }
  const local = readFallback(HIGH_SCORE_KEY, 0);
  return typeof local === 'number' && Number.isFinite(local) && local >= 0 ? Math.floor(local) : 0;
}

export async function saveHighScore(score: number): Promise<void> {
  const clean = Math.max(0, Math.floor(score));
  writeFallback(HIGH_SCORE_KEY, clean);
  const storage = window.pillowfort?.storage;
  if (storage) {
    try {
      await storage.set(HIGH_SCORE_KEY, clean);
    } catch {
      // Ignore transient storage errors
    }
  }
}

export async function loadMutedPref(): Promise<boolean> {
  const storage = window.pillowfort?.storage;
  if (storage) {
    try {
      const val = await Promise.race([
        storage.get<boolean>(MUTE_KEY, false),
        new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 400)),
      ]);
      return Boolean(val);
    } catch {
      return Boolean(readFallback(MUTE_KEY, false));
    }
  }
  return Boolean(readFallback(MUTE_KEY, false));
}

export async function saveMutedPref(muted: boolean): Promise<void> {
  writeFallback(MUTE_KEY, Boolean(muted));
  const storage = window.pillowfort?.storage;
  if (storage) {
    try {
      await storage.set(MUTE_KEY, Boolean(muted));
    } catch {
      // Ignore transient storage errors
    }
  }
}

export function registerAutoSave(getHighScore: () => number): () => void {
  const storage = window.pillowfort?.storage;
  if (!storage?.onAutoSave) {
    return () => {};
  }
  return storage.onAutoSave(
    () => ({
      [HIGH_SCORE_KEY]: Math.max(0, Math.floor(getHighScore())),
    }),
    { intervalMs: 10000 }
  );
}

export function setTouchGamepad(active: boolean): void {
  try {
    if (active) {
      window.pillowfort?.gamepad?.setControls({ dpad: 'arrows' });
    } else {
      window.pillowfort?.gamepad?.setControls(null);
    }
  } catch {
    // Ignore if touch-gamepad script is absent
  }
}
