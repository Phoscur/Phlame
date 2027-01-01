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
  'power-fusion': 20,
  lab: 12,
  robotics: 12,
  nanites: 8,
  'tech-energy': 12,
  'tech-computer': 12,
  'tech-laser': 12,
  'tech-ion': 12,
  'tech-shielding': 12,
  'tech-plasma': 12,
  'tech-hyperspace': 12,
  'tech-network': 10,
  'tech-astrophysics': 15,
};

type Price = (factor: number) => MetallicResource | CrystallineResource | LiquidResource;

/** the engine charges `cost * factor ** level`, so what it is given lies one step below level 1 */
const stepBelow = (amount: number, factor: number) => Math.round(amount / factor);
const metal =
  (amount: number): Price =>
  (factor) =>
    new MetallicResource(stepBelow(amount, factor));
const crystal =
  (amount: number): Price =>
  (factor) =>
    new CrystallineResource(stepBelow(amount, factor));
const liquid =
  (amount: number): Price =>
  (factor) =>
    new LiquidResource(stepBelow(amount, factor));

/** @param prices of level 1 */
const requirement = (
  type: keyof typeof highestLevels,
  prices: Price[],
  costFactor: number,
  dependencies: Dependency<PhelopmentIdentifier>[] = [],
) =>
  new PhelopmentRequirement<Resources, PhelopmentIdentifier>(
    type,
    ResourceCollection.fromArray<Resources>(prices.map((price) => price(costFactor))),
    costFactor,
    dependencies,
    highestLevels[type],
  );

export const requirements: RequirementLookup<Resources, PhelopmentIdentifier> = {
  'mine-metallic': requirement('mine-metallic', [metal(60), crystal(15)], 1.5),
  'mine-crystalline': requirement('mine-crystalline', [metal(48), crystal(24)], 1.6),
  'mine-liquid': requirement('mine-liquid', [metal(225), crystal(75)], 1.5),
  'power-solar': requirement('power-solar', [metal(75), crystal(30)], 1.5),
  'power-fusion': requirement('power-fusion', [metal(900), crystal(360), liquid(180)], 1.8, [
    { type: 'mine-liquid', level: 5 },
    { type: 'tech-energy', level: 3 },
  ]),
  lab: requirement('lab', [metal(200), crystal(400), liquid(200)], 2),
  robotics: requirement('robotics', [metal(400), crystal(120), liquid(200)], 2),
  nanites: requirement('nanites', [metal(1_000_000), crystal(500_000), liquid(100_000)], 2, [
    { type: 'robotics', level: 10 },
    { type: 'tech-computer', level: 10 },
  ]),
  'tech-energy': requirement('tech-energy', [crystal(800), liquid(400)], 2, [
    { type: 'lab', level: 1 },
  ]),
  'tech-computer': requirement('tech-computer', [crystal(400), liquid(600)], 2, [
    { type: 'lab', level: 1 },
  ]),
  'tech-laser': requirement('tech-laser', [metal(200), crystal(100)], 2, [
    { type: 'lab', level: 1 },
    { type: 'tech-energy', level: 2 },
  ]),
  'tech-ion': requirement('tech-ion', [metal(1000), crystal(300), liquid(100)], 2, [
    { type: 'lab', level: 4 },
    { type: 'tech-energy', level: 4 },
    { type: 'tech-laser', level: 5 },
  ]),
  'tech-shielding': requirement('tech-shielding', [metal(200), crystal(600)], 2, [
    { type: 'lab', level: 6 },
    { type: 'tech-energy', level: 3 },
  ]),
  'tech-plasma': requirement('tech-plasma', [metal(2000), crystal(4000), liquid(1000)], 2, [
    { type: 'lab', level: 4 },
    { type: 'tech-energy', level: 8 },
    { type: 'tech-laser', level: 10 },
    { type: 'tech-ion', level: 5 },
  ]),
  'tech-hyperspace': requirement('tech-hyperspace', [crystal(4000), liquid(2000)], 2, [
    { type: 'lab', level: 7 },
    { type: 'tech-energy', level: 5 },
    { type: 'tech-shielding', level: 5 },
  ]),
  'tech-network': requirement(
    'tech-network',
    [metal(240_000), crystal(400_000), liquid(160_000)],
    2,
    [
      { type: 'lab', level: 10 },
      { type: 'tech-computer', level: 8 },
      { type: 'tech-hyperspace', level: 8 },
    ],
  ),
  'tech-astrophysics': requirement(
    'tech-astrophysics',
    [metal(4000), crystal(8000), liquid(4000)],
    1.75,
    [
      { type: 'lab', level: 3 },
      { type: 'tech-energy', level: 1 },
    ],
  ),
};

const growing = (coefficient: number) => Phormula.compound(coefficient, 1.1);

export const prosumptions: ProsumptionLookup<Resources, PhelopmentIdentifier> = {
  null: {},
  'mine-metallic': {
    [ResourceTypes.Metallic]: growing(30),
    [EnergyTypes.Electricity]: growing(-10),
  },
  'mine-crystalline': {
    [ResourceTypes.Crystalline]: growing(20),
    [EnergyTypes.Electricity]: growing(-10),
  },
  'mine-liquid': {
    [ResourceTypes.Liquid]: growing(10),
    [EnergyTypes.Electricity]: growing(-20),
  },
  'power-solar': {
    [EnergyTypes.Electricity]: growing(20),
  },
  'power-fusion': {
    [ResourceTypes.Liquid]: Phormula.compound(-10, 1.1),
    [EnergyTypes.Electricity]: Phormula.compound(30, 1.05, { type: 'tech-energy', step: 0.01 }),
  },
  lab: {},
  robotics: {},
  nanites: {},
  'tech-energy': {},
  'tech-computer': {},
  'tech-laser': {},
  'tech-ion': {},
  'tech-shielding': {},
  'tech-plasma': {},
  'tech-hyperspace': {},
  'tech-network': {},
  'tech-astrophysics': {},
};

/** how many times as fast as the original it goes; balancing, and shown in the menu */
export const pace = { building: 5, research: 5 };

/** which part of a price takes time; what does not is paid all the same (ADR 0027, 0028) */
export const takesTime: Record<'building' | 'research', Record<ResourceTypes, boolean>> = {
  building: { metallic: true, crystalline: true, liquid: false },
  research: { metallic: true, crystalline: true, liquid: false },
};
const untimed = (counts: Record<ResourceTypes, boolean>) =>
  Object.values(ResourceTypes).filter((type) => !counts[type]);

/** what the original builds in an hour, which is 60 ticks here */
const buildTimeDivisor = (2500 / 60) * pace.building;

/** ADR 0027 */
const buildSpeed = {
  robotics: Phormula.linear(1, 1),
  nanites: Phormula.power(2),
};

/** ADR 0028 */
const researchTime = {
  divisor: (1000 / 60) * pace.research,
  untimed: untimed(takesTime.research),
  speed: { lab: Phormula.linear(1, 1) },
  interruptedBy: ['lab'],
  network: { technology: 'tech-network', laboratory: 'lab' },
};

/** ADR 0031 */
const productionBoosts = {
  'tech-plasma': {
    [ResourceTypes.Metallic]: Phormula.linear(1, 0.01),
    [ResourceTypes.Crystalline]: Phormula.linear(1, 0.0066),
    [ResourceTypes.Liquid]: Phormula.linear(1, 0.0033),
  },
};

/** ADR 0034 */
const colonies = {
  technology: 'tech-astrophysics',
  planets: Phormula.linear(1.5, 0.5),
  cost: ResourceCollection.fromArray<Resources>([
    new MetallicResource(10_000),
    new CrystallineResource(20_000),
    new LiquidResource(10_000),
  ]),
};

/**
 * The game's complete Phormulae (ADR 0014/0015): types + requirements + prosumptions.
 * Passed explicitly into every Economy (EngineFactory, services) - no global (ADR 0014).
 */
export const phormulae = resourcePhormulae
  .withRequirements(requirements)
  .withProsumptions(prosumptions)
  .with({
    buildTimeDivisor,
    minBuildTime: 1,
    buildSpeed,
    untimedToBuild: untimed(takesTime.building),
    researchTime,
    productionBoosts,
    colonies,
  });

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
  'power-fusion': phelopment('power-fusion'),
  lab: phelopment('lab'),
  robotics: phelopment('robotics'),
  nanites: phelopment('nanites'),
  'tech-energy': phelopment('tech-energy'),
  'tech-computer': phelopment('tech-computer'),
  'tech-laser': phelopment('tech-laser'),
  'tech-ion': phelopment('tech-ion'),
  'tech-shielding': phelopment('tech-shielding'),
  'tech-plasma': phelopment('tech-plasma'),
  'tech-hyperspace': phelopment('tech-hyperspace'),
  'tech-network': phelopment('tech-network'),
  'tech-astrophysics': phelopment('tech-astrophysics'),
} as const;

export const defaultPhelopments: Phelopment<Resources, PhelopmentIdentifier>[] = [
  phelopments['mine-metallic'](1),
  phelopments['mine-crystalline'](1),
  phelopments['mine-liquid'](0),
  phelopments['power-solar'](1),
  phelopments['power-fusion'](0),
  phelopments.lab(0),
  phelopments.robotics(0),
  phelopments.nanites(0),
];

/** what an empire can research, before it has */
export const defaultTechnologies: Phelopment<Resources, PhelopmentIdentifier>[] = [
  phelopments['tech-energy'](0),
  phelopments['tech-computer'](0),
  phelopments['tech-laser'](0),
  phelopments['tech-ion'](0),
  phelopments['tech-shielding'](0),
  phelopments['tech-plasma'](0),
  phelopments['tech-hyperspace'](0),
  phelopments['tech-network'](0),
  phelopments['tech-astrophysics'](0),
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
