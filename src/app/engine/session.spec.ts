import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Injector } from '@joist/di';
import { Hono } from 'hono';
import { ActionTypes, type ID, type LogEntryJSON } from '@phlame/engine';
import { createActionsRoute } from '../../actions';
import { Data } from '../../data.server';
import { empireMiddleware } from '../../empire.middleware';
import { EngineService } from '../../engine.server';
import { BrowserSaveStore } from '../save-store.browser';
import { fromGenesis, ORDER_PORT, type OrderCommand, type OrderPort } from './services';
import { BROWSER_SID, BrowserSession } from './session';

const MS_PER_TICK = 10_000;
const BIRTH = 1000;
/** moves the clock, then lets the server's Zeitgeber loop notice */
const atTick = (tick: number) => {
  vi.setSystemTime(tick * MS_PER_TICK);
  vi.advanceTimersByTime(500);
};

const upgrade = (id: string, at: number): OrderCommand => ({
  type: 'update',
  payload: { id, phelopmentID: 'mine-metallic', grade: 'up' },
  at,
});
const cancel = (action: string, at: number): OrderCommand => ({
  type: 'cancel',
  payload: { action },
  at,
});

interface Played {
  port: OrderPort;
  empire: ID;
  planet: ID;
}

async function browserGame(): Promise<Played> {
  const injector = new Injector();
  const session = injector.inject(BrowserSession);
  const { empire } = await session.start();
  return { port: session, empire: empire.id, planet: empire.entities[0].id };
}

async function serverGame(): Promise<Played> {
  const engine = new Injector().inject(EngineService);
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
    port: new Injector().inject(ORDER_PORT),
    empire: empire.id,
    planet: empire.entities[0].id,
  };
}

let folder: string;
const originalFolder = Data.FOLDER;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
  atTick(BIRTH);
  vi.spyOn(console, 'log').mockImplementation(() => {});
  localStorage.clear();
  folder = await mkdtemp(join(tmpdir(), 'phlame-session-'));
  Data.FOLDER = folder;
});

afterEach(async () => {
  Data.FOLDER = originalFolder;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
  await rm(folder, { recursive: true, force: true });
});

describe('both order ports', () => {
  async function play({ port, empire, planet }: Played) {
    const order = (command: OrderCommand) => port.order(empire, planet, command);
    const entries: LogEntryJSON[] = [];
    entries.push(await order(upgrade('A-1', BIRTH)));
    entries.push(await order(upgrade('A-2', BIRTH)));
    atTick(BIRTH + 5);
    entries.push(await order(upgrade('A-3', BIRTH + 3))); // into the unobserved window
    entries.push(await order(cancel('A-3', BIRTH + 99))); // clamped to the clock's tick
    const refusals: string[] = [];
    for (const command of [upgrade('A-4', BIRTH + 4), cancel('nobody', BIRTH + 5)]) {
      await order(command).catch((e: Error) => refusals.push(e.message));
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
    ]);
    for (const { refusals } of [inBrowser, onServer]) {
      expect(refusals).toEqual([
        expect.stringContaining('Cannot backdate'),
        expect.stringContaining('Cannot cancel [nobody]'),
      ]);
    }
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
    await port.order(empire, planet, upgrade('A-1', BIRTH));
    atTick(BIRTH + 20);
    await port.order(empire, planet, upgrade('A-2', BIRTH + 20));

    const save = await store.load(BROWSER_SID);
    const replayed = fromGenesis(save.genesis).applyLog(save.empire.log, BIRTH + 20);
    expect(JSON.parse(JSON.stringify(replayed))).toEqual(save.empire);
  });

  it('orders nothing below the frontier when the clock was set back', async () => {
    const { port, empire, planet } = await browserGame();
    await port.order(empire, planet, upgrade('A-1', BIRTH));
    const before = localStorage.getItem(store.keyOf(BROWSER_SID));
    atTick(BIRTH - 10);
    await expect(port.order(empire, planet, upgrade('A-2', BIRTH - 10))).rejects.toThrow(
      'Cannot backdate',
    );
    expect(localStorage.getItem(store.keyOf(BROWSER_SID))).toBe(before);
  });

  it('refuses an order for an empire that is no longer the stored one', async () => {
    const { port, planet } = await browserGame();
    await expect(port.order('E-OTHER', planet, upgrade('A-1', BIRTH))).rejects.toThrow('E-OTHER');
  });

  const spoiled: [string, (save: Record<string, any>) => string][] = [
    ['is no JSON', () => '{'],
    ['does not match the schema', ({ genesis: _genesis, ...save }) => JSON.stringify(save)],
    ['is from another universe', (save) => JSON.stringify({ ...save, universe: 'deadbeef' })],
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
      session.order(empire.id, empire.entities[0].id, upgrade('A-1', BIRTH)),
    ).rejects.toThrow();
    expect(localStorage.getItem(store.keyOf(BROWSER_SID))).toBe(stored);

    await session.logout();
    expect((await start()).sessionLost).toBe(false);
  });
});
