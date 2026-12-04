import './style.css';
import {
  generateFloor, simulateBeam, applySim, createGame, createRunStats,
  advanceFloor, recordCombo, draftUpgrades, applyUpgrade, isBossFloor,
  createTrail, fadeTrails, mergeBeams, createRewind, pushRewind, rewind,
  bossBeamHit, regenEnergy, energyOnHit,
  type BeamColor, type Trail, type RunStats, type SimResult, type UpgradeCard, type RewindState,
} from './engine';
import { drawGame, type HudState, type Particle } from './renderer';
import { loadSave, saveSave, recordRun, startRun, ACHIEVEMENTS, type PersistedData } from './persistence';
import { STRINGS, type Lang } from './i18n';

const CELL = 48;
const app = document.querySelector<HTMLDivElement>('#app')!;
app.innerHTML = `
  <div class="stage">
    <canvas id="game"></canvas>
    <div class="controls" id="controls">
      <button id="btn-pause" type="button"></button>
      <button id="btn-mute" type="button"></button>
      <button id="btn-lang" type="button"></button>
    </div>
    <div class="hint" id="hint"></div>
    <div class="draft" id="draft" hidden></div>
    <div class="overlay" id="overlay" hidden></div>
    <div class="toast" id="toast" hidden></div>
  </div>`;

const canvas = document.getElementById('game') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
const hintEl = document.getElementById('hint')!;
const draftEl = document.getElementById('draft')!;
const overlayEl = document.getElementById('overlay')!;
const toastEl = document.getElementById('toast')!;
const btnPause = document.getElementById('btn-pause') as HTMLButtonElement;
const btnMute = document.getElementById('btn-mute') as HTMLButtonElement;
const btnLang = document.getElementById('btn-lang') as HTMLButtonElement;

const seed = (Math.random() * 1e9) >>> 0;
let stats: RunStats = createRunStats(seed);
let game = createGame(seed);
let gen = generateFloor(seed, stats.floor);
let angle = 0;
let beamColor: BeamColor = 'red';
const COLOR_ORDER: BeamColor[] = ['red', 'yellow', 'green', 'blue', 'violet'];
let trails: Trail[] = [];
let sim: SimResult = simulateBeam(gen.floor, angle, { beamColor, fast: fastRule() });
let bossCleared = false;
let hitSet = new Set<number>();
let energy = 1;
let lang: Lang = 'en';
let paused = false;
let muted = false;
let burst = false;
let rewindState: RewindState = createRewind(stats.rewinds);
let mergesLeft = stats.merges;
let draft: UpgradeCard[] | null = null;
let save: PersistedData = loadSave(typeof localStorage !== 'undefined' ? localStorage : null);
let lastRecordedCrystals = 0;
let toastTimer: number | undefined;
let energyToastCooldown = 0;
let lastTime = performance.now();
let particles: Particle[] = [];
let shake = { x: 0, y: 0 };
let shakeTime = 0;
let slowMo = 1; // 1 = normal, <1 = slow motion
let slowMoTime = 0;

function spawnBurst(x: number, y: number, color: BeamColor, n = 14) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 2 + Math.random() * 5;
    particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1, color, size: 0.6 + Math.random() * 0.9 });
  }
}

function triggerShake(mag: number, ms: number) {
  shakeTime = ms;
  shakeMag = mag;
}
let shakeMag = 0;

function triggerSlowMo(ms: number) {
  slowMoTime = ms;
  slowMo = 0.25;
}

function t(key: keyof typeof STRINGS.en): string { return STRINGS[lang][key]; }

function now_ms() { return performance.now(); }

function showToast(msg: string) {
  toastEl.textContent = msg;
  toastEl.hidden = false;
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => { toastEl.hidden = true; }, 3500);
}

function persist(deltaCrystals: number, floorOverride?: number) {
  const { data, newAchievements } = recordRun(save, {
    floor: floorOverride ?? stats.floor,
    crystals: Math.max(0, deltaCrystals),
    longestCombo: stats.longestCombo,
  });
  save = data;
  saveSave(typeof localStorage !== 'undefined' ? localStorage : null, save);
  lastRecordedCrystals = stats.crystals;
  for (const id of newAchievements) {
    const a = ACHIEVEMENTS.find(x => x.id === id);
    if (a) showToast(`🏆 ${lang === 'zh' ? a.nameZh : a.name} — ${lang === 'zh' ? a.descriptionZh : a.description}`);
  }
  updateHint();
}

function resize() {
  const w = gen.floor.width * CELL;
  const h = gen.floor.height * CELL;
  canvas.width = w; canvas.height = h;
  canvas.style.width = `${Math.min(w, window.innerWidth - 16)}px`;
  canvas.style.height = `${Math.min(h, window.innerHeight - 80)}px`;
}
resize();
window.addEventListener('resize', resize);

function fastRule() { return gen.rules.some(r => r.id === 'fast'); }

function aimAt(clientX: number, clientY: number) {
  const rect = canvas.getBoundingClientRect();
  const sx = (gen.floor.source.x + 0.5) * CELL;
  const sy = (gen.floor.source.y + 0.5) * CELL;
  const mx = ((clientX - rect.left) / rect.width) * canvas.width;
  const my = ((clientY - rect.top) / rect.height) * canvas.height;
  angle = (Math.atan2(my - sy, mx - sx) * 180) / Math.PI;
  sim = simulateBeam(gen.floor, angle, { beamColor, trails, fast: fastRule() });
}

function fire() {
  if (paused || draft) return;
  const cost = burst ? 0.15 : 0.08;
  if (energy < cost) {
    if (now_ms() - energyToastCooldown > 1200) {
      energyToastCooldown = now_ms();
      showToast(t('energyEmpty'));
    }
    return;
  }
  sim = simulateBeam(gen.floor, angle, { beamColor, trails, stepSize: burst ? 0.1 : 0.05, fast: fastRule() });
  const rewindSnapshot = {
    sim,
    targets: gen.floor.targets.map(tg => ({ ...tg })),
    score: game.score,
    combo: game.combo,
    lastHitColor: game.lastHitColor,
    crystals: game.crystals,
    bossCleared,
  };
  hitSet = new Set(sim.hits.map(h => h.targetIndex));
  const floor = { ...gen.floor, targets: gen.floor.targets.map((tg, i) => (hitSet.has(i) ? { ...tg, alive: false } : tg)) };
  gen = { ...gen, floor };
  if (gen.boss && bossBeamHit(gen.boss, sim)) {
    bossCleared = true;
    triggerSlowMo(900);
    triggerShake(10, 500);
    if (gen.boss) spawnBurst(gen.boss.weakX, gen.boss.weakY, beamColor, 26);
  }
  for (const h of sim.hits) {
    energy = energyOnHit(energy, 0.06);
    const tg = gen.floor.targets[h.targetIndex];
    trails.push(createTrail({ ...tg, alive: false }));
    spawnBurst(tg.x, tg.y, tg.color, 16);
    triggerShake(4, 220);
  }
  game = applySim(game, sim, gen.floor);
  stats = { ...stats, score: game.score, crystals: game.crystals, combo: game.combo };
  stats = recordCombo(stats, game.combo);
  rewindState = pushRewind(rewindState, rewindSnapshot);
  energy = Math.max(0, energy - cost);
  burst = false;
  const floorCleared = gen.boss ? bossCleared : gen.floor.targets.every(tg => !tg.alive);
  if (floorCleared) {
    // floor cleared → persist + draft
    persist(stats.crystals - lastRecordedCrystals, stats.floor + 1);
    stats = advanceFloor(stats);
    game = createGame(seed);
    game.score = stats.score; game.crystals = stats.crystals;
    draft = draftUpgrades(seed, stats.floor, 3);
    renderDraft();
  }
}

function renderDraft() {
  if (!draft) { draftEl.hidden = true; draftEl.innerHTML = ''; return; }
  draftEl.hidden = false;
  draftEl.innerHTML = `
    <div class="draft-title">${t('draftTitle')}</div>
    <div class="draft-cards">
      ${draft.map((c, i) => `
        <button class="card" data-i="${i}">
          <span class="key">${i + 1}</span>
          <span class="card-name">${lang === 'zh' ? c.nameZh : c.name}</span>
          <span class="card-desc">${lang === 'zh' ? c.descriptionZh : c.description}</span>
        </button>`).join('')}
    </div>
    <div class="draft-hint">${t('pick')}</div>`;
  draftEl.querySelectorAll<HTMLButtonElement>('.card').forEach(btn => {
    btn.addEventListener('click', () => pickDraft(Number(btn.dataset.i)));
  });
}

function pickDraft(i: number) {
  if (!draft || !draft[i]) return;
  const card = draft[i];
  stats = applyUpgrade(stats, card);
  rewindState = createRewind(stats.rewinds);
  mergesLeft = stats.merges;
  draft = null;
  draftEl.hidden = true; draftEl.innerHTML = '';
  gen = generateFloor(seed, stats.floor);
  hitSet = new Set();
  trails = [];
  energy = 1;
  bossCleared = false;
  sim = simulateBeam(gen.floor, angle, { beamColor, fast: fastRule() });
  resize();
}

function doMerge() {
  if (paused || draft) return;
  if (mergesLeft <= 0) return;
  const merged = mergeBeams(sim.beams);
  if (!merged) return;
  mergesLeft--;
  // Sweep from the source: re-simulate from the floor source with the merged direction.
  const mergedAngle = Math.atan2(merged.dy, merged.dx) * 180 / Math.PI;
  sim = simulateBeam(gen.floor, mergedAngle, { beamColor, trails, fast: fastRule() });
  hitSet = new Set(sim.hits.map(h => h.targetIndex));
}

function doRewind() {
  if (paused || draft) return;
  const { state, snapshot } = rewind(rewindState);
  if (!snapshot) return;
  rewindState = state;
  sim = snapshot.sim;
  gen = { ...gen, floor: { ...gen.floor, targets: snapshot.targets.map(tg => ({ ...tg })) } };
  hitSet = new Set(snapshot.sim.hits.map(h => h.targetIndex));
  game = { ...game, score: snapshot.score, combo: snapshot.combo, lastHitColor: snapshot.lastHitColor, crystals: snapshot.crystals };
  stats = { ...stats, score: snapshot.score, crystals: snapshot.crystals, combo: snapshot.combo };
  bossCleared = snapshot.bossCleared;
}

function cycleColor(d: number) {
  const i = COLOR_ORDER.indexOf(beamColor);
  beamColor = COLOR_ORDER[(i + d + COLOR_ORDER.length) % COLOR_ORDER.length];
  sim = simulateBeam(gen.floor, angle, { beamColor, trails, fast: fastRule() });
}

function toggleLang() {
  lang = lang === 'en' ? 'zh' : 'en';
  renderDraft();
  updateHint();
  updateControls();
}

function togglePause() {
  paused = !paused;
  overlayEl.hidden = !paused;
  overlayEl.textContent = t('paused');
  updateControls();
}

function toggleMute() { muted = !muted; updateHint(); updateControls(); }

function updateControls() {
  btnPause.textContent = paused ? `▶ ${t('pauseBtn')}` : `⏸ ${t('pauseBtn')}`;
  btnMute.textContent = muted ? `${t('muted')} ${t('muteBtn')}` : `${t('unmuted')} ${t('muteBtn')}`;
  btnLang.textContent = t('langBtn');
}

function jumpToFloor(n: number) {
  // restart run at floor n (1/2/3)
  persist(stats.crystals - lastRecordedCrystals);
  lastRecordedCrystals = 0;
  save = startRun(save);
  saveSave(typeof localStorage !== 'undefined' ? localStorage : null, save);
  stats = createRunStats(seed);
  stats.floor = n;
  game = createGame(seed);
  gen = generateFloor(seed, stats.floor);
  hitSet = new Set(); trails = []; energy = 1; bossCleared = false;
  rewindState = createRewind(stats.rewinds);
  mergesLeft = stats.merges;
  draft = null; draftEl.hidden = true; draftEl.innerHTML = '';
  sim = simulateBeam(gen.floor, angle, { beamColor, fast: fastRule() });
  resize();
}

function updateHint() {
  const boss = isBossFloor(stats.floor) ? ` · ${t('boss')}` : '';
  const best = ` · ${t('best')}: ${save.bestFloor} · 🏆 ${save.achievements.length}/${ACHIEVEMENTS.length}`;
  hintEl.textContent = `${t('hint')}${boss}${best} ${muted ? t('muted') : t('unmuted')}`;
}

btnPause.addEventListener('click', togglePause);
btnMute.addEventListener('click', toggleMute);
btnLang.addEventListener('click', toggleLang);

window.addEventListener('beforeunload', () => {
  persist(stats.crystals - lastRecordedCrystals);
});

canvas.addEventListener('pointermove', e => aimAt(e.clientX, e.clientY));
canvas.addEventListener('pointerdown', e => { aimAt(e.clientX, e.clientY); fire(); });

window.addEventListener('keydown', e => {
  if (e.code === 'Space') { e.preventDefault(); fire(); }
  else if (e.code === 'KeyQ') cycleColor(-1);
  else if (e.code === 'KeyE') cycleColor(1);
  else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') { burst = true; }
  else if (e.code === 'KeyF') doMerge();
  else if (e.code === 'KeyR') doRewind();
  else if (e.code === 'KeyP') togglePause();
  else if (e.code === 'KeyM') toggleMute();
  else if (e.code === 'KeyL') toggleLang();
  else if (e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3') {
    const i = Number(e.code.slice(-1)) - 1;
    if (draft) pickDraft(i);
    else jumpToFloor(i + 1);
  }
  updateHint();
});

function frame(now: number) {
  const rawDt = Math.min(50, now - lastTime);
  lastTime = now;
  if (!paused) {
    if (slowMoTime > 0) { slowMoTime -= rawDt; if (slowMoTime <= 0) slowMo = 1; }
    const dt = rawDt * slowMo;
    energy = regenEnergy(energy, dt);
    trails = fadeTrails(trails, dt / 2000);
    // particles
    for (const p of particles) {
      p.x += p.vx * (dt / 1000); p.y += p.vy * (dt / 1000);
      p.vx *= 0.92; p.vy *= 0.92;
      p.life -= dt / 700;
    }
    particles = particles.filter(p => p.life > 0);
    // shake decay
    if (shakeTime > 0) {
      shakeTime -= rawDt;
      const m = shakeMag * (shakeTime / 500);
      shake = { x: (Math.random() - 0.5) * 2 * m, y: (Math.random() - 0.5) * 2 * m };
    } else shake = { x: 0, y: 0 };
    const hud: HudState = {
      floor: stats.floor, score: stats.score, combo: stats.combo,
      energy, crystals: stats.crystals,
      totalCrystals: stats.crystals + gen.floor.targets.filter(tg => tg.alive).length,
      lang,
    };
    drawGame(ctx, gen.floor, sim, gen.rules, hud, {
      cellSize: CELL, time: now, hitTargets: hitSet, trails,
      boss: gen.boss ?? null, bossHit: bossCleared,
      particles, shake,
    });
  }
  requestAnimationFrame(frame);
}
updateHint();
updateControls();
requestAnimationFrame(frame);
