import { describe, expect, it } from 'vite-plus/test';
import {
  best,
  birth,
  buildables,
  buildingFaster,
  buildListOf,
  goals,
  officers,
  openings,
  play,
  type Amounts,
  type Buildable,
  type Officer,
  withOfficer,
} from './strategies';
import { phormulae } from '../../src/app/engine/phelopments';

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
