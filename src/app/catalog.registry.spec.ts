import { describe, expect, it } from 'vitest';
import { elements } from './elements';
import { catalog, facelessElements, missingFromCatalog } from './catalog.registry';
import { defaultPhelopments } from './engine/phelopments';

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
      'highest level',
      'with a name',
      'nanites in sight',
      'energy deficit',
    ]);
    expect(html['queue building']).toMatch(/Starts in<.*30s/s);
    const forms = ['strip', 'list'];
    expect(html['queue building'].match(/phlame-cancel-btn/g)).toHaveLength(forms.length);
    expect(html['queue waiting for resources']).toMatch(/Lacks stock.*no income/s);
    expect(html['level 0']).not.toContain('data-direction="down"');
    expect(html['highest level'].match(/building-complete/g)).toHaveLength(
      defaultPhelopments.length,
    );
    expect(html['highest level']).not.toContain('data-direction="up"');
  });

  it('shows every colour token of the styles, by night and by day', () => {
    const swatches = catalog.find((entry) => entry.title === 'Colour tokens')!;
    const html = Object.fromEntries(swatches.states.map((s) => [s.name, String(s.draw())]));

    expect(Object.keys(html)).toEqual(expect.arrayContaining(['ground', 'ink', 'metallic']));
    expect(html.ground).toMatch(/#101820.*night/s);
    expect(html.ground).toMatch(/#f4f2e9.*day/s);
  });

  it('draws the stock from nothing to billions, and marks only a store that is full', () => {
    const stock = catalog.find((entry) => entry.tag === 'ph-resources')!;
    const html = Object.fromEntries(stock.states.map((s) => [s.name, String(s.draw())]));

    expect(html.zero).toMatch(/resource-amount [^>]*>0</);
    expect(html.thousands).toMatch(/resource-amount [^>]*>12,345</);
    expect(html['as wide as it gets']).toMatch(/resource-amount [^>]*>2,000,000,000</);
    expect(html['energy deficit']).toMatch(/energy-balance [^>]*>-\d+</);
    expect(html['as wide as it gets']).not.toContain('Store full');
    expect(html['full stores'].match(/sr-only">Store full/g)).toHaveLength(2);
  });
});
