import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { Injector } from '@joist/di';
import { Hono } from 'hono';
import { ActionTypes, type ID, type LogEntryJSON, type Command } from '@phlame/engine';
import { createActionsRoute } from '../../actions';
import { Data } from '../../data.server';
import { empireMiddleware } from '../../empire.middleware';
import { EngineService } from '../../engine.server';
import { HandoverInMemory } from '../fixtures/handover-in-memory';
import type { ImportReady } from '../save-file';
import type { SaveHandover } from '../save-handover';
import { BrowserSaveStore } from '../save-store.browser';
import { EngineFactory } from './factory';
import { EmpireService, COMMAND_PORT, type CommandPort } from './services';
import { BROWSER_SID, BrowserSession, SHOW_ANEW } from './session';
import { universe } from './universe';

const MS_PER_TICK = 10_000;
const BIRTH = 1000;
/** moves the clock, then lets the server's Zeitgeber loop notice */
const atTick = (tick: number) => {
  vi.setSystemTime(tick * MS_PER_TICK);
  vi.advanceTimersByTime(500);
};

const upgrade = (id: string, at: number): Command => ({
  type: 'update',
  payload: { id, phelopmentID: 'mine-metallic', grade: 'up' },
  at,
});
const cancel = (action: string, at: number): Command => ({
  type: 'cancel',
  payload: { action },
  at,
});
const regulate = (speed: number, at: number): Command => ({
  type: 'regulate',
  payload: { phelopmentID: 'power-solar', speed },
  at,
});
const rename = (name: string): Command => ({ type: 'rename', payload: { name } });
const colonize: Command = { type: 'colonize', payload: { id: 'P-2' } };

interface Played {
  port: CommandPort;
  empire: ID;
  planet: ID;
}

async function browserGame(): Promise<Played> {
  const injector = new Injector();
  const session = injector.inject(BrowserSession);
  const { empire } = await session.start();
  return { port: session, empire: empire.id, planet: empire.entities[0].id };
}

/** the server's files without a disk, which can stall for seconds on a busy CI runner */
class DataInMemory extends Data {
  #files = new Map<string, string>();
  override init = async () => true;
  override save = async (file: string, data: object) =>
    void this.#files.set(file, JSON.stringify(data));
  override load = async (file: string) => JSON.parse(this.#files.get(file) ?? '') as unknown;
}

async function serverGame(): Promise<Played> {
  const server = new Injector({ providers: [[Data, { factory: () => new DataInMemory('test') }]] });
  const engine = server.inject(EngineService);
  await engine.start('test');
  const { sid, empire } = await engine.generateSession();
  const app = new Hono()
    .use('/empires/:empireId/*', empireMiddleware(engine))
    .route('/empires/:empireId', createActionsRoute(engine));
  vi.stubGlobal('fetch', (url: string, init: RequestInit) =>
    app.request(url, {
      ...init,
      headers: { ...(init.headers as Record<string, string>), Cookie: `sid=${sid}` },
    }),
  );
  return {
    port: new Injector().inject(COMMAND_PORT),
    empire: empire.id,
    planet: empire.entities[0].id,
  };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
  atTick(BIRTH);
  vi.spyOn(console, 'log').mockImplementation(() => {});
  localStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('both command ports', () => {
  async function play({ port, empire, planet }: Played) {
    const give = (command: Command) => port.command(empire, planet, command);
    const entries: LogEntryJSON[] = [];
    entries.push(await give(upgrade('A-1', BIRTH)));
    entries.push(await give(upgrade('A-2', BIRTH)));
    atTick(BIRTH + 5);
    entries.push(await give(upgrade('A-3', BIRTH + 3))); // into the unobserved window
    entries.push(await give(cancel('A-3', BIRTH + 99))); // clamped to the clock's tick
    entries.push(await give(regulate(70, BIRTH + 5)));
    entries.push(await give(rename(' Alpha ')));
    const refusals: string[] = [];
    for (const command of [
      upgrade('A-4', BIRTH + 4),
      cancel('nobody', BIRTH + 5),
      regulate(75, BIRTH + 5),
      rename('a'.repeat(21)),
      colonize,
    ]) {
      await give(command).catch((e: Error) => refusals.push(e.message));
    }
    return {
      entries: entries.map((e) => ({ ...e, concerns: e.concerns.map((id) => id === planet) })),
      refusals,
    };
  }

  it('answer the same log entries for the same commands, and refuse the same ones', async () => {
    const inBrowser = await play(await browserGame());
    atTick(BIRTH);
    const onServer = await play(await serverGame());

    expect(inBrowser.entries).toEqual(onServer.entries);
    expect(inBrowser.entries.map(({ seq, tick, type }) => [seq, tick, type])).toEqual([
      [0, BIRTH, ActionTypes.UPDATE],
      [1, BIRTH, ActionTypes.UPDATE],
      [2, BIRTH + 3, ActionTypes.UPDATE],
      [3, BIRTH + 5, ActionTypes.CANCEL],
      [4, BIRTH + 5, ActionTypes.REGULATE],
      [5, BIRTH + 5, ActionTypes.RENAME],
    ]);
    for (const { refusals } of [inBrowser, onServer]) {
      expect(refusals).toEqual([
        expect.stringContaining('Cannot backdate'),
        expect.stringContaining('Cannot cancel [nobody]'),
        expect.stringContaining('Cannot regulate to 75 %'),
        expect.stringContaining('Cannot rename'),
        expect.stringContaining('Cannot colonize'),
      ]);
    }
  });
});

describe('two tabs on one save', () => {
  const store = new BrowserSaveStore();
  const storedLog = async () => (await store.load(BROWSER_SID)).empire.log;

  async function openTab() {
    const showAnew = vi.fn();
    const injector = new Injector({ providers: [[SHOW_ANEW, { factory: () => showAnew }]] });
    const session = injector.inject(BrowserSession);
    const { empire } = await session.start();
    const [planet] = empire.entities;
    const shown = injector.inject(EmpireService);
    shown.setupFromJSON(empire.toJSON());
    const command = async (id: string) => {
      const entry = await session.command(empire.id, planet.id, upgrade(id, BIRTH));
      shown.follow([entry]);
      return entry;
    };
    const queue = () =>
      shown.getEntity(planet.id).upcoming.map(({ consequence }) => consequence.payload['id']);
    return { session, showAnew, shown, empire: empire.id, planet: planet.id, command, queue };
  }

  it('opened at once share one new empire', async () => {
    const [a, b] = await Promise.all([openTab(), openTab()]);
    expect(a.empire).toBe(b.empire);
  });

  it('ordering at once lose no command, and the second one shows both', async () => {
    const [a, b] = [await openTab(), await openTab()];
    const receipts = await Promise.all([a.command('A-1'), b.command('A-2')]);
    expect(receipts.map((entry) => entry.seq)).toEqual([0, 1]);
    expect(await storedLog()).toEqual(receipts);
    expect(b.queue()).toEqual(['A-1', 'A-2']);
    for (const { showAnew } of [a, b]) expect(showAnew).not.toHaveBeenCalled();
  });

  it('go on after a command that was refused', async () => {
    const [a, b] = [await openTab(), await openTab()];
    const refused = a.session.command('E-OTHER', 'P-OTHER', upgrade('A-1', BIRTH));
    const next = b.command('A-2');
    await expect(refused).rejects.toThrow('Empire mismatch');
    const entry = await next;
    expect(await storedLog()).toEqual([entry]);
  });

  it('take turns through the lock all tabs share, named by the key of the save', async () => {
    const names: string[] = [];
    const request = (name: string, change: () => unknown) => {
      names.push(name);
      return change();
    };
    vi.stubGlobal('navigator', { locks: { request } });
    const { session, command } = await openTab();
    await command('A-1');
    await session.logout();
    expect(names).toEqual(Array(3).fill(store.keyOf(BROWSER_SID)));
  });

  it('keep the empire another tab began when a stale page logs out', async () => {
    const stale = await openTab();
    const other = await openTab();
    await other.session.logout();
    const next = await openTab();
    expect(next.empire).not.toBe(stale.empire);

    await stale.session.logout();
    expect((await store.load(BROWSER_SID)).empire.id).toBe(next.empire);
    await next.session.logout();
    expect(await store.exists(BROWSER_SID)).toBe(false);
  });

  it('keep a command the page logging out has not seen', async () => {
    const [stale, other] = [await openTab(), await openTab()];
    await other.command('A-1');
    await stale.session.logout();
    expect(await storedLog()).toHaveLength(1);
  });

  it('show a refused command anew when the empire is gone', async () => {
    const stale = await openTab();
    await (await openTab()).session.logout();
    await openTab();
    await expect(stale.command('A-1')).rejects.toThrow('Empire mismatch');
    expect(stale.showAnew).toHaveBeenCalledOnce();
  });

  it('order nothing on another state of the same empire', async () => {
    const [a, b] = [await openTab(), await openTab()];
    const { text } = (await b.session.exportSave())!;
    await a.command('A-1');
    const file = { size: text.length, text: async () => text };
    await ((await b.session.proveImport(file)) as ImportReady).accept();

    await expect(a.command('A-2')).rejects.toThrow('does not show the stored game');
    expect(await storedLog()).toEqual([]);
    expect(a.showAnew).toHaveBeenCalledOnce();
  });

  it('listen for their own save only', async () => {
    const tab = await openTab();
    tab.session.watch();
    const locked = vi.spyOn(BrowserSaveStore.prototype, 'exclusively');
    const key = store.keyOf(BROWSER_SID);
    for (const changed of ['phlame:/Fork/:current', `phlame-revision:/:${BROWSER_SID}`, key]) {
      window.dispatchEvent(new StorageEvent('storage', { key: changed }));
    }
    expect(locked).toHaveBeenCalledOnce();
  });

  it('show each other the commands without starting anew', async () => {
    const [a, b] = [await openTab(), await openTab()];
    const heard = async () => {
      window.dispatchEvent(new StorageEvent('storage'));
      await store.exclusively(BROWSER_SID, async () => {});
    };
    a.session.watch();
    b.session.watch();
    await a.command('A-1');
    await heard();
    await b.command('A-2');
    await heard();
    for (const tab of [a, b]) {
      expect(tab.queue()).toEqual(['A-1', 'A-2']);
      expect(tab.showAnew).not.toHaveBeenCalled();
    }

    await a.session.logout();
    await openTab();
    await heard();
    expect(b.showAnew).toHaveBeenCalledOnce();
  });

  const listen = async ({ session }: Awaited<ReturnType<typeof openTab>>) => {
    session.watch();
    await store.exclusively(BROWSER_SID, async () => {});
  };

  it('follow any commands the other gave meanwhile', async () => {
    const [a, b] = [await openTab(), await openTab()];
    const give = (command: Command) => b.session.command(b.empire, b.planet, command);
    atTick(BIRTH + 30);
    await give(upgrade('A-1', BIRTH + 3));
    await give(upgrade('A-2', BIRTH + 3));
    await give(cancel('A-2', BIRTH + 3));
    await expect(give(upgrade('A-3', BIRTH + 1))).rejects.toThrow('Cannot backdate');
    await give(upgrade('A-4', BIRTH + 20));

    await listen(a);

    expect(a.showAnew).not.toHaveBeenCalled();
    expect(a.shown.current.log).toEqual(await storedLog());
    expect(a.shown.frontier).toBe(BIRTH + 20);
  });

  it('start anew when the same empire was imported from a later tick, and only once', async () => {
    const [a, b] = [await openTab(), await openTab()];
    await a.command('A-1');
    await listen(b);
    atTick(BIRTH + 5);
    const save = await store.load(BROWSER_SID);
    const later = new Injector().inject(EngineFactory).createEmpire(save.empire);
    const text = JSON.stringify({ ...save, empire: later.update(BIRTH + 5) });
    const file = { size: text.length, text: async () => text };
    await ((await b.session.proveImport(file)) as ImportReady).accept();

    await listen(a);
    expect(a.showAnew).toHaveBeenCalledOnce();

    const reloaded = await openTab();
    await listen(reloaded);
    expect(reloaded.showAnew).not.toHaveBeenCalled();
    expect(reloaded.shown.frontier).toBe(BIRTH + 5);
  });

  it('start anew when an import brings new commands and a later tick', async () => {
    const [a, b] = [await openTab(), await openTab()];
    atTick(BIRTH + 9);
    await b.command('A-1');
    const save = await store.load(BROWSER_SID);
    const later = new Injector().inject(EngineFactory).createEmpire(save.empire);
    await store.save(BROWSER_SID, { ...save, empire: later.update(BIRTH + 9).toJSON() });

    await listen(a);
    expect(a.showAnew).toHaveBeenCalledOnce();
  });
});

describe('a browser that refuses to store', () => {
  const full = () =>
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Quota exceeded', 'QuotaExceededError');
    });
  async function openWith(handover?: SaveHandover) {
    const saves = new BrowserSaveStore('/', handover);
    const injector = new Injector({ providers: [[BrowserSaveStore, { value: saves }]] });
    const session = injector.inject(BrowserSession);
    const { empire, sessionLost } = await session.start();
    const command = (id: string) =>
      session.command(empire.id, empire.entities[0].id, upgrade(id, BIRTH));
    return { session, empire, sessionLost, command };
  }

  it('starts, orders, exports and logs out on what was handed over', async () => {
    const handover = new HandoverInMemory();
    const { empire } = await openWith(handover);
    full();
    await (await openWith(handover)).command('A-1');

    const tab = await openWith(handover);
    expect(tab.sessionLost).toBe(false);
    expect(tab.empire.id).toBe(empire.id);
    expect(tab.empire.log).toHaveLength(1);
    expect((await tab.session.exportSave())!.text).toContain('A-1');

    await tab.session.logout();
    const next = await openWith(handover);
    expect(next.sessionLost).toBe(false);
    expect(next.empire.id).not.toBe(empire.id);
  });

  it('says so without a handover either, keeps the old save and still logs out', async () => {
    const store = new BrowserSaveStore('/');
    const { command, session } = await openWith();
    const before = store.textOf(BROWSER_SID);
    full();
    await expect(command('A-1')).rejects.toThrow('Quota exceeded');
    expect(store.textOf(BROWSER_SID)).toBe(before);

    await session.logout();
    expect(await store.exists(BROWSER_SID)).toBe(false);
    expect((await openWith()).sessionLost).toBe(true);
  });
});

describe('BrowserSession', () => {
  const store = new BrowserSaveStore();
  const start = () => new Injector().inject(BrowserSession).start();

  it('births an empire on the first start and finds the same one on the next', async () => {
    const born = await start();
    expect(born.sessionLost).toBe(false);
    expect(born.empire.lastTick).toBe(BIRTH);
    atTick(BIRTH + 50);
    const found = await start();
    expect(found.empire.toJSON()).toEqual(born.empire.toJSON());
    expect(found.tick).toBe(BIRTH + 50);
  });

  it('saves a snapshot that is the replay of its log from genesis', async () => {
    const { port, empire, planet } = await browserGame();
    await port.command(empire, planet, upgrade('A-1', BIRTH));
    atTick(BIRTH + 20);
    await port.command(empire, planet, upgrade('A-2', BIRTH + 20));

    const save = await store.load(BROWSER_SID);
    const replayed = universe.birth(save.genesis).applyLog(save.empire.log, BIRTH + 20);
    expect(JSON.parse(JSON.stringify(replayed))).toEqual(save.empire);
  });

  it('orders nothing below the frontier when the clock was set back', async () => {
    const { port, empire, planet } = await browserGame();
    await port.command(empire, planet, upgrade('A-1', BIRTH));
    const before = localStorage.getItem(store.keyOf(BROWSER_SID));
    atTick(BIRTH - 10);
    await expect(port.command(empire, planet, upgrade('A-2', BIRTH - 10))).rejects.toThrow(
      'Cannot backdate',
    );
    expect(localStorage.getItem(store.keyOf(BROWSER_SID))).toBe(before);
  });

  it('refuses a command for an empire that is no longer the stored one', async () => {
    const { port, planet } = await browserGame();
    await expect(port.command('E-OTHER', planet, upgrade('A-1', BIRTH))).rejects.toThrow('E-OTHER');
  });

  const spoiled: [string, (save: Record<string, any>) => string][] = [
    ['is no JSON', () => '{'],
    ['does not match the schema', ({ genesis: _genesis, ...save }) => JSON.stringify(save)],
    [
      'is from another universe, whose rules led to other levels',
      (save) => {
        const elsewhere = structuredClone(save);
        elsewhere.universe = 'deadbeef';
        elsewhere.empire.entities[0].phelopments[0].level += 1;
        return JSON.stringify(elsewhere);
      },
    ],
    [
      'holds an entity the engine cannot build',
      (save) => JSON.stringify({ ...save, empire: { ...save.empire, entities: [{ id: 'P' }] } }),
    ],
    [
      'holds no planet',
      (save) => JSON.stringify({ ...save, empire: { ...save.empire, entities: [] } }),
    ],
  ];
  it.each(spoiled)('reports a save that %s as lost and never overwrites it', async (_, spoil) => {
    await start();
    const stored = spoil(await store.load(BROWSER_SID));
    localStorage.setItem(store.keyOf(BROWSER_SID), stored);

    const session = new Injector().inject(BrowserSession);
    const { empire, sessionLost } = await session.start();
    expect(sessionLost).toBe(true);
    await expect(
      session.command(empire.id, empire.entities[0].id, upgrade('A-1', BIRTH)),
    ).rejects.toThrow();
    expect(localStorage.getItem(store.keyOf(BROWSER_SID))).toBe(stored);

    await session.logout();
    expect((await start()).sessionLost).toBe(false);
  });
});
