import {
  PhelopmentRequirement,
  ResourceCollection,
  Universe,
  type RequirementLookup,
} from '@phlame/engine';
import type { PhlameSave } from '../../../save-store';
import {
  defaultPhelopments,
  phormulae,
  prosumptions,
  requirements,
  type PhelopmentIdentifier,
  type Resources,
} from '../phelopments';
import { CrystallineResource, MetallicResource, type ResourceIdentifier } from '../resources';
import { startingStock } from '../universe';

const without = <T extends object>(lookup: T, type: PhelopmentIdentifier) =>
  Object.fromEntries(Object.entries(lookup).filter(([key]) => key !== type)) as T;

/** the rules from before the liquid mine was added */
export const beforeTheLiquidMine = new Universe<ResourceIdentifier, PhelopmentIdentifier>(
  phormulae
    .withRequirements(without(requirements, 'mine-liquid'))
    .withProsumptions(without(prosumptions, 'mine-liquid')),
  {
    stock: startingStock,
    phelopments: defaultPhelopments.filter(({ type }) => type !== 'mine-liquid'),
  },
);

const cheaperMetal: RequirementLookup<Resources, PhelopmentIdentifier> = {
  ...requirements,
  'mine-metallic': new PhelopmentRequirement<Resources, PhelopmentIdentifier>(
    'mine-metallic',
    ResourceCollection.fromArray<Resources>([
      new MetallicResource(59),
      new CrystallineResource(15),
    ]),
    1.5,
    [],
  ),
};

/** the rules from before the metal mine became dearer */
export const beforeTheDearerMetal = new Universe<ResourceIdentifier, PhelopmentIdentifier>(
  phormulae.withRequirements(cheaperMetal),
  { stock: startingStock, phelopments: defaultPhelopments },
);

/** a planet that ordered one metal mine and saw it completed */
export function playedIn(
  earlier: Universe<ResourceIdentifier, PhelopmentIdentifier>,
  birth: number,
): PhlameSave {
  const genesis = earlier.genesis('E-EARLIER1', ['P-EARLIER1'], birth);
  const empire = earlier.birth(genesis);
  const payload = { id: 'A-EARLIER1', phelopmentID: 'mine-metallic', grade: 'up' } as const;
  empire.command('P-EARLIER1', { type: 'update', payload }, birth);
  empire.update(birth + 100);
  const save = earlier.save(genesis, { timewarp: false }, empire);
  return JSON.parse(JSON.stringify(save)) as PhlameSave;
}
