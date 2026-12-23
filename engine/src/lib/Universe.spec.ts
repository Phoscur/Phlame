import { ActionTypes } from './Action';
import { defaultPhelopments, phormulae, stock, type Resources } from './examples';
import type { PhelopmentIdentifier } from './Phelopment';
import { Universe } from './Universe';

const universe = new Universe<Resources, PhelopmentIdentifier>(phormulae, {
  stock,
  phelopments: defaultPhelopments,
});
const otherRules = phormulae.withResourceTypes('gold');
const elsewhere = new Universe<Resources, PhelopmentIdentifier>(otherRules, {
  stock,
  phelopments: defaultPhelopments,
});

function played() {
  const genesis = universe.genesis('E', ['P1', 'P2'], 7);
  const empire = universe.birth(genesis);
  for (const id of ['P1', 'P2']) {
    const payload = { id: `build-${id}`, phelopmentID: 2, grade: 'up' };
    empire.enqueue(ActionTypes.UPDATE, payload, [empire.entity(id)], 9);
  }
  empire.update(60);
  return { genesis, empire };
}

describe('Universe', () => {
  it('is identified by the Phingerprint of its rules', () => {
    expect(universe.phingerprint).toBe(phormulae.phingerprint);
    expect(elsewhere.phingerprint).not.toBe(universe.phingerprint);
  });

  it('writes a genesis under its own Phingerprint', () => {
    expect(universe.genesis('E', ['P1'], 7)).toEqual({
      universe: universe.phingerprint,
      seed: '',
      empire: 'E',
      planets: ['P1'],
      tick: 7,
    });
    expect(universe.genesis('E', []).tick).toBe(0);
  });

  it('gives every planet of a genesis the same birth', () => {
    const empire = universe.birth(universe.genesis('E', ['P1', 'P2'], 7));
    const [first, second] = empire.toJSON().entities;

    expect(empire.id).toBe('E');
    expect(first).toMatchObject({ id: 'P1', tick: 7, stock: stock.toJSON() });
    expect(first.phelopments).toEqual(defaultPhelopments.map((p) => p.toJSON()));
    expect({ ...second, id: 'P1', name: 'P1' }).toEqual(first);
    expect(empire.log).toEqual([]);
  });

  it('gives no birth to a genesis from elsewhere', () => {
    expect(() => universe.birth(elsewhere.genesis('E', ['P1']))).toThrow('Phingerprint mismatch');
  });

  it('plays the empires it gives birth to by its own rules', () => {
    const lawless = new Universe<Resources, PhelopmentIdentifier>(phormulae.withRequirements({}), {
      stock,
      phelopments: defaultPhelopments,
    });
    const empire = lawless.birth(lawless.genesis('E', ['P1']));
    const payload = { id: 'a', phelopmentID: 2, grade: 'up' };
    empire.enqueue(ActionTypes.UPDATE, payload, empire.entities);
    expect(() => empire.update(1)).toThrow('Unknown phelopment requirement');
  });

  it('assembles a save it recognises, with its fields in the stored order', () => {
    const { genesis, empire } = played();
    const save = universe.save(genesis, { timewarp: true }, empire);

    expect(Object.keys(save)).toEqual(['version', 'universe', 'genesis', 'settings', 'empire']);
    expect(save).toEqual({
      version: 2,
      universe: universe.phingerprint,
      genesis,
      settings: { timewarp: true },
      empire: empire.toJSON(),
    });
    expect(universe.owns(save)).toBe(true);
    expect(universe.owns(save.genesis)).toBe(true);
    expect(elsewhere.owns(save)).toBe(false);
    expect(elsewhere.owns(save.genesis)).toBe(false);
  });

  it('proves a snapshot that is the replay of its log', () => {
    const { genesis, empire } = played();
    const proof = universe.prove(genesis, empire);

    expect(proof.ok).toBe(true);
    expect(proof.actual).toBe(proof.expected);
    expect(proof.replayed).not.toBe(empire);
    expect(JSON.stringify(proof.replayed)).toBe(JSON.stringify(empire));
  });

  it('proves neither a snapshot from another birth nor one that misses a command', () => {
    const { genesis, empire } = played();
    expect(universe.prove({ ...genesis, tick: 8 }, empire).ok).toBe(false);

    empire.log.pop();
    const { ok, expected, actual } = universe.prove(genesis, empire);
    expect(ok).toBe(false);
    expect(expected).toBe(JSON.stringify(empire));
    expect(actual).not.toBe(expected);
  });
});
