import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { StoryletChoice } from "@/types/storylets";
import { MINI_GAME_OPTIONS } from "@/domain/minigames/embeddedGames";
import { ChoiceEditor } from "./ChoiceEditor";

function render(choice: StoryletChoice): string {
  return renderToStaticMarkup(
    <ChoiceEditor choice={choice} storyletOptions={[]} onChange={() => {}} />
  );
}

const base: StoryletChoice = { id: "go_to_union", label: "Walk down to the student union" };

describe("ChoiceEditor mini-game control", () => {
  it("offers None plus every mini-game", () => {
    const html = render(base);
    expect(html).toContain("Mini-game (plays before this choice resolves)");
    for (const o of MINI_GAME_OPTIONS) expect(html).toContain(`value="${o.value}"`);
    expect(html).not.toContain("Time limit (s)");
  });

  it("shows adaptive override fields for an embedded game", () => {
    const html = render({ ...base, mini_game: { type: "neon_serpent", config: { target: 1200 } } });
    expect(html).toMatch(/<option value="neon_serpent" selected="">/);
    expect(html).toContain("Time limit (s)");
    expect(html).toContain('value="1200"');
    expect(html).toContain('placeholder="adaptive 75–100"');
    expect(html).toContain("Goal: score.");
  });

  it("hides override fields for a built-in game", () => {
    const html = render({ ...base, mini_game: { type: "snake", config: {} } });
    expect(html).toMatch(/<option value="snake" selected="">/);
    expect(html).not.toContain("Time limit (s)");
  });

  it("surfaces an unknown stored type instead of hiding it", () => {
    const html = render({ ...base, mini_game: { type: "pong" as never } });
    expect(html).toContain("Unknown: pong");
  });
});
