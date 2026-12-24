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
      class={`${started ? 'border-accent bg-paid' : 'border-rule bg-queue'} relative grid w-72 shrink-0 snap-start grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 overflow-hidden rounded border py-2 pl-3 tabular-nums @4xl:w-auto`}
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

const step =
  'grid size-11 place-items-center rounded text-action hover:bg-hover aria-disabled:text-muted aria-disabled:opacity-60';

/** one list: a rail to the side in a narrow place, a column in a wide one */
export const queueToJSX = (t: I18n, planet: PhlameEntity) => {
  const orders = plannedOrders(planet);
  return (
    <section aria-label={t('building.queue')}>
      <div class="flex min-h-11 items-center gap-3 @4xl:mb-2 @4xl:min-h-0 @4xl:border-b @4xl:border-ink @4xl:pb-2">
        <h2 tabindex={-1} class="font-display text-xl font-bold lg:text-2xl">
          {t('building.queue')}
        </h2>
        <span class="queue-count font-mono text-sm text-muted">
          {planet.upcoming.length} / {planet.queueSlots}
        </span>
        <div class="queue-steps ml-auto flex @4xl:hidden">
          <button type="button" class={`queue-back ${step}`} aria-label={t('building.queue.back')}>
            <ChevronIcon className="size-5 rotate-180" />
          </button>
          <button
            type="button"
            class={`queue-forward ${step}`}
            aria-label={t('building.queue.forward')}
          >
            <ChevronIcon className="size-5" />
          </button>
        </div>
      </div>
      <ol
        class={`${orders.length > 0 ? 'flex' : 'hidden'} buildingQueue snap-x gap-2 overflow-x-auto overscroll-x-contain @4xl:flex-col @4xl:overflow-visible`}
      >
        {orders.map((order, index) => (
          <Order key={order.id} t={t} planet={planet} order={order} position={index + 1} />
        ))}
      </ol>
    </section>
  );
};

/** moves the rail by keys and buttons, and offers them only while there is somewhere to go */
export class QueueElement extends HTMLElement {
  #resized = new ResizeObserver(() => this.#show());
  #changed = new MutationObserver(() => this.#show());

  get #rail() {
    return this.querySelector<HTMLElement>('.buildingQueue')!;
  }

  connectedCallback() {
    this.addEventListener('click', this.#clicked);
    this.addEventListener('keydown', this.#keyPressed);
    // it does not bubble
    this.addEventListener('scroll', this.#show, true);
    this.#resized.observe(this);
    this.#changed.observe(this, { childList: true, subtree: true });
  }

  disconnectedCallback() {
    this.removeEventListener('click', this.#clicked);
    this.removeEventListener('keydown', this.#keyPressed);
    this.removeEventListener('scroll', this.#show, true);
    this.#resized.disconnect();
    this.#changed.disconnect();
  }

  #show = () => {
    const rail = this.#rail;
    const room = rail.scrollWidth - rail.clientWidth;
    const moves = room > 1;
    this.toggleAttribute('data-moves', moves);
    if (moves) rail.setAttribute('tabindex', '0');
    else rail.removeAttribute('tabindex');
    const atEnd = (button: string, end: boolean) =>
      this.querySelector(button)!.setAttribute('aria-disabled', `${end}`);
    atEnd('.queue-back', rail.scrollLeft < 1);
    atEnd('.queue-forward', rail.scrollLeft > room - 1);
  };

  #step(direction: 1 | -1) {
    const [first, second] = this.#rail.children;
    if (!second) return;
    const width = second.getBoundingClientRect().x - first.getBoundingClientRect().x;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.#rail.scrollBy({ left: direction * width, behavior: still ? 'instant' : 'smooth' });
  }

  #clicked = (event: Event) => {
    const target = event.target as Element;
    if (target.closest('.queue-back')) this.#step(-1);
    else if (target.closest('.queue-forward')) this.#step(1);
    // its button goes with the order, and the next one must not be cancelled by accident
    else if (target.closest('.phlame-cancel-btn')) this.querySelector('h2')!.focus();
  };

  #keyPressed = (event: KeyboardEvent) => {
    if (event.target !== this.#rail) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    this.#step(event.key === 'ArrowRight' ? 1 : -1);
  };
}
