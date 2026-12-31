import type { ResourceIdentifier, ResourceJSON } from './resources/Resource';
import type { ResourceCollection } from './resources/ResourceCollection';
import type { ProsumerIdentifier } from './resources/Prosumer';
import type { PhelopmentRequirement, PhelopmentRequirementJSON } from './PhelopmentRequirement';
import { Phormula, type PhormulaJSON } from './Phormula';
import { phingerprint } from './Phingerprint';

export enum BaseResources {
  Null = 'null', // no plural
  Energy = 'energy', // no plural, very special
}

export type PhelopmentIdentifier = ProsumerIdentifier;

export type ProsumptionEntries<Types extends ResourceIdentifier> = {
  [Type in Types]?: Phormula;
};

export type ProsumptionLookup<
  ResourceType extends ResourceIdentifier,
  PhelopmentType extends PhelopmentIdentifier,
> = {
  [Type in PhelopmentType]?: ProsumptionEntries<ResourceType>;
};

export type RequirementLookup<
  ResourceType extends ResourceIdentifier,
  PhelopmentType extends PhelopmentIdentifier,
> = {
  [Type in PhelopmentType]?: PhelopmentRequirement<ResourceType, PhelopmentType>;
};

/** how many times as fast a planet builds with a phelopment at its level */
export type SpeedLookup<PhelopmentType extends PhelopmentIdentifier> = {
  [Type in PhelopmentType]?: Phormula;
};

/** how long a research takes, which no factory shortens (ADR 0028) */
export interface ResearchTime {
  /** what a tick is worth, like `buildTimeDivisor` for buildings */
  divisor: number;
  /** what a research may cost without taking longer for it */
  untimed: ResourceIdentifier[];
  /** how many times as fast it goes with a phelopment of the planet that pays; several multiply */
  speed: SpeedLookup<PhelopmentIdentifier>;
  /**
   * a research stands still while one of these changes its level on the planet that pays (ADR 0028);
   * left out where nothing interrupts it
   */
  interruptedBy?: PhelopmentIdentifier[];
  /** what lets laboratories of other planets help (ADR 0031); left out where nothing does */
  network?: ResearchNetwork;
}

/** each level of the technology links one more laboratory to that of the planet that pays */
export interface ResearchNetwork {
  technology: PhelopmentIdentifier;
  laboratory: PhelopmentIdentifier;
}

/** how an empire comes to more planets (ADR 0034) */
export interface ColonyRules {
  /** the technology that says how many planets an empire may have */
  technology: PhelopmentIdentifier;
  /** as many as that at its level, rounded down */
  planets: Phormula;
  cost: ResourceCollection<ResourceIdentifier>;
}

export interface PhormulaeJSON {
  resourceTypes: ResourceIdentifier[];
  energyTypes: ResourceIdentifier[];
  buildTimeDivisor: number;
  downgradeCostDivisor: number;
  rebalancingExponent: number;
  minBuildTime: number;
  queueSlots: PhormulaJSON;
  researchSlots: PhormulaJSON;
  buildSpeed: Partial<Record<PhelopmentIdentifier, PhormulaJSON>>;
  untimedToBuild?: ResourceIdentifier[];
  researchTime: Omit<ResearchTime, 'speed'> & {
    speed: Partial<Record<PhelopmentIdentifier, PhormulaJSON>>;
  };
  requirements: Partial<Record<PhelopmentIdentifier, PhelopmentRequirementJSON>>;
  prosumptions: PhormulasByResource;
  productionBoosts: PhormulasByResource;
  colonies?: {
    technology: PhelopmentIdentifier;
    planets: PhormulaJSON;
    cost: ResourceJSON<ResourceIdentifier>[];
  };
}

type PhormulasByResource = Partial<
  Record<PhelopmentIdentifier, Partial<Record<ResourceIdentifier, PhormulaJSON>>>
>;

const byResourceToJSON = (
  lookup: ProsumptionLookup<ResourceIdentifier, PhelopmentIdentifier>,
): PhormulasByResource =>
  Object.fromEntries(
    Object.entries(lookup).map(([type, entries]) => [
      type,
      Object.fromEntries(
        Object.entries(entries ?? {}).map(([resource, phormula]) => [
          resource,
          (phormula as Phormula).toJSON(),
        ]),
      ),
    ]),
  );

const speedsToJSON = (speeds: SpeedLookup<PhelopmentIdentifier>) =>
  Object.fromEntries(
    Object.entries(speeds).map(([type, phormula]) => [type, phormula?.toJSON()]),
  ) as Partial<Record<PhelopmentIdentifier, PhormulaJSON>>;

type Rules = Pick<
  Phormulae,
  | 'resourceTypes'
  | 'energyTypes'
  | 'buildTimeDivisor'
  | 'downgradeCostDivisor'
  | 'rebalancingExponent'
  | 'minBuildTime'
  | 'queueSlots'
  | 'requirements'
  | 'prosumptions'
  | 'researchSlots'
  | 'buildSpeed'
  | 'researchTime'
  | 'productionBoosts'
  | 'colonies'
  | 'untimedToBuild'
>;

/**
 * Phormulae - the game rules as data (ADR 0014/0015); a universe's formula collection
 * (plural of Phormula, in the Ph tradition of Phlame).
 * Carries the type registries, tuning constants, phelopment requirements and prosumption
 * Phormulae which historically lived as mutable statics and per-Phelopment lookups.
 * Immutable like every value object: registration returns a new instance.
 * A universe is identified by the hash of the canonical `toJSON()` form (ADR 0011).
 *
 * Deliberately data-only with no runtime imports from the engine's compute layers:
 * the rule document must not import its interpreter (Economy) - see ADR 0015.
 */
export class Phormulae {
  readonly resourceTypes: ResourceIdentifier[];
  readonly energyTypes: ResourceIdentifier[];

  constructor(
    resourceTypes: ResourceIdentifier[] = [],
    energyTypes: ResourceIdentifier[] = [],
    readonly buildTimeDivisor = 2500 / 60,
    readonly downgradeCostDivisor = 2,
    readonly rebalancingExponent = 1.1,
    readonly minBuildTime = 2,
    // build queue capacity - a Phormula so it can grow with a phelopment level later
    // (robots/command center, M2); evaluated at level 0 until something drives it
    readonly queueSlots: Phormula = Phormula.constant(5),
    readonly requirements: RequirementLookup<ResourceIdentifier, PhelopmentIdentifier> = {},
    readonly prosumptions: ProsumptionLookup<ResourceIdentifier, PhelopmentIdentifier> = {},
    /** how many researches an empire may order at a time, the running one included */
    readonly researchSlots: Phormula = Phormula.constant(1),
    /** what shortens the build times of a planet (ADR 0027); several multiply */
    readonly buildSpeed: SpeedLookup<PhelopmentIdentifier> = {},
    readonly researchTime: ResearchTime = { divisor: 2500 / 60, untimed: [], speed: {} },
    /** how many times as much of a resource a planet produces with a technology (ADR 0031) */
    readonly productionBoosts: ProsumptionLookup<ResourceIdentifier, PhelopmentIdentifier> = {},
    /** left out where an empire keeps the planets it was born with */
    readonly colonies?: ColonyRules,
    /**
     * what a building may cost without taking longer for it, like `untimed` for research; left out
     * where all of a price takes time
     */
    readonly untimedToBuild?: ResourceIdentifier[],
  ) {
    // the Null type is an engine invariant (constructor fallback), not a balancing choice
    this.resourceTypes = resourceTypes.includes(BaseResources.Null)
      ? resourceTypes
      : [BaseResources.Null, ...resourceTypes];
    this.energyTypes = energyTypes.includes(BaseResources.Null)
      ? energyTypes
      : [BaseResources.Null, ...energyTypes];
  }

  /** the same rules but for the ones that are named */
  with(changes: Partial<Rules>): Phormulae {
    const rules: Rules = { ...this, ...changes };
    return new Phormulae(
      rules.resourceTypes,
      rules.energyTypes,
      rules.buildTimeDivisor,
      rules.downgradeCostDivisor,
      rules.rebalancingExponent,
      rules.minBuildTime,
      rules.queueSlots,
      rules.requirements,
      rules.prosumptions,
      rules.researchSlots,
      rules.buildSpeed,
      rules.researchTime,
      rules.productionBoosts,
      rules.colonies,
      rules.untimedToBuild,
    );
  }

  withResourceTypes(...types: ResourceIdentifier[]): Phormulae {
    return this.with({ resourceTypes: [...this.resourceTypes, ...types] });
  }

  withEnergyTypes(...types: ResourceIdentifier[]): Phormulae {
    return this.with({ energyTypes: [...this.energyTypes, ...types] });
  }

  withRequirements<R extends ResourceIdentifier, B extends PhelopmentIdentifier>(
    requirements: RequirementLookup<R, B>,
  ): Phormulae {
    return this.with({ requirements });
  }

  withProsumptions<R extends ResourceIdentifier, B extends PhelopmentIdentifier>(
    prosumptions: ProsumptionLookup<R, B>,
  ): Phormulae {
    return this.with({ prosumptions });
  }

  /** the rules as the empire's own queue of technologies goes by them (ADR 0026) */
  get forResearch(): Phormulae {
    return this.with({ queueSlots: this.researchSlots });
  }

  /**
   * @throws on unknown phelopment types - rules must be complete
   */
  requirementFor(
    type: PhelopmentIdentifier,
  ): PhelopmentRequirement<ResourceIdentifier, PhelopmentIdentifier> {
    const requirement = this.requirements[type];
    if (!requirement) {
      throw new Error(`Unknown phelopment requirement, PhelopmentType: ${type}`);
    }
    return requirement;
  }

  /**
   * Prosumption Phormulae of a phelopment type (empty for unknown types - not every
   * phelopment produces or consumes)
   */
  prosumptionFor(type: PhelopmentIdentifier): ProsumptionEntries<ResourceIdentifier> {
    return this.prosumptions[type] ?? {};
  }

  /**
   * The universe's Phingerprint (ADR 0011): the content hash of these rules.
   * A universe is identified by it; changing any rule changes the Phingerprint.
   * The type registries are hashed as *sets* (sorted) - listing the same types in a
   * different order is the same universe. Cost arrays inside requirements stay ordered.
   */
  get phingerprint(): string {
    const json = this.toJSON();
    return phingerprint({
      ...json,
      resourceTypes: [...json.resourceTypes].sort(),
      energyTypes: [...json.energyTypes].sort(),
    });
  }

  toString(): string {
    return `Phormulae[${this.resourceTypes.join(', ')}|${this.energyTypes.join(', ')}]`;
  }

  /**
   * Canonical serialization - the future universe rules hash (ADR 0011) hashes this
   */
  toJSON(): PhormulaeJSON {
    const {
      resourceTypes,
      energyTypes,
      buildTimeDivisor,
      downgradeCostDivisor,
      rebalancingExponent,
      minBuildTime,
    } = this;
    return {
      resourceTypes,
      energyTypes,
      buildTimeDivisor,
      downgradeCostDivisor,
      rebalancingExponent,
      minBuildTime,
      queueSlots: this.queueSlots.toJSON(),
      researchSlots: this.researchSlots.toJSON(),
      buildSpeed: speedsToJSON(this.buildSpeed),
      ...(this.untimedToBuild && { untimedToBuild: this.untimedToBuild }),
      researchTime: { ...this.researchTime, speed: speedsToJSON(this.researchTime.speed) },
      requirements: Object.fromEntries(
        Object.entries(this.requirements).map(([type, requirement]) => [
          type,
          requirement?.toJSON(),
        ]),
      ),
      prosumptions: byResourceToJSON(this.prosumptions),
      productionBoosts: byResourceToJSON(this.productionBoosts),
      ...(this.colonies && {
        colonies: {
          technology: this.colonies.technology,
          planets: this.colonies.planets.toJSON(),
          cost: this.colonies.cost.toJSON(),
        },
      }),
    };
  }
}
