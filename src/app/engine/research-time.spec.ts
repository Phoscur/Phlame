import { describe, expect, it } from 'vite-plus/test';
import { empireWith } from './fixtures/rich-empire';
import { nextLevel, scaling, speedOf } from './next-level';
import { pace, phormulae } from './phelopments';

const later = 100_000;

const timeWith = (lab: number, factories = {}) =>
  nextLevel(empireWith({ lab, ...factories }).planet, 'tech-energy')!.duration;

describe('the time of a research', () => {
  it.each([1, 2, 5, 12])(
    'is that of the original, by the pace of this universe, with a laboratory at level %d',
    (lab) => {
      const { planet } = empireWith({ lab });
      const { cost, duration } = nextLevel(planet, 'tech-energy')!;
      const [metal, crystal] = ['metallic', 'crystalline'].map(
        (type) => cost.asArray.find((resource) => resource.type === type)?.amount ?? 0,
      );
      const hours = (metal + crystal) / (1000 * (1 + lab));

      const ticks = Math.floor((hours * 60) / pace.research);
      expect(duration).toBe(Math.max(phormulae.minBuildTime, ticks));
    },
  );

  it('is not shortened by the factories', () => {
    expect(timeWith(1, { robotics: 9, nanites: 2 })).toBe(timeWith(1));
  });

  it('is what the card said, and a replay agrees', () => {
    const { universe, genesis, empire, planet, order } = empireWith({ lab: 3 });
    const { duration } = nextLevel(planet, 'tech-energy')!;
    order('tech-energy');
    empire.update(empire.lastTick + later);

    const [started, completed] = empire.research!.echoes;
    expect(completed.at - started.at).toBe(duration);
    expect(universe.prove(genesis, empire).ok).toBe(true);
  });

  it('goes by the laboratory that will stand by then, on the card', () => {
    const { planet, order } = empireWith({ lab: 1 });
    order('lab');
    expect(nextLevel(planet, 'tech-energy')!.duration).toBe(timeWith(2));
  });

  it('shows on the card of the laboratory, level by level', () => {
    const { planet } = empireWith({ lab: 2 });
    const speeds = scaling(planet, 'lab', 2).map(({ level }) => speedOf('lab', level));
    expect(speeds).toEqual([3, 4, 5].map((times) => ({ of: 'research', times })));
    expect(speedOf('robotics', 1)).toEqual({ of: 'building', times: 2 });
    expect(speedOf('mine-metallic', 1)).toBeUndefined();
  });
});

describe('a laboratory that is extended while a research runs', () => {
  const race = (steps: number[]) => {
    const { universe, genesis, empire, order } = empireWith({ lab: 1, 'tech-energy': 1 });
    order('tech-energy');
    const start = empire.lastTick;
    empire.update(start + 1);
    order('lab');
    for (const step of steps) empire.update(start + step);
    const at = (home: typeof empire.research, event: string) =>
      home!.echoes.find(({ id }) => id.endsWith(event))!.at - start;
    return {
      from: at(empire.entities[0], 'started'),
      lab: at(empire.entities[0], 'completed'),
      research: at(empire.research, 'completed'),
      proven: universe.prove(genesis, empire).ok,
    };
  };

  it('interrupts it, and then counts for it from its start', () => {
    const { from, lab, research, proven } = race([later]);
    expect(research).toBeGreaterThan(lab);
    expect(research - (lab - from)).toBe(timeWith(2, { 'tech-energy': 1 }));
    expect(proven).toBe(true);
  });

  it('ends it at the same tick, however time was split', () => {
    const every = Array.from({ length: 400 }, (_, i) => i + 2);
    expect(race([...every, later])).toEqual(race([later]));
  });
});
