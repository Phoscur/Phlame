//import { injectable, inject } from '@joist/di';
//import { Debug } from './debug.element';
import { I18n } from './i18n';
import { ResourceIdentifier } from './engine/resources';
import { PhelopmentIdentifier } from './engine/phelopments';
import { Empire } from '@phlame/engine';
//import { raw } from 'hono/html';
//import { EmpireService } from './engine/services';
import { planetToJSX, type OpenDetails } from './planet.element';
import { stockToJSX } from './resources.element';

export const gameToJSX = (
  t: I18n,
  empire: Empire<ResourceIdentifier, PhelopmentIdentifier>,
  details: OpenDetails = null,
) => (
  <>
    <empire-ctx
      class="contents"
      id={empire.id}
      entities={JSON.stringify(empire.toJSON().entities)}
      log={JSON.stringify(empire.toJSON().log)}
    >
      {empire.entities.map((p, index) => (
        <ph-ctx id={p.id} class="contents">
          <header
            class={`${index === 0 ? 'sticky top-0 z-30' : ''} order-first border-b border-rule bg-panel px-12 max-lg:pr-0`}
          >
            <ph-resources>{stockToJSX(t, p.productionTable, `stock-${p.id}`)}</ph-resources>
          </header>
          <div class="order-last mx-auto w-full max-w-6xl p-3 lg:px-8 lg:py-5">
            <ph-planet>
              {planetToJSX(t, p, {
                linked: index === 0,
                opened: details?.planetId === p.id ? details.type : undefined,
              })}
            </ph-planet>
          </div>
        </ph-ctx>
      ))}
    </empire-ctx>
  </>
);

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
  // TODO! we'll need to rerender when entities change - one entity or more entities at once?
}
