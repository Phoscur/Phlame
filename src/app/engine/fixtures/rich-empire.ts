import { ResourceCollection, Stock, Universe } from '@phlame/engine';
import {
  defaultTechnologies,
  isTechnology,
  phelopments,
  phormulae,
  type PhelopmentIdentifier,
} from '../phelopments';
import {
  CrystallineResource,
  LiquidResource,
  MetallicResource,
  type ResourceIdentifier,
} from '../resources';

export const born = 100;

export type Levels = Partial<Record<Exclude<PhelopmentIdentifier, 'null'>, number>>;

/** planets that can pay for everything, with these levels on each and in their empire */
export function empireWith(levels: Levels, planets = ['P']) {
  const universe = new Universe<ResourceIdentifier, PhelopmentIdentifier>(phormulae, {
    stock: new Stock<ResourceIdentifier>(
      ResourceCollection.fromArray<ResourceIdentifier>([
        new MetallicResource(1e9),
        new CrystallineResource(1e9),
        new LiquidResource(1e9),
      ]),
    ),
    phelopments: Object.entries(levels)
      .filter(([type]) => !isTechnology(type))
      .map(([type, level]) => phelopments[type as PhelopmentIdentifier](level)),
    technologies: defaultTechnologies.map(({ type }) =>
      phelopments[type]((levels as Partial<Record<string, number>>)[type] ?? 0),
    ),
  });
  const genesis = universe.genesis('E', planets, born);
  const empire = universe.birth(genesis);
  const [planet] = empire.entities;
  const order = (phelopmentID: PhelopmentIdentifier) =>
    empire.command(
      planet.id,
      {
        type: 'update',
        payload: { id: `A-${empire.log.length}`, phelopmentID, grade: 'up' },
        interrupts: true,
      },
      empire.lastTick,
    );
  return { universe, genesis, empire, planet, order };
}
