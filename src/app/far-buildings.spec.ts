import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { farBuildingsShow, showFarBuildings } from './far-buildings';

describe('the choice to see the buildings that are far off', () => {
  beforeEach(() => {
    localStorage.clear();
    delete document.documentElement.dataset.farBuildings;
  });
  afterEach(() => vi.restoreAllMocks());

  async function paint() {
    const html = await readFile(path.resolve('src/app/index.html'), 'utf8');
    const [script] = [...html.matchAll(/<script>([^]*?)<\/script>/g)]
      .map(([, source]) => source)
      .filter((source) => source.includes('dataset.farBuildings'));
    delete document.documentElement.dataset.farBuildings;
    new Function(script)();
  }

  it('is no at first, and stays for the next visit', async () => {
    await paint();
    expect(farBuildingsShow()).toBe(false);
    showFarBuildings(true);
    await paint();
    expect(farBuildingsShow()).toBe(true);
    showFarBuildings(false);
    await paint();
    expect(farBuildingsShow()).toBe(false);
  });

  it('counts for this visit in a browser that stores nothing', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError');
    });
    showFarBuildings(true);
    expect(farBuildingsShow()).toBe(true);
  });
});
