import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { menuIsOpen, setMenu, watchMenu } from './menu';

describe('the side menu', () => {
  let wide = true;
  let screenChanged = () => {};

  beforeEach(() => {
    wide = true;
    localStorage.clear();
    delete document.documentElement.dataset.menu;
    vi.stubGlobal('matchMedia', () => ({
      get matches() {
        return wide;
      },
      addEventListener: (_: string, listener: () => void) => (screenChanged = listener),
      removeEventListener: () => (screenChanged = () => {}),
    }));
  });
  afterEach(() => vi.unstubAllGlobals());

  async function paint() {
    const html = await readFile(path.resolve('src/app/index.html'), 'utf8');
    const head = html.slice(0, html.indexOf('<link rel="stylesheet"'));
    const [script] = [...head.matchAll(/<script>([^]*?)<\/script>/g)]
      .map(([, source]) => source)
      .filter((source) => source.includes('dataset.menu'));
    delete document.documentElement.dataset.menu;
    new Function(script)();
  }

  it('starts closed, and as it was left on a wide screen', async () => {
    await paint();
    expect(menuIsOpen()).toBe(false);
    setMenu(true);
    await paint();
    expect(menuIsOpen()).toBe(true);
    setMenu(false);
    await paint();
    expect(menuIsOpen()).toBe(false);
  });

  it('starts closed on a phone, whatever a wide screen kept', async () => {
    setMenu(true);
    wide = false;
    await paint();
    expect(menuIsOpen()).toBe(false);
  });

  it('leaves what a wide screen kept alone while it is used on a phone', () => {
    setMenu(true);
    wide = false;
    setMenu(false);
    expect(localStorage.getItem('menu')).toBe('open');
  });

  it('closes when the screen becomes narrow and comes back when it is wide again', () => {
    setMenu(true);
    const stop = watchMenu(() => {});
    wide = false;
    screenChanged();
    expect(menuIsOpen()).toBe(false);
    wide = true;
    screenChanged();
    expect(menuIsOpen()).toBe(true);
    stop();
  });

  it('opens in a browser that stores nothing', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => {
      throw new DOMException('denied', 'SecurityError');
    });
    setMenu(true);
    expect(menuIsOpen()).toBe(true);
  });
});
