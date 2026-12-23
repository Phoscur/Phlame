import { describe, expect, it } from 'vite-plus/test';
import {
  best,
  birth,
  buildables,
  buildingFaster,
  buildListOf,
  goals,
  openings,
  play,
  type Amounts,
  type Buildable,
} from './strategies';
import { phormulae } from '../../src/app/engine/phelopments';

const scarce: Amounts = [500, 500, 500];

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

describe('the best build list for a start and an end', () => {
  it.each(['produced', 'stock'] as const)('is not beaten by any short list on %s', (name) => {
    const goal = goals[name];
    const until = 12;
    const position = best(openings(birth(scarce), until), until, goal);
    const list = buildListOf(position);
    const rivals = everyListUpTo(4).map((rival) => goal(play(scarce, rival, until)));

    expect(goal(play(scarce, list, until))).toBeGreaterThanOrEqual(Math.max(...rivals));
  });

  it('ends on the engine where the search said it would', () => {
    for (const until of [40, 150]) {
      const position = best(openings(birth(scarce), until), until, goals.produced);
      const list = buildListOf(position);
      const onTheEngine = play(scarce, list, position.tick);

      expect(list.length).toBeGreaterThan(3);
      for (const i of [0, 1, 2] as const) {
        expect(onTheEngine.stock[i]).toBeCloseTo(position.stock[i], 6);
        expect(onTheEngine.produced[i]).toBeCloseTo(position.produced[i], 6);
      }
    }
  });

  it('counts what was invested as produced', () => {
    const idle = play(scarce, [], 100);
    const oneMine = play(scarce, ['power-solar', 'mine-metallic'], 100);

    expect(goals.produced(idle)).toBe(goals.stock(idle) - goals.stock({ ...idle, stock: scarce }));
    expect(goals.produced(oneMine)).toBeGreaterThan(goals.produced(idle));
  });
});
