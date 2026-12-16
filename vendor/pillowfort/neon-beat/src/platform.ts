import { SaveRecord } from './types';

const STORAGE_KEY = 'neon_beat_aerobics_v1';

const DEFAULT_RECORD: SaveRecord = {
  bestScore: 0,
  bestStars: 0,
  bestCombo: 0,
  routinesCleared: 0,
};

const memoryFallback = new Map<string, string>();

function sanitizeRecord(raw: unknown): SaveRecord {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_RECORD };
  }
  const obj = raw as Record<string, unknown>;
  return {
    bestScore:
      typeof obj.bestScore === 'number' && Number.isFinite(obj.bestScore) && obj.bestScore >= 0
        ? Math.floor(obj.bestScore)
        : 0,
    bestStars:
      typeof obj.bestStars === 'number' && Number.isFinite(obj.bestStars)
        ? Math.max(0, Math.min(5, obj.bestStars))
        : 0,
    bestCombo:
      typeof obj.bestCombo === 'number' && Number.isFinite(obj.bestCombo) && obj.bestCombo >= 0
        ? Math.floor(obj.bestCombo)
        : 0,
    routinesCleared:
      typeof obj.routinesCleared === 'number' && Number.isFinite(obj.routinesCleared) && obj.routinesCleared >= 0
        ? Math.floor(obj.routinesCleared)
        : 0,
  };
}

export async function loadBestRecord(): Promise<SaveRecord> {
  const storage = window.pillowfort?.storage;
  if (storage) {
    try {
      const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), 600));
      const data = await Promise.race([storage.get<SaveRecord>(STORAGE_KEY, DEFAULT_RECORD), timeout]);
      return sanitizeRecord(data);
    } catch {
      return { ...DEFAULT_RECORD };
    }
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      return sanitizeRecord(JSON.parse(raw));
    }
  } catch {
    const mem = memoryFallback.get(STORAGE_KEY);
    if (mem) {
      return sanitizeRecord(JSON.parse(mem));
    }
  }
  return { ...DEFAULT_RECORD };
}

export async function saveBestRecord(record: SaveRecord): Promise<void> {
  const clean = sanitizeRecord(record);
  const storage = window.pillowfort?.storage;
  if (storage) {
    try {
      await storage.set(STORAGE_KEY, clean);
      return;
    } catch {
      // Fall through silently
    }
  }
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
  } catch {
    memoryFallback.set(STORAGE_KEY, JSON.stringify(clean));
  }
}

export function registerAutoSave(getter: () => SaveRecord): () => void {
  const storage = window.pillowfort?.storage;
  if (storage?.onAutoSave) {
    return storage.onAutoSave(
      () => ({
        [STORAGE_KEY]: sanitizeRecord(getter()),
      }),
      { intervalMs: 10000 }
    );
  }
  return () => {};
}

export function setTouchControls(enabled: boolean): void {
  try {
    window.pillowfort?.gamepad?.setControls(
      enabled ? { dpad: 'arrows' } : null
    );
  } catch {
    // Ignore when outside Pillowfort host
  }
}
