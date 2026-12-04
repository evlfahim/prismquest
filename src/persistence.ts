// localStorage persistence — thin browser shell over the pure engine.
// Storage is injected so the module is testable without a DOM.

export interface PersistedData {
  bestFloor: number;
  totalCrystals: number;
  longestCombo: number;
  runs: number;
  achievements: string[];
}

export const SAVE_KEY = 'prismquest.save.v1';

export const ACHIEVEMENTS: { id: string; name: string; nameZh: string; description: string; descriptionZh: string; test: (d: PersistedData) => boolean }[] = [
  { id: 'first-clear', name: 'First Light', nameZh: '初光', description: 'Clear floor 1.', descriptionZh: '通关第 1 层。', test: d => d.bestFloor >= 2 },
  { id: 'boss-slayer', name: 'Boss Slayer', nameZh: 'Boss 猎手', description: 'Clear floor 3.', descriptionZh: '通关第 3 层。', test: d => d.bestFloor >= 4 },
  { id: 'floor-6', name: 'Deep Beam', nameZh: '深层光束', description: 'Reach floor 6.', descriptionZh: '抵达第 6 层。', test: d => d.bestFloor >= 6 },
  { id: 'floor-10', name: 'Prism Master', nameZh: '棱镜大师', description: 'Reach floor 10.', descriptionZh: '抵达第 10 层。', test: d => d.bestFloor >= 10 },
  { id: 'combo-5', name: 'Resonance', nameZh: '共鸣', description: 'Combo of 5.', descriptionZh: '连击达到 5。', test: d => d.longestCombo >= 5 },
  { id: 'combo-10', name: 'Harmonic', nameZh: '和声', description: 'Combo of 10.', descriptionZh: '连击达到 10。', test: d => d.longestCombo >= 10 },
  { id: 'crystals-25', name: 'Crystal Collector', nameZh: '水晶收集者', description: 'Break 25 crystals.', descriptionZh: '击碎 25 颗水晶。', test: d => d.totalCrystals >= 25 },
];

export function emptySave(): PersistedData {
  return { bestFloor: 1, totalCrystals: 0, longestCombo: 0, runs: 0, achievements: [] };
}

export function loadSave(storage: Pick<Storage, 'getItem'> | null): PersistedData {
  if (!storage) return emptySave();
  try {
    const raw = storage.getItem(SAVE_KEY);
    if (!raw) return emptySave();
    const parsed = JSON.parse(raw) as Partial<PersistedData>;
    return {
      bestFloor: Math.max(1, Math.floor(parsed.bestFloor ?? 1)),
      totalCrystals: Math.max(0, Math.floor(parsed.totalCrystals ?? 0)),
      longestCombo: Math.max(0, Math.floor(parsed.longestCombo ?? 0)),
      runs: Math.max(0, Math.floor(parsed.runs ?? 0)),
      achievements: Array.isArray(parsed.achievements) ? parsed.achievements.filter(a => typeof a === 'string') : [],
    };
  } catch {
    return emptySave();
  }
}

export function saveSave(storage: Pick<Storage, 'setItem'> | null, data: PersistedData): void {
  if (!storage) return;
  try { storage.setItem(SAVE_KEY, JSON.stringify(data)); } catch { /* quota / private mode */ }
}

/** Start a new run: increment the lifetime run counter. */
export function startRun(data: PersistedData): PersistedData {
  return { ...data, runs: data.runs + 1 };
}

/**
 * Merge a run snapshot into the persistent record.
 * `run.crystals` is the total crystals broken this run (added to the lifetime total).
 * Returns the updated record and ids of newly unlocked achievements.
 */
export function recordRun(data: PersistedData, run: { floor: number; crystals: number; longestCombo: number }): { data: PersistedData; newAchievements: string[] } {
  const next: PersistedData = {
    bestFloor: Math.max(data.bestFloor, run.floor),
    totalCrystals: data.totalCrystals + Math.max(0, run.crystals),
    longestCombo: Math.max(data.longestCombo, run.longestCombo),
    runs: data.runs,
    achievements: [...data.achievements],
  };
  const newAchievements: string[] = [];
  for (const a of ACHIEVEMENTS) {
    if (!next.achievements.includes(a.id) && a.test(next)) {
      next.achievements.push(a.id);
      newAchievements.push(a.id);
    }
  }
  return { data: next, newAchievements };
}
