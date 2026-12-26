import { ResourceCollection, Stock, Universe } from '@phlame/engine';
import { describe, expect, it } from 'vite-plus/test';
import type { PhlameEntity } from './factory';
import { nextLevel, scaling } from './next-level';
import {
  defaultTechnologies,
  phelopments,
  phormulae,
  type PhelopmentIdentifier,
} from './phelopments';
import {
  CrystallineResource,
  LiquidResource,
  MetallicResource,
  type ResourceIdentifier,
} from './resources';

const born = 100;
const later = born + 100_000;

type Levels = Partial<Record<Exclude<PhelopmentIdentifier, 'null'>, number>>;

function empireWith(levels: Levels) {
  const universe = new Universe<ResourceIdentifier, PhelopmentIdentifier>(phormulae, {
    stock: new Stock<ResourceIdentifier>(
      ResourceCollection.fromArray<ResourceIdentifier>([
        new MetallicResource(1e9),
        new CrystallineResource(1e9),
        new LiquidResource(1e9),
      ]),
    ),
    phelopments: Object.entries(levels).map(([type, level]) =>
      phelopments[type as PhelopmentIdentifier](level),
    ),
    technologies: defaultTechnologies,
  });
  const genesis = universe.genesis('E', ['P'], born);
  const empire = universe.birth(genesis);
  const [planet] = empire.entities;
  const order = (phelopmentID: PhelopmentIdentifier) =>
    empire.command(
      'P',
      {
        type: 'update',
        payload: { id: `A-${empire.log.length}`, phelopmentID, grade: 'up' },
      },
      empire.lastTick,
    );
  return { universe, genesis, empire, planet, order };
}

const timeOf = (planet: PhlameEntity, type: PhelopmentIdentifier) =>
  nextLevel(planet, type)!.duration;

const tookTicks = (planet: PhlameEntity, order: number) => {
  const at = (event: string) => planet.echoes.find(({ id }) => id === `A-${order}:${event}`)!.at;
  return at('completed') - at('started');
};

describe('the robotics factory', () => {
  it.each([
    [1, 2],
    [4, 5],
    [9, 10],
  ])('at level %d lets its planet build %d times as fast', (level, times) => {
    const without = timeOf(empireWith({ 'power-solar': 20 }).planet, 'power-solar');
    const { planet } = empireWith({ 'power-solar': 20, robotics: level });

    expect(timeOf(planet, 'power-solar')).toBeCloseTo(without / times, -1);
    expect(scaling(planet, 'power-solar', 1)[1].duration).toBe(timeOf(planet, 'power-solar'));
  });

  it('speeds up no research', () => {
    const alone = timeOf(empireWith({ lab: 1 }).planet, 'tech-energy');
    const { empire, planet, order } = empireWith({ lab: 1, robotics: 9 });
    expect(timeOf(planet, 'tech-energy')).toBe(alone);

    order('tech-energy');
    empire.update(later);
    expect(tookTicks(empire.research!, 0)).toBe(alone);
  });

  it('counts for the order behind it, which takes as long as the card said', () => {
    const { universe, genesis, empire, planet, order } = empireWith({
      'power-solar': 20,
      robotics: 1,
    });
    const before = timeOf(planet, 'power-solar');
    order('robotics');
    const shown = timeOf(planet, 'power-solar');
    expect(shown).toBeLessThan(before);

    order('power-solar');
    empire.update(later);
    expect(tookTicks(planet, 1)).toBe(shown);
    expect(universe.prove(genesis, empire).ok).toBe(true);
  });
});
