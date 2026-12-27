import { readdirSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vite-plus/test';
import { worlds } from '../../tools/planets/worlds';
import { givenLooks } from './planet.names';
import { planetPictures } from './planet.pictures';

const root = `${import.meta.dirname}/../..`;
const styles = readFileSync(`${root}/src/app/styles.css`, 'utf8');

describe('the pictures of the planets', () => {
  it('are the ones the tool draws, each with its file', () => {
    expect([...planetPictures]).toEqual(Object.keys(worlds));
    const files = readdirSync(`${root}/public/planets`);
    expect(files.sort()).toEqual(planetPictures.map((name) => `${name}.webp`).sort());
  });

  it.each(planetPictures)('%s is found by the styles, and light enough for a phone', (name) => {
    expect(styles).toContain(`[data-picture='${name}']`);
    expect(styles).toContain(`url('/planets/${name}.webp')`);
    expect(statSync(`${root}/public/planets/${name}.webp`).size).toBeLessThan(80_000);
  });

  it('differ within an empire, as long as there are enough, and stay when one is founded', () => {
    const planets = Array.from({ length: 12 }, (_, index) => ({ id: `P-${index}` }));
    const pictures = givenLooks(planets).map(({ picture }) => picture);
    expect(new Set(pictures).size).toBe(12);
    expect(givenLooks(planets.slice(0, 5)).map(({ picture }) => picture)).toEqual(
      pictures.slice(0, 5),
    );
  });

  it('do not go with the names', () => {
    const looks = Array.from({ length: 2000 }, (_, index) => givenLooks([{ id: `P-${index}` }])[0]);
    const ofOneName = looks.filter(({ name }) => name === looks[0].name);
    expect(new Set(ofOneName.map(({ picture }) => picture)).size).toBeGreaterThan(5);
  });
});
