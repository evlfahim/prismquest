// i18n strings for the browser shell (EN / 中文).
export type Lang = 'en' | 'zh';

export interface Strings {
  hint: string;
  paused: string;
  muted: string;
  unmuted: string;
  boss: string;
  draftTitle: string;
  pick: string;
  cleared: string;
  best: string;
  crystals: string;
  floor: string;
  score: string;
  combo: string;
  pauseBtn: string;
  muteBtn: string;
  langBtn: string;
  energyEmpty: string;
}

export const STRINGS: Record<Lang, Strings> = {
  en: {
    hint: 'Aim · Click/Space fire · Q/E color · 1/2/3 pick · SHIFT burst · F merge · R rewind · P pause · M mute · L lang',
    paused: 'PAUSED',
    muted: '🔇',
    unmuted: '🔊',
    boss: 'BOSS',
    draftTitle: 'Choose an upgrade',
    pick: 'Press 1/2/3 or click',
    cleared: 'Floor cleared!',
    best: 'Best',
    crystals: 'crystals',
    floor: 'Floor',
    score: 'Score',
    combo: 'Combo',
    pauseBtn: 'Pause',
    muteBtn: 'Mute',
    langBtn: '中文',
    energyEmpty: 'Not enough energy — waiting…',
  },
  zh: {
    hint: '瞄准 · 点击/空格发射 · Q/E 颜色 · 1/2/3 选择 · SHIFT 爆发 · F 合并 · R 回溯 · P 暂停 · M 静音 · L 语言',
    paused: '暂停',
    muted: '🔇',
    unmuted: '🔊',
    boss: 'BOSS',
    draftTitle: '选择强化',
    pick: '按 1/2/3 或点击',
    cleared: '通关！',
    best: '最佳',
    crystals: '水晶',
    floor: '第',
    score: '得分',
    combo: '连击',
    pauseBtn: '暂停',
    muteBtn: '静音',
    langBtn: 'EN',
    energyEmpty: '能量不足 — 等待恢复…',
  },
};

export function t(lang: Lang, key: keyof Strings): string {
  return STRINGS[lang][key];
}
