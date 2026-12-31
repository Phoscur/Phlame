import { ActionTypes, Economy, type Grade, ResourceCollection, Stock } from '@phlame/engine';
import type { PhlameEntity } from './factory';
import { isTechnology, phelopments, phormulae, type PhelopmentIdentifier } from './phelopments';
import { EnergyTypes, resources, type ResourceIdentifier } from './resources';

export interface NextLevel {
  level: number;
  cost: ResourceCollection<ResourceIdentifier>;
  /** ticks the build takes once it has started */
  duration: number;
  /** what the present stock lacks for the cost; empty while orders wait, which change the stock */
  missing: { type: ResourceIdentifier; amount: number }[];
  /** ticks until an order given now would start, Infinity when it never does */
  startsIn: number;
  /** its turn would come before the stock is enough */
  lacksStock: boolean;
  /** a research could go on only once the laboratory of the planet has its new level */
  rests: boolean;
}

/** the technologies of the empire a planet belongs to; undefined for one that is on its own */
export const researchOf = (planet: PhlameEntity) =>
  planet.crew.find(({ phelopments }) => phelopments.some(({ type }) => isTechnology(type)));

/** where a phelopment stands and its orders wait, seen from the planet that pays for them */
export const homeOf = (planet: PhlameEntity, type: PhelopmentIdentifier) =>
  (isTechnology(type) && researchOf(planet)) || planet;

/** what has to stand before this planet can order the next level */
export const unmetFor = (planet: PhlameEntity, type: PhelopmentIdentifier) =>
  homeOf(planet, type).unmet(type, isTechnology(type) ? planet : researchOf(planet));

export const levelOf = (planet: PhlameEntity, type: PhelopmentIdentifier) =>
  homeOf(planet, type).levelOf(type) ?? 0;

/** the orders of a planet, or of the research of an empire, the oldest first */
export const gradeOrders = (home: PhlameEntity) =>
  home.queue
    .filter(({ action }) => action.type === ActionTypes.UPDATE)
    .map(({ action, startAt, completeAt, waitsFor }) => {
      const { id, phelopmentID, grade } = action.consequence.payload as {
        id: string;
        phelopmentID: string;
        grade: Grade;
      };
      const payer = home.crew.find((member) => member.id === action.concerns.id);
      return { id, type: phelopmentID, grade, startAt, completeAt, waitsFor, payer };
    });

export interface PlannedOrder {
  id: string;
  type: string;
  grade: Grade;
  /** the level this order leads to */
  level: number;
  started: boolean;
  /** the done part of a started order, from 0 to 1 */
  progress: number;
  /** ticks until it starts, and until it is done; Infinity when the engine sees no end */
  startsIn: number;
  left: number;
  /** its turn comes before the stock is enough */
  lacksStock: boolean;
  /** a research that stands still while the laboratory of its planet changes its level */
  rests: boolean;
  /** the engine takes a cancel for it */
  cancellable: boolean;
}

/** a queue as the engine expects it to go, the oldest order first */
export function plannedOrders(home: PhlameEntity): PlannedOrder[] {
  const now = home.lastTick;
  const levels = new Map<string, number>(home.phelopments.map((p) => [p.type, p.level]));
  return gradeOrders(home).map(({ id, type, grade, startAt, completeAt, waitsFor, payer }) => {
    const level = (levels.get(type) ?? 0) + (grade === 'up' ? 1 : -1);
    levels.set(type, level);
    const started = home.startOf(id) !== undefined;
    const interrupted = payer !== home && !!payer?.interruptsResearch;
    return {
      id,
      type,
      grade,
      level,
      started,
      lacksStock: waitsFor === 'stock',
      rests: started ? interrupted : waitsFor === 'interruption',
      cancellable: !started && !home.isNeeded(id),
      progress: home.progressOf(id),
      startsIn: started ? 0 : startAt - now,
      left: completeAt - now,
    };
  });
}

/** the level a phelopment has once every order for it is done */
export const orderedLevel = (planet: PhlameEntity, type: PhelopmentIdentifier) =>
  homeOf(planet, type).orderedLevel(type) ?? 0;

function economyOf(planet: PhlameEntity, built: PhlameEntity['phelopments']) {
  const stocked = planet.productionTable
    .filter(([type]) => type !== EnergyTypes.Electricity)
    .map(([type, , amount]) => resources[type](amount));
  const stock = new Stock<ResourceIdentifier>(ResourceCollection.fromArray(stocked));
  return new Economy<ResourceIdentifier, PhelopmentIdentifier>(
    planet.id,
    stock,
    [...built],
    planet.phormulae,
    researchOf(planet)?.phelopments,
  );
}

/** with one phelopment at a level, and the others as they stand once every order is done */
const economyWith = (planet: PhlameEntity, type: PhelopmentIdentifier, level: number) =>
  economyOf(
    planet,
    homeOf(planet, type).phelopments.map((other) =>
      phelopments[other.type](other.type === type ? level : orderedLevel(planet, other.type)),
    ),
  );

/**
 * a research goes by the laboratory of its planet, as it stands once every order is done, and by those
 * of the other planets as they stand now
 */
const upgradeFrom = (planet: PhlameEntity, type: PhelopmentIdentifier, level: number) =>
  economyWith(planet, type, level).estimate(
    type,
    'up',
    isTechnology(type)
      ? planet.phelopments.map(({ type }) => ({ type, level: orderedLevel(planet, type) }))
      : undefined,
    planet.crew.filter((other) => other !== planet).map(({ phelopments }) => phelopments),
  );

/** what goes faster with it, and how many times as fast at a level; undefined when nothing does */
export function speedOf(type: PhelopmentIdentifier, level: number) {
  const [building, research] = [phormulae.buildSpeed[type], phormulae.researchTime.speed[type]];
  if (building) return { of: 'building', times: building.at(level) } as const;
  if (research) return { of: 'research', times: research.at(level) } as const;
  return undefined;
}

/** by which share a technology raises what the mines give, with each of its levels */
export const boostsOf = (type: PhelopmentIdentifier) =>
  Object.entries(phormulae.productionBoosts[type] ?? {}).map(
    ([resource, boost]) => [resource as ResourceIdentifier, boost!.at(1) - boost!.at(0)] as const,
  );

/**
 * What the next free level of a building takes, counted from the orders that already wait.
 * @returns undefined when they lead to its highest level
 */
export function nextLevel(planet: PhlameEntity, type: PhelopmentIdentifier): NextLevel | undefined {
  const ordered = orderedLevel(planet, type);
  const upgrade = upgradeFrom(planet, type, ordered);
  if (!upgrade) return undefined;
  const { cost, duration } = upgrade;
  const { stock } = economyOf(planet, planet.phelopments);
  const missing = stock.getUnfetchable(cost).asArray.map(({ type, amount }) => ({
    type,
    amount: amount - (stock.getByType(type)?.amount ?? 0),
  }));
  const home = homeOf(planet, type);
  const now = planet.lastTick;
  const { startAt, waitsFor } = home.forecast(type, 'up', planet)!;
  const paysAlready = planet.crew.some(({ upcoming }) =>
    upcoming.some(({ concerns }) => concerns.id === planet.id),
  );
  return {
    level: ordered + 1,
    cost,
    duration,
    missing: paysAlready ? [] : missing,
    startsIn: startAt - now,
    lacksStock: waitsFor === 'stock' || startAt === Infinity,
    rests: waitsFor === 'interruption',
  };
}

/** what one level down takes, counted from the orders that already wait */
export function downgrade(planet: PhlameEntity, type: PhelopmentIdentifier) {
  const { cost, duration } = economyWith(planet, type, orderedLevel(planet, type)).estimate(
    type,
    'down',
  )!;
  return { cost, duration };
}

/** what a building gives in a tick at a level, or takes (below 0), while there is enough energy */
export const rates = (planet: PhlameEntity, type: PhelopmentIdentifier, level: number) =>
  economyOf(planet, [])
    .prosumes(phelopments[type](level))
    .prosumes.asArray.map(({ type, rate }) => [type, rate] as const);

export interface LevelRow {
  level: number;
  /** what the level takes; the one that stands is paid for */
  cost?: ResourceCollection<ResourceIdentifier>;
  duration?: number;
  rates: ReturnType<typeof rates>;
}

/** the level that stands, and the ones that the next `ahead` orders could lead to */
export function scaling(
  planet: PhlameEntity,
  type: PhelopmentIdentifier,
  ahead: number,
): LevelRow[] {
  const built = levelOf(planet, type);
  const ordered = orderedLevel(planet, type);
  const next = Array.from({ length: ahead }, (_, i) => ordered + 1 + i).flatMap((level) => {
    const upgrade = upgradeFrom(planet, type, level - 1);
    if (!upgrade) return [];
    const { cost, duration } = upgrade;
    return [{ level, cost, duration, rates: rates(planet, type, level) }];
  });
  return [{ level: built, rates: rates(planet, type, built) }, ...next];
}

/** the part of its full yield that every consumer of energy gives at present, 1 with enough of it */
export const energyShare = (planet: PhlameEntity) =>
  economyOf(planet, planet.phelopments).resources.balanceFactor;
