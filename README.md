# PrismQuest

A browser roguelike where a beam of light bends through prisms to reach target crystals — every floor is a maze of refraction, and every upgrade reshapes how light travels.

![PrismQuest desktop](docs/screenshots/desktop.png)
![PrismQuest mobile](docs/screenshots/mobile.png)

## Why PrismQuest?

PrismQuest is built around **light itself** as the core mechanic, not color matching or a single ball.

| | HaoHaoP/prism-break | PrismQuest |
| --- | --- | --- |
| Core mechanic | Single ball / color matching | True refraction: prisms bend, rotate, split, and merge the beam |
| Structure | Fixed 10-floor brick-breaker | Roguelike floors with upgrade drafts, boss floors, and run stats |
| Replayability | Fixed layout | Seeded procedural floors + persistent run history (best floor, total crystals, longest combo) |

## Features

- **Beam-of-light movement** — aim a source; light refracts through prisms (bend-left, bend-right, rotate, split) to hit target crystals
- **Color resonance** — beam color matching the target color doubles score; consecutive same-color hits build a combo chain
- **Roguelike floors** — procedurally generated grids with floor rules (急流 fast beam, 暗场 hidden targets, 色轮 rotating prisms) that stack from floor 6
- **Upgrade draft** — pick 1 of 3 cards between floors (beam width, split count, combo window, rewind, merge-light, prism count)
- **Time rewind** — undo the beam path once per floor (refills every 5 floors)
- **Boss floors** — every 3rd floor: rotating dark arcs with a glowing weak point the beam must hit
- **Light trails** — broken targets leave fading light that accelerates the beam
- **Merge-light** — collapse multiple beams into one sweeping beam
- **Run stats + achievements** — saved to localStorage (best floor, total crystals, longest combo)
- **Controls** — keyboard + mouse + touch, pause, mute, EN/中文 toggle

## Install & run

```sh
npm install
npm run dev
```

Then open the printed local URL (default http://localhost:5173/).

## Tests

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

- Aim and fire the beam; it refracts through prisms.
- Hit target crystals to score. Beam color matching the target color gives double score; consecutive same-color hits build a combo chain.
- Floors are procedurally generated from a seed and carry floor rules that stack from floor 6.
- Every 3rd floor is a boss floor: rotating dark arcs with a glowing weak point — hit it to clear the boss.
- Between floors, draft 1 of 3 upgrade cards.
- Run stats and achievements persist in localStorage.

## Becoming a plugin

The core engine in `src/engine/` is a pure TypeScript module with no DOM/canvas imports. To wrap it as a plugin, expose the engine API via a small adapter (e.g. a Web Component or a Node/WASM-style API) and let the host provide the canvas and input:

```ts
import { createGame, simulateBeam, generateFloor, draftUpgrades } from './src/engine';

const game = createGame(seed);
const floor = generateFloor(seed, game.floor);
const sim = simulateBeam(floor.floor, angleDeg, { fast: true });
```

The browser shell (`src/main.ts`, `src/renderer.ts`) is a thin Canvas 2D renderer + input layer over this engine.

## Tech

TypeScript + Vite + Canvas 2D, zero runtime dependencies.
