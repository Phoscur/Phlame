import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { appearances, connectAppearanceButtons, currentAppearance } from './appearance';

const pages = ['index.html', 'catalog.html'];

async function headScript(page: string) {
  const html = await readFile(path.resolve('src/app', page), 'utf8');
  const head = html.slice(0, html.indexOf('<link rel="stylesheet"'));
  return /<script>([^<]*)<\/script>/.exec(head)?.[1] ?? '';
}

describe('the appearance', () => {
  beforeEach(() => {
    localStorage.clear();
    delete document.documentElement.dataset.appearance;
    document.body.innerHTML = appearances
      .map((appearance) => `<button data-appearance-choice="${appearance}"></button>`)
      .join('');
  });
  afterEach(() => vi.restoreAllMocks());

  const button = (appearance: string) =>
    document.querySelector<HTMLElement>(`[data-appearance-choice=${appearance}]`)!;
  const pressed = () =>
    [...document.querySelectorAll<HTMLElement>('[aria-pressed=true]')].map(
      (element) => element.dataset.appearanceChoice,
    );

  it('is night until somebody chooses', () => {
    connectAppearanceButtons(document);
    expect(currentAppearance()).toBe('night');
    expect(pressed()).toEqual(['night']);
  });

  it.each(pages)('is applied by %s before the styles load', async (page) => {
    connectAppearanceButtons(document);
    button('day').click();
    expect(pressed()).toEqual(['day']);

    delete document.documentElement.dataset.appearance;
    new Function(await headScript(page))();
    expect(currentAppearance()).toBe('day');
  });

  it('holds for the page in a browser that stores nothing', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError');
    });
    connectAppearanceButtons(document);
    button('system').click();
    expect(currentAppearance()).toBe('system');
    expect(pressed()).toEqual(['system']);
  });

  it('is night when the stored word means nothing', async () => {
    localStorage.setItem('appearance', 'dusk');
    new Function(await headScript('index.html'))();
    expect(currentAppearance()).toBe('night');
  });
});
