import { Cost, duration, inSeconds } from './building.element';
import type { EmpireEntity, PhlameEntity } from './engine';
import type { I18n } from './i18n';
import { HourglassIcon } from './icons.svg';

export interface ColonizeDetail {
  /** the planet that pays */
  planetId: string;
}

interface OfferProps {
  t: I18n;
  planet: PhlameEntity;
  cost: NonNullable<EmpireEntity['colonyCost']>;
}

/** shows on every planet as long as the empire has room for another one (ADR 0034) */
export const ColonyOffer = ({ t, planet, cost }: OfferProps) => {
  const canPay = planet.canPay(cost);
  const wait = planet.ticksUntilItCanPay(cost);
  return (
    <section class="colony-offer mt-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 rounded-lg bg-panel p-3 @4xl:px-8">
      <div>
        <h2 class="font-display text-lg leading-6">{t('colony.room')}</h2>
        <Cost
          t={t}
          cost={cost}
          className="mt-1 flex flex-wrap gap-x-4 font-mono text-sm font-semibold tabular-nums"
        />
      </div>
      <button
        type="button"
        data-planet={planet.id}
        aria-disabled={canPay ? 'false' : 'true'}
        class={`${canPay ? 'text-action ring-edge hover:bg-hover' : 'text-muted ring-rule'} colony-found flex min-h-11 items-center gap-2 rounded px-4 font-semibold ring-1 ring-inset`}
      >
        {t('colony.found')}
        {!canPay && (
          <span class="inline-flex items-center gap-1 text-sm font-normal text-short">
            {wait === Infinity ? (
              t('building.wait.never')
            ) : (
              <>
                <HourglassIcon className="size-4 shrink-0" />
                <span class="font-mono">{duration(inSeconds(wait))}</span>
              </>
            )}
          </span>
        )}
      </button>
    </section>
  );
};
