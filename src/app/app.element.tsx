import { inject, injectable, injected } from '@joist/di';
import { defaultLang, I18n, Language, useTranslations } from './i18n';
import { Debug } from './debug.element';
import { Zeitgeber } from './signals/zeitgeber';
import { EmpireEntity, EmpireService } from './engine';
import { gameToJSX } from './game.element';
import type { OpenDetails, RegulateDetail, RenameDetail } from './planet.element';
import type { ColonizeDetail } from './colony';
import { Menu } from './menu.element';
import { interruptions } from './page-setting';
import { render } from 'hono/jsx/dom';
import { createRoot, type Root } from 'hono/jsx/dom/client';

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
  /** whether this deployment offers the sandbox (sandbox.ts) */
  offersSandbox?: boolean;
  /** the engine runs in this page already, so the markup hands no save over */
  hydrated?: boolean;
}

export function App({
  t,
  empire,
  tick,
  timeMS,
  language,
  environment,
  sessionLost,
  offersSandbox,
  hydrated,
}: AppProps) {
  return (
    <>
      <div class="wrapper">
        <zeit-ctx time={timeMS} tick={tick}>
          <app-menu>
            <Menu t={t} language={language} offersSandbox={offersSandbox} />
          </app-menu>
          <main class="@container flex flex-col has-[ph-planets]:h-dvh lg:menu-open:pl-60">
            <h1 class="sr-only" environment={environment}>
              {t('nav.home')}
            </h1>
            {sessionLost && (
              <div class="session-lost mx-3 mt-4 self-center max-w-xl rounded-lg bg-paid px-4 py-3 text-sm ring-1 ring-accent">
                {t('session.lost.hint')}
              </div>
            )}
            <debug-ctx class="contents">
              <game-ctx class="contents">{gameToJSX(t, empire, null, { hydrated })}</game-ctx>
            </debug-ctx>
          </main>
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
  #details: OpenDetails = null;
  #pending = 0;
  #drawn?: { game: HTMLElement; root: Root };
  #early: (() => void)[] | null = [];

  get environment() {
    // well it's not unnecessary for testing
    return this.getElementsByTagName('h1')[0]?.attributes.getNamedItem('environment')?.value ?? '';
  }

  get game() {
    return this.getElementsByTagName('game-ctx')[0] as HTMLElement;
  }

  /** changes only what is different, so a tick takes neither focus nor an open detail away */
  #drawGame(empire: EmpireEntity) {
    const { game } = this;
    if (this.#drawn?.game !== game) this.#drawn = { game, root: createRoot(game) };
    this.#drawn.root.render(
      gameToJSX(this.#i18n().translate, empire, this.#details, { hydrated: true }),
    );
  }

  #handleGrade = async (e: Event) => {
    // the page still shows the state before the command that is on its way
    if (this.#pending > 0) return;
    this.#pending += 1;
    const detail = (e as CustomEvent).detail;
    try {
      this.#logger().log('Received grade event', detail);
      const interrupts = interruptions.isOn();
      await this.#empire().queueGrade(detail.planetId, detail.type, detail.direction, {
        interrupts,
      });
    } catch (err) {
      this.#logger().log('[ERROR] Failed to queue grade', err);
    } finally {
      this.#pending -= 1;
    }
  };

  #handleCancel = async (e: Event) => {
    this.#pending += 1;
    const detail = (e as CustomEvent).detail;
    try {
      this.#logger().log('Received cancel event', detail);
      await this.#empire().cancelGrade(detail.planetId, detail.actionId);
    } catch (err) {
      this.#logger().log('[ERROR] Failed to cancel grade', err);
    } finally {
      this.#pending -= 1;
    }
  };

  #handleRegulate = async (e: Event) => {
    this.#pending += 1;
    const { planetId, type, speed } = (e as CustomEvent<RegulateDetail>).detail;
    try {
      this.#logger().log('Received regulate event', { planetId, type, speed });
      await this.#empire().regulate(planetId, type, speed);
    } catch (err) {
      this.#logger().log('[ERROR] Failed to regulate', err);
      const stands = this.#empire().getEntity(planetId).speedOf(type);
      (e.target as HTMLSelectElement).value = `${stands}`;
    } finally {
      this.#pending -= 1;
    }
  };

  #handleRename = async (e: Event) => {
    this.#pending += 1;
    const { planetId, name } = (e as CustomEvent<RenameDetail>).detail;
    try {
      await this.#empire().rename(planetId, name);
    } catch (err) {
      this.#logger().log('[ERROR] Failed to rename', err);
    } finally {
      this.#pending -= 1;
    }
  };

  #handleColonize = async (e: Event) => {
    this.#pending += 1;
    try {
      await this.#empire().colonize((e as CustomEvent<ColonizeDetail>).detail.planetId);
    } catch (err) {
      this.#logger().log('[ERROR] Failed to colonize', err);
    } finally {
      this.#pending -= 1;
    }
  };

  #handleDetails = (e: Event) => {
    this.#details = (e as CustomEvent<OpenDetails>).detail;
    this.#drawGame(this.#empire().current);
  };

  connectedCallback() {
    this.addEventListener('phlame:details', this.#handleDetails);
    this.addEventListener('phlame:grade', this.#handleGrade);
    this.addEventListener('phlame:cancel', this.#handleCancel);
    this.addEventListener('phlame:regulate', this.#handleRegulate);
    this.addEventListener('phlame:rename', this.#handleRename);
    this.addEventListener('phlame:colonize', this.#handleColonize);
    const logger = this.#logger();
    const zeit = this.#zeit();

    // Normal tick re-render
    const destroyTick = zeit.effect(() => {
      const tick = zeit.tick;
      if (!tick) return;
      const empire = this.#empire().current;

      for (const entity of empire.entities) {
        entity.update(tick);
      }

      this.#drawGame(empire);
    });

    // Slider hold effect
    const destroyHold = zeit.effect(() => {
      if (!zeit.holdingTick) return;
      logger.log('TICK hold', zeit.holdingTick);
      const empire = this.#empire().current;
      for (const entity of empire.entities) {
        entity.update(zeit.holdingTick);
      }
      this.#drawGame(empire);
    });

    // a command was given, here or in another tab
    const destroyCommands = zeit.effect(() => {
      if (!this.#empire().revision) return;
      this.#drawGame(this.#empire().current);
    });
    // which orders the cards offer changes with the switch in the menu
    let drawnWith = interruptions.isOn();
    const destroyInterruptions = zeit.effect(() => {
      if (interruptions.isOn() === drawnWith) return;
      drawnWith = interruptions.isOn();
      this.#drawGame(this.#empire().current);
    });
    this.#cleanup = () => {
      destroyTick();
      destroyHold();
      destroyCommands();
      destroyInterruptions();
      this.removeEventListener('phlame:details', this.#handleDetails);
      this.removeEventListener('phlame:grade', this.#handleGrade);
      this.removeEventListener('phlame:cancel', this.#handleCancel);
      this.removeEventListener('phlame:regulate', this.#handleRegulate);
      this.removeEventListener('phlame:rename', this.#handleRename);
      this.removeEventListener('phlame:colonize', this.#handleColonize);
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
        offersSandbox={this.querySelector('ph-tick-slider') !== null}
        hydrated
      />,
      this,
    );
    logger.log('App Update:', title, tick, newValue);
  }
}
