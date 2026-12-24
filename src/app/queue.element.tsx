import { duration, inSeconds, nameOfBuilding } from './building.element';
import type { PhlameEntity } from './engine';
import { plannedOrders, type PlannedOrder } from './engine/next-level';
import type { I18n } from './i18n';
import { ChevronIcon, ClockIcon, CrossIcon, HourglassIcon } from './icons.svg';

const time = (ticks: number) => duration(inSeconds(ticks));

/** what an order does or waits for, and the time until that ends */
function Status({ t, order }: { t: I18n; order: PlannedOrder }) {
  const { grade, started, lacksStock, startsIn, left } = order;
  const icon = 'size-4 shrink-0';
  if (started)
    return (
      <>
        <ClockIcon className={`${icon} text-accent`} />
        {t(grade === 'up' ? 'building.queue.builds' : 'building.queue.downgrades')}
        <span class="ml-auto font-mono">{time(left)}</span>
      </>
    );
  if (lacksStock)
    return (
      <>
        <HourglassIcon className={`${icon} text-short`} />
        <span class="text-short">{t('building.queue.short')}</span>
        <span class="ml-auto font-mono text-short">
          {startsIn === Infinity ? t('building.wait.never') : time(startsIn)}
        </span>
      </>
    );
  if (startsIn === Infinity) return <>{t('building.queue.blocked')}</>;
  if (startsIn === 0) return <>{t('building.queue.starts.now')}</>;
  return (
    <>
      <ChevronIcon className={icon} />
      {t('building.queue.starts')}
      <span class="ml-auto font-mono">{time(startsIn)}</span>
    </>
  );
}

interface OrderProps {
  t: I18n;
  planet: PhlameEntity;
  order: PlannedOrder;
  position: number;
}

const Order = ({ t, planet, order, position }: OrderProps) => {
  const { id, type, grade, level, started, cancellable, progress } = order;
  const name = nameOfBuilding(t, type);
  return (
    <li
      class={`${started ? 'border-accent bg-paid' : 'border-rule bg-queue'} @max-4xl:queue-folded:not-first:hidden relative grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 overflow-hidden rounded border py-2 pl-3 tabular-nums`}
    >
      <span class="row-span-2 font-mono text-sm text-muted">{position}</span>
      <p class="building-name flex min-h-11 flex-wrap items-center gap-x-2 font-semibold">
        {name}{' '}
        <span class="font-mono text-sm font-normal">
          <span aria-hidden="true">{grade === 'up' ? '→' : '↓'}</span>{' '}
          <span class="sr-only">{t('building.level')} </span>
          {level}
        </span>
      </p>
      {cancellable && (
        <button
          type="button"
          data-action-id={id}
          data-planet={planet.id}
          aria-label={t('building.queue.cancel', name, level)}
          class="phlame-cancel-btn grid size-11 place-items-center rounded text-action hover:bg-hover"
        >
          <CrossIcon className="size-5" />
        </button>
      )}
      <p class="building-order col-span-2 col-start-2 flex flex-wrap items-center gap-x-1 pr-3 text-sm text-muted">
        <Status t={t} order={order} />
      </p>
      {started && (
        <span
          class="building-progress absolute bottom-0 left-0 h-1 bg-accent"
          style={{ width: `${Math.round(progress * 100)}%` }}
        ></span>
      )}
    </li>
  );
};

/** one list; in a narrow place it shows its first order until the others are unfolded */
export const queueToJSX = (t: I18n, planet: PhlameEntity) => {
  const orders = plannedOrders(planet);
  const list = `queue-${planet.id}`;
  return (
    <section aria-label={t('building.queue')}>
      <div class="flex min-h-11 items-center gap-3 @4xl:mb-2 @4xl:min-h-0 @4xl:border-b @4xl:border-ink @4xl:pb-2">
        <h2 tabindex={-1} class="font-display text-xl font-bold @4xl:text-2xl">
          {t('building.queue')}
        </h2>
        <span class="queue-count whitespace-nowrap font-mono text-sm text-muted">
          {planet.upcoming.length} / {planet.queueSlots}
        </span>
        {orders.length > 1 && (
          <button
            type="button"
            aria-expanded="false"
            aria-controls={list}
            class="queue-more group ml-auto flex min-h-11 items-center gap-1 whitespace-nowrap rounded px-2 text-sm font-semibold text-action hover:bg-hover @4xl:hidden"
          >
            {t('building.queue.more', orders.length - 1)}
            <ChevronIcon className="size-4 shrink-0 rotate-90 group-aria-expanded:-rotate-90" />
          </button>
        )}
      </div>
      <ol id={list} class={`${orders.length > 0 ? 'flex' : 'hidden'} buildingQueue flex-col gap-2`}>
        {orders.map((order, index) => (
          <Order key={order.id} t={t} planet={planet} order={order} position={index + 1} />
        ))}
      </ol>
    </section>
  );
};

/** unfolds the waiting orders, and keeps the focus in the queue when its control goes */
export class QueueElement extends HTMLElement {
  #lastFocused?: Element;
  #changed = new MutationObserver(() => this.#keepFocus());

  connectedCallback() {
    this.addEventListener('click', this.#clicked);
    this.addEventListener('focusin', this.#focused);
    this.#changed.observe(this, { childList: true, subtree: true });
  }

  disconnectedCallback() {
    this.removeEventListener('click', this.#clicked);
    this.removeEventListener('focusin', this.#focused);
    this.#changed.disconnect();
  }

  #focusHeading(options?: FocusOptions) {
    this.querySelector('h2')!.focus(options);
  }

  #keepFocus() {
    if (!this.#lastFocused || this.#lastFocused.isConnected) return;
    this.#lastFocused = undefined;
    if (document.activeElement === document.body) this.#focusHeading({ preventScroll: true });
  }

  #focused = (event: Event) => {
    this.#lastFocused = event.target as Element;
  };

  #clicked = (event: Event) => {
    const target = event.target as Element;
    const more = target.closest('.queue-more');
    if (more)
      more.setAttribute('aria-expanded', `${more.getAttribute('aria-expanded') !== 'true'}`);
    // its button goes with the order, and the next one must not be cancelled by accident
    else if (target.closest('.phlame-cancel-btn')) this.#focusHeading();
  };
}
