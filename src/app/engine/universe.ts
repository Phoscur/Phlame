import { type ID, ResourceCollection, Stock, Universe } from '@phlame/engine';
import type { EmpireEntity } from './factory';
import { defaultPhelopments, phormulae, type PhelopmentIdentifier } from './phelopments';
import {
  CrystallineResource,
  LiquidResource,
  MetallicResource,
  type ResourceIdentifier,
} from './resources';

/** the universe this version of the game plays in */
export const universe = new Universe<ResourceIdentifier, PhelopmentIdentifier>(phormulae, {
  stock: new Stock<ResourceIdentifier>(
    ResourceCollection.fromArray([
      new MetallicResource(10000),
      new CrystallineResource(10000),
      new LiquidResource(10000),
    ]),
  ),
  phelopments: defaultPhelopments,
});

/** a stand-in to show while there is no save */
export function emptyEmpire(id: ID, planetID: ID, tick?: number): EmpireEntity {
  return universe.birth(universe.genesis(id, [planetID], tick));
}
