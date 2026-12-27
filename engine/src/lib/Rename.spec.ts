import { ActionTypes } from './Action';
import { LONGEST_NAME, NameTooLong } from './Command';
import { defaultPhelopments, phormulae, stock, type Resources } from './examples';
import type { PhelopmentIdentifier } from './Phelopment';
import { Universe } from './Universe';

const universe = new Universe<Resources, PhelopmentIdentifier>(phormulae, {
  stock,
  phelopments: defaultPhelopments,
});
const BIRTH = 10;
const genesis = universe.genesis('E', ['P1', 'P2'], BIRTH);

function born() {
  const empire = universe.birth(genesis);
  const rename = (name: string) =>
    empire.command('P2', { type: 'rename', payload: { name } }, empire.lastTick);
  return { empire, rename, names: () => empire.entities.map(({ name }) => name) };
}

describe('the name of a planet', () => {
  it('is missing until the player gives one, by a command in the log', () => {
    const { empire, rename, names } = born();
    expect(names()).toEqual([undefined, undefined]);
    expect(rename('  Alpha \n Beta ')).toEqual({
      seq: 0,
      tick: BIRTH,
      type: ActionTypes.RENAME,
      concerns: ['P2'],
      payload: { name: 'Alpha Beta' },
    });
    expect(names()).toEqual([undefined, 'Alpha Beta']);
    expect(empire.entity('P2').upcoming).toHaveLength(0);
  });

  it('goes again when it is left empty', () => {
    const { rename, names } = born();
    rename('Alpha');
    rename('  ');
    expect(names()).toEqual([undefined, undefined]);
  });

  it('has as many letters as a name may have, however they are written', () => {
    const { empire, rename, names } = born();
    rename('🪐'.repeat(LONGEST_NAME));
    expect(() => rename('a'.repeat(LONGEST_NAME + 1))).toThrow(NameTooLong);
    expect(names()[1]).toBe('🪐'.repeat(LONGEST_NAME));
    expect(empire.log).toHaveLength(1);
  });

  it('stays through time and building, and a replay agrees', () => {
    const { empire, rename, names } = born();
    rename('Alpha');
    empire.command(
      'P2',
      { type: 'update', payload: { id: 'a', phelopmentID: 2, grade: 'up' } },
      BIRTH,
    );
    empire.update(BIRTH + 5000);
    expect(names()).toEqual([undefined, 'Alpha']);
    expect(universe.prove(genesis, empire).ok).toBe(true);
  });
});
