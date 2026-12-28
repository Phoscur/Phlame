import { describe, expect, it } from 'vite-plus/test';
import type { PhelopmentIdentifier } from './phelopments';
import { colonyStock, universe } from './universe';

const FOUNDED = 100;
const buildings: PhelopmentIdentifier[] = [
  'mine-metallic',
  'mine-crystalline',
  'mine-liquid',
  'power-solar',
];

/** all orders of the length, each building as often as one likes */
const listsOf = (length: number): PhelopmentIdentifier[][] =>
  length === 0
    ? [[]]
    : listsOf(length - 1).flatMap((list) => buildings.map((building) => [...list, building]));

function played(list: PhelopmentIdentifier[]) {
  const planet = universe.planet('P', FOUNDED, colonyStock);
  const empire = universe.birth(universe.genesis('E', ['P'], FOUNDED));
  empire.entities = [planet];
  for (const [i, phelopmentID] of list.entries()) {
    empire.enqueue('update', { id: `A${i}`, phelopmentID, grade: 'up' }, [planet]);
  }
  return planet;
}

describe('a planet that starts as poor as a colony', () => {
  it('plays on, whatever is built first', () => {
    for (const list of listsOf(3)) {
      expect(() => played(list).update(FOUNDED + 2000), list.join(', ')).not.toThrow();
    }
  });

  it('keeps the liquid it makes, though it began with none', () => {
    const planet = played(['mine-liquid']);
    const liquidAt = (tick: number) =>
      planet
        .update(tick)
        .toJSON()
        .stock.resources.find(({ type }) => type === 'liquid')?.amount ?? 0;

    expect(liquidAt(FOUNDED)).toBe(0);
    const early = liquidAt(FOUNDED + 500);
    expect(early).toBeGreaterThan(0);
    expect(liquidAt(FOUNDED + 1000)).toBeGreaterThan(early);
  });
});
