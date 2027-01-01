import { describe, expect, it } from 'vite-plus/test';
import { empireWith, type Levels } from './fixtures/rich-empire';
import { boostsOf, nextLevel, rates, unmetFor } from './next-level';
import {
  defaultTechnologies,
  pace,
  phormulae,
  requirements,
  type PhelopmentIdentifier,
} from './phelopments';

const INT32 = 2 ** 31 - 1;

/** metal, crystal and liquid of level 1 */
const original: [PhelopmentIdentifier, number[], Levels][] = [
  ['tech-laser', [200, 100, 0], { lab: 1, 'tech-energy': 2 }],
  ['tech-ion', [1000, 300, 100], { lab: 4, 'tech-energy': 4, 'tech-laser': 5 }],
  ['tech-shielding', [200, 600, 0], { lab: 6, 'tech-energy': 3 }],
  [
    'tech-plasma',
    [2000, 4000, 1000],
    { lab: 4, 'tech-energy': 8, 'tech-laser': 10, 'tech-ion': 5 },
  ],
  ['tech-hyperspace', [0, 4000, 2000], { lab: 7, 'tech-energy': 5, 'tech-shielding': 5 }],
  [
    'tech-network',
    [240_000, 400_000, 160_000],
    { lab: 10, 'tech-computer': 8, 'tech-hyperspace': 8 },
  ],
];

describe('a technology of the original', () => {
  it.each(original)('%s has its price and its needs', (type, price, needs) => {
    const { planet } = empireWith({ ...needs });
    const { cost } = nextLevel(planet, type)!;
    const amounts = new Map(cost.asArray.map((resource) => [`${resource.type}`, resource.amount]));
    expect(['metallic', 'crystalline', 'liquid'].map((of) => amounts.get(of) ?? 0)).toEqual(price);
    expect(requirements[type]!.costFactor).toBe(2);

    expect(unmetFor(planet, type)).toEqual([]);
    const { planet: bare } = empireWith({ lab: 0 });
    expect(unmetFor(bare, type)).toEqual(
      Object.entries(needs).map(([needed, level]) => ({ type: needed, level })),
    );
  });

  it.each(defaultTechnologies.map(({ type }) => type))(
    '%s has a price at its highest level that an amount can hold',
    (type) => {
      const { highestLevel } = requirements[type]!;
      const { cost } = nextLevel(empireWith({ lab: 12, [type]: highestLevel - 1 }).planet, type)!;
      for (const { amount } of cost.asArray) expect(amount).toBeLessThan(INT32 / 2);
    },
  );
});

describe('plasma', () => {
  const mines = ['mine-metallic', 'mine-crystalline', 'mine-liquid'] as const;
  const yieldOf = (planet: ReturnType<typeof empireWith>['planet'], mine: (typeof mines)[number]) =>
    rates(planet, mine, 20).find(([, rate]) => rate > 0)![1];
  const levels = { lab: 4, 'tech-energy': 8, 'tech-laser': 10, 'tech-ion': 5 };

  it('raises what each mine gives by the share of the original', () => {
    const { planet: before } = empireWith({ lab: 1 });
    const { planet: after } = empireWith({ lab: 1, 'tech-plasma': 10 });
    const shares = mines.map((mine) => yieldOf(after, mine) / yieldOf(before, mine));
    [1.1, 1.066, 1.033].forEach((share, i) => expect(shares[i]).toBeCloseTo(share, 3));
    expect(boostsOf('tech-plasma').map(([, share]) => share.toFixed(4))).toEqual([
      '0.0100',
      '0.0066',
      '0.0033',
    ]);
    expect(boostsOf('tech-ion')).toEqual([]);
  });

  it('gives nobody more energy, and takes no more either', () => {
    const energyOf = (level: number) => {
      const { planet } = empireWith({ lab: 1, 'tech-plasma': level });
      return (['mine-metallic', 'power-solar', 'power-fusion'] as const).map((type) =>
        rates(planet, type, 20).find(([resource]) => resource === 'energy'),
      );
    };
    expect(energyOf(10)).toEqual(energyOf(0));
    expect(Object.keys(phormulae.productionBoosts)).toEqual(['tech-plasma']);
  });

  it('counts from the tick at which it is known, and a replay agrees', () => {
    const { universe, genesis, empire, planet, order } = empireWith({
      ...levels,
      'mine-metallic': 20,
      'power-solar': 30,
    });
    const metal = () => planet.productionTable.find(([type]) => type === 'metallic')![1];
    const before = metal();
    order('tech-plasma');
    const [{ completeAt }] = empire.research!.queue;
    empire.update(completeAt - 1);
    expect(metal()).toBe(before);
    empire.update(completeAt);
    expect(metal() / before).toBeCloseTo(1.01, 3);
    expect(universe.prove(genesis, empire).ok).toBe(true);
  });
});

describe('the research network', () => {
  const planets = ['P', 'Q', 'R', 'S'];
  const timeWith = (network: number, count = planets.length) =>
    nextLevel(
      empireWith({ lab: 7, 'tech-energy': 3, 'tech-network': network }, planets.slice(0, count))
        .planet,
      'tech-energy',
    )!.duration;
  const crystalOfLevel4 = 800 * 2 ** 3;
  const timeOf = (laboratories: number) =>
    Math.floor(((crystalOfLevel4 / (1000 * (1 + laboratories))) * 60) / pace.research);

  it('adds the level of one more laboratory with each level', () => {
    expect([0, 1, 2, 3, 4].map((level) => timeWith(level))).toEqual(
      [7, 14, 21, 28, 28].map((sum) => Math.max(phormulae.minBuildTime, timeOf(sum))),
    );
    expect(timeWith(3, 1)).toBe(timeWith(0, 1));
  });

  it('takes the time that the card said, and a replay agrees', () => {
    const { universe, genesis, empire, planet, order } = empireWith(
      { lab: 7, 'tech-energy': 6, 'tech-network': 2 },
      planets,
    );
    const { duration } = nextLevel(planet, 'tech-energy')!;
    order('tech-energy');
    empire.update(empire.lastTick + 100_000);
    const [started, completed] = empire.research!.echoes;
    expect(completed.at - started.at).toBe(duration);
    expect(universe.prove(genesis, empire).ok).toBe(true);
  });
});
