import { ResourceCollection, Stock, Universe } from '@phlame/engine';
import { describe, expect, it } from 'vite-plus/test';
import type { EmpireEntity } from './engine';
import {
  defaultTechnologies,
  phelopments,
  requirements,
  type PhelopmentIdentifier,
} from './engine/phelopments';
import {
  CrystallineResource,
  LiquidResource,
  MetallicResource,
  type ResourceIdentifier,
} from './engine/resources';
import { atOriginalPace } from './engine/fixtures/original-pace';
import { universe as game } from './engine/universe';
import { gameToJSX } from './game.element';
import { useTranslations } from './i18n';
import { planetToJSX } from './planet.element';
import { drawEmblem, isDrawnTechnology } from './technology.drawings';

const t = useTranslations('en');
const birth = 100;
const planetIds = ['P-ONE', 'P-TWO'];

function empireWith({ lab = 1, planets = 1 } = {}): EmpireEntity {
  const universe = new Universe<ResourceIdentifier, PhelopmentIdentifier>(atOriginalPace, {
    stock: new Stock<ResourceIdentifier>(
      ResourceCollection.fromArray<ResourceIdentifier>([
        new MetallicResource(5000),
        new CrystallineResource(5000),
        new LiquidResource(5000),
      ]),
    ),
    phelopments: [phelopments['mine-metallic'](1), phelopments.lab(lab)],
    technologies: defaultTechnologies,
  });
  return universe.birth(universe.genesis('E-ONE', planetIds.slice(0, planets), birth));
}

function order(empire: EmpireEntity, phelopmentID: PhelopmentIdentifier, planet = planetIds[0]) {
  const id = `A-${empire.log.length}`;
  empire.command(
    planet,
    { type: 'update', payload: { id, phelopmentID, grade: 'up' } },
    empire.lastTick,
  );
  empire.update(empire.lastTick + 1);
  return empire;
}

function pageOf(empire: EmpireEntity) {
  const page = document.createElement('div');
  page.innerHTML = `${gameToJSX(t, empire, null, { hydrated: true })}`;
  return page;
}

const card = (page: Element) => page.querySelector('.technologyList > li')!;
const button = (page: Element) => card(page).querySelector('.phlame-grade-btn')!;
const lists = (page: Element, name: string) => [...page.querySelectorAll(`.${name} > li`)];

describe('every technology', () => {
  it.each(defaultTechnologies.map(({ type }) => type))(
    '%s has an emblem that changes with each level',
    (type) => {
      if (!isDrawnTechnology(type)) throw new Error(`not drawn: ${type}`);
      const { highestLevel } = requirements[type]!;
      const levels = Array.from({ length: highestLevel + 1 }, (_, level) =>
        drawEmblem({ type, level, highestLevel }),
      );
      expect(new Set(levels).size).toBe(highestLevel + 1);
      expect(drawEmblem({ type, level: 0, highestLevel, researching: true })).not.toBe(levels[0]);
    },
  );
});

describe('the card of a technology', () => {
  it('is locked until the laboratory of its planet stands, and says so', () => {
    const page = pageOf(empireWith({ lab: 0 }));

    expect(card(page).querySelector('.building-needs')!.textContent).toContain('Laboratory 1');
    expect(button(page).getAttribute('aria-disabled')).toBe('true');
    expect(button(page).textContent).toContain('locked');
  });

  it('names the technologies that it needs by one word each', () => {
    const page = pageOf(empireWith());
    const needs = [...page.querySelectorAll('.technologyList .building-needs')].map((list) =>
      [...list.querySelectorAll('span:not(.sr-only)')].map((need) => need.textContent),
    );
    expect(needs).toContainEqual(['Laboratory 4', 'Energy 8', 'Laser 10', 'Ions 5']);
  });

  it('orders the first level once it stands', () => {
    const page = pageOf(empireWith());

    expect(card(page).querySelector('.building-needs')).toBeNull();
    expect(button(page).getAttribute('aria-disabled')).toBe('false');
    expect(button(page).getAttribute('aria-label')).toBe('Research Energy Technology, level 1');
    expect(button(page).getAttribute('data-type')).toBe('tech-energy');
  });

  it('takes no second order while one is open', () => {
    const page = pageOf(order(empireWith(), 'tech-energy'));

    expect(card(page).querySelector('.building-level')!.textContent).toContain('0 → 1');
    expect(button(page).getAttribute('aria-disabled')).toBe('true');
    expect(button(page).textContent).toContain('busy');
  });

  it('leaves the buildings of the planet free to be ordered', () => {
    const page = pageOf(order(empireWith(), 'tech-energy'));

    const mine = page.querySelector('.buildingList .phlame-grade-btn')!;
    expect(mine.getAttribute('aria-disabled')).toBe('false');
  });
});

describe('the place of the research', () => {
  it('stands below the build queue, with its own order', () => {
    const page = pageOf(order(order(empireWith(), 'tech-energy'), 'mine-metallic'));

    const headings = [...page.querySelectorAll('ph-queue h2')].map((h) => h.textContent);
    expect(headings).toEqual(['Build queue', 'Research']);
    expect(lists(page, 'buildingQueue')).toHaveLength(1);
    const [research] = lists(page, 'researchQueue');
    expect(research.textContent).toContain('Energy Technology');
    expect(research.textContent).toContain('Researching');
  });

  it('is one place beside the five of the build queue where there is little room', () => {
    const page = pageOf(order(empireWith(), 'tech-energy'));

    expect(page.querySelectorAll('.queue-strip .queue-free')).toHaveLength(5);
    expect(page.querySelectorAll('.research-strip > li')).toHaveLength(1);
    expect(page.querySelector('.research-strip .queue-slot')!.getAttribute('aria-label')).toMatch(
      /^Energy Technology to level 1, done in/,
    );
  });

  it('shows the same research on every planet, and no id twice', () => {
    const page = pageOf(order(empireWith({ planets: 2 }), 'tech-energy'));

    expect(lists(page, 'researchQueue')).toHaveLength(2);
    const ids = [...page.querySelectorAll('[id]')].map(({ id }) => id);
    expect(ids).toEqual([...new Set(ids)]);
  });
});

it('a planet without an empire shows no technologies', () => {
  const page = document.createElement('div');
  page.innerHTML = `${planetToJSX(t, game.planet('P-ALONE'))}`;

  expect(page.querySelectorAll('.buildingList > li').length).toBeGreaterThan(0);
  expect(page.querySelector('.technologyList, .research-strip, .researchQueue')).toBeNull();
});
