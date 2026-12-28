import { render } from 'hono/jsx/dom';
import { inject, injectable, StaticToken } from '@joist/di';
import type { EmpireJSON, Move, MovedOrder } from '@phlame/engine';
import { TranslationProvider } from './app.element';
import type { PhelopmentIdentifier } from './engine/phelopments';
import type { ResourceIdentifier } from './engine/resources';
import type { I18n } from './i18n';
import { ResourceIcon } from './icons.svg';
import { nameOfBuilding } from './building.element';
import { time } from './queue.element';
import { written } from './resources.element';
import { download, SAVE_FILES } from './session.element';

export type Migration = Move<ResourceIdentifier, PhelopmentIdentifier>;
type EmpireSnapshot = EmpireJSON<ResourceIdentifier, PhelopmentIdentifier>;

/** a save that the present rules make another empire of (ADR 0036) */
export interface PendingMigration {
  from: EmpireSnapshot;
  move: Migration;
  /** the same orders in a better order; it plays the log many times */
  inBetterOrder: () => Migration;
  /** stores what the player goes on with, and shows it */
  accept: (move: Migration) => Promise<void>;
}

export const PENDING_MIGRATION = new StaticToken<PendingMigration | null>(
  'PendingMigration',
  () => null,
);

const SHOWN = 4;

/** in ticks, below zero for what is done sooner */
function delayOf({ was = Infinity, is = Infinity, unplayed }: MovedOrder) {
  if (unplayed) return Infinity;
  if (was === Infinity) return -Infinity;
  return is === Infinity ? Number.MAX_SAFE_INTEGER : is - was;
}

function changeOf(t: I18n, { was, is, unplayed }: MovedOrder) {
  if (unplayed) return t('migration.order.unplayed');
  if (is === undefined) return t('migration.order.open');
  if (was === undefined) return t('migration.order.done');
  return is > was
    ? t('migration.order.later', time(is - was))
    : t('migration.order.sooner', time(was - is));
}

/** in all planets together */
const stockOf = ({ entities }: EmpireSnapshot) =>
  entities
    .flatMap(({ stock }) => stock.resources)
    .reduce(
      (sums, { type, amount }) => sums.set(type, (sums.get(type) ?? 0) + amount),
      new Map<ResourceIdentifier, number>(),
    );

interface OrderProps {
  t: I18n;
  order: MovedOrder;
  planetName?: string;
}

const OrderRow = ({ t, order, planetName }: OrderProps) => (
  <li class="flex items-baseline justify-between gap-3 border-t border-rule py-1.5">
    <span>
      {nameOfBuilding(t, order.type as PhelopmentIdentifier)} {order.level}
      {planetName && <span class="text-muted"> · {planetName}</span>}
    </span>
    <span
      class={`shrink-0 font-mono text-xs ${delayOf(order) > 0 ? 'text-accent' : 'text-action'}`}
    >
      {changeOf(t, order)}
    </span>
  </li>
);

export interface MigrationReportProps {
  t: I18n;
  from: EmpireSnapshot;
  move: Migration;
  /** whether the orders are in a better order now */
  isBetter: boolean;
  onBetter?: () => void;
  onExport?: () => void;
  onAccept?: () => void;
}

/** what the player finds changed, above the ways to go on */
export function MigrationReport(props: MigrationReportProps) {
  const { t, from, move, isBetter, onBetter, onExport, onAccept } = props;
  const orders = [...move.orders].sort((a, b) => delayOf(b) - delayOf(a));
  const late = orders.filter((order) => delayOf(order) > 0);
  const rest = orders.slice(Math.min(SHOWN, late.length));
  const [before, after] = [stockOf(from), stockOf(move.save.empire)];
  const nameOf = (id: string) =>
    from.entities.length > 1 ? from.entities.find((planet) => planet.id === id)?.name : undefined;
  const row = (order: MovedOrder) => (
    <OrderRow t={t} order={order} planetName={nameOf(order.planet)} />
  );
  const button = 'min-h-11 rounded px-4 ring-1 ring-inset hover:bg-hover';
  return (
    <div class="migration-report flex flex-col gap-4 text-sm">
      <h2 id="migration-title" class="font-display text-lg">
        {t('migration.title')}
      </h2>
      <p>{t('migration.text')}</p>
      <ul class="migration-stock flex flex-col gap-1" aria-label={t('resource.stock')}>
        {[...before.keys()].map((type) => (
          <li class="flex items-center gap-2">
            <ResourceIcon type={type} className="size-4 shrink-0" />
            <span class="grow">
              {t(`resource.${type}.singular` as 'resource.metallic.singular')}
            </span>
            <span class="font-mono">
              {written(t, before.get(type)!)} → {written(t, after.get(type) ?? 0)}
            </span>
          </li>
        ))}
      </ul>
      {orders.length > 0 && (
        <div>
          <h3 class="font-display">{t('migration.orders')}</h3>
          {late.length === 0 && <p>{t('migration.none.late')}</p>}
          <ul class="migration-orders">{late.slice(0, SHOWN).map(row)}</ul>
          {rest.length > 0 && (
            <details>
              <summary class="min-h-11 content-center text-action">
                {late.length > 0
                  ? t('migration.more', rest.length)
                  : t('migration.all', rest.length)}
              </summary>
              <ul class="migration-orders max-h-60 overflow-y-auto">{rest.map(row)}</ul>
            </details>
          )}
        </div>
      )}
      {(late.length > 0 || isBetter) && (
        <label class="flex min-h-11 items-center gap-3">
          <input type="checkbox" class="size-5 shrink-0" checked={isBetter} onChange={onBetter} />
          <span>
            {t('migration.better')}
            <span class="block text-xs text-muted">{t('migration.better.text')}</span>
          </span>
        </label>
      )}
      <div class="flex flex-wrap justify-end gap-2">
        <button type="button" class={`${button} text-action ring-edge`} onClick={onExport}>
          {t('migration.export')}
        </button>
        <button
          type="button"
          class={`migration-accept ${button} text-ink ring-accent`}
          onClick={onAccept}
        >
          {t('migration.accept')}
        </button>
      </div>
    </div>
  );
}

@injectable()
export class MigrationModalElement extends HTMLElement {
  #i18n = inject(TranslationProvider);
  #pending = inject(PENDING_MIGRATION);
  #saveFiles = inject(SAVE_FILES);
  #isBetter = false;
  #better?: Migration;

  connectedCallback() {
    const pending = this.#pending();
    if (!pending) return;
    this.innerHTML = `<dialog aria-labelledby="migration-title" class="m-auto max-h-dvh w-[min(28rem,100vw)] overflow-y-auto rounded-lg bg-panel p-5 text-ink ring-1 ring-edge backdrop:bg-veil"></dialog>`;
    // it asks for a decision: until then the game behind it is not the stored one
    this.#dialog.addEventListener('cancel', (event) => event.preventDefault());
    this.#draw(pending);
    this.#dialog.showModal();
    this.querySelector<HTMLElement>('.migration-accept')!.focus();
  }

  get #dialog() {
    return this.querySelector('dialog')!;
  }

  #draw(pending: PendingMigration) {
    const move = this.#isBetter ? (this.#better ??= pending.inBetterOrder()) : pending.move;
    const report = MigrationReport({
      t: this.#i18n().translate,
      from: pending.from,
      move,
      isBetter: this.#isBetter,
      onBetter: () => {
        this.#isBetter = !this.#isBetter;
        this.#draw(pending);
      },
      onExport: () => void this.#export(),
      onAccept: () => void pending.accept(move),
    });
    render(report, this.#dialog);
  }

  async #export() {
    const file = await this.#saveFiles()?.exportSave();
    if (file) download(file);
  }
}
