# TEST_RESULTS.md — SPLIT CARGO (v1)

Entry: "Build a Word Game People Want to Play"
Slug: `u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01`
Date: 2026-12-03 (WIB). All commands run on the build VM.

## 1. Business-logic self-test (Node 22, no browser)

Command:

```bash
/home/hatch/workspace/makefun/node22/bin/node /tmp/shot-tool/selftest.mjs
```

Result: **31 passed, 0 failed**.

Covered: jam costs 5s; authored cut yields 2 chips; wrong route spills + consumes chip + resets combo; delivery pays once (chip removed, no double-pay); hold stores/returns; need expiry spills; full autopilot playthrough wins 3520 / 3 stars / 0 spills; timer expiry ends round; waste strikes queue / cancels live need / retires exactly one demand; 3 spills end round; tray cap 6 blocks the 7th half (feedback shown); needs always answerable from the current deck (incl. alternate halves); wild split (dual-split parcel in deck 1: cut at alternate position pays exactly +40, yields alternate halves, retires unproduced-half demands, feedback "WILD SPLIT!").

## 2. Local build — main.ts

Command:

```bash
MAKEFUN_OUTPUT_DIR=<tmp out> /home/hatch/workspace/makefun/node22/bin/node main.ts
```

Result: **exit 0**. Writes `dossier.json` (700,810 bytes, ≤ 1.5 MiB cap) with keys `cover, images, schema, text`. `game/index.html` ≤ 1 MiB.

## 3. Live playtest — Playwright headless Chromium

Command: `node /tmp/shot-tool/shots.mjs` (serves the game with `node serve.ts --port 8080`, loads `?shot=…&seed=7` stages, then plays live: attract → Space → cut → route → hold → how-to → pause → resume).

Result: **0 console errors** (favicon 404 fixed with `<link rel="icon" href="data:,">`). Live status returns to "Playing." after pause/resume. All controls exercised via keyboard + mouse.

## 4. Screenshots (1280×720, staged, seed 7)

| File | Size | Verified |
|---|---|---|
| `screenshots/1-cover.jpg` | 125,926 B | Deck 2/3, score 880, combo x6, 2 wanted chips (CUP★/CAKE★), cut preview STAR + FISH |
| `screenshots/2-howto.jpg` | 123,515 B | Full how-to panel: rules, controls, wild-split +40, scoring line |
| `screenshots/3-play.jpg` | 121,219 B | Round in progress, deck 1/3 |
| `screenshots/4-end.jpg` | 100,485 B | ROUND COMPLETE ★★★, score 3520, delivered 24, clean splits 12, wasted 0 |

Each ≤ 256 KiB; long side 1280, short side 720 (≥ 480). Visually inspected at full size.

## 5. 2-Pass Critique (SolAPI gpt-6.1-sol, harsh judge)

- Pass 1: **76/100** — tray backlog, hold value, double-charge, later-deck needs.
- Fixes: tray cap 6, hold as 7th storage, `retireObligation()`, per-deck need queue, batched-input bug.
- Pass 2 re-score: **90/100** (32/35, 27/30, 16/18, 10/12, 5/5), flaws NONE.
- Wild-split change (6 dual-split parcels, +40, retire unproduced demands).
- Pass 3 re-score: **96/100** (35/35, 30/30, 16/18, 10/12, 5/5), flaws NONE REMAIN. Gate ≥ 95 met.

## 6. Judge-sim (pairwise, text)

- Concepts: SPLIT CARGO 6–0 vs 7 other concepts.
- Entry vs starter house game Block Dodger: SPLIT CARGO wins both orders, margin 4/5.

## 7. Clean-dir QA (zero-fail-qa)

Copy repo without `.git` to a fresh directory, run the README commands from scratch: `node serve.ts` serves the game (HTTP 200) and `MAKEFUN_OUTPUT_DIR=out node main.ts` exits 0 with a valid `dossier.json`. Zero hardcoded `/home/` paths, zero secrets committed (see §8). One-shot setup: no dependencies to install (vanilla JS, Node 22 stdlib only).

## 8. Secrets scan

No `.env`, keypair, credential, or API-key value is committed. `.env.example` documents that no environment variables are required. `grep` for `/home/` paths in `game/` and `main.ts`: none.

## 9. Auto-deploy-demo

BLOCKED on credentials: no `CLOUDFLARE_API_TOKEN`, no `VERCEL_TOKEN`, no wrangler; GitHub Pages needs a GitHub repo (not the builder's task — write-via-web only). Recorded, not blocking submit. The entry is fully playable locally via `node serve.ts`.
