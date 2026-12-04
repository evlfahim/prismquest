# PrismQuest

> A browser roguelike where a beam of light bends through prisms to reach targets — every floor is a maze of refraction, and every upgrade reshapes how light travels.

Task: PrismQuest: browser roguelike where light bends through prisms to reach targets; better than generic roguelikes by making light the mechanic #game #web _(idea from Jarvis)_

## Why it is better than what exists
- HaoHaoP/prism-break: adds true refraction/bending physics (prisms split, bend, or rotate the beam) instead of a single ball, so the core mechanic is light itself, not just color matching
- HaoHaoP/prism-break: adds roguelike structure — floors, shop/upgrade choices, run stats, and boss floors — rather than a fixed 10-floor brick-breaker
- HaoHaoP/prism-break: adds persistent run history and seeded procedural floors so each run is a distinct light-puzzle journey

## Features
- Beam-of-light movement: player aims a source; light refracts through prisms (split, bend, rotate, split into two beams) to hit target crystals
- Color resonance: beam color vs target color gives double damage/score, with combo chains for consecutive same-color hits
- Roguelike floors: procedurally generated grids with floor rules (e.g., '急流' fast beam, '暗场' hidden targets, '色轮' rotating prisms) that stack from floor 6
- Upgrade draft between floors: pick 1 of 3 cards (beam width, split count, combo window, rewind, merge-light, prism count)
- Time rewind: freeze and undo beam path once per floor (refills every 5 floors)
- Boss floors every 3rd floor: rotating dark arcs with a glowing weak-point the beam must hit
- Light trails: broken targets leave fading light that accelerates the beam
- Merge-light: with multiple beams, collapse them into one sweeping beam
- Run stats + achievements saved to localStorage (best floor, total crystals, longest combo)
- Keyboard + mouse + touch controls, pause, mute, EN/中文 toggle

## Stack
TypeScript + Vite + Canvas 2D, zero runtime dependencies, no paid services; core engine in a pure module (no DOM) so it can be wrapped as a plugin

## Becoming a plugin
Core logic (beam simulation, floor generation, upgrades, scoring) lives in src/engine/ as a pure TypeScript module with no DOM/canvas imports; the browser shell is a thin Canvas 2D renderer + input layer. To wrap as a plugin: expose engine.createGame(seed), engine.step(input), engine.renderState() via a small adapter (e.g., a Web Component or a Node/WASM-style API), and let the host provide the canvas/input.

## Steps
- [x] 1. Scaffold project: npm create vite@latest prismquest -- --template vanilla-ts; add vitest; npm install; run npm run dev and npm test to verify
- [x] 2. Implement pure engine core: beam ray-marching with prism refraction (split/bend/rotate), target crystals, scoring, combos; write unit tests for refraction and combo logic
- [x] 3. Implement floor generator: seeded grid with prisms, targets, floor rules; unit test determinism for a fixed seed
- [x] 4. Implement roguelike loop: floor progression, upgrade draft (1 of 3 cards), boss floor every 3rd floor, run stats; unit test draft and boss trigger
- [x] 5. Implement rewind, merge-light, and light-trail mechanics in engine; unit test each
- [x] 6. Build Canvas 2D renderer: beam with glow, prisms, targets, HUD (floor, score, combo, energy), floor-rule banner; verify in browser
- [x] 7. Add input layer: mouse/touch aim, keyboard (Q/E color, 1/2/3 jump, SHIFT burst, F merge, R rewind, P pause, M mute, L language); verify in browser
- [x] 8. Add localStorage persistence: run stats, achievements, best floor; verify across reload
- [x] 9. Add EN/中文 toggle and pause/mute; verify both languages render
- [x] 10. Add boss-floor scene: rotating dark arcs with glowing weak point; verify beam-hit-weak-point clears boss
- [x] 11. Polish: screen shake, slow-motion on boss hit, particle bursts on crystal break; verify feel in browser
- [x] 12. Write README: how to run (npm install && npm run dev), controls, how to turn the engine into a plugin (pure module + adapter), screenshots
- [x] 13. Add energy regeneration per floor (e.g., regen over time or per crystal hit) and show a depletion flash/toast when fire() no-ops
- [x] 14. Actually apply the 'fast' floor rule in simulateBeam/main.ts (stepSize/speed boost) and verify it in a test
- [ ] 15. Make rewind restore killed target crystals (and combo/score state) so the floor is consistent after R
- [ ] 16. Fix merge-light to sweep from the source beam origin rather than re-simulating from a mid-grid final position, and add a browser/engine test
