import { drawBuilding, focusOf, highestDrawnLevel, isDrawn } from './building.drawings';
import { duration, inSeconds, nameOfBuilding } from './building.element';
import type { PhlameEntity } from './engine';
import { plannedOrders, type PlannedOrder, researchOf } from './engine/next-level';
import { isTechnology } from './engine/phelopments';
import type { I18n } from './i18n';
import { ChevronIcon, ClockIcon, CrossIcon, HourglassIcon } from './icons.svg';
import { TechnologyPicture } from './technology.element';

export const time = (ticks: number) => duration(inSeconds(ticks));

function wordForWork({ type, grade }: PlannedOrder) {
  if (isTechnology(type)) return 'research.runs';
  return grade === 'up' ? 'building.queue.builds' : 'building.queue.downgrades';
}

/** the one time that a row shows: when its order is done, or that it never is */
const Done = ({ t, left, className }: { t: I18n; left: number; className?: string }) => (
  <span class={`queue-done ml-auto ${className ?? ''}`}>
    {left === Infinity ? (
      t('building.wait.never')
    ) : (
      <>
        {t('building.queue.done')} <span class="font-mono">{time(left)}</span>
      </>
    )}
  </span>
);

/** what an order does or waits for, and when it is done */
function Status({ t, order }: { t: I18n; order: PlannedOrder }) {
  const { started, lacksStock, rests, startsIn, left } = order;
  const icon = 'size-4 shrink-0';
  if (rests)
    return (
      <>
        <HourglassIcon className={icon} />
        {t('research.rests')}
        <Done t={t} left={left} />
      </>
    );
  if (started)
    return (
      <>
        <ClockIcon className={`${icon} text-accent`} />
        {t(wordForWork(order))}
        <Done t={t} left={left} />
      </>
    );
  if (lacksStock)
    return (
      <>
        <HourglassIcon className={`${icon} text-short`} />
        <span class="text-short">{t('building.queue.short')}</span>
        <Done t={t} left={left} className="text-short" />
      </>
    );
  if (startsIn === Infinity) return <>{t('building.queue.blocked')}</>;
  return (
    <>
      <ChevronIcon className={icon} />
      {t(startsIn === 0 ? 'building.queue.starts.now' : 'building.queue.waits')}
      <Done t={t} left={left} />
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
      class={`${started ? 'border-accent bg-paid' : 'border-rule bg-queue'} relative grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 overflow-hidden rounded border py-2 pl-3 tabular-nums`}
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

/** at most six characters, which a slot has room for */
export function shortTime(t: I18n, ticks: number) {
  if (ticks === Infinity) return t('building.queue.never');
  if (ticks === 0) return t('building.queue.now');
  const full = time(ticks);
  return full.length > 6 ? full.split(' ')[0] : full;
}

function nameOfOrder(t: I18n, order: PlannedOrder) {
  const { type, grade, level, lacksStock, rests, left } = order;
  const what = t(`building.queue.${grade}`, nameOfBuilding(t, type), level);
  const short = [
    ...(lacksStock ? [t('building.queue.slot.short')] : []),
    ...(rests ? [t('research.slot.rests')] : []),
  ];
  const blocked = lacksStock ? 'building.queue.slot.never' : 'building.queue.slot.blocked';
  const when = left < Infinity ? `${t('building.queue.done')} ${time(left)}` : t(blocked);
  return [what, ...short, when].join(', ');
}

/** the same picture is the same object, so that a tick leaves it alone */
const cropped = new Map<string, { __html: string }>();

/** the building as the order leaves it, or the last level of one that goes away */
const Crop = ({ type, level }: { type: string; level: number }) => {
  if (!isDrawn(type)) return null;
  const shown = Math.min(Math.max(level, 1), highestDrawnLevel(type));
  const key = `${type}|${shown}`;
  if (!cropped.has(key)) cropped.set(key, { __html: drawBuilding(type, shown, 'idle', '') });
  const { x, y, zoom } = focusOf(type, shown);
  return (
    <span
      aria-hidden="true"
      class="absolute inset-0"
      style={`--focus-x:${x};--focus-y:${y};--zoom:${zoom}`}
      dangerouslySetInnerHTML={cropped.get(key)}
    ></span>
  );
};

const detailOf = (planet: PhlameEntity, { id }: PlannedOrder) => `order-${planet.id}-${id}`;

const Slot = ({ t, planet, order }: Omit<OrderProps, 'position'>) => {
  const { type, grade, level, started, rests, left, progress } = order;
  return (
    <li>
      <button
        type="button"
        data-type={type}
        data-running={started ? '' : undefined}
        aria-expanded="false"
        aria-controls={detailOf(planet, order)}
        aria-label={nameOfOrder(t, order)}
        class="queue-slot font-mono text-sm tabular-nums max-narrow:text-xs"
      >
        <Crop type={type} level={level} />
        {isTechnology(type) && (
          <TechnologyPicture type={type} level={level - 1} researching={started && !rests} />
        )}
        <span class="queue-level queue-calm top-0 right-0 rounded-bl px-1 leading-4 font-semibold">
          {grade === 'down' && '↓'}
          {level}
        </span>
        <span class="queue-time queue-calm inset-x-0 bottom-0 h-5 text-center leading-4 whitespace-nowrap">
          {shortTime(t, left)}
          {started && (
            <span
              class="queue-progress absolute bottom-0 left-0 h-1"
              style={{ width: `${Math.round(progress * 100)}%` }}
            ></span>
          )}
        </span>
      </button>
    </li>
  );
};

const Detail = ({ t, planet, order }: Omit<OrderProps, 'position'>) => {
  const { id, type, grade, level, cancellable } = order;
  const name = nameOfBuilding(t, type);
  return (
    <div
      id={detailOf(planet, order)}
      hidden
      tabindex={-1}
      class="queue-detail mt-2 flex min-h-14 items-center justify-between gap-3 rounded bg-queue py-1 pr-1 pl-3 tabular-nums"
    >
      <div class="min-w-0">
        <p class="font-semibold">
          {name}{' '}
          <span class="font-mono text-sm font-normal whitespace-nowrap">
            <span aria-hidden="true">{grade === 'up' ? '→' : '↓'}</span> {t('building.level')}{' '}
            {level}
          </span>
        </p>
        <p class="flex flex-wrap items-center gap-x-1 text-sm text-muted [&>.queue-done]:ml-2">
          <Status t={t} order={order} />
        </p>
      </div>
      {cancellable && (
        <button
          type="button"
          data-action-id={id}
          data-planet={planet.id}
          aria-label={t('building.queue.cancel', name, level)}
          class="phlame-cancel-btn min-h-11 shrink-0 rounded px-3 text-sm font-semibold text-action ring-1 ring-inset ring-edge hover:bg-hover"
        >
          {t('app.cancel')}
        </button>
      )}
    </div>
  );
};

interface Queue {
  title: 'building.queue' | 'research.queue';
  orders: PlannedOrder[];
  slots: number;
}

interface QueueProps {
  t: I18n;
  /** the planet the queue is shown on: it orders, and what it cancels is cancelled for all */
  planet: PhlameEntity;
  queue: Queue;
}

const Strip = ({ t, planet, queue: { title, orders, slots } }: QueueProps) => (
  <ol
    aria-label={`${t(title)}, ${t('building.queue.count', orders.length, slots)}`}
    class={title === 'research.queue' ? 'research-strip' : 'queue-strip'}
  >
    {orders.map((order) => (
      <Slot key={order.id} t={t} planet={planet} order={order} />
    ))}
    {Array.from({ length: Math.max(0, slots - orders.length) }, (_, index) => (
      <li
        key={`free-${index}`}
        aria-hidden="true"
        class="queue-free h-14 rounded-md border border-dashed border-rule"
      ></li>
    ))}
  </ol>
);

const List = ({ t, planet, queue: { title, orders, slots } }: QueueProps) => (
  <section aria-label={t(title)} class="queue-list">
    <div class="mb-2 flex items-center gap-3 border-b border-ink pb-2">
      <h2 tabindex={-1} class="font-display text-2xl font-bold">
        {t(title)}
      </h2>
      <span class="queue-count whitespace-nowrap font-mono text-sm text-muted">
        {orders.length} / {slots}
      </span>
    </div>
    <ol
      class={`${orders.length > 0 ? 'flex' : 'hidden'} ${title === 'research.queue' ? 'researchQueue' : 'buildingQueue'} flex-col gap-2`}
    >
      {orders.map((order, index) => (
        <Order key={order.id} t={t} planet={planet} order={order} position={index + 1} />
      ))}
    </ol>
  </section>
);

function queuesOf(planet: PhlameEntity): Queue[] {
  const queueOf = (title: Queue['title'], home: PhlameEntity) => ({
    title,
    orders: plannedOrders(home),
    slots: home.queueSlots,
  });
  const research = researchOf(planet);
  return [
    queueOf('building.queue', planet),
    ...(research ? [queueOf('research.queue', research)] : []),
  ];
}

/** one row of slots in a narrow place, lists beside the buildings in a wide one */
export const queueToJSX = (t: I18n, planet: PhlameEntity) => {
  const queues = queuesOf(planet);
  return (
    <>
      <div class="@4xl:hidden">
        <div class="queue-row">
          {queues.map((queue) => (
            <Strip key={queue.title} t={t} planet={planet} queue={queue} />
          ))}
        </div>
        <div>
          {queues.flatMap(({ orders }) =>
            orders.map((order) => <Detail key={order.id} t={t} planet={planet} order={order} />),
          )}
        </div>
      </div>
      <div class="hidden space-y-6 @4xl:block">
        {queues.map((queue) => (
          <List key={queue.title} t={t} planet={planet} queue={queue} />
        ))}
      </div>
    </>
  );
};

const headingOf = (control: Element) => control.closest('.queue-list')?.querySelector('h2');

/** opens one order of the strip at a time, and keeps the focus in the queue when its control goes */
export class QueueElement extends HTMLElement {
  #lastFocused?: Element;
  /** the heading of the list that has the focus */
  #heading?: HTMLElement | null;
  /** the place in the strip of the order that has the focus */
  #place = -1;
  #changed = new MutationObserver(() => this.#keepFocus());

  connectedCallback() {
    this.addEventListener('click', this.#clicked);
    this.addEventListener('keydown', this.#keyPressed);
    this.addEventListener('focusin', this.#focused);
    this.addEventListener('focusout', this.#left);
    this.#changed.observe(this, { childList: true, subtree: true });
  }

  disconnectedCallback() {
    this.removeEventListener('click', this.#clicked);
    this.removeEventListener('keydown', this.#keyPressed);
    this.removeEventListener('focusin', this.#focused);
    this.removeEventListener('focusout', this.#left);
    this.#changed.disconnect();
  }

  get #slots() {
    return [...this.querySelectorAll<HTMLElement>('.queue-slot')];
  }

  /** the slot itself, or the one whose order the line below the strip shows */
  #slotOf(target: Element) {
    const detail = target.closest('.queue-detail');
    return this.#slots.find(
      (slot) =>
        slot.contains(target) || (detail && slot.getAttribute('aria-controls') === detail.id),
    );
  }

  #showOnly(opened?: Element) {
    const shown = opened?.getAttribute('aria-controls');
    for (const slot of this.#slots) slot.setAttribute('aria-expanded', `${slot === opened}`);
    for (const detail of this.querySelectorAll('.queue-detail'))
      detail.toggleAttribute('hidden', detail.id !== shown);
  }

  #keepFocus() {
    if (!this.#lastFocused) return;
    if (this.#lastFocused.isConnected) return this.#remember(this.#lastFocused);
    this.#lastFocused = undefined;
    if (document.activeElement !== document.body) return;
    const slots = this.#slots;
    const wasInStrip = this.#place >= 0;
    const next = wasInStrip
      ? (slots[Math.min(this.#place, slots.length - 1)] ??
        this.closest('ph-planet')?.querySelector<HTMLElement>('[data-link-target=buildings] h2'))
      : this.#heading;
    next?.focus({ preventScroll: true });
  }

  #remember(focused: Element) {
    this.#lastFocused = focused;
    this.#heading = headingOf(focused);
    const slot = this.#slotOf(focused);
    this.#place = slot ? this.#slots.indexOf(slot) : -1;
  }

  #focused = (event: Event) => this.#remember(event.target as Element);

  #left = ({ target, relatedTarget }: FocusEvent) => {
    if (this.contains(relatedTarget as Node | null)) return;
    queueMicrotask(() => {
      const controlIsGone = !(target as Element).isConnected;
      if (!controlIsGone) this.#showOnly();
    });
  };

  #keyPressed = (event: KeyboardEvent) => {
    const opened = this.querySelector<HTMLElement>('.queue-slot[aria-expanded=true]');
    if (event.key !== 'Escape' || !opened) return;
    event.preventDefault();
    opened.focus();
    this.#showOnly();
  };

  #clicked = (event: Event) => {
    const target = event.target as Element;
    const slot = this.#slotOf(target);
    // its button goes with the order, and the next one must not be cancelled by accident
    if (target.closest('.phlame-cancel-btn')) (slot ?? headingOf(target)!).focus();
    else if (target.closest('.queue-slot')) {
      const wasOpen = slot!.getAttribute('aria-expanded') === 'true';
      // not every browser focuses a button that is clicked, and leaving it closes the line
      slot!.focus();
      this.#showOnly(wasOpen ? undefined : slot);
    }
  };
}
