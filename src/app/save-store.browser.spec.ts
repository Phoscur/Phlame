import { beforeEach, describe, expect, it } from 'vite-plus/test';
import {
  NotFoundError,
  SaveSchemaError,
  SessionCorruptError,
  type PhlameSave,
} from '../save-store';
import { fromGenesis, genesisFor, phormulae } from './engine';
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
