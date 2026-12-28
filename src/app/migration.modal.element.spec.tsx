import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { DOMInjector } from '@joist/di';
import type { MovedOrder } from '@phlame/engine';
import type { PhlameSave } from '../save-store';
import storedBeforeTheOriginalNumbers from './engine/fixtures/before-the-original-numbers.json?raw';
import { universe } from './engine/universe';
import {
  MigrationModalElement,
  PENDING_MIGRATION,
  type PendingMigration,
  type Migration,
} from './migration.modal.element';

customElements.define('app-migration-modal', MigrationModalElement);

const from = JSON.parse(storedBeforeTheOriginalNumbers) as PhlameSave;
const { save } = universe.move(from)!;
const order = (id: string, change: Partial<MovedOrder>): MovedOrder => ({
  id,
  planet: 'P-EARLIER1',
  type: 'mine-metallic',
  level: 2,
  unplayed: false,
  ...change,
});
const late = order('late', { was: 10, is: 16 });
const sooner = order('sooner', { type: 'lab', was: 10, is: 9 });
const already = order('already', { type: 'power-solar', is: 9 });
const open = order('open', { type: 'robotics', was: 10 });
const unplayed = order('unplayed', { type: 'nanites', was: 10, unplayed: true });
const migrationWith = (...orders: MovedOrder[]): Migration => ({ save, isAnother: true, orders });

let injector: DOMInjector;
function show(move: Migration, better = migrationWith(sooner)) {
  const pending = {
    from: from.empire,
    move,
    inBetterOrder: vi.fn(() => better),
    accept: vi.fn(async () => {}),
  } satisfies PendingMigration;
  injector.providers.set(PENDING_MIGRATION, { value: pending });
  document.body.innerHTML = '<app-migration-modal></app-migration-modal>';
  return pending;
}
const rows = (list = '.migration-orders li') =>
  [...document.querySelectorAll(list)].map(({ textContent }) => textContent);
const checkbox = () => document.querySelector<HTMLInputElement>('input[type=checkbox]');

beforeEach(() => {
  injector = new DOMInjector();
  injector.attach(document.body);
  HTMLDialogElement.prototype.showModal ??= () => {};
  vi.spyOn(HTMLDialogElement.prototype, 'showModal').mockImplementation(function (
    this: HTMLDialogElement,
  ) {
    this.setAttribute('open', '');
  });
});
afterEach(() => {
  document.body.innerHTML = '';
  injector.detach();
  vi.restoreAllMocks();
});

describe('the dialog of a save that moves', () => {
  it('names first what is lost, then what is late, and what is sooner last', () => {
    show(migrationWith(sooner, late, already, open, unplayed));
    expect(rows()).toEqual([
      'Nanite Factory 2not ordered',
      'Robotics Factory 2not done yet',
      'Metal Mine 21m later',
      'Laboratory 210s sooner',
      'Solar Plant 2done already',
    ]);
    expect(rows('details .migration-orders li')).toHaveLength(2);
  });

  it('shows the stocks before and after', () => {
    show(migrationWith());
    expect(rows('.migration-stock li')[0]).toMatch(/^Metal185,729 → [\d,]+$/);
  });

  it('offers no better order where nothing is late', () => {
    show(migrationWith(sooner));
    expect(checkbox()).toBeNull();
    expect(document.body.textContent).toContain('Nothing you ordered is done later than before.');
  });

  it('looks for a better order once it is wanted, and goes on with what is shown', () => {
    const usual = migrationWith(late);
    const better = migrationWith(sooner);
    const pending = show(usual, better);
    const accept = () => document.querySelector<HTMLElement>('.migration-accept')!.click();
    expect(pending.inBetterOrder).not.toHaveBeenCalled();

    checkbox()!.click();
    expect(rows()).toEqual(['Laboratory 210s sooner']);
    accept();
    expect(pending.accept).toHaveBeenLastCalledWith(better);

    checkbox()!.click();
    accept();
    expect(pending.accept).toHaveBeenLastCalledWith(usual);
    checkbox()!.click();
    expect(pending.inBetterOrder).toHaveBeenCalledOnce();
  });

  it('is not left without an answer', () => {
    show(migrationWith(late));
    const leaving = new Event('cancel', { cancelable: true });
    document.querySelector('dialog')!.dispatchEvent(leaving);
    expect(leaving.defaultPrevented).toBe(true);
  });
});
