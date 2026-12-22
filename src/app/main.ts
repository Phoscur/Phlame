import htmx from 'htmx.org';
import { DOMInjector } from '@joist/di';
import { ConsoleDebug, Debug } from './debug.element';
import { defineElements } from './elements';

function main() {
  const app = new DOMInjector({ providers: [[Debug, { use: ConsoleDebug }]] });

  app.attach(document.body);

  defineElements();

  htmx.on('htmx:load', (e: Event) => {
    console.log('htmx:load', e);
  });
}

main();
