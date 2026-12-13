# Emberfall Wardens — Turn-Based Tactics

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/fitriadin/emberfall-wardens/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/fitriadin/emberfall-wardens/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

A complete turn-based tactics campaign that runs in a desktop browser from
plain static files: no build step, no network requests, no downloads.
Command Mira's wardens across five chapters of grid battlefields and break
the Ember Tyrant's rust court.

## Play

```sh
node serve.ts
# open http://localhost:8080
```

Or serve the `game/` folder with any static HTTP server and open
`game/index.html`.

## The game

- **Five-chapter campaign** with distinct objectives: rout the rust,
  survive a pinewood ambush, defend the ember shrine for six rounds,
  seize the sky gate, and defeat the Ember Tyrant. Progress and star
  ratings persist between visits; three difficulties (Story, Warden,
  Tyrant).
- **Speed-order turns.** Every unit acts once per round, fastest first;
  the strip above the board is the turn order. On your turn: move, then
  attack, use an ability, or wait — with undo before you commit.
- **Five warden classes, six enemy kinds**, each with its own silhouette:
  Warden (Shield Wall), Sky Archer (Pinning Volley), Pyromancer
  (Fireball), Dawn Cleric (Mend), Cloud Rider (Storm Charge) against
  Rust Husks, Slag Spitters, Furnace Brutes, Ash Wraiths, Hex Scribes and
  the Ember Tyrant.
- **Terrain that changes the plan:** pinewood cover (−20% to be hit),
  high ground (+2 damage), rivers and bridges, ruin walls, healing ember
  shrines, burning ember vents, and a seizeable sky gate.
- **Readable combat:** blue reachable tiles with a dashed path preview,
  faint red enemy threat range, red target rings, and a damage forecast
  (damage, hit/crit, counterattack, cover and flanking notes) before you
  commit. Flanking with an ally opposite grants +15% hit and +2 damage.
- **An enemy AI that plays to win:** it scores every move-and-attack pair
  by expected damage, kills, cover and danger, focuses your cleric,
  mends its wounded, slams and stuns with brutes, and rushes the shrine.
- **Feel:** animated movement, lunges and projectiles, damage numbers,
  particles, synthesized WebAudio effects and a quiet arpeggio — all art
  and sound generated from code, no external assets.
- **Keyboard and mouse:** click to move/attack, arrow keys + Enter,
  `A` attack, `Q` ability, `Space` wait, `Esc` undo, `H` help, `M` mute.

## Structure

| File | Job |
| --- | --- |
| `game/index.html` | Page shell: board, turn strip, side panels |
| `game/style.css` | Layout and panel styling |
| `game/src/config.js` | Classes, terrain, abilities, difficulties |
| `game/src/maps.js` | The five campaign chapters as text grids |
| `game/src/engine.js` | Pure battle rules + AI (no DOM) |
| `game/src/render.js` | Canvas terrain, unit silhouettes, overlays, effects |
| `game/src/audio.js` | Synthesized sound effects and music |
| `game/src/main.js` | Turn flow, input, panels, overlays, screenshot staging |
| `main.ts` | Hands the game in: copies `game/` + `screenshots/`, writes the dossier |
| `tools/playtest.mjs` | Headless playtest driving the real engine |

## Verify

```sh
node tools/playtest.mjs   # bot-vs-bot campaign, win/lose, AI, forecasts
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Measured with the playtest (30 seeds per chapter, Warden difficulty,
bot on both sides): chapter 1 bot wins 30/30, chapter 2 30/30,
chapter 3 30/30, chapter 4 10/30, chapter 5 2/30 (Story 19/30) — the
finale is meant to be hard, and a human using forecasts, flanking and
Mend outperforms the bot. Chapter 1 played through real turns: won in
5 rounds, 5 kills, 0 losses.

## License

MIT — see [LICENSE](LICENSE).

---

Built for [make.fun](https://make.fun/r/3jqkx1q8) — the best
turn-based tactics game bounty.
