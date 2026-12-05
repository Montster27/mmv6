// Embedded mini-games: Pillowfort-exported games served as static bundles from
// public/minigames/<folder>/ and run in an iframe. The bridge script inside the
// frame (public/minigames/_bridge/mmv-bridge.js) reads the game's `window.game`
// handle and reports a single win/lose result. See docs/MINI_GAME_DESIGN.md.
//
// Adding a game: drop its export into public/minigames/<folder>/, add the bridge
// <script> to its index.html, then add an entry below.

/** Wire format of the rules sent to the bridge in `mmv:init` (protocol v1). */
export type EmbeddedGameRules = {
  metric: string;
  metricLabel: string;
  target: number;
  winWhen: "reach" | "finish";
  failOn: string;
  timeLimitSec: number;
  attempts: number;
};

/** A value tuned from easy (difficulty 0) to hard (difficulty 1). */
type Ramp = { easy: number; hard: number };

export type EmbeddedGameEntry = {
  /** Served path of the game's index.html. */
  path: string;
  /** Title shown in the mini-game shell's header. */
  label: string;
  /** Frame width ÷ height. */
  aspect: number;
  metric: string;
  metricLabel: string;
  winWhen: EmbeddedGameRules["winWhen"];
  failOn: string;
  target: Ramp;
  timeLimitSec: Ramp;
  attempts: Ramp;
  /** Decimal places kept on the target (0 for integer scores). */
  targetDecimals: number;
};

export const EMBEDDED_GAMES = {
  neon_serpent: {
    path: "/minigames/neon-serpent/index.html",
    label: "ARCADE — NEON SERPENT",
    aspect: 16 / 9,
    metric: "score",
    metricLabel: "SCORE",
    winWhen: "reach",
    failOn: "gameover",
    target: { easy: 900, hard: 2400 },
    timeLimitSec: { easy: 100, hard: 75 },
    attempts: { easy: 3, hard: 1 },
    targetDecimals: 0,
  },
  neon_beat: {
    path: "/minigames/neon-beat/index.html",
    label: "AEROBICS — NEON BEAT",
    aspect: 16 / 9,
    // Stars run 0–5 on the in-game meter; the round is judged when the routine ends.
    metric: "stars",
    metricLabel: "STARS",
    winWhen: "finish",
    // The game restarts the routine itself when stars run out.
    failOn: "restarts",
    target: { easy: 2, hard: 3.5 },
    timeLimitSec: { easy: 120, hard: 110 },
    attempts: { easy: 3, hard: 1 },
    targetDecimals: 1,
  },
} as const satisfies Record<string, EmbeddedGameEntry>;

export type EmbeddedGameId = keyof typeof EMBEDDED_GAMES;

/** Longest round the design allows (docs/MINI_GAME_DESIGN.md rule 1). */
export const MAX_ROUND_SEC = 120;

export function isEmbeddedGame(type: string): type is EmbeddedGameId {
  return Object.prototype.hasOwnProperty.call(EMBEDDED_GAMES, type);
}

export function getEmbeddedGame(type: string): EmbeddedGameEntry | null {
  return isEmbeddedGame(type) ? EMBEDDED_GAMES[type] : null;
}

/** Built-in React mini-games (src/components/minigames). */
export const BUILT_IN_MINI_GAMES = ["snake", "caps", "memory"] as const;
export type BuiltInMiniGameId = (typeof BUILT_IN_MINI_GAMES)[number];

const BUILT_IN_LABELS: Record<BuiltInMiniGameId, string> = {
  snake: "Arcade snake (classic green)",
  caps: "Caps",
  memory: "Memory match",
};

export type MiniGameOption = {
  value: BuiltInMiniGameId | EmbeddedGameId;
  label: string;
  /** Embedded games accept target / time / tries overrides in `config`. */
  embedded: boolean;
};

/** Every mini-game a storylet choice can launch, for authoring tools. */
export const MINI_GAME_OPTIONS: readonly MiniGameOption[] = [
  ...BUILT_IN_MINI_GAMES.map((id) => ({ value: id, label: BUILT_IN_LABELS[id], embedded: false })),
  ...(Object.keys(EMBEDDED_GAMES) as EmbeddedGameId[]).map((id) => ({
    value: id,
    label: EMBEDDED_GAMES[id].label,
    embedded: true,
  })),
];

/** Config keys an embedded game reads from `mini_game.config`. */
export const EMBEDDED_OVERRIDE_KEYS = ["target", "timeLimitSec", "attempts"] as const;

export function isMiniGameType(value: unknown): value is BuiltInMiniGameId | EmbeddedGameId {
  return typeof value === "string" && MINI_GAME_OPTIONS.some((o) => o.value === value);
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, n));
}

function lerp(r: Ramp, t: number): number {
  return r.easy + (r.hard - r.easy) * t;
}

function readNumber(config: Record<string, unknown> | undefined, key: string): number | null {
  const v = config?.[key];
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

/**
 * Turn a registry entry + adaptive difficulty (0–1) into the concrete rules the
 * bridge enforces. Storylet `mini_game.config` may override `target`,
 * `timeLimitSec` and `attempts`. Rounds never exceed MAX_ROUND_SEC.
 */
export function resolveRules(
  entry: EmbeddedGameEntry,
  difficulty: number,
  config?: Record<string, unknown>
): EmbeddedGameRules {
  const t = clamp(Number.isFinite(difficulty) ? difficulty : 0.5, 0, 1);
  const factor = 10 ** entry.targetDecimals;

  const target = readNumber(config, "target") ?? Math.round(lerp(entry.target, t) * factor) / factor;
  const timeLimitSec = readNumber(config, "timeLimitSec") ?? Math.round(lerp(entry.timeLimitSec, t));
  const attempts = readNumber(config, "attempts") ?? Math.round(lerp(entry.attempts, t));

  return {
    metric: entry.metric,
    metricLabel: entry.metricLabel,
    winWhen: entry.winWhen,
    failOn: entry.failOn,
    target,
    timeLimitSec: clamp(Math.round(timeLimitSec), 10, MAX_ROUND_SEC),
    attempts: clamp(Math.round(attempts), 1, 5),
  };
}
