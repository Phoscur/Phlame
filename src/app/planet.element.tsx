import { BuildingDialog, clickedInDetails, openDetails } from './building.details';
import { BuildingCard } from './building.element';
import { queueToJSX } from './queue.element';
import { I18n } from './i18n';
import { PhlameEntity } from './engine';
import type { PhelopmentIdentifier } from './engine/phelopments';

interface PlanetOptions {
  /** the building whose details are open */
  opened?: PhelopmentIdentifier;
  /** whether the links in the menu lead to this planet: an id may stand only once in the page */
  linked?: boolean;
  /** its place among several planets, which have no names yet */
  number?: number;
}

export const planetToJSX = (
  t: I18n,
  planet: PhlameEntity,
  { opened, linked = false, number }: PlanetOptions = {},
) => (
  <>
    <div
      id={linked ? 'planet' : undefined}
      data-link-target="planet"
      class="flex h-28 items-center rounded-lg bg-cover bg-center bg-[url('/dall-e-planet.png')] px-4 @4xl:h-40 @4xl:px-8"
    >
      <h2 class="truncate font-display text-4xl font-bold uppercase text-on-picture @4xl:text-6xl">
        {number === undefined ? t('nav.planet') : t('nav.planet.number', number)}
      </h2>
    </div>
    <div class="@container/planet mt-3 @4xl:mt-5">
      <div class="grid gap-3 @4xl:grid-cols-[minmax(0,1fr)_20rem] @4xl:gap-x-6">
        <ph-queue
          class={`${planet.upcoming.length > 0 ? 'block' : 'hidden @4xl:block'} min-w-0 @4xl:col-start-2 @4xl:row-start-1`}
        >
          {queueToJSX(t, planet)}
        </ph-queue>
        <section
          id={linked ? 'buildings' : undefined}
          data-link-target="buildings"
          class="@container min-w-0 @4xl:col-start-1 @4xl:row-start-1"
        >
          <h2
            tabindex={-1}
            class="border-b border-ink pb-2 font-display text-xl font-bold @4xl/planet:text-2xl"
          >
            {t('nav.buildings')}
          </h2>
          <ul class="buildingList mt-3 grid gap-3 @min-[45rem]:grid-cols-2">
            {planet.phelopments.map(({ type, level }) => (
              <BuildingCard t={t} planet={planet} type={type} level={level} />
            ))}
          </ul>
        </section>
      </div>
    </div>
    <BuildingDialog t={t} planet={planet} type={opened} />
  </>
);

/** the details that are open, null once they are closed */
export type OpenDetails = { planetId: string; type: PhelopmentIdentifier } | null;

export class PlanetElement extends HTMLElement {
  public static observedAttributes = [];

  /** the pictures move only while somebody can see them */
  #seen = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries)
      target.toggleAttribute('data-in-view', isIntersecting);
  });

  #tellDetails(type?: string) {
    const detail = type ? { planetId: this.closest('ph-ctx')!.id, type } : null;
    this.dispatchEvent(new CustomEvent('phlame:details', { bubbles: true, detail }));
  }

  /** not every browser scrolls to a control that is partly covered */
  #showWhole = ({ target }: Event) => {
    const control = target as Element;
    // moving the page between the press and the release of a pointer would lose its click
    if (control.matches(':focus-visible'))
      control.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };

  disconnectedCallback() {
    this.#seen.disconnect();
    this.removeEventListener('focusin', this.#showWhole);
  }

  connectedCallback() {
    for (const scene of this.querySelectorAll('.buildingList > li, .building-details'))
      this.#seen.observe(scene);
    this.addEventListener('focusin', this.#showWhole);
    // it does not bubble
    this.addEventListener('close', () => this.#tellDetails(), true);
    this.addEventListener('click', (e: Event) => {
      const target = e.target as HTMLElement;
      const opener = target.closest<HTMLElement>('.building-open');
      if (opener) {
        this.#tellDetails(opener.dataset.type);
        openDetails(this, opener.closest('li')!.querySelector('button')!);
        return;
      }
      if (target.closest('[aria-disabled=true]')) return;
      clickedInDetails(this, target);
      const gradeBtn = target.closest('.phlame-grade-btn') as HTMLElement;
      if (gradeBtn) {
        const type = gradeBtn.dataset.type;
        const direction = gradeBtn.dataset.direction;
        const planetId = gradeBtn.dataset.planet;
        if (type && direction && planetId) {
          this.dispatchEvent(
            new CustomEvent('phlame:grade', {
              bubbles: true,
              composed: true,
              detail: { type, direction, planetId },
            }),
          );
        }
        return;
      }
      const cancelBtn = target.closest('.phlame-cancel-btn') as HTMLElement;
      if (cancelBtn) {
        const actionId = cancelBtn.dataset.actionId;
        const planetId = cancelBtn.dataset.planet;
        if (actionId && planetId) {
          this.dispatchEvent(
            new CustomEvent('phlame:cancel', {
              bubbles: true,
              composed: true,
              detail: { actionId, planetId },
            }),
          );
        }
      }
    });
  }
}
