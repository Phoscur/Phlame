import {
  Energy,
  EnergyCalculation,
  Prosumer,
  Resource,
  ResourceCollection,
  ResourceProcess,
  ResourceProcessCollection,
  Stock,
  type ResourceIdentifier,
} from './resources';
import { Phelopment, type PhelopmentIdentifier, type PhelopmentJSON } from './Phelopment';
import type { Dependency } from './PhelopmentRequirement';
import { Phormulae, type SpeedLookup } from './Phormulae';
import { ProsumerCollection } from './resources/ProsumerCollection';
import type { StockJSON } from './resources/Stock';
import type { TimeUnit } from './resources/ResourceProcess';

export interface EconomyJSON<
  ResourceType extends ResourceIdentifier,
  PhelopmentType extends PhelopmentIdentifier,
> {
  phelopments: PhelopmentJSON<PhelopmentType>[];
  stock: StockJSON<ResourceType>;
  name: string;
}

export type Grade = 'up' | 'down';

/** what stands somewhere, or is known, as far as it has an effect elsewhere */
export type Built = readonly { type: PhelopmentIdentifier; level: number }[];

/** what a grade takes at the moment it was asked for */
export interface Estimate<ResourceType extends ResourceIdentifier> {
  cost: ResourceCollection<ResourceType>;
  /** ticks the build takes once it has started */
  duration: TimeUnit;
  /** ticks until the cost can be paid, Infinity when production never gets there; worked out on demand */
  readonly wait: TimeUnit;
}

/** how many times as fast something goes, with everything that speeds it up at its level */
const speedWith = (speeds: SpeedLookup<PhelopmentIdentifier>, built: Built) =>
  built.reduce((speed, { type, level }) => speed * (speeds[type]?.at(level) ?? 1), 1);

const levelIn = (built: Built, type: PhelopmentIdentifier) =>
  built.find((phelopment) => phelopment.type === type)?.level ?? 0;

/**
 * Economy is the sum of production and consumption of resources and energy
 * for a set of phelopment prosumers
 * It interprets the Phormulae (ADR 0015): phelopments are pure state, the economy
 * computes their prosumption, costs and build times from the rules.
 */
export class Economy<
  ResourceType extends ResourceIdentifier,
  PhelopmentType extends PhelopmentIdentifier,
> {
  readonly resources: EnergyCalculation<ResourceType>;

  constructor(
    // TODO add/replace: readonly seed - binary or ID like/derived string
    readonly name: string, // TODO? remove unused - or use this as a type? - rather leave it to an actual entity
    resources: Stock<ResourceType>,
    readonly phelopments: Phelopment<ResourceType, PhelopmentType>[] = [],
    // rules are explicit now - no Phormulae.current fallback (ADR 0014, injection done)
    readonly phormulae: Phormulae = new Phormulae(),
    /** the technologies of the empire, which no save repeats on each planet (ADR 0030) */
    readonly knowledge: Built = [],
  ) {
    this.resources = this.getResourceCalculation(resources, phelopments);
  }

  get stock(): Stock<ResourceType> {
    return this.resources.stock;
  }

  /**
   * Interpret the prosumption Phormulae of a phelopment at its level and speed
   */
  prosumes(
    phelopment: Phelopment<ResourceType, PhelopmentType>,
    stock: Stock<ResourceType> = this.stock,
  ): Prosumer<ResourceType> {
    const prosumption = this.phormulae.prosumptionFor(phelopment.type);
    const energyTypes = this.phormulae.energyTypes;
    const processes = Object.keys(prosumption).map((type) => {
      const phormula = prosumption[type as ResourceType]!; // keys are never undefined
      const base = phormula.at(phelopment.level, (helper) => levelIn(this.knowledge, helper));
      const rate = base > 0 ? base * this.boostOf(type) : base;
      // energy isn't stocked (balanced, not stored) - build its placeholder from the
      // rules; only the rules-aware Economy knows which types are energy (ADR 0014)
      const isEnergy = energyTypes.includes(type);
      const stocked = isEnergy
        ? ((stock.getByType(type as ResourceType) as Energy<ResourceType> | undefined) ??
          new Energy(type as ResourceType, 0))
        : stock.has(type as ResourceType);
      // limit production for an optionally maximal stock, which knows only what it began with
      // also for energy a zero resource resource can be created implicitly
      const max =
        (stock.max.getByType(type as ResourceType) as Resource<ResourceType> | undefined) ??
        (isEnergy ? stocked : stocked.infinite);
      return new ResourceProcess<ResourceType>(rate > 0 ? max : stocked, rate);
    });

    return new Prosumer<ResourceType>(
      phelopment.type,
      ResourceProcessCollection.fromArray<ResourceType>(processes),
      phelopment.speed,
    );
  }

  /** how many times as much of a resource is produced, with all that the empire knows */
  private boostOf(resource: ResourceIdentifier): number {
    const { productionBoosts } = this.phormulae;
    return this.knowledge.reduce(
      (boost, { type, level }) => boost * (productionBoosts[type]?.[resource]?.at(level) ?? 1),
      1,
    );
  }

  upgradeCost(
    phelopment: Phelopment<ResourceType, PhelopmentType>,
  ): ResourceCollection<ResourceType> {
    return this.phormulae
      .requirementFor(phelopment.type)
      .getUpgradeCost(phelopment.level + 1) as ResourceCollection<ResourceType>;
  }

  downgradeCost(
    phelopment: Phelopment<ResourceType, PhelopmentType>,
  ): ResourceCollection<ResourceType> {
    return this.phormulae
      .requirementFor(phelopment.type)
      .getDowngradeCost(
        phelopment.level + 1,
        this.phormulae.downgradeCostDivisor,
      ) as ResourceCollection<ResourceType>;
  }

  /** the level no upgrade leads beyond, Infinity where the rules know none */
  highestLevel(type: PhelopmentIdentifier): number {
    return this.phormulae.requirements[type]?.highestLevel ?? Infinity;
  }

  /** what an upgrade needs beside its cost, and the levels do not reach */
  unmet(
    type: PhelopmentIdentifier,
    levelOf: (type: PhelopmentIdentifier) => number,
  ): Dependency<PhelopmentIdentifier>[] {
    return this.phormulae.requirements[type]?.unmet(levelOf) ?? [];
  }

  /**
   * What the next grade of a phelopment takes; undefined when there is none of that type, and for
   * an upgrade from its highest level
   * @param payer what stands on the planet that pays for a research; left out for a building
   * @param others what stands on each of the other planets, whose laboratories may help
   */
  estimate(
    type: PhelopmentIdentifier,
    grade: Grade,
    payer?: Built,
    others: readonly Built[] = [],
  ): Estimate<ResourceType> | undefined {
    const phelopment = this.phelopments.find((p) => p.type === type);
    if (!phelopment) return undefined;
    if (grade === 'up' && phelopment.level >= this.highestLevel(type)) return undefined;
    const cost = grade === 'up' ? this.upgradeCost(phelopment) : this.downgradeCost(phelopment);
    const ticksUntilAffordable = () => this.ticksUntilAffordable(cost);
    return {
      cost,
      duration: payer
        ? this.researchTime(cost, this.linked(type, payer, others))
        : this.buildTime(cost),
      get wait() {
        return ticksUntilAffordable();
      },
    };
  }

  /**
   * Build queue capacity from the Phormulae - evaluated at level 0 until a
   * phelopment drives it (robots/command center, M2); at least one slot
   */
  get queueSlots(): number {
    return Math.max(1, Math.floor(this.phormulae.queueSlots.at(0)));
  }

  /** whether no research goes on while a phelopment of this type changes its level */
  interruptsResearch(type: PhelopmentIdentifier): boolean {
    return this.phormulae.researchTime.interruptedBy?.includes(type) ?? false;
  }

  /** how many times as fast it builds as without anything that speeds it up */
  get buildSpeed(): number {
    return speedWith(this.phormulae.buildSpeed, this.phelopments);
  }

  protected buildTime(costs: ResourceCollection<ResourceType>): TimeUnit {
    const { buildTimeDivisor, untimedToBuild } = this.phormulae;
    return this.timeFor(costs, buildTimeDivisor * this.buildSpeed, untimedToBuild);
  }

  protected researchTime(costs: ResourceCollection<ResourceType>, payer: Built): TimeUnit {
    const { divisor, untimed, speed } = this.phormulae.researchTime;
    return this.timeFor(costs, divisor * speedWith(speed, payer), untimed);
  }

  /**
   * What stands on the planet that pays, its laboratory with the levels of those that the network
   * links to it: the highest that could research this themselves
   */
  private linked(type: PhelopmentIdentifier, payer: Built, others: readonly Built[]): Built {
    const { network } = this.phormulae.researchTime;
    const links = network ? levelIn(this.phelopments, network.technology) : 0;
    if (!network || links === 0) return payer;
    const { laboratory } = network;
    const asked = levelIn(this.phormulae.requirementFor(type).dependencies, laboratory);
    const help = others
      .map((built) => levelIn(built, laboratory))
      .filter((level) => level >= asked)
      .sort((a, b) => b - a)
      .slice(0, links)
      .reduce((sum, level) => sum + level, 0);
    return payer.map((built) =>
      built.type === laboratory ? { type: laboratory, level: built.level + help } : built,
    );
  }

  private timeFor(
    costs: ResourceCollection<ResourceType>,
    perTick: number,
    untimed: ResourceIdentifier[] = [],
  ): TimeUnit {
    const timed = costs.asArray.filter(({ type }) => !untimed.includes(type));
    const amount = timed.reduce((sum, resource) => sum + resource.amount, 0);
    return Math.max(this.phormulae.minBuildTime, Math.floor(amount / perTick));
  }

  fetch(cost: ResourceCollection<ResourceType>): Economy<ResourceType, PhelopmentType> {
    return this.new(this.resources.stock.fetch(cost), this.phelopments);
  }

  ticksUntilAffordable(cost: ResourceCollection<ResourceType>): number {
    if (this.resources.stock.isFetchable(cost)) {
      return 0;
    }
    const missing = this.resources.stock.getUnfetchable(cost);
    let maxTicks = 0;
    for (const res of missing.asArray) {
      const tableEntry = this.resources.productionTable.find((t) => t[0] === res.type);
      if (!tableEntry) return Infinity;
      const rate = tableEntry[1];
      if (rate <= 0) {
        return Infinity;
      }
      const stocked = this.stock.getByType(res.type)?.amount ?? 0;
      const ticks = Math.ceil((res.amount - stocked) / rate);
      if (ticks > maxTicks) {
        maxTicks = ticks;
      }
    }
    return maxTicks;
  }

  getResourceCalculation(
    resources: Stock<ResourceType>,
    phelopments: Phelopment<ResourceType, PhelopmentType>[],
  ): EnergyCalculation<ResourceType> {
    const prosumers = new ProsumerCollection(
      phelopments.map((phelopment) => {
        return this.prosumes(phelopment, resources);
      }),
    );
    return EnergyCalculation.newStock<ResourceType>(
      resources,
      prosumers,
      this.phormulae.rebalancingExponent,
    );
  }

  protected new(
    resources: Stock<ResourceType>,
    phelopments: Phelopment<ResourceType, PhelopmentType>[],
  ): Economy<ResourceType, PhelopmentType> {
    return new Economy(this.name, resources, phelopments, this.phormulae, this.knowledge);
  }

  /** the same economy in an empire that knows these technologies */
  knowing(knowledge: Built): Economy<ResourceType, PhelopmentType> {
    return new Economy(this.name, this.stock, this.phelopments, this.phormulae, knowledge);
  }

  /**
   * Adjust consumption of exhausted resources:
   * Halt phelopments
   */
  recalculationStrategy(
    stock: Stock<ResourceType>,
    factor: number,
    phelopments: Phelopment<ResourceType, PhelopmentType>[],
  ): Phelopment<ResourceType, PhelopmentType>[] {
    const prosumers = new ProsumerCollection<ResourceType>(
      phelopments.map((b) => this.prosumes(b, stock)),
    );
    const prosumption = factor < 1 ? prosumers.rebalancedResources(factor) : prosumers.reduced;
    const nextTickWithdrawal = prosumption.getNegativeResourcesFor(1);
    // if (stock.isFetchable(nextTickWithdrawal)) {
    //   return phelopments; // TODO how to cover this with a test?
    // }
    const missing = stock.getUnfetchable(nextTickWithdrawal);
    return phelopments.map((phelopment) => {
      const halt = missing.asArray.some((resource) =>
        this.prosumes(phelopment, stock).consumes(resource),
      );
      if (halt) {
        // console.warn(`Halting ${phelopment}`);
        // halt phelopment production if its prosumption includes consumption which can't be fulfilled
        return phelopment.disabled;
      }
      return phelopment;
    });
  }

  upgrade(phelopmentType: PhelopmentIdentifier): Economy<ResourceType, PhelopmentType> {
    return this.new(
      this.resources.stock,
      this.phelopments.map((phelopment: Phelopment<ResourceType, PhelopmentType>) => {
        if (phelopment.type === phelopmentType) {
          return phelopment.upgraded;
        }
        return phelopment;
      }),
    );
  }

  downgrade(phelopmentType: PhelopmentIdentifier): Economy<ResourceType, PhelopmentType> {
    return this.new(
      this.resources.stock,
      this.phelopments.map((phelopment: Phelopment<ResourceType, PhelopmentType>) => {
        if (phelopment.type === phelopmentType) {
          return phelopment.downgraded;
        }
        return phelopment;
      }),
    );
  }

  graded(type: PhelopmentIdentifier, grade: Grade): Economy<ResourceType, PhelopmentType> {
    return grade === 'up' ? this.upgrade(type) : this.downgrade(type);
  }

  named(name: string): Economy<ResourceType, PhelopmentType> {
    return new Economy(name, this.stock, this.phelopments, this.phormulae, this.knowledge);
  }

  /** whether its speed makes a difference */
  isRegulable(type: PhelopmentIdentifier): boolean {
    return Object.keys(this.phormulae.prosumptionFor(type)).length > 0;
  }

  regulated(type: PhelopmentIdentifier, speed: number): Economy<ResourceType, PhelopmentType> {
    return this.new(
      this.resources.stock,
      this.phelopments.map((phelopment) =>
        phelopment.type === type ? phelopment.at(speed) : phelopment,
      ),
    );
  }

  tick(cycles = 1): Economy<ResourceType, PhelopmentType> {
    let { resources, phelopments } = this;
    while (resources.validFor < cycles) {
      const advanceCycles = resources.validFor;
      cycles -= advanceCycles;
      resources = resources.calculate(advanceCycles);
      phelopments = this.recalculationStrategy(
        resources.stock,
        resources.balanceFactor,
        phelopments,
      );
      resources = this.getResourceCalculation(resources.stock, phelopments);
      if (!resources.validFor) {
        throw new Error('Invalid resource (re)calculation');
      }
    }

    resources = resources.calculate(cycles);
    return this.new(resources.stock, phelopments);
  }

  toString(): string {
    return `${this.name} (${this.resources.toString()}) [${this.phelopments.join(', ')}]`;
  }

  toJSON(): EconomyJSON<ResourceType, PhelopmentType> {
    return {
      name: this.name,
      stock: this.resources.stock.toJSON(),
      phelopments: this.phelopments.map((b) => b.toJSON()),
    };
  }
}
