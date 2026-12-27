import { ActionTypes } from './Action';
import { type Command, NoSuchSpeed, NothingToRegulate, SPEEDS } from './Command';
import { phormulae, type Resources } from './examples';
import { Phelopment, type PhelopmentIdentifier } from './Phelopment';
import { ResourceCollection, Stock } from './resources';
import { BlubbResource, SaltyResource, TumbleResource } from './resources/examples';
import { Universe } from './Universe';

/** the plant burns blubbs, the well brings them up; the solar power is enough for all mines */
const [PLANT, WELL, SOLAR, MINE, LABORATORY] = [12, 3, 4, 1, 31];
const BIRTH = 10;

function empireWith(levels: Partial<Record<number, number>>, blubbs = 100) {
  const universe = new Universe<Resources, PhelopmentIdentifier>(phormulae, {
    stock: new Stock<Resources>(
      ResourceCollection.fromArray<Resources>([
        new TumbleResource(1e6),
        new SaltyResource(1e6),
        new BlubbResource(blubbs),
      ]),
    ),
    phelopments: Object.entries({ [SOLAR]: 9, ...levels }).map(
      ([type, level]) => new Phelopment(Number(type), level),
    ),
  });
  const genesis = universe.genesis('E', ['P'], BIRTH);
  const empire = universe.birth(genesis);
  const planet = empire.entity('P');
  const give = (command: Command) => empire.command('P', command, empire.lastTick);
  return {
    empire,
    planet,
    regulate: (phelopmentID: number, speed: number) =>
      give({ type: 'regulate', payload: { phelopmentID, speed } }),
    order: (phelopmentID: number) =>
      give({
        type: 'update',
        payload: { id: `A-${empire.log.length}`, phelopmentID, grade: 'up' },
      }),
    speedOf: (type: number) => planet.phelopments.find((built) => built.type === type)!.speed,
    rateOf: (resource: string) => planet.productionTable.find(([type]) => type === resource)![1],
    proof: () => universe.prove(genesis, empire),
  };
}

const TUMBLES = new TumbleResource(0).type;
const FUEL = new BlubbResource(0).type;

describe('regulating what stands on a planet', () => {
  it('is a command in the log that counts at once, beside the queue', () => {
    const { empire, planet, regulate, rateOf } = empireWith({ [MINE]: 5 });
    const full = rateOf(TUMBLES);

    expect(regulate(MINE, 50)).toEqual({
      seq: 0,
      tick: BIRTH,
      type: ActionTypes.REGULATE,
      concerns: ['P'],
      payload: { phelopmentID: MINE, speed: 50 },
    });
    expect(Math.abs(rateOf(TUMBLES) - full / 2)).toBeLessThanOrEqual(1);
    expect(planet.upcoming).toHaveLength(0);

    regulate(MINE, 0);
    expect(rateOf(TUMBLES)).toBe(0);
    regulate(MINE, 100);
    expect(rateOf(TUMBLES)).toBe(full);
    expect(empire.log).toHaveLength(3);
  });

  it('stays as it was set when the next level is done', () => {
    const { empire, planet, regulate, order, speedOf } = empireWith({ [MINE]: 5 });
    regulate(MINE, 30);
    order(MINE);
    empire.update(5000);
    expect([planet.levelOf(MINE), speedOf(MINE)]).toEqual([6, 30]);
  });

  it('goes in steps of ten, and only where a speed makes a difference', () => {
    const { empire, regulate } = empireWith({ [MINE]: 5, [WELL]: 0, [LABORATORY]: 3 });
    for (const speed of SPEEDS) regulate(MINE, speed);
    const taken = empire.log.length;

    for (const speed of [-10, 5, 55, 110, 33.3, NaN])
      expect(() => regulate(MINE, speed), `${speed}`).toThrow(NoSuchSpeed);
    for (const type of [WELL, LABORATORY, 999])
      expect(() => regulate(type, 50), `${type}`).toThrow(NothingToRegulate);
    expect(empire.log).toHaveLength(taken);
  });
});

describe('a plant that burns more than comes in', () => {
  it('runs as it was set until the stock is empty, and then stands still', () => {
    const { empire, regulate, speedOf, rateOf } = empireWith({ [PLANT]: 3, [WELL]: 1 }, 2000);
    regulate(PLANT, 50);
    empire.update(BIRTH + 1);
    expect(rateOf(FUEL)).toBeLessThan(0);
    expect(speedOf(PLANT)).toBe(50);

    empire.update(BIRTH + 5000);
    expect(speedOf(PLANT)).toBe(0);
    expect(rateOf(FUEL)).toBeGreaterThan(0);
  });

  it('starts again only when the player says so', () => {
    const { empire, regulate, order, planet, speedOf } = empireWith({ [PLANT]: 1, [WELL]: 0 });
    empire.update(BIRTH + 1000);
    order(WELL);
    order(WELL);
    empire.update(BIRTH + 5000);
    expect([planet.levelOf(WELL), speedOf(PLANT)]).toEqual([2, 0]);

    regulate(PLANT, 100);
    empire.update(BIRTH + 9000);
    expect(speedOf(PLANT)).toBe(100);
  });

  it('comes to the same whether time passes at once or tick by tick, and in a replay', () => {
    const played = (steps: number[]) => {
      const { empire, regulate, order, proof } = empireWith(
        { [PLANT]: 3, [WELL]: 1, [MINE]: 4 },
        500,
      );
      const until = (tick: number) =>
        steps
          .filter((step) => step <= tick && step > empire.lastTick)
          .forEach((step) => empire.update(step));
      for (const type of [WELL, MINE, WELL]) order(type);
      until(300);
      regulate(PLANT, 40);
      until(900);
      regulate(PLANT, 70);
      until(2000);
      expect(proof().ok).toBe(true);
      return JSON.stringify(empire);
    };
    const every = Array.from({ length: 2000 }, (_, tick) => tick + 1);
    expect(played(every)).toBe(played([300, 900, 2000]));
  });

  it('leaves an order waiting for the fuel it burns, which the queue foresees', () => {
    const { empire, planet, order } = empireWith({ [PLANT]: 4, [WELL]: 3, [LABORATORY]: 0 }, 150);
    order(LABORATORY);
    const [{ startAt, completeAt }] = planet.queue;
    expect(startAt).toBeGreaterThan(BIRTH);
    expect(startAt).toBeLessThan(100_000);

    empire.update(100_000);
    expect(planet.echoes.map(({ at }) => at)).toEqual([startAt, completeAt]);
  });
});
