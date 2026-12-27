import { expect, it } from 'vite-plus/test';
import { Injector } from '@joist/di';
import { EngineFactory } from './engine/factory';
import { universe } from './engine/universe';
import { gameToJSX } from './game.element';
import { useTranslations } from './i18n';
import { givenNames } from './planet.names';

const empireOf = (planets: string[]) => universe.birth(universe.genesis('E', planets, 7));
function pageOf(empire: ReturnType<typeof empireOf>) {
  const page = document.createElement('div');
  page.innerHTML = `${gameToJSX(useTranslations('en'), empire)}`;
  return page;
}
const headings = (page: Element) =>
  [...page.querySelectorAll('[data-link-target=planet] h2')].map((h2) => h2.textContent);

it('a planet has the name the player gave it wherever it is named, the others the one they are given', () => {
  const empire = empireOf(['P', 'Q']);
  empire.command('Q', { type: 'rename', payload: { name: 'Alpha <b>' } }, 7);
  const page = pageOf(empire);
  const [given] = givenNames(empire.entities);

  expect(headings(page)).toEqual([given, 'Alpha <b>']);
  const row = [...page.querySelectorAll('.planet-names button')];
  expect(row.map(({ textContent }) => textContent)).toEqual([given, 'Alpha <b>']);
  const columns = [...page.querySelectorAll('.planet-column')];
  expect(columns.map((column) => column.getAttribute('aria-label'))).toEqual([given, 'Alpha <b>']);
});

it('keeps its name in a save that is opened again', () => {
  const empire = empireOf(['P']);
  empire.command('P', { type: 'rename', payload: { name: 'Alpha' } }, 7);
  const saved = JSON.parse(JSON.stringify(empire));
  const opened = new Injector().inject(EngineFactory).createEmpire(saved);

  expect(headings(pageOf(opened))).toEqual(['Alpha']);
  expect(JSON.stringify(opened)).toBe(JSON.stringify(empire));
});
