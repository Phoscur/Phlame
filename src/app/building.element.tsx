import {
  drawBuilding,
  highestDrawnLevel,
  isDrawn,
  type BuildingState,
  type DrawnBuilding,
} from './building.drawings';
import type { PhlameEntity } from './engine';
import { buildingOrders, nextLevel, orderedLevel } from './engine/next-level';
import type { PhelopmentIdentifier } from './engine/phelopments';
import { ResourceTypes } from './engine/resources';
import type { I18n } from './i18n';
import { ChevronIcon, ClockIcon, HourglassIcon, PlusIcon, ResourceIcon } from './icons.svg';
import { isFull, nameOfResource, written } from './resources.element';

const names = {
  'mine-metallic': 'building.mine-metallic',
  'mine-crystalline': 'building.mine-crystalline',
  'mine-liquid': 'building.mine-liquid',
  'power-solar': 'building.power-solar',
  'power-fusion': 'building.power-fusion',
} as const;

export function nameOfBuilding(t: I18n, type: string) {
  const key = names[type as keyof typeof names];
  return key ? t(key) : t('building.missing');
}

const yields: Partial<Record<PhelopmentIdentifier, ResourceTypes>> = {
  'mine-metallic': ResourceTypes.Metallic,
  'mine-crystalline': ResourceTypes.Crystalline,
  'mine-liquid': ResourceTypes.Liquid,
};

/** the engine refuses to cancel a build whose cost is already paid */
export const hasStarted = (planet: PhlameEntity, actionId: string) =>
  planet.echoes.some((echo) => echo.id === `${actionId}:started`);

function yieldsNothing(planet: PhlameEntity, type: PhelopmentIdentifier) {
  const row = planet.productionTable.find(([resource]) => resource === yields[type]);
  return row !== undefined && (row[1] === 0 || isFull(row));
}

export function buildingState(planet: PhlameEntity, type: PhelopmentIdentifier): BuildingState {
  const building = planet.phelopments.find((phelopment) => phelopment.type === type);
  if (buildingOrders(planet).some((o) => o.type === type && hasStarted(planet, o.id)))
    return 'building';
  if (!building?.level) return 'idle';
  if (building.speed === 0) return 'halted';
  return yieldsNothing(planet, type) ? 'idle' : 'running';
}

/** the same picture is the same object, so that a tick leaves it, and its motion, alone */
const drawn = new Map<string, { __html: string }>();

interface PictureProps {
  t: I18n;
  type: DrawnBuilding;
  level: number;
  state: BuildingState;
  /** the level that stands once the work is done, when it is a lower one */
  downTo?: number;
}

export function BuildingPicture({ t, type, level, state, downTo }: PictureProps) {
  const name = nameOfBuilding(t, type);
  const word = level === 0 && state === 'idle' ? 'building.state.site' : `building.state.${state}`;
  const title = t('building.picture', name, level, t(word as 'building.state.site'));
  const shownLevel = Math.min(downTo ?? level, highestDrawnLevel);
  const key = [type, shownLevel, state, title].join('|');
  if (!drawn.has(key)) drawn.set(key, { __html: drawBuilding(type, shownLevel, state, title) });
  return <span class="building-picture" dangerouslySetInnerHTML={drawn.get(key)}></span>;
}

/** a time in its two largest units: "1m 40s", "2d 3h" */
export function duration(seconds: number) {
  const units = { d: 86400, h: 3600, m: 60, s: 1 };
  let rest = seconds;
  const parts = Object.entries(units).map(([unit, size]) => {
    const count = Math.floor(rest / size);
    rest -= count * size;
    return { unit, count };
  });
  const largest = parts.findIndex(({ count }) => count > 0);
  if (largest < 0) return '0s';
  return parts
    .slice(largest, largest + 2)
    .filter(({ count }) => count > 0)
    .map(({ unit, count }) => `${count}${unit}`)
    .join(' ');
}

const secondsPerTick = 10;
export const inSeconds = (ticks: number) => ticks * secondsPerTick;

/** the lower level a building is on its way to, while an order to downgrade it runs */
export function downTo(planet: PhlameEntity, type: PhelopmentIdentifier) {
  const runs = buildingOrders(planet).some(
    (order) => order.type === type && order.grade === 'down' && hasStarted(planet, order.id),
  );
  const level = planet.phelopments.find((phelopment) => phelopment.type === type)?.level ?? 0;
  return runs ? level - 1 : undefined;
}

type Price = ReturnType<typeof nextLevel>['cost'];

export const Cost = ({ t, cost }: { t: I18n; cost: Price }) => (
  <span class="flex flex-wrap gap-x-3">
    {cost.asArray.map((resource) => (
      <span class="inline-flex items-center gap-1">
        <ResourceIcon type={resource.type} className="size-4 shrink-0" />
        <span class="sr-only">{nameOfResource(t, resource.type)}</span>{' '}
        {written(t, resource.amount)}
      </span>
    ))}
  </span>
);

/** a button stays focusable then, so it says `aria-disabled` and the click is ignored */
export const isQueueFull = (planet: PhlameEntity) => planet.upcoming.length >= planet.queueSlots;

interface RowProps {
  t: I18n;
  planet: PhlameEntity;
  type: PhelopmentIdentifier;
  level: number;
}

const NextPrice = ({ t, planet, type }: RowProps) => {
  const { cost, duration: build, startsIn, lacksStock } = nextLevel(planet, type);
  return (
    <div class="font-mono text-sm tabular-nums">
      <p class="building-cost">
        <Cost t={t} cost={cost} />
      </p>
      <p class="mt-1 flex flex-wrap gap-x-3 text-muted">
        <span class="building-time inline-flex items-center gap-1">
          <ClockIcon className="size-4 shrink-0" />
          <span class="sr-only">{t('building.time')}</span> {duration(inSeconds(build))}
        </span>
        {startsIn > 0 && (
          <span
            class={`${lacksStock ? 'text-short' : ''} building-wait inline-flex items-center gap-1`}
          >
            {lacksStock ? (
              <HourglassIcon className="size-4 shrink-0" />
            ) : (
              <ChevronIcon className="size-4 shrink-0" />
            )}
            <span class="sr-only">{t('building.wait')}</span>{' '}
            {startsIn === Infinity ? t('building.wait.never') : duration(inSeconds(startsIn))}
          </span>
        )}
      </p>
    </div>
  );
};

const NextLevelButton = ({ t, planet, type }: RowProps) => {
  const ordered = orderedLevel(planet, type);
  const full = isQueueFull(planet);
  const order = t(
    ordered === 0 ? 'building.build.to' : 'building.upgrade.to',
    nameOfBuilding(t, type),
    ordered + 1,
  );
  return (
    <button
      type="button"
      data-type={type}
      data-direction="up"
      data-planet={planet.id}
      aria-disabled={full ? 'true' : 'false'}
      aria-label={full ? `${t('building.queue.full.short')}: ${order}` : order}
      class={`${full ? 'text-muted ring-rule' : 'text-action ring-edge hover:bg-hover'} phlame-grade-btn inline-flex min-h-11 min-w-24 items-center justify-center gap-1 whitespace-nowrap rounded px-3 text-sm font-semibold ring-1 ring-inset`}
    >
      {full ? (
        t('building.queue.full.short')
      ) : (
        <>
          <PlusIcon className="size-4 shrink-0" />
          {t('building.level.short')} {ordered + 1}
        </>
      )}
    </button>
  );
};

export function BuildingRow(props: RowProps) {
  const { t, planet, type, level } = props;
  const ordered = orderedLevel(planet, type);
  return (
    <li class="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 border-b border-rule py-2 @xl:grid-cols-[auto_minmax(0,1fr)_minmax(0,1fr)_auto] @xl:gap-x-5">
      <span
        data-type={type}
        class="building-open row-span-2 block w-26 cursor-pointer self-start @xl:row-span-1 @xl:w-36"
      >
        {isDrawn(type) && (
          <BuildingPicture
            t={t}
            type={type}
            level={level}
            state={buildingState(planet, type)}
            downTo={downTo(planet, type)}
          />
        )}
      </span>
      <div class="col-span-2 @xl:col-span-1">
        <h3 class="building-name text-base font-semibold @xl:text-lg">
          <button
            type="button"
            data-type={type}
            aria-haspopup="dialog"
            class="building-open max-w-full rounded text-left hover:underline"
          >
            {nameOfBuilding(t, type)}
          </button>
        </h3>{' '}
        <p class="building-level font-mono text-sm text-muted">
          {t('building.level')} {level}
          {ordered !== level && ` → ${ordered}`}
        </p>
      </div>
      <NextPrice {...props} />
      <NextLevelButton {...props} />
    </li>
  );
}
