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
  const step = opts.stepSize ?? 0.05;

  const segments: Segment[] = [];
  const hits: BeamHit[] = [];
  const hitSet = new Set<number>();
  let combo = opts.combo ?? 0;
  let lastColor = opts.lastHitColor ?? null;

  const a = angleDeg * DEG;
  let beams: Beam[] = [{ x: floor.source.x + 0.5, y: floor.source.y + 0.5, dx: Math.cos(a), dy: Math.sin(a), color: 'red' }];
  // color is set by caller via opts? keep simple: beams carry color from source; default red.
  // Caller can pass beamColor via opts extension below.
  const beamColor = (opts as { beamColor?: BeamColor }).beamColor ?? 'red';
  beams.forEach(b => (b.color = beamColor));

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
        const nx = px + dx * step, ny = py + dy * step;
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
