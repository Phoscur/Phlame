import { SPEEDS } from '@phlame/engine';
import {
  Cost,
  duration,
  foldId,
  inSeconds,
  isInterruption,
  isQueueFull,
  nameOfBuilding,
} from './building.element';
import type { PhlameEntity } from './engine';
import {
  boostsOf,
  downgrade,
  energyShare,
  nextLevel,
  orderedLevel,
  scaling,
  speedOf,
} from './engine/next-level';
import { isTechnology, type PhelopmentIdentifier } from './engine/phelopments';
import { EnergyTypes, type ResourceIdentifier } from './engine/resources';
import type { I18n } from './i18n';
import { ClockIcon, DestroyIcon, LevelDownIcon, ResourceIcon } from './icons.svg';
import { nameOfResource, written } from './resources.element';

const about = {
  'mine-metallic': 'building.about.mine-metallic',
  'mine-crystalline': 'building.about.mine-crystalline',
  'mine-liquid': 'building.about.mine-liquid',
  'power-solar': 'building.about.power-solar',
  'power-fusion': 'building.about.power-fusion',
  lab: 'building.about.lab',
  robotics: 'building.about.robotics',
  nanites: 'building.about.nanites',
  'tech-energy': 'building.about.tech-energy',
  'tech-computer': 'building.about.tech-computer',
  'tech-laser': 'building.about.tech-laser',
  'tech-ion': 'building.about.tech-ion',
  'tech-shielding': 'building.about.tech-shielding',
  'tech-plasma': 'building.about.tech-plasma',
  'tech-hyperspace': 'building.about.tech-hyperspace',
  'tech-network': 'building.about.tech-network',
  'tech-astrophysics': 'building.about.tech-astrophysics',
} as const;

interface DetailsProps {
  t: I18n;
  planet: PhlameEntity;
  type: PhelopmentIdentifier;
}

const rowsAhead = 5;

const quiet =
  'inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded px-3 hover:bg-hover aria-disabled:opacity-60';

function nameOfRate(t: I18n, type: ResourceIdentifier, rate: number) {
  if (type !== EnergyTypes.Electricity) {
    return t(rate < 0 ? 'building.consumption' : 'building.production', nameOfResource(t, type));
  }
  return t(rate < 0 ? 'building.energy.demand' : 'building.energy.supply');
}

/** what the mines of every planet give more with each level */
const Boosts = ({ t, type }: DetailsProps) => {
  const share = new Intl.NumberFormat(t('number.locale'), {
    style: 'percent',
    maximumFractionDigits: 2,
  });
  const boosts = boostsOf(type).map(
    ([resource, more]) => `${nameOfResource(t, resource)} +${share.format(more)}`,
  );
  if (boosts.length === 0) return null;
  return <p class="building-boosts mb-2">{t('research.boosts', boosts.join(', '))}</p>;
};

/** how the building scales: what the next levels take, and what they give and use in a tick */
const Scaling = ({ t, planet, type }: DetailsProps) => {
  const [built, ...ahead] = scaling(planet, type, rowsAhead);
  const costs = ahead[0]?.cost?.asArray.map((resource) => resource.type) ?? [];
  const yields = (ahead[0] ?? built).rates;
  const speedsUp = speedOf(type, 0)?.of;
  const head = 'whitespace-nowrap pb-1 pl-1.5 text-right font-normal max-narrow:pl-1';
  const cell = 'whitespace-nowrap py-1 pl-1.5 text-right font-mono max-narrow:pl-1';
  return (
    <div class="overflow-x-auto">
      <table class="building-scaling w-full text-sm tabular-nums">
        <thead>
          <tr class="text-muted">
            <th scope="col" class="pb-1 text-left font-normal">
              {t('building.level')}
            </th>
            {costs.map((resource) => (
              <th scope="col" class={head}>
                <ResourceIcon type={resource} className="inline size-4" />
                <span class="sr-only">{t('building.cost', nameOfResource(t, resource))}</span>
              </th>
            ))}
            {ahead.length > 0 && (
              <th scope="col" class={head}>
                <ClockIcon className="inline size-4" />
                <span class="sr-only">
                  {t(isTechnology(type) ? 'research.time' : 'building.time')}
                </span>
              </th>
            )}
            {yields.map(([resource, rate]) => (
              <th scope="col" class={head}>
                <ResourceIcon type={resource} className="inline size-4" />
                {resource !== EnergyTypes.Electricity && (
                  <span aria-hidden="true" class="max-narrow:hidden">
                    {t('building.per.tick')}
                  </span>
                )}
                <span class="sr-only">{nameOfRate(t, resource, rate)}</span>
              </th>
            ))}
            {speedsUp && (
              <th scope="col" class={head}>
                {t(speedsUp === 'research' ? 'research.speed' : 'building.speed')}
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {[built, ...ahead].map(({ level, cost, duration: build, rates }, index) => (
            <tr
              class={`${['text-muted', 'font-semibold text-action'][index] ?? ''} border-t border-rule`}
            >
              <th scope="row" class="py-1 text-left font-normal">
                {level}
              </th>
              {costs.map((resource) => (
                <td class={cell}>{cost && written(t, cost.getByType(resource)?.amount ?? 0)}</td>
              ))}
              {ahead.length > 0 && (
                <td class={cell}>{build !== undefined && duration(inSeconds(build))}</td>
              )}
              {yields.map(([resource]) => (
                <td class={cell}>{written(t, new Map(rates).get(resource) ?? 0)}</td>
              ))}
              {speedsUp && <td class={cell}>×{speedOf(type, level)?.times}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

/** how much of its yield it gives, and of its consumption it takes: what the player sets */
const Output = ({ t, planet, type }: DetailsProps) => {
  if (!planet.isRegulable(type)) return null;
  const speed = planet.speedOf(type)!;
  return (
    <>
      <label class="building-output mt-3 flex items-center justify-between gap-3">
        {t('building.output')}
        <select
          data-type={type}
          data-planet={planet.id}
          class="min-h-11 rounded border border-edge bg-panel px-2 font-mono text-base text-ink hover:bg-hover"
        >
          {SPEEDS.map((percent) => (
            <option value={`${percent}`} selected={percent === speed}>
              {t('percent', percent)}
            </option>
          ))}
        </select>
      </label>
      {speed === 0 && <p class="building-stopped mt-1 text-short">{t('building.stopped')}</p>}
    </>
  );
};

/** what keeps an order from starting at once, and the mines from their full yield */
const Shortages = ({ t, planet, type }: DetailsProps) => {
  const next = nextLevel(planet, type);
  const refused = isInterruption(planet, type);
  const share = energyShare(planet);
  const taken = scaling(planet, type, 0)[0]
    .rates.filter(([, rate]) => rate < 0)
    .map(([resource]) => resource);
  const usesEnergy = taken.includes(EnergyTypes.Electricity);
  const fuels = taken.filter((resource) => resource !== EnergyTypes.Electricity);
  const running = planet.speedOf(type) !== 0;
  const shrinking = planet.productionTable.filter(
    ([resource, rate]) => running && rate < 0 && fuels.some((fuel) => fuel === resource),
  );
  const amounts = (next?.missing ?? []).map(({ type, amount }) =>
    t('building.short.amount', written(t, amount), nameOfResource(t, type)),
  );
  return (
    <>
      {share < 1 && usesEnergy && (
        <p class="building-energy-short mt-2 text-short">
          {t('building.energy.short', Math.round(share * 100))}
        </p>
      )}
      {shrinking.map(([resource, rate, amount]) => (
        <p class="building-fuel-lasts mt-2 text-short">
          {t(
            'building.fuel.lasts',
            nameOfResource(t, resource),
            duration(inSeconds(Math.floor(amount / -rate))),
          )}
        </p>
      ))}
      {refused && <p class="building-refused mt-2 text-muted">{t('research.interruption.off')}</p>}
      {!refused && next?.rests && (
        <p class="building-rests mt-2 text-muted">{t('research.rests.why')}</p>
      )}
      {next?.lacksStock && (
        <p class="building-missing mt-2 text-short">
          {amounts.length > 0 ? t('building.short', amounts.join(', ')) : t('building.short.ahead')}
          {next.startsIn === Infinity && <span class="block">{t('building.short.never')}</span>}
        </p>
      )}
    </>
  );
};

/** the way down; the one that takes the building away asks once more */
const Down = ({ t, planet, type }: DetailsProps) => {
  const ordered = orderedLevel(planet, type);
  if (ordered === 0 || isTechnology(type)) return null;
  const interrupts = isInterruption(planet, type);
  const refused = isQueueFull(planet, type)
    ? t('building.queue.full.short')
    : interrupts && t('building.after.research');
  const order = { 'data-type': type, 'data-direction': 'down', 'data-planet': planet.id };
  const { cost, duration: build } = downgrade(planet, type);
  const word = t(ordered === 1 ? 'building.action.destroy' : 'building.action.downgrade');
  const label = refused ? `${refused}: ${word}` : undefined;
  const text = <span class="sr-only @min-[45rem]:not-sr-only">{word}</span>;
  const question = `destroy-${planet.id}-${type}`;
  return (
    <div class="mt-2 flex flex-wrap items-center justify-end gap-x-3 text-muted">
      <p class="building-down-cost flex flex-wrap gap-x-3 font-mono">
        <Cost t={t} cost={cost} className="flex flex-wrap gap-x-3" />
        <span class="inline-flex items-center gap-1">
          <ClockIcon className="size-4 shrink-0" />
          <span class="sr-only">{t('building.time')}</span> {duration(inSeconds(build))}
        </span>
      </p>
      {ordered > 1 ? (
        <button
          key="downgrade"
          type="button"
          {...order}
          data-vanishes={ordered === 2 ? '' : undefined}
          aria-disabled={`${!!refused}`}
          aria-label={label}
          class={`${quiet} phlame-grade-btn`}
        >
          <LevelDownIcon className="size-5 shrink-0" />
          {text}
        </button>
      ) : (
        <>
          <button
            key="destroy"
            type="button"
            aria-disabled={`${!!refused}`}
            aria-label={label}
            aria-expanded="false"
            aria-controls={question}
            class={`${quiet} building-ask`}
          >
            <DestroyIcon className="size-5 shrink-0" />
            {text}
          </button>
          <div
            key="question"
            id={question}
            role="group"
            aria-labelledby={`${question}-text`}
            class="building-question mt-2 hidden w-full gap-3 rounded bg-paid p-3 text-ink ring-1 ring-inset ring-accent"
          >
            <p id={`${question}-text`}>{t('building.destroy.ask', nameOfBuilding(t, type))}</p>
            <div class="flex flex-wrap justify-between gap-3">
              <button
                type="button"
                {...order}
                data-vanishes=""
                aria-disabled={`${!!refused}`}
                class={`${quiet} phlame-grade-btn text-action ring-1 ring-inset ring-edge`}
              >
                <DestroyIcon className="size-5 shrink-0" />
                {t('building.destroy.confirm')}
              </button>
              <button
                type="button"
                class={`${quiet} building-keep text-action ring-1 ring-inset ring-edge`}
              >
                {t('building.destroy.keep')}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

/** what folds out below the scene of a card */
export const BuildingFold = (props: DetailsProps) => {
  const { t, planet, type } = props;
  return (
    <div
      id={foldId(planet, type)}
      class="building-fold border-t border-rule bg-panel p-3 text-sm text-ink max-narrow:p-2"
    >
      {type in about && (
        <p class="building-about mb-2 text-muted">{t(about[type as keyof typeof about])}</p>
      )}
      <Boosts {...props} />
      <Scaling {...props} />
      <Output {...props} />
      <Shortages {...props} />
      <Down {...props} />
    </div>
  );
};

export const nameButtonOf = (card: Element) => card.querySelector<HTMLElement>('h3 button')!;

/** the clicks in a fold that change only what it shows and no order */
export function clickedInFold(target: Element) {
  const card = target.closest('.cards > li');
  const ask = card?.querySelector('.building-ask');
  const asks = (asked: boolean) => ask?.setAttribute('aria-expanded', `${asked}`);
  if (!card) return;
  if (target.closest('.building-ask')) {
    asks(true);
    card.querySelector<HTMLElement>('.building-keep')!.focus();
  } else if (target.closest('.building-keep')) {
    asks(false);
    card.querySelector<HTMLElement>('.building-ask')!.focus();
  } else if (target.closest('[data-vanishes]')) {
    // this button goes with the order, so the focus moves on first
    asks(false);
    nameButtonOf(card).focus();
  }
}
