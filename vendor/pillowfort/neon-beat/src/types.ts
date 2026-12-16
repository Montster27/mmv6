export type GameScreen = 'title' | 'playing' | 'gameover';

export type LaneIndex = 0 | 1 | 2 | 3; // 0: Left, 1: Down, 2: Up, 3: Right

export type JudgmentKind = 'PERFECT' | 'GREAT' | 'GOOD' | 'MISS';

export type DifficultyId = 'warmup' | 'pro' | 'turbo';

export interface DifficultyConfig {
  id: DifficultyId;
  label: string;
  bpmMultiplier: number;
  density: number; // 1 = standard, 2 = busy, 3 = intense
  starDrainPerMiss: number;
}

export interface ChartNote {
  id: number;
  timeSec: number;
  beat: number;
  lane: LaneIndex;
  isRivalNote: boolean;
  hit: boolean;
  missed: boolean;
}

export interface RoutineSection {
  name: string;
  startBeat: number;
  endBeat: number;
  isRivalChallenge: boolean;
  pepTalk: string;
}

export interface SaveRecord {
  bestScore: number;
  bestStars: number;
  bestCombo: number;
  routinesCleared: number;
}

export interface GameStateSnapshot {
  screen: GameScreen;
  score: number;
  bestScore: number;
  lives: number;
  stars: number;
  combo: number;
  maxCombo: number;
  hits: number;
  misses: number;
  difficulty: DifficultyId;
  rivalActive: boolean;
  restarts: number;
  progress: number;
  songTimeSec: number;
  player: {
    pose: string;
    lastLane: number;
    x: number;
    y: number;
  };
}

export interface GameHandle {
  state: GameStateSnapshot;
  sim(seconds: number): void;
  pause(): void;
  resume(): void;
}

declare global {
  interface Window {
    game?: GameHandle;
    pillowfort?: {
      storage?: {
        get<T = unknown>(key: string, defaultValue?: T): Promise<T | null>;
        set<T>(key: string, value: T): Promise<T>;
        delete(key: string): Promise<void>;
        onAutoSave?(
          cb: (reason: string) => Record<string, unknown> | void,
          options?: { intervalMs?: number }
        ): () => void;
      };
      gamepad?: {
        setControls(controls: Record<string, unknown> | null): void;
      };
    };
  }
}
