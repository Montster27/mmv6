# MMV — Mini-Game System Design

---

## What Mini-Games Are

Mini-games are small, self-contained games that interrupt the storylet flow. They are triggered by a storylet, run a game, and produce a binary result (success or failure) that routes the player to different downstream storylets.

They are **not** decorative. They produce consequences.

---

## How They Work

1. A storylet triggers the mini-game at a specific point in the scene
2. The mini-game launches (overlay or full-screen — TBD)
3. The player plays the game
4. The game produces a result: **success** or **failure**
5. Each result links to a different storylet or storylet branch
6. The storylet flow resumes on the appropriate path

---

## Difficulty Scaling

Every mini-game has difficulty factors that adjust based on the player's cumulative performance across previous mini-games.

- Players who have done well face harder versions
- Players who have struggled face easier versions
- This keeps the games challenging but not punishing

Difficulty is NOT visible to the player. It adjusts silently.

---

## Retry System

Each mini-game instance has a defined number of retries. This can vary:
- Some games give 3 attempts
- Some give 1 (high stakes)
- Retry count can itself be a difficulty factor (fewer retries at higher difficulty)

---

## Current Mini-Games

### 1. Memory Card Game
A grid of face-down cards. Player flips pairs to find matches.

**Difficulty factors:**
- Time cards remain face-up before flipping back down
- Number of cards in the grid (e.g., 4x3 → 4x4 → 5x4)
- Number of retries allowed

**1983 theming:** Cards could show period-appropriate images — album covers, campus landmarks, dorm objects.

### 2. Caps
The drinking game. Player tosses bottle caps at a target.

**Difficulty factors:**
- Target size / distance
- Timing window for release
- Wind/wobble factor
- Number of rounds

**1983 theming:** Already period-native. Bottle caps, plastic cups, dorm room setting.

---

## Future Mini-Games (Defined as Needed)

### Sorting / Categorization Game
Player must quickly sort items into the correct category under time pressure.

**Example skin:** Player has a bartending job. Beers go to one line, wine spritzers to another. Categories switch up as the game progresses. Speed increases. Faster pace → more mistakes → accuracy/speed tradeoff determines success.

**Difficulty factors:**
- Speed of items arriving
- Number of categories
- Categories swapping mid-game
- Time limit

**1983 theming:** Bartending at a campus bar, sorting mail in the campus mailroom, shelving books at the bookstore, sorting records at a record store.

### Snake
Classic snake game — player navigates a growing trail, avoiding collisions.

**Difficulty factors:**
- Speed
- Board size
- Obstacle placement
- Target score to succeed

**1983 theming:** Could be presented as an arcade cabinet in the student union. Period-accurate pixel aesthetic.

### Other Brain Training Games (TBD)
Pattern recognition, sequence memory, spatial reasoning, reaction time. Each will be skinned to fit a 1983 campus context and will follow the same framework: difficulty factors, retry count, binary success/failure output linking to storylets.

---

## Data Schema

Mini-game data lives on the storylet as an optional field:

```json
{
  "mini_game": {
    "type": "memory_cards" | "caps" | "sorting" | "snake" | ...,
    "difficulty_base": 1,
    "retries": 3,
    "on_success": {
      "target_storylet": "s_next_success",
      "narrative": "You cleared the board. Something clicks — a flash of recognition...",
      "deltas": { "energy": -1, "stress": -1 }
    },
    "on_failure": {
      "target_storylet": "s_next_failure",
      "narrative": "The cards blur together. You lose track.",
      "deltas": { "stress": 1 }
    }
  }
}
```

**`difficulty_base`** — starting difficulty for this instance (1-5). The engine adjusts this based on the player's cumulative mini-game performance.

**`retries`** — how many attempts the player gets for this instance.

**`on_success` / `on_failure`** — each contains:
- `target_storylet` — the storylet slug to route to
- `narrative` — short prose that bridges the mini-game result back into the story
- `deltas` — optional resource/state changes applied on this outcome

---

## Design Rules

1. **Every mini-game must be completable in under 2 minutes.** Longer breaks the narrative flow.
2. **Success and failure must both feel like real story outcomes.** Failure is not "game over" — it's a different life path. Sometimes failure leads somewhere more interesting.
3. **All games must be skinnable to 1983.** No modern UI aesthetics. Pixel art, analog textures, period objects.
4. **Difficulty must be invisible.** The player should never see a difficulty number or know the system is adjusting.
5. **Mini-games are rare.** Arc One has 2-3 total. They're seasoning, not the main course.
6. **The contact's words frame them:** "Mental games that pop up. I don't know how they do it, but they do. Run the game, see what it tells you." — The mini-games should feel slightly uncanny, planted, not fully explained.

---

## Embedded (Pillowfort) Games

Games built in Google Labs **Pillowfort** run inside MMV largely unmodified. Each one is served as a static bundle from `public/minigames/<folder>/` and shown in an iframe by `src/components/minigames/EmbeddedGame.tsx`.

A small bridge script, `public/minigames/_bridge/mmv-bridge.js`, runs inside the frame. It reads the game's `window.game` handle and turns it into MMV's `{ won, score }` result.

**Current embedded games** (registry: `src/domain/minigames/embeddedGames.ts`):

| `mini_game.type` | Game | Win rule |
|---|---|---|
| `neon_serpent` | Neon Serpent Grid (vector snake) | Reach the target **score** before time runs out. Crashing uses a try. |
| `neon_beat` | Neon Beat (aerobics rhythm game) | Finish the routine with at least the target **stars**. Running out of stars mid-routine uses a try. |

**How difficulty maps:** each registry entry has an easy/hard range for `target`, `timeLimitSec` and `attempts`. The shell's adaptive difficulty (0–1) picks a point in that range (`resolveRules`). A storylet can override any of the three in `mini_game.config`, for example `{ "type": "neon_serpent", "config": { "target": 1200 } }`. Rounds are always capped at 120 seconds, and running out of time is always a loss.

**Bridge protocol v1** (`postMessage`, same origin only):
- frame → parent `mmv:ready` once `window.game` exists. This repeats until init arrives.
- parent → frame `mmv:init` with `rules: { metric, metricLabel, target, winWhen: 'reach'|'finish', failOn: 'gameover'|<state field>, timeLimitSec, attempts }`.
- frame → parent `mmv:attempt` each time a try is used.
- frame → parent `mmv:result { won, score }`, sent exactly once. The bridge then pauses the game.

The bridge shows a small terminal-green chip in the frame: `TARGET SCORE 1650 · 1:28 · TRIES 2`. It is the only MMV UI drawn on top of the game.

### Adding a Pillowfort game
1. Make the game in Pillowfort using the prompt in `docs/PILLOWFORT-GAME-SPEC.md`, so it exposes the `window.game` handle.
2. Export the project zip. Copy `index.html`, `dist/`, `assets/` and `LICENSES.txt` to `public/minigames/<folder>/`. Keep `src/` in `vendor/pillowfort/<folder>/` for reference; that folder is excluded from type-checking.
3. In the copied `index.html`, remove the `gstatic.com/pillowfort/*` script tags and add `<script src="../_bridge/mmv-bridge.js"></script>` after the bundle.
4. Add an entry to `EMBEDDED_GAMES` with the metric, win/fail modes and easy/hard ranges. Read the game's `getStateSnapshot`/`state` code to choose them.
5. Run `npx vitest run src/domain/minigames`, then playtest the game in a storylet.
