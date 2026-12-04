import { describe, it, expect } from 'vitest';
import {
  emptySave, loadSave, saveSave, recordRun, startRun, ACHIEVEMENTS, SAVE_KEY,
  type PersistedData,
} from './persistence';

function memStorage() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, _m: m };
}

describe('persistence', () => {
  it('loads empty save when nothing stored', () => {
    expect(loadSave(memStorage())).toEqual(emptySave());
  });

  it('round-trips through storage', () => {
    const s = memStorage();
    const data: PersistedData = { bestFloor: 5, totalCrystals: 42, longestCombo: 7, runs: 3, achievements: ['first-clear'] };
    saveSave(s, data);
    expect(loadSave(s)).toEqual(data);
  });

  it('survives corrupt JSON', () => {
    const s = memStorage();
    s.setItem(SAVE_KEY, 'not json{');
    expect(loadSave(s)).toEqual(emptySave());
  });

  it('recordRun updates best floor, crystals, combo and unlocks achievements', () => {
    const { data, newAchievements } = recordRun(emptySave(), { floor: 6, crystals: 30, longestCombo: 6 });
    expect(data.bestFloor).toBe(6);
    expect(data.totalCrystals).toBe(30);
    expect(data.longestCombo).toBe(6);
    expect(data.runs).toBe(0);
    expect(startRun(data).runs).toBe(1);
    expect(newAchievements).toContain('first-clear');
    expect(newAchievements).toContain('floor-6');
    expect(newAchievements).toContain('crystals-25');
    expect(newAchievements).toContain('combo-5');
  });

  it('does not re-unlock achievements', () => {
    const first = recordRun(emptySave(), { floor: 6, crystals: 30, longestCombo: 6 });
    const second = recordRun(first.data, { floor: 6, crystals: 5, longestCombo: 6 });
    expect(second.newAchievements).toEqual([]);
    expect(second.data.totalCrystals).toBe(35);
  });

  it('keeps best values across runs', () => {
    const a = recordRun(emptySave(), { floor: 8, crystals: 10, longestCombo: 12 });
    const b = recordRun(a.data, { floor: 3, crystals: 5, longestCombo: 2 });
    expect(b.data.bestFloor).toBe(8);
    expect(b.data.longestCombo).toBe(12);
    expect(b.data.totalCrystals).toBe(15);
  });

  it('all achievement tests are pure functions', () => {
    for (const a of ACHIEVEMENTS) expect(typeof a.test(emptySave())).toBe('boolean');
  });
});
