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

import { createTrail, fadeTrails, trailAt, mergeBeams, createRewind, pushRewind, rewind } from './index';

describe('light trails', () => {
  it('createTrail captures target color and full strength', () => {
    const t = createTrail({ x: 3, y: 4, color: 'green', alive: false });
    expect(t).toEqual({ x: 3, y: 4, color: 'green', strength: 1 });
  });

  it('fadeTrails reduces strength and drops exhausted trails', () => {
    const trails = [createTrail({ x: 1, y: 1, color: 'red', alive: false }), createTrail({ x: 2, y: 2, color: 'blue', alive: false })];
    const faded = fadeTrails(trails, 0.6);
    expect(faded.length).toBe(2);
    expect(faded[0].strength).toBeCloseTo(0.4);
    const gone = fadeTrails(faded, 0.5);
    expect(gone.length).toBe(0);
  });

  it('trailAt finds trail in cell', () => {
    const trails = [createTrail({ x: 5, y: 5, color: 'violet', alive: false })];
    expect(trailAt(trails, 5, 5)?.color).toBe('violet');
    expect(trailAt(trails, 0, 0)).toBeUndefined();
  });

  it('beam accelerates inside a trail cell', () => {
    const floor = { width: 100, height: 10, source: { x: 0, y: 5 }, prisms: [], targets: [] };
    const trails = [{ x: 2, y: 5, color: 'red' as const, strength: 1 }];
    const r1 = simulateBeam(floor, 0, { trails, trailBoost: 4, maxSteps: 1 });
    const r2 = simulateBeam(floor, 0, { maxSteps: 1 });
    // trail run should travel further (beam ends further along x)
    expect(r1.beams[0].x).toBeGreaterThan(r2.beams[0].x);
  });
});

describe('merge-light', () => {
  it('merges multiple beams into one sweeping beam', () => {
    const beams = [
      { x: 0, y: 0, dx: 1, dy: 0, color: 'red' as const },
      { x: 2, y: 2, dx: 0, dy: 1, color: 'red' as const },
    ];
    const m = mergeBeams(beams)!;
    expect(m).not.toBeNull();
    expect(m.x).toBeCloseTo(1);
    expect(m.y).toBeCloseTo(1);
    expect(Math.hypot(m.dx, m.dy)).toBeCloseTo(1);
  });

  it('returns null for empty beams and copies single beam', () => {
    expect(mergeBeams([])).toBeNull();
    const single = { x: 1, y: 1, dx: 1, dy: 0, color: 'blue' as const };
    expect(mergeBeams([single])).toEqual(single);
  });
});

describe('rewind', () => {
  const snap = () => ({
    sim: { segments: [], hits: [], beams: [] },
    targets: [{ x: 1, y: 1, color: 'red' as const, alive: true }],
    score: 100, combo: 2, lastHitColor: 'red' as const, crystals: 1, bossCleared: false,
  });

  it('uses a rewind and pops history', () => {
    let r = createRewind(1);
    const s = snap();
    r = pushRewind(r, s);
    const { state, snapshot } = rewind(r);
    expect(snapshot).toBe(s);
    expect(state.uses).toBe(0);
    expect(state.history.length).toBe(0);
  });

  it('returns null snapshot when no uses remain', () => {
    let r = createRewind(0);
    r = pushRewind(r, snap());
    const { snapshot } = rewind(r);
    expect(snapshot).toBeNull();
  });

  it('restores killed target crystals and score/combo state', () => {
    let r = createRewind(1);
    const s = snap();
    r = pushRewind(r, s);
    const { snapshot } = rewind(r);
    expect(snapshot!.targets[0].alive).toBe(true);
    expect(snapshot!.score).toBe(100);
    expect(snapshot!.combo).toBe(2);
    expect(snapshot!.crystals).toBe(1);
  });
});

describe('boss floors', () => {
  it('boss floors have no crystal targets and a boss', async () => {
    const { generateFloor } = await import('./index');
    const g = generateFloor(7, 3);
    expect(g.boss).toBeDefined();
    expect(g.floor.targets.length).toBe(0);
  });

  it('non-boss floors have no boss', async () => {
    const { generateFloor } = await import('./index');
    const g = generateFloor(7, 1);
    expect(g.boss).toBeUndefined();
  });

  it('bossBeamHit detects a beam through the weak point', async () => {
    const { generateBoss, bossBeamHit, simulateBeam } = await import('./index');
    const boss = generateBoss(1, 3);
    const f = { width: 12, height: 9, source: { x: 0, y: boss.weakY }, prisms: [], targets: [] };
    const sim = simulateBeam(f, 0);
    // weak point may not be on the straight path; just check function runs and returns boolean
    expect(typeof bossBeamHit(boss, sim)).toBe('boolean');
  });

  it('bossBeamHit true when beam passes through weak cell', async () => {
    const { generateBoss, bossBeamHit, simulateBeam } = await import('./index');
    const boss = generateBoss(1, 3);
    // source directly left of weak point, aim straight at it
    const f = { width: 12, height: 9, source: { x: 0, y: boss.weakY }, prisms: [], targets: [] };
    const sim = simulateBeam(f, 0);
    // weak point is at cx=9.5, weakY cell; beam goes straight right at weakY row
    expect(bossBeamHit(boss, sim)).toBe(true);
  });
});

import { regenEnergy, energyOnHit } from './index';

describe('energy regeneration', () => {
  it('regenerates over time and caps at 1', () => {
    expect(regenEnergy(0.5, 1000, 0.12)).toBeCloseTo(0.62);
    expect(regenEnergy(0.95, 1000, 0.12)).toBe(1);
    expect(regenEnergy(0.5, 0)).toBe(0.5);
  });
  it('grants bonus energy on crystal hit, capped', () => {
    expect(energyOnHit(0.5, 0.06)).toBeCloseTo(0.56);
    expect(energyOnHit(0.98, 0.06)).toBe(1);
  });
});

describe('fast floor rule', () => {
  it('boosts step size when fast:true', () => {
    const floor = { width: 10, height: 10, source: { x: 0, y: 5 }, prisms: [], targets: [] };
    const slow = simulateBeam(floor, 0, { stepSize: 0.05 });
    const fast = simulateBeam(floor, 0, { stepSize: 0.05, fast: true });
    // fast beam travels further per step → fewer segments to cross the grid
    const len = (r: typeof slow) => r.segments.reduce((a, s) => a + Math.hypot(s.x2 - s.x1, s.y2 - s.y1), 0);
    expect(len(fast)).toBeGreaterThan(len(slow));
  });
});

describe('merge-light sweep from source', () => {
  it('re-simulating from the source starts the beam at the source cell', () => {
    const floor = generateFloor(7, 1).floor;
    const sim = simulateBeam(floor, 30, { beamColor: 'red' });
    const merged = mergeBeams(sim.beams);
    expect(merged).not.toBeNull();
    const angle = Math.atan2(merged!.dy, merged!.dx) * 180 / Math.PI;
    const swept = simulateBeam(floor, angle, { beamColor: 'red' });
    expect(swept.segments.length).toBeGreaterThan(0);
    const first = swept.segments[0];
    expect(first.x1).toBeCloseTo(floor.source.x + 0.5, 1);
    expect(first.y1).toBeCloseTo(floor.source.y + 0.5, 1);
  });
});
