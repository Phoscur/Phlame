import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { DOMInjector } from '@joist/di';
import { ActionTypes, type LogEntryJSON } from '@phlame/engine';
import { Debug } from '../debug.element';
import { EmpireService } from '../engine/services';
import { Zeitgeber } from '../signals/zeitgeber';
import { TickSliderElement } from './slider.element';

customElements.define('ph-tick-slider', TickSliderElement);

const MS_PER_TICK = 10_000;
const BIRTH = 1000;
const NOW = BIRTH + 20;

let page: DOMInjector;
let zeit: Zeitgeber;
let empire: EmpireService;

const range = () => document.querySelector<HTMLInputElement>('.tickRange')!;
const pause = () => document.querySelector<HTMLButtonElement>('.playPause')!.click();
const effectsRun = () => vi.advanceTimersByTimeAsync(0);
const orderedElsewhere = async (at: number) => {
  const entry: LogEntryJSON = {
    seq: empire.current.log.length,
    tick: at,
    type: ActionTypes.UPDATE,
    concerns: ['P'],
    payload: { id: `A-${at}`, phelopmentID: 'mine-metallic', grade: 'up' },
  };
  empire.follow([entry]);
  await effectsRun();
};
const holdAt = async (tick: number) => {
  range().value = `${tick}`;
  range().dispatchEvent(new Event('input'));
  await effectsRun();
};
const slider = () => ({
  min: Number(range().min),
  value: Number(range().value),
  max: Number(range().max),
});

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
  vi.setSystemTime(NOW * MS_PER_TICK);
  page = new DOMInjector({
    providers: [[Debug, { factory: () => ({ log: () => {}, trace: () => {} }) as never }]],
  });
  page.attach(document.body);
  zeit = page.inject(Zeitgeber);
  empire = page.inject(EmpireService);
  const born = empire.current.toJSON();
  const [planet] = born.entities;
  empire.setupFromJSON({ ...born, id: 'E', entities: [{ ...planet, id: 'P', tick: BIRTH }] });
  zeit.start(NOW * MS_PER_TICK, NOW);
  empire.current.update(NOW);
  document.body.append(document.createElement('ph-tick-slider'));
  await effectsRun();
});

afterEach(() => {
  document.body.replaceChildren();
  zeit.stop();
  page.detach();
  vi.useRealTimers();
});

describe('the tick slider while another tab orders', () => {
  it('starts at the present, down to the frontier', () => {
    expect(slider()).toEqual({ min: BIRTH, value: NOW, max: NOW });
  });

  it('moves a held tick up when the frontier overtakes it', async () => {
    await holdAt(BIRTH + 5);
    await orderedElsewhere(BIRTH + 10);

    expect(slider()).toEqual({ min: BIRTH + 10, value: BIRTH + 10, max: NOW });
    expect(zeit.tick).toBe(BIRTH + 10);
    expect(zeit.running).toBe(false);
    expect(document.querySelector('.tick')!.textContent).toBe(`[${BIRTH + 10}]`);
  });

  it('leaves a held tick above the new frontier where it is', async () => {
    await holdAt(BIRTH + 15);
    await orderedElsewhere(BIRTH + 10);

    expect(slider()).toEqual({ min: BIRTH + 10, value: BIRTH + 15, max: NOW });
    expect(zeit.tick).toBe(BIRTH + 15);
  });

  it('follows a frontier that is later than the clock was when the slider was held', async () => {
    await holdAt(BIRTH + 5);
    await orderedElsewhere(NOW + 10);

    expect(slider()).toEqual({ min: NOW + 10, value: NOW + 10, max: NOW + 10 });
    expect(zeit.tick).toBe(NOW + 10);
  });

  it('moves a paused clock up as well', async () => {
    pause();
    await orderedElsewhere(NOW + 10);
    expect(zeit.tick).toBe(NOW + 10);

    pause();
    expect(zeit.running).toBe(true);
  });

  it('returns to the present, and leaves a running clock alone', async () => {
    const element = document.querySelector<TickSliderElement>('ph-tick-slider')!;
    await holdAt(BIRTH + 5);
    vi.setSystemTime((NOW + 2) * MS_PER_TICK);
    element.returnToThePresent();
    await effectsRun();
    expect(zeit.running).toBe(true);
    expect(slider()).toEqual({ min: BIRTH, value: NOW + 2, max: NOW + 2 });

    const start = vi.spyOn(zeit, 'start');
    element.returnToThePresent();
    expect(start).not.toHaveBeenCalled();
  });

  it('never turns around when the running clock is behind the frontier', async () => {
    await orderedElsewhere(NOW + 10);

    expect(slider()).toEqual({ min: NOW + 10, value: NOW + 10, max: NOW + 10 });
    expect(zeit.running).toBe(true);
  });

  it('raises only the floor while the clock runs', async () => {
    await orderedElsewhere(BIRTH + 10);

    expect(slider()).toEqual({ min: BIRTH + 10, value: NOW, max: NOW });
    expect(zeit.running).toBe(true);
  });
});
