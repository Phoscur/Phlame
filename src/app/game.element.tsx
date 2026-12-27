//import { injectable, inject } from '@joist/di';
//import { Debug } from './debug.element';
import { I18n } from './i18n';
import { ResourceIdentifier } from './engine/resources';
import { PhelopmentIdentifier } from './engine/phelopments';
import { Empire } from '@phlame/engine';
//import { raw } from 'hono/html';
//import { EmpireService } from './engine/services';
import { planetToJSX, type OpenDetails } from './planet.element';
import { givenLooks, type GivenLook } from './planet.names';
import { planetsToJSX } from './planets.element';
import { stockToJSX } from './resources.element';
import type { EmpireEntity, PhlameEntity } from './engine';

interface PlanetProps {
  t: I18n;
  planet: PhlameEntity;
  details: OpenDetails;
  colonyCost: EmpireEntity['colonyCost'];
}

const stockOf = (t: I18n, planet: PhlameEntity) => (
  <>
    <ph-resources>{stockToJSX(t, planet.productionTable, `stock-${planet.id}`)}</ph-resources>
    <ph-tick-light class="tick-light absolute inset-x-0 bottom-0" aria-hidden="true" />
  </>
);

const openedOn = (planet: PhlameEntity, details: OpenDetails) =>
  details?.planetId === planet.id ? details.type : undefined;

/** the page itself scrolls */
const OnlyPlanet = ({ t, planet, details, colonyCost }: PlanetProps) => (
  <ph-ctx id={planet.id} class="contents">
    <header class="sticky top-0 z-30 order-first bg-panel pb-1 pl-12 @4xl:pr-12">
      {stockOf(t, planet)}
    </header>
    <div class="order-last mx-auto w-full max-w-6xl p-3 @4xl:px-8 @4xl:py-5">
      <ph-planet>
        {planetToJSX(t, planet, {
          linked: true,
          opened: openedOn(planet, details),
          colonyCost,
        })}
      </ph-planet>
    </div>
  </ph-ctx>
);

/** each column scrolls by itself, so that its stock stays at its top */
const PlanetColumn = ({
  t,
  planet,
  details,
  colonyCost,
  look,
  first,
}: PlanetProps & { look: GivenLook; first: boolean }) => (
  <ph-ctx
    id={planet.id}
    role="region"
    aria-label={planet.name ?? look.name}
    class="planet-column @container relative block snap-start overflow-y-auto border-rule @3xl:not-last:border-r"
  >
    <header
      class={`${first ? 'in-data-fits:pl-12 lg:menu-open:pl-0' : ''} sticky top-0 z-30 bg-panel pb-1`}
    >
      {stockOf(t, planet)}
    </header>
    <div class="mx-auto w-full max-w-6xl p-3 @4xl:px-8 @4xl:py-5">
      <ph-planet>
        {planetToJSX(t, planet, {
          linked: first,
          look,
          opened: openedOn(planet, details),
          colonyCost,
        })}
      </ph-planet>
    </div>
  </ph-ctx>
);

/** what a page without an engine needs to start one: only its first markup carries it */
const saveOf = (empire: Empire<ResourceIdentifier, PhelopmentIdentifier>) => {
  const { entities, log, research } = empire.toJSON();
  return {
    entities: JSON.stringify(entities),
    log: JSON.stringify(log),
    ...(research ? { research: JSON.stringify(research) } : {}),
  };
};

export const gameToJSX = (
  t: I18n,
  empire: Empire<ResourceIdentifier, PhelopmentIdentifier>,
  details: OpenDetails = null,
  { hydrated = false } = {},
) => {
  const looks = givenLooks(empire.entities);
  return (
    <empire-ctx class="contents" id={empire.id} {...(hydrated ? {} : saveOf(empire))}>
      {empire.entities.length > 1
        ? planetsToJSX(
            t,
            empire.entities.map((planet, index) => planet.name ?? looks[index].name),
            empire.entities.map((planet, index) => (
              <PlanetColumn
                t={t}
                planet={planet}
                details={details}
                colonyCost={empire.colonyCost}
                look={looks[index]}
                first={index === 0}
              />
            )),
          )
        : empire.entities.map((planet) => (
            <OnlyPlanet t={t} planet={planet} details={details} colonyCost={empire.colonyCost} />
          ))}
    </empire-ctx>
  );
};

//@injectable()
export class GameContextElement extends HTMLElement {
  //#logger = inject(Debug);
  /*#service = inject(EmpireService);

  connectedCallback() {
    const logger = this.#logger();
    const service = this.#service();

    const t = useTranslations(defaultLang);

    //const html = gameToJSX(t, service.current);
    //this.innerHTML = raw(html);

    logger.log('GameElement connected!', service.current);
    // this is too early, service.current is not ready yet
  }*/
}
