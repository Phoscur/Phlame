import { ActionTypes } from './Action';
import { defaultPhelopments, phormulae, requirements, stock, type Resources } from './examples';
import {
  DependenciesUnmet,
  HighestLevelReached,
  NotCancellable,
  NothingToDowngrade,
  type Command,
  CommandRefused,
  QueueFull,
  TickObserved,
} from './Command';
import type { PhelopmentIdentifier } from './Phelopment';
import { PhelopmentRequirement } from './PhelopmentRequirement';
import { Universe } from './Universe';

const universe = new Universe<Resources, PhelopmentIdentifier>(phormulae, {
  stock,
  phelopments: defaultPhelopments,
});
const BIRTH = 10;
const newborn = () => universe.birth(universe.genesis('E', ['P1', 'P2'], BIRTH));

const upgrade = (id: string, at?: number): Command => ({
  type: 'update',
  payload: { id, phelopmentID: 2, grade: 'up' },
  at,
});
const cancel = (action: string, at?: number): Command => ({
  type: 'cancel',
  payload: { action },
  at,
});

function refusalOf(command: () => unknown): Error {
  try {
    command();
  } catch (e) {
    return e as Error;
  }
  throw new Error('The command was taken');
}

describe('commanding an empire', () => {
  it('logs an upgrade for the planet it names, at the tick it names', () => {
    const empire = newborn();
    const entry = empire.command('P2', upgrade('a', 12), 15);

    expect(entry).toEqual({
      seq: 0,
      tick: 12,
      type: ActionTypes.UPDATE,
      concerns: ['P2'],
      payload: { id: 'a', phelopmentID: 2, grade: 'up' },
    });
    expect(empire.log).toEqual([entry]);
    expect(empire.lastTick).toBe(12);
    expect(empire.entity('P1').upcoming).toHaveLength(0);
    expect(empire.entity('P2').upcoming).toHaveLength(1);
  });

  it('logs a cancel as a command of its own', () => {
    const empire = newborn();
    empire.command('P1', upgrade('a'), BIRTH);
    const entry = empire.command('P1', cancel('a'), BIRTH);

    expect(entry).toMatchObject({ seq: 1, type: ActionTypes.CANCEL, payload: { action: 'a' } });
    expect(empire.entity('P1').upcoming).toHaveLength(0);
  });

  it('orders nothing ahead of now, and now when no tick is named', () => {
    const empire = newborn();
    expect(empire.command('P1', upgrade('ahead', 99), 15).tick).toBe(15);
    expect(empire.command('P1', upgrade('unnamed'), 16).tick).toBe(16);
  });

  it('refuses a tick it has observed', () => {
    const empire = newborn();
    empire.update(20);
    const refusal = refusalOf(() => empire.command('P1', upgrade('a', 19), 25));

    expect(refusal).toBeInstanceOf(TickObserved);
    expect(refusal.message).toBe('Cannot backdate to tick 19: tick 20 is observed');
    expect(empire.log).toEqual([]);
  });

  it('refuses a build when the queue is full', () => {
    const empire = newborn();
    for (const id of ['a', 'b', 'c', 'd', 'e']) empire.command('P1', upgrade(id), BIRTH);
    const refusal = refusalOf(() => empire.command('P1', upgrade('f'), BIRTH));

    expect(refusal).toBeInstanceOf(QueueFull);
    expect(refusal.message).toBe('Queue is full (5/5)');
    expect(empire.log).toHaveLength(5);
  });

  const downgrade = (id: string): Command => ({
    type: 'update',
    payload: { id, phelopmentID: 2, grade: 'down' },
  });
  const levelOf = (empire: ReturnType<typeof newborn>) =>
    empire.entity('P1').phelopments.find(({ type }) => type === 2)!.level;

  it('refuses a downgrade below level 0, counted from the orders that wait', () => {
    const empire = newborn();
    const start = levelOf(empire);
    for (let level = start; level > 0; level--) {
      empire.command('P1', downgrade(`down-${level}`), BIRTH);
    }
    expect(empire.entity('P1').orderedLevel(2)).toBe(0);
    const refusal = refusalOf(() => empire.command('P1', downgrade('below'), BIRTH));
    expect(refusal).toBeInstanceOf(NothingToDowngrade);
    expect(refusal).toBeInstanceOf(CommandRefused);
    expect(empire.log).toHaveLength(start);

    empire.command('P1', upgrade('up'), BIRTH);
    expect(empire.command('P1', downgrade('back'), BIRTH).payload).toMatchObject({ id: 'back' });
  });

  it('refuses to cancel an upgrade whose level a later downgrade takes back', () => {
    const empire = newborn();
    for (let level = levelOf(empire); level > 0; level--) {
      empire.command('P1', downgrade(`down-${level}`), BIRTH);
    }
    empire.command('P1', upgrade('up'), BIRTH);
    expect(empire.entity('P1').isNeeded('up')).toBe(false);
    empire.command('P1', downgrade('back'), BIRTH);
    expect(empire.entity('P1').isNeeded('up')).toBe(true);
    expect(refusalOf(() => empire.command('P1', cancel('up'), BIRTH))).toBeInstanceOf(
      NotCancellable,
    );
    empire.command('P1', cancel('back'), BIRTH);
    expect(empire.command('P1', cancel('up'), BIRTH).type).toBe(ActionTypes.CANCEL);
  });

  describe('up to the highest level', () => {
    const limitedTo = (highest: number) => {
      const { costs, costFactor, dependencies } = requirements[2]!;
      const limited = new PhelopmentRequirement(2, costs, costFactor, dependencies, highest);
      return new Universe<Resources, PhelopmentIdentifier>(
        phormulae.withRequirements({ ...requirements, 2: limited }),
        { stock, phelopments: defaultPhelopments },
      );
    };
    const HIGHEST = 2;
    const rules = limitedTo(HIGHEST);
    const start = () => rules.birth(rules.genesis('E', ['P1'], BIRTH));

    it('refuses an upgrade beyond it, counted from the orders that wait', () => {
      const empire = start();
      expect(levelOf(empire)).toBe(HIGHEST - 1);
      empire.command('P1', upgrade('last'), BIRTH);

      const refusal = refusalOf(() => empire.command('P1', upgrade('beyond'), BIRTH));
      expect(refusal).toBeInstanceOf(HighestLevelReached);
      expect(refusal).toBeInstanceOf(CommandRefused);
      expect(empire.log).toHaveLength(1);

      empire.command('P1', downgrade('down'), BIRTH);
      expect(empire.command('P1', upgrade('again'), BIRTH).payload).toMatchObject({ id: 'again' });
    });

    it('refuses to cancel a downgrade that a later upgrade counts on', () => {
      const empire = start();
      empire.command('P1', upgrade('last'), BIRTH);
      empire.command('P1', downgrade('down'), BIRTH);
      expect(empire.entity('P1').isNeeded('down')).toBe(false);
      empire.command('P1', upgrade('again'), BIRTH);

      expect(empire.entity('P1').isNeeded('down')).toBe(true);
      const refusal = refusalOf(() => empire.command('P1', cancel('down'), BIRTH));
      expect(refusal).toBeInstanceOf(NotCancellable);
    });

    it('has no estimate there, and voids an upgrade that a log holds all the same', () => {
      const empire = start();
      const planet = empire.entity('P1');
      for (const id of ['last', 'beyond']) {
        empire.enqueue(ActionTypes.UPDATE, upgrade(id).payload, [planet], BIRTH);
      }
      empire.update(BIRTH + 500);

      expect(levelOf(empire)).toBe(HIGHEST);
      expect(planet.estimate(2, 'up')).toBeUndefined();
      expect(planet.forecast(2, 'up')).toBeUndefined();
      expect(planet.estimate(2, 'down')).toBeDefined();
      expect(planet.echoes.at(-1)!.payload).toMatchObject({ action: 'beyond', event: 'voided' });
    });

    it('keeps a save when the limit rises, and takes one that is beyond a lower limit back to it', () => {
      const genesis = rules.genesis('E', ['P1'], BIRTH);
      const empire = rules.birth(genesis);
      empire.command('P1', upgrade('last'), BIRTH);
      empire.update(BIRTH + 500);
      expect(levelOf(empire)).toBe(HIGHEST);
      const text = JSON.stringify(rules.save(genesis, { timewarp: false }, empire));
      const save = JSON.parse(text) as ReturnType<typeof rules.save>;

      const raised = limitedTo(HIGHEST + 5);
      const moved = raised.adopt(save)!;
      expect(JSON.stringify(moved.empire)).toBe(JSON.stringify(save.empire));
      expect(raised.owns(moved)).toBe(true);
      const { empire: lowered } = limitedTo(HIGHEST - 1).adopt(save)!;
      const [{ phelopments }] = lowered.entities;
      expect(Math.max(...phelopments.map(({ level }) => level))).toBe(HIGHEST - 1);
    });
  });

  describe('with dependencies', () => {
    const [MINE, POWER, NEEDED] = [2, 4, 3];
    const { costs, costFactor } = requirements[POWER]!;
    const dependent = (level: number) =>
      new Universe<Resources, PhelopmentIdentifier>(
        phormulae.withRequirements({
          ...requirements,
          [POWER]: new PhelopmentRequirement(POWER, costs, costFactor, [{ type: MINE, level }]),
        }),
        { stock, phelopments: defaultPhelopments },
      );
    const rules = dependent(NEEDED);
    const start = () => rules.birth(rules.genesis('E', ['P1'], BIRTH));
    const upgradePower: Command = {
      type: 'update',
      payload: { id: 'power', phelopmentID: POWER, grade: 'up' },
    };

    it('refuses an upgrade until they are met, by the orders that wait at the latest', () => {
      const empire = start();
      empire.command('P1', upgrade('first'), BIRTH);
      expect(empire.entity('P1').unmet(POWER)).toEqual([{ type: MINE, level: NEEDED }]);

      const refusal = refusalOf(() => empire.command('P1', upgradePower, BIRTH));
      expect(refusal).toBeInstanceOf(DependenciesUnmet);
      expect(refusal.message).toBe('Cannot upgrade [4]: it needs [2] at level 3');
      expect(empire.log).toHaveLength(1);

      empire.command('P1', upgrade('second'), BIRTH);
      expect(empire.command('P1', upgradePower, BIRTH).payload).toMatchObject({ id: 'power' });
    });

    it('takes a downgrade all the same', () => {
      const payload = { id: 'down', phelopmentID: POWER, grade: 'down' } as const;
      expect(start().command('P1', { type: 'update', payload }, BIRTH).payload).toEqual(payload);
    });

    it('refuses to cancel what a later order depends on', () => {
      const empire = start();
      for (const id of ['first', 'second']) empire.command('P1', upgrade(id), BIRTH);
      expect(empire.entity('P1').isNeeded('second')).toBe(false);
      empire.command('P1', upgradePower, BIRTH);

      expect(refusalOf(() => empire.command('P1', cancel('second'), BIRTH))).toBeInstanceOf(
        NotCancellable,
      );
      expect(empire.command('P1', cancel('power'), BIRTH).type).toBe(ActionTypes.CANCEL);
    });

    it('never asks a log for them, so that raising one keeps every save', () => {
      const genesis = rules.genesis('E', ['P1'], BIRTH);
      const empire = rules.birth(genesis);
      for (const id of ['first', 'second']) empire.command('P1', upgrade(id), BIRTH);
      empire.command('P1', upgradePower, BIRTH);
      empire.update(BIRTH + 500);
      const text = JSON.stringify(rules.save(genesis, { timewarp: false }, empire));
      const save = JSON.parse(text) as ReturnType<typeof rules.save>;

      const moved = dependent(NEEDED + 5).adopt(save)!;
      expect(JSON.stringify(moved.empire)).toBe(JSON.stringify(save.empire));
    });
  });

  it('still replays a log that went below level 0 before that was refused', () => {
    const played = newborn();
    const levels = levelOf(played) + 1;
    for (let i = 0; i < levels; i++) {
      const payload = { id: `down-${i}`, phelopmentID: 2, grade: 'down' };
      played.enqueue(ActionTypes.UPDATE, payload, [played.entity('P1')], BIRTH);
    }
    const replayed = newborn().applyLog(played.log, BIRTH);
    expect(replayed.toJSON()).toEqual(played.toJSON());
    expect(replayed.entity('P1').orderedLevel(2)).toBe(-1);
  });

  it('refuses to cancel what is not queued', () => {
    const empire = newborn();
    const refusal = refusalOf(() => empire.command('P1', cancel('nobody'), BIRTH));

    expect(refusal).toBeInstanceOf(NotCancellable);
    expect(refusal.message).toBe('Cannot cancel [nobody]: not queued');
  });

  it('tells a refusal from a broken command', () => {
    const empire = newborn();
    for (const broken of [
      () => empire.command('nowhere', upgrade('a'), BIRTH),
      () => empire.command('P1', upgrade('a', 10.5), 15),
    ]) {
      expect(refusalOf(broken)).not.toBeInstanceOf(CommandRefused);
    }
  });

  it('reads like any other error in a message', () => {
    expect(`${new QueueFull(5, 5)}`).toBe('Error: Queue is full (5/5)');
  });
});
