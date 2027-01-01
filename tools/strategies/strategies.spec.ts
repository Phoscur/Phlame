import { describe, expect, it } from 'vite-plus/test';
import {
  best,
  birth,
  buildables,
  buildingFaster,
  buildListOf,
  doctrines,
  formatBuildList,
  goals,
  officers,
  openings,
  parseBuildList,
  play,
  replays,
  startOfTheGame,
  type Amounts,
  type Buildable,
  type Doctrine,
  type Officer,
  type Orbit,
  withDoctrine,
  withOfficer,
} from './strategies';
import { ActionTypes } from '@phlame/engine';
import { phormulae } from '../../src/app/engine/phelopments';
import { gameUniverse } from '../../src/app/engine/universe';

const stocked: Amounts = [500, 500, 500];
const nothing: Amounts = [0, 0, 0];

function everyListUpTo(length: number): Buildable[][] {
  if (length === 0) return [[]];
  const shorter = everyListUpTo(length - 1);
  const longest = shorter.filter((list) => list.length === length - 1);
  return [...shorter, ...longest.flatMap((list) => buildables.map((type) => [...list, type]))];
}

it('builds at the same speed under the same rules', () => {
  expect(buildingFaster(1).phingerprint).toBe(phormulae.phingerprint);
  expect(buildingFaster(10).phingerprint).not.toBe(phormulae.phingerprint);
});

it('plays a list as the game does, from the same start', () => {
  const list = parseBuildList('SMLCSL');
  const empire = gameUniverse.birth(gameUniverse.genesis('player', ['home']));
  const home = empire.entity('home');
  const stockOf = (planet: typeof home) =>
    Object.fromEntries(planet.toJSON().stock.resources.map(({ type, amount }) => [type, amount]));
  const before = stockOf(home);
  expect([before.metallic, before.crystalline, before.liquid ?? 0]).toEqual(startOfTheGame);

  for (const [n, phelopmentID] of list.entries()) {
    const payload = { id: `order-${n}`, phelopmentID, grade: 'up' as const };
    empire.enqueue(ActionTypes.UPDATE, payload, [home], empire.lastTick);
    empire.update(home.queue[0]!.completeAt);
  }
  empire.update(60);

  const after = stockOf(home);
  const { stock } = play(startOfTheGame, list, 60);
  expect([after.metallic, after.crystalline, after.liquid]).toEqual(stock);
});

describe('an officer', () => {
  const made = (officer: Officer, share: number) =>
    play(stocked, [], 100, withOfficer(officer, share)).produced;

  it('without a share changes no rule', () => {
    for (const officer of Object.keys(officers) as Officer[]) {
      expect(withOfficer(officer, 0).phingerprint, officer).toBe(phormulae.phingerprint);
    }
  });

  it('raises the yield of one building and leaves its demand and the others alone', () => {
    const [metal, crystal, liquid] = play(stocked, [], 100).produced;
    expect(made('metal', 1)).toEqual([metal * 2, crystal, liquid]);
    expect(made('crystal', 1)).toEqual([metal, crystal * 2, liquid]);
    expect(made('energy', 0.5)).toEqual([metal, crystal, liquid]);
    const demand = (rules: typeof phormulae) => rules.prosumptionFor('mine-metallic').energy!.at(3);
    expect(demand(withOfficer('metal', 0.5))).toBe(demand(phormulae));
  });
});

describe('the best build list for a start and an end', () => {
  it.each([
    { name: 'produced', start: stocked, faster: 1, until: 12 },
    { name: 'stock', start: stocked, faster: 1, until: 12 },
    { name: 'weighed', start: stocked, faster: 1, until: 12 },
    { name: 'produced', start: nothing, faster: 1, until: 30 },
    { name: 'weighed', start: nothing, faster: 1, until: 30 },
    { name: 'produced', start: nothing, faster: 10, until: 20 },
    { name: 'stock', start: nothing, faster: 10, until: 20 },
  ] as const)(
    'is not beaten by any short list on $name from $start.0, builds $faster times as fast',
    ({ name, start, faster, until }) => {
      const goal = goals[name];
      const rules = buildingFaster(faster);
      const position = best(openings(birth(start), until, goal, 16, rules), until, goal, rules);
      const champion = goal(play(start, buildListOf(position), until, rules));
      const rivals = everyListUpTo(4).map((rival) => goal(play(start, rival, until, rules)));

      expect(champion).toBeGreaterThanOrEqual(Math.max(...rivals) - 1e-6);
    },
  );

  it.each([
    { start: stocked, faster: 1, until: 40 },
    { start: stocked, faster: 1, until: 100 },
    { start: nothing, faster: 1, until: 60 },
    { start: nothing, faster: 10, until: 50 },
    { start: stocked, faster: 10, until: 50 },
  ])(
    'ends on the engine where the search said, from $start.0 to $until, $faster times as fast',
    ({ start, faster, until }) => {
      const rules = buildingFaster(faster);
      const goal = goals.produced;
      // a narrow search: its list need not be the best one to end where it says
      const position = best(openings(birth(start), until, goal, 4, rules), until, goal, rules);
      const list = buildListOf(position);
      const onTheEngine = play(start, list, position.tick, rules);

      expect(list.length).toBeGreaterThan(3);
      for (const i of [0, 1, 2] as const) {
        expect(onTheEngine.stock[i]).toBeCloseTo(position.stock[i], 6);
        expect(onTheEngine.produced[i]).toBeCloseTo(position.produced[i], 6);
      }
    },
  );

  it('keeps the ways that serve the goal when it cannot keep them all', () => {
    const rules = buildingFaster(10);
    const { stock } = goals;
    const until = 20;
    const narrow = best(openings(birth(nothing), until, stock, 4, rules), until, stock, rules);
    const wide = best(openings(birth(nothing), until, stock, Infinity, rules), until, stock, rules);
    const valueOf = (list: Buildable[]) => stock(play(nothing, list, until, rules));

    expect(valueOf(buildListOf(narrow))).toBeCloseTo(valueOf(buildListOf(wide)), 6);
  });

  it('counts the cost of a build that is still running at the end as spent', () => {
    const list: Buildable[] = ['mine-metallic'];
    const idle = play(stocked, [], 1);
    const midBuild = play(stocked, list, 1);

    expect(goals.stock(midBuild)).toBeLessThan(goals.stock(idle));
    expect(goals.produced(midBuild)).toBeCloseTo(goals.produced(idle), 6);
  });

  it('counts what was invested as produced', () => {
    const idle = play(stocked, [], 100);
    const oneMine = play(stocked, ['power-solar', 'mine-metallic'], 100);

    expect(goals.produced(idle)).toBe(goals.stock(idle) - goals.stock({ ...idle, stock: stocked }));
    expect(goals.produced(oneMine)).toBeGreaterThan(goals.produced(idle));
  });
});

describe('build list parsing and sets goal', () => {
  it('parses and formats M/C/L/S build lists', () => {
    const list = parseBuildList('smcl, S');
    expect(list).toEqual([
      'power-solar',
      'mine-metallic',
      'mine-crystalline',
      'mine-liquid',
      'power-solar',
    ]);
    expect(formatBuildList(list)).toBe('SMCLS');
    expect(() => parseBuildList('SMX')).toThrow(/Unknown build letter/);
  });

  it('scores sets by the 3:2:1 bottleneck so excess metal adds nothing', () => {
    const balanced = { produced: [300, 200, 100] as Amounts, stock: [0, 0, 0] as Amounts };
    const metalHeavy = { produced: [3000, 200, 100] as Amounts, stock: [0, 0, 0] as Amounts };
    const noLiquid = { produced: [3000, 2000, 0] as Amounts, stock: [0, 0, 0] as Amounts };

    expect(goals.sets(balanced)).toBe(100);
    expect(goals.sets(metalHeavy)).toBe(100);
    expect(goals.sets(noLiquid)).toBe(0);
  });
});

describe('structural doctrines', () => {
  it('changes rules for every doctrine except none', () => {
    expect(withDoctrine('none').phingerprint).toBe(phormulae.phingerprint);
    for (const doctrine of doctrines) {
      if (doctrine === 'none') continue;
      expect(withDoctrine(doctrine).phingerprint, doctrine).not.toBe(phormulae.phingerprint);
    }
  });

  it('gives overdrive metal upkeep on crystal and liquid mines plus higher energy demand', () => {
    const overdrive = withDoctrine('overdrive');
    expect(overdrive.prosumptionFor('mine-crystalline').metallic!.at(2)).toBeLessThan(0);
    expect(overdrive.prosumptionFor('mine-liquid').metallic!.at(2)).toBeLessThan(0);
    expect(overdrive.prosumptionFor('mine-metallic').energy!.at(2)).toBeLessThan(
      phormulae.prosumptionFor('mine-metallic').energy!.at(2),
    );
  });

  it.each([
    'none',
    'overdrive',
    'regenerative',
    'industrial',
  ] as const satisfies readonly Doctrine[])(
    'matches the real engine under %s doctrine on sets',
    (doctrine) => {
      const rules = withDoctrine(doctrine);
      const until = 60;
      const position = best(
        openings(birth(startOfTheGame), until, goals.sets, 4, rules),
        until,
        goals.sets,
        rules,
      );
      const list = buildListOf(position);
      const onTheEngine = play(startOfTheGame, list, position.tick, rules);

      expect(replays(startOfTheGame, list, until, rules)).toBe(true);

      expect(list.length).toBeGreaterThan(2);
      for (const i of [0, 1, 2] as const) {
        expect(onTheEngine.stock[i]).toBeCloseTo(position.stock[i], 6);
        expect(onTheEngine.produced[i]).toBeCloseTo(position.produced[i], 6);
      }
    },
  );
});

describe('solar orbit cycles', () => {
  const orbit: Orbit = { period: 40, amplitude: 0.5 };

  it('matches the constant-solar engine when amplitude is zero', () => {
    const list = parseBuildList('SMSMCL');
    const steady = play(stocked, list, 80);
    const flatOrbit = play(stocked, list, 80, phormulae, { period: 40, amplitude: 0 });
    expect(flatOrbit).toEqual(steady);
  });

  it('throttles balanced mines during dim orbit phases and agrees with openings search', () => {
    const steady = play(stocked, [], 80);
    const cycling = play(stocked, [], 80, phormulae, orbit);
    expect(goals.produced(cycling)).toBeLessThan(goals.produced(steady));

    const until = 60;
    const position = best(
      openings(birth(stocked), until, goals.sets, 4, phormulae, orbit),
      until,
      goals.sets,
      phormulae,
      orbit,
    );
    const replayed = play(stocked, buildListOf(position), position.tick, phormulae, orbit);
    for (const i of [0, 1, 2] as const) {
      expect(replayed.stock[i]).toBeCloseTo(position.stock[i], 6);
      expect(replayed.produced[i]).toBeCloseTo(position.produced[i], 6);
    }
  });

  it('rejects invalid orbit parameters', () => {
    expect(() => play(stocked, [], 20, phormulae, { period: 1, amplitude: 0.5 })).toThrow();
    expect(() => play(stocked, [], 20, phormulae, { period: 40, amplitude: 1 })).toThrow();
  });
});
