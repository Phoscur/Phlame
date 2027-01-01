import {
  ActionTypes,
  Economy,
  PhelopmentRequirement,
  Phormula,
  Phormulae,
  ResourceCollection,
  Stock,
  type StockJSON,
  Universe,
} from '@phlame/engine';
import {
  phelopments,
  phormulae,
  type PhelopmentIdentifier,
} from '../../src/app/engine/phelopments';
import {
  CrystallineResource,
  EnergyTypes,
  LiquidResource,
  MetallicResource,
  ResourceTypes,
  type ResourceIdentifier,
} from '../../src/app/engine/resources';
import { startingStock } from '../../src/app/engine/universe';

export const buildables = [
  'mine-metallic',
  'mine-crystalline',
  'mine-liquid',
  'power-solar',
] as const satisfies readonly PhelopmentIdentifier[];
export type Buildable = (typeof buildables)[number];

export const buildableLetters: Record<Buildable, string> = {
  'mine-metallic': 'M',
  'mine-crystalline': 'C',
  'mine-liquid': 'L',
  'power-solar': 'S',
};

const letterToBuildable: Record<string, Buildable> = {
  M: 'mine-metallic',
  C: 'mine-crystalline',
  L: 'mine-liquid',
  S: 'power-solar',
};

export function parseBuildList(text: string): Buildable[] {
  const list: Buildable[] = [];
  for (const ch of text.trim().toUpperCase()) {
    if (ch === ' ' || ch === ',') continue;
    const buildable = letterToBuildable[ch];
    if (!buildable) throw new Error(`Unknown build letter: ${ch} (use M, C, L, S)`);
    list.push(buildable);
  }
  return list;
}

export function formatBuildList(list: readonly Buildable[]): string {
  return list.map((type) => buildableLetters[type]).join('');
}

const stocked = [ResourceTypes.Metallic, ResourceTypes.Crystalline, ResourceTypes.Liquid] as const;

export type Amounts = readonly [number, number, number];
type Levels = readonly [number, number, number, number];

const amountsIn = ({ resources }: StockJSON<ResourceIdentifier>): Amounts => {
  const left = (type: ResourceTypes) => resources.find((r) => r.type === type)?.amount ?? 0;
  return [left(stocked[0]), left(stocked[1]), left(stocked[2])];
};

/** what the first planet of the game has */
export const startOfTheGame = amountsIn(startingStock.toJSON());

const levelsAtBirth: Levels = [1, 1, 0, 1];

export interface Result {
  produced: Amounts;
  stock: Amounts;
}

export interface Position extends Result {
  tick: number;
  levels: Levels;
  spent: Amounts;
  built?: Buildable;
  before?: Position;
}

export interface Orbit {
  period: number;
  amplitude: number;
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

const stepAmounts = (
  stock: Amounts,
  produced: Amounts,
  rates: Amounts,
  ticks: number,
): { stock: Amounts; produced: Amounts } => {
  const nextStock: [number, number, number] = [0, 0, 0];
  const nextProduced: [number, number, number] = [0, 0, 0];
  for (const i of [0, 1, 2] as const) {
    const raw = stock[i] + rates[i] * ticks;
    const clamped = raw < 0 ? 0 : raw;
    const delta = clamped - stock[i];
    nextStock[i] = clamped;
    nextProduced[i] = produced[i] + delta;
  }
  return { stock: nextStock, produced: nextProduced };
};

export const buildingFaster = (times: number, base: Phormulae = phormulae) =>
  base.with({
    buildTimeDivisor: base.buildTimeDivisor * times,
    minBuildTime: Math.max(1, Math.floor(base.minBuildTime / times)),
  });

const scalePhormula = (phormula: Phormula, factor: number): Phormula => {
  const json = phormula.toJSON();
  if (json.kind !== 'compound') return phormula;
  return Phormula.fromJSON({ ...json, coefficient: json.coefficient * factor });
};

const scaleSolar = (rules: Phormulae, factor: number): Phormulae => {
  const solar = rules.prosumptionFor('power-solar');
  const energy = solar[EnergyTypes.Electricity];
  if (!energy) return rules;
  return rules.withProsumptions({
    ...rules.prosumptions,
    'power-solar': {
      ...solar,
      [EnergyTypes.Electricity]: scalePhormula(energy, factor),
    },
  });
};

const scaleCosts = (rules: Phormulae, factor: number): Phormulae => {
  const requirements = Object.fromEntries(
    Object.entries(rules.requirements).map(([type, req]) => [
      type,
      req
        ? new PhelopmentRequirement(
            req.type,
            req.costs.times(factor),
            req.costFactor,
            req.dependencies,
            req.highestLevel,
          )
        : req,
    ]),
  );
  return rules.withRequirements(requirements);
};

export const officers = {
  metal: 'mine-metallic',
  crystal: 'mine-crystalline',
  liquid: 'mine-liquid',
  energy: 'power-solar',
  builds: undefined,
} as const satisfies Record<string, Buildable | undefined>;
export type Officer = keyof typeof officers;

export function withOfficer(
  officer: Officer,
  share: number,
  base: Phormulae = phormulae,
): Phormulae {
  const building = officers[officer];
  if (!building) return buildingFaster(1 + share, base);
  const raisedProsumption = Object.entries(base.prosumptionFor(building)).map(
    ([type, phormula]) => {
      const json = phormula!.toJSON();
      if (json.kind !== 'compound' || json.coefficient < 0) return [type, phormula];
      return [type, Phormula.fromJSON({ ...json, coefficient: json.coefficient * (1 + share) })];
    },
  );
  return base.withProsumptions({
    ...base.prosumptions,
    [building]: Object.fromEntries(raisedProsumption),
  });
}

export const doctrines = ['none', 'overdrive', 'regenerative', 'industrial'] as const;
export type Doctrine = (typeof doctrines)[number];

export function withDoctrine(doctrine: Doctrine, base: Phormulae = phormulae): Phormulae {
  if (doctrine === 'none') return base;
  if (doctrine === 'overdrive') {
    const mines = ['mine-metallic', 'mine-crystalline', 'mine-liquid'] as const;
    const prosumptions = { ...base.prosumptions };
    for (const mine of mines) {
      const entries = { ...base.prosumptionFor(mine) };
      for (const [resource, phormula] of Object.entries(entries)) {
        if (!phormula) continue;
        const json = phormula.toJSON();
        if (json.kind !== 'compound') continue;
        entries[resource] = scalePhormula(phormula, json.coefficient > 0 ? 1.4 : 1.6);
      }
      if (mine !== 'mine-metallic') {
        entries[ResourceTypes.Metallic] = Phormula.compound(-6, 1.1);
      }
      prosumptions[mine] = entries;
    }
    return buildingFaster(1.5, base.withProsumptions(prosumptions));
  }
  if (doctrine === 'regenerative') {
    const mines = ['mine-metallic', 'mine-crystalline', 'mine-liquid'] as const;
    const prosumptions = { ...base.prosumptions };
    for (const mine of mines) {
      const entries = { ...base.prosumptionFor(mine) };
      for (const [resource, phormula] of Object.entries(entries)) {
        if (!phormula) continue;
        const json = phormula.toJSON();
        if (json.kind !== 'compound') continue;
        if (json.coefficient > 0) {
          entries[resource] = scalePhormula(phormula, 1.1);
        } else if (mine !== 'mine-metallic') {
          entries[resource] = scalePhormula(phormula, 0.7);
        }
      }
      prosumptions[mine] = entries;
    }
    const slower = base.with({
      buildTimeDivisor: base.buildTimeDivisor * 0.75,
    });
    return scaleSolar(slower.withProsumptions(prosumptions), 1.5);
  }
  const costFactor = 1.35;
  return buildingFaster(2 * costFactor, scaleCosts(base, costFactor));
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

interface PhaseRulebook {
  readonly orbit?: Orbit;
  builds(levels: Levels): { cost: Amounts; duration: number }[];
  ratesAt(levels: Levels, tick: number): Amounts;
  advance(
    levels: Levels,
    tick: number,
    stock: Amounts,
    produced: Amounts,
    ticks: number,
  ): { tick: number; stock: Amounts; produced: Amounts };
  ticksUntil(levels: Levels, tick: number, stock: Amounts, cost: Amounts, maxTick: number): number;
}

const isBright = (tick: number, orbit: Orbit) => {
  const half = Math.floor(orbit.period / 2);
  return tick % orbit.period < half;
};

const remainingInPhase = (tick: number, orbit: Orbit) => {
  const half = Math.floor(orbit.period / 2);
  const pos = tick % orbit.period;
  return pos < half ? half - pos : orbit.period - pos;
};

const canAfford = (stock: Amounts, cost: Amounts) =>
  stock[0] >= cost[0] && stock[1] >= cost[1] && stock[2] >= cost[2];

function ticksUntilConstant(cost: Amounts, stock: Amounts, rates: Amounts): number {
  let ticks = 0;
  for (const i of [0, 1, 2] as const) {
    if (stock[i] >= cost[i]) continue;
    if (rates[i] <= 0) return Infinity;
    ticks = Math.max(ticks, Math.ceil((cost[i] - stock[i]) / rates[i]));
  }
  for (const i of [0, 1, 2] as const) {
    if (stock[i] + rates[i] * ticks < cost[i]) return Infinity;
  }
  return ticks;
}

function phaseRulebook(rules: Phormulae, orbit?: Orbit): PhaseRulebook {
  if (!orbit || orbit.amplitude === 0) {
    const base = rulebook(rules);
    return {
      builds: (levels) => base(levels).builds,
      ratesAt: (levels) => base(levels).rates,
      advance: (levels, tick, stock, produced, ticks) => {
        const stepped = stepAmounts(stock, produced, base(levels).rates, ticks);
        return { tick: tick + ticks, ...stepped };
      },
      ticksUntil: (levels, _tick, stock, cost) =>
        ticksUntilConstant(cost, stock, base(levels).rates),
    };
  }
  if (orbit.period < 2 || !Number.isInteger(orbit.period)) {
    throw new Error(`Orbit period must be an integer >= 2, got: ${orbit.period}`);
  }
  if (orbit.amplitude < 0 || orbit.amplitude >= 1) {
    throw new Error(`Orbit amplitude must be in [0, 1), got: ${orbit.amplitude}`);
  }
  const base = rulebook(rules);
  const bright = rulebook(scaleSolar(rules, 1 + orbit.amplitude));
  const dim = rulebook(scaleSolar(rules, 1 - orbit.amplitude));
  const ratesAt = (levels: Levels, tick: number) =>
    isBright(tick, orbit) ? bright(levels).rates : dim(levels).rates;

  const advance = (
    levels: Levels,
    startTick: number,
    startStock: Amounts,
    startProduced: Amounts,
    totalTicks: number,
  ) => {
    let tick = startTick;
    let stock = startStock;
    let produced = startProduced;
    let left = totalTicks;
    while (left > 0) {
      const step = Math.min(left, remainingInPhase(tick, orbit));
      const stepped = stepAmounts(stock, produced, ratesAt(levels, tick), step);
      stock = stepped.stock;
      produced = stepped.produced;
      tick += step;
      left -= step;
    }
    return { tick, stock, produced };
  };

  const ticksUntil = (
    levels: Levels,
    startTick: number,
    startStock: Amounts,
    cost: Amounts,
    maxTick: number,
  ) => {
    if (canAfford(startStock, cost)) return 0;
    let tick = startTick;
    let stock = startStock;
    const dummy: Amounts = [0, 0, 0];
    while (tick <= maxTick) {
      const rem = remainingInPhase(tick, orbit);
      const rates = ratesAt(levels, tick);
      const needed = ticksUntilConstant(cost, stock, rates);
      if (needed <= rem && tick + needed <= maxTick) {
        return tick - startTick + needed;
      }
      const step = Math.min(rem, maxTick - tick + 1);
      stock = stepAmounts(stock, dummy, rates, step).stock;
      tick += step;
      if (canAfford(stock, cost)) return tick - startTick;
    }
    return Infinity;
  };

  return {
    orbit,
    builds: (levels) => base(levels).builds,
    ratesAt,
    advance,
    ticksUntil,
  };
}

function dominates(a: Position, b: Position, book: PhaseRulebook): boolean {
  if (a.tick > b.tick) return false;
  const later = book.advance(a.levels, a.tick, a.stock, a.produced, b.tick - a.tick).stock;
  return later[0] >= b.stock[0] && later[1] >= b.stock[1] && later[2] >= b.stock[2];
}

function richest(rivals: Position[], book: PhaseRulebook, goal: Goal, width: number): Position[] {
  if (rivals.length <= width) return rivals;
  const arrival = Math.max(...rivals.map(({ tick }) => tick));
  const evaluated = rivals.map((position) => {
    const result = leftAlone(position, arrival, book);
    return { position, primary: goal(result), tie: goals.weighed(result) };
  });
  return evaluated
    .sort((a, b) => b.primary - a.primary || b.tie - a.tie)
    .slice(0, width)
    .map(({ position }) => position);
}

export const birth = (start: Amounts): Position => ({
  tick: 0,
  levels: levelsAtBirth,
  stock: start,
  spent: [0, 0, 0],
  produced: [0, 0, 0],
});

export function openings(
  from: Position,
  until: number,
  goal: Goal,
  width = 16,
  rules: Phormulae = phormulae,
  orbit?: Orbit,
): Position[] {
  const book = phaseRulebook(rules, orbit);
  const worthPlaying: Position[] = [];
  let generation: Position[] = [from];
  while (generation.length) {
    for (const position of generation) worthPlaying.push(position);
    const next = new Map<string, Position[]>();
    for (const before of generation) {
      const builds = book.builds(before.levels);
      for (const [i, built] of buildables.entries()) {
        const { cost, duration } = builds[i]!;
        if (!Number.isFinite(duration)) continue;
        const maxStart = until - duration;
        if (before.tick > maxStart) continue;
        const wait = book.ticksUntil(before.levels, before.tick, before.stock, cost, maxStart);
        if (!Number.isFinite(wait)) continue;
        const startTick = before.tick + wait;
        const tick = startTick + duration;
        if (tick > until) continue;
        const atStart = book.advance(
          before.levels,
          before.tick,
          before.stock,
          before.produced,
          wait,
        );
        const paidStock = add(atStart.stock, cost, -1);
        const atEnd = book.advance(before.levels, startTick, paidStock, atStart.produced, duration);
        const levels = raised(before.levels, i);
        const candidate: Position = {
          tick,
          levels,
          stock: atEnd.stock,
          spent: add(before.spent, cost),
          produced: atEnd.produced,
          built,
          before,
        };
        const key = levels.join();
        const rivals = next.get(key) ?? [];
        if (rivals.some((rival) => dominates(rival, candidate, book))) continue;
        next.set(key, [...rivals.filter((rival) => !dominates(candidate, rival, book)), candidate]);
      }
    }
    generation = [...next.values()].flatMap((rivals) => richest(rivals, book, goal, width));
  }
  return worthPlaying;
}

export type Goal = (result: Result) => number;

export const goals = {
  produced: ({ produced }) => sum(produced),
  stock: ({ stock }) => sum(stock),
  weighed: ({ produced: [metal, crystal, liquid] }) => metal + 1.5 * crystal + 3 * liquid,
  sets: ({ produced: [metal, crystal, liquid] }) => Math.min(metal / 3, crystal / 2, liquid),
} as const satisfies Record<string, Goal>;

export function buildListOf(position: Position): Buildable[] {
  const list: Buildable[] = [];
  for (let at: Position | undefined = position; at?.built; at = at.before) list.unshift(at.built);
  return list;
}

export function best(
  positions: Position[],
  tick: number,
  goal: Goal,
  rules: Phormulae = phormulae,
  orbit?: Orbit,
): Position {
  const book = phaseRulebook(rules, orbit);
  let winner: Position | undefined;
  let most = -Infinity;
  let tie = -Infinity;
  for (const position of positions) {
    if (position.tick > tick) continue;
    const result = leftAlone(position, tick, book);
    const value = goal(result);
    const secondary = goals.weighed(result);
    if (value > most || (value === most && secondary > tie)) {
      winner = position;
      most = value;
      tie = secondary;
    }
  }
  if (!winner) throw new Error(`No position at tick ${tick}`);
  return winner;
}

/** what the search says a position has at the end, to compare with what the engine says */
export const searchedResult = (
  position: Position,
  tick: number,
  rules: Phormulae = phormulae,
  orbit?: Orbit,
): Result => leftAlone(position, tick, phaseRulebook(rules, orbit));

function leftAlone(position: Position, tick: number, book: PhaseRulebook): Result {
  const { stock, produced } = book.advance(
    position.levels,
    position.tick,
    position.stock,
    position.produced,
    tick - position.tick,
  );
  return { produced, stock };
}

export function play(
  start: Amounts,
  list: readonly Buildable[],
  until: number,
  rules: Phormulae = phormulae,
  orbit?: Orbit,
): Result {
  if (orbit && orbit.amplitude > 0) {
    return playWithOrbit(start, list, until, rules, orbit);
  }
  return playOnTheEngine(start, list, until, rules).result;
}

/** plays the log of a list once more from its genesis, as a save is checked */
export function replays(
  start: Amounts,
  list: readonly Buildable[],
  until: number,
  rules: Phormulae = phormulae,
): boolean {
  const { universe, genesis, empire } = playOnTheEngine(start, list, until, rules);
  return universe.prove(genesis, empire).ok;
}

function playOnTheEngine(
  start: Amounts,
  list: readonly Buildable[],
  until: number,
  rules: Phormulae,
) {
  const universe = new Universe<ResourceIdentifier, PhelopmentIdentifier>(rules, {
    stock: stockOf(start),
    phelopments: phelopmentsAt(levelsAtBirth),
  });
  const genesis = universe.genesis('empire', ['planet']);
  const empire = universe.birth(genesis);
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
  const stock = amountsIn(planet.toJSON().stock);
  const paid: Amounts = [spent[0]!, spent[1]!, spent[2]!];
  const result: Result = { stock, produced: add(add(stock, paid), start, -1) };
  return { universe, genesis, empire, result };
}

function playWithOrbit(
  start: Amounts,
  list: readonly Buildable[],
  until: number,
  rules: Phormulae,
  orbit: Orbit,
): Result {
  const book = phaseRulebook(rules, orbit);
  let tick = 0;
  let levels = levelsAtBirth;
  let stock: Amounts = start;
  let produced: Amounts = [0, 0, 0];
  for (const phelopmentID of list) {
    const i = buildables.indexOf(phelopmentID);
    const { cost, duration } = book.builds(levels)[i]!;
    if (!Number.isFinite(duration)) break;
    const wait = book.ticksUntil(levels, tick, stock, cost, until - 1);
    if (!Number.isFinite(wait) || tick + wait >= until) break;
    const atStart = book.advance(levels, tick, stock, produced, wait);
    tick = atStart.tick;
    stock = add(atStart.stock, cost, -1);
    produced = atStart.produced;
    if (tick + duration >= until) {
      const atEnd = book.advance(levels, tick, stock, produced, until - tick);
      return { stock: atEnd.stock, produced: atEnd.produced };
    }
    const atDone = book.advance(levels, tick, stock, produced, duration);
    tick = atDone.tick;
    stock = atDone.stock;
    produced = atDone.produced;
    levels = raised(levels, i);
  }
  const final = book.advance(levels, tick, stock, produced, until - tick);
  return { stock: final.stock, produced: final.produced };
}
