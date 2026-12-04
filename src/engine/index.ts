// PrismQuest pure engine core — no DOM/canvas imports.

export const ENGINE_VERSION = '0.2.0';

export type BeamColor = 'red' | 'yellow' | 'green' | 'blue' | 'violet';
export const COLORS: BeamColor[] = ['red', 'yellow', 'green', 'blue', 'violet'];

export type PrismType = 'bend-left' | 'bend-right' | 'rotate' | 'split';

export interface Prism {
  x: number; // cell coords
  y: number;
  type: PrismType;
  angle?: number; // for 'rotate': fixed rotation in degrees (default 90)
}

export interface Target {
  x: number;
  y: number;
  color: BeamColor;
  alive: boolean;
}

export interface Floor {
  width: number;
  height: number;
  source: { x: number; y: number }; // cell coords (source sits on edge)
  prisms: Prism[];
  targets: Target[];
}

export interface Beam {
  x: number;
  y: number;
  dx: number;
  dy: number;
  color: BeamColor;
}

export interface Segment {
  x1: number; y1: number; x2: number; y2: number;
  color: BeamColor;
}

export interface BeamHit {
  targetIndex: number;
  x: number; y: number;
  colorMatch: boolean;
  score: number;
}

export interface SimResult {
  segments: Segment[];
  hits: BeamHit[];
  beams: Beam[]; // final beam positions (for rendering)
}

export interface SimOptions {
  maxSteps?: number;
  maxBeams?: number;
  stepSize?: number;
  combo?: number;
  lastHitColor?: BeamColor | null;
  trails?: Trail[];
  trailBoost?: number; // step multiplier while inside a trail cell
  beamColor?: BeamColor;
  startBeam?: Beam; // optional explicit starting beam (used by merge-light)
  fast?: boolean; // 'fast' floor rule: boost step size
}

const DEG = Math.PI / 180;

export function rotateDir(dx: number, dy: number, deg: number): { dx: number; dy: number } {
  const c = Math.cos(deg * DEG), s = Math.sin(deg * DEG);
  return { dx: dx * c - dy * s, dy: dx * s + dy * c };
}

function prismAt(floor: Floor, cx: number, cy: number): Prism | undefined {
  return floor.prisms.find(p => p.x === cx && p.y === cy);
}

function targetAt(floor: Floor, cx: number, cy: number): number {
  return floor.targets.findIndex(t => t.alive && t.x === cx && t.y === cy);
}

/** Score for a single target hit. Color match doubles; combo adds 25% per step. */
export function scoreForHit(colorMatch: boolean, combo: number): number {
  const base = 100;
  const mult = (colorMatch ? 2 : 1) * (1 + 0.25 * Math.max(0, combo - 1));
  return Math.round(base * mult);
}

/** Update combo state after a hit. Same color as previous hit => combo+1, else 1. */
export function nextCombo(lastHitColor: BeamColor | null, color: BeamColor, combo: number): number {
  if (lastHitColor === color) return combo + 1;
  return 1;
}

/**
 * Simulate beam(s) from the floor source. Pure: does not mutate the floor.
 * Returns path segments and hits (with scores).
 */
export function simulateBeam(floor: Floor, angleDeg: number, opts: SimOptions = {}): SimResult {
  const maxSteps = opts.maxSteps ?? 4000;
  const maxBeams = opts.maxBeams ?? 8;
  const step = (opts.stepSize ?? 0.05) * (opts.fast ? 1.6 : 1);

  const segments: Segment[] = [];
  const hits: BeamHit[] = [];
  const hitSet = new Set<number>();
  let combo = opts.combo ?? 0;
  let lastColor = opts.lastHitColor ?? null;

  const a = angleDeg * DEG;
  const beamColor = opts.beamColor ?? 'red';
  let beams: Beam[] = opts.startBeam
    ? [{ ...opts.startBeam, color: opts.startBeam.color ?? beamColor }]
    : [{ x: floor.source.x + 0.5, y: floor.source.y + 0.5, dx: Math.cos(a), dy: Math.sin(a), color: beamColor }];

  let steps = 0;
  while (beams.length > 0 && steps < maxSteps) {
    steps++;
    const next: Beam[] = [];
    for (const b of beams) {
      let px = b.x, py = b.y;
      let dx = b.dx, dy = b.dy;
      let guard = 0;
      let alive = true;
      while (alive && guard++ < 200) {
        const inTrail = opts.trails && trailAt(opts.trails, Math.floor(px), Math.floor(py));
        const effStep = inTrail ? step * (opts.trailBoost ?? 2) : step;
        const nx = px + dx * effStep, ny = py + dy * effStep;
        const cx = Math.floor(nx), cy = Math.floor(ny);
        // bounds
        if (nx < 0 || ny < 0 || nx >= floor.width || ny >= floor.height) {
          segments.push({ x1: px, y1: py, x2: nx, y2: ny, color: b.color });
          alive = false;
          break;
        }
        // prism?
        const prism = prismAt(floor, cx, cy);
        if (prism) {
          segments.push({ x1: px, y1: py, x2: cx + 0.5, y2: cy + 0.5, color: b.color });
          if (prism.type === 'bend-left') {
            const r = rotateDir(dx, dy, -45); dx = r.dx; dy = r.dy;
          } else if (prism.type === 'bend-right') {
            const r = rotateDir(dx, dy, 45); dx = r.dx; dy = r.dy;
          } else if (prism.type === 'rotate') {
            const r = rotateDir(dx, dy, prism.angle ?? 90); dx = r.dx; dy = r.dy;
          } else if (prism.type === 'split') {
            // main continues straight; spawn a second beam at +45°
            if (next.length + beams.length < maxBeams) {
              const r = rotateDir(dx, dy, 45);
              next.push({ x: cx + 0.5, y: cy + 0.5, dx: r.dx, dy: r.dy, color: b.color });
            }
          }
          px = cx + 0.5 + dx * 0.75; py = cy + 0.5 + dy * 0.75;
          continue;
        }
        // target?
        const ti = targetAt(floor, cx, cy);
        if (ti >= 0 && !hitSet.has(ti)) {
          hitSet.add(ti);
          const t = floor.targets[ti];
          const colorMatch = t.color === b.color;
          combo = nextCombo(lastColor, t.color, combo);
          lastColor = t.color;
          const score = scoreForHit(colorMatch, combo);
          hits.push({ targetIndex: ti, x: cx + 0.5, y: cy + 0.5, colorMatch, score });
        }
        px = nx; py = ny;
        // stop if we've left the grid via target? no, continue
      }
      if (alive) {
        segments.push({ x1: px, y1: py, x2: px + dx * step, y2: py + dy * step, color: b.color });
      }
      // keep beam alive for next iteration if it didn't die at bounds
      if (alive) next.push({ x: px, y: py, dx, dy, color: b.color });
    }
    beams = next;
    if (beams.length > maxBeams) beams = beams.slice(0, maxBeams);
  }

  return { segments, hits, beams };
}

export interface GameState {
  seed: number;
  floor: number;
  score: number;
  combo: number;
  lastHitColor: BeamColor | null;
  crystals: number;
}

export function createGame(seed: number): GameState {
  return { seed, floor: 1, score: 0, combo: 0, lastHitColor: null, crystals: 0 };
}

/** Apply a simulation result to game state (score, combo, crystals). */
export function applySim(state: GameState, result: SimResult, floor: Floor): GameState {
  const next = { ...state };
  for (const h of result.hits) {
    next.score += h.score;
    next.crystals += 1;
    next.combo = nextCombo(next.lastHitColor, floor.targets[h.targetIndex].color, next.combo);
    next.lastHitColor = floor.targets[h.targetIndex].color;
  }
  return next;
}

// ---------- Floor generation ----------

export type FloorRuleId = 'fast' | 'hidden' | 'rotate';

export interface FloorRule {
  id: FloorRuleId;
  name: string;
  nameZh: string;
  description: string;
  descriptionZh: string;
}

export const FLOOR_RULES: Record<FloorRuleId, FloorRule> = {
  fast: { id: 'fast', name: 'Rapid Flow', nameZh: '急流', description: 'Beam travels faster.', descriptionZh: '光束速度提升。' },
  hidden: { id: 'hidden', name: 'Dark Field', nameZh: '暗场', description: 'Targets are hidden until hit.', descriptionZh: '目标在被击中前隐藏。' },
  rotate: { id: 'rotate', name: 'Color Wheel', nameZh: '色轮', description: 'Prisms rotate over time.', descriptionZh: '棱镜随时间旋转。' },
};

export interface GeneratedFloor {
  floor: Floor;
  rules: FloorRule[];
  floorNumber: number;
  seed: number;
  boss?: Boss;
}

/** Deterministic PRNG (mulberry32). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(rng: () => number, arr: readonly T[]): T {
  return arr[Math.floor(rng() * arr.length)];
}

const PRISM_TYPES: PrismType[] = ['bend-left', 'bend-right', 'rotate', 'split'];

/** Generate a deterministic floor for (seed, floorNumber). */
export function generateFloor(seed: number, floorNumber: number): GeneratedFloor {
  const rng = mulberry32((seed * 1000003 + floorNumber * 7919) >>> 0);
  const width = 12, height = 9;
  const source = { x: 0, y: 1 + Math.floor(rng() * (height - 2)) };

  // floor rules: none before floor 6; from 6 on, 1 rule, from 10 on up to 2
  const rules: FloorRule[] = [];
  if (floorNumber >= 6) {
    const pool: FloorRuleId[] = ['fast', 'hidden', 'rotate'];
    const count = floorNumber >= 10 ? 2 : 1;
    const chosen = new Set<FloorRuleId>();
    while (chosen.size < count) chosen.add(pick(rng, pool));
    for (const id of chosen) rules.push(FLOOR_RULES[id]);
  }

  // prisms
  const prismCount = Math.min(3 + Math.floor(floorNumber * 0.8), 9);
  const prisms: Prism[] = [];
  const occupied = new Set<string>([`${source.x},${source.y}`]);
  let guard = 0;
  while (prisms.length < prismCount && guard++ < 500) {
    const x = 2 + Math.floor(rng() * (width - 3));
    const y = Math.floor(rng() * height);
    const key = `${x},${y}`;
    if (occupied.has(key)) continue;
    occupied.add(key);
    const type = pick(rng, PRISM_TYPES);
    prisms.push({ x, y, type, angle: type === 'rotate' ? 45 + Math.floor(rng() * 3) * 45 : undefined });
  }

  // boss floors: no crystal targets, just the boss
  const boss = isBossFloor(floorNumber) ? generateBoss(seed, floorNumber) : undefined;
  // targets
  const targetCount = boss ? 0 : Math.min(3 + Math.floor(floorNumber / 2), 7);
  const targets: Target[] = [];
  guard = 0;
  while (targets.length < targetCount && guard++ < 500) {
    const x = 2 + Math.floor(rng() * (width - 2));
    const y = Math.floor(rng() * height);
    const key = `${x},${y}`;
    if (occupied.has(key)) continue;
    occupied.add(key);
    targets.push({ x, y, color: pick(rng, COLORS), alive: true });
  }

  return {
    floor: { width, height, source, prisms, targets },
    rules,
    floorNumber,
    seed,
    boss,
  };
}

// ---------- Roguelike loop: upgrades, boss floors, run stats ----------

export interface RunStats {
  floor: number;
  score: number;
  crystals: number;
  combo: number;
  longestCombo: number;
  beamWidth: number;
  splits: number;
  comboWindow: number; // seconds of combo persistence (abstract)
  rewinds: number;
  merges: number;
  prismCount: number;
  upgrades: string[];
}

export function createRunStats(_seed: number): RunStats {
  return {
    floor: 1, score: 0, crystals: 0, combo: 0, longestCombo: 0,
    beamWidth: 1, splits: 1, comboWindow: 1, rewinds: 1, merges: 1,
    prismCount: 1, upgrades: [],
  };
}

export interface UpgradeCard {
  id: string;
  name: string;
  nameZh: string;
  description: string;
  descriptionZh: string;
  apply: (s: RunStats) => RunStats;
}

export const UPGRADE_POOL: UpgradeCard[] = [
  { id: 'beam-width', name: 'Wide Beam', nameZh: '宽光束', description: '+1 beam width.', descriptionZh: '光束宽度+1。',
    apply: s => ({ ...s, beamWidth: s.beamWidth + 1 }) },
  { id: 'split-count', name: 'Splitter', nameZh: '分裂器', description: '+1 split beam.', descriptionZh: '分裂光束+1。',
    apply: s => ({ ...s, splits: s.splits + 1 }) },
  { id: 'combo-window', name: 'Resonance', nameZh: '共鸣', description: '+1 combo window.', descriptionZh: '连击窗口+1。',
    apply: s => ({ ...s, comboWindow: s.comboWindow + 1 }) },
  { id: 'rewind', name: 'Rewind', nameZh: '回溯', description: '+1 rewind.', descriptionZh: '回溯+1。',
    apply: s => ({ ...s, rewinds: s.rewinds + 1 }) },
  { id: 'merge', name: 'Merge Light', nameZh: '合光', description: '+1 merge.', descriptionZh: '合光+1。',
    apply: s => ({ ...s, merges: s.merges + 1 }) },
  { id: 'prism-count', name: 'Prism Bloom', nameZh: '棱镜绽放', description: '+1 prism on next floor.', descriptionZh: '下一层棱镜+1。',
    apply: s => ({ ...s, prismCount: s.prismCount + 1 }) },
];

/** Deterministic draft of `count` distinct cards for a floor. */
export function draftUpgrades(seed: number, floor: number, count = 3): UpgradeCard[] {
  const rng = mulberry32((seed * 31337 + floor * 1013) >>> 0);
  const pool = [...UPGRADE_POOL];
  const out: UpgradeCard[] = [];
  while (out.length < count && pool.length > 0) {
    const i = Math.floor(rng() * pool.length);
    out.push(pool.splice(i, 1)[0]);
  }
  return out;
}

/** Apply a chosen upgrade card to run stats. */
export function applyUpgrade(stats: RunStats, card: UpgradeCard): RunStats {
  const next = card.apply(stats);
  next.upgrades = [...stats.upgrades, card.id];
  return next;
}

/** Boss floors every 3rd floor. */
export function isBossFloor(floor: number): boolean {
  return floor > 0 && floor % 3 === 0;
}

/** Advance to the next floor: reset combo, keep score/crystals/upgrades. */
export function advanceFloor(stats: RunStats): RunStats {
  return { ...stats, floor: stats.floor + 1, combo: 0 };
}

/** Record a combo update and keep longestCombo in sync. */
export function recordCombo(stats: RunStats, combo: number): RunStats {
  return { ...stats, combo, longestCombo: Math.max(stats.longestCombo, combo) };
}

// ---------- Light trails, merge-light, rewind ----------

export interface Trail {
  x: number; // cell coords
  y: number;
  color: BeamColor;
  strength: number; // 0..1 fading
}

/** A broken target leaves a fading light trail. */
export function createTrail(t: Target): Trail {
  return { x: t.x, y: t.y, color: t.color, strength: 1 };
}

export function trailAt(trails: Trail[], cx: number, cy: number): Trail | undefined {
  return trails.find(t => t.x === cx && t.y === cy && t.strength > 0);
}

/** Fade all trails by `amount` (e.g. 0.1 per step). */
export function fadeTrails(trails: Trail[], amount: number): Trail[] {
  return trails.map(t => ({ ...t, strength: Math.max(0, t.strength - amount) })).filter(t => t.strength > 0);
}

/** Merge multiple beams into one sweeping beam (average position, summed direction). */
export function mergeBeams(beams: Beam[]): Beam | null {
  if (beams.length === 0) return null;
  if (beams.length === 1) return { ...beams[0] };
  let x = 0, y = 0, dx = 0, dy = 0;
  for (const b of beams) { x += b.x; y += b.y; dx += b.dx; dy += b.dy; }
  x /= beams.length; y /= beams.length;
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) return null;
  return { x, y, dx: dx / len, dy: dy / len, color: beams[0].color };
}

/** Rewind: freeze and undo the beam path once per floor. */
export interface RewindSnapshot {
  sim: SimResult;
  targets: Target[]; // alive flags before the fire
  score: number;
  combo: number;
  lastHitColor: BeamColor | null;
  crystals: number;
  bossCleared: boolean;
}

export interface RewindState {
  uses: number; // remaining uses
  history: RewindSnapshot[];
}

export function createRewind(uses: number): RewindState {
  return { uses: Math.max(0, uses), history: [] };
}

export function pushRewind(r: RewindState, snapshot: RewindSnapshot): RewindState {
  return { ...r, history: [...r.history, snapshot] };
}

/** Use a rewind: pop the last recorded snapshot and return it. Returns null if no uses. */
export function rewind(r: RewindState): { state: RewindState; snapshot: RewindSnapshot | null } {
  if (r.uses <= 0 || r.history.length === 0) return { state: r, snapshot: null };
  const history = [...r.history];
  const snapshot = history.pop()!;
  return { state: { uses: r.uses - 1, history }, snapshot };
}

// ---------- Boss floors ----------

export interface Boss {
  cx: number; // center in cell coords (float)
  cy: number;
  radius: number; // in cells
  weakX: number; // weak-point cell coords
  weakY: number;
  arcs: number; // number of rotating dark arcs
  arcSpeed: number; // radians per second
}

/** Deterministic boss for a boss floor. */
export function generateBoss(seed: number, floorNumber: number): Boss {
  const rng = mulberry32((seed * 7919 + floorNumber * 104729) >>> 0);
  const width = 12, height = 9;
  const cx = width - 2.5;
  const cy = 1.5 + rng() * (height - 3);
  const radius = 1.7;
  const dirs = [0, 45, 90, 135, 180, 225, 270, 315];
  const angle = pick(rng, dirs) * DEG;
  const weakX = Math.round(cx + Math.cos(angle) * radius);
  const weakY = Math.round(cy + Math.sin(angle) * radius);
  return {
    cx, cy, radius,
    weakX: Math.max(0, Math.min(width - 1, weakX)),
    weakY: Math.max(0, Math.min(height - 1, weakY)),
    arcs: 3 + Math.floor(rng() * 3),
    arcSpeed: 0.6 + rng() * 0.8,
  };
}

/** True if a point (cell coords) is inside the boss weak-point cell. */
export function bossHit(boss: Boss, x: number, y: number): boolean {
  return Math.floor(x) === boss.weakX && Math.floor(y) === boss.weakY;
}

/** True if any beam segment passes through the boss weak-point cell. */
export function bossBeamHit(boss: Boss, sim: SimResult): boolean {
  for (const seg of sim.segments) {
    // sample along the segment
    const len = Math.hypot(seg.x2 - seg.x1, seg.y2 - seg.y1);
    const steps = Math.max(1, Math.ceil(len / 0.1));
    for (let i = 0; i <= steps; i++) {
      const x = seg.x1 + (seg.x2 - seg.x1) * (i / steps);
      const y = seg.y1 + (seg.y2 - seg.y1) * (i / steps);
      if (bossHit(boss, x, y)) return true;
    }
  }
  return false;
}

// ---------- Energy regeneration ------

/** Regenerate energy over time (rate per second), capped at 1. */
export function regenEnergy(energy: number, dtMs: number, ratePerSec = 0.12): number {
  if (dtMs <= 0) return Math.min(1, energy);
  return Math.min(1, energy + (dtMs / 1000) * ratePerSec);
}

/** Bonus energy granted when a crystal is hit. */
export function energyOnHit(energy: number, amount = 0.06): number {
  return Math.min(1, energy + amount);
}
