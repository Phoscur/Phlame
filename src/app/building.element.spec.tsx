import { ActionTypes, Empire, ResourceCollection, Stock, Universe } from '@phlame/engine';
import { describe, expect, it } from 'vitest';
import {
  buildingStates,
  drawBuilding,
  drawnBuildings,
  highestDrawnLevel,
  partsAt,
  siteStates,
} from './building.drawings';
import { BuildingPicture, buildingState, duration } from './building.element';
import type { PhlameEntity } from './engine';
import { nextLevel } from './engine/next-level';
import {
  defaultPhelopments,
  phelopments,
  phormulae,
  type PhelopmentIdentifier,
} from './engine/phelopments';
import { CrystallineResource, MetallicResource, type ResourceIdentifier } from './engine/resources';
import { emptyEmpire } from './engine/universe';
import { useTranslations } from './i18n';
import { planetToJSX } from './planet.element';

const born = 7;
const fresh = () => emptyEmpire('E-row', 'P-row', born).entities[0];
function poor(amount = 1, built = defaultPhelopments) {
  const stock = new Stock<ResourceIdentifier>(
    ResourceCollection.fromArray([new MetallicResource(amount), new CrystallineResource(amount)]),
  );
  const universe = new Universe<ResourceIdentifier, PhelopmentIdentifier>(phormulae, {
    stock,
    phelopments: built,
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
      const highest = highestDrawnLevel(type);
      const levels = Array.from({ length: highest + 1 }, (_, level) =>
        drawBuilding(type, level, 'running', '').replace(/data-level="\d+"/, ''),
      );
      expect(new Set(levels).size, type).toBe(levels.length);
      expect(parts(levels[highest]), type).toBeGreaterThan(parts(levels[3]));
      expect(drawBuilding(type, highest + 1, 'running', '')).toBe(
        drawBuilding(type, highest, 'running', ''),
      );
    }
  });

  it('show a part from its level on, and up to its last level if it has one', () => {
    const shown = (level: number) =>
      partsAt(
        [
          [2, null, 'stays'],
          [3, null, 'leaves', 5],
        ],
        level,
      ).map(([, , art]) => art);
    expect([1, 2, 3, 5, 6].map(shown)).toEqual([
      [],
      ['stays'],
      ['stays', 'leaves'],
      ['stays', 'leaves'],
      ['stays'],
    ]);
  });

  it('move only while the building runs, in one or two places at every level', () => {
    const moving = (svg: string) =>
      new Set([...svg.matchAll(/data-moving="(\w+)"/g)].map(([, part]) => part));
    for (const type of drawnBuildings) {
      for (let level = 1; level <= highestDrawnLevel(type); level++) {
        const { size } = moving(drawBuilding(type, level, 'running', ''));
        expect([1, 2], `${type}, level ${level}`).toContain(size);
      }
      for (const state of [...buildingStates, ...siteStates].filter((s) => s !== 'running'))
        expect(moving(drawBuilding(type, 30, state, '')).size, `${type}, ${state}`).toBe(0);
    }
  });

  it('put the moon in a place of its own', () => {
    const moons = drawnBuildings.map(
      (type) => /class="sun" cx="\d+" cy="\d+"/.exec(drawBuilding(type, 1, 'idle', ''))![0],
    );
    expect(new Set(moons).size).toBe(drawnBuildings.length);
  });

  it('show land, then the marked-out site, then the scaffold before there is a building', () => {
    const outline = 'class="ghostline"';
    for (const type of drawnBuildings) {
      const [unbuilt, planned, building] = siteStates.map((state) =>
        drawBuilding(type, 0, state, ''),
      );
      expect([unbuilt, planned, building].map((svg) => svg.includes(outline))).toEqual([
        false,
        true,
        true,
      ]);
      expect([unbuilt, planned, building].map((svg) => svg.includes('class="pole"'))).toEqual([
        false,
        false,
        true,
      ]);
      expect(unbuilt + planned + building, type).not.toContain('class="mast"');
      expect(drawBuilding(type, 0, 'running', ''), type).toBe(unbuilt);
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
    expect(buildingState(planet, 'mine-liquid')).toBe('unbuilt');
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

describe('a building that does not stand yet', () => {
  const liquid = (planet: PhlameEntity, lang: 'en' | 'de' = 'en') => {
    const picture = row(page(planet, lang), 2).querySelector<HTMLElement>('.phb')!;
    return [picture.dataset.state, picture.querySelector('title')!.textContent];
  };

  it('is land, a marked-out site while its order waits, and land again after a cancel', () => {
    const planet = fresh();
    const empire = new Empire<ResourceIdentifier, PhelopmentIdentifier>('E-row', [planet]);
    expect(liquid(planet)).toEqual(['unbuilt', 'Liquid Synthesizer, not built']);
    expect(liquid(planet, 'de')).toEqual(['unbuilt', 'Gas-Synthetisierer, nicht gebaut']);

    const payload = { id: 'first', phelopmentID: 'mine-liquid', grade: 'up' } as const;
    empire.enqueue(ActionTypes.UPDATE, payload, [planet], born);
    expect(liquid(planet)).toEqual(['planned', 'Liquid Synthesizer, marked-out site']);
    expect(liquid(planet, 'de')[1]).toBe('Gas-Synthetisierer, abgesteckter Bauplatz');

    empire.cancel('first', planet);
    expect(liquid(planet)).toEqual(['unbuilt', 'Liquid Synthesizer, not built']);
  });

  it('has a scaffold once its order runs', () => {
    const planet = order(fresh(), 'mine-liquid', 'up');
    planet.update(born + 1);
    expect(liquid(planet)).toEqual(['building', 'Liquid Synthesizer, level 0, under construction']);
  });
});

it('a running downgrade draws the level below as a building site', () => {
  const planet = fresh();
  for (const grade of ['up', 'up', 'down'] as const) order(planet, 'mine-metallic', grade);
  let tick = born;
  while (planet.upcoming.length > 1) planet.update(++tick);
  planet.update(++tick);
  expect(planet.phelopments[0].level).toBe(3);
  const picture = row(page(planet), 0).querySelector<HTMLElement>('.phb')!;
  expect(picture.dataset).toMatchObject({ level: '2', state: 'building' });
  expect(picture.querySelector('title')!.textContent).toContain('level 3, under construction');
});

describe('a building card', () => {
  it('names the building, its level, the price and the next level', () => {
    const metal = row(page(fresh()), 0);
    expect(metal.querySelector('.building-name')!.textContent).toBe('Metal Mine');
    expect(metal.querySelector('.building-level')!.textContent).toBe('Level 1');
    expect(metal.querySelector('.building-cost')!.textContent).toMatch(
      /Metal\s+\d+.*Crystal\s+\d+/s,
    );
    expect(metal.querySelector('.building-price .building-time')!.textContent).toMatch(
      /Build time\s+20s/,
    );
    const [name, up, ...others] = metal.querySelectorAll('button');
    expect(name.textContent).toBe('Metal Mine');
    expect(up.firstElementChild!.tagName, 'a symbol stands before the text').toBe('svg');
    expect(up.textContent!.replace(/\s+/g, ' ').trim()).toBe('Level 220s');
    expect(up.getAttribute('aria-description')).toBe('Done in 20s');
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
    expect(up().textContent).toContain('Level 3');
    expect(up().getAttribute('aria-disabled')).toBe('false');

    while (planet.upcoming.length < planet.queueSlots) order(planet, 'power-solar', 'up');
    expect(up().getAttribute('aria-disabled')).toBe('true');
    expect(up().disabled, 'it keeps the focus').toBe(false);
    expect(up().querySelector('.building-done')!.textContent).toBe('Queue full');
    expect(up().getAttribute('aria-label')).toBe('Queue full: Upgrade Metal Mine to level 3');
  });

  it('says on the button when an order given now would be done, the wait for stock included', () => {
    const button = (planet: PhlameEntity) =>
      row(page(planet), 0).querySelector('.phlame-grade-btn')!;
    const done = (planet: PhlameEntity) => button(planet).querySelector('.building-done')!;
    expect(done(fresh()).textContent).toBe('20s');
    expect(done(fresh()).classList).not.toContain('text-short');

    const { startsIn, duration: build } = nextLevel(poor(), 'mine-metallic')!;
    expect(startsIn).toBeGreaterThan(0);
    const time = duration((startsIn + build) * 10);
    expect(done(poor()).textContent).toBe(time);
    expect(done(poor()).classList).toContain('text-short');
    expect(button(poor()).getAttribute('aria-description')).toBe(`Lacks stock. Done in ${time}`);

    const behind = order(fresh(), 'mine-metallic', 'up');
    expect(done(behind).classList, 'only the queue is ahead').not.toContain('text-short');
    expect(done(behind).textContent).toBe('1m');
  });

  it('counts the stock that the orders ahead will take, and the fold says why', () => {
    const planet = order(poor(140), 'mine-metallic', 'up');
    const { cost } = nextLevel(planet, 'mine-metallic')!;
    expect(Math.max(...cost.asArray.map(({ amount }) => amount))).toBeLessThan(140);
    const element = page(planet, 'en', 'mine-metallic');
    const wait = row(element, 0).querySelector('.building-done')!;
    expect(wait.classList).toContain('text-short');
    expect(element.querySelector('.building-fold .building-missing')!.textContent).toBe(
      'The orders before it leave too little stock.',
    );
  });
});

describe('a card at the highest level', () => {
  const at = (level: number) => poor(1, [phelopments['mine-crystalline'](level)]);

  it('says that the building is complete, without a price or a button', () => {
    for (const [lang, word] of [
      ['en', 'Complete'],
      ['de', 'Voll ausgebaut'],
    ] as const) {
      const card = row(page(at(35), lang), 0);
      expect(card.querySelector('.building-complete')!.textContent).toBe(word);
      expect(card.querySelector('.building-price, [data-direction=up]')).toBeNull();
    }
  });

  it('is counted from the orders that wait, in both directions', () => {
    const last = order(at(34), 'mine-crystalline', 'up');
    expect(row(page(last), 0).querySelector('.building-complete')).not.toBeNull();
    const back = order(at(35), 'mine-crystalline', 'down');
    expect(row(page(back), 0).querySelector('[data-direction=up]')).not.toBeNull();
  });
});

describe('the nanite factory', () => {
  const planetAt = (robotics: number, nanites = 0) =>
    poor(1, [phelopments.robotics(robotics), phelopments.nanites(nanites)]);
  const isShown = (planet: PhlameEntity) =>
    !row(page(planet), 1).hasAttribute('data-far') &&
    !row(page(planet), 0).hasAttribute('data-far');

  it('comes into sight with the robotics factory at 8, before it can be ordered', () => {
    expect([0, 7, 8, 12].map((level) => isShown(planetAt(level)))).toEqual([
      false,
      false,
      true,
      true,
    ]);
    expect(row(page(planetAt(8)), 1).querySelector('.building-needs')).not.toBeNull();
  });

  it('is not in sight for a robotics factory that is only ordered', () => {
    expect(isShown(order(planetAt(7), 'robotics', 'up'))).toBe(false);
  });

  it('stays in sight once it stands or is ordered, whatever becomes of the robotics factory', () => {
    expect(isShown(planetAt(0, 1))).toBe(true);
    expect(isShown(order(planetAt(0), 'nanites', 'up'))).toBe(true);
  });
});

describe('a duration', () => {
  it('is told in its two largest units', () => {
    const told = [0, 40, 100, 3600, 7260, 86400 * 2 + 3600 * 3 + 59].map(duration);
    expect(told).toEqual(['0s', '40s', '1m 40s', '1h', '2h 1m', '2d 3h']);
  });
});
