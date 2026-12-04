import { describe, it, expect } from 'vitest';
import { STRINGS, t } from './i18n';

describe('i18n', () => {
  it('has identical keys in both languages', () => {
    expect(Object.keys(STRINGS.en).sort()).toEqual(Object.keys(STRINGS.zh).sort());
  });
  it('t() returns the requested language', () => {
    expect(t('en', 'paused')).toBe('PAUSED');
    expect(t('zh', 'paused')).toBe('暂停');
  });
  it('no empty strings', () => {
    for (const lang of ['en', 'zh'] as const) {
      for (const v of Object.values(STRINGS[lang])) expect(v.length).toBeGreaterThan(0);
    }
  });
});
