import {
  type Command,
  DependenciesUnmet,
  KnowledgeStays,
  NotCancellable,
  QueueFull,
  ResearchInterrupted,
} from './Command';
import { Economy } from './Economy';
import { Empire } from './Empire';
import type { SaveJSON } from './EmpireLog';
import { phormulae, requirements, type Resources } from './examples';
import { Phelopment, type PhelopmentIdentifier } from './Phelopment';
import { PhelopmentRequirement } from './PhelopmentRequirement';
import { Phlame } from './Phlame';
import { Phormula } from './Phormula';
import { ResourceCollection, Stock } from './resources';
import { BlubbResource, SaltyResource, TumbleResource } from './resources/examples';
import { Universe } from './Universe';

const [MINE, POWER, LAB, ENERGY] = [2, 4, 31, 113];
const BIRTH = 10;
const LATER = BIRTH + 2000;

const stockOf = (salties: number) =>
  new Stock<Resources>(
    ResourceCollection.fromArray<Resources>([
      new TumbleResource(5000),
      new SaltyResource(salties),
      new BlubbResource(5000),
    ]),
  );
const cheap = new PhelopmentRequirement<Resources, PhelopmentIdentifier>(
  ENERGY,
  ResourceCollection.fromArray<Resources>([new SaltyResource(100)]),
  2,
  [{ type: LAB, level: 1 }],
  5,
);
const rules = phormulae.withRequirements({ ...requirements, [ENERGY]: cheap });

interface Setup {
  /** of the one resource that both a mine and the research cost */
  salties?: number;
  lab?: number;
  slots?: number;
  technologies?: Phelopment<Resources, PhelopmentIdentifier>[];
}
const universeWith = ({
  salties: held = 5000,
  lab = 1,
  slots = 1,
  technologies = [new Phelopment(ENERGY, 0)],
}: Setup = {}) =>
  new Universe<Resources, PhelopmentIdentifier>(
    rules.with({ researchSlots: Phormula.constant(slots) }),
    {
      stock: stockOf(held),
      phelopments: [new Phelopment(MINE, 1), new Phelopment(POWER, 2), new Phelopment(LAB, lab)],
      technologies,
    },
  );
type Played = Empire<Resources, PhelopmentIdentifier>;
function start(setup?: Setup) {
  const universe = universeWith(setup);
  const genesis = universe.genesis('E', ['P1', 'P2'], BIRTH);
  return { universe, genesis, empire: universe.birth(genesis) };
}

const order = (id: string, phelopmentID = ENERGY, grade: 'up' | 'down' = 'up'): Command => ({
  type: 'update',
  payload: { id, phelopmentID, grade },
});
const interrupting = (command: Command): Command => ({ ...command, interrupts: true }) as Command;
const cancel = (action: string): Command => ({ type: 'cancel', payload: { action } });
const salties = (empire: Played, planet: string) =>
  empire.entity(planet).productionTable.find(([type]) => type === 'salties')![2];
const known = (empire: Played) => empire.research!.levelOf(ENERGY);
const copy = <T>(value: T) => JSON.parse(JSON.stringify(value)) as T;

function refusalOf(command: () => unknown): unknown {
  try {
    command();
  } catch (e) {
    return e;
  }
  throw new Error('The command was taken');
}

describe('the research of an empire', () => {
  it('is paid by the planet that orders it, and holds for the whole empire', () => {
    const { empire } = start();
    const entry = empire.command('P2', order('first'), BIRTH);
    expect(entry.concerns).toEqual(['E', 'P2']);

    empire.update(BIRTH + 1);
    expect(salties(empire, 'P1') - salties(empire, 'P2')).toBe(200);
    expect(known(empire)).toBe(0);

    empire.update(LATER);
    expect(known(empire)).toBe(1);
    expect(empire.entity('P2').upcoming).toEqual([]);
  });

  it('runs beside the build queue of the planet', () => {
    const { empire } = start();
    empire.command('P1', order('mine', MINE), BIRTH);
    empire.command('P1', order('energy'), BIRTH);
    empire.update(BIRTH + 1);

    expect(empire.entity('P1').startOf('mine')).toBe(BIRTH);
    expect(empire.research!.startOf('energy')).toBe(BIRTH);
  });

  it('takes one order at a time for all planets, or as many as the rules say', () => {
    const { empire } = start();
    empire.command('P1', order('first'), BIRTH);
    expect(refusalOf(() => empire.command('P2', order('second'), BIRTH))).toBeInstanceOf(QueueFull);

    const { empire: wider } = start({ slots: 3 });
    for (const [i, planet] of ['P1', 'P2', 'P1'].entries())
      wider.command(planet, order(`order-${i}`), BIRTH);
    expect(wider.research!.queue.map(({ startAt }) => startAt === BIRTH)).toEqual([
      true,
      false,
      false,
    ]);
    wider.update(LATER);
    expect(known(wider)).toBe(3);
    expect(salties(wider, 'P2') - salties(wider, 'P1')).toBe(200 + 800 - 400);
  });

  it('needs what it depends on to stand already on the planet that orders', () => {
    const { empire } = start({ lab: 0 });
    empire.command('P1', order('lab', LAB), BIRTH);
    expect(empire.unmet('P1', ENERGY)).toEqual([{ type: LAB, level: 1 }]);
    expect(refusalOf(() => empire.command('P1', order('early'), BIRTH))).toBeInstanceOf(
      DependenciesUnmet,
    );

    empire.update(LATER);
    expect(empire.unmet('P1', ENERGY)).toEqual([]);
    expect(empire.unmet('P2', ENERGY)).toEqual([{ type: LAB, level: 1 }]);
    empire.command('P1', order('now'), LATER);
    expect(empire.research!.upcoming).toHaveLength(1);
  });

  it('counts what was built while nobody looked', () => {
    const { empire } = start({ lab: 0 });
    empire.command('P1', order('lab', LAB), BIRTH);

    expect(empire.lastTick).toBe(BIRTH);
    expect(empire.command('P1', order('now'), LATER).tick).toBe(LATER);
  });

  it('lets a building depend on what is known', () => {
    const needsEnergy = new PhelopmentRequirement<Resources, PhelopmentIdentifier>(
      MINE,
      cheap.costs,
      2,
      [{ type: ENERGY, level: 1 }],
    );
    const universe = new Universe<Resources, PhelopmentIdentifier>(
      rules.withRequirements({ ...rules.requirements, [MINE]: needsEnergy }),
      {
        stock: stockOf(5000),
        phelopments: [new Phelopment(MINE, 1), new Phelopment(LAB, 1)],
        technologies: [new Phelopment(ENERGY, 0)],
      },
    );
    const empire = universe.birth(universe.genesis('E', ['P1'], BIRTH));
    empire.command('P1', order('energy'), BIRTH);
    expect(refusalOf(() => empire.command('P1', order('mine', MINE), BIRTH))).toBeInstanceOf(
      DependenciesUnmet,
    );
    empire.update(LATER);
    expect(empire.command('P1', order('mine', MINE), LATER).concerns).toEqual(['P1']);
  });

  it('can be cancelled while it waits for stock, and not once it is paid for', () => {
    const { empire } = start({ salties: 0 });
    empire.command('P1', order('poor'), BIRTH);
    empire.update(BIRTH + 1);
    expect(empire.command('P2', cancel('poor'), BIRTH + 1).concerns).toEqual(['E', 'P2']);
    expect(empire.research!.upcoming).toEqual([]);

    const { empire: rich } = start();
    rich.command('P1', order('paid'), BIRTH);
    rich.update(BIRTH + 1);
    expect(refusalOf(() => rich.command('P1', cancel('paid'), BIRTH + 1))).toBeInstanceOf(
      NotCancellable,
    );
  });

  it('is never undone', () => {
    const { empire } = start({ technologies: [new Phelopment(ENERGY, 2)] });
    expect(
      refusalOf(() => empire.command('P1', order('down', ENERGY, 'down'), BIRTH)),
    ).toBeInstanceOf(KnowledgeStays);
  });
});

describe('a stock that a build and a research draw on', () => {
  /** both wait for the same salties */
  function contested() {
    const played = start({ salties: 60 });
    const { empire } = played;
    empire.command('P1', order('mine', MINE), BIRTH);
    empire.command('P1', order('energy'), BIRTH);
    empire.command('P1', order('mine again', MINE), BIRTH);
    return played;
  }
  const startsAndEnds = ({ echoes }: Played) =>
    echoes.map(({ id, at }) => `${id} ${at}`).sort((a, b) => a.localeCompare(b));

  it('goes to the build first when both could start', () => {
    const { empire } = start({ salties: 250 });
    empire.command('P1', order('energy'), BIRTH);
    empire.command('P1', order('mine', MINE), BIRTH);
    empire.update(BIRTH + 1);
    expect(empire.entity('P1').startOf('mine')).toBe(BIRTH);
    expect(empire.research!.startOf('energy')).toBeUndefined();
  });

  it('is foreseen the way it is played', () => {
    const { empire } = contested();
    const foreseen = [...empire.entity('P1').queue, ...empire.research!.queue].flatMap(
      ({ action, startAt, completeAt }) => {
        const id = String(action.consequence.payload['id']);
        return [`${id}:started ${startAt}`, `${id}:completed ${completeAt}`];
      },
    );
    empire.update(LATER);
    expect(startsAndEnds(empire)).toHaveLength(6);
    expect(foreseen.sort((a, b) => a.localeCompare(b))).toEqual(startsAndEnds(empire));
  });

  it('is played the same in one step and tick by tick, and by the replay', () => {
    const { universe, genesis, empire: atOnce } = contested();
    const { empire: slowly } = contested();
    atOnce.update(LATER);
    for (let tick = BIRTH; tick <= LATER; tick++) slowly.update(tick);

    expect(JSON.stringify(slowly)).toBe(JSON.stringify(atOnce));
    expect(universe.prove(genesis, atOnce).ok).toBe(true);
  });

  it('takes a planet along with the others when it is asked alone', () => {
    const { empire: asked } = contested();
    const { empire: together } = contested();
    asked.entity('P1').update(LATER);
    expect(JSON.stringify(asked)).toBe(JSON.stringify(together.update(LATER)));
  });

  it('has a forecast for one more research, paid by either planet', () => {
    const { empire } = start({ salties: 60, slots: 2 });
    for (const id of ['mine', 'mine again']) empire.command('P1', order(id, MINE), BIRTH);
    const research = empire.research!;
    const before = JSON.stringify(empire);
    const [busy, idle] = ['P1', 'P2'].map((id) =>
      research.forecast(ENERGY, 'up', empire.entity(id)),
    );
    expect(JSON.stringify(empire)).toBe(before);
    expect(idle!.startAt).toBeLessThan(busy!.startAt);

    empire.command('P1', order('energy'), BIRTH);
    const [{ startAt, completeAt }] = research.queue;
    expect([busy!.startAt, busy!.completeAt]).toEqual([startAt, completeAt]);
  });
});

describe('the time of a research', () => {
  const timed = (untimed: string[] = []) => {
    const universe = new Universe<Resources, PhelopmentIdentifier>(
      rules.with({
        buildSpeed: { [LAB]: Phormula.constant(100) },
        researchTime: { divisor: 5, untimed, speed: { [LAB]: Phormula.linear(1, 1) } },
      }),
      {
        stock: stockOf(5000),
        phelopments: [new Phelopment(MINE, 1), new Phelopment(LAB, 1)],
        technologies: [new Phelopment(ENERGY, 0)],
      },
    );
    return universe.birth(universe.genesis('E', ['P1', 'P2'], BIRTH));
  };

  it('goes by the laboratory of the planet that pays, and by nothing that builds faster', () => {
    const empire = timed();
    empire.command('P2', order('lab', LAB), BIRTH);
    empire.update(LATER);
    const [first, second] = empire.entities.map(
      (planet) => empire.research!.estimate(ENERGY, 'up', planet)!.duration,
    );
    expect(first).toBe(200 / 5 / 2);
    expect(second).toBe(Math.floor(200 / 5 / 3));

    empire.command('P2', order('energy'), LATER);
    empire.update(LATER + LATER);
    const [started, completed] = empire.research!.echoes;
    expect(completed.at - started.at).toBe(second);
  });

  it('leaves out what costs no time', () => {
    const [planet] = timed().entities;
    const free = timed([new SaltyResource(0).type]).research!;
    expect(free.estimate(ENERGY, 'up', planet)!.duration).toBe(rules.minBuildTime);
  });
});

describe('a research whose laboratory changes its level', () => {
  const HOUR = 60;
  const interruptible = (interruptedBy?: PhelopmentIdentifier[]) => {
    const universe = new Universe<Resources, PhelopmentIdentifier>(
      rules.with({
        researchTime: {
          divisor: 1,
          untimed: [],
          speed: {},
          ...(interruptedBy && { interruptedBy }),
        },
        researchSlots: Phormula.constant(2),
      }),
      {
        stock: stockOf(5000),
        phelopments: [new Phelopment(MINE, 1), new Phelopment(POWER, 2), new Phelopment(LAB, 1)],
        technologies: [new Phelopment(ENERGY, 0)],
      },
    );
    const genesis = universe.genesis('E', ['P1', 'P2'], BIRTH);
    return { universe, genesis, empire: universe.birth(genesis) };
  };
  const timesOf = (empire: Played, id: string) => {
    const at = (event: string) => empire.echoes.find((echo) => echo.id === `${id}:${event}`)!.at;
    return { from: at('started'), to: at('completed') };
  };
  const RESEARCH = 200;

  /** the laboratory of a planet is extended while a research runs that P1 pays for */
  const extendedMeanwhile = (planet: string, interruptedBy?: PhelopmentIdentifier[]) => {
    const played = interruptible(interruptedBy);
    played.empire.command('P1', interrupting(order('energy')), BIRTH);
    played.empire.command(planet, interrupting(order('lab', LAB)), BIRTH + HOUR);
    return played;
  };

  it('stands still for that time and loses nothing', () => {
    const { empire } = extendedMeanwhile('P1', [LAB]);
    empire.update(LATER);
    const [research, lab] = [timesOf(empire, 'energy'), timesOf(empire, 'lab')];
    expect(lab.from).toBe(BIRTH + HOUR);
    expect(lab.to).toBeGreaterThan(lab.from);
    expect(research).toEqual({ from: BIRTH, to: BIRTH + RESEARCH + lab.to - lab.from });
  });

  it('goes on where no rule interrupts it, and beside the laboratory of another planet', () => {
    for (const { empire } of [extendedMeanwhile('P1'), extendedMeanwhile('P2', [LAB])]) {
      empire.update(LATER);
      expect(timesOf(empire, 'energy').to).toBe(BIRTH + RESEARCH);
    }
  });

  it('does not start before the laboratory is done, is not paid until then and can be cancelled', () => {
    const { empire } = interruptible([LAB]);
    empire.command('P1', interrupting(order('lab', LAB)), BIRTH);
    empire.command('P1', interrupting(order('energy')), BIRTH + 1);
    empire.command('P1', interrupting(order('never')), BIRTH + 1);
    const held = salties(empire, 'P1');
    empire.update(BIRTH + 2);
    expect(empire.entity('P1').interruptsResearch).toBe(true);
    expect(salties(empire, 'P1')).toBeGreaterThanOrEqual(held);
    empire.command('P1', cancel('never'), BIRTH + 2);

    empire.update(LATER);
    expect(empire.entity('P1').interruptsResearch).toBe(false);
    expect(timesOf(empire, 'energy').from).toBe(timesOf(empire, 'lab').to);
  });

  it('is foreseen the way it is played, before and during the interruption and after it', () => {
    const { empire } = extendedMeanwhile('P1', [LAB]);
    empire.command('P1', interrupting(order('again')), BIRTH + HOUR);
    empire.command('P1', interrupting(order('lab again', LAB)), BIRTH + HOUR);
    const foreseen = () =>
      empire.research!.queue.map(({ startAt, completeAt }) => [startAt, completeAt]);
    const first = foreseen();
    const to = empire.entity('P1').queue[0].completeAt;
    for (const tick of [BIRTH + HOUR + 1, to - 1, to, to + 1]) {
      empire.update(tick);
      expect(foreseen()).toEqual(first);
    }
    empire.update(LATER * 2);
    expect(['energy', 'again'].map((id) => Object.values(timesOf(empire, id)))).toEqual(first);
  });

  it('is played the same in one step and tick by tick, by the replay and from a snapshot', () => {
    const { universe, genesis, empire: atOnce } = extendedMeanwhile('P1', [LAB]);
    const { empire: slowly } = extendedMeanwhile('P1', [LAB]);
    atOnce.update(LATER);
    for (let tick = BIRTH + HOUR; tick <= LATER; tick++) slowly.update(tick);
    expect(JSON.stringify(slowly)).toBe(JSON.stringify(atOnce));
    expect(universe.prove(genesis, atOnce).ok).toBe(true);
  });

  it('shows how much of it is done, which stands still as well', () => {
    const { empire } = extendedMeanwhile('P1', [LAB]);
    const lab = empire.entity('P1').queue[0];
    const done = () => empire.research!.progressOf('energy');
    expect(done()).toBe(HOUR / RESEARCH);
    empire.update(lab.completeAt);
    expect(done()).toBe(HOUR / RESEARCH);
    empire.update(lab.completeAt + 20);
    expect(done()).toBe((HOUR + 20) / RESEARCH);
  });

  it('says what an order waits for first', () => {
    const { empire } = interruptible([LAB]);
    empire.command('P1', interrupting(order('lab', LAB)), BIRTH);
    const [P1, P2] = empire.entities;
    const research = empire.research!;
    expect(research.forecast(ENERGY, 'up', P1)!.waitsFor).toBe('interruption');
    expect(research.forecast(ENERGY, 'up', P2)!.waitsFor).toBeUndefined();

    const { empire: poor } = start({ salties: 0 });
    expect(poor.research!.forecast(ENERGY, 'up', poor.entity('P1'))!.waitsFor).toBe('stock');
  });

  it('is refused for either order unless the player lets them interrupt each other', () => {
    const played = interruptible([LAB]);
    const { empire } = played;
    empire.command('P1', order('energy'), BIRTH);
    const before = JSON.stringify(empire);
    for (const grade of ['up', 'down'] as const) {
      const change = order('lab', LAB, grade);
      expect(() => empire.command('P1', change, BIRTH)).toThrow(ResearchInterrupted);
    }
    expect(JSON.stringify(empire)).toBe(before);
    empire.command('P1', order('mine', MINE), BIRTH);
    empire.command('P2', order('elsewhere', LAB), BIRTH);
    expect(() => empire.command('P2', order('behind'), BIRTH)).toThrow(ResearchInterrupted);

    empire.command('P1', interrupting(order('lab', LAB)), BIRTH);
    expect(empire.log.at(-1)!.payload).toEqual(order('lab', LAB).payload);
    empire.update(LATER);
    expect(played.universe.prove(played.genesis, empire).ok).toBe(true);
  });

  it('is refused only for as long as the other is open, and where a rule interrupts it', () => {
    const { empire } = interruptible([LAB]);
    empire.command('P1', order('energy'), BIRTH);
    empire.command('P1', order('lab', LAB), LATER);
    empire.command('P1', order('more'), 2 * LATER);
    expect(empire.log).toHaveLength(3);

    const free = interruptible().empire;
    free.command('P1', order('energy'), BIRTH);
    free.command('P1', order('lab', LAB), BIRTH);
    expect(free.log).toHaveLength(2);
  });
});

describe('a network of laboratories', () => {
  const [NETWORK, DEEP] = [123, 114];
  const asking = (type: number, lab: number) =>
    new PhelopmentRequirement<Resources, PhelopmentIdentifier>(
      type,
      ResourceCollection.fromArray<Resources>([new SaltyResource(100)]),
      2,
      [{ type: LAB, level: lab }],
      5,
    );
  const linkedRules = rules
    .withRequirements({
      ...requirements,
      [ENERGY]: cheap,
      [NETWORK]: asking(NETWORK, 1),
      [DEEP]: asking(DEEP, 3),
    })
    .with({
      researchTime: {
        divisor: 1,
        untimed: [],
        speed: { [LAB]: Phormula.linear(1, 1) },
        network: { technology: NETWORK, laboratory: LAB },
      },
    });
  const timeWith = (links: number, laboratories: number[], type = ENERGY) => {
    const planets = laboratories.map(
      (level, i) =>
        new Phlame<Resources, PhelopmentIdentifier>(
          `P${i}`,
          new Economy(`P${i}`, stockOf(5000), [new Phelopment(LAB, level)], linkedRules),
        ),
    );
    const technologies = [ENERGY, NETWORK, DEEP].map(
      (technology) =>
        new Phelopment<Resources, PhelopmentIdentifier>(
          technology,
          technology === NETWORK ? links : 0,
        ),
    );
    const research = new Phlame<Resources, PhelopmentIdentifier>(
      'E',
      new Economy('E', stockOf(0), technologies, linkedRules),
    );
    const empire = new Empire<Resources, PhelopmentIdentifier>('E', planets, [], research);
    return empire.research!.estimate(type, 'up', planets[0])!.duration;
  };

  it('adds the highest others to the one that pays, one for each level', () => {
    expect([0, 1, 2, 3, 4].map((links) => timeWith(links, [1, 2, 7, 4]))).toEqual(
      [1, 1 + 7, 1 + 7 + 4, 1 + 7 + 4 + 2, 1 + 7 + 4 + 2].map((sum) => Math.floor(200 / (1 + sum))),
    );
  });

  it('leaves out a laboratory that could not research this itself', () => {
    expect(timeWith(2, [3, 2, 4], DEEP)).toBe(Math.floor(200 / (1 + 3 + 4)));
    expect(timeWith(2, [3, 2, 1], DEEP)).toBe(Math.floor(200 / (1 + 3)));
  });
});

describe('a technology that raises what is produced', () => {
  const TANK = 12;
  const boosted = rules
    .withProsumptions({
      [MINE]: { salties: Phormula.linear(0, 100), energy: Phormula.linear(0, -100) },
      [POWER]: { energy: Phormula.linear(0, 100) },
      [TANK]: { salties: Phormula.linear(0, -10) },
    })
    .with({ productionBoosts: { [ENERGY]: { salties: Phormula.linear(1, 0.1) } } });
  const ratesKnowing = (level: number) => {
    const built = [new Phelopment(MINE, 1), new Phelopment(POWER, 1), new Phelopment(TANK, 1)];
    const economy = new Economy('P', stockOf(5000), built, boosted, [{ type: ENERGY, level }]);
    const rates = new Map(economy.resources.productionTable.map(([type, rate]) => [type, rate]));
    return [rates.get('salties'), rates.get('energy')];
  };

  it('counts for its resource alone, and not for what is consumed', () => {
    expect([0, 1, 5].map(ratesKnowing)).toEqual([
      [90, 0],
      [100, 0],
      [140, 0],
    ]);
  });
});

describe('what an empire knows', () => {
  const PLANT = 12;
  const universe = new Universe<Resources, PhelopmentIdentifier>(
    rules.withProsumptions({
      [PLANT]: { energy: Phormula.compound(100, 1, { type: ENERGY, step: 1 }) },
    }),
    {
      stock: stockOf(5000),
      phelopments: [new Phelopment(PLANT, 1), new Phelopment(LAB, 1)],
      technologies: [new Phelopment(ENERGY, 0)],
    },
  );
  const energies = (empire: Played) =>
    empire.entities.map(({ productionTable }) => productionTable[0][1]);

  it('counts on every planet once it is known, and in a save that is opened again', () => {
    const empire = universe.birth(universe.genesis('E', ['P1', 'P2'], BIRTH));
    empire.command('P1', order('energy'), BIRTH);
    const [{ completeAt }] = empire.research!.queue;
    expect(energies(empire.update(completeAt - 1))).toEqual([100, 100]);
    expect(energies(empire.update(completeAt))).toEqual([200, 200]);

    const planets = empire.entities.map(
      ({ id, phelopments }) =>
        new Phlame(id, new Economy(id, stockOf(5000), [...phelopments], universe.phormulae)),
    );
    expect(energies(new Empire('E', planets))).toEqual([100, 100]);
    expect(energies(new Empire('E', planets, [], empire.research))).toEqual([200, 200]);
    expect(JSON.stringify(empire.entities[0])).not.toContain('knowledge');
  });
});

describe('a save with research', () => {
  type Save = SaveJSON<Resources, PhelopmentIdentifier>;
  function saved(setup?: Setup) {
    const { universe, genesis, empire } = start(setup);
    empire.command('P1', order('mine', MINE), BIRTH);
    if (empire.research) empire.command('P1', order('energy'), BIRTH);
    empire.update(BIRTH + 30);
    return copy<Save>(universe.save(genesis, { timewarp: false }, empire));
  }

  it('names the technologies, which a universe without any leaves out', () => {
    expect(saved().empire.research).toMatchObject({
      id: 'E',
      phelopments: [{ type: ENERGY }],
      actions: [{ concerns: 'P1' }],
    });
    expect(saved({ technologies: undefined }).empire.research?.phelopments).toHaveLength(1);
    const { empire } = beforeResearch();
    expect(empire).not.toHaveProperty('research');
  });

  function beforeResearch() {
    const universe = new Universe<Resources, PhelopmentIdentifier>(rules, {
      stock: stockOf(5000),
      phelopments: [new Phelopment(MINE, 1), new Phelopment(POWER, 2), new Phelopment(LAB, 1)],
    });
    const genesis = universe.genesis('E', ['P1', 'P2'], BIRTH);
    const empire = universe.birth(genesis);
    empire.command('P1', order('mine', MINE), BIRTH);
    empire.update(BIRTH + 30);
    return copy<Save>(universe.save(genesis, { timewarp: false }, empire));
  }

  it('from before there was any moves along', () => {
    const save = beforeResearch();
    const universe = universeWith();
    const moved = copy(universe.adopt(save)!);
    expect(universe.owns(moved)).toBe(true);
    const { research, ...rest } = moved.empire;
    expect(rest).toEqual(save.empire);
    expect(research).toMatchObject({ phelopments: [{ type: ENERGY, level: 0 }], actions: [] });
  });

  it('moves along when a technology is added, and knows no more than its log leads to', () => {
    const save = saved();
    const OTHER = 109;
    const withMore = universeWith({
      technologies: [new Phelopment(ENERGY, 0), new Phelopment(OTHER, 0)],
    });
    const moved = copy(withMore.adopt(save)!);
    expect(moved.empire.research!.phelopments.map(({ type }) => type)).toEqual([ENERGY, OTHER]);

    const known = save.empire.research!.phelopments[0].level;
    save.empire.research!.phelopments[0].level += 1;
    expect(copy(withMore.adopt(save)!).empire.research!.phelopments[0].level).toBe(known);
  });
});
