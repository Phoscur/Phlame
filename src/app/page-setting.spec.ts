import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as settings from './page-setting';

const html = document.documentElement;

describe.each(Object.entries(settings))('the setting %s', (_, setting) => {
  const forget = () => html.getAttributeNames().forEach((name) => html.removeAttribute(name));

  beforeEach(() => {
    localStorage.clear();
    forget();
  });
  afterEach(() => vi.restoreAllMocks());

  async function paint() {
    const page = await readFile(path.resolve('src/app/index.html'), 'utf8');
    const head = page.slice(0, page.indexOf('<link rel="stylesheet"'));
    const [script] = [...head.matchAll(/<script>([^]*?)<\/script>/g)]
      .map(([, source]) => source)
      .filter((source) => source.includes('far-buildings'));
    forget();
    new Function(script)();
  }

  it('is off at first, and stays for the next visit', async () => {
    await paint();
    expect(setting.isOn()).toBe(false);
    setting.toggle();
    await paint();
    expect(setting.isOn()).toBe(true);
    setting.toggle();
    await paint();
    expect(setting.isOn()).toBe(false);
  });

  it('changes nothing about the others', async () => {
    setting.toggle();
    await paint();
    expect(Object.values(settings).filter((other) => other.isOn())).toEqual([setting]);
  });

  it('counts for this visit in a browser that stores nothing', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError');
    });
    setting.toggle();
    expect(setting.isOn()).toBe(true);
  });
});
