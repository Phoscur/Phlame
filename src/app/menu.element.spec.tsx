import { describe, expect, it } from 'vitest';
import { phormulae } from './engine/phelopments';
import { useTranslations } from './i18n';
import { Menu } from './menu.element';

describe('the foot of the side menu', () => {
  it.each([
    ['en', 'Building speed', 'Research speed'],
    ['de', 'Bautempo', 'Forschungstempo'],
  ] as const)('says how fast the rules go beside the original (%s)', (lang, building, research) => {
    const page = document.createElement('div');
    page.innerHTML = String(<div>{Menu({ t: useTranslations(lang), language: lang })}</div>);
    const [builds, researches] = [
      phormulae.buildTimeDivisor / (2500 / 60),
      phormulae.researchTime.divisor / (1000 / 60),
    ].map((times) => `×${Math.round(times * 100) / 100}`);
    const rows = [...page.querySelectorAll('.menu-pace > div')].map((row) => row.textContent);
    expect(rows).toEqual([`${building}${builds}`, `${research}${researches}`]);
  });
});
