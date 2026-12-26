import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { Injector } from '@joist/di';
import { Sandbox } from '../../../tools/sandbox/sandbox';
import { Data, FileSaveStore } from '../../data.server';
import { EngineService } from '../../engine.server';
import type { PhlameSave } from '../../save-store';
import type { ImportReady } from '../save-file';
import { BrowserSaveStore } from '../save-store.browser';
import storedByAnEarlierVersion from './fixtures/stored-save.json?raw';
import { BROWSER_SID, BrowserSession } from './session';
import { universe } from './universe';

const MS_PER_TICK = 10_000;
/** the snapshot is from tick 1701: one build runs and one waits */
const LATER = 2500;
const save = JSON.parse(storedByAnEarlierVersion) as PhlameSave;
const text = JSON.stringify(save);
/** the rules have changed since, and led to the same planet: they have another name and new buildings */
const moved = JSON.parse(text.replaceAll(save.universe, universe.phingerprint)) as PhlameSave;
for (const { phelopments } of moved.empire.entities) {
  const known = phelopments.map(({ type }) => type);
  const newborn = universe.planet('newborn').toJSON().phelopments;
  phelopments.push(...newborn.filter(({ type }) => !known.includes(type)));
}
const { research } = universe.birth(moved.genesis).update(moved.empire.entities[0].tick).toJSON();
moved.empire.research = research;
const movedText = JSON.stringify(moved);
const key = new BrowserSaveStore().keyOf(BROWSER_SID);

class DataInMemory extends Data {
  files = new Map<string, string>();
  override init = async () => true;
  override save = async (file: string, data: object) =>
    void this.files.set(file, JSON.stringify(data));
  override load = async (file: string) => JSON.parse(this.files.get(file) ?? '') as unknown;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
  vi.setSystemTime(LATER * MS_PER_TICK);
  vi.spyOn(console, 'log').mockImplementation(() => {});
  localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('a save stored by an earlier version', () => {
  it('loads in the browser, and only its universe changes and what is new there', async () => {
    localStorage.setItem(key, text);
    const session = new Injector().inject(BrowserSession);

    const { empire, sessionLost } = await session.start();

    expect(sessionLost).toBe(false);
    expect(JSON.stringify(empire)).toBe(JSON.stringify(moved.empire));
    expect((await session.exportSave())!.text).toBe(movedText);
  });

  it('plays on in the browser with its history unchanged', async () => {
    localStorage.setItem(key, text);
    const session = new Injector().inject(BrowserSession);
    await session.start();
    await session.command(save.empire.id, save.empire.entities[0].id, {
      type: 'update',
      payload: { id: 'A-NEXT1111', phelopmentID: 'mine-liquid', grade: 'up' },
      at: LATER,
    });

    const { empire, ...birth } = JSON.parse(localStorage.getItem(key)!) as PhlameSave;
    const { empire: before, ...birthBefore } = JSON.parse(movedText) as PhlameSave;
    expect(JSON.stringify(birth)).toBe(JSON.stringify(birthBefore));
    expect(JSON.stringify(empire.log.slice(0, -1))).toBe(JSON.stringify(before.log));
    expect(Sandbox.fromJSON(JSON.parse(localStorage.getItem(key)!)).replayCheck().ok).toBe(true);
  });

  it('is proven by the import, with the same changes', async () => {
    const session = new Injector().inject(BrowserSession);
    const proof = await session.proveImport({ size: text.length, text: async () => text });

    await (proof as ImportReady).accept();

    expect(localStorage.getItem(key)).toBe(movedText);
  });

  it('is proven by the server, with the same changes', async () => {
    const sid = 'AAAAAAAA';
    const data = new DataInMemory('test');
    const engine = new Injector({ providers: [[Data, { factory: () => data }]] }).inject(
      EngineService,
    );
    await engine.start('test');
    const path = new FileSaveStore(data).fileOf(sid);
    data.files.set(path, JSON.stringify({ sid, save }));

    const empire = await engine.loadEmpire(sid);
    await engine.saveSession({ sid, empire });

    expect(data.files.get(path)).toBe(JSON.stringify({ sid, save: moved }));
  });

  it('is proven by the sandbox', () => {
    const sandbox = Sandbox.fromJSON(save);

    expect(sandbox.replayCheck().ok).toBe(true);
    expect(JSON.stringify(sandbox.toJSON().empire)).toBe(JSON.stringify(moved.empire));
  });
});
