# PrismQuest

A browser roguelike where a beam of light bends through prisms to reach target crystals. Every floor is a maze of refraction; every upgrade reshapes how light travels.

![PrismQuest screenshot](docs/screenshot.png)

## Run

```sh
npm install
npm run dev
```

Then open the printed local URL (default http://localhost:5173/).

## Test

```sh
npm test
```

## Build

```sh
npm run build
npm run preview
```

## Controls

| Input | Action |
| --- | --- |
| Mouse / touch | Aim the beam (move pointer); click / tap / Space to fire |
| Q / E | Cycle beam color (red → yellow → green → blue → violet) |
| 1 / 2 / 3 | Pick an upgrade card in the draft (or restart a run at the title) |
| Shift | Burst — faster beam, higher energy cost |
| F | Merge-light — collapse multiple beams into one sweeping beam |
| R | Rewind — undo the beam path once per floor (refills every 5 floors) |
| P | Pause / resume |
| M | Mute / unmute |
| L | Toggle EN / 中文 |

## How it plays

- Aim and fire the beam; it refracts through prisms (bend-left, bend-right, rotate, split).
- Hit target crystals to score. Beam color matching the target color gives double score; consecutive same-color hits build a combo chain.
- Floors are procedurally generated from a seed and carry floor rules (e.g. 急流 fast beam, 暗场 hidden targets, 色轮 rotating prisms) that stack from floor 6.
- Every 3rd floor is a boss floor: rotating dark arcs with a glowing weak point — hit it to clear the boss.
- Between floors, draft 1 of 3 upgrade cards (beam width, split count, combo window, rewind, merge-light, prism count).
- Run stats (best floor, total crystals, longest combo) and achievements persist in localStorage.

## Project structure

- `src/engine/` — pure TypeScript core (no DOM/canvas imports): beam ray-marching, refraction, floor generation, upgrades, scoring, combos, rewind, merge-light, trails, boss floors.
- `src/` — browser shell: Canvas 2D renderer (`renderer.ts`), input + game loop (`main.ts`), i18n (`i18n.ts`), persistence (`persistence.ts`).

## Turning the engine into a plugin

The engine is a pure module with no DOM or canvas dependencies, so it can be wrapped as a plugin (Web Component, Node API, etc.):

```ts
import {
  createGame, generateFloor, simulateBeam, applySim,
  draftUpgrades, applyUpgrade, isBossFloor, advanceFloor,
  createRunStats, recordCombo, generateBoss, bossBeamHit,
  mergeBeams, createRewind, pushRewind, rewind,
  createTrail, trailAt, fadeTrails,
} from './src/engine';
```

A host adapter typically:

1. Calls `createGame(seed)` / `generateFloor(seed, floorNumber)` to build state.
2. On input, calls `simulateBeam(floor, angleDeg, opts)` and `applySim(state, result, floor)` to advance.
3. Reads the returned plain-data state (beams, segments, hits, score, combo) and renders it with whatever canvas/DOM the host provides.
4. Persists run stats via the host's storage (the browser shell uses `localStorage` in `src/persistence.ts`).

Because everything is plain data in and out, the same engine can run in a Web Component, a Node test harness, or a WASM-style host — the host only needs to provide the canvas and input.

## Tech

TypeScript + Vite + Canvas 2D, zero runtime dependencies. Tests with Vitest.
