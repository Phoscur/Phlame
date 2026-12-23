import { beforeEach, describe, expect, it } from 'vite-plus/test';
import {
  NotFoundError,
  SaveSchemaError,
  SessionCorruptError,
  type PhlameSave,
} from '../save-store';
import { fromGenesis, genesisFor, phormulae } from './engine';
import type { Handed, SaveHandover } from './save-handover';
import { BrowserSaveStore } from './save-store.browser';

function aSave(): PhlameSave {
  const genesis = genesisFor('E-AAAAAAAA', ['P-AAAAAAAA'], 7);
  return {
    version: 2,
    universe: phormulae.phingerprint,
    genesis,
    settings: { timewarp: false },
    empire: fromGenesis(genesis).toJSON(),
  };
}

describe('BrowserSaveStore', () => {
  const store = new BrowserSaveStore('/Phlame/');

  beforeEach(() => localStorage.clear());

  it('round-trips a save through localStorage unchanged', async () => {
    const save = aSave();
    expect(await store.exists('mine')).toBe(false);
    await store.save('mine', save);
    expect(await store.exists('mine')).toBe(true);
    expect(await store.load('mine')).toEqual(save);
  });

  it('refuses a save without genesis with the message of the schema', async () => {
    const { genesis: _genesis, ...broken } = aSave();
    localStorage.setItem(store.keyOf('mine'), JSON.stringify(broken));
    const loading = store.load('mine');
    await expect(loading).rejects.toBeInstanceOf(SaveSchemaError);
    await expect(loading).rejects.toMatchObject({
      code: 401,
      message: expect.stringMatching(/does not parse[\s\S]*at genesis/),
    });
  });

  it('refuses a save that is no JSON, and leaves it stored', async () => {
    localStorage.setItem(store.keyOf('mine'), '{ "version": 2,');
    await expect(store.load('mine')).rejects.toBeInstanceOf(SessionCorruptError);
    expect(localStorage.getItem(store.keyOf('mine'))).toBe('{ "version": 2,');
  });

  it('answers 404 for a save that was never stored, and after it was removed', async () => {
    await expect(store.load('mine')).rejects.toBeInstanceOf(NotFoundError);
    await store.save('mine', aSave());
    await store.remove('mine');
    await expect(store.load('mine')).rejects.toBeInstanceOf(NotFoundError);
  });

  it('keeps two games on one origin apart by their base path', async () => {
    await store.save('mine', aSave());
    expect(await new BrowserSaveStore('/Fork/').exists('mine')).toBe(false);
  });
});

class HandoverInMemory implements SaveHandover {
  #handed = new Map<string, Handed>();
  give = async (key: string, handed: Handed) => void this.#handed.set(key, handed);
  latest = async (key: string) => this.#handed.get(key);
}

describe('a tab whose localStorage lags behind the other tabs', () => {
  const handover = new HandoverInMemory();
  const store = new BrowserSaveStore('/Phlame/', handover);
  const first = aSave();
  const second: PhlameSave = { ...first, settings: { timewarp: true } };
  const underTheLock = () => store.exclusively('mine', async () => store.textOf('mine'));

  /** what this tab still sees of localStorage after the others changed it */
  async function lagBehind(change: () => Promise<void>) {
    const before = Object.entries({ ...localStorage });
    await change();
    localStorage.clear();
    for (const [key, value] of before) localStorage.setItem(key, value);
  }

  beforeEach(async () => {
    localStorage.clear();
    await store.save('mine', first);
  });

  it('reads the last write once it has the lock', async () => {
    await lagBehind(() => store.save('mine', second));
    expect(store.textOf('mine')).toBe(JSON.stringify(first));
    expect(await underTheLock()).toBe(JSON.stringify(second));
  });

  it('reads the last of several writes', async () => {
    await lagBehind(async () => {
      await store.save('mine', second);
      await store.save('mine', { ...second, settings: { timewarp: false } });
      await store.save('mine', second);
    });
    expect(await underTheLock()).toBe(JSON.stringify(second));
  });

  it('knows that the save was removed', async () => {
    await lagBehind(() => store.remove('mine'));
    expect(await underTheLock()).toBeNull();
  });

  it('keeps a save written past the handover, by hand or by an older version', async () => {
    localStorage.setItem(store.keyOf('mine'), 'by hand');
    expect(await underTheLock()).toBe('by hand');
  });

  it('keeps a save from before there was a handover', async () => {
    const earlier = new BrowserSaveStore('/Phlame/', new HandoverInMemory());
    localStorage.clear();
    localStorage.setItem(earlier.keyOf('mine'), JSON.stringify(first));
    await earlier.exclusively('mine', async () => {
      expect(await earlier.load('mine')).toEqual(first);
      await earlier.save('mine', second);
    });
    expect(earlier.textOf('mine')).toBe(JSON.stringify(second));
  });

  it('stores and reads without a handover where the browser refuses one', async () => {
    const refuse = () => Promise.reject(new Error('no IndexedDB here'));
    const alone = new BrowserSaveStore('/Phlame/', { give: refuse, latest: refuse });
    await alone.exclusively('mine', () => alone.save('mine', second));
    expect(await alone.exclusively('mine', () => alone.load('mine'))).toEqual(second);
  });
});
