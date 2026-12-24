import { ActionTypes, Economy, type Grade, ResourceCollection, Stock } from '@phlame/engine';
import type { PhlameEntity } from './factory';
import { phelopments, phormulae, type PhelopmentIdentifier } from './phelopments';
import { EnergyTypes, resources, type ResourceIdentifier } from './resources';

export interface NextLevel {
  level: number;
  cost: ResourceCollection<ResourceIdentifier>;
  /** ticks the build takes once it has started */
  duration: number;
  /** what the present stock lacks for the cost */
  missing: { type: ResourceIdentifier; amount: number }[];
  /** ticks until the stock covers the cost at the present rates, Infinity when it never does */
  wait: number;
}

/** the building orders of a planet, the oldest first */
export const buildingOrders = (planet: PhlameEntity) =>
  planet.queue
    .filter(({ action }) => action.type === ActionTypes.UPDATE)
    .map(({ action, completeAt }) => {
      const { id, phelopmentID, grade } = action.consequence.payload as {
        id: string;
        phelopmentID: string;
        grade: Grade;
      };
      return { id, type: phelopmentID, grade, completeAt };
    });

/** the level a building has once every order for it is done */
export const orderedLevel = (planet: PhlameEntity, type: PhelopmentIdentifier) =>
  buildingOrders(planet)
    .filter((order) => order.type === type)
    .reduce(
      (level, { grade }) => level + (grade === 'up' ? 1 : -1),
      planet.phelopments.find((phelopment) => phelopment.type === type)?.level ?? 0,
    );

function economyOf(planet: PhlameEntity, built: PhlameEntity['phelopments']) {
  const stocked = planet.productionTable
    .filter(([type]) => type !== EnergyTypes.Electricity)
    .map(([type, , amount]) => resources[type](amount));
  const stock = new Stock<ResourceIdentifier>(ResourceCollection.fromArray(stocked));
  return new Economy<ResourceIdentifier, PhelopmentIdentifier>(
    planet.id,
    stock,
    [...built],
    phormulae,
  );
}

/** what the next free level of a building takes, counted from the orders that already wait */
export function nextLevel(planet: PhlameEntity, type: PhelopmentIdentifier): NextLevel {
  const ordered = orderedLevel(planet, type);
  const { cost, duration } = economyOf(planet, [phelopments[type](ordered)]).estimate(type, 'up')!;
  const present = economyOf(planet, planet.phelopments);
  const missing = present.stock.getUnfetchable(cost).asArray.map(({ type, amount }) => ({
    type,
    amount: amount - (present.stock.getByType(type)?.amount ?? 0),
  }));
  const wait = present.ticksUntilAffordable(cost);
  return { level: ordered + 1, cost, duration, missing, wait };
}

/** what one level down takes, counted from the orders that already wait */
export function downgrade(planet: PhlameEntity, type: PhelopmentIdentifier) {
  const { cost, duration } = economyOf(planet, [
    phelopments[type](orderedLevel(planet, type)),
  ]).estimate(type, 'down')!;
  return { cost, duration };
}

/** what a building gives in a tick at a level, or takes (below 0), while there is enough energy */
export const rates = (planet: PhlameEntity, type: PhelopmentIdentifier, level: number) =>
  economyOf(planet, [])
    .prosumes(phelopments[type](level))
    .prosumes.asArray.map(({ type, rate }) => [type, rate] as const);

/** the part of its full yield that every consumer of energy gives at present, 1 with enough of it */
export const energyShare = (planet: PhlameEntity) =>
  economyOf(planet, planet.phelopments).resources.balanceFactor;
