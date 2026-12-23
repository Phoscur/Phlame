import { inject, injectable, injected } from '@joist/di';
import { defaultLang, I18n, Language, useTranslations } from './i18n';
import { Debug } from './debug.element';
import { Zeitgeber } from './signals/zeitgeber';
import { EmpireEntity, EmpireService } from './engine';
import { gameToJSX } from './game.element';
import { render } from 'hono/jsx/dom';

export interface AppProps {
  t: I18n;
  title: string;
  empire: EmpireEntity;
  tick: number;
  timeMS: number;
  language: Language;
  environment: string;
  /** the sid cookie points to a session the server could not load (stale/corrupt) */
  sessionLost?: boolean;
  /** whether this deployment shows the time slider (time-slider.ts) */
  timeSlider?: boolean;
}

export function App({
  t,
  empire,
  tick,
  timeMS,
  language,
  environment,
  sessionLost,
  timeSlider,
}: AppProps) {
  return (
    <>
      <div class="wrapper">
        <zeit-ctx time={timeMS} tick={tick}>
          <div class="flex flex-wrap items-start justify-center lg:items-stretch lg:flex-nowrap lg:flex-row-reverse lg:justify-start">
            <ph-tick />
            <app-clock />
            <app-i18n-select class="grid" language={language} />
            <app-session class="grid" />
            {timeSlider && <ph-tick-slider class="w-full lg:w-64" />}
          </div>
          {sessionLost && (
            <div class="session-lost mx-auto mt-4 max-w-xl rounded-lg bg-slate-900 px-4 py-3 text-sm text-gray-300 ring-1 ring-energy">
              {t('session.lost.hint')}
            </div>
          )}
          <div class="container mx-auto py-4 lg:py-8">
            <div class="text-center">
              <h1 class="text-lg font-semibold" environment={environment}>
                {t('nav.home')}
              </h1>
            </div>
          </div>

          <debug-ctx>
            <game-ctx>{gameToJSX(t, empire)}</game-ctx>
          </debug-ctx>
        </zeit-ctx>
      </div>
    </>
  );
}

export class TranslationProvider {
  #lang: Language = defaultLang;
  translate: I18n = useTranslations(this.#lang);
  set(lang: Language): boolean {
    if (lang === this.#lang) {
      return false;
    }
    this.#lang = lang;
    this.translate = useTranslations(this.#lang);
    return true;
  }
}

//@injectable({ providers: [[Debug, { use: ConsoleDebug }]] })
@injectable()
export class AppElement extends HTMLElement {
  static observedAttributes = ['lang'];
  #logger = inject(Debug);
  #i18n = inject(TranslationProvider);
  #empire = inject(EmpireService);
  #zeit = inject(Zeitgeber);
  #cleanup = () => {};
  #early: (() => void)[] | null = [];

  get environment() {
    // well it's not unnecessary for testing
    return this.getElementsByTagName('h1')[0]?.attributes.getNamedItem('environment')?.value ?? '';
  }

  get game() {
    return this.getElementsByTagName('game-ctx')[0] as HTMLElement;
  }

  #handleGrade = async (e: Event) => {
    const detail = (e as CustomEvent).detail;
    try {
      this.#logger().log('Received grade event', detail);
      await this.#empire().queueGrade(detail.planetId, detail.type, detail.direction);
    } catch (err) {
      this.#logger().log('[ERROR] Failed to queue grade', err);
    }
  };

  #handleCancel = async (e: Event) => {
    const detail = (e as CustomEvent).detail;
    try {
      this.#logger().log('Received cancel event', detail);
      await this.#empire().cancelGrade(detail.planetId, detail.actionId);
    } catch (err) {
      this.#logger().log('[ERROR] Failed to cancel grade', err);
    }
  };

  connectedCallback() {
    this.addEventListener('phlame:grade', this.#handleGrade);
    this.addEventListener('phlame:cancel', this.#handleCancel);
    const logger = this.#logger();
    const zeit = this.#zeit();

    // Normal tick re-render
    const destroyTick = zeit.effect(() => {
      const tick = zeit.tick;
      if (!tick) return;
      const i18n = this.#i18n();
      const empire = this.#empire().current;

      for (const entity of empire.entities) {
        entity.update(tick);
      }

      render(gameToJSX(i18n.translate, empire), this.game);
    });

    // Slider hold effect
    const destroyHold = zeit.effect(() => {
      if (!zeit.holdingTick) return;
      logger.log('TICK hold', zeit.holdingTick);
      const i18n = this.#i18n();

      const empire = this.#empire().current;
      for (const entity of empire.entities) {
        entity.update(zeit.holdingTick);
      }
      render(gameToJSX(i18n.translate, empire), this.game);
    });

    // a command was given, here or in another tab
    const destroyCommands = zeit.effect(() => {
      if (!this.#empire().revision) return;
      render(gameToJSX(this.#i18n().translate, this.#empire().current), this.game);
    });
    this.#cleanup = () => {
      destroyTick();
      destroyHold();
      destroyCommands();
      this.removeEventListener('phlame:grade', this.#handleGrade);
      this.removeEventListener('phlame:cancel', this.#handleCancel);
    };
    logger.log('AppElement connected!', this.environment);
  }

  disconnectedCallback() {
    this.#cleanup();
    this.#logger().log('AppElement disconnected!');
    this.#early = [];
  }

  // joist's fix covers @attrChanged of @joist/element, not the native callback
  @injected()
  applyEarlyLanguages() {
    const early = this.#early ?? [];
    this.#early = null;
    early.forEach((apply) => apply());
  }

  attributeChangedCallback(name = 'lang', oldValue: string, newValue: string) {
    if (name !== 'lang' || !newValue) {
      return;
    }
    if (this.#early) {
      this.#early.push(() => this.attributeChangedCallback(name, oldValue, newValue));
      return;
    }
    const logger = this.#logger();
    const i18n = this.#i18n();
    const updated = i18n.set(newValue as Language);
    if (!updated || !oldValue) {
      logger.log('App I18n:', newValue, '[no update]');
      return;
    }
    logger.log('App I18n:', newValue, '[updated], previously', oldValue);
    const { tick, timeMS } = this.#zeit();
    const empire = this.#empire().current;
    const environment = this.environment + '-clientside';
    const title = `Phlame [${environment}]`;
    // this.innerHTML = raw(App({t: i18n.translate,title,empire,tick,time,language: newValue as Language,environment,}));
    // render will properly bind functions like logout
    // TODO? re-init htmx
    render(
      <App
        t={i18n.translate}
        title={title}
        empire={empire}
        tick={tick}
        timeMS={timeMS}
        language={newValue as Language}
        environment={environment}
        sessionLost={this.querySelector('.session-lost') !== null}
        timeSlider={this.querySelector('ph-tick-slider') !== null}
      />,
      this,
    );
    logger.log('App Update:', title, tick, newValue);
  }
}
