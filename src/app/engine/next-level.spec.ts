import { ActionTypes, Empire, type Grade } from '@phlame/engine';
import { describe, expect, it } from 'vitest';
import type { PhelopmentIdentifier } from './phelopments';
import type { ResourceIdentifier } from './resources';
import { nextLevel, orderedLevel } from './next-level';
import { emptyEmpire } from './universe';

function planetWith(...orders: [PhelopmentIdentifier, Grade][]) {
  const planet = emptyEmpire('E-next', 'P-next', 7).entities[0];
  const empire = new Empire<ResourceIdentifier, PhelopmentIdentifier>('E-next', [planet]);
  orders.forEach(([phelopmentID, grade], index) =>
    empire.enqueue(ActionTypes.UPDATE, { id: `order-${index}`, phelopmentID, grade }, [planet], 7),
  );
  return planet;
}

const amounts = (planet: ReturnType<typeof planetWith>, type: PhelopmentIdentifier) =>
  nextLevel(planet, type)!.cost.toJSON();

describe('the next level of a building', () => {
  it('takes what the engine estimates while nothing is ordered', () => {
    const planet = planetWith();
    for (const type of ['mine-metallic', 'mine-liquid', 'power-solar'] as const) {
      const { cost, duration, wait } = planet.estimate(type, 'up')!;
      const next = nextLevel(planet, type)!;
      expect(next.cost.toJSON()).toEqual(cost.toJSON());
      expect([next.duration, next.startsIn]).toEqual([duration, wait]);
    }
  });

  it('is counted, and priced, from the orders that already wait', () => {
    const planet = planetWith(['mine-metallic', 'up'], ['mine-crystalline', 'up']);
    expect(orderedLevel(planet, 'mine-metallic')).toBe(2);
    expect(nextLevel(planet, 'mine-metallic')!.level).toBe(3);

    const ordered = amounts(planet, 'mine-metallic');
    planet.update(7 + 20);
    expect(planet.queue).toEqual([]);
    expect(planet.estimate('mine-metallic', 'up')!.cost.toJSON()).toEqual(ordered);
    expect(amounts(planet, 'mine-metallic')).toEqual(ordered);
  });

  it('starts when the engine really starts it, behind orders that take the stock', () => {
    const planet = planetWith(['mine-liquid', 'up'], ['mine-liquid', 'up'], ['mine-liquid', 'up']);
    while (nextLevel(planet, 'mine-liquid')!.lacksStock === false) {
      planet.update(planet.lastTick + 500);
      const empire = new Empire<ResourceIdentifier, PhelopmentIdentifier>('E-next', [planet]);
      const id = `more-${planet.lastTick}`;
      const payload = { id, phelopmentID: 'mine-liquid', grade: 'up' };
      empire.enqueue(ActionTypes.UPDATE, payload, [planet]);
    }
    const told = planet.lastTick + nextLevel(planet, 'mine-liquid')!.startsIn;
    const empire = new Empire<ResourceIdentifier, PhelopmentIdentifier>('E-next', [planet]);
    const payload = { id: 'last', phelopmentID: 'mine-liquid', grade: 'up' };
    empire.enqueue(ActionTypes.UPDATE, payload, [planet]);
    planet.update(told);
    expect(planet.startOf('last')).toBeUndefined();
    planet.update(told + 1);
    expect(planet.startOf('last')).toBe(told);
  });

  it('goes back down with an order to downgrade', () => {
    const planet = planetWith(['mine-metallic', 'down']);
    expect(orderedLevel(planet, 'mine-metallic')).toBe(0);
    expect(nextLevel(planet, 'mine-metallic')!.level).toBe(1);
  });
});
