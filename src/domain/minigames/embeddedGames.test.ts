import { describe, expect, it } from "vitest";
import {
  BUILT_IN_MINI_GAMES,
  EMBEDDED_GAMES,
  MINI_GAME_OPTIONS,
  isMiniGameType,
  MAX_ROUND_SEC,
  getEmbeddedGame,
  isEmbeddedGame,
  resolveRules,
} from "./embeddedGames";

const serpent = EMBEDDED_GAMES.neon_serpent;
const beat = EMBEDDED_GAMES.neon_beat;

describe("resolveRules", () => {
  it("uses the easy end at difficulty 0", () => {
    const r = resolveRules(serpent, 0);
    expect(r.target).toBe(900);
    expect(r.timeLimitSec).toBe(100);
    expect(r.attempts).toBe(3);
  });

  it("uses the hard end at difficulty 1", () => {
    const r = resolveRules(serpent, 1);
    expect(r.target).toBe(2400);
    expect(r.timeLimitSec).toBe(75);
    expect(r.attempts).toBe(1);
  });

  it("interpolates at difficulty 0.5", () => {
    const r = resolveRules(serpent, 0.5);
    expect(r.target).toBe(1650);
    expect(r.timeLimitSec).toBe(88);
    expect(r.attempts).toBe(2);
  });

  it("keeps one decimal on star targets", () => {
    expect(resolveRules(beat, 0.5).target).toBe(2.8);
  });

  it("clamps out-of-range and non-finite difficulty", () => {
    expect(resolveRules(serpent, 7).target).toBe(2400);
    expect(resolveRules(serpent, -3).target).toBe(900);
    expect(resolveRules(serpent, Number.NaN).target).toBe(1650);
  });

  it("applies storylet config overrides", () => {
    const r = resolveRules(serpent, 0.5, { target: 500, timeLimitSec: 60, attempts: 4 });
    expect(r).toMatchObject({ target: 500, timeLimitSec: 60, attempts: 4 });
  });

  it("ignores non-numeric overrides", () => {
    const r = resolveRules(serpent, 0, { target: "lots", attempts: null });
    expect(r.target).toBe(900);
    expect(r.attempts).toBe(3);
  });

  it("never allows a round longer than the design maximum", () => {
    expect(resolveRules(serpent, 0, { timeLimitSec: 600 }).timeLimitSec).toBe(MAX_ROUND_SEC);
    expect(resolveRules(serpent, 0, { attempts: 99 }).attempts).toBe(5);
  });

  it("passes the game's win and fail modes through", () => {
    expect(resolveRules(serpent, 0)).toMatchObject({ metric: "score", winWhen: "reach", failOn: "gameover" });
    expect(resolveRules(beat, 0)).toMatchObject({ metric: "stars", winWhen: "finish", failOn: "restarts" });
  });
});

describe("registry lookup", () => {
  it("recognises embedded ids only", () => {
    expect(isEmbeddedGame("neon_serpent")).toBe(true);
    expect(isEmbeddedGame("snake")).toBe(false);
    expect(isEmbeddedGame("toString")).toBe(false);
    expect(getEmbeddedGame("nope")).toBeNull();
  });

  it("points every entry at a bundle under /minigames/", () => {
    for (const entry of Object.values(EMBEDDED_GAMES)) {
      expect(entry.path).toMatch(/^\/minigames\/[a-z0-9-]+\/index\.html$/);
    }
  });
});

describe("MINI_GAME_OPTIONS", () => {
  it("lists every built-in and embedded game exactly once", () => {
    const values = MINI_GAME_OPTIONS.map((o) => o.value);
    expect(new Set(values).size).toBe(values.length);
    expect([...values].sort()).toEqual([...BUILT_IN_MINI_GAMES, ...Object.keys(EMBEDDED_GAMES)].sort());
  });

  it("marks only registry games as embedded", () => {
    for (const o of MINI_GAME_OPTIONS) expect(o.embedded).toBe(o.value in EMBEDDED_GAMES);
  });

  it("guards mini-game types", () => {
    expect(isMiniGameType("memory")).toBe(true);
    expect(isMiniGameType("neon_beat")).toBe(true);
    expect(isMiniGameType("pong")).toBe(false);
    expect(isMiniGameType(3)).toBe(false);
  });
});
