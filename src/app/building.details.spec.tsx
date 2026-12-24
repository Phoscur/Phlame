import { ActionTypes, Empire, ResourceCollection, Stock, Universe } from '@phlame/engine';
import { describe, expect, it } from 'vitest';
import type { PhlameEntity } from './engine';
import {
  defaultPhelopments,
  phelopments,
  phormulae,
  type PhelopmentIdentifier,
} from './engine/phelopments';
import {
  CrystallineResource,
  LiquidResource,
  MetallicResource,
  type ResourceIdentifier,
} from './engine/resources';
import { gameToJSX } from './game.element';
import { useTranslations } from './i18n';
import { planetToJSX } from './planet.element';

const born = 7;

function universeWith(amount: number, built = defaultPhelopments) {
  const stock = new Stock<ResourceIdentifier>(
    ResourceCollection.fromArray<ResourceIdentifier>([
      new MetallicResource(amount),
      new CrystallineResource(amount),
      new LiquidResource(amount),
    ]),
  );
  return new Universe<ResourceIdentifier, PhelopmentIdentifier>(phormulae, {
    stock,
    phelopments: built,
  });
}

function planetWith(amount: number, built = defaultPhelopments) {
  const universe = universeWith(amount, built);
  return universe.birth(universe.genesis('E-details', ['P-details'], born)).entities[0];
}

function order(planet: PhlameEntity, phelopmentID: PhelopmentIdentifier, times = 1) {
  const empire = new Empire<ResourceIdentifier, PhelopmentIdentifier>('E-details', [planet]);
  for (let i = 0; i < times; i++) {
    const id = `${phelopmentID}-${planet.upcoming.length}`;
    empire.enqueue(ActionTypes.UPDATE, { id, phelopmentID, grade: 'up' }, [planet], born);
  }
  return planet;
}

function details(planet: PhlameEntity, opened?: PhelopmentIdentifier, lang: 'en' | 'de' = 'en') {
  const page = document.createElement('div');
  page.innerHTML = String(planetToJSX(useTranslations(lang), planet, { opened }));
  return page.querySelector('dialog')!;
}

const text = (element: Element, selector: string) =>
  element.querySelector(selector)?.textContent?.replace(/\s+/g, ' ').trim();
const cells = (element: Element) =>
  [...element.querySelectorAll('.building-rates tr')].map((row) =>
    [...row.children].map((cell) => cell.textContent),
  );

describe('the details of a building', () => {
  it('stand empty until one is selected', () => {
    const dialog = details(planetWith(10_000));
    expect(dialog.querySelectorAll('button')).toHaveLength(1);
    expect(dialog.querySelector('h2')).toBeNull();
  });

  it('say what the building gives and takes now and at the level the button orders', () => {
    const planet = order(planetWith(10_000), 'mine-metallic');
    const dialog = details(planet, 'mine-metallic');
    expect(text(dialog, 'h2')).toBe('Metal Mine');
    expect(text(dialog, '.building-details-level')).toBe('Level 1 → 2');
    expect(cells(dialog)[0]).toEqual(['', 'Level 1', 'Level 3']);

    const after = order(planetWith(10_000), 'mine-metallic', 2);
    after.update(born + 40);
    const metal = after.productionTable.find(([type]) => type === 'metallic')!;
    const energy = after.productionTable.find(([type]) => type === 'energy')!;
    expect(energy[1]).toBeLessThan(0);
    const [, production, demand] = cells(dialog);
    expect(production.slice(0, 2)).toEqual(['Metal per tick', '30']);
    expect(demand.slice(0, 2)).toEqual(['Energy demand', '10']);
    expect(Number(production[2])).toBeGreaterThan(metal[1]);
    expect(cells(details(after, 'mine-metallic'))[1][1]).toBe(production[2]);
  });

  it('name the supply of a power plant, and no demand', () => {
    const rows = cells(details(planetWith(10_000), 'power-solar', 'de'));
    expect(rows.map(([name]) => name)).toEqual(['', 'Energieertrag']);
    expect(rows[1][1]).toBe('20');
  });

  it('say what is missing and how long that takes, only while something is', () => {
    expect(text(details(planetWith(10_000), 'mine-metallic'), '.building-missing')).toBeUndefined();
    const poor = details(planetWith(10), 'mine-metallic');
    expect(text(poor, '.building-details-cost')).toBe('Metal 135Crystal 33');
    expect(text(poor, '.building-missing')).toBe(
      'Missing: 125 metal, 23 crystalCould start in 50s',
    );
    const never = details(planetWith(10, [phelopments['mine-metallic'](0)]), 'mine-metallic');
    expect(text(never, '.building-missing')).toContain('it never gets there');
  });

  it('say how far the mines work while energy is short', () => {
    const hungry = [phelopments['mine-metallic'](4), phelopments['power-solar'](1)];
    expect(
      text(details(planetWith(10_000, hungry), 'mine-metallic'), '.building-energy-short'),
    ).toMatch(/the mines work at \d+%\.$/);
    expect(
      text(details(planetWith(10_000, hungry), 'power-solar'), '.building-energy-short'),
    ).toBeUndefined();
    expect(
      text(details(planetWith(10_000), 'mine-metallic'), '.building-energy-short'),
    ).toBeUndefined();
  });

  it('ask once more only before the building is gone', () => {
    const last = details(planetWith(10_000), 'mine-metallic');
    expect(text(last, '.building-ask')).toBe('Destroy');
    expect(last.querySelector('.building-ask')!.hasAttribute('data-direction')).toBe(false);
    expect(text(last, '.building-question p')).toBe('Destroy Metal Mine? It goes back to level 0.');
    expect(text(last, '.building-question [data-direction=down]')).toBe('Destroy now');

    const higher = details(order(planetWith(10_000), 'mine-metallic'), 'mine-metallic');
    expect(higher.querySelector('.building-question')).toBeNull();
    expect(text(higher, '[data-direction=down]')).toBe('Downgrade');

    const site = details(planetWith(10_000), 'mine-liquid');
    expect(site.querySelector('.building-ask, [data-direction=down]')).toBeNull();
  });

  it('take no order while the queue is full, and say why', () => {
    const planet = planetWith(10_000);
    expect(text(details(planet, 'mine-metallic'), '.building-full')).toBeUndefined();
    const full = details(order(planet, 'power-solar', planet.queueSlots), 'mine-metallic');
    expect(text(full, '.building-full')).toBe('The build queue is full.');
    const orders = [...full.querySelectorAll<HTMLButtonElement>('.phlame-grade-btn')];
    expect(orders.map((button) => button.getAttribute('aria-disabled'))).toEqual(['true', 'true']);
    expect(orders.some((button) => button.disabled)).toBe(false);
  });
});

it('no id stands twice in a page with several planets', () => {
  const universe = universeWith(10_000);
  const empire = universe.birth(universe.genesis('E-two', ['P-one', 'P-two'], born));
  const page = document.createElement('div');
  const details = { planetId: 'P-two', type: 'mine-metallic' } as const;
  page.innerHTML = String(gameToJSX(useTranslations('en'), empire, details));
  const ids = [...page.querySelectorAll('[id]')].map(({ id }) => id);
  expect(ids).toContain('planet');
  expect(ids).toContain('buildings');
  const headers = [...page.querySelectorAll('header')].map((h) => h.classList.contains('sticky'));
  expect(headers).toEqual([true, false]);
  expect(ids).toContain('details-P-two');
  expect(ids.length).toBeGreaterThan(10);
  expect(new Set(ids).size).toBe(ids.length);
  for (const button of page.querySelectorAll('[aria-controls]'))
    expect(ids).toContain(button.getAttribute('aria-controls'));
});
