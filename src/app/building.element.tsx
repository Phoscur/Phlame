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
import { ClockIcon, HourglassIcon, PlusIcon, ResourceIcon } from './icons.svg';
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

interface RowProps {
  t: I18n;
  planet: PhlameEntity;
  type: PhelopmentIdentifier;
  level: number;
}

const Price = ({ t, planet, type }: RowProps) => {
  const { cost, duration: build, wait } = nextLevel(planet, type);
  return (
    <div class="font-mono text-sm tabular-nums">
      <p class="building-cost flex flex-wrap gap-x-3">
        {cost.asArray.map((resource) => (
          <span class="inline-flex items-center gap-1">
            <ResourceIcon type={resource.type} className="size-4 shrink-0" />
            <span class="sr-only">{nameOfResource(t, resource.type)}</span>{' '}
            {written(t, resource.amount)}
          </span>
        ))}
      </p>
      <p class="mt-1 flex flex-wrap gap-x-3 text-muted">
        <span class="building-time inline-flex items-center gap-1">
          <ClockIcon className="size-4 shrink-0" />
          <span class="sr-only">{t('building.time')}</span> {duration(build * secondsPerTick)}
        </span>
        {wait > 0 && (
          <span class="building-wait inline-flex items-center gap-1 text-short">
            <HourglassIcon className="size-4 shrink-0" />
            <span class="sr-only">{t('building.wait')}</span>{' '}
            {wait === Infinity ? t('building.wait.never') : duration(wait * secondsPerTick)}
          </span>
        )}
      </p>
    </div>
  );
};

const Commands = ({ t, planet, type }: RowProps) => {
  const ordered = orderedLevel(planet, type);
  const name = nameOfBuilding(t, type);
  const full = planet.upcoming.length >= planet.queueSlots;
  const down = t(ordered === 1 ? 'building.action.destroy' : 'building.action.downgrade');
  return (
    <div class="grid min-w-24 text-sm">
      <button
        type="button"
        data-type={type}
        data-direction="up"
        data-planet={planet.id}
        disabled={full}
        aria-label={t(
          ordered === 0 ? 'building.build.to' : 'building.upgrade.to',
          name,
          ordered + 1,
        )}
        class={`${full ? 'text-muted ring-rule' : 'text-action ring-edge hover:bg-hover'} phlame-grade-btn inline-flex min-h-11 items-center justify-center gap-1 whitespace-nowrap rounded px-3 font-semibold ring-1 ring-inset`}
      >
        <PlusIcon className="size-4 shrink-0" />
        {t('building.level.short')} {ordered + 1}
      </button>
      {ordered > 0 && (
        <button
          type="button"
          data-type={type}
          data-direction="down"
          data-planet={planet.id}
          disabled={full}
          aria-label={`${down}: ${name}`}
          class="phlame-grade-btn min-h-11 rounded px-2 text-muted hover:bg-hover hover:underline"
        >
          {down}
        </button>
      )}
    </div>
  );
};

export function BuildingRow(props: RowProps) {
  const { t, planet, type, level } = props;
  const state = buildingState(planet, type);
  const goesDown = buildingOrders(planet).some(
    (order) => order.type === type && order.grade === 'down' && hasStarted(planet, order.id),
  );
  const ordered = orderedLevel(planet, type);
  return (
    <li class="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 border-b border-rule py-2 lg:grid-cols-[auto_minmax(0,1fr)_minmax(0,1fr)_auto] lg:gap-x-5">
      <span class="row-span-2 block w-26 self-start lg:row-span-1 lg:w-36">
        {isDrawn(type) && (
          <BuildingPicture
            t={t}
            type={type}
            level={level}
            state={state}
            downTo={goesDown ? level - 1 : undefined}
          />
        )}
      </span>
      <div class="col-span-2 lg:col-span-1">
        <h3 class="building-name text-base font-semibold lg:text-lg">{nameOfBuilding(t, type)}</h3>{' '}
        <p class="building-level font-mono text-sm text-muted">
          {t('building.level')} {level}
          {ordered !== level && ` → ${ordered}`}
        </p>
      </div>
      <Price {...props} />
      <Commands {...props} />
    </li>
  );
}
