import { describe, expect, it } from 'vitest';
import { index, useTranslations } from './i18n';

describe('i18n saves', () => {
  it('has every text about saves in both languages', () => {
    const saves = (lang: keyof typeof index) =>
      Object.keys(index[lang])
        .filter((key) => key.startsWith('save.'))
        .sort();
    expect(saves('en').length).toBeGreaterThan(0);
    expect(saves('de')).toEqual(saves('en'));
  });

  it('names both saves an import is about', () => {
    const en = useTranslations('en');
    const de = useTranslations('de');
    expect(en('save.summary', 'E-A', 1, 7)).toBe('E-A (1 order, tick 7)');
    expect(de('save.summary', 'E-A', 2, 7)).toBe('E-A (2 Befehle, Tick 7)');
    for (const t of [en, de]) {
      expect(t('save.import.description', 'E-OLD', 'E-NEW')).toMatch(/E-OLD.*E-NEW/);
    }
  });

  it('says how far a refused save is ahead of the clock', () => {
    expect(useTranslations('en')('save.import.refused.ahead', 1)).toContain('1 tick ahead');
    expect(useTranslations('de')('save.import.refused.ahead', 3)).toContain('3 Ticks voraus');
  });

  it('blames no server for a lost session: the static game has none', () => {
    for (const lang of ['en', 'de'] as const) {
      expect(useTranslations(lang)('session.lost.hint')).not.toMatch(/server/i);
    }
  });
});

describe('i18n queue countdown', () => {
  it('translates remaining ticks in English', () => {
    const t = useTranslations('en');
    expect(t('building.queue.remaining', 1)).toBe('in 1 tick');
    expect(t('building.queue.remaining', 5)).toBe('in 5 ticks');
    expect(t('building.queue.completing')).toBe('completing');
    expect(t('building.queue.waiting')).toBe('waiting for resources');
  });

  it('translates remaining ticks in German', () => {
    const t = useTranslations('de');
    expect(t('building.queue.remaining', 1)).toBe('in 1 Tick');
    expect(t('building.queue.remaining', 5)).toBe('in 5 Ticks');
    expect(t('building.queue.completing')).toBe('wird fertig');
    expect(t('building.queue.waiting')).toBe('wartet auf Rohstoffe');
  });
});
