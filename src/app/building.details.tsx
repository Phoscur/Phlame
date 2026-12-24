import { isDrawn } from './building.drawings';
import {
  BuildingPicture,
  buildingState,
  Cost,
  downTo,
  duration,
  inSeconds,
  isQueueFull,
  nameOfBuilding,
} from './building.element';
import type { PhlameEntity } from './engine';
import { downgrade, energyShare, nextLevel, orderedLevel, rates } from './engine/next-level';
import type { PhelopmentIdentifier } from './engine/phelopments';
import { EnergyTypes, type ResourceIdentifier } from './engine/resources';
import type { I18n } from './i18n';
import { CrossIcon } from './icons.svg';
import { nameOfResource, written } from './resources.element';

const about = {
  'mine-metallic': 'building.about.mine-metallic',
  'mine-crystalline': 'building.about.mine-crystalline',
  'mine-liquid': 'building.about.mine-liquid',
  'power-solar': 'building.about.power-solar',
} as const;

interface DetailsProps {
  t: I18n;
  planet: PhlameEntity;
  type: PhelopmentIdentifier;
}

const quiet =
  'min-h-11 rounded px-4 text-action ring-1 ring-inset ring-edge hover:bg-hover aria-disabled:opacity-60';

function nameOfRate(t: I18n, type: ResourceIdentifier, rate: number) {
  if (type !== EnergyTypes.Electricity) return t('building.production', nameOfResource(t, type));
  return t(rate < 0 ? 'building.energy.demand' : 'building.energy.supply');
}

/** what the building gives and takes at its level and at the one the button orders */
const Rates = ({ t, planet, type }: DetailsProps) => {
  const { level } = planet.phelopments.find((phelopment) => phelopment.type === type)!;
  const next = orderedLevel(planet, type) + 1;
  const now = new Map(rates(planet, type, level));
  const share = energyShare(planet);
  return (
    <>
      <table class="building-rates w-full text-sm tabular-nums">
        <thead>
          <tr class="text-muted">
            <td></td>
            <th scope="col" class="py-2 pl-3 text-right font-normal">
              {t('building.level')} {level}
            </th>
            <th scope="col" class="py-2 pl-3 text-right font-normal">
              {t('building.level')} {next}
            </th>
          </tr>
        </thead>
        <tbody>
          {rates(planet, type, next).map(([resource, rate]) => (
            <tr class="border-t border-rule">
              <th scope="row" class="py-2 text-left font-normal">
                {nameOfRate(t, resource, rate)}
              </th>
              <td class="pl-3 text-right font-mono">
                {written(t, Math.abs(now.get(resource) ?? 0))}
              </td>
              <td class="pl-3 text-right font-mono">{written(t, Math.abs(rate))}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {share < 1 && now.get(EnergyTypes.Electricity)! < 0 && (
        <p class="building-energy-short border-t border-rule py-2 text-sm text-short">
          {t('building.energy.short', Math.round(share * 100))}
        </p>
      )}
    </>
  );
};

const Price = ({ t, planet, type }: DetailsProps) => {
  const { level, cost, duration: build, missing, startsIn, lacksStock } = nextLevel(planet, type);
  const ordered = orderedLevel(planet, type);
  const down = downgrade(planet, type);
  const line = 'flex flex-wrap items-center justify-between gap-x-3 border-t border-rule py-2';
  return (
    <>
      <dl class="text-sm tabular-nums">
        <div class={line}>
          <dt>
            {t('building.level')} {level}
          </dt>
          <dd class="building-details-cost font-mono">
            <Cost t={t} cost={cost} />
          </dd>
        </div>
        <div class={line}>
          <dt>{t('building.time')}</dt>
          <dd class="building-details-time font-mono">{duration(inSeconds(build))}</dd>
        </div>
        {ordered > 0 && (
          <div class={`${line} text-muted`}>
            <dt>{t(ordered === 1 ? 'building.action.destroy' : 'building.action.downgrade')}</dt>
            <dd class="building-down-cost flex flex-wrap gap-x-3 font-mono">
              <Cost t={t} cost={down.cost} /> {duration(inSeconds(down.duration))}
            </dd>
          </div>
        )}
      </dl>
      {startsIn > 0 && (
        <p
          class={`${lacksStock ? 'text-short' : 'text-muted'} building-missing border-t border-rule pt-2 text-sm font-semibold`}
        >
          {missing.length > 0 &&
            t(
              'building.short',
              missing
                .map(({ type, amount }) =>
                  t('building.short.amount', written(t, amount), nameOfResource(t, type)),
                )
                .join(', '),
            )}
          {missing.length === 0 && lacksStock && t('building.short.ahead')}
          <span class="block">
            {startsIn === Infinity
              ? t('building.short.never')
              : `${t('building.wait')} ${duration(inSeconds(startsIn))}`}
          </span>
        </p>
      )}
    </>
  );
};

/** the way down; the one that takes the building away asks once more */
const Down = ({ t, planet, type, disabled }: DetailsProps & { disabled: string }) => {
  const ordered = orderedLevel(planet, type);
  const order = { 'data-type': type, 'data-direction': 'down', 'data-planet': planet.id };
  if (ordered === 0) return null;
  if (ordered > 1)
    return (
      <button
        key="downgrade"
        type="button"
        {...order}
        data-vanishes={ordered === 2 ? '' : undefined}
        aria-disabled={disabled}
        class={`${quiet} phlame-grade-btn`}
      >
        {t('building.action.downgrade')}
      </button>
    );
  const question = `destroy-${planet.id}`;
  return (
    <>
      <button
        key="destroy"
        type="button"
        aria-disabled={disabled}
        aria-expanded="false"
        aria-controls={question}
        class={`${quiet} building-ask`}
      >
        {t('building.action.destroy')}
      </button>
      <div
        key="question"
        id={question}
        role="group"
        aria-labelledby={`${question}-text`}
        class="building-question order-last hidden w-full gap-3 rounded bg-paid p-3 text-sm ring-1 ring-inset ring-accent"
      >
        <p id={`${question}-text`}>{t('building.destroy.ask', nameOfBuilding(t, type))}</p>
        <div class="flex flex-wrap justify-between gap-3">
          <button
            type="button"
            {...order}
            data-vanishes=""
            aria-disabled={disabled}
            class={`${quiet} phlame-grade-btn`}
          >
            {t('building.destroy.confirm')}
          </button>
          <button type="button" class={`${quiet} building-keep`}>
            {t('building.destroy.keep')}
          </button>
        </div>
      </div>
    </>
  );
};

export const Details = (props: DetailsProps) => {
  const { t, planet, type } = props;
  const { level } = planet.phelopments.find((phelopment) => phelopment.type === type)!;
  const ordered = orderedLevel(planet, type);
  const full = isQueueFull(planet);
  return (
    <>
      {isDrawn(type) && (
        <div class="overflow-hidden rounded-lg">
          <BuildingPicture
            t={t}
            type={type}
            level={level}
            state={buildingState(planet, type)}
            downTo={downTo(planet, type)}
          />
        </div>
      )}
      <div class="mt-4 grid items-start gap-x-8 sm:grid-cols-2">
        <div>
          <p class="building-details-level font-mono text-sm text-muted">
            {t('building.level')} {level}
            {ordered !== level && ` → ${ordered}`}
          </p>
          <h2 id={`details-${planet.id}`} class="font-display text-xl">
            {nameOfBuilding(t, type)}
          </h2>
          {type in about && (
            <p class="building-about mt-1 mb-2 text-sm text-muted">
              {t(about[type as keyof typeof about])}
            </p>
          )}
          <Rates {...props} />
        </div>
        <div>
          <Price {...props} />
        </div>
      </div>
      <div class="mt-4 flex flex-wrap items-center gap-3">
        <Down {...props} disabled={`${full}`} />
        <button
          type="button"
          data-type={type}
          data-direction="up"
          data-planet={planet.id}
          aria-disabled={`${full}`}
          class="phlame-grade-btn ml-auto min-h-11 rounded bg-action px-4 font-semibold text-on-action hover:underline aria-disabled:opacity-60"
        >
          {t('building.order', ordered + 1)}
        </button>
        {full && (
          <p class="building-full w-full text-right text-sm text-short">
            {t('building.queue.full')}
          </p>
        )}
      </div>
    </>
  );
};

interface DialogProps {
  t: I18n;
  planet: PhlameEntity;
  /** the building whose details are open */
  type?: PhelopmentIdentifier;
}

/** stands empty in the page until a building is selected; the browser keeps the page inert */
export const BuildingDialog = ({ t, planet, type }: DialogProps) => (
  <dialog
    aria-labelledby={`details-${planet.id}`}
    class="building-details m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-3xl overflow-y-auto overscroll-contain rounded-lg border border-edge bg-ground text-ink backdrop:bg-veil"
  >
    <div class="p-4 lg:p-5">
      <button
        type="button"
        aria-label={t('app.close')}
        class="building-close sticky top-2 z-10 mb-2 ml-auto grid bg-ground size-11 place-items-center rounded hover:bg-hover"
      >
        <CrossIcon className="size-6" />
      </button>
      {type && <Details t={t} planet={planet} type={type} />}
    </div>
  </dialog>
);

const dialogIn = (planet: Element) => planet.querySelector<HTMLDialogElement>('.building-details')!;

function askToDestroy(dialog: HTMLElement, asked: boolean) {
  dialog.querySelector('.building-ask')?.setAttribute('aria-expanded', `${asked}`);
}

/** `opener` gets the focus back, also where a click does not focus a button */
export function openDetails(planet: Element, opener: HTMLElement) {
  opener.focus();
  askToDestroy(dialogIn(planet), false);
  dialogIn(planet).showModal();
}

/** the clicks that change only the dialog and no order */
export function clickedInDetails(planet: Element, target: Element) {
  const dialog = dialogIn(planet);
  if (target === dialog || target.closest('.building-close')) dialog.close();
  else if (target.closest('.building-ask')) {
    askToDestroy(dialog, true);
    dialog.querySelector<HTMLElement>('.building-keep')!.focus();
  } else if (target.closest('.building-keep')) {
    askToDestroy(dialog, false);
    dialog.querySelector<HTMLElement>('.building-ask')!.focus();
  } else if (target.closest('[data-vanishes]')) {
    // this button goes with the order, so the focus moves on first
    askToDestroy(dialog, false);
    dialog.querySelector<HTMLElement>('.building-close')!.focus();
  }
}
