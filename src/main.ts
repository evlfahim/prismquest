import './style.css';
import {
  generateFloor, simulateBeam, applySim, createGame, createRunStats,
  advanceFloor, recordCombo,
  createTrail, fadeTrails, type BeamColor, type Trail, type RunStats,
} from './engine';
import { drawGame, type HudState } from './renderer';

const CELL = 48;
const app = document.querySelector<HTMLDivElement>('#app')!;
app.innerHTML = `
  <div class="stage">
    <canvas id="game"></canvas>
    <div class="hint">Aim with mouse / touch · Click or Space to fire · Q/E color · R rewind</div>
  </div>`;

const canvas = document.getElementById('game') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;

const seed = (Math.random() * 1e9) >>> 0;
let stats: RunStats = createRunStats(seed);
let game = createGame(seed);
let gen = generateFloor(seed, stats.floor);
let angle = 0;
let beamColor: BeamColor = 'red';
const COLOR_ORDER: BeamColor[] = ['red', 'yellow', 'green', 'blue', 'violet'];
let trails: Trail[] = [];
let sim = simulateBeam(gen.floor, angle, { beamColor } as never);
let hitSet = new Set<number>();
let energy = 1;
let lang: 'en' | 'zh' = 'en';
let lastTime = performance.now();

function resize() {
  const w = gen.floor.width * CELL;
  const h = gen.floor.height * CELL;
  canvas.width = w; canvas.height = h;
  canvas.style.width = `${Math.min(w, window.innerWidth - 16)}px`;
  canvas.style.height = `${Math.min(h, (window.innerHeight - 80))}px`;
}
resize();
window.addEventListener('resize', resize);

function aimAt(clientX: number, clientY: number) {
  const rect = canvas.getBoundingClientRect();
  const sx = (gen.floor.source.x + 0.5) * CELL;
  const sy = (gen.floor.source.y + 0.5) * CELL;
  const mx = ((clientX - rect.left) / rect.width) * canvas.width;
  const my = ((clientY - rect.top) / rect.height) * canvas.height;
  angle = (Math.atan2(my - sy, mx - sx) * 180) / Math.PI;
  sim = simulateBeam(gen.floor, angle, { beamColor } as never);
}

function fire() {
  sim = simulateBeam(gen.floor, angle, { beamColor } as never);
  hitSet = new Set(sim.hits.map(h => h.targetIndex));
  // mark targets hit as broken (visual)
  const floor = { ...gen.floor, targets: gen.floor.targets.map((t, i) => (hitSet.has(i) ? { ...t, alive: false } : t)) };
  gen = { ...gen, floor };
  for (const h of sim.hits) {
    const t = gen.floor.targets[h.targetIndex];
    trails.push(createTrail({ ...t, alive: false }));
  }
  game = applySim(game, sim, gen.floor);
  stats = { ...stats, score: game.score, crystals: game.crystals, combo: game.combo };
  stats = recordCombo(stats, game.combo);
  energy = Math.max(0, energy - 0.08);
  if (gen.floor.targets.every(t => !t.alive)) {
    // floor cleared
    stats = advanceFloor(stats);
    game = createGame(seed);
    game.score = stats.score; game.crystals = stats.crystals;
    gen = generateFloor(seed, stats.floor);
    hitSet = new Set();
    trails = [];
    energy = 1;
    sim = simulateBeam(gen.floor, angle, { beamColor } as never);
    resize();
  }
}

canvas.addEventListener('pointermove', e => aimAt(e.clientX, e.clientY));
canvas.addEventListener('pointerdown', e => { aimAt(e.clientX, e.clientY); fire(); });
window.addEventListener('keydown', e => {
  if (e.code === 'Space') { e.preventDefault(); fire(); }
  else if (e.code === 'KeyQ' || e.code === 'KeyE') {
    const i = COLOR_ORDER.indexOf(beamColor);
    const d = e.code === 'KeyE' ? 1 : -1;
    beamColor = COLOR_ORDER[(i + d + COLOR_ORDER.length) % COLOR_ORDER.length];
    sim = simulateBeam(gen.floor, angle, { beamColor } as never);
  }
});

function frame(now: number) {
  const dt = Math.min(50, now - lastTime);
  lastTime = now;
  trails = fadeTrails(trails, dt / 2000);
  const hud: HudState = {
    floor: stats.floor, score: stats.score, combo: stats.combo,
    energy, crystals: stats.crystals, totalCrystals: stats.crystals + gen.floor.targets.filter(t => t.alive).length,
    lang,
  };
  drawGame(ctx, gen.floor, sim, gen.rules, hud, {
    cellSize: CELL, time: now, hitTargets: hitSet, trails,
  });
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
