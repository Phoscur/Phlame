import {
  ActionTypes,
  Economy,
  Phormula,
  Phormulae,
  ResourceCollection,
  Stock,
  Universe,
} from '@phlame/engine';
// deliberately NOT the app barrel (it exports DOM custom elements) - config modules only
import {
  phelopments,
  phormulae,
  type PhelopmentIdentifier,
} from '../../src/app/engine/phelopments';
import {
  CrystallineResource,
  LiquidResource,
  MetallicResource,
  ResourceTypes,
  type ResourceIdentifier,
} from '../../src/app/engine/resources';

export const buildables = [
  'mine-metallic',
  'mine-crystalline',
  'mine-liquid',
  'power-solar',
] as const satisfies readonly PhelopmentIdentifier[];
export type Buildable = (typeof buildables)[number];

const stocked = [ResourceTypes.Metallic, ResourceTypes.Crystalline, ResourceTypes.Liquid] as const;

/** metal, crystal, liquid */
export type Amounts = readonly [number, number, number];
type Levels = readonly [number, number, number, number];

const levelsAtBirth: Levels = [1, 1, 0, 1];

/** what an empire made by a tick, and what of it was not spent */
export interface Result {
  produced: Amounts;
  stock: Amounts;
}

/** one economy after finishing the last build of its list */
export interface Position extends Result {
  tick: number;
  levels: Levels;
  spent: Amounts;
  built?: Buildable;
  before?: Position;
}

const sum = ([metal, crystal, liquid]: Amounts) => metal + crystal + liquid;

const raised = (levels: Levels, i: number): Levels => [
  levels[0] + Number(i === 0),
  levels[1] + Number(i === 1),
  levels[2] + Number(i === 2),
  levels[3] + Number(i === 3),
];

const add = (a: Amounts, b: Amounts, times = 1): Amounts => [
  a[0] + b[0] * times,
  a[1] + b[1] * times,
  a[2] + b[2] * times,
];

/** today's rules with builds that take a fraction of the time; the floor falls with them */
export const buildingFaster = (times: number) =>
  new Phormulae(
    phormulae.resourceTypes,
    phormulae.energyTypes,
    phormulae.buildTimeDivisor * times,
    phormulae.downgradeCostDivisor,
    phormulae.rebalancingExponent,
    Math.max(1, Math.floor(phormulae.minBuildTime / times)),
    phormulae.queueSlots,
    phormulae.requirements,
    phormulae.prosumptions,
  );

/** what an officer is good at: the yield of one building, or the speed of all builds */
export const officers = {
  metal: 'mine-metallic',
  crystal: 'mine-crystalline',
  liquid: 'mine-liquid',
  energy: 'power-solar',
  builds: undefined,
} as const satisfies Record<string, Buildable | undefined>;
export type Officer = keyof typeof officers;

/** today's rules for an empire that picked one officer at its birth, who adds a share of 1 */
export function withOfficer(officer: Officer, share: number): Phormulae {
  const building = officers[officer];
  if (!building) return buildingFaster(1 + share);
  const raised = Object.entries(phormulae.prosumptionFor(building)).map(([type, phormula]) => {
    const { coefficient, exponent } = phormula!;
    const isYield = coefficient > 0;
    return [type, isYield ? Phormula.polynomial(coefficient * (1 + share), exponent) : phormula];
  });
  return phormulae.withProsumptions({
    ...phormulae.prosumptions,
    [building]: Object.fromEntries(raised),
  });
}

const stockOf = (amounts: Amounts) =>
  new Stock<ResourceIdentifier>(
    ResourceCollection.fromArray([
      new MetallicResource(amounts[0]),
      new CrystallineResource(amounts[1]),
      new LiquidResource(amounts[2]),
    ]),
  );

const phelopmentsAt = (levels: Levels) => buildables.map((type, i) => phelopments[type](levels[i]));

interface Rules {
  rates: Amounts;
  builds: { cost: Amounts; duration: number }[];
}

/** rates, costs and build times depend on the levels alone, so each is read from the engine once */
function rulebook(rules: Phormulae) {
  const known = new Map<string, Rules>();
  return (levels: Levels): Rules => {
    const key = levels.join();
    const cached = known.get(key);
    if (cached) return cached;
    const economy = new Economy<ResourceIdentifier, PhelopmentIdentifier>(
      'strategies',
      stockOf([1, 1, 1]),
      phelopmentsAt(levels),
      rules,
    );
    const rateOf = (type: ResourceTypes) =>
      economy.resources.productionTable.find((row) => row[0] === type)?.[1] ?? 0;
    const read: Rules = {
      rates: [rateOf(stocked[0]), rateOf(stocked[1]), rateOf(stocked[2])],
      builds: buildables.map((phelopment) => {
        const upgrade = economy.estimate(phelopment, 'up');
        if (!upgrade) return { cost: [Infinity, Infinity, Infinity], duration: Infinity };
        const { cost, duration } = upgrade;
        const costOf = (type: ResourceTypes) =>
          cost.asArray.find((r) => r.type === type)?.amount ?? 0;
        return {
          cost: [costOf(stocked[0]), costOf(stocked[1]), costOf(stocked[2])],
          duration,
        };
      }),
    };
    known.set(key, read);
    return read;
  };
}

function ticksUntil(cost: Amounts, stock: Amounts, rates: Amounts): number {
  let ticks = 0;
  for (const i of [0, 1, 2] as const) {
    if (stock[i] >= cost[i]) continue;
    if (rates[i] <= 0) return Infinity;
    ticks = Math.max(ticks, Math.ceil((cost[i] - stock[i]) / rates[i]));
  }
  return ticks;
}

/**
 * As early, and at least as rich in everything once the other arrives. Not a proof: a list never
 * idles, so where an upgrade starves the mines of energy, being earlier can turn out worse.
 */
function dominates(a: Position, b: Position, rates: Amounts): boolean {
  if (a.tick > b.tick) return false;
  const later = add(a.stock, rates, b.tick - a.tick);
  return later[0] >= b.stock[0] && later[1] >= b.stock[1] && later[2] >= b.stock[2];
}

/** the few that serve the goal best, all compared at the tick the slowest of them arrives */
function richest(rivals: Position[], rates: Amounts, goal: Goal, width: number): Position[] {
  if (rivals.length <= width) return rivals;
  const arrival = Math.max(...rivals.map(({ tick }) => tick));
  const wealth = (position: Position) => goal(leftAlone(position, arrival, rates));
  return rivals.sort((a, b) => wealth(b) - wealth(a)).slice(0, width);
}

export const birth = (start: Amounts): Position => ({
  tick: 0,
  levels: levelsAtBirth,
  stock: start,
  spent: [0, 0, 0],
  produced: [0, 0, 0],
});

/**
 * The build lists worth playing from a position up to a tick. Two lists that end on the same levels
 * have spent the same, so the one that is there earlier and at least as rich replaces the other.
 * Of those that remain on the same levels only the `width` that serve the goal best go on: with
 * Infinity all of them do, which is slow beyond a few dozen ticks.
 */
export function openings(
  from: Position,
  until: number,
  goal: Goal,
  width = 16,
  rules: Phormulae = phormulae,
): Position[] {
  const rulesOf = rulebook(rules);
  const worthPlaying: Position[] = [];
  let generation: Position[] = [from];
  while (generation.length) {
    for (const position of generation) worthPlaying.push(position);
    const next = new Map<string, Position[]>();
    for (const before of generation) {
      const { rates, builds } = rulesOf(before.levels);
      for (const [i, built] of buildables.entries()) {
        const { cost, duration } = builds[i]!;
        const ticks = ticksUntil(cost, before.stock, rates) + duration;
        const tick = before.tick + ticks;
        if (tick > until) continue;
        const levels = raised(before.levels, i);
        const candidate: Position = {
          tick,
          levels,
          stock: add(add(before.stock, rates, ticks), cost, -1),
          spent: add(before.spent, cost),
          produced: add(before.produced, rates, ticks),
          built,
          before,
        };
        const key = levels.join();
        const rivals = next.get(key) ?? [];
        const ratesThere = rulesOf(levels).rates;
        if (rivals.some((rival) => dominates(rival, candidate, ratesThere))) continue;
        next.set(key, [
          ...rivals.filter((rival) => !dominates(candidate, rival, ratesThere)),
          candidate,
        ]);
      }
    }
    generation = [...next.values()].flatMap((rivals) =>
      richest(rivals, rulesOf(rivals[0]!.levels).rates, goal, width),
    );
  }
  return worthPlaying;
}

export type Goal = (result: Result) => number;

export const goals = {
  produced: ({ produced }) => sum(produced),
  stock: ({ stock }) => sum(stock),
  weighed: ({ produced: [metal, crystal, liquid] }) => metal + 1.5 * crystal + 3 * liquid,
} as const satisfies Record<string, Goal>;

export function buildListOf(position: Position): Buildable[] {
  const list: Buildable[] = [];
  for (let at: Position | undefined = position; at?.built; at = at.before) list.unshift(at.built);
  return list;
}

/** the position whose list, played out and then left alone, serves a goal best at a tick */
export function best(
  positions: Position[],
  tick: number,
  goal: Goal,
  rules: Phormulae = phormulae,
): Position {
  const rulesOf = rulebook(rules);
  let winner: Position | undefined;
  let most = -Infinity;
  for (const position of positions) {
    if (position.tick > tick) continue;
    const value = goal(leftAlone(position, tick, rulesOf(position.levels).rates));
    if (value > most) [winner, most] = [position, value];
  }
  if (!winner) throw new Error(`No position at tick ${tick}`);
  return winner;
}

function leftAlone(position: Position, tick: number, rates: Amounts): Result {
  const ticks = tick - position.tick;
  return {
    produced: add(position.produced, rates, ticks),
    stock: add(position.stock, rates, ticks),
  };
}

/** Play a list on the real engine, each build ordered the moment the one before it is done. */
export function play(
  start: Amounts,
  list: readonly Buildable[],
  until: number,
  rules: Phormulae = phormulae,
): Result {
  const universe = new Universe<ResourceIdentifier, PhelopmentIdentifier>(rules, {
    stock: stockOf(start),
    phelopments: phelopmentsAt(levelsAtBirth),
  });
  const empire = universe.birth(universe.genesis('empire', ['planet']));
  const planet = empire.entity('planet');
  const spent: number[] = [0, 0, 0];
  const rulesOf = rulebook(rules);
  let levels = levelsAtBirth;
  for (const [n, phelopmentID] of list.entries()) {
    const payload = { id: `build-${n}`, phelopmentID, grade: 'up' };
    empire.enqueue(ActionTypes.UPDATE, payload, [planet], empire.lastTick);
    const [open] = planet.queue;
    if (!open || open.startAt >= until) break;
    const i = buildables.indexOf(phelopmentID);
    rulesOf(levels).builds[i]!.cost.forEach((amount, r) => (spent[r]! += amount));
    levels = raised(levels, i);
    if (open.completeAt >= until) break;
    empire.update(open.completeAt);
  }
  empire.update(until);
  const { resources } = planet.toJSON().stock;
  const left = (type: ResourceTypes) => resources.find((r) => r.type === type)?.amount ?? 0;
  const stock: Amounts = [left(stocked[0]), left(stocked[1]), left(stocked[2])];
  const paid: Amounts = [spent[0]!, spent[1]!, spent[2]!];
  return { stock, produced: add(add(stock, paid), start, -1) };
}
