import { describe, expect, it } from 'vitest';
import type { ProductionTable } from './engine';
import { EnergyTypes, ResourceTypes } from './engine/resources';
import { useTranslations } from './i18n';
import { stockToJSX } from './resources.element';

const table = (metal: number, max = Infinity, energy = 0): ProductionTable => [
  [EnergyTypes.Electricity, energy, 20],
  [ResourceTypes.Metallic, 30, metal, max, 0],
];

function shown(lang: 'en' | 'de', rows: ProductionTable) {
  const page = document.createElement('div');
  page.innerHTML = String(stockToJSX(useTranslations(lang), rows));
  return page;
}
const text = (page: Element, of: string) => page.querySelector(of)!.textContent;

describe('the stock', () => {
  it('shows every amount in full, grouped as the language groups it', () => {
    expect(text(shown('en', table(1284000)), '.resource-amount')).toBe('1,284,000');
    expect(text(shown('de', table(1284000)), '.resource-amount')).toBe('1.284.000');
    expect(text(shown('de', table(2e9)), '.resource-amount')).toBe('2.000.000.000');
    expect(text(shown('en', table(0)), '.resource-amount')).toBe('0');
  });

  it('gives energy a sign, except when it is even', () => {
    const balance = (energy: number) =>
      text(shown('en', table(0, Infinity, energy)), '.energy-balance');
    expect([balance(56), balance(0), balance(-20)]).toEqual(['+56', '0', '-20']);
  });

  it('stands behind each amount with its rate, and behind energy with its use', () => {
    const page = shown('de', table(10, Infinity, -5));
    expect(text(page, '#stock-metallic')).toBe('+30 je Tick');
    expect(text(page, '#stock-energy')).toBe('25 von 20 verbraucht');
  });

  it('puts energy last, whatever the order of the table', () => {
    const names = [...shown('en', table(1)).querySelectorAll('.stock')].map((b) => b.textContent);
    expect(names.map((name) => name.replace(/[\d,+-]+$/, ''))).toEqual(['Metal', 'Energy']);
  });

  it('says that a store is full in words, at its limit and only there', () => {
    const says = (metal: number, max?: number) =>
      shown('en', table(metal, max)).querySelector('.stock')!.textContent.includes('Store full');
    expect([says(5000, 5000), says(4999, 5000), says(2e9)]).toEqual([true, false, false]);
  });
});
