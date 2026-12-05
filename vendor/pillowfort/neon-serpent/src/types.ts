export type ScreenState = 'title' | 'playing' | 'gameover';

export type Dir = 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';

export interface GridPos {
  x: number;
  y: number;
}

export interface EnergyNode {
  x: number;
  y: number;
  kind: 'core' | 'overdrive';
  spawnTime: number;
  ttl: number; // 0 = permanent until collected; >0 = timed bonus
  phase: number;
}

export interface MovingBarrier {
  id: number;
  cells: GridPos[]; // 2 or 3 cells long
  axis: 'x' | 'y';
  dir: 1 | -1;
  minCoord: number;
  maxCoord: number;
  fixedCoord: number;
  length: number;
  stepTimer: number;
  stepInterval: number;
  warmupTimer: number; // >0 while telegraphing spawn before becoming lethal
  hue: string;
  pulse: number;
}

export interface VectorParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  vAngle: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  shape: 'line' | 'tri' | 'diamond';
}

export interface Shockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: string;
  lineWidth: number;
}

export interface FloatingCallout {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface TunnelPulse {
  progress: number; // 0 (inner grid border) -> 1 (outer screen border)
  speed: number;
  color: string;
  intensity: number;
}

export interface GameStateSnapshot {
  screen: ScreenState;
  score: number;
  highScore: number;
  lives: number;
  level: number;
  length: number;
  combo: number;
  paused: boolean;
  muted: boolean;
  speedMs: number;
  player: {
    x: number;
    y: number;
    dir: Dir;
  };
  barriersCount: number;
  [key: string]: unknown;
}

export interface GameHandle {
  state: GameStateSnapshot;
  sim(seconds: number): void;
  pause(): void;
  resume(): void;
  start(): void;
  restart(): void;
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
          callback: (reason: string) => Record<string, unknown> | void | Promise<Record<string, unknown> | void>,
          options?: { intervalMs?: number; key?: string }
        ): () => void;
      };
      gamepad?: {
        setControls(
          controls: {
            dpad?: true | 'arrows' | 'wasd';
            a?: true | string | { label: string; key: string };
            b?: true | string | { label: string; key: string };
          } | null
        ): void;
      };
    };
  }
}
