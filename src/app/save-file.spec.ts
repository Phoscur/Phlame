import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { Injector } from '@joist/di';
import type { PhlameSave } from '../save-store';
import { phormulae } from './engine/phelopments';
import { fromGenesis } from './engine/services';
import { BROWSER_SID, BrowserSession } from './engine/session';
import type { ImportReady, ImportRefused } from './save-file';
import { BrowserSaveStore } from './save-store.browser';

const MS_PER_TICK = 10_000;
const BIRTH = 1000;
const atTick = (tick: number) => vi.setSystemTime(tick * MS_PER_TICK);

const store = new BrowserSaveStore();
const stored = () => localStorage.getItem(store.keyOf(BROWSER_SID));
const session = () => new Injector().inject(BrowserSession);

/** plays a game with two orders and leaves with its file; the browser keeps nothing */
async function exportedGame(): Promise<string> {
  const played = session();
  const { empire } = await played.start();
  for (const id of ['A-1', 'A-2']) {
    await played.order(empire.id, empire.entities[0].id, {
      type: 'update',
      payload: { id, phelopmentID: 'mine-metallic', grade: 'up' },
      at: BIRTH + 20,
    });
    atTick(BIRTH + 20);
  }
  const file = await played.exportSave();
  await played.logout();
  return file!.text;
}

const edited = (text: string, edit: (save: Record<string, any>) => void) => {
  const save = JSON.parse(text) as Record<string, any>;
  edit(save);
  return JSON.stringify(save);
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  atTick(BIRTH);
  vi.spyOn(console, 'log').mockImplementation(() => {});
  localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('a save file', () => {
  it('comes back as the save that left, and only once it is accepted', async () => {
    const text = await exportedGame();
    const left = JSON.parse(text) as PhlameSave;
    await session().start();
    const replaced = JSON.parse(stored()!) as PhlameSave;

    const proof = (await session().proveImport(text)) as ImportReady;
    expect(proof.imported).toEqual({ empire: left.empire.id, orders: 2, tick: BIRTH + 20 });
    expect(proof.stored).toEqual({ empire: replaced.empire.id, orders: 0, tick: BIRTH + 20 });
    expect(JSON.parse(stored()!)).toEqual(replaced);

    await proof.accept();
    expect(JSON.parse(stored()!)).toEqual(left);
    expect((await session().start()).empire.id).toBe(left.empire.id);
  });

  it('catches up on the ticks since it left', async () => {
    const text = await exportedGame();
    atTick(BIRTH + 500);
    await ((await session().proveImport(text)) as ImportReady).accept();
    const { empire, tick } = await session().start();
    expect(tick).toBe(BIRTH + 500);

    const { genesis, empire: left } = JSON.parse(text) as PhlameSave;
    const stayed = fromGenesis(genesis).applyLog(left.log, tick);
    expect(JSON.stringify(empire.update(tick))).toBe(JSON.stringify(stayed));
  });

  const refusals: [string, ImportRefused, (text: string) => string][] = [
    ['that is no JSON', { refused: 'shape' }, () => 'GIF89a'],
    [
      'with a broken shape',
      { refused: 'shape' },
      (text) => edited(text, (save) => delete save.genesis),
    ],
    [
      'with an entity the engine cannot build',
      { refused: 'shape' },
      (text) => edited(text, (save) => delete save.empire.entities[0].stock),
    ],
    [
      'without a planet',
      { refused: 'shape' },
      (text) =>
        edited(text, (save) => {
          save.genesis.planets = [];
          save.empire.entities = [];
          save.empire.log = [];
        }),
    ],
    [
      'whose tick is no whole number',
      { refused: 'shape' },
      (text) => edited(text, (save) => (save.empire.entities[0].tick = '1020')),
    ],
    [
      'from another universe',
      { refused: 'universe' },
      (text) => text.replaceAll(phormulae.phingerprint, 'deadbeef'),
    ],
    [
      'born in another universe',
      { refused: 'universe' },
      (text) => edited(text, (save) => (save.genesis.universe = 'deadbeef')),
    ],
    [
      'whose stock was edited by hand',
      { refused: 'replay' },
      (text) => edited(text, (save) => (save.empire.entities[0].stock.resources[0].amount += 1)),
    ],
    [
      'whose log lost an order',
      { refused: 'replay' },
      (text) => edited(text, (save) => save.empire.log.pop()),
    ],
    [
      'whose log cannot be played',
      { refused: 'replay' },
      (text) => edited(text, (save) => (save.empire.log[0].concerns = ['P-NOBODY'])),
    ],
  ];
  it.each(refusals)('%s is refused, and the stored save stays', async (_, refusal, spoil) => {
    const text = await exportedGame();
    await session().start();
    const before = stored();
    expect(await session().proveImport(text)).toHaveProperty('accept');

    expect(await session().proveImport(spoil(text))).toEqual(refusal);
    expect(stored()).toBe(before);
  });

  it('from a clock ahead of this one is refused until the clock is there', async () => {
    const text = await exportedGame();
    atTick(BIRTH + 13);
    expect(await session().proveImport(text)).toEqual({ refused: 'ahead', ticks: 7 });
    expect(stored()).toBeNull();
    atTick(BIRTH + 20);
    expect(await session().proveImport(text)).toHaveProperty('accept');
  });

  it('replaces a stored save that cannot be loaded, which can be exported as it is', async () => {
    const text = await exportedGame();
    localStorage.setItem(store.keyOf(BROWSER_SID), '{"version":1');
    expect(await session().exportSave()).toEqual({
      name: 'phlame-broken-save.json',
      text: '{"version":1',
    });

    const proof = (await session().proveImport(text)) as ImportReady;
    expect(proof.stored).toBeNull();
    expect(stored()).toBe('{"version":1');
    await proof.accept();
    expect((await session().start()).sessionLost).toBe(false);
  });

  it('is named after its empire and tick', async () => {
    const played = session();
    const { empire } = await played.start();
    expect((await played.exportSave())!.name).toBe(`phlame-${empire.id}-${BIRTH}.json`);
  });
});
