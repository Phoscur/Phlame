import { type ID, ResourceCollection, Stock, Universe } from '@phlame/engine';
import type { EmpireEntity } from './factory';
import {
  defaultPhelopments,
  defaultTechnologies,
  phormulae,
  type PhelopmentIdentifier,
} from './phelopments';
import {
  CrystallineResource,
  LiquidResource,
  MetallicResource,
  type ResourceIdentifier,
} from './resources';
import { sandboxIsOffered } from '../sandbox';

/** what the original gives a planet; balancing, like prices and yields */
export const startingStock = new Stock<ResourceIdentifier>(
  ResourceCollection.fromArray([new MetallicResource(500), new CrystallineResource(500)]),
);

/** enough to try things out at once */
const sandboxStock = new Stock<ResourceIdentifier>(
  ResourceCollection.fromArray([
    new MetallicResource(10_000),
    new CrystallineResource(10_000),
    new LiquidResource(10_000),
  ]),
);

const startingWith = (stock: Stock<ResourceIdentifier>) =>
  new Universe<ResourceIdentifier, PhelopmentIdentifier>(phormulae, {
    stock,
    colony: startingStock,
    phelopments: defaultPhelopments,
    technologies: defaultTechnologies,
  });

export const gameUniverse = startingWith(startingStock);

/** the same rules with a rich first planet */
export const sandboxUniverse = startingWith(sandboxStock);

/** the universe this deployment plays in */
export const universe = sandboxIsOffered() ? sandboxUniverse : gameUniverse;

/** a stand-in to show while there is no save */
export function emptyEmpire(id: ID, planetID: ID, tick?: number): EmpireEntity {
  return universe.birth(universe.genesis(id, [planetID], tick));
}
