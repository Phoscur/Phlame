import type { Child } from 'hono/jsx';
import type { I18n } from './i18n';
import { FullStoreIcon, ResourceIcon } from './icons.svg';
import type { ProductionTable } from './engine';
import { EnergyTypes, ResourceTypes, type ResourceIdentifier } from './engine/resources';

const order: ResourceIdentifier[] = [
  ResourceTypes.Metallic,
  ResourceTypes.Crystalline,
  ResourceTypes.Liquid,
  EnergyTypes.Electricity,
];

const names = {
  null: 'resource.unknown',
  metallic: 'resource.metallic.singular',
  crystalline: 'resource.crystalline.singular',
  liquid: 'resource.liquid.singular',
  energy: 'resource.energy',
} as const;

export const nameOfResource = (t: I18n, type: ResourceIdentifier) => t(names[type]);

export const written = (t: I18n, amount: number) => amount.toLocaleString(t('number.locale'));

const signed = (t: I18n, amount: number) =>
  amount.toLocaleString(t('number.locale'), { signDisplay: 'exceptZero' });

interface CellProps {
  t: I18n;
  id: string;
  type: ResourceIdentifier;
  amount: string;
  amountClass: string;
  detail: Child;
  full?: boolean;
}

const Cell = ({ t, id, type, amount, amountClass, detail, full = false }: CellProps) => (
  <li class="relative min-w-max grow basis-20 bg-panel max-narrow:basis-2/5 @4xl:basis-36">
    <button
      type="button"
      class={`stock block min-h-14 w-full border-b-4 px-0.5 pt-1.5 pb-0.5 text-center hover:bg-hover @4xl:px-4 @4xl:pt-2 @4xl:pb-1 ${full ? 'border-short' : 'border-panel'}`}
      aria-expanded="false"
      aria-controls={id}
    >
      <span class="flex items-center justify-center gap-1 text-sm leading-tight text-muted">
        <ResourceIcon type={type} className="size-4 shrink-0" />
        {nameOfResource(t, type)}
        {full && <FullStoreIcon className="size-4 shrink-0 text-short" />}
        {full && <span class="sr-only">{t('resource.full')}</span>}
      </span>
      <span
        class={`${amountClass} block font-mono text-sm font-semibold tracking-tight @4xl:text-xl`}
      >
        {amount}
      </span>
    </button>
    <p
      id={id}
      class="stock-detail absolute inset-x-0 top-full mx-auto hidden w-max max-w-full rounded-b bg-panel px-3 py-2 text-center text-sm tabular-nums ring-1 ring-edge"
    >
      {full && <strong class="block font-semibold text-short">{t('resource.full')}</strong>}
      {detail}
    </p>
  </li>
);

/** whether a store has reached the limit the engine gives it, if it gives one */
export const isFull = ([, , amount, max]: ProductionTable[number]) =>
  max !== undefined && Number.isFinite(max) && amount >= max;

function StockCell({ t, id, row }: { t: I18n; id: string; row: ProductionTable[number] }) {
  const [type, rate, amount] = row;
  if (type === EnergyTypes.Electricity) {
    return (
      <Cell
        t={t}
        id={id}
        type={type}
        amount={signed(t, rate)}
        amountClass={rate < 0 ? 'energy-balance text-short' : 'energy-balance'}
        detail={t('resource.energy.use', written(t, amount - rate), written(t, amount))}
      />
    );
  }
  return (
    <Cell
      t={t}
      id={id}
      type={type}
      full={isFull(row)}
      amount={written(t, amount)}
      amountClass="resource-amount"
      detail={
        <>
          <span class="resource-rate">{signed(t, rate)}</span> {t('resource.perTick')}
        </>
      }
    />
  );
}

export const stockToJSX = (t: I18n, productionTable: ProductionTable, id = 'stock') => (
  <ul
    aria-label={t('resource.stock')}
    class="mx-auto flex max-w-4xl flex-wrap gap-px border-x border-rule bg-rule in-[.planet-column]:@max-4xl:border-x-0"
  >
    {order.map((type) => {
      const row = productionTable.find(([listed]) => listed === type);
      return row && <StockCell t={t} id={`${id}-${type}`} row={row} />;
    })}
  </ul>
);

/** opens what stands behind an amount, one at a time */
export class ResourcesElement extends HTMLElement {
  #resized = new ResizeObserver(() => this.#keepClear());

  connectedCallback() {
    this.#resized.observe(this);
    this.addEventListener('click', this.#clicked);
    this.addEventListener('keydown', this.#keyPressed);
    this.addEventListener('focusout', this.#left);
  }

  disconnectedCallback() {
    this.#resized.disconnect();
    this.removeEventListener('click', this.#clicked);
    this.removeEventListener('keydown', this.#keyPressed);
    this.removeEventListener('focusout', this.#left);
  }

  /** the header stays at the top of what scrolls: nothing that is scrolled to ends under it */
  #keepClear() {
    const header = this.closest('header');
    if (!header || getComputedStyle(header).position !== 'sticky') return;
    const room = Math.ceil(header.getBoundingClientRect().height) + 12;
    const scroller = this.closest<HTMLElement>('.planet-column') ?? document.documentElement;
    scroller.style.scrollPaddingTop = `${room}px`;
  }

  #showOnly(opened: Element | null) {
    for (const button of this.querySelectorAll('.stock')) {
      button.setAttribute('aria-expanded', `${button === opened}`);
    }
  }

  #clicked = (event: Event) => {
    const button = (event.target as Element).closest<HTMLElement>('.stock');
    if (!button) return;
    const wasOpen = button.getAttribute('aria-expanded') === 'true';
    // not every browser focuses a button that is clicked, and leaving it closes the detail
    button.focus();
    this.#showOnly(wasOpen ? null : button);
  };

  #keyPressed = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || !this.querySelector('.stock[aria-expanded=true]')) return;
    event.preventDefault();
    this.#showOnly(null);
  };

  #left = () => this.#showOnly(null);
}
