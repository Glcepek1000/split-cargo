[![make.fun · u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)
[![rank](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/Glcepek1000/split-cargo/rank.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)
[![reward](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/Glcepek1000/split-cargo/reward.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)

# SPLIT CARGO — cut words in two, feed two needs

**Word surgery + logistics: cut 12 compound words into two real words each, route every half to the need it feeds, 3 decks, 180 seconds, 3 spills and the round is over.**

The twist: every parcel is one compound word (RAINCOAT, SUNFLOWER, THUNDERSTORM). You cut it anywhere — but the cut only counts when BOTH halves are real dictionary words — and then both halves must go somewhere: each feeds a different live need (RAIN waters the seedlings, COAT warms the sailor). Six parcels hide a SECOND real split (BOOKSTORE → BOOKS + TORE): cutting the alternate split is a WILD SPLIT (+40), and the halves you don't produce have their demands retired — so every cut is a real choice between two word pairs. A half in the wrong chute is a SPILL; a half wasted can strand a future need; one hold slot lets you save a half for later. The cargo tray holds 6 halves — a full tray blocks cutting, so you must route or waste before cutting more. Both halves of one parcel fed = CLEAN SPLIT +60. Score: need +100, every 3rd delivery in a row +50, clean split +60, wild split +40. Stars at 1800 / 2600 points.

## How to play

1. Pick a parcel (click or ↑/↓). Move the gold beam with ←/→ — the preview shows the two halves your cut would make.
2. Press Enter (or click CUT) to cut. A wrong cut jams: the halves are not words, −5s.
3. Click a cargo half, then feed it: `1` = Need 1, `2` = Need 2, `3` = Waste. `H` holds one half for later. `Tab` cycles cargo. The tray holds 6 halves — a full tray blocks cutting.
4. Needs expire in 25s — an expired need is a SPILL. 3 spills, or 0:00 on the timer, end the round. `P` pauses, `?` shows how-to-play, `M` mutes.

## Run it

One command, no install, no network:

```sh
node serve.ts
```

Then open http://localhost:8080. The game boots straight into a live autopilot demo — press Space or click to take over.

## Files

- `game/index.html` — page + canvas shell
- `game/src/config.js` — tuning, palette, scoring
- `game/src/words.js` — 56 authored compound parcels + ~500-word dictionary (the cut rule)
- `game/src/world.js` — state + rules (parcels, cut check, needs, routing, hold, combo, spills)
- `game/src/render.js` — canvas drawing + click hit-test
- `game/src/input.js` — keyboard + pointer input
- `game/src/shots.js` — deterministic screenshot staging (?shot=cover|play|howto|end)
- `game/src/sound.js` — WebAudio synth effects (no audio files)
- `game/src/random.js` — seeded RNG (repeatable rounds + screenshots)
- `game/src/main.js` — boot, loop, screens (attract / play / how-to / paused / over)
- `main.ts` — Node 22 entrypoint: copies game/ + screenshots/ to /output, writes dossier.json
- `serve.ts` — tiny static server for local play
- `shots.json` — the 4 screenshot scenes and their seeds

## Value-adds

- **Dictionary-checked cuts**: any cut position is legal to try; only two real words split the parcel, so the ~500-word list is the rule, not decoration.
- **Needs that can strand**: wasting a half retires exactly one demand for its word — a live need for it is cancelled instead of left to expire into a second spill. One mistake costs one penalty, never two.
- **Needs are always answerable**: the need queue draws only from the current deck's parcels (plus cargo/hold), so a need never asks for a word from a deck you cannot reach yet.
- **Deterministic screenshots**: every shot is staged from the real rules with a fixed seed (`?shot=…&seed=7`).
