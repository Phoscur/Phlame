import { BuildingFold, clickedInFold, nameButtonOf } from './building.details';
import { BuildingCard } from './building.element';
import { ColonyOffer, type ColonizeDetail } from './colony';
import { queueToJSX } from './queue.element';
import { LONGEST_NAME } from '@phlame/engine';
import { I18n } from './i18n';
import { CheckIcon, CrossIcon, PencilIcon } from './icons.svg';
import type { EmpireEntity, PhlameEntity } from './engine';
import { levelOf, orderedLevel, researchOf } from './engine/next-level';
import type { PhelopmentIdentifier } from './engine/phelopments';

interface PlanetOptions {
  /** of one more planet, while the empire has room for it */
  colonyCost?: EmpireEntity['colonyCost'];
  /** the building whose card is folded out */
  opened?: PhelopmentIdentifier;
  /** whether the links in the menu lead to this planet: an id may stand only once in the page */
  linked?: boolean;
  /** its place among several planets, which have no names yet */
  number?: number;
}

interface CardsProps {
  t: I18n;
  planet: PhlameEntity;
  opened?: PhelopmentIdentifier;
  /** whose phelopments these are: the planet itself, or the technologies of its empire */
  home: PhlameEntity;
  list: 'buildingList' | 'technologyList';
}

/**
 * What shows only once something else stands at a level: far off, it would be a riddle. A button in
 * the menu shows it all the same (page-setting.ts).
 */
const comesIntoSight: Partial<
  Record<PhelopmentIdentifier, { with: PhelopmentIdentifier; at: number }>
> = {
  nanites: { with: 'robotics', at: 8 },
};

export function isInSight(planet: PhlameEntity, type: PhelopmentIdentifier) {
  const sight = comesIntoSight[type];
  if (!sight || levelOf(planet, type) > 0 || orderedLevel(planet, type) > 0) return true;
  return levelOf(planet, sight.with) >= sight.at;
}

const Cards = ({ t, planet, opened, home, list }: CardsProps) => (
  <ul class={`${list} cards mt-3 grid items-start gap-3 @min-[45rem]:grid-cols-2`}>
    {home.phelopments.map(({ type, level }) => (
      <BuildingCard
        t={t}
        planet={planet}
        type={type}
        level={level}
        far={!isInSight(planet, type)}
        fold={type === opened && <BuildingFold t={t} planet={planet} type={type} />}
      />
    ))}
  </ul>
);

export function nameOfPlanet(t: I18n, { name }: PlanetName, number?: number) {
  if (name) return name;
  return number === undefined ? t('nav.planet') : t('nav.planet.number', number);
}

interface PlanetName {
  name?: string;
}

/** a long name takes up to three lines on a phone */
const sizeFor = (name: string) =>
  name.length > 10 ? 'text-2xl @4xl:text-5xl' : 'text-4xl @4xl:text-6xl';

const onPicture =
  'inline-flex min-h-11 min-w-11 items-center justify-center rounded bg-panel text-action ring-1 ring-inset ring-edge hover:bg-hover';

/** the name over the picture; a click on it puts a field in its place */
const PlanetHeading = ({
  t,
  planet,
  number,
}: {
  t: I18n;
  planet: PhlameEntity;
  number?: number;
}) => (
  <>
    <div class="planet-heading relative flex min-h-11 min-w-0 items-center gap-2">
      <h2
        class={`${sizeFor(nameOfPlanet(t, planet, number))} line-clamp-3 min-w-0 wrap-anywhere font-display font-bold uppercase text-on-picture`}
      >
        {nameOfPlanet(t, planet, number)}
      </h2>
      <button
        type="button"
        aria-expanded="false"
        aria-label={t('planet.rename')}
        class="planet-rename shrink-0 cursor-pointer text-on-picture-muted after:absolute after:inset-0 hover:text-on-picture"
      >
        <PencilIcon className="size-4" />
      </button>
    </div>
    <form data-planet={planet.id} class="planet-name-form hidden w-full items-center gap-2">
      <input
        name="name"
        aria-label={t('planet.name')}
        maxlength={LONGEST_NAME}
        placeholder={nameOfPlanet(t, {}, number)}
        data-stands={planet.name ?? ''}
        autocomplete="off"
        class="min-h-11 min-w-0 grow rounded border border-edge bg-panel px-3 text-lg text-ink @4xl:max-w-md"
      />
      <button type="submit" aria-label={t('planet.name.keep')} class={`${onPicture} shrink-0`}>
        <CheckIcon className="size-5" />
      </button>
      <button
        type="button"
        aria-label={t('planet.name.leave')}
        class={`${onPicture} planet-name-leave shrink-0`}
      >
        <CrossIcon className="size-5" />
      </button>
    </form>
  </>
);

const heading = 'border-b border-ink pb-2 font-display text-xl font-bold @4xl/planet:text-2xl';

/** in a narrow place the queues take room only once something is ordered */
const isIdle = (planet: PhlameEntity) =>
  planet.upcoming.length === 0 && !researchOf(planet)?.upcoming.length;

export const planetToJSX = (
  t: I18n,
  planet: PhlameEntity,
  { opened, linked = false, number, colonyCost }: PlanetOptions = {},
) => {
  const research = researchOf(planet);
  return (
    <>
      <div
        id={linked ? 'planet' : undefined}
        data-link-target="planet"
        class="flex h-28 items-center rounded-lg bg-cover bg-center bg-[url('/dall-e-planet.png')] px-4 @4xl:h-40 @4xl:px-8"
      >
        <PlanetHeading t={t} planet={planet} number={number} />
      </div>
      {colonyCost && <ColonyOffer t={t} planet={planet} cost={colonyCost} />}
      <div class="@container/planet mt-3 @4xl:mt-5">
        <div class="grid gap-3 @4xl:grid-cols-[minmax(0,1fr)_20rem] @4xl:gap-x-6">
          <ph-queue
            class={`${isIdle(planet) ? 'hidden @4xl:block' : 'block'} min-w-0 @4xl:col-start-2 @4xl:row-start-1`}
          >
            {queueToJSX(t, planet)}
          </ph-queue>
          <div class="@container min-w-0 space-y-6 @4xl:col-start-1 @4xl:row-start-1">
            <section id={linked ? 'buildings' : undefined} data-link-target="buildings">
              <h2 tabindex={-1} class={heading}>
                {t('nav.buildings')}
              </h2>
              <Cards t={t} planet={planet} opened={opened} home={planet} list="buildingList" />
            </section>
            {research && (
              <section id={linked ? 'technologies' : undefined} data-link-target="technologies">
                <h2 tabindex={-1} class={heading}>
                  {t('nav.technologies')}
                </h2>
                <Cards
                  t={t}
                  planet={planet}
                  opened={opened}
                  home={research}
                  list="technologyList"
                />
              </section>
            )}
          </div>
        </div>
      </div>
    </>
  );
};

/** what a player sets a building to */
export interface RegulateDetail {
  planetId: string;
  type: PhelopmentIdentifier;
  speed: number;
}

export interface RenameDetail {
  planetId: string;
  name: string;
}

/** the card that is folded out, null while none is */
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

  #foldOnEscape = ({ key, target }: KeyboardEvent) => {
    const card = (target as Element).closest('.cards > li');
    if (key === 'Escape' && this.#nameForm.contains(target as Element))
      return this.#askForName(false);
    if (key !== 'Escape' || !card?.querySelector('.building-fold')) return;
    nameButtonOf(card).focus();
    this.#tellDetails();
  };

  get #nameForm() {
    return this.querySelector<HTMLFormElement>('.planet-name-form')!;
  }

  #askForName(asks: boolean) {
    const pencil = this.querySelector<HTMLElement>('.planet-rename')!;
    pencil.setAttribute('aria-expanded', `${asks}`);
    const input = this.#nameForm.querySelector('input')!;
    input.value = input.dataset.stands!;
    if (!asks) return pencil.focus();
    input.focus();
    input.select();
  }

  #rename = (event: Event) => {
    event.preventDefault();
    const form = this.#nameForm;
    const { value: name } = form.querySelector('input')!;
    const detail = { planetId: form.dataset.planet!, name };
    this.dispatchEvent(new CustomEvent('phlame:rename', { bubbles: true, detail }));
    this.#askForName(false);
  };

  #regulate = ({ target }: Event) => {
    const select = (target as Element).closest<HTMLSelectElement>('.building-output select');
    if (!select) return;
    const { type, planet } = select.dataset;
    const detail = { planetId: planet!, type: type!, speed: Number(select.value) };
    select.dispatchEvent(new CustomEvent('phlame:regulate', { bubbles: true, detail }));
  };

  disconnectedCallback() {
    this.#seen.disconnect();
    this.removeEventListener('focusin', this.#showWhole);
    this.removeEventListener('keydown', this.#foldOnEscape);
    this.removeEventListener('change', this.#regulate);
    this.removeEventListener('submit', this.#rename);
  }

  connectedCallback() {
    for (const card of this.querySelectorAll('.cards > li')) this.#seen.observe(card);
    this.addEventListener('focusin', this.#showWhole);
    this.addEventListener('keydown', this.#foldOnEscape);
    this.addEventListener('change', this.#regulate);
    this.addEventListener('submit', this.#rename);
    this.addEventListener('click', (e: Event) => {
      const target = e.target as HTMLElement;
      if (target.closest('.planet-rename')) return this.#askForName(true);
      if (target.closest('.planet-name-leave')) return this.#askForName(false);
      const opener = target.closest<HTMLElement>('.building-open');
      if (opener) {
        const name = nameButtonOf(opener.closest('li')!);
        const isOpen = name.getAttribute('aria-expanded') === 'true';
        // not every browser focuses a button that is clicked
        name.focus();
        this.#tellDetails(isOpen ? undefined : opener.dataset.type);
        return;
      }
      if (target.closest('[aria-disabled=true]')) return;
      const founder = target.closest<HTMLElement>('.colony-found');
      if (founder) {
        const detail: ColonizeDetail = { planetId: founder.dataset.planet! };
        founder.dispatchEvent(new CustomEvent('phlame:colonize', { bubbles: true, detail }));
        return;
      }
      clickedInFold(target);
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
