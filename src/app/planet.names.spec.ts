import { describe, expect, it } from 'vite-plus/test';
import { phlameID } from './engine/ids';
import { givenNames, planetNames } from './planet.names';

const planets = (count: number) => Array.from({ length: count }, () => ({ id: phlameID() }));

describe('the names planets are given', () => {
  it('are short, and none stands in the list twice', () => {
    expect(new Set(planetNames).size).toBe(planetNames.length);
    expect(planetNames.filter((name) => !/^[A-Z][a-z]{2,9}$/.test(name))).toEqual([]);
  });

  it('stay the same for an id', () => {
    expect(givenNames([{ id: 'P-K7NQRSTV' }])).toEqual(givenNames([{ id: 'P-K7NQRSTV' }]));
  });

  it('are different ones within an empire, as long as there are enough', () => {
    const given = givenNames(planets(planetNames.length));
    expect(new Set(given).size).toBe(planetNames.length);
    expect(givenNames(planets(planetNames.length + 1))).toHaveLength(planetNames.length + 1);
  });

  it('do not change when another planet is founded', () => {
    const empire = planets(12);
    expect(givenNames(empire).slice(0, 11)).toEqual(givenNames(empire.slice(0, 11)));
  });

  it('are all drawn, none far more often than the others', () => {
    const times = new Map<string, number>();
    for (const planet of planets(6400)) {
      const [name] = givenNames([planet]);
      times.set(name, (times.get(name) ?? 0) + 1);
    }
    expect(times.size).toBe(planetNames.length);
    expect(Math.max(...times.values())).toBeLessThan(200);
  });
});
