import { raw } from 'hono/html';
import { inject, injectable } from '@joist/di';
import { Zeitgeber } from '../signals/zeitgeber';
import type { I18n } from '../i18n';
import { TranslationProvider } from '../app.element';
import { Debug } from '../debug.element';
import type { PercentElement } from './percent.element';

export const Tick = ({ t }: { t: I18n }) => (
  <>
    <div class="flex gap-1.5 tabular-nums">
      <span>{t('app.tick')}</span>
      <span class="tick"></span>
      <app-percent class="ml-auto" value="0.99" speedms="250"></app-percent>
    </div>
  </>
);

@injectable()
export class TickElement extends HTMLElement {
  static observedAttributes = [];
  #logger = inject(Debug);
  #zeit = inject(Zeitgeber);
  #i18n = inject(TranslationProvider);
  #cleanup = () => {};

  connectedCallback() {
    const zeit = this.#zeit();

    const t = this.#i18n().translate;

    const html = Tick({ t });
    this.innerHTML = raw(html);

    const content = this.getElementsByClassName('tick')[0] as HTMLElement;
    const percent = this.getElementsByTagName('app-percent')[0] as PercentElement;
    percent.setAttribute('speedms', `${zeit.msPerIteration}`);

    const destroyPassed = zeit.effect(() => {
      const passed = zeit.passed;
      //percent.setAttribute('value', `${passed <= 0.01 ? 0.1 : passed}`); // rather show 10 than 0
      percent.setAttribute('value', `${passed}`);
    });
    const destroyTick = zeit.effect(() => {
      content.textContent = zeit.tick.toLocaleString(t('number.locale'));
    });
    this.#cleanup = () => {
      destroyPassed();
      destroyTick();
    };
  }

  disconnectedCallback() {
    this.#cleanup();
    this.#logger().log('TickElement disconnected!');
  }
}
