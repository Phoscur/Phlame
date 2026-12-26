import { ActionTypes } from './Action';
import { IdTaken, NoRoomForColony, StockTooSmall } from './Command';
import { defaultPhelopments, phormulae, type Resources } from './examples';
import { Phelopment, type PhelopmentIdentifier } from './Phelopment';
import { Phormula } from './Phormula';
import { ResourceTypes, SaltyResource, TumbleResource } from './resources/examples';
import { ResourceCollection, Stock } from './resources';
import { Universe } from './Universe';

const SPACE = 113;
const BIRTH = 10;
const resources = (tumble: number, salty: number) =>
  ResourceCollection.fromArray<Resources>([new TumbleResource(tumble), new SaltyResource(salty)]);

const rules = phormulae.with({
  colonies: {
    technology: SPACE,
    planets: Phormula.linear(1.5, 0.5),
    cost: resources(300, 200),
  },
});

const universeKnowing = (level: number, colonies = rules) =>
  new Universe<Resources, PhelopmentIdentifier>(colonies, {
    stock: new Stock(resources(1000, 1000)),
    colony: new Stock(resources(50, 40)),
    phelopments: defaultPhelopments,
    technologies: [new Phelopment(SPACE, level)],
  });

function born(level: number, universe = universeKnowing(level)) {
  const genesis = universe.genesis('E', ['P1'], BIRTH);
  const empire = universe.birth(genesis);
  const colonize = (id: string, payer = 'P1') =>
    empire.command(payer, { type: 'colonize', payload: { id } }, empire.lastTick);
  const stockOf = (id: string) =>
    [ResourceTypes.Tumble, ResourceTypes.Salty].map(
      (type) =>
        empire
          .entity(id)
          .toJSON()
          .stock.resources.find((r) => r.type === type)?.amount,
    );
  return { universe, genesis, empire, colonize, stockOf };
}

describe('a colony', () => {
  it('stands at once, paid by the planet that founds it, by a command in the log', () => {
    const { empire, colonize, stockOf } = born(1);
    expect(colonize('P2')).toEqual({
      seq: 0,
      tick: BIRTH,
      type: ActionTypes.COLONIZE,
      concerns: ['P1'],
      payload: { id: 'P2' },
    });
    expect(empire.entities.map(({ id }) => id)).toEqual(['P1', 'P2']);
    expect(stockOf('P1')).toEqual([700, 800]);
    expect(stockOf('P2')).toEqual([50, 40]);
    expect(empire.entity('P2').phelopments).toEqual(empire.entity('P1').phelopments);
  });

  it('needs room, which the technology makes with every second level', () => {
    const limits = [0, 1, 2, 3, 4, 5].map((level) => born(level).empire.planetLimit);
    expect(limits).toEqual([1, 2, 2, 3, 3, 4]);

    const { empire, colonize } = born(1);
    expect(empire.colonyCost).toEqual(rules.colonies!.cost);
    colonize('P2');
    expect(empire.colonyCost).toBeUndefined();
    expect(() => colonize('P3')).toThrow(NoRoomForColony);
    expect(empire.log).toHaveLength(1);
  });

  it('is refused without the stock for it, and nothing is taken then', () => {
    const { empire, colonize, stockOf } = born(3);
    colonize('P2');
    expect(() => colonize('P3', 'P2')).toThrow(StockTooSmall);
    expect(stockOf('P2')).toEqual([50, 40]);
    expect(empire.entities).toHaveLength(2);
  });

  it.each(['P1', 'E'])('cannot take the id %s, which something has already', (id) => {
    expect(() => born(1).colonize(id)).toThrow(IdTaken);
  });

  it('goes by what the empire knows, and orders research for it', () => {
    const { empire, colonize } = born(1);
    colonize('P2');
    const [first, second] = empire.entities;
    expect(second.crew).toBe(first.crew);
    expect(second.crew).toEqual([first, second, empire.research]);
  });

  it('is founded again by a replay, whatever happened on it since', () => {
    const { universe, genesis, empire, colonize } = born(1);
    empire.update(BIRTH + 7);
    colonize('P2');
    empire.command('P2', { type: 'rename', payload: { name: 'Second' } }, BIRTH + 9);
    const order = { id: 'a', phelopmentID: 2, grade: 'up' } as const;
    empire.command('P2', { type: 'update', payload: order }, BIRTH + 11);
    empire.update(BIRTH + 4000);

    expect(genesis.planets).toEqual(['P1']);
    const { ok, replayed } = universe.prove(genesis, empire);
    expect(ok).toBe(true);
    expect(replayed.entity('P2').name).toBe('Second');
  });

  it('is unknown to rules without colonies, whose identity stays what it was', () => {
    const { empire, colonize } = born(5, universeKnowing(5, phormulae));
    expect(empire.planetLimit).toBe(1);
    expect(() => colonize('P2')).toThrow(NoRoomForColony);
    expect(phormulae.toJSON()).not.toHaveProperty('colonies');
    expect(rules.phingerprint).not.toBe(phormulae.phingerprint);
  });
});
