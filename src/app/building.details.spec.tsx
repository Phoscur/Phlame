import { ActionTypes, Empire, ResourceCollection, Stock, Universe } from '@phlame/engine';
import { describe, expect, it } from 'vitest';
import { duration, inSeconds } from './building.element';
import type { PhlameEntity } from './engine';
import { nextLevel } from './engine/next-level';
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

function cardOf(
  planet: PhlameEntity,
  type: PhelopmentIdentifier,
  { opened = type, lang = 'en' }: { opened?: PhelopmentIdentifier | null; lang?: 'en' | 'de' } = {},
) {
  const page = document.createElement('div');
  const options = { opened: opened ?? undefined };
  page.innerHTML = String(planetToJSX(useTranslations(lang), planet, options));
  return page.querySelector(`h3 [data-type=${type}]`)!.closest('li')!;
}

const text = (element: Element, selector: string) =>
  element.querySelector(selector)?.textContent?.replace(/\s+/g, ' ').trim();
const cells = (element: Element) =>
  [...element.querySelectorAll('.building-scaling tr')].map((row) =>
    [...row.children].map((cell) => cell.textContent!.trim()),
  );

describe('the fold below a building card', () => {
  it('is there only for the card that is opened, whose name says so', () => {
    const planet = planetWith(10_000);
    const closed = cardOf(planet, 'mine-metallic', { opened: 'power-solar' });
    expect(closed.querySelector('.building-fold')).toBeNull();
    expect(closed.querySelector('h3 button')!.getAttribute('aria-expanded')).toBe('false');

    const open = cardOf(planet, 'mine-metallic');
    const name = open.querySelector('h3 button')!;
    expect(name.getAttribute('aria-expanded')).toBe('true');
    expect(open.querySelector('.building-fold')!.id).toBe(name.getAttribute('aria-controls'));
  });

  it('shows how the building scales, from the level that stands to five the orders could reach', () => {
    const planet = order(planetWith(10_000), 'mine-metallic');
    const [head, built, next, ...later] = cells(cardOf(planet, 'mine-metallic'));
    expect(head).toEqual([
      'Level',
      'Cost in metal',
      'Cost in crystal',
      'Build time',
      '/tickMetal per tick',
      'Energy demand',
    ]);
    expect(built).toEqual(['1', '', '', '', '33', '-11']);
    expect([next, ...later].map(([level]) => level)).toEqual(['3', '4', '5', '6', '7']);

    const { cost, duration: build } = nextLevel(planet, 'mine-metallic')!;
    expect(next.slice(1, 4)).toEqual([
      ...cost.asArray.map(({ amount }) => `${amount}`),
      duration(inSeconds(build)),
    ]);
    const after = order(planetWith(10_000), 'mine-metallic', 2);
    after.update(born + 40);
    expect(cells(cardOf(after, 'mine-metallic'))[1].slice(4)).toEqual(next.slice(4));
  });

  it('ends with the highest level, and keeps the way down there', () => {
    const near = cells(
      cardOf(planetWith(10_000, [phelopments['mine-crystalline'](33)]), 'mine-crystalline'),
    );
    expect(near.slice(1).map(([level]) => level)).toEqual(['33', '34', '35']);

    const complete = cardOf(
      planetWith(0, [phelopments['mine-crystalline'](35)]),
      'mine-crystalline',
    );
    const [head, built, ...ahead] = cells(complete);
    expect(head).toEqual(['Level', '/tickCrystal per tick', 'Energy demand']);
    expect(built).toHaveLength(head.length);
    expect(ahead).toEqual([]);
    expect(complete.querySelector('.building-missing')).toBeNull();
    expect(text(complete, '[data-direction=down]')).toBe('Downgrade');
  });

  it('names the supply of a power plant, and no demand', () => {
    const [head, built] = cells(cardOf(planetWith(10_000), 'power-solar', { lang: 'de' }));
    expect(head.at(-1)).toBe('Energieertrag');
    expect(head).toHaveLength(5);
    expect(built.at(-1)).toBe('22');
  });

  it('says what is missing only while something is', () => {
    expect(text(cardOf(planetWith(10_000), 'mine-metallic'), '.building-missing')).toBeUndefined();
    expect(text(cardOf(planetWith(10), 'mine-metallic'), '.building-missing')).toBe(
      'Missing: 80 metal, 12 crystal',
    );
    const never = cardOf(planetWith(10, [phelopments['mine-metallic'](0)]), 'mine-metallic');
    expect(text(never, '.building-missing')).toContain('it never gets there');
  });

  it('says how far the mines work while energy is short', () => {
    const hungry = [phelopments['mine-metallic'](4), phelopments['power-solar'](1)];
    const line = (planet: PhlameEntity, type: PhelopmentIdentifier) =>
      text(cardOf(planet, type), '.building-energy-short');
    expect(line(planetWith(10_000, hungry), 'mine-metallic')).toMatch(/the mines work at \d+%\.$/);
    expect(line(planetWith(10_000, hungry), 'power-solar')).toBeUndefined();
    expect(line(planetWith(10_000), 'mine-metallic')).toBeUndefined();
  });

  it('asks once more only before the building is gone', () => {
    const last = cardOf(planetWith(10_000), 'mine-metallic');
    expect(text(last, '.building-ask')).toBe('Destroy');
    expect(last.querySelector('.building-ask')!.hasAttribute('data-direction')).toBe(false);
    expect(text(last, '.building-question p')).toBe('Destroy Metal Mine? It goes back to level 0.');
    expect(text(last, '.building-question [data-direction=down]')).toBe('Destroy now');

    const higher = cardOf(order(planetWith(10_000), 'mine-metallic'), 'mine-metallic');
    expect(higher.querySelector('.building-question')).toBeNull();
    expect(text(higher, '[data-direction=down]')).toBe('Downgrade');

    const site = cardOf(planetWith(10_000), 'mine-liquid');
    expect(site.querySelector('.building-ask, [data-direction=down]')).toBeNull();
  });

  it('says the price of the way down, before a symbol that carries its name', () => {
    const last = cardOf(planetWith(10_000), 'mine-metallic');
    expect(text(last, '.building-down-cost')).toMatch(/^Metal \d+Crystal \d+ ?Build time \d+[hms]/);
    expect(last.querySelector('.building-ask')!.firstElementChild!.tagName).toBe('svg');
  });

  it('takes no order while the queue is full, and says why', () => {
    const planet = planetWith(10_000);
    const full = cardOf(order(planet, 'power-solar', planet.queueSlots), 'mine-metallic');
    const ask = full.querySelector('.building-ask')!;
    expect(ask.getAttribute('aria-label')).toBe('Queue full: Destroy');
    const orders = [
      ...full.querySelectorAll<HTMLButtonElement>('.phlame-grade-btn, .building-ask'),
    ];
    expect(orders.map((button) => button.getAttribute('aria-disabled'))).toEqual(
      Array(3).fill('true'),
    );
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
  expect(headers).toEqual([true, true]);
  expect(ids).toContain('fold-P-two-mine-metallic');
  expect(ids.length).toBeGreaterThan(10);
  expect(new Set(ids).size).toBe(ids.length);
  for (const button of page.querySelectorAll('[aria-controls]'))
    expect(ids).toContain(button.getAttribute('aria-controls'));
});

describe('the output of a building', () => {
  const chosen = (card: Element) =>
    [...card.querySelectorAll<HTMLOptionElement>('.building-output option')]
      .filter(({ selected }) => selected)
      .map(({ textContent }) => textContent);

  it('goes from 100 to 0 percent in tens, and is full unless it was set', () => {
    const card = cardOf(planetWith(1000), 'mine-metallic', { lang: 'de' });
    const options = [...card.querySelectorAll('.building-output option')];
    expect(options.map(({ textContent }) => textContent)).toEqual(
      [100, 90, 80, 70, 60, 50, 40, 30, 20, 10, 0].map((percent) => `${percent} %`),
    );
    expect(chosen(card)).toEqual(['100 %']);
    expect(card.querySelector('.building-speed')).toBeNull();
  });

  it('stands on the card, folded or not, once it is less', () => {
    const planet = planetWith(1000).regulate('mine-metallic', 40);
    expect(chosen(cardOf(planet, 'mine-metallic'))).toEqual(['40%']);
    for (const opened of ['mine-metallic', null] as const)
      expect(
        cardOf(planet, 'mine-metallic', { opened }).querySelector('.building-speed')!.textContent,
      ).toContain('40%');
  });

  it('says of a building at 0 that it waits for the player', () => {
    const card = cardOf(planetWith(1000).regulate('power-solar', 0), 'power-solar');
    expect(chosen(card)).toEqual(['0%']);
    expect(card.querySelector('.building-stopped')).not.toBeNull();
    expect(card.querySelector('.building-picture')!.textContent).toContain('halted');
  });

  it('is offered only where something stands that yields or consumes', () => {
    const planet = planetWith(1000, [phelopments.lab(2), phelopments['mine-liquid'](0)]);
    for (const type of ['lab', 'mine-liquid'] as const)
      expect(cardOf(planet, type).querySelector('.building-output'), type).toBeNull();
  });
});

describe('a plant that burns something', () => {
  const plantOn = (liquid: number, mine = 0) => {
    const built = [
      phelopments['mine-liquid'](mine),
      phelopments['power-solar'](20),
      phelopments['power-fusion'](3),
    ];
    return planetWith(liquid, built);
  };
  const warning = (planet: PhlameEntity) =>
    cardOf(planet, 'power-fusion').querySelector('.building-fuel-lasts')?.textContent;

  it('says when its fuel is used up, to the tick at which it stands still', () => {
    const planet = plantOn(1000);
    const [, rate] = planet.productionTable.find(([type]) => type === 'liquid')!;
    const ticks = Math.floor(1000 / -rate);
    expect(warning(planet)).toBe(
      `Burns more than comes in (Liquid): in ${duration(inSeconds(ticks))} it stands still.`,
    );
    planet.update(born + ticks);
    expect(planet.speedOf('power-fusion')).toBe(100);
    planet.update(born + ticks + 1);
    expect(planet.speedOf('power-fusion')).toBe(0);
    expect(warning(planet)).toBeUndefined();
    expect(cardOf(planet, 'power-fusion').querySelector('.building-stopped')).not.toBeNull();
  });

  it('says nothing of it while enough comes in', () => {
    expect(warning(plantOn(1000, 12))).toBeUndefined();
  });
});
