import { describe, expect, it } from 'vitest';
import { Economy, ResourceCollection, Stock } from '@phlame/engine';
import { defaultPhelopments, phormulae, type PhelopmentIdentifier } from './phelopments';
import {
  CrystallineResource,
  LiquidResource,
  MetallicResource,
  type ResourceIdentifier,
} from './resources';

function economyWith(metal: number, crystal: number) {
  return new Economy<ResourceIdentifier, PhelopmentIdentifier>(
    'waiting',
    new Stock<ResourceIdentifier>(
      ResourceCollection.fromArray([
        new MetallicResource(metal),
        new CrystallineResource(crystal),
        new LiquidResource(0),
      ]),
    ),
    defaultPhelopments,
    phormulae,
  );
}

describe('waiting for the cost of a build', () => {
  it.each([
    { metal: 0, crystal: 0 },
    { metal: 60, crystal: 100 },
    { metal: 89, crystal: 0 },
    { metal: 1000, crystal: 20 },
    { metal: 1000, crystal: 1000 },
  ])('ends on the first tick that can pay, from $metal metal and $crystal crystal', (start) => {
    let economy = economyWith(start.metal, start.crystal);
    const mine = economy.phelopments.find(({ type }) => type === 'mine-metallic')!;
    const cost = economy.upgradeCost(mine);
    const promised = economy.ticksUntilAffordable(cost);

    let waited = 0;
    while (!economy.stock.isFetchable(cost)) {
      economy = economy.tick(1);
      waited += 1;
    }

    expect(promised).toBe(waited);
  });
});
