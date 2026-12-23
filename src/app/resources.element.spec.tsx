import { describe, expect, it } from 'vitest';
import { useTranslations } from './i18n';
import { resourceMetallicToJSX } from './resources.element';

const shown = (lang: 'en' | 'de', amount: number, rate: number) =>
  /resource-amount font-mono">([^<]*)</.exec(
    String(resourceMetallicToJSX({ t: useTranslations(lang), amount, rate })),
  )?.[1];

describe('resource amounts', () => {
  it('are whole numbers below a million, grouped as the language groups them', () => {
    expect([shown('en', 10000, 30), shown('de', 10000, 30)]).toEqual(['10,000', '10.000']);
    expect([shown('en', 999999, 0), shown('de', 999999, 0)]).toEqual(['999,999', '999.999']);
    expect([shown('en', 4321, 20), shown('de', 4321, 20)]).toEqual(['4,321', '4.321']);
    expect(shown('en', 0, 0)).toBe('0');
  });

  it('are shortened from a million on, with the decimal sign of the language', () => {
    expect([shown('en', 1234567, 30), shown('de', 1234567, 30)]).toEqual(['1.23456M', '1,23456M']);
    expect([shown('en', 2e9, 0), shown('de', 2e9, 0)]).toEqual(['2.0G', '2,0G']);
  });
});
