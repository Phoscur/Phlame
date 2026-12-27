import { type ID, ResourceCollection, Stock, Universe } from '@phlame/engine';
import type { EmpireEntity } from './factory';
import {
  defaultPhelopments,
  defaultTechnologies,
  phormulae,
  type PhelopmentIdentifier,
} from './phelopments';
import { CrystallineResource, MetallicResource, type ResourceIdentifier } from './resources';

/** what the original gives every planet, the first one and a colony alike (ADR 0037) */
export const startingStock = new Stock<ResourceIdentifier>(
  ResourceCollection.fromArray([new MetallicResource(500), new CrystallineResource(500)]),
);

/** the universe this version of the game plays in */
export const universe = new Universe<ResourceIdentifier, PhelopmentIdentifier>(phormulae, {
  stock: startingStock,
  phelopments: defaultPhelopments,
  technologies: defaultTechnologies,
});

/** a stand-in to show while there is no save */
export function emptyEmpire(id: ID, planetID: ID, tick?: number): EmpireEntity {
  return universe.birth(universe.genesis(id, [planetID], tick));
}
