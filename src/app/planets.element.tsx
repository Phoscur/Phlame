import type { Child } from 'hono/jsx';
import type { I18n } from './i18n';

/** several planets side by side, and the row that names them while not all of them fit */
export const planetsToJSX = (t: I18n, columns: Child[]) => (
  <ph-planets class="@container flex min-h-0 grow flex-col">
    <nav
      aria-label={t('nav.planets')}
      class="planet-names flex shrink-0 overflow-x-auto border-b border-rule bg-panel pl-12 in-data-fits:hidden lg:menu-open:pl-3"
    >
      {columns.map((_, index) => (
        <button
          type="button"
          aria-current={index === 0 ? 'true' : undefined}
          class="min-h-14 shrink-0 border-b-4 border-panel px-3 pt-1 text-muted hover:bg-hover aria-[current=true]:border-action aria-[current=true]:font-semibold aria-[current=true]:text-ink"
        >
          {t('nav.planet.number', index + 1)}
        </button>
      ))}
    </nav>
    <div class="planet-columns grid min-h-0 grow snap-x snap-mandatory auto-cols-[100%] grid-flow-col grid-rows-[minmax(0,1fr)] overflow-x-auto overflow-y-hidden overscroll-x-contain @3xl:auto-cols-[minmax(24rem,1fr)]">
      {columns}
    </div>
  </ph-planets>
);

const linkTargets = ['planet', 'buildings'];

/** knows which planet is in view: the row marks it, and the links in the menu lead to it */
export class PlanetsElement extends HTMLElement {
  /** a change of language draws the whole page anew */
  static #lastInView?: string;

  #inView?: HTMLElement;
  #resized = new ResizeObserver(() => this.#fit());
  #settled = new MutationObserver(() => this.#fit());

  get #row() {
    return this.querySelector<HTMLElement>('.planet-columns')!;
  }

  get #columns() {
    return [...this.#row.children] as HTMLElement[];
  }

  get #names() {
    return [...this.querySelectorAll<HTMLElement>('.planet-names button')];
  }

  connectedCallback() {
    const columns = this.#columns;
    this.#enter(columns.find(({ id }) => id === PlanetsElement.#lastInView) ?? columns[0]);
    this.addEventListener('click', this.#clicked);
    this.addEventListener('focusin', this.#focused);
    // it does not bubble
    this.addEventListener('scroll', this.#scrolled, true);
    this.#resized.observe(this);
    this.#settled.observe(this.#row, { childList: true });
  }

  disconnectedCallback() {
    this.removeEventListener('click', this.#clicked);
    this.removeEventListener('focusin', this.#focused);
    this.removeEventListener('scroll', this.#scrolled, true);
    this.#resized.disconnect();
    this.#settled.disconnect();
  }

  #fit() {
    const row = this.#row;
    this.toggleAttribute('data-fits', row.scrollWidth <= row.clientWidth + 1);
    this.#show(this.#inView!);
  }

  #widthInView(column: HTMLElement) {
    const [row, box] = [this.#row.getBoundingClientRect(), column.getBoundingClientRect()];
    return Math.min(box.right, row.right) - Math.max(box.left, row.left);
  }

  #isWhole(column: HTMLElement) {
    return this.#widthInView(column) >= column.getBoundingClientRect().width - 1;
  }

  #show(column: HTMLElement) {
    if (this.#isWhole(column)) return;
    const row = this.#row;
    const left = column.getBoundingClientRect().left - row.getBoundingClientRect().left;
    row.scrollBy({ left, behavior: 'instant' });
  }

  #enter(column: HTMLElement) {
    if (column === this.#inView) return;
    this.#inView = column;
    PlanetsElement.#lastInView = column.id;
    const position = this.#columns.indexOf(column);
    for (const [index, name] of this.#names.entries()) {
      if (index !== position) name.removeAttribute('aria-current');
      else {
        name.setAttribute('aria-current', 'true');
        name.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
    }
    for (const target of linkTargets) {
      this.querySelector(`#${target}`)?.removeAttribute('id');
      column.querySelector(`[data-link-target=${target}]`)!.id = target;
    }
  }

  #scrolled = (event: Event) => {
    if (event.target !== this.#row || this.#isWhole(this.#inView!)) return;
    const mostInView = this.#columns.reduce((most, column) =>
      this.#widthInView(column) > this.#widthInView(most) ? column : most,
    );
    this.#enter(mostInView);
  };

  #clicked = (event: Event) => {
    const target = event.target as Element;
    const name = target.closest<HTMLElement>('.planet-names button');
    const column = name
      ? this.#columns[this.#names.indexOf(name)]
      : target.closest<HTMLElement>('.planet-column');
    if (!column) return;
    this.#enter(column);
    if (name) this.#show(column);
  };

  #focused = (event: Event) => {
    const target = event.target as Element;
    const column = target.closest<HTMLElement>('.planet-column');
    if (!column) return;
    this.#enter(column);
    // moving the page between the press and the release of a pointer would lose its click
    if (!target.matches(':focus-visible')) return;
    this.#show(column);
    const movesWithTheColumn = target !== column && !target.closest('header');
    if (movesWithTheColumn) target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };
}
