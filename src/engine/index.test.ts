import { describe, it, expect } from 'vitest';
import {
  createGame, simulateBeam, applySim, scoreForHit, nextCombo, rotateDir,
  type Floor,
} from './index';

const baseFloor = (): Floor => ({
  width: 10, height: 10,
  source: { x: 0, y: 5 },
  prisms: [],
  targets: [],
});

describe('rotateDir', () => {
  it('rotates 90°', () => {
    const r = rotateDir(1, 0, 90);
    expect(r.dx).toBeCloseTo(0, 5);
    expect(r.dy).toBeCloseTo(1, 5);
  });
});

describe('refraction', () => {
  it('bend-right rotates beam by +45°', () => {
    const f = baseFloor();
    f.prisms = [{ x: 4, y: 5, type: 'bend-right' }];
    const r = simulateBeam(f, 0);
    // last segment direction should be ~45°
    const last = r.segments[r.segments.length - 1];
    const ang = Math.atan2(last.y2 - last.y1, last.x2 - last.x1);
    expect(ang).toBeCloseTo(Math.PI / 4, 1);
  });

  it('bend-left rotates beam by -45°', () => {
    const f = baseFloor();
    f.prisms = [{ x: 4, y: 5, type: 'bend-left' }];
    const r = simulateBeam(f, 0);
    const last = r.segments[r.segments.length - 1];
    const ang = Math.atan2(last.y2 - last.y1, last.x2 - last.x1);
    expect(ang).toBeCloseTo(-Math.PI / 4, 1);
  });

  it('rotate prism turns beam by fixed angle', () => {
    const f = baseFloor();
    f.prisms = [{ x: 4, y: 5, type: 'rotate', angle: 90 }];
    const r = simulateBeam(f, 0);
    const last = r.segments[r.segments.length - 1];
    const ang = Math.atan2(last.y2 - last.y1, last.x2 - last.x1);
    expect(ang).toBeCloseTo(Math.PI / 2, 1);
  });

  it('split prism produces two beams', () => {
    const f = baseFloor();
    f.prisms = [{ x: 4, y: 5, type: 'split' }];
    f.targets = [
      { x: 9, y: 5, color: 'red', alive: true },
      { x: 8, y: 9, color: 'red', alive: true },
    ];
    const r = simulateBeam(f, 0);
    expect(r.hits.length).toBeGreaterThanOrEqual(1);
  });
});

describe('scoring & combo', () => {
  it('color match doubles base score', () => {
    expect(scoreForHit(true, 1)).toBe(200);
    expect(scoreForHit(false, 1)).toBe(100);
  });

  it('combo increases score', () => {
    expect(scoreForHit(false, 3)).toBe(Math.round(100 * 1.5));
  });

  it('nextCombo increments on same color, resets otherwise', () => {
    expect(nextCombo('red', 'red', 2)).toBe(3);
    expect(nextCombo('red', 'blue', 2)).toBe(1);
    expect(nextCombo(null, 'red', 0)).toBe(1);
  });

  it('applySim accumulates score and crystals', () => {
    const f = baseFloor();
    f.targets = [{ x: 5, y: 5, color: 'red', alive: true }];
    const g = createGame(1);
    const r = simulateBeam(f, 0, { beamColor: 'red' } as any);
    const g2 = applySim(g, r, f);
    expect(g2.crystals).toBe(1);
    expect(g2.score).toBeGreaterThan(0);
    expect(g2.combo).toBe(1);
  });
});
