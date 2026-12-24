import { describe, expect, it } from 'vitest';
import { elements } from './elements';
import { catalog, facelessElements, missingFromCatalog } from './catalog.registry';

const definedTags = elements.map(([tag]) => tag);

describe('catalog registry', () => {
  it('shows every element the game defines, or names it as a faceless context', () => {
    expect(missingFromCatalog(definedTags)).toEqual([]);
  });

  it('goes red for an element that is defined but has no entry', () => {
    expect(missingFromCatalog([...definedTags, 'ph-planted'])).toEqual(['ph-planted']);
  });

  it('lists the faceless contexts the ticket names, and only those', () => {
    expect([...facelessElements].sort()).toEqual(
      ['debug-ctx', 'empire-ctx', 'game-ctx', 'ph-ctx', 'zeit-ctx'].sort(),
    );
  });

  it('gives every entry a unique title and at least one state', () => {
    const titles = catalog.map((entry) => entry.title);
    expect(new Set(titles).size).toBe(titles.length);
    for (const entry of catalog) {
      expect(entry.states.length, entry.title).toBeGreaterThan(0);
    }
  });

  it('draws every state without throwing', () => {
    for (const entry of catalog) {
      for (const state of entry.states) {
        expect(() => String(state.draw()), `${entry.title}: ${state.name}`).not.toThrow();
      }
    }
  });

  it('draws the planet states the ticket asks for from real fixtures', () => {
    const planet = catalog.find((entry) => entry.tag === 'ph-planet')!;
    const html = Object.fromEntries(planet.states.map((s) => [s.name, String(s.draw())]));

    expect(Object.keys(html)).toEqual([
      'fresh',
      'queue building',
      'queue waiting for resources',
      'level 0',
      'energy deficit',
    ]);
    expect(html['queue building']).toMatch(/\(in \d+ ticks?\)/);
    expect(html['queue building'].match(/phlame-cancel-btn/g)).toHaveLength(1);
    expect(html['queue waiting for resources']).toContain('(waiting for resources)');
    expect(html['level 0']).not.toContain('data-direction="down"');
    expect(html['energy deficit']).toMatch(/energy-rate">-\d+/);
  });

  it('shows every colour token of the styles, by night and by day', () => {
    const swatches = catalog.find((entry) => entry.title === 'Colour tokens')!;
    const html = Object.fromEntries(swatches.states.map((s) => [s.name, String(s.draw())]));

    expect(Object.keys(html)).toEqual(expect.arrayContaining(['ground', 'ink', 'metallic']));
    expect(html.ground).toMatch(/#101820.*night/s);
    expect(html.ground).toMatch(/#f4f2e9.*day/s);
  });

  it('draws resource pills at zero, thousands and billions', () => {
    const pills = catalog.find((entry) => entry.tag === 'ph-resources')!;
    const html = pills.states.map((s) => String(s.draw()));

    expect(pills.states.map((s) => s.name)).toEqual(['zero', 'thousands', 'billions']);
    expect(html[0]).toContain('resource-amount font-mono">0<');
    expect(html[1]).toContain('resource-amount font-mono">12,345<');
    expect(html[2]).toMatch(/resource-amount font-mono">\d+(\.\d+)?G</);
  });
});
