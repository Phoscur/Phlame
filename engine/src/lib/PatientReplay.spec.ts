import type { SaveJSON } from './EmpireLog';
import { defaultPhelopments, emptyStock, phormulae, requirements, stock } from './examples';
import type { Resources } from './examples';
import { Phelopment, type PhelopmentIdentifier } from './Phelopment';
import { PhelopmentRequirement } from './PhelopmentRequirement';
import { Phormula } from './Phormula';
import { ResourceCollection } from './resources';
import { BlubbResource } from './resources/examples';
import { Universe } from './Universe';

type Save = SaveJSON<Resources, PhelopmentIdentifier>;
const copy = <T>(value: T) => JSON.parse(JSON.stringify(value)) as T;

const [MINE, POWER, TECHNOLOGY] = [2, 4, 109];
const BIRTH = 7;
const END = 400;

type Requirements = Record<number, PhelopmentRequirement<any, any>>;
const withCosts = (type: number, factor: number, dependencies = requirements[type]!.dependencies) =>
  new PhelopmentRequirement(
    type,
    requirements[type]!.costs.times(factor),
    requirements[type]!.costFactor,
    dependencies,
  );
const universeWith = (
  changed: Requirements = {},
  { start = stock, slots = 5 }: { start?: typeof stock; slots?: number } = {},
) =>
  new Universe<Resources, PhelopmentIdentifier>(
    phormulae.with({
      requirements: {
        ...requirements,
        [TECHNOLOGY]: new PhelopmentRequirement(TECHNOLOGY, requirements[MINE]!.costs, 2, []),
        ...changed,
      },
      queueSlots: Phormula.constant(slots),
    }),
    {
      stock: start,
      phelopments: defaultPhelopments,
      technologies: [new Phelopment(TECHNOLOGY, 0)],
    },
  );

const before = universeWith();

type Order = [planet: string, id: string, type: number, at: number];
function played(
  orders: Order[],
  then: (empire: ReturnType<typeof before.birth>) => void = () => {},
) {
  const genesis = before.genesis('E', ['P1', 'P2'], BIRTH);
  const empire = before.birth(genesis);
  for (const [planet, id, phelopmentID, at] of orders) {
    empire.command(planet, { type: 'update', payload: { id, phelopmentID, grade: 'up' } }, at);
  }
  then(empire);
  empire.update(END);
  return copy<Save>(before.save(genesis, { timewarp: false }, empire));
}

const ordersIn = ({ empire }: Save) => empire.log.map(({ payload }) => payload['id']);
const levelIn = ({ empire }: Save, planet: number, type: number) =>
  empire.entities[planet].phelopments.find((phelopment) => phelopment.type === type)!.level;

describe('a save whose log leads elsewhere under other rules', () => {
  const save = played([
    ['P1', 'mine', MINE, BIRTH],
    ['P1', 'power', POWER, BIRTH],
    ['P1', 'technology', TECHNOLOGY, BIRTH],
    ['P2', 'other', POWER, 20],
  ]);

  it('moves in by its own commands, which a replay proves', () => {
    const elsewhere = universeWith({ [MINE]: withCosts(MINE, 3) });
    const { save: moved, isAnother } = elsewhere.move(save)!;

    expect(isAnother).toBe(true);
    expect(elsewhere.owns(moved)).toBe(true);
    expect(ordersIn(moved)).toEqual(ordersIn(save));
    const snapshot = elsewhere.birth(moved.genesis).applyLog(copy(moved).empire.log, END);
    expect(copy(snapshot)).toEqual(copy(moved.empire));
    expect(elsewhere.adopt(moved)).toBe(moved);
  });

  it('tells which orders are done at another tick, to which level they lead, and no others', () => {
    const elsewhere = universeWith({ [MINE]: withCosts(MINE, 3) });
    const { orders } = elsewhere.move(save)!;

    expect(orders.map(({ id }) => id)).toEqual(['mine', 'power', 'technology']);
    for (const order of orders) expect(order.is).not.toBe(order.was);
    expect(orders[0].is).toBeGreaterThan(orders[0].was!);
    expect(orders[0]).toMatchObject({ planet: 'P1', type: MINE, unplayed: false });
    expect(orders[0].level).toBe(levelIn(save, 0, MINE));
  });

  it('keeps the orders that nothing pays for in the queue where a planet starts with nothing', () => {
    const poorer = universeWith({}, { start: emptyStock });
    const { save: moved, orders } = poorer.move(save)!;

    expect(ordersIn(moved)).toEqual(ordersIn(save));
    expect(orders[0].id).toBe('mine');
    expect(orders[0].is ?? Infinity).toBeGreaterThan(orders[0].was!);
    expect(orders.some(({ unplayed }) => unplayed)).toBe(false);
  });

  it('is told as unchanged when only what nobody ordered is dearer', () => {
    const { isAnother, orders } = universeWith({ [1]: withCosts(1, 2) }).move(save)!;
    expect(isAnother).toBe(false);
    expect(orders).toEqual([]);
  });

  it('is not read without a planet or a whole tick', () => {
    const elsewhere = universeWith({ [MINE]: withCosts(MINE, 3) });
    const empty = copy(save);
    empty.empire.entities = [];
    expect(elsewhere.move(empty)).toBeUndefined();
    const timeless = copy(save);
    timeless.empire.entities[0].tick = Infinity;
    expect(elsewhere.move(timeless)).toBeUndefined();
  });
});

describe('a command that the other rules do not let through at once', () => {
  it('waits for a free place in the queue, and holds up what follows on its planet only', () => {
    const save = played([
      ['P1', 'first', MINE, BIRTH],
      ['P1', 'second', POWER, BIRTH],
      ['P2', 'elsewhere', POWER, BIRTH],
    ]);
    const { save: moved } = universeWith({}, { slots: 1 }).move(save)!;

    const givenAt = new Map(moved.empire.log.map(({ payload, tick }) => [payload['id'], tick]));
    expect(givenAt.get('first')).toBe(BIRTH);
    expect(givenAt.get('elsewhere')).toBe(BIRTH);
    const done = moved.empire.entities[0].consequences.find(({ id }) => id === 'first:completed')!;
    expect(givenAt.get('second')).toBe(done.at);
    expect(moved.empire.log.map(({ seq }) => seq)).toEqual([0, 1, 2]);
  });

  it('lets others pass while nothing on its planet will ever pay for it', () => {
    const save = played([
      ['P1', 'power', POWER, BIRTH],
      ['P1', 'mine', MINE, BIRTH],
    ]);
    const unpaid = new PhelopmentRequirement(
      POWER,
      ResourceCollection.fromArray([new BlubbResource(1e6)]),
      2,
      [],
    );
    const { save: moved, orders } = universeWith({ [POWER]: unpaid }).move(save)!;

    expect(ordersIn(moved)).toEqual(['mine']);
    expect(levelIn(moved, 0, MINE)).toBe(levelIn(save, 0, MINE));
    expect(orders.find(({ id }) => id === 'power')).toMatchObject({ unplayed: true });
  });

  it('waits until there is what it needs', () => {
    const level = defaultPhelopments.find(({ type }) => type === MINE)!.level + 1;
    const needing = universeWith({
      [MINE]: withCosts(MINE, 2),
      [POWER]: withCosts(POWER, 1, [{ type: MINE, level }]),
    });
    const save = played([
      ['P1', 'power', POWER, BIRTH],
      ['P2', 'mine', MINE, BIRTH],
      ['P2', 'behind', POWER, BIRTH],
    ]);
    const { save: moved, orders } = needing.move(save)!;

    expect(ordersIn(moved)).toEqual(['mine', 'behind']);
    expect(orders.find(({ id }) => id === 'power')).toMatchObject({
      unplayed: true,
      is: undefined,
    });
  });

  it('is left out together with its cancelling, when it was cancelled while it waited', () => {
    const save = played(
      [
        ['P1', 'first', MINE, BIRTH],
        ['P1', 'second', MINE, BIRTH],
      ],
      (empire) => empire.command('P1', { type: 'cancel', payload: { action: 'second' } }, BIRTH),
    );
    const { save: moved, orders } = universeWith({}, { slots: 1 }).move(save)!;

    expect(moved.empire.log.map(({ type }) => type)).toEqual(['update']);
    expect(orders.map(({ id }) => id)).not.toContain('second');
  });
});

describe('a better order of the same orders', () => {
  const elsewhere = universeWith({ [MINE]: withCosts(MINE, 40) });
  const save = played([
    ['P1', 'dear', MINE, BIRTH],
    ['P1', 'cheap', POWER, BIRTH],
  ]);
  const doneBy = (moved: Save) =>
    moved.empire.entities[0].consequences.filter(({ id }) => id.endsWith(':completed'));

  it('does first what is done soon, and leaves nothing out', () => {
    const usual = elsewhere.move(save)!;
    const better = elsewhere.moveInBetterOrder(save)!;

    expect(ordersIn(usual.save)).toEqual(['dear', 'cheap']);
    expect(ordersIn(better.save)).toEqual(['cheap', 'dear']);
    expect(doneBy(better.save).length).toBeGreaterThanOrEqual(doneBy(usual.save).length);
    const cheap = (move: typeof usual) => move.orders.find(({ id }) => id === 'cheap')?.is;
    expect(cheap(better) ?? BIRTH).toBeLessThan(cheap(usual) ?? Infinity);
  });

  it('is proven by its replay as well', () => {
    const { save: moved } = elsewhere.moveInBetterOrder(save)!;
    const replayed = elsewhere.birth(moved.genesis).applyLog(copy(moved).empire.log, END);
    expect(copy(replayed)).toEqual(copy(moved.empire));
  });

  it('is not looked for where nothing changed', () => {
    const same = universeWith({ [1]: withCosts(1, 2) });
    expect(ordersIn(same.moveInBetterOrder(save)!.save)).toEqual(['dear', 'cheap']);
  });
});
