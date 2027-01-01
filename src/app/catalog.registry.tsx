import type { Child } from 'hono/jsx';
import {
  ActionTypes,
  Economy,
  Empire,
  type Grade,
  Phlame,
  Phormula,
  ResourceCollection,
  Stock,
} from '@phlame/engine';
import { App } from './app.element';
import {
  buildingStates,
  drawnBuildings,
  highestDrawnLevel,
  siteStates,
  type BuildingState,
  type DrawnBuilding,
} from './building.drawings';
import { BuildingFold } from './building.details';
import { BuildingCard, BuildingPicture } from './building.element';
import { colourTokens } from './colours';
import { useTranslations } from './i18n';
import {
  CheckIcon,
  ChevronIcon,
  ClockIcon,
  CrossIcon,
  DestroyIcon,
  FullStoreIcon,
  HourglassIcon,
  LevelDownIcon,
  LevelUpIcon,
  PencilIcon,
  ResourceIcon,
  SwitchIcon,
} from './icons.svg';
import { Menu } from './menu.element';
import { MigrationReport } from './migration.modal.element';
import { planetToJSX } from './planet.element';
import { planetPictures } from './planet.pictures';
import { Visitor } from './planet.visitors';
import { queueToJSX } from './queue.element';
import { stockToJSX } from './resources.element';
import { TechnologyPicture } from './technology.element';
import storedBeforeTheOriginalNumbers from './engine/fixtures/before-the-original-numbers.json?raw';
import { atOriginalPace } from './engine/fixtures/original-pace';
import { empireWith, type Levels } from './engine/fixtures/rich-empire';
import { levelOf } from './engine/next-level';
import { emptyEmpire, sandboxUniverse, universe } from './engine/universe';
import {
  defaultTechnologies,
  phelopments,
  requirements,
  type PhelopmentIdentifier,
} from './engine/phelopments';
import {
  CrystallineResource,
  EnergyTypes,
  LiquidResource,
  MetallicResource,
  ResourceTypes,
  type ResourceIdentifier,
} from './engine/resources';
import { ColonyOffer } from './colony';
import type { EmpireEntity, PhlameEntity } from './engine';
import type { PhlameSave } from '../save-store';
import styles from './styles.css?raw';

export interface CatalogState {
  name: string;
  draw: () => Child;
  /** `?page=` and this word open the state alone, as a game that runs */
  page?: string;
}

export interface CatalogEntry {
  tag?: string;
  title: string;
  states: readonly CatalogState[];
}

export const facelessElements: ReadonlySet<string> = new Set([
  'debug-ctx',
  'zeit-ctx',
  'game-ctx',
  'empire-ctx',
  'ph-ctx',
]);

export function missingFromCatalog(
  definedTags: readonly string[],
  entries: readonly CatalogEntry[] = catalog,
): string[] {
  const shown = new Set(entries.map((entry) => entry.tag));
  return definedTags.filter((tag) => !shown.has(tag) && !facelessElements.has(tag));
}

const t = useTranslations('en');
const fixtureTick = 0;
const fixtureTimeMS = Date.UTC(2026, 0, 1, 12, 0, 0);

type Amounts = readonly [metallic: number, crystalline: number, liquid: number];

const startLevels: Levels = {
  'mine-metallic': 1,
  'mine-crystalline': 1,
  'mine-liquid': 0,
  'power-solar': 1,
  'power-fusion': 0,
  lab: 0,
  robotics: 0,
  nanites: 0,
};
const levelZero: Levels = {
  'mine-metallic': 0,
  'mine-crystalline': 0,
  'mine-liquid': 0,
  'power-solar': 0,
  'power-fusion': 0,
  lab: 0,
  robotics: 0,
  nanites: 0,
};

const collected = ([metallic, crystalline, liquid]: Amounts) =>
  ResourceCollection.fromArray<ResourceIdentifier>([
    new MetallicResource(metallic),
    new CrystallineResource(crystalline),
    new LiquidResource(liquid),
  ]);

const withQueueSlots = (slots: number) =>
  atOriginalPace.with({ queueSlots: Phormula.constant(slots) });

function planetFixture(
  id: string,
  amounts: Amounts,
  levels: Levels,
  limits?: Amounts,
  rules = atOriginalPace,
) {
  const stock = new Stock<ResourceIdentifier>(collected(amounts), limits && collected(limits));
  const built = Object.entries(levels).map(([type, level]) =>
    phelopments[type as PhelopmentIdentifier](level),
  );
  const economy = new Economy<ResourceIdentifier, PhelopmentIdentifier>(id, stock, built, rules);
  return new Phlame<ResourceIdentifier, PhelopmentIdentifier>(id, economy, [], fixtureTick);
}

function withQueue(
  planet: PhlameEntity,
  types: readonly PhelopmentIdentifier[],
  grade: Grade = 'up',
) {
  const empire = new Empire<ResourceIdentifier, PhelopmentIdentifier>('catalog', [planet]);
  types.forEach((phelopmentID) =>
    empire.enqueue(
      ActionTypes.UPDATE,
      { id: `${planet.id}-${planet.upcoming.length}`, phelopmentID, grade },
      [planet],
      fixtureTick,
    ),
  );
  return planet;
}

function oneTickLater(planet: PhlameEntity) {
  planet.update(fixtureTick + 1);
  return planet;
}

const freshEmpire = () => emptyEmpire('catalog', 'catalog-planet', fixtureTick);

const freshPlanet = () => freshEmpire().entities[0];

const planets = {
  fresh: () => freshPlanet(),
  'queue building': () =>
    oneTickLater(
      withQueue(planetFixture('catalog-building', [10000, 10000, 10000], startLevels), [
        'mine-metallic',
        'power-solar',
      ]),
    ),
  'queue waiting for resources': () =>
    withQueue(planetFixture('catalog-waiting', [0, 0, 0], levelZero), ['mine-metallic']),
  'level 0': () => planetFixture('catalog-level-0', [10000, 10000, 10000], levelZero),
  'highest level': () =>
    planetFixture('catalog-highest', [10000, 10000, 10000], {
      'mine-metallic': 40,
      'mine-crystalline': 35,
      'mine-liquid': 35,
      'power-solar': 40,
      'power-fusion': 20,
      lab: 12,
      robotics: 12,
      nanites: 8,
    }),
  'with a name': () => freshPlanet().rename('Alpha Centauri Bb'),
  'nanites in sight': () =>
    planetFixture('catalog-nanites', [10000, 10000, 10000], { ...startLevels, robotics: 8 }),
  'energy deficit': () =>
    planetFixture('catalog-deficit', [10000, 10000, 10000], {
      'mine-metallic': 4,
      'mine-crystalline': 4,
      'mine-liquid': 2,
      'power-solar': 1,
    }),
} satisfies Record<string, () => PhlameEntity>;

const tooLittleFuel = () =>
  oneTickLater(
    planetFixture('catalog-fuel', [90000, 90000, 90000], {
      'mine-metallic': 9,
      'mine-liquid': 5,
      'power-solar': 9,
      'power-fusion': 12,
    }),
  );

/** a laboratory that is extended while the empire researches */
function restingResearch() {
  const { empire, planet, order } = empireWith({ ...startLevels, lab: 3 });
  for (const type of ['tech-energy', 'lab', 'mine-metallic'] as const) {
    order(type);
    empire.update(empire.lastTick + 5);
  }
  return planet;
}

const queues = {
  'building and waiting': () =>
    oneTickLater(
      withQueue(planetFixture('catalog-queue-building', [10000, 10000, 10000], startLevels), [
        'mine-metallic',
        'power-solar',
      ]),
    ),
  full: () =>
    oneTickLater(
      withQueue(planetFixture('catalog-queue-full', [500, 200, 0], startLevels), [
        'mine-metallic',
        'power-solar',
        'mine-liquid',
        'mine-crystalline',
        'mine-metallic',
      ]),
    ),
  'no income': () =>
    withQueue(planetFixture('catalog-queue-stuck', [0, 0, 0], levelZero), [
      'mine-metallic',
      'power-solar',
    ]),
  'research rests': restingResearch,
} satisfies Record<string, () => PhlameEntity>;

const allFour = ['mine-metallic', 'power-solar', 'mine-liquid', 'mine-crystalline'] as const;

/** the queue in a narrow place */
const strips = {
  'one order': () =>
    oneTickLater(
      withQueue(planetFixture('catalog-strip-one', [10000, 10000, 10000], startLevels), [
        'mine-metallic',
      ]),
    ),
  'four orders': () =>
    oneTickLater(
      withQueue(planetFixture('catalog-strip-four', [10000, 10000, 10000], startLevels), allFour),
    ),
  'full and short of stock': () =>
    oneTickLater(
      withQueue(planetFixture('catalog-strip-full', [500, 200, 0], startLevels), [
        ...allFour,
        'mine-metallic',
      ]),
    ),
  'a downgrade waits': () =>
    oneTickLater(
      withQueue(
        withQueue(
          planetFixture('catalog-strip-down', [90000, 90000, 90000], {
            'mine-metallic': 12,
            'mine-crystalline': 9,
            'mine-liquid': 5,
            'power-solar': 14,
          }),
          ['mine-metallic', 'power-solar'],
        ),
        ['mine-crystalline'],
        'down',
      ),
    ),
  'no income': () =>
    withQueue(planetFixture('catalog-strip-stuck', [0, 0, 0], levelZero), [
      'mine-metallic',
      'power-solar',
    ]),
  'research rests': restingResearch,
  'eight slots': () =>
    oneTickLater(
      withQueue(
        planetFixture(
          'catalog-strip-eight',
          [90000, 90000, 90000],
          startLevels,
          undefined,
          withQueueSlots(8),
        ),
        [...allFour, 'mine-metallic', 'mine-crystalline'],
      ),
    ),
} satisfies Record<string, () => PhlameEntity>;

const stocks = {
  zero: () => planetFixture('catalog-zero', [0, 0, 0], startLevels),
  thousands: () => planetFixture('catalog-thousands', [12345, 4321, 2500], startLevels),
  'as wide as it gets': () => planetFixture('catalog-billions', [2e9, 1.5e9, 1e9], startLevels),
  'energy deficit': planets['energy deficit'],
  'full stores': () =>
    planetFixture('catalog-full', [5000, 2500, 5000], startLevels, [5000, 5000, 5000]),
} satisfies Record<string, () => PhlameEntity>;

const regulated = (type: PhelopmentIdentifier, speed: number) => () =>
  stocks.thousands().regulate(type, speed);

const midway: Levels = {
  lab: 7,
  'tech-energy': 8,
  'tech-computer': 4,
  'tech-laser': 10,
  'tech-ion': 5,
  'tech-shielding': 5,
  'tech-plasma': 3,
};
interface TechnologyCardsProps {
  levels: Levels;
  /** shows this one alone, folded out */
  unfolded?: PhelopmentIdentifier;
}

const TechnologyCards = ({ levels, unfolded }: TechnologyCardsProps) => {
  const { planet } = empireWith(levels);
  return (
    <div class={`@container ${unfolded ? 'w-lg' : 'w-3xl'} max-w-full`}>
      <ul class="cards grid items-start gap-3 @min-[45rem]:grid-cols-2">
        {defaultTechnologies
          .filter(({ type }) => !unfolded || type === unfolded)
          .map(({ type }) => {
            const card = { t, planet, type };
            return (
              <BuildingCard
                {...card}
                level={levelOf(planet, type)}
                fold={unfolded && <BuildingFold {...card} />}
              />
            );
          })}
      </ul>
    </div>
  );
};
const icons = {
  metal: () => <ResourceIcon type={ResourceTypes.Metallic} className="size-10" />,
  crystal: () => <ResourceIcon type={ResourceTypes.Crystalline} className="size-10" />,
  liquid: () => <ResourceIcon type={ResourceTypes.Liquid} className="size-10" />,
  energy: () => <ResourceIcon type={EnergyTypes.Electricity} className="size-10" />,
  'full store': () => <FullStoreIcon className="size-10 text-short" />,
  switch: () => (
    <span class="flex gap-4">
      <SwitchIcon className="size-10" />
      <span class="group" aria-pressed="true">
        <SwitchIcon className="size-10 text-action" />
      </span>
    </span>
  ),
  'build time': () => <ClockIcon className="size-10" />,
  'until it is done': () => <HourglassIcon className="size-10 text-short" />,
  'next level': () => <LevelUpIcon className="size-10" />,
  downgrade: () => <LevelDownIcon className="size-10" />,
  destroy: () => <DestroyIcon className="size-10" />,
  'close, cancel': () => <CrossIcon className="size-10" />,
  rename: () => <PencilIcon className="size-10" />,
  'keep what is typed': () => <CheckIcon className="size-10" />,
  'next in line': () => <ChevronIcon className="size-10" />,
};

const EmblemSpecimen = ({ type, level }: { type: PhelopmentIdentifier; level: number }) => (
  <div class="w-60 text-sm text-muted">
    <div class="technology-scene relative h-28 overflow-hidden rounded-lg">
      <TechnologyPicture type={type} level={level} researching={level === 1} />
    </div>
    {level === 1 ? '1, the next one under way' : level}
  </div>
);

function levelsToShow(type: DrawnBuilding) {
  const highest = highestDrawnLevel(type);
  return [...[1, 5, 10, 20, 30].filter((level) => level < highest), highest];
}

const Swatch = ({ mode, value }: { mode: 'night' | 'day'; value: string }) => (
  <div>
    <div class="h-10 w-24 ring-1 ring-edge" style={`background-color: ${value}`}></div>
    <span class="text-sm">
      {mode} <code>{value}</code>
    </span>
  </div>
);

const PictureSpecimen = ({
  type,
  level,
  state,
  words,
}: {
  type: DrawnBuilding;
  level: number;
  state: BuildingState;
  words: string;
}) => (
  <div class="w-[22.5rem] max-w-full text-sm text-muted" data-in-view>
    <BuildingPicture t={t} type={type} level={level} state={state} />
    {words}
  </div>
);

export function severalPlanets(): EmpireEntity {
  const running = withQueue(planetFixture('catalog-running', [10000, 10000, 10000], startLevels), [
    'mine-metallic',
    'power-solar',
    'mine-liquid',
    'mine-crystalline',
  ]);
  const resting = planetFixture('catalog-resting', [1284000, 1284000, 1284000], startLevels);
  return new Empire<ResourceIdentifier, PhelopmentIdentifier>(
    'catalog-empire',
    [running, resting, planets['energy deficit']()].map(oneTickLater),
  );
}

const severalPlanetsApp = (timeMS: number) =>
  App({
    t,
    title: 'Phlame [catalog]',
    empire: severalPlanets(),
    tick: fixtureTick + 1,
    timeMS,
    language: 'en',
    environment: 'catalog',
  });

/** a state that fills the page, with a clock that starts now */
export const pages: Readonly<Record<string, () => Child>> = {
  'several-planets': () => <app-root lang="en">{severalPlanetsApp(Date.now())}</app-root>,
};

const pageSpecimen =
  'relative block min-h-screen w-screen max-w-full overflow-hidden transform-gpu';

const gamePage = (sessionLost: boolean) => (
  <app-root lang="en" class={pageSpecimen}>
    {App({
      t,
      title: 'Phlame [catalog]',
      empire: freshEmpire(),
      tick: fixtureTick,
      timeMS: fixtureTimeMS,
      language: 'en',
      environment: 'catalog',
      sessionLost,
    })}
  </app-root>
);

const migrationReport = (to: typeof universe, isBetter = false) => {
  const from = JSON.parse(storedBeforeTheOriginalNumbers) as PhlameSave;
  const move = isBetter ? to.moveInBetterOrder(from)! : to.move(from)!;
  return (
    <div class="max-w-md rounded-lg bg-panel p-5 text-ink ring-1 ring-edge">
      <MigrationReport t={t} from={from.empire} move={move} isBetter={isBetter} />
    </div>
  );
};

export const catalog: readonly CatalogEntry[] = [
  {
    tag: 'app-root',
    title: 'Game page',
    states: [
      { name: 'fresh session', draw: () => gamePage(false) },
      { name: 'session lost', draw: () => gamePage(true) },
    ],
  },
  {
    tag: 'ph-planets',
    title: 'Several planets',
    states: [
      {
        name: 'three planets',
        page: 'several-planets',
        draw: () => (
          <app-root lang="en" class={pageSpecimen}>
            {severalPlanetsApp(fixtureTimeMS)}
          </app-root>
        ),
      },
    ],
  },
  {
    tag: 'ph-planet',
    title: 'Planet panel',
    states: Object.entries(planets).map(([name, planet]) => ({
      name,
      draw: () => (
        <ph-planet class="@container block w-screen max-w-full">
          {planetToJSX(t, planet())}
        </ph-planet>
      ),
    })),
  },
  {
    title: 'Planet pictures',
    states: planetPictures.map((picture) => ({
      name: picture,
      draw: () => (
        <div
          data-picture={picture}
          class="relative h-28 w-screen max-w-full overflow-hidden rounded-lg bg-cover bg-center @4xl:h-40"
        >
          <Visitor picture={picture} />
        </div>
      ),
    })),
  },
  {
    tag: 'ph-queue',
    title: 'Queue of orders',
    states: [
      ...Object.entries(queues).map(([name, planet]) => ({
        name,
        draw: () => (
          <div class="@container">
            <ph-queue class="block">{queueToJSX(t, planet())}</ph-queue>
          </div>
        ),
      })),
      ...Object.entries(strips).map(([name, planet]) => ({
        name: `narrow, ${name}`,
        draw: () => (
          <div class="@container w-[22.5rem] max-w-full">
            <ph-queue class="block">{queueToJSX(t, planet())}</ph-queue>
          </div>
        ),
      })),
    ],
  },
  {
    tag: 'ph-resources',
    title: 'Stock',
    states: Object.entries(stocks).map(([name, planet]) => ({
      name,
      draw: () => (
        <ph-resources class="@container block">
          {stockToJSX(t, planet().productionTable)}
        </ph-resources>
      ),
    })),
  },
  {
    title: 'Building pictures',
    states: drawnBuildings.flatMap((type) => [
      {
        name: `${type}, by level`,
        draw: () => (
          <div class="flex flex-wrap gap-3">
            {levelsToShow(type).map((level) => (
              <PictureSpecimen type={type} level={level} state="running" words={`${level}`} />
            ))}
          </div>
        ),
      },
      {
        name: `${type}, from land to site`,
        draw: () => (
          <div class="flex flex-wrap gap-3">
            {siteStates.map((state) => (
              <PictureSpecimen type={type} level={0} state={state} words={state} />
            ))}
          </div>
        ),
      },
      {
        name: `${type}, by state`,
        draw: () => (
          <div class="flex flex-wrap gap-3">
            {buildingStates.map((state) => (
              <PictureSpecimen type={type} level={19} state={state} words={state} />
            ))}
          </div>
        ),
      },
    ]),
  },
  {
    title: 'Technology emblems',
    states: defaultTechnologies.map(({ type }) => ({
      name: type,
      draw: () => (
        <div class="flex flex-wrap gap-3">
          {[0, 1, 5, requirements[type]!.highestLevel].map((level) => (
            <EmblemSpecimen type={type} level={level} />
          ))}
        </div>
      ),
    })),
  },
  {
    title: 'Technology cards',
    states: [
      { name: 'before the first', levels: { lab: 0 } },
      { name: 'midway', levels: midway },
      { name: 'raises the mines', levels: midway, unfolded: 'tech-plasma' as const },
      { name: 'links laboratories', levels: midway, unfolded: 'tech-network' as const },
    ].map(({ name, ...shown }) => ({ name, draw: () => <TechnologyCards {...shown} /> })),
  },
  {
    title: 'Unfolded building card',
    states: [
      { name: 'affordable', type: 'mine-metallic', planet: freshPlanet },
      { name: 'stock too small', type: 'mine-crystalline', planet: stocks.zero },
      { name: 'energy deficit', type: 'mine-liquid', planet: planets['energy deficit'] },
      { name: 'power plant', type: 'power-solar', planet: stocks.thousands },
      { name: 'half its output', type: 'mine-metallic', planet: regulated('mine-metallic', 50) },
      { name: 'stands still', type: 'power-solar', planet: regulated('power-solar', 0) },
      {
        name: 'burns more than comes in',
        type: 'power-fusion',
        planet: tooLittleFuel,
      },
      { name: 'highest level', type: 'mine-crystalline', planet: planets['highest level'] },
      { name: 'researches faster', type: 'lab', planet: freshPlanet },
      { name: 'builds faster', type: 'robotics', planet: freshPlanet },
    ].map(({ name, type, planet }) => ({
      name,
      draw: () => {
        const id = type as PhelopmentIdentifier;
        const card = { t, planet: planet(), type: id };
        const { level } = card.planet.phelopments.find((phelopment) => phelopment.type === id)!;
        return (
          <ul class="cards @container w-lg max-w-full">
            <BuildingCard {...card} level={level} fold={<BuildingFold {...card} />} />
          </ul>
        );
      },
    })),
  },
  {
    title: 'Colony offer',
    states: [
      { name: 'affordable', planet: stocks['as wide as it gets'] },
      { name: 'stock too small', planet: freshPlanet },
      { name: 'never affordable', planet: stocks.zero },
    ].map(({ name, planet }) => ({
      name,
      draw: () => (
        <div class="@container w-screen max-w-full">
          <ColonyOffer t={t} planet={planet()} cost={universe.settlers!.cost} />
        </div>
      ),
    })),
  },
  {
    title: 'Icons',
    states: Object.entries(icons).map(([name, icon]) => ({ name, draw: icon })),
  },
  {
    title: 'Colour tokens',
    states: colourTokens(styles).map(({ name, night, day }) => ({
      name,
      draw: () => (
        <div class="flex gap-4">
          <Swatch mode="night" value={night} />
          <Swatch mode="day" value={day} />
        </div>
      ),
    })),
  },
  {
    tag: 'app-modal',
    title: 'Modal',
    states: [
      {
        name: 'closed',
        draw: () => <app-modal text={t('app.logout')} description={t('app.logout.description')} />,
      },
      {
        name: 'open',
        draw: () => (
          <div class="relative h-64 w-96 overflow-hidden transform-gpu">
            <app-modal text={t('app.logout')} description={t('app.logout.description')} open />
          </div>
        ),
      },
    ],
  },
  {
    tag: 'app-menu',
    title: 'Side menu',
    states: [
      {
        name: 'closed, or open once the button is pressed',
        draw: () => (
          <div class="relative h-screen w-96 max-w-full overflow-hidden transform-gpu">
            <app-menu>{Menu({ t, language: 'en', offersSandbox: true })}</app-menu>
          </div>
        ),
      },
    ],
  },
  {
    tag: 'app-i18n-select',
    title: 'Language and appearance',
    states: [
      { name: 'English', draw: () => <app-i18n-select class="block w-52" language="en" /> },
      { name: 'Deutsch', draw: () => <app-i18n-select class="block w-52" language="de" /> },
    ],
  },
  {
    tag: 'app-session',
    title: 'Session entries',
    states: [{ name: 'served', draw: () => <app-session class="block w-52" /> }],
  },
  {
    tag: 'app-migration-modal',
    title: 'Migration modal',
    states: [
      { name: 'to the present rules', draw: () => migrationReport(universe) },
      { name: 'in a better order', draw: () => migrationReport(universe, true) },
      { name: 'where nothing is done later', draw: () => migrationReport(sandboxUniverse) },
    ],
  },
  {
    tag: 'app-clock',
    title: 'Clock',
    states: [{ name: 'now', draw: () => <app-clock /> }],
  },
  {
    tag: 'app-percent',
    title: 'Percent',
    states: [
      { name: 'empty', draw: () => <app-percent value="0" /> },
      { name: 'half', draw: () => <app-percent value="0.5" /> },
      { name: 'almost full', draw: () => <app-percent value="0.99" /> },
    ],
  },
  {
    tag: 'ph-tick',
    title: 'Tick',
    states: [{ name: 'stopped', draw: () => <ph-tick /> }],
  },
  {
    tag: 'ph-tick-light',
    title: 'Light of the tick',
    states: [
      { name: 'one tick, once', draw: () => <ph-tick-light class="tick-light w-96 max-w-full" /> },
    ],
  },
  {
    tag: 'ph-tick-slider',
    title: 'Tick slider',
    states: [{ name: 'stopped', draw: () => <ph-tick-slider /> }],
  },
];
