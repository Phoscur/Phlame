import {
  Phelopment,
  PhelopmentRequirement,
  Phormula,
  ResourceCollection,
  Stock,
  type Dependency,
  type PhelopmentJSON,
  type ProsumptionLookup,
  type RequirementLookup,
} from '@phlame/engine';
import {
  ResourceTypes,
  EnergyTypes,
  MetallicResource,
  CrystallineResource,
  LiquidResource,
  zeroResources,
  resourcePhormulae,
} from './resources';

export type Resources = ResourceTypes | EnergyTypes;
export type PhelopmentIdentifier = keyof typeof phelopments;

/**
 * A first limit, as far as the scenes are drawn and well inside int32 prices. It is meant to rise
 * with the game, and saves move along when it does (ADR 0024).
 */
const highestLevels = {
  'mine-metallic': 40,
  'mine-crystalline': 35,
  'mine-liquid': 35,
  'power-solar': 40,
  lab: 12,
  robotics: 12,
  nanites: 8,
  'tech-energy': 12,
  'tech-computer': 12,
};

const metal = (amount: number) => new MetallicResource(amount);
const crystal = (amount: number) => new CrystallineResource(amount);
const liquid = (amount: number) => new LiquidResource(amount);

const requirement = (
  type: keyof typeof highestLevels,
  costs: (MetallicResource | CrystallineResource | LiquidResource)[],
  costFactor: number,
  dependencies: Dependency<PhelopmentIdentifier>[] = [],
) =>
  new PhelopmentRequirement<Resources, PhelopmentIdentifier>(
    type,
    ResourceCollection.fromArray<Resources>(costs),
    costFactor,
    dependencies,
    highestLevels[type],
  );

export const requirements: RequirementLookup<Resources, PhelopmentIdentifier> = {
  'mine-metallic': requirement('mine-metallic', [metal(60), crystal(15)], 1.5),
  'mine-crystalline': requirement('mine-crystalline', [metal(48), crystal(24)], 1.6),
  'mine-liquid': requirement('mine-liquid', [metal(225), crystal(75)], 1.5),
  'power-solar': requirement('power-solar', [metal(75), crystal(30)], 1.5),
  lab: requirement('lab', [metal(200), crystal(400), liquid(200)], 2),
  robotics: requirement('robotics', [metal(400), crystal(120), liquid(200)], 2),
  nanites: requirement('nanites', [metal(1_000_000), crystal(500_000), liquid(100_000)], 2, [
    { type: 'robotics', level: 10 },
    { type: 'tech-computer', level: 10 },
  ]),
  'tech-energy': requirement('tech-energy', [crystal(800), liquid(400)], 2, [
    { type: 'lab', level: 1 },
  ]),
  'tech-computer': requirement('tech-computer', [crystal(800), liquid(400)], 2, [
    { type: 'lab', level: 4 },
  ]),
};

export const prosumptions: ProsumptionLookup<Resources, PhelopmentIdentifier> = {
  null: {},
  'mine-metallic': {
    [ResourceTypes.Metallic]: Phormula.polynomial(30),
    [EnergyTypes.Electricity]: Phormula.polynomial(-10),
  },
  'mine-crystalline': {
    [ResourceTypes.Crystalline]: Phormula.polynomial(20),
    [EnergyTypes.Electricity]: Phormula.polynomial(-10),
  },
  'mine-liquid': {
    [ResourceTypes.Liquid]: Phormula.polynomial(10),
    [EnergyTypes.Electricity]: Phormula.polynomial(-10),
  },
  'power-solar': {
    [EnergyTypes.Electricity]: Phormula.polynomial(20),
  },
  lab: {},
  robotics: {},
  nanites: {},
  'tech-energy': {},
  'tech-computer': {},
};

/** ADR 0027 */
const buildSpeed = {
  robotics: Phormula.linear(1, 1),
  nanites: Phormula.power(2),
};

/** ADR 0028 */
const researchTime = {
  divisor: 1000 / 60,
  untimed: [ResourceTypes.Liquid],
  speed: { lab: Phormula.linear(1, 1) },
};

/**
 * The game's complete Phormulae (ADR 0014/0015): types + requirements + prosumptions.
 * Passed explicitly into every Economy (EngineFactory, services) - no global (ADR 0014).
 */
export const phormulae = resourcePhormulae
  .withRequirements(requirements)
  .withProsumptions(prosumptions)
  .with({ buildSpeed, researchTime });

const phelopment =
  <Type extends string>(type: Type) =>
  (level?: number, speed?: number) =>
    new Phelopment<Resources, Type>(type, level, speed);

export const phelopments = {
  null: phelopment('null'),
  'mine-metallic': phelopment('mine-metallic'),
  'mine-crystalline': phelopment('mine-crystalline'),
  'mine-liquid': phelopment('mine-liquid'),
  'power-solar': phelopment('power-solar'),
  lab: phelopment('lab'),
  robotics: phelopment('robotics'),
  nanites: phelopment('nanites'),
  'tech-energy': phelopment('tech-energy'),
  'tech-computer': phelopment('tech-computer'),
} as const;

export const defaultPhelopments: Phelopment<Resources, PhelopmentIdentifier>[] = [
  phelopments['mine-metallic'](1),
  phelopments['mine-crystalline'](1),
  phelopments['mine-liquid'](0),
  phelopments['power-solar'](1),
  phelopments.lab(0),
  phelopments.robotics(0),
  phelopments.nanites(0),
];

/** what an empire can research, before it has */
export const defaultTechnologies: Phelopment<Resources, PhelopmentIdentifier>[] = [
  phelopments['tech-energy'](0),
  phelopments['tech-computer'](0),
];

export const isTechnology = (type: string) =>
  defaultTechnologies.some((technology) => technology.type === type);

export const emptyStock = new Stock<ResourceTypes>(zeroResources);

export class PhelopmentFactory {
  fromJSON({
    type,
    level,
    speed,
  }: PhelopmentJSON<PhelopmentIdentifier>): Phelopment<Resources, PhelopmentIdentifier> {
    return phelopments[type] ? phelopments[type](level, speed) : phelopments.null(level, speed);
  }
}
