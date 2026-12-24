import { BuildingDialog, clickedInDetails, openDetails } from './building.details';
import { BuildingRow, hasStarted, nameOfBuilding } from './building.element';
import { I18n } from './i18n';
import {
  BubblesIcon,
  CrystallineIcon,
  EnergyIcon,
  MetallicIcon,
  MineIcon,
  PowerPlantFusionIcon,
  PowerPlantSolarIcon,
  SiloIcon,
} from './icons.svg';
import { PhlameEntity } from './engine';
import type { PhelopmentIdentifier } from './engine/phelopments';
import { ActionTypes, type Grade } from '@phlame/engine';

// constrain the fixed 90x90 SVGs to row height (class beats the width/height attributes)
const iconSize = 'h-10 w-10 shrink-0';

function getIconFor(type: string) {
  if (type === 'mine-metallic')
    return (
      <>
        <MetallicIcon className={`${iconSize} text-metallic`} />
        <MineIcon className={iconSize} />
      </>
    );
  if (type === 'mine-crystalline')
    return (
      <>
        <CrystallineIcon className={`${iconSize} text-crystalline`} />
        <MineIcon className={iconSize} />
      </>
    );
  if (type === 'mine-liquid')
    return (
      <>
        <BubblesIcon className={`${iconSize} text-liquid`} />
        <MineIcon className={iconSize} />
      </>
    );
  if (type === 'power-solar')
    return (
      <>
        <EnergyIcon className={`${iconSize} text-energy`} />
        <PowerPlantSolarIcon className={`${iconSize} text-energy`} />
      </>
    );
  // not live yet — future phelopments per the M0 reference in engine/phelopments.ts
  if (type === 'power-fusion')
    return (
      <>
        <EnergyIcon className={`${iconSize} text-energy`} />
        <PowerPlantFusionIcon className={`${iconSize} text-energy`} />
      </>
    );
  if (type === 'silo-metallic' || type === 'silo-crystalline' || type === 'tank-liquid')
    return <SiloIcon className={iconSize} />;
  return <MineIcon className={iconSize} />;
}

export const queueToJSX = (t: I18n, planet: PhlameEntity) => {
  const phelopments = planet.toJSON().phelopments;
  // queued update phelopment commands with their FIFO start/completion estimates
  const queue = planet.queue.filter((e) => e.action.type === ActionTypes.UPDATE);

  return (
    <ul class="buildingQueue space-y-2">
      {queue.map(({ action, completeAt }, index) => {
        const payload = action.consequence.payload as {
          id: string;
          phelopmentID: string;
          grade: Grade;
        };
        let currentLevel = phelopments.find((p) => p.type === payload.phelopmentID)?.level ?? 0;

        for (let i = 0; i < index; i++) {
          const prev = queue[i].action.consequence.payload as typeof payload;
          if (prev.phelopmentID === payload.phelopmentID) {
            currentLevel += prev.grade === 'up' ? 1 : -1;
          }
        }

        const level = payload.grade === 'up' ? currentLevel + 1 : currentLevel - 1;
        const remaining = completeAt === Infinity ? Infinity : completeAt - planet.lastTick;
        const etaText =
          remaining === Infinity
            ? t('building.queue.waiting')
            : remaining <= 0
              ? t('building.queue.completing')
              : t('building.queue.remaining', remaining);
        const started = hasStarted(planet, payload.id);
        return (
          <li
            class={`${started ? 'border-accent bg-paid' : 'border-edge bg-queue'} flex flex-wrap items-center gap-3 rounded-lg
                  border-2 border-dashed tabular-nums px-3 py-2`}
          >
            {getIconFor(payload.phelopmentID)}
            <span class="building-name min-w-0 grow basis-40 font-medium">
              {nameOfBuilding(t, payload.phelopmentID)} — {t('building.level')} {level} ({etaText})
            </span>
            {!started && (
              <button
                data-action-id={payload.id}
                data-planet={planet.id}
                class="phlame-cancel-btn ml-auto inline-flex shrink-0 items-center whitespace-nowrap rounded-md px-3 py-2
                      text-sm font-semibold shadow-sm ring-1 ring-inset ring-edge text-action hover:bg-hover"
              >
                {t('app.cancel')}
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
};

interface PlanetOptions {
  /** the building whose details are open */
  opened?: PhelopmentIdentifier;
  /** whether the links in the menu lead to this planet: an id may stand only once in the page */
  linked?: boolean;
}

export const planetToJSX = (
  t: I18n,
  planet: PhlameEntity,
  { opened, linked = false }: PlanetOptions = {},
) => (
  <>
    <div
      id={linked ? 'planet' : undefined}
      class="flex h-28 scroll-mt-20 items-center rounded-lg bg-cover bg-center bg-[url('/dall-e-planet.png')] px-4 lg:h-40 lg:px-8"
    >
      <h2 class="truncate font-display text-4xl font-bold uppercase text-on-picture lg:text-6xl">
        {t('nav.planet')}
      </h2>
    </div>
    <section class={planet.queue.length > 0 ? 'mt-5' : 'hidden'}>
      <h2 class="mb-2 font-display text-xl font-bold lg:text-2xl">{t('building.queue')}</h2>
      {queueToJSX(t, planet)}
    </section>
    <section id={linked ? 'buildings' : undefined} class="mt-5 scroll-mt-20">
      <h2 class="border-b border-ink pb-2 font-display text-xl font-bold lg:text-2xl">
        {t('nav.buildings')}
      </h2>
      <ul class="buildingList">
        {planet.phelopments.map(({ type, level }) => (
          <BuildingRow t={t} planet={planet} type={type} level={level} />
        ))}
      </ul>
    </section>
    <BuildingDialog t={t} planet={planet} type={opened} />
  </>
);

/** the details that are open, null once they are closed */
export type OpenDetails = { planetId: string; type: PhelopmentIdentifier } | null;

export class PlanetElement extends HTMLElement {
  public static observedAttributes = [];

  #tellDetails(type?: string) {
    const detail = type ? { planetId: this.closest('ph-ctx')!.id, type } : null;
    this.dispatchEvent(new CustomEvent('phlame:details', { bubbles: true, detail }));
  }

  connectedCallback() {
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
