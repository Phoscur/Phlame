import { ActionTypes, Empire, ResourceCollection, Stock, Universe } from '@phlame/engine';
import { describe, expect, it } from 'vitest';
import {
  buildingStates,
  drawBuilding,
  drawnBuildings,
  highestDrawnLevel,
} from './building.drawings';
import { BuildingPicture, buildingState, duration } from './building.element';
import type { PhlameEntity } from './engine';
import { nextLevel } from './engine/next-level';
import { defaultPhelopments, phormulae, type PhelopmentIdentifier } from './engine/phelopments';
import { CrystallineResource, MetallicResource, type ResourceIdentifier } from './engine/resources';
import { emptyEmpire } from './engine/universe';
import { useTranslations } from './i18n';
import { planetToJSX } from './planet.element';

const born = 7;
const fresh = () => emptyEmpire('E-row', 'P-row', born).entities[0];
function poor(amount = 1) {
  const stock = new Stock<ResourceIdentifier>(
    ResourceCollection.fromArray([new MetallicResource(amount), new CrystallineResource(amount)]),
  );
  const universe = new Universe<ResourceIdentifier, PhelopmentIdentifier>(phormulae, {
    stock,
    phelopments: defaultPhelopments,
  });
  return universe.birth(universe.genesis('E-row', ['P-row'], born)).entities[0];
}

function order(planet: PhlameEntity, phelopmentID: PhelopmentIdentifier, grade: 'up' | 'down') {
  const empire = new Empire<ResourceIdentifier, PhelopmentIdentifier>('E-row', [planet]);
  const id = `${phelopmentID}-${grade}-${planet.upcoming.length}`;
  empire.enqueue(ActionTypes.UPDATE, { id, phelopmentID, grade }, [planet], born);
  return planet;
}

function page(planet: PhlameEntity, lang: 'en' | 'de' = 'en', opened?: PhelopmentIdentifier) {
  const element = document.createElement('div');
  element.innerHTML = String(planetToJSX(useTranslations(lang), planet, { opened }));
  return element;
}
const row = (element: Element, index: number) =>
  element.querySelectorAll<HTMLElement>('.buildingList > li')[index];

describe('the drawings', () => {
  const parts = (svg: string) => svg.match(/<(path|circle|ellipse)/g)!.length;

  it('change with every level, and what looks alike above the highest says so in its title', () => {
    for (const type of drawnBuildings) {
      const levels = Array.from({ length: highestDrawnLevel + 1 }, (_, level) =>
        drawBuilding(type, level, 'running', ''),
      );
      expect(new Set(levels).size, type).toBe(levels.length);
      expect(parts(levels[30]), type).toBeGreaterThan(parts(levels[3]));
      expect(drawBuilding(type, 41, 'running', '')).toBe(levels[highestDrawnLevel]);
    }
  });

  it('show each state by its shape', () => {
    for (const type of drawnBuildings) {
      const shapes = buildingStates.map((state) =>
        drawBuilding(type, 12, state, '').replace(/data-state="\w+"/, ''),
      );
      expect(new Set(shapes).size, type).toBe(buildingStates.length);
      expect(shapes.join(), type).not.toMatch(/NaN|undefined|null/);
    }
  });

  it('take a title as text', () => {
    expect(drawBuilding('power-solar', 1, 'idle', '<b>&')).toContain(
      '<title>&lt;b&gt;&amp;</title>',
    );
  });

  it('are drawn once for a building, a level, a state and a language', () => {
    type Drawn = { props: { dangerouslySetInnerHTML: { __html: string } } };
    const picture = (lang: 'en' | 'de', level: number) => {
      const t = useTranslations(lang);
      const element = BuildingPicture({ t, type: 'power-solar', level, state: 'running' });
      return (element as unknown as Drawn).props.dangerouslySetInnerHTML;
    };
    expect(picture('en', 3)).toBe(picture('en', 3));
    expect(picture('en', 3)).not.toBe(picture('en', 4));
    expect(picture('de', 3).__html).toContain('<title>Solarkraftwerk, Stufe 3, läuft</title>');
  });
});

describe('the state of a building', () => {
  it('is what the economy and the queue say', () => {
    const planet = order(fresh(), 'mine-metallic', 'up');
    expect(buildingState(planet, 'mine-metallic')).toBe('running');
    expect(buildingState(planet, 'mine-liquid')).toBe('idle');
    planet.update(born + 1);
    expect(buildingState(planet, 'mine-metallic')).toBe('building');
    expect(buildingState(planet, 'mine-crystalline')).toBe('running');
  });

  it('is idle without a yield, and halted at no speed', () => {
    const planet = order(fresh(), 'power-solar', 'down');
    planet.update(born + 20);
    expect(planet.productionTable.find(([type]) => type === 'metallic')![1]).toBe(0);
    expect(buildingState(planet, 'mine-metallic')).toBe('idle');

    const still = { ...planet.phelopments[0], type: 'mine-metallic', level: 1, speed: 0 };
    const halted = { echoes: [], queue: [], productionTable: [], phelopments: [still] };
    expect(buildingState(halted as unknown as PhlameEntity, 'mine-metallic')).toBe('halted');
  });
});

it('a running downgrade draws the level below as a building site', () => {
  const planet = fresh();
  for (const grade of ['up', 'up', 'down'] as const) order(planet, 'mine-metallic', grade);
  let tick = born;
  while (planet.upcoming.length > 1) planet.update(++tick);
  planet.update(++tick);
  expect(planet.phelopments[0].level).toBe(3);
  const picture = row(page(planet), 0).querySelector('svg')!;
  expect(picture.dataset).toMatchObject({ level: '2', state: 'building' });
  expect(picture.querySelector('title')!.textContent).toContain('level 3, under construction');
});

describe('a building row', () => {
  it('names the building, its level, the price and the next level', () => {
    const metal = row(page(fresh()), 0);
    expect(metal.querySelector('.building-name')!.textContent).toBe('Metal Mine');
    expect(metal.querySelector('.building-level')!.textContent).toBe('Level 1');
    expect(metal.querySelector('.building-cost')!.textContent).toMatch(
      /Metal\s+\d+.*Crystal\s+\d+/s,
    );
    expect(metal.querySelector('.building-time')!.textContent).toMatch(/Build time\s+40s/);
    expect(metal.querySelector('.building-wait')).toBeNull();
    const [name, up, ...others] = metal.querySelectorAll('button');
    expect(name.textContent).toBe('Metal Mine');
    expect(up.textContent!.trim()).toBe('Lv. 2');
    expect(up.getAttribute('aria-label')).toBe('Upgrade Metal Mine to level 2');
    expect(others).toEqual([]);
  });

  it('speaks German', () => {
    const liquid = row(page(fresh(), 'de'), 2);
    const up = liquid.querySelector('.phlame-grade-btn')!;
    expect(up.getAttribute('aria-label')).toBe('Gas-Synthetisierer bauen, Stufe 1');
  });

  it('offers the level after the ordered ones, and nothing once the queue is full', () => {
    const planet = order(fresh(), 'mine-metallic', 'up');
    const metal = () => row(page(planet), 0);
    expect(metal().querySelector('.building-level')!.textContent).toBe('Level 1 → 2');
    const up = () => metal().querySelector<HTMLButtonElement>('.phlame-grade-btn')!;
    expect(up().textContent!.trim()).toBe('Lv. 3');
    expect(up().getAttribute('aria-disabled')).toBe('false');

    while (planet.upcoming.length < planet.queueSlots) order(planet, 'power-solar', 'up');
    expect(up().getAttribute('aria-disabled')).toBe('true');
    expect(up().disabled, 'it keeps the focus').toBe(false);
    expect(up().textContent).toBe('Queue full');
    expect(up().getAttribute('aria-label')).toBe('Queue full: Upgrade Metal Mine to level 3');
  });

  it('says when an order could start only while that is not at once', () => {
    const wait = (planet: PhlameEntity) =>
      row(page(planet), 0).querySelector('.building-wait')?.textContent;
    expect(wait(fresh())).toBeUndefined();
    const ticks = nextLevel(poor(), 'mine-metallic').startsIn;
    expect(ticks).toBeGreaterThan(0);
    expect(wait(poor())).toMatch(new RegExp(`start in\\s+${duration(ticks * 10)}$`));
  });

  it('counts the stock that the orders ahead will take, and the details say the same', () => {
    const planet = order(poor(205), 'mine-metallic', 'up');
    const { cost } = nextLevel(planet, 'mine-metallic');
    expect(Math.max(...cost.asArray.map(({ amount }) => amount))).toBeLessThan(205);
    const element = page(planet, 'en', 'mine-metallic');
    const wait = row(element, 0).querySelector('.building-wait')!;
    expect(wait.classList).toContain('text-short');
    const time = /(\d+[hms] ?)+$/.exec(wait.textContent)![0];
    const details = element.querySelector('dialog .building-missing')!;
    expect(details.textContent).toBe(
      `The orders before it leave too little stock.Could start in ${time}`,
    );
  });
});

describe('a duration', () => {
  it('is told in its two largest units', () => {
    const told = [0, 40, 100, 3600, 7260, 86400 * 2 + 3600 * 3 + 59].map(duration);
    expect(told).toEqual(['0s', '40s', '1m 40s', '1h', '2h 1m', '2d 3h']);
  });
});
