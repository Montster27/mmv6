# Pillowfort Game Spec — making a game MMV can embed

Paste the block below into Pillowfort when you create or revise a game meant for MMV. Change the theme line for each game. The rest is the contract that the bridge (`public/minigames/_bridge/mmv-bridge.js`) relies on. See `docs/MINI_GAME_DESIGN.md` → "Embedded (Pillowfort) Games".

---

```
This game will be embedded in a 1983 college life-sim as a short mini-game. Requirements:

1. Expose a global handle `window.game` as soon as the game boots, with:
   - `window.game.state` — a getter returning a fresh plain object each read, including at least:
       screen: 'title' | 'playing' | 'gameover'
       score: number
       paused: boolean   (if the game can pause)
     plus any other numeric progress fields (e.g. stars, level, restarts).
   - `window.game.pause()` and `window.game.resume()`.
   - `window.game.start()` that begins a round from the title screen.
   - `window.game.sim(seconds)` that advances the simulation deterministically (for automated tests).
2. A single round must be completable in under 2 minutes.
3. 'gameover' must be reached when a round ends (win or loss), and the game-over screen must offer a restart.
4. Look and sound plausible for 1983: vector arcade, early home-computer, analog TV, cassette/radio.
   No modern UI conventions such as social buttons, achievements popups or online leaderboards.
5. No network requests at runtime other than optional Pillowfort platform scripts.
   Bundle all assets locally; keep audio files small (prefer synthesized Web Audio, avoid multi-MB WAVs).
6. Keyboard (arrows/WASD + Space) and touch both work. The game must run inside an iframe.

Theme for this game: <one line — e.g. "a mailroom sorting game in the campus post office">
```

---

## Why each requirement exists
- **`window.game.state` / `pause()`** are how MMV judges the round and freezes the game when it ends, without touching the game's code.
- **Under 2 minutes** is Mini-Game Design rule 1. The bridge also enforces a hard time limit.
- **`gameover` screen** is the signal the bridge watches for a finished round or a used try.
- **No runtime network** keeps the game playable offline and avoids depending on third-party CDNs. Neon Beat currently loads Phaser from jsDelivr, which is a known exception.
