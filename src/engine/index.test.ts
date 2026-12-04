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

import { generateFloor, mulberry32, FLOOR_RULES } from './index';

describe('floor generator', () => {
  it('is deterministic for a fixed seed', () => {
    const a = generateFloor(42, 3);
    const b = generateFloor(42, 3);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  it('differs across seeds', () => {
    const a = generateFloor(1, 3);
    const b = generateFloor(2, 3);
    expect(JSON.stringify(a.floor)).not.toBe(JSON.stringify(b.floor));
  });

  it('differs across floor numbers', () => {
    const a = generateFloor(7, 1);
    const b = generateFloor(7, 2);
    expect(JSON.stringify(a.floor)).not.toBe(JSON.stringify(b.floor));
  });

  it('has no overlapping prisms/targets/source', () => {
    const g = generateFloor(99, 5);
    const cells = new Set<string>();
    cells.add(`${g.floor.source.x},${g.floor.source.y}`);
    for (const p of g.floor.prisms) {
      const k = `${p.x},${p.y}`;
      expect(cells.has(k)).toBe(false);
      cells.add(k);
    }
    for (const t of g.floor.targets) {
      const k = `${t.x},${t.y}`;
      expect(cells.has(k)).toBe(false);
      cells.add(k);
    }
  });

  it('has no rules before floor 6, rules from floor 6', () => {
    expect(generateFloor(5, 5).rules.length).toBe(0);
    expect(generateFloor(5, 6).rules.length).toBeGreaterThanOrEqual(1);
    expect(generateFloor(5, 10).rules.length).toBeGreaterThanOrEqual(1);
  });

  it('mulberry32 is deterministic', () => {
    const r1 = mulberry32(123); const r2 = mulberry32(123);
    for (let i = 0; i < 10; i++) expect(r1()).toBe(r2());
  });

  it('rule ids are valid', () => {
    const g = generateFloor(11, 8);
    for (const r of g.rules) expect(FLOOR_RULES[r.id]).toBeDefined();
  });
});

import { createRunStats, draftUpgrades, applyUpgrade, isBossFloor, advanceFloor, recordCombo, UPGRADE_POOL } from './index';

describe('roguelike loop', () => {
  it('draft is deterministic and distinct', () => {
    const a = draftUpgrades(7, 2, 3);
    const b = draftUpgrades(7, 2, 3);
    expect(a.map(c => c.id)).toEqual(b.map(c => c.id));
    expect(new Set(a.map(c => c.id)).size).toBe(a.length);
    expect(a.length).toBe(3);
  });

  it('applyUpgrade mutates stats and records upgrade id', () => {
    const s = createRunStats(1);
    const card = UPGRADE_POOL.find(c => c.id === 'beam-width')!;
    const s2 = applyUpgrade(s, card);
    expect(s2.beamWidth).toBe(s.beamWidth + 1);
    expect(s2.upgrades).toContain('beam-width');
  });

  it('boss floor triggers every 3rd floor', () => {
    expect(isBossFloor(1)).toBe(false);
    expect(isBossFloor(3)).toBe(true);
    expect(isBossFloor(6)).toBe(true);
    expect(isBossFloor(5)).toBe(false);
  });

  it('advanceFloor increments floor and resets combo', () => {
    const s = { ...createRunStats(1), combo: 5 };
    const s2 = advanceFloor(s);
    expect(s2.floor).toBe(2);
    expect(s2.combo).toBe(0);
  });

  it('recordCombo tracks longest combo', () => {
    const s = createRunStats(1);
    const s2 = recordCombo(s, 4);
    const s3 = recordCombo(s2, 2);
    expect(s3.longestCombo).toBe(4);
  });
});
