import {
  drawBuilding,
  highestDrawnLevel,
  isDrawn,
  type BuildingState,
  type DrawnBuilding,
} from './building.drawings';
import type { PhlameEntity } from './engine';
import {
  gradeOrders,
  homeOf,
  levelOf,
  type NextLevel,
  nextLevel,
  orderedLevel,
  unmetFor,
} from './engine/next-level';
import { isTechnology, type PhelopmentIdentifier } from './engine/phelopments';
import { ResourceTypes } from './engine/resources';
import type { I18n } from './i18n';
import { ClockIcon, HourglassIcon, LevelUpIcon, LockIcon, ResourceIcon } from './icons.svg';
import { isFull, nameOfResource, written } from './resources.element';
import { interruptions } from './page-setting';
import { TechnologyPicture } from './technology.element';

const names = {
  'mine-metallic': 'building.mine-metallic',
  'mine-crystalline': 'building.mine-crystalline',
  'mine-liquid': 'building.mine-liquid',
  'power-solar': 'building.power-solar',
  'power-fusion': 'building.power-fusion',
  lab: 'building.lab',
  robotics: 'building.robotics',
  nanites: 'building.nanites',
  'tech-energy': 'building.tech-energy',
  'tech-computer': 'building.tech-computer',
  'tech-laser': 'building.tech-laser',
  'tech-ion': 'building.tech-ion',
  'tech-shielding': 'building.tech-shielding',
  'tech-plasma': 'building.tech-plasma',
  'tech-hyperspace': 'building.tech-hyperspace',
  'tech-network': 'building.tech-network',
  'tech-astrophysics': 'building.tech-astrophysics',
} as const;

/** for a list of technologies, where the word itself says nothing */
const shortNames = {
  'tech-energy': 'research.short.tech-energy',
  'tech-computer': 'research.short.tech-computer',
  'tech-laser': 'research.short.tech-laser',
  'tech-ion': 'research.short.tech-ion',
  'tech-shielding': 'research.short.tech-shielding',
  'tech-plasma': 'research.short.tech-plasma',
  'tech-hyperspace': 'research.short.tech-hyperspace',
  'tech-network': 'research.short.tech-network',
  'tech-astrophysics': 'research.short.tech-astrophysics',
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
  const orders = gradeOrders(planet).filter((order) => order.type === type);
  if (orders.some(({ id }) => hasStarted(planet, id))) return 'building';
  if (!building?.level) return orders.length > 0 ? 'planned' : 'unbuilt';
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
  const word = t(`building.state.${state}`);
  const isLand = state === 'unbuilt' || state === 'planned';
  const title = isLand ? `${name}, ${word}` : t('building.picture', name, level, word);
  const shownLevel = Math.min(downTo ?? level, highestDrawnLevel(type));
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
  const runs = gradeOrders(planet).some(
    (order) => order.type === type && order.grade === 'down' && hasStarted(planet, order.id),
  );
  return runs ? levelOf(planet, type) - 1 : undefined;
}

type Price = NextLevel['cost'];

export const Cost = ({ t, cost, className }: { t: I18n; cost: Price; className: string }) => (
  <span class={className}>
    {cost.asArray.map((resource) => (
      <span class="inline-flex items-center justify-between gap-1">
        <ResourceIcon type={resource.type} className="size-4 shrink-0" />
        <span class="sr-only">{nameOfResource(t, resource.type)}</span>{' '}
        {written(t, resource.amount)}
      </span>
    ))}
  </span>
);

/** a button stays focusable then, so it says `aria-disabled` and the click is ignored */
export function isQueueFull(planet: PhlameEntity, type: PhelopmentIdentifier) {
  const { upcoming, queueSlots } = homeOf(planet, type);
  return upcoming.length >= queueSlots;
}

/** a laboratory and a research would get in each other's way, which the player has not allowed */
export const isInterruption = (planet: PhlameEntity, type: PhelopmentIdentifier) =>
  !interruptions.isOn() && planet.wouldInterrupt(type);

/** why no order can be given now, in a word; undefined when one can */
export function refusal(t: I18n, planet: PhlameEntity, type: PhelopmentIdentifier) {
  if (unmetFor(planet, type).length > 0) return t('building.locked');
  if (isQueueFull(planet, type))
    return t(isTechnology(type) ? 'research.busy' : 'building.queue.full.short');
  if (!isInterruption(planet, type)) return undefined;
  return t(isTechnology(type) ? 'research.after.lab' : 'building.after.research');
}

function wordForOrder(type: PhelopmentIdentifier, ordered: number) {
  if (isTechnology(type)) return 'research.to';
  return ordered === 0 ? 'building.build.to' : 'building.upgrade.to';
}

interface RowProps {
  t: I18n;
  planet: PhlameEntity;
  type: PhelopmentIdentifier;
  level: number;
}

interface NextProps extends RowProps {
  next: NextLevel;
}

const NextPrice = ({ t, type, next: { cost, duration: build } }: NextProps) => {
  return (
    <p class="building-price outlined absolute right-2.5 top-2 flex flex-col font-mono text-sm leading-[1.125rem] font-semibold tabular-nums">
      <Cost t={t} cost={cost} className="building-cost flex flex-col" />
      <span class="building-time inline-flex items-center justify-between gap-1">
        <ClockIcon className="size-4 shrink-0" />
        <span class="sr-only">
          {t(isTechnology(type) ? 'research.time' : 'building.time')}
        </span>{' '}
        {duration(inSeconds(build))}
      </span>
    </p>
  );
};

const NextLevelButton = ({ t, planet, type, next }: NextProps) => {
  const ordered = orderedLevel(planet, type);
  const refused = refusal(t, planet, type);
  const isLocked = unmetFor(planet, type).length > 0;
  const { duration: build, startsIn, lacksStock } = next;
  const never = startsIn === Infinity;
  const done = never ? t('building.wait.never') : duration(inSeconds(startsIn + build));
  const until = never ? done : `${t('building.done')} ${done}`;
  const order = t(wordForOrder(type, ordered), nameOfBuilding(t, type), ordered + 1);
  const Icon = isLocked ? LockIcon : LevelUpIcon;
  return (
    <button
      type="button"
      data-type={type}
      data-direction="up"
      data-planet={planet.id}
      aria-disabled={refused ? 'true' : 'false'}
      aria-label={refused ? `${refused}: ${order}` : order}
      aria-description={
        isLocked ? undefined : lacksStock ? `${t('building.queue.short')}. ${until}` : until
      }
      class={`${refused ? 'text-muted ring-rule' : 'text-action ring-edge hover:bg-hover'} phlame-grade-btn flex min-h-11 w-[7.75rem] shrink-0 items-center gap-1.5 whitespace-nowrap rounded bg-panel px-1.5 text-left ring-1 ring-inset`}
    >
      <Icon className="size-6 shrink-0" />
      <span class="grid">
        <span class="font-semibold leading-5">
          {t('building.level')} {ordered + 1}
        </span>
        <span
          class={`${lacksStock && !refused ? 'text-short' : 'text-muted'} building-done inline-flex items-center gap-1 text-sm leading-[1.125rem]`}
        >
          {refused}
          {!refused && never && done}
          {!refused && !never && (
            <>
              <HourglassIcon className="size-4 shrink-0" />
              <span class="font-mono">{done}</span>
            </>
          )}
        </span>
      </span>
    </button>
  );
};

/** what has to stand first */
const Needs = ({ t, planet, type }: Omit<RowProps, 'level'>) => {
  const unmet = unmetFor(planet, type);
  if (unmet.length === 0) return null;
  const nameOf = (needed: string) =>
    isTechnology(type) && needed in shortNames
      ? t(shortNames[needed as keyof typeof shortNames])
      : nameOfBuilding(t, needed);
  const list = unmet.map(({ type, level }) => `${nameOf(`${type}`)} ${level}`);
  return (
    <p class="building-needs outlined flex flex-wrap gap-x-2 text-sm leading-5 text-short">
      <span class="sr-only">{t('building.needs')}</span>
      {list.map((need) => (
        <span class="whitespace-nowrap">{need}</span>
      ))}
    </p>
  );
};

/** seconds by which its movements are ahead, so that no two cards on a page move in step */
const beatOf = (text: string) =>
  [...text].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 997, 7) / 10;

interface CardProps extends RowProps {
  /** what is folded out below the scene */
  fold?: unknown;
  /** not in sight yet, unless the player wants to see it all */
  far?: boolean;
}

export const foldId = (planet: PhlameEntity, type: PhelopmentIdentifier) =>
  `fold-${planet.id}-${type}`;

export function BuildingCard({ fold, far, ...props }: CardProps) {
  const { t, planet, type, level } = props;
  const ordered = orderedLevel(planet, type);
  const next = nextLevel(planet, type);
  const speed = planet.isRegulable(type) ? planet.speedOf(type)! : 100;
  const height = isTechnology(type) ? 'technology-scene min-h-36' : 'min-h-[12.25rem]';
  return (
    <li
      data-far={far ? '' : undefined}
      class="overflow-hidden rounded-lg bg-panel"
      style={`--beat:${beatOf(planet.id + type)}`}
    >
      <div
        class={`${height} building-scene relative isolate flex flex-col justify-end overflow-hidden`}
      >
        <span data-type={type} class="building-open absolute inset-0 -z-10 cursor-pointer">
          {isDrawn(type) && (
            <BuildingPicture
              t={t}
              type={type}
              level={level}
              state={buildingState(planet, type)}
              downTo={downTo(planet, type)}
            />
          )}
          {isTechnology(type) && (
            <TechnologyPicture type={type} level={level} researching={ordered > level} />
          )}
        </span>
        <div class="flex items-end justify-between gap-2 p-2">
          <div class="min-w-0">
            <Needs t={t} planet={planet} type={type} />
            <h3 class="building-name outlined font-display text-lg leading-6 max-narrow:text-sm">
              <button
                type="button"
                data-type={type}
                aria-expanded={fold ? 'true' : 'false'}
                aria-controls={fold ? foldId(planet, type) : undefined}
                class="building-open max-w-full rounded text-left hover:underline"
              >
                {nameOfBuilding(t, type)}
              </button>
            </h3>
          </div>{' '}
          <p class="building-level outlined absolute left-2 top-2 font-display text-2xl leading-7">
            <span class="sr-only">{t('building.level')} </span>
            {level}
            {ordered !== level && ` → ${ordered}`}
            {speed < 100 && (
              <span class="building-speed block font-mono text-sm leading-5 font-semibold text-short">
                <span class="sr-only">{t('building.output')} </span>
                {t('percent', speed)}
              </span>
            )}
          </p>
          {next && <NextPrice {...props} next={next} />}
          {next ? (
            <NextLevelButton {...props} next={next} />
          ) : (
            <p class="building-complete outlined flex min-h-11 shrink-0 items-end whitespace-nowrap font-semibold leading-6">
              {t(isTechnology(type) ? 'research.complete' : 'building.complete')}
            </p>
          )}
        </div>
      </div>
      {fold}
    </li>
  );
}
