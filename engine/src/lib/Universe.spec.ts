import { ActionTypes } from './Action';
import type { SaveJSON } from './EmpireLog';
import {
  defaultPhelopments,
  emptyStock,
  phormulae,
  requirements,
  stock,
  type Resources,
} from './examples';
import { Phelopment, type PhelopmentIdentifier } from './Phelopment';
import { PhelopmentRequirement } from './PhelopmentRequirement';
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
  it('is identified by its rules and by what a planet starts with', () => {
    const start = { stock, phelopments: defaultPhelopments };
    const same = new Universe<Resources, PhelopmentIdentifier>(phormulae, start);
    const poorer = new Universe<Resources, PhelopmentIdentifier>(phormulae, {
      ...start,
      stock: emptyStock,
    });
    const higher = new Universe<Resources, PhelopmentIdentifier>(phormulae, {
      ...start,
      phelopments: defaultPhelopments.map((phelopment) => phelopment.upgraded),
    });

    expect(same.phingerprint).toBe(universe.phingerprint);
    const all = [universe, elsewhere, poorer, higher].map((one) => one.phingerprint);
    expect(new Set(all).size).toBe(all.length);
  });

  it('refuses a save from another start as foreign, and never as a broken replay', () => {
    const { genesis, empire } = played();
    const save = universe.save(genesis, { timewarp: false }, empire);
    const poorer = new Universe<Resources, PhelopmentIdentifier>(phormulae, {
      stock: emptyStock,
      phelopments: defaultPhelopments,
    });

    expect(poorer.owns(save)).toBe(false);
    expect(() => poorer.prove(genesis, empire)).toThrow('Phingerprint mismatch');
  });

  it('takes in a save that was named by the rules alone, as all were before', () => {
    const { genesis, empire } = played();
    const save = universe.save(genesis, { timewarp: false }, empire);
    const named = { universe: phormulae.phingerprint };
    const before = { ...save, ...named, genesis: { ...genesis, ...named } };

    expect(universe.owns(before)).toBe(false);
    expect(JSON.stringify(universe.adopt(before))).toBe(JSON.stringify(save));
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

  describe('adopts', () => {
    type Save = SaveJSON<Resources, PhelopmentIdentifier>;
    const copy = <T>(value: T) => JSON.parse(JSON.stringify(value)) as T;
    const playedSave = () => {
      const { genesis, empire } = played();
      return copy<Save>(universe.save(genesis, { timewarp: true }, empire));
    };
    const DEARER = 1.1;
    const withDearer = (type: number) => {
      const { costs, costFactor, dependencies } = requirements[type]!;
      const dearer = new PhelopmentRequirement(type, costs.times(DEARER), costFactor, dependencies);
      return new Universe<Resources, PhelopmentIdentifier>(
        phormulae.withRequirements({ ...requirements, [type]: dearer }),
        { stock, phelopments: defaultPhelopments },
      );
    };
    const withOneMore = new Universe<Resources, PhelopmentIdentifier>(otherRules, {
      stock,
      phelopments: [new Phelopment(3, 0), ...defaultPhelopments],
    });

    it('its own save untouched', () => {
      const save = playedSave();
      expect(universe.adopt(save)).toBe(save);
    });

    it('a save from other rules that lead to the same snapshot', () => {
      const save = playedSave();
      const moved = elsewhere.adopt(save)!;

      expect(elsewhere.owns(moved)).toBe(true);
      expect(elsewhere.owns(moved.genesis)).toBe(true);
      expect(moved.settings).toEqual(save.settings);
      expect(copy(moved.empire)).toEqual(save.empire);
      expect(elsewhere.adopt(moved)).toBe(moved);
    });

    it('a save without a phelopment that is new, and gives it to every planet', () => {
      const save = playedSave();
      const moved = copy(withOneMore.adopt(save)!);

      for (const [i, planet] of save.empire.entities.entries()) {
        const added = { type: 3, level: 0, speed: 100 };
        const phelopments = [added, ...planet.phelopments];
        expect(moved.empire.entities[i]).toEqual({ ...planet, phelopments });
      }
    });

    it('a save that never paid the price that changed as it is, and one that did as another', () => {
      const built = 2;
      const neverBuilt = 1;
      expect(withDearer(neverBuilt).move(playedSave())!.isAnother).toBe(false);
      expect(withDearer(built).move(playedSave())!.isAnother).toBe(true);
    });

    it('a save that claims more than its log leads to with what the log leads to', () => {
      const richer = playedSave();
      richer.empire.entities[0].stock.resources[0].amount += 1;
      richer.empire.entities[1].phelopments[0].level += 1;
      const { save, isAnother } = elsewhere.move(richer)!;
      expect(isAnother).toBe(true);
      expect(copy(save.empire)).toEqual(playedSave().empire);
    });

    it('a save with a phelopment that is unknown here without that phelopment', () => {
      const moved = copy(withOneMore.adopt(playedSave())!);
      expect(copy(universe.adopt(moved)!).empire).toEqual(playedSave().empire);
    });

    it('a save with a command for nobody without that command', () => {
      const lost = playedSave();
      const [forNobody, ...others] = lost.empire.log;
      forNobody.concerns = ['P-NOBODY'];
      const { save } = elsewhere.move(lost)!;
      expect(save.empire.log.map(({ payload }) => payload)).toEqual(
        others.map(({ payload }) => payload),
      );
    });

    it('no save without a whole tick', () => {
      const timeless = playedSave();
      timeless.empire.entities[0].tick = Infinity;
      expect(elsewhere.adopt(timeless)).toBeUndefined();
    });
  });
});
