import { describe, expect, it } from 'vite-plus/test';
import { empireWith, type Levels } from './fixtures/rich-empire';
import { nextLevel, rates } from './next-level';
import type { PhelopmentIdentifier } from './phelopments';

const later = 100_000;
const grown: Levels = { 'mine-liquid': 5, 'power-solar': 5, 'power-fusion': 0, 'tech-energy': 3 };

const rateOf = (levels: Levels, resource: string, level: number) => {
  const { planet } = empireWith(levels);
  return new Map<string, number>(rates(planet, 'power-fusion', level)).get(resource);
};
const priceOf = (levels: Levels, type: PhelopmentIdentifier) =>
  nextLevel(empireWith(levels).planet, type)!.cost.asArray.map(({ amount }) => amount);

describe('the fusion plant of the original', () => {
  it('costs 900 metal, 360 crystal and 180 liquid, and 1.8 times as much with each level', () => {
    expect(priceOf(grown, 'power-fusion')).toEqual([900, 360, 180]);
    expect(priceOf({ ...grown, 'power-fusion': 1 }, 'power-fusion')).toEqual([1620, 648, 324]);
  });

  it.each([
    [1, 3],
    [5, 3],
    [10, 10],
    [20, 12],
  ])('at level %d with the energy technology at %d burns and yields as much', (level, known) => {
    const levels = { ...grown, 'tech-energy': known };
    expect(rateOf(levels, 'energy', level)).toBe(
      Math.round(30 * level * (1.05 + 0.01 * known) ** level),
    );
    expect(rateOf(levels, 'liquid', level)).toBe(-Math.round(10 * level * 1.1 ** level));
  });

  it('needs the liquid mine at 5 and the energy technology at 3', () => {
    const { order } = empireWith({ ...grown, 'mine-liquid': 4, 'tech-energy': 2 });
    expect(() => order('power-fusion')).toThrow('mine-liquid');
    const { empire, planet, order: allowed } = empireWith(grown);
    allowed('power-fusion');
    empire.update(empire.lastTick + later);
    expect(planet.levelOf('power-fusion')).toBe(1);
  });

  it('has a price at its highest level that an amount can hold', () => {
    const { level, cost } = nextLevel(
      empireWith({ ...grown, 'power-fusion': 19 }).planet,
      'power-fusion',
    )!;
    expect(level).toBe(20);
    for (const { amount } of cost.asArray) expect(amount).toBeGreaterThan(0);
  });
});

describe('the energy technology', () => {
  const energyOf = ({ planet }: ReturnType<typeof empireWith>) =>
    planet.productionTable.find(([type]) => type === 'energy')![2];

  it('gives a fusion plant that stands more energy from the tick it is known', () => {
    const played = empireWith({ ...grown, lab: 3, 'power-fusion': 10 });
    const { universe, genesis, empire, order } = played;
    const before = energyOf(played);
    order('tech-energy');
    empire.update(empire.research!.queue[0].completeAt - 1);
    expect(energyOf(played)).toBe(before);
    empire.update(empire.lastTick + 1);

    const yieldWith = (known: number) => Math.round(30 * 10 * (1.05 + 0.01 * known) ** 10);
    expect(energyOf(played) - before).toBe(yieldWith(4) - yieldWith(3));
    expect(universe.prove(genesis, empire).ok).toBe(true);
  });
});
