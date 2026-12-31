import {
  ActionTypes,
  Empire,
  type Grade,
  ResourceCollection,
  Stock,
  Universe,
} from '@phlame/engine';
import { describe, expect, it } from 'vitest';
import type { PhlameEntity } from './engine';
import { atOriginalPace } from './engine/fixtures/original-pace';
import { empireWith } from './engine/fixtures/rich-empire';
import { plannedOrders } from './engine/next-level';
import { defaultPhelopments, phelopments, type PhelopmentIdentifier } from './engine/phelopments';
import {
  CrystallineResource,
  LiquidResource,
  MetallicResource,
  type ResourceIdentifier,
} from './engine/resources';
import { useTranslations } from './i18n';
import { queueToJSX, shortTime } from './queue.element';

const born = 7;

function planetWith(
  amount: number,
  orders: [PhelopmentIdentifier, Grade][],
  built = defaultPhelopments,
) {
  const stock = new Stock<ResourceIdentifier>(
    ResourceCollection.fromArray<ResourceIdentifier>([
      new MetallicResource(amount),
      new CrystallineResource(amount),
      new LiquidResource(amount),
    ]),
  );
  const universe = new Universe<ResourceIdentifier, PhelopmentIdentifier>(atOriginalPace, {
    stock,
    phelopments: built,
  });
  const planet = universe.birth(universe.genesis('E-queue', ['P-queue'], born)).entities[0];
  const empire = new Empire<ResourceIdentifier, PhelopmentIdentifier>('E-queue', [planet]);
  orders.forEach(([phelopmentID, grade], index) =>
    empire.enqueue(
      ActionTypes.UPDATE,
      { id: `order-${index}`, phelopmentID, grade },
      [planet],
      born,
    ),
  );
  return planet;
}

function shown(planet: PhlameEntity, lang: 'en' | 'de' = 'en') {
  const page = document.createElement('div');
  page.innerHTML = String(queueToJSX(useTranslations(lang), planet));
  return page;
}
const texts = (page: Element, selector: string) =>
  [...page.querySelectorAll(selector)].map((e) => e.textContent.replace(/\s+/g, ' ').trim());

describe('the planned orders', () => {
  it('start and end when the engine really starts and ends them', () => {
    const planet = planetWith(50, [
      ['mine-metallic', 'up'],
      ['power-solar', 'up'],
      ['mine-metallic', 'up'],
    ]);
    const planned = plannedOrders(planet).map(({ id, startsIn, left }) => [
      id,
      born + startsIn,
      born + left,
    ]);
    planet.update(born + 500);
    const at = (id: string, event: string) =>
      planet.echoes.find((echo) => echo.id === `${id}:${event}`)!.at;
    expect(planned).toEqual(
      ['order-0', 'order-1', 'order-2'].map((id) => [id, at(id, 'started'), at(id, 'completed')]),
    );
  });

  it('lead to the level that the orders before them leave', () => {
    const levels = plannedOrders(
      planetWith(10_000, [
        ['mine-metallic', 'up'],
        ['power-solar', 'up'],
        ['mine-metallic', 'up'],
        ['mine-metallic', 'down'],
      ]),
    ).map(({ level }) => level);
    expect(levels).toEqual([2, 2, 3, 2]);
  });
});

describe('a research while the laboratory of its planet changes its level', () => {
  const ordering = (...types: PhelopmentIdentifier[]) => {
    const { empire, planet, order } = empireWith({ lab: 1 });
    for (const type of types) {
      order(type);
      empire.update(empire.lastTick + 1);
    }
    return { empire, planet };
  };
  const list = (planet: PhlameEntity, lang: 'en' | 'de' = 'en') =>
    texts(shown(planet, lang), '.researchQueue .building-order');

  it.each([[['tech-energy', 'lab'] as const], [['lab', 'tech-energy'] as const]])(
    'waits for it, ordered as %j',
    (types) => {
      const { empire, planet } = ordering(...types);
      expect(list(planet)).toEqual([expect.stringMatching(/^Waits for the laboratorydone in \d/)]);
      expect(list(planet, 'de')).toEqual([expect.stringMatching(/^Wartet auf das Laborfertig in/)]);
      const slot = shown(planet).querySelector('.research-strip .queue-slot')!;
      expect(slot.getAttribute('aria-label')).toMatch(
        /^Energy Technology to level 1, waits for the laboratory, done in/,
      );

      empire.update(planet.queue[0].completeAt);
      expect(list(planet)).toEqual([expect.stringMatching(/^(Researching|Starts now)done in/)]);
    },
  );

  it('keeps its progress', () => {
    const { empire, planet } = ordering('tech-energy', 'lab');
    const bar = () =>
      shown(planet).querySelector<HTMLElement>('.researchQueue .building-progress')!.style.width;
    const before = bar();
    empire.update(planet.queue[0].completeAt - 1);
    expect(bar()).toBe(before);
  });
});

describe('the build queue', () => {
  it('shows position, building, target level and when an order is done', () => {
    const page = shown(
      planetWith(10_000, [
        ['mine-metallic', 'up'],
        ['mine-liquid', 'up'],
      ]),
    );
    expect(texts(page, '.building-name')).toEqual([
      'Metal Mine → Level 2',
      'Liquid Synthesizer → Level 1',
    ]);
    expect(texts(page, '.building-order')).toEqual([
      'Starts nowdone in 20s',
      'Waitingdone in 1m 30s',
    ]);
    expect(texts(page, 'li > span:first-child')).toEqual(['1', '2']);
  });

  it('shows the progress and the time left of a started order, which has no cancel', () => {
    const planet = planetWith(10_000, [
      ['mine-metallic', 'up'],
      ['power-solar', 'up'],
    ]);
    planet.update(born + 1);
    const page = shown(planet, 'de');
    expect(texts(page, '.building-order')).toEqual(['Im Baufertig in 10s', 'Wartetfertig in 40s']);
    const bars = [...page.querySelectorAll<HTMLElement>('.building-progress')];
    expect(bars.map((bar) => bar.style.width)).toEqual(['50%']);
    const cancels = [...page.querySelectorAll('.buildingQueue .phlame-cancel-btn')];
    expect(cancels.map((button) => button.getAttribute('data-action-id'))).toEqual(['order-1']);
    expect(cancels[0].getAttribute('aria-label')).toBe('Solarkraftwerk, Stufe 2 abbrechen');
  });

  it('gives no two orders the same time, in the list and below the strip', () => {
    const planet = planetWith(10_000, [
      ['mine-metallic', 'up'],
      ['power-solar', 'up'],
      ['mine-metallic', 'up'],
    ]);
    planet.update(born + 1);
    const page = shown(planet);
    for (const row of ['.building-order', '.queue-detail']) {
      const ends = texts(page, `${row} .queue-done`);
      expect(ends).toHaveLength(3);
      expect(new Set(ends).size).toBe(3);
    }
  });

  it('names a way down', () => {
    const planet = planetWith(10_000, [['mine-metallic', 'down']]);
    expect(texts(shown(planet), '.building-name')).toEqual(['Metal Mine ↓ Level 0']);
    planet.update(born + 1);
    expect(texts(shown(planet), '.building-order')[0]).toMatch(/^Downgrading/);
  });

  it('says which order lacks stock, and which only waits for it', () => {
    const poor = shown(planetWith(10, [['mine-metallic', 'up']]));
    expect(texts(poor, '.building-order')).toEqual(['Lacks stockdone in 50s']);

    const none = [phelopments['mine-metallic'](0), phelopments['power-solar'](0)];
    const stuck = planetWith(
      10,
      [
        ['mine-metallic', 'up'],
        ['power-solar', 'up'],
      ],
      none,
    );
    expect(texts(shown(stuck), '.building-order')).toEqual([
      'Lacks stockno income',
      'Waits for the order before it',
    ]);
  });

  it('offers no cancel for an upgrade that a later downgrade needs', () => {
    const page = shown(
      planetWith(10_000, [
        ['mine-liquid', 'up'],
        ['mine-liquid', 'down'],
      ]),
    );
    const cancels = [...page.querySelectorAll('.buildingQueue .phlame-cancel-btn')];
    expect(cancels.map((button) => button.getAttribute('data-action-id'))).toEqual(['order-1']);
  });

  it('counts the orders against the limit the engine gives', () => {
    const planet = planetWith(10_000, [['mine-metallic', 'up']]);
    expect(texts(shown(planet), '.queue-count')).toEqual([`1 / ${planet.queueSlots}`]);
  });

  describe('in a narrow place', () => {
    const slots = (page: Element) => [...page.querySelectorAll('.queue-slot')];
    const names = (page: Element) => slots(page).map((slot) => slot.getAttribute('aria-label'));
    const mines = (count: number) =>
      planetWith(
        10_000,
        Array.from({ length: count }, () => ['mine-metallic', 'up']),
      );

    it('has a slot for every order the planet can take, and counts them in its name', () => {
      const planet = mines(4);
      const page = shown(planet);
      expect(slots(page)).toHaveLength(4);
      expect(page.querySelectorAll('.queue-free')).toHaveLength(planet.queueSlots - 4);
      const label = (page: Element) =>
        page.querySelector('.queue-strip')!.getAttribute('aria-label');
      expect(label(page)).toBe('Build queue, 4 of 5');
      expect(label(shown(planet, 'de'))).toBe('Bauliste, 4 von 5');
    });

    it('says in the name of a slot what the order does and when it is done, in both languages', () => {
      const planet = planetWith(10_000, [
        ['mine-metallic', 'up'],
        ['power-solar', 'up'],
        ['power-solar', 'down'],
      ]);
      planet.update(born + 1);
      expect(names(shown(planet))).toEqual([
        'Metal Mine to level 2, done in 10s',
        'Solar Plant to level 2, done in 40s',
        'Solar Plant down to level 1, done in 1m',
      ]);
      expect(names(shown(planet, 'de'))).toEqual([
        'Metallmine auf Stufe 2, fertig in 10s',
        'Solarkraftwerk auf Stufe 2, fertig in 40s',
        'Solarkraftwerk zurück auf Stufe 1, fertig in 1m',
      ]);
    });

    it.each([0, 1])('shows when each order is done, %d ticks after the first', (passed) => {
      const planet = mines(4);
      planet.update(born + passed);
      const ends = planet.queue.map(({ completeAt }) => completeAt - born - passed);
      expect(new Set(ends).size).toBe(4);
      const inSlots = texts(shown(planet), '.queue-time');
      expect(inSlots).toEqual(ends.map((ticks) => shortTime(useTranslations('en'), ticks)));
      expect(new Set(inSlots).size).toBe(4);
    });

    it('says in the name of a slot what an order lacks', () => {
      const levelZero = [phelopments['mine-metallic'](0), phelopments['power-solar'](0)];
      const stuck = planetWith(
        0,
        [
          ['mine-metallic', 'up'],
          ['power-solar', 'up'],
        ],
        levelZero,
      );
      expect(names(shown(stuck))).toEqual([
        'Metal Mine to level 1, lacks stock, no income',
        'Solar Plant to level 1, waits for the order before it',
      ]);
      expect(texts(shown(stuck), '.queue-time')).toEqual(['never', 'never']);
    });

    it('tells a downgrade by an arrow beside the level', () => {
      const planet = planetWith(10_000, [
        ['mine-metallic', 'up'],
        ['mine-metallic', 'down'],
      ]);
      expect(texts(shown(planet), '.queue-level')).toEqual(['2', '↓1']);
    });

    it.each([
      [0, 'now'],
      [6, '1m'],
      [432, '1h 12m'],
      [8634, '23h'],
      [Infinity, 'never'],
    ])('shortens %d ticks to %s', (ticks, short) => {
      expect(shortTime(useTranslations('en'), ticks)).toBe(short);
    });

    it('offers Cancel only for an order that waits', () => {
      const planet = mines(2);
      planet.update(born + 1);
      const details = [...shown(planet).querySelectorAll('.queue-detail')];
      expect(details.map((detail) => detail.querySelectorAll('.phlame-cancel-btn').length)).toEqual(
        [0, 1],
      );
    });
  });
});
