import htmx from 'htmx.org';
import { DOMInjector } from '@joist/di';
import { App } from './app.element';
import { ConsoleDebug, Debug } from './debug.element';
import { defineElements } from './elements';
import { COMMAND_PORT } from './engine/services';
import { defaultLang, type Language, languages, useTranslations } from './i18n';
import { LOGOUT, SAVE_FILES } from './session.element';
import { timeSliderIsOn } from './time-slider';

function languageFromCookie(): Language {
  const lang = /(?:^|; )lang=([^;]*)/.exec(document.cookie)?.[1];
  return lang && Object.hasOwn(languages, lang) ? (lang as Language) : defaultLang;
}

/**
 * The static build (`npm run build:static`): this browser is the server. It puts the same
 * markup into the page the server would have sent, and the elements hydrate from it.
 */
async function serveFromBrowser(app: DOMInjector) {
  const { BrowserSession } = await import('./engine/session');
  const session = app.inject(BrowserSession);
  app.providers.set(COMMAND_PORT, { value: session });
  app.providers.set(SAVE_FILES, { value: session });
  app.providers.set(LOGOUT, {
    value: async () => {
      await session.logout();
      window.location.reload();
    },
  });

  const language = languageFromCookie();
  const root = document.createElement('app-root');
  root.setAttribute('lang', language);
  root.innerHTML = `${App({
    t: useTranslations(language),
    title: document.title,
    language,
    environment: 'static',
    timeSlider: timeSliderIsOn(),
    ...(await session.start()),
  })}`;
  document.body.prepend(root);
  session.watch();
}

async function main() {
  const app = new DOMInjector({ providers: [[Debug, { use: ConsoleDebug }]] });

  app.attach(document.body);

  if (import.meta.env.MODE === 'static') await serveFromBrowser(app);

  defineElements();
  document.getElementById('starting')?.remove();

  htmx.on('htmx:load', (e: Event) => {
    console.log('htmx:load', e);
  });
}

void main();
