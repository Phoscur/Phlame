import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import {
  NotFoundError,
  SaveSchemaError,
  SessionCorruptError,
  type PhlameSave,
} from '../save-store';
import { fromGenesis, genesisFor, phormulae } from './engine';
import { HandoverInMemory } from './fixtures/handover-in-memory';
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

describe('a tab whose localStorage lags behind the other tabs', () => {
  let handover: HandoverInMemory;
  let store: BrowserSaveStore;
  let other: BrowserSaveStore;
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
    handover = new HandoverInMemory();
    store = new BrowserSaveStore('/Phlame/', handover);
    other = new BrowserSaveStore('/Phlame/', handover);
    await store.save('mine', first);
  });

  afterEach(() => void vi.restoreAllMocks());

  it('reads the last write once it has the lock', async () => {
    await lagBehind(() => other.save('mine', second));
    expect(store.textOf('mine')).toBe(JSON.stringify(first));
    expect(await underTheLock()).toBe(JSON.stringify(second));
  });

  it('reads the last of several writes', async () => {
    await lagBehind(async () => {
      await other.save('mine', second);
      await other.save('mine', { ...second, settings: { timewarp: false } });
      await other.save('mine', second);
    });
    expect(await underTheLock()).toBe(JSON.stringify(second));
  });

  it('knows that the save was removed', async () => {
    await lagBehind(() => other.remove('mine'));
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

  it('takes the handover over an unreadable revision, and counts on from there', async () => {
    const revision = 'phlame-revision:/Phlame/:mine';
    await other.save('mine', second);
    for (const unreadable of ['corrupt', 'NaN', '-1', '1.5']) {
      localStorage.setItem(store.keyOf('mine'), JSON.stringify(first));
      localStorage.setItem(revision, unreadable);
      expect(await underTheLock()).toBe(JSON.stringify(second));
    }
    await store.exclusively('mine', () => store.save('mine', first));
    expect(localStorage.getItem(revision)).toBe('3');
    expect(await other.exclusively('mine', () => other.load('mine'))).toEqual(first);
  });

  it('gets over an unreadable revision in the handover', async () => {
    await handover.give(store.keyOf('mine'), { revision: NaN, text: 'broken' });
    expect(await underTheLock()).toBe(JSON.stringify(first));
    await store.exclusively('mine', () => store.save('mine', second));
    expect(await handover.latest(store.keyOf('mine'))).toMatchObject({ revision: 2 });
  });

  it('counts an order as stored although its revision finds no room', async () => {
    const setItem = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (
      this: Storage,
      key: string,
      value: string,
    ) {
      if (key.startsWith('phlame-revision:')) throw new DOMException('', 'QuotaExceededError');
      setItem.call(this, key, value);
    });
    await store.exclusively('mine', () => store.save('mine', second));
    vi.restoreAllMocks();
    expect(await other.exclusively('mine', () => other.load('mine'))).toEqual(second);
  });

  it('stores and reads without a handover where the browser refuses one', async () => {
    const refuse = () => Promise.reject(new Error('no IndexedDB here'));
    const alone = new BrowserSaveStore('/Phlame/', { give: refuse, latest: refuse });
    await alone.exclusively('mine', () => alone.save('mine', second));
    expect(await alone.exclusively('mine', () => alone.load('mine'))).toEqual(second);
  });
});
