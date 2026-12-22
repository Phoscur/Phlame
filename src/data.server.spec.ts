import { afterEach, beforeEach, describe, it, expect } from 'vite-plus/test';
import { mkdtemp, rm, writeFile } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';
import { Data, FileSaveStore, isValidSID } from './data.server';
import { fromGenesis, genesisFor, phormulae } from './app/engine';
import { SaveSchemaError, type PhlameSave } from './save-store';

describe('isValidSID', () => {
  it('accepts generated session IDs', () => {
    const data = new Data('test');
    for (let i = 0; i < 20; i++) {
      expect(isValidSID(data.generateID())).toBe(true);
    }
  });

  it('rejects malformed and traversal-style IDs', () => {
    expect(isValidSID('')).toBe(false);
    expect(isValidSID('SHORT')).toBe(false);
    expect(isValidSID('TOOLONGTOBEVALID')).toBe(false);
    expect(isValidSID('abcdefgh')).toBe(false);
    expect(isValidSID('/../../foo')).toBe(false);
    expect(isValidSID('..\\..\\zeit')).toBe(false);
    expect(isValidSID('A/../A/..')).toBe(false);
  });
});

describe('FileSaveStore session ID validation', () => {
  const store = new FileSaveStore(new Data('test'));
  const traversal = '/../../zeit';

  it('rejects loading a session with a traversal sid before touching the filesystem', async () => {
    await expect(store.load(traversal)).rejects.toMatchObject({ code: 404 });
  });

  it('reports traversal sids as non-existent sessions', async () => {
    expect(await store.exists(traversal)).toBe(false);
  });

  it('rejects saving a session with an invalid sid', async () => {
    const save = {} as PhlameSave;
    await expect(store.save(traversal, save)).rejects.toMatchObject({ code: 404 });
  });
});

describe('FileSaveStore', () => {
  const originalFolder = Data.FOLDER;
  let folder: string;
  let data: Data;
  let store: FileSaveStore;

  function aSave(sid: string): PhlameSave {
    const genesis = genesisFor(`E${sid}`, [`P${sid}`], 3);
    return {
      version: 2,
      universe: phormulae.phingerprint,
      genesis,
      settings: { timewarp: false },
      empire: fromGenesis(genesis).toJSON(),
    };
  }

  beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), 'phlame-store-'));
    Data.FOLDER = folder;
    data = new Data('test');
    await data.init('test');
    store = new FileSaveStore(data);
  });

  afterEach(async () => {
    Data.FOLDER = originalFolder;
    await rm(folder, { recursive: true, force: true });
  });

  it('round-trips a save unchanged', async () => {
    const sid = data.generateID();
    const save = aSave(sid);

    await store.save(sid, save);

    expect(await store.exists(sid)).toBe(true);
    expect(await store.load(sid)).toEqual(save);
  });

  it('reports a never-saved session as missing', async () => {
    const sid = data.generateID();
    expect(await store.exists(sid)).toBe(false);
    await expect(store.load(sid)).rejects.toMatchObject({ code: 404 });
  });

  it('refuses a save with a missing genesis with a schema error naming the field', async () => {
    const sid = data.generateID();
    const { genesis: _genesis, ...withoutGenesis } = aSave(sid);
    await writeFile(store.fileOf(sid), JSON.stringify({ sid, save: withoutGenesis }));

    const loading = store.load(sid);
    await expect(loading).rejects.toBeInstanceOf(SaveSchemaError);
    await expect(store.load(sid)).rejects.toThrow(/genesis/);
  });

  it('refuses a file that is not JSON as corrupt', async () => {
    const sid = data.generateID();
    await writeFile(store.fileOf(sid), '{ not json');

    await expect(store.load(sid)).rejects.toMatchObject({ code: 401 });
  });
});
