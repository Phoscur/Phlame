import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { Injector } from '@joist/di';
import { Sandbox } from '../../../tools/sandbox/sandbox';
import { Data, FileSaveStore } from '../../data.server';
import { EngineService } from '../../engine.server';
import type { PhlameSave } from '../../save-store';
import type { ImportReady } from '../save-file';
import { BrowserSaveStore } from '../save-store.browser';
import { beforeTheDearerMetal, beforeTheLiquidMine, playedIn } from './fixtures/earlier-universe';
import { EmpireService } from './services';
import { BROWSER_SID, BrowserSession, SHOW_ANEW } from './session';
import { universe } from './universe';

const MS_PER_TICK = 10_000;
const BIRTH = 1000;
const LATER = 1500;
const SID = 'AAAAAAAA';
const key = new BrowserSaveStore().keyOf(BROWSER_SID);
const stored = () => localStorage.getItem(key)!;

class DataInMemory extends Data {
  files = new Map<string, string>();
  override init = async () => true;
  override save = async (file: string, data: object) =>
    void this.files.set(file, JSON.stringify(data));
  override load = async (file: string) => JSON.parse(this.files.get(file) ?? '') as unknown;
}

function tab() {
  const showAnew = vi.fn();
  const injector = new Injector({ providers: [[SHOW_ANEW, { factory: () => showAnew }]] });
  const session = injector.inject(BrowserSession);
  /** starts the game and shows its empire, as the page does */
  const open = async () => {
    const started = await session.start();
    injector.inject(EmpireService).setupFromJSON(started.empire.toJSON());
    return started;
  };
  return { session, open, showAnew };
}

const levelsIn = ({ empire }: PhlameSave) =>
  Object.fromEntries(empire.entities[0].phelopments.map(({ type, level }) => [type, level]));

const orderLiquid = {
  type: 'update',
  payload: { id: 'A-LIQUID01', phelopmentID: 'mine-liquid', grade: 'up' },
  at: LATER,
} as const;

async function serverHolding(save: PhlameSave, environment = 'test') {
  const data = new DataInMemory(environment);
  const engine = new Injector({ providers: [[Data, { factory: () => data }]] }).inject(
    EngineService,
  );
  await engine.start(environment);
  const path = new FileSaveStore(data).fileOf(SID);
  data.files.set(path, JSON.stringify({ sid: SID, save }));
  const file = () => (JSON.parse(data.files.get(path)!) as { save: PhlameSave }).save;
  return { engine, file };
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

describe('a save from before a building was added', () => {
  const save = playedIn(beforeTheLiquidMine, BIRTH);

  it('is from another universe and does not know the building', () => {
    expect(universe.owns(save)).toBe(false);
    expect(levelsIn(save)).toEqual({
      'mine-metallic': 2,
      'mine-crystalline': 1,
      'power-solar': 1,
      'power-fusion': 0,
      lab: 0,
      robotics: 0,
      nanites: 0,
    });
  });

  it('moves along when the game starts, and builds the new building', async () => {
    localStorage.setItem(key, JSON.stringify(save));
    const { session } = tab();

    const { empire, sessionLost } = await session.start();

    expect(sessionLost).toBe(false);
    const moved = JSON.parse(stored()) as PhlameSave;
    expect(universe.owns(moved)).toBe(true);
    expect(levelsIn(moved)).toEqual({ ...levelsIn(save), 'mine-liquid': 0 });
    expect(moved.empire.log).toEqual(save.empire.log);
    expect(moved.empire.entities[0].stock).toEqual(save.empire.entities[0].stock);

    await session.command(empire.id, empire.entities[0].id, orderLiquid);
    const sandbox = Sandbox.fromJSON(JSON.parse(stored()) as PhlameSave);
    expect(sandbox.replayCheck().ok).toBe(true);
    expect(levelsIn(sandbox.advance(200).toJSON())['mine-liquid']).toBe(1);
  });

  it('is played by two tabs that start on it, without starting anew', async () => {
    localStorage.setItem(key, JSON.stringify(save));
    const [first, second] = [tab(), tab()];
    const { empire } = await first.open();
    await second.open();

    await first.session.command(empire.id, empire.entities[0].id, orderLiquid);
    const orderAgain = { ...orderLiquid, payload: { ...orderLiquid.payload, id: 'A-LIQUID02' } };
    await second.session.command(empire.id, empire.entities[0].id, orderAgain);

    expect((JSON.parse(stored()) as PhlameSave).empire.log).toHaveLength(3);
    expect(second.showAnew).not.toHaveBeenCalled();
  });

  it('plays on when there is no room to store it', async () => {
    localStorage.setItem(key, JSON.stringify(save));
    vi.spyOn(BrowserSaveStore.prototype, 'save').mockRejectedValue(new Error('QuotaExceeded'));

    const { empire, sessionLost } = await tab().session.start();

    expect(sessionLost).toBe(false);
    expect(empire.entities[0].phelopments.map(({ type }) => type)).toContain('mine-liquid');
    expect(stored()).toBe(JSON.stringify(save));
  });

  it('moves along through the import', async () => {
    const text = JSON.stringify(save);
    const proof = await tab().session.proveImport({ size: text.length, text: async () => text });

    await (proof as ImportReady).accept();

    expect(JSON.parse(stored())).toEqual(JSON.parse(JSON.stringify(universe.adopt(save))));
  });

  it.each(['test', 'production'])(
    'loads on the %s server, whose file changes with the next save only',
    async (environment) => {
      const { engine, file } = await serverHolding(save, environment);

      const empire = await engine.loadEmpire(SID);
      expect(file()).toEqual(save);

      await engine.saveSession({ sid: SID, empire });
      expect(universe.owns(file())).toBe(true);
      expect(universe.owns(file().genesis)).toBe(true);
      expect(levelsIn(file())).toHaveProperty('mine-liquid', 0);
    },
  );

  it('loads in the sandbox', () => {
    expect(Sandbox.fromJSON(save).replayCheck().ok).toBe(true);
  });
});

describe('a save from before a price it has paid was changed', () => {
  const save = playedIn(beforeTheDearerMetal, BIRTH);
  const text = JSON.stringify(save);

  it('is refused by the browser, which leaves it stored as it is', async () => {
    localStorage.setItem(key, text);

    expect((await tab().session.start()).sessionLost).toBe(true);
    expect(stored()).toBe(text);
  });

  it('is refused by the import', async () => {
    const proof = await tab().session.proveImport({ size: text.length, text: async () => text });

    expect(proof).toEqual({ refused: 'universe' });
  });

  it('is refused by the server', async () => {
    const { engine } = await serverHolding(save);

    await expect(engine.loadEmpire(SID)).rejects.toMatchObject({
      code: 401,
      message: expect.stringContaining('another universe'),
    });
  });

  it('is refused by the sandbox', () => {
    expect(() => Sandbox.fromJSON(save)).toThrow('Phingerprint mismatch');
  });
});
