# PrismQuest

A browser roguelike where a beam of light bends through prisms to reach target crystals.

## Run

```sh
npm install
npm run dev
```

## Test

```sh
npm test
```

## Build

```sh
npm run build
```

## Structure

- `src/engine/` — pure TypeScript core (no DOM): beam simulation, floor generation, upgrades, scoring
- `src/` — browser shell (Canvas 2D renderer + input)

See SENTRY-PLAN.md for the full roadmap.
