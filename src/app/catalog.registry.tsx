import type { Child } from 'hono/jsx';
import { ActionTypes, Economy, Empire, Phlame, ResourceCollection, Stock } from '@phlame/engine';
import { App } from './app.element';
import { useTranslations } from './i18n';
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
import { planetToJSX } from './planet.element';
import { resourceRenderMap, resourcesToJSX } from './resources.element';
import { fromGenesis, genesisFor } from './engine/services';
import { phelopments, phormulae, type PhelopmentIdentifier } from './engine/phelopments';
import {
  CrystallineResource,
  LiquidResource,
  MetallicResource,
  EnergyTypes,
  ResourceTypes,
  type ResourceIdentifier,
} from './engine/resources';
import type { PhlameEntity } from './engine';

export interface CatalogState {
  name: string;
  draw: () => Child;
}

export interface CatalogEntry {
  tag?: string;
  title: string;
  states: readonly CatalogState[];
}

export const openedOnceConnected = 'data-catalog-open';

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

type Levels = Partial<Record<Exclude<PhelopmentIdentifier, 'null'>, number>>;
type Amounts = readonly [metallic: number, crystalline: number, liquid: number];

const startLevels: Levels = {
  'mine-metallic': 1,
  'mine-crystalline': 1,
  'mine-liquid': 0,
  'power-solar': 1,
};
const levelZero: Levels = {
  'mine-metallic': 0,
  'mine-crystalline': 0,
  'mine-liquid': 0,
  'power-solar': 0,
};

function planetFixture(id: string, [metallic, crystalline, liquid]: Amounts, levels: Levels) {
  const stock = new Stock<ResourceIdentifier>(
    ResourceCollection.fromArray([
      new MetallicResource(metallic),
      new CrystallineResource(crystalline),
      new LiquidResource(liquid),
    ]),
  );
  const built = Object.entries(levels).map(([type, level]) =>
    phelopments[type as PhelopmentIdentifier](level),
  );
  const economy = new Economy<ResourceIdentifier, PhelopmentIdentifier>(
    id,
    stock,
    built,
    phormulae,
  );
  return new Phlame<ResourceIdentifier, PhelopmentIdentifier>(id, economy, [], fixtureTick);
}

function withQueue(planet: PhlameEntity, grades: readonly PhelopmentIdentifier[]) {
  const empire = new Empire<ResourceIdentifier, PhelopmentIdentifier>('catalog', [planet]);
  grades.forEach((phelopmentID, index) =>
    empire.enqueue(
      ActionTypes.UPDATE,
      { id: `${planet.id}-${index}`, phelopmentID, grade: 'up' },
      [planet],
      fixtureTick,
    ),
  );
  return planet;
}

const freshEmpire = () => fromGenesis(genesisFor('catalog', ['catalog-planet'], fixtureTick));

const planets = {
  fresh: () => freshEmpire().entities[0],
  'queue building': () =>
    withQueue(planetFixture('catalog-building', [10000, 10000, 10000], startLevels), [
      'mine-metallic',
      'power-solar',
    ]),
  'queue waiting for resources': () =>
    withQueue(planetFixture('catalog-waiting', [0, 0, 0], levelZero), ['mine-metallic']),
  'level 0': () => planetFixture('catalog-level-0', [10000, 10000, 10000], levelZero),
  'energy deficit': () =>
    planetFixture('catalog-deficit', [10000, 10000, 10000], {
      'mine-metallic': 4,
      'mine-crystalline': 4,
      'mine-liquid': 2,
      'power-solar': 1,
    }),
} satisfies Record<string, () => PhlameEntity>;

const pills = {
  zero: [0, 0, 0],
  thousands: [12345, 4321, 2500],
  billions: [2000000000, 1500000000, 1000000000],
} satisfies Record<string, Amounts>;

const icons = {
  metallic: () => <MetallicIcon className="h-10 w-10 text-metallic" />,
  crystalline: () => <CrystallineIcon className="h-10 w-10 text-crystalline-dark" />,
  liquid: () => <BubblesIcon className="h-10 w-10 text-liquid" />,
  energy: () => <EnergyIcon className="h-10 w-10 text-energy-dark" />,
  mine: () => <MineIcon className="h-10 w-10" />,
  silo: () => <SiloIcon className="h-10 w-10" />,
  'solar plant': () => <PowerPlantSolarIcon className="h-10 w-10 text-energy-primary" />,
  'fusion plant': () => <PowerPlantFusionIcon className="h-10 w-10 text-energy-primary" />,
};

const tokens = [
  ['metallic', 'bg-metallic'],
  ['metallic-dark', 'bg-metallic-dark'],
  ['crystalline', 'bg-crystalline'],
  ['crystalline-dark', 'bg-crystalline-dark'],
  ['crystalline-light', 'bg-crystalline-light'],
  ['liquid', 'bg-liquid'],
  ['liquid-dark', 'bg-liquid-dark'],
  ['energy', 'bg-energy'],
  ['energy-primary', 'bg-energy-primary'],
  ['energy-secondary', 'bg-energy-secondary'],
  ['energy-dark', 'bg-energy-dark'],
  ['bg', 'bg-bg'],
] as const;

const gamePage = (sessionLost: boolean) => (
  <app-root lang="en">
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

const singlePill = (type: ResourceIdentifier, amount: number, rate: number) => (
  <ph-resource type={type} amount={amount} rate={rate} class="min-w-32">
    {resourceRenderMap[type]({ t, amount, rate })}
  </ph-resource>
);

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
    tag: 'ph-planet',
    title: 'Planet panel',
    states: Object.entries(planets).map(([name, planet]) => ({
      name,
      draw: () => <ph-planet>{planetToJSX(t, planet())}</ph-planet>,
    })),
  },
  {
    tag: 'ph-resources',
    title: 'Resource pills',
    states: Object.entries(pills).map(([name, amounts]) => ({
      name,
      draw: () => (
        <ph-resources>
          {resourcesToJSX({
            t,
            productionTable: planetFixture(`catalog-${name}`, amounts, startLevels).productionTable,
          })}
        </ph-resources>
      ),
    })),
  },
  {
    tag: 'ph-resource',
    title: 'Resource pill',
    states: [
      { name: 'metallic', draw: () => singlePill(ResourceTypes.Metallic, 12345, 30) },
      { name: 'crystalline', draw: () => singlePill(ResourceTypes.Crystalline, 4321, 20) },
      { name: 'liquid', draw: () => singlePill(ResourceTypes.Liquid, 2500, 10) },
      { name: 'energy', draw: () => singlePill(EnergyTypes.Electricity, 20, -10) },
    ],
  },
  {
    title: 'Icons',
    states: Object.entries(icons).map(([name, icon]) => ({ name, draw: icon })),
  },
  {
    title: 'Colour tokens',
    states: tokens.map(([name, swatch]) => ({
      name,
      draw: () => <div class={`h-10 w-24 rounded-md ring-1 ring-gray-500 ${swatch}`}></div>,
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
            <app-modal
              text={t('app.logout')}
              description={t('app.logout.description')}
              {...{ [openedOnceConnected]: true }}
            />
          </div>
        ),
      },
    ],
  },
  {
    tag: 'app-i18n-select',
    title: 'Language dropdown',
    states: [
      { name: 'English', draw: () => <app-i18n-select class="grid" language="en" /> },
      { name: 'Deutsch', draw: () => <app-i18n-select class="grid" language="de" /> },
    ],
  },
  {
    tag: 'app-session',
    title: 'Session dropdown',
    states: [{ name: 'closed', draw: () => <app-session class="grid" /> }],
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
    tag: 'ph-tick-slider',
    title: 'Tick slider',
    states: [{ name: 'stopped', draw: () => <ph-tick-slider /> }],
  },
];
