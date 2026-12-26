import { describe, expect, it } from 'vite-plus/test';
import { empireWith } from './fixtures/rich-empire';
import { nextLevel, rates, unmetFor } from './next-level';
import type { PhelopmentIdentifier } from './phelopments';

/** metal, crystal and liquid of level 1, and the factor of each further level */
const prices: [PhelopmentIdentifier, number[], number][] = [
  ['mine-metallic', [60, 15, 0], 1.5],
  ['mine-crystalline', [48, 24, 0], 1.6],
  ['mine-liquid', [225, 75, 0], 1.5],
  ['power-solar', [75, 30, 0], 1.5],
  ['power-fusion', [900, 360, 180], 1.8],
  ['lab', [200, 400, 200], 2],
  ['robotics', [400, 120, 200], 2],
  ['nanites', [1_000_000, 500_000, 100_000], 2],
  ['tech-energy', [0, 800, 400], 2],
  ['tech-computer', [0, 400, 600], 2],
  ['tech-laser', [200, 100, 0], 2],
  ['tech-ion', [1000, 300, 100], 2],
  ['tech-shielding', [200, 600, 0], 2],
  ['tech-plasma', [2000, 4000, 1000], 2],
  ['tech-hyperspace', [0, 4000, 2000], 2],
  ['tech-network', [240_000, 400_000, 160_000], 2],
];

const grown = { lab: 1, 'mine-liquid': 5, 'tech-energy': 3 };
const costOf = (type: PhelopmentIdentifier, level: number) => {
  const { cost } = nextLevel(empireWith({ ...grown, [type]: level - 1 }).planet, type)!;
  const amounts = new Map(cost.asArray.map((resource) => [`${resource.type}`, resource.amount]));
  return ['metallic', 'crystalline', 'liquid'].map((resource) => amounts.get(resource) ?? 0);
};

describe('the numbers of the original', () => {
  it.each(prices)('%s costs what it costs there, at every level', (type, first, factor) => {
    expect(costOf(type, 1)).toEqual(first);
    for (const level of [2, 5, 8]) {
      const paid = costOf(type, level);
      first.forEach((amount, i) =>
        expect(Math.abs(paid[i] - amount * factor ** (level - 1))).toBeLessThan(1),
      );
    }
  });

  it.each([
    ['mine-metallic', 30, -10],
    ['mine-crystalline', 20, -10],
    ['mine-liquid', 10, -20],
    ['power-solar', 0, 20],
  ] as const)('%s yields and takes what it does there', (type, yields, energy) => {
    const { planet } = empireWith({ lab: 0 });
    for (const level of [1, 10, 25]) {
      const at = (coefficient: number) => Math.round(coefficient * level * 1.1 ** level);
      const given = rates(planet, type, level);
      expect(given.find(([resource]) => resource === 'energy')![1]).toBe(at(energy));
      expect(given.find(([resource]) => resource !== 'energy')?.[1] ?? 0).toBe(at(yields));
    }
  });

  it('asks for the first laboratory only before the computer technology', () => {
    const { planet } = empireWith({ lab: 0 });
    expect(unmetFor(planet, 'tech-computer')).toEqual([{ type: 'lab', level: 1 }]);
  });
});
