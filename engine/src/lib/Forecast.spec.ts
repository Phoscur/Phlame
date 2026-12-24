import { defaultPhelopments, phormulae, stock, type Resources } from './examples';
import type { PhelopmentIdentifier } from './Phelopment';
import { Universe } from './Universe';

const universe = new Universe<Resources, PhelopmentIdentifier>(phormulae, {
  stock,
  phelopments: defaultPhelopments,
});
const BIRTH = 10;

function planetWith(...upgrades: PhelopmentIdentifier[]) {
  const empire = universe.birth(universe.genesis('E', ['P'], BIRTH));
  upgrades.forEach((phelopmentID, index) =>
    empire.command(
      'P',
      { type: 'update', payload: { id: `order-${index}`, phelopmentID, grade: 'up' } },
      BIRTH,
    ),
  );
  return { empire, planet: empire.entity('P') };
}

describe('the forecast for one more command', () => {
  it.each([[[]], [[2]], [[2, 1, 2]]])('says what the queue says once %j and it wait', (orders) => {
    const { empire, planet } = planetWith(...orders);
    const before = JSON.stringify(planet);
    const forecast = planet.forecast(2, 'up')!;
    expect(JSON.stringify(planet)).toBe(before);

    const payload = { id: 'next', phelopmentID: 2, grade: 'up' } as const;
    empire.command('P', { type: 'update', payload }, BIRTH);
    const { startAt, completeAt } = planet.queue[orders.length];
    expect([forecast.startAt, forecast.completeAt]).toEqual([startAt, completeAt]);
  });

  it('starts behind the commands that wait', () => {
    const { planet } = planetWith(2, 1);
    expect(planet.forecast(2, 'up')!.startAt).toBeGreaterThanOrEqual(planet.queue[1].completeAt);
  });

  it('knows no phelopment that the planet does not have', () => {
    expect(planetWith().planet.forecast('nothing', 'up')).toBeUndefined();
  });
});
