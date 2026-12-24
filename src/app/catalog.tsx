import { DOMInjector, injectable } from '@joist/di';
import { render } from 'hono/jsx/dom';
import { TranslationProvider } from './app.element';
import { appearances, connectAppearanceButtons } from './appearance';
import {
  catalog,
  facelessElements,
  pages,
  severalPlanets,
  type CatalogEntry,
} from './catalog.registry';
import { defineElements, elements } from './elements';
import { COMMAND_PORT, type CommandPort } from './engine/services';
import { useTranslations } from './i18n';

export const previewWidths = [390, 1280, 2560] as const;

const t = useTranslations('en');

const slugOf = (title: string) => title.toLowerCase().replaceAll(' ', '-');

const pickerButton =
  'rounded-lg px-4 py-2 text-sm font-medium ring-1 ring-inset ring-edge hover:bg-hover ' +
  'aria-pressed:bg-hover aria-pressed:ring-action';

@injectable({ providers: [[TranslationProvider, { use: TranslationProvider }]] })
class SpecimenElement extends HTMLElement {}

const Entry = ({ entry }: { entry: CatalogEntry }) => (
  <section class="catalog-entry mb-10" data-entry={slugOf(entry.title)}>
    <h2 class="font-display text-xl font-bold">{entry.title}</h2>
    {entry.tag && <code class="text-sm text-muted">{`<${entry.tag}>`}</code>}
    <div class="mt-4 flex flex-wrap gap-6">
      {entry.states.map((state) => (
        <figure class="max-w-full grow rounded-lg bg-panel p-4 ring-1 ring-rule">
          <figcaption class="mb-3 text-sm text-muted">
            {state.name}
            {state.page && (
              <a class="ml-3 text-action underline" href={`?page=${state.page}`}>
                Open as a page
              </a>
            )}
          </figcaption>
          <catalog-specimen class="contents">{state.draw()}</catalog-specimen>
        </figure>
      ))}
    </div>
  </section>
);

const Catalog = () => (
  <div class="p-6">
    <header class="mb-8 flex flex-wrap items-center gap-4">
      <h1 class="font-display text-2xl font-bold">Phlame catalog</h1>
      <select
        id="catalog-picker"
        aria-label="Component"
        class="rounded-lg bg-panel ring-1 ring-edge px-3 py-2 text-sm"
      >
        <option value="">All components</option>
        {catalog.map((entry) => (
          <option value={slugOf(entry.title)}>{entry.title}</option>
        ))}
      </select>
      <span class="flex gap-2" role="group" aria-label="Preview width">
        {previewWidths.map((width) => (
          <button type="button" data-width={width} aria-pressed="false" class={pickerButton}>
            {width} px
          </button>
        ))}
      </span>
      <span class="flex gap-2" role="group" aria-label={t('app.appearance')}>
        {appearances.map((appearance) => (
          <button type="button" data-appearance-choice={appearance} class={pickerButton}>
            {t(`app.appearance.${appearance}`)}
          </button>
        ))}
      </span>
    </header>
    <main id="catalog-preview">
      {catalog.map((entry) => (
        <Entry entry={entry} />
      ))}
    </main>
  </div>
);

function pick(root: HTMLElement, slug: string) {
  for (const section of root.querySelectorAll<HTMLElement>('.catalog-entry')) {
    section.hidden = slug !== '' && section.dataset.entry !== slug;
  }
}

function resize(root: HTMLElement, width: string) {
  const preview = root.querySelector<HTMLElement>('#catalog-preview');
  if (preview) preview.style.width = `${width}px`;
  for (const button of root.querySelectorAll<HTMLElement>('button[data-width]')) {
    button.setAttribute('aria-pressed', `${button.dataset.width === width}`);
  }
}

/** the examples are saved nowhere: a reload starts them again */
function ordersOnThePage(): CommandPort {
  const trusted = severalPlanets();
  return {
    command: async (_empireId, planetId, command) =>
      trusted.command(planetId, command, command.at ?? trusted.lastTick),
  };
}

const injector = new DOMInjector();

const openedPage = pages[new URLSearchParams(location.search).get('page') ?? ''];

function showPage(draw: (typeof pages)[string]) {
  injector.providers.set(COMMAND_PORT, { value: ordersOnThePage() });
  injector.attach(document.body);
  document.getElementById('catalog')!.innerHTML = `${draw()}`;
  defineElements();
}

function showCatalog() {
  injector.attach(document.body);
  defineElements([['catalog-specimen', SpecimenElement]]);
  defineElements(elements.filter(([tag]) => !facelessElements.has(tag)));

  const root = document.getElementById('catalog')!;
  render(<Catalog />, root);
  connectAppearanceButtons(root);

  root.addEventListener('change', (event) => {
    const target = event.target as HTMLElement;
    if (target instanceof HTMLSelectElement && target.id === 'catalog-picker') {
      pick(root, target.value);
    }
  });
  root.addEventListener('click', (event) => {
    const button = (event.target as HTMLElement).closest<HTMLElement>('button[data-width]');
    if (button?.dataset.width) resize(root, button.dataset.width);
  });
}

if (import.meta.hot) {
  // a custom element cannot be defined twice: an edited class needs a fresh document
  const holdsEditedClass = elements.some(([tag, element]) => {
    const defined = customElements.get(tag);
    return defined !== undefined && defined !== element;
  });
  if (holdsEditedClass) location.reload();

  // the listeners of the version this one replaces stay behind on the old root
  const root = document.getElementById('catalog')!;
  root.replaceWith(root.cloneNode());
}

if (openedPage) showPage(openedPage);
else showCatalog();

if (import.meta.hot && !openedPage) {
  const root = document.getElementById('catalog')!;
  const picker = root.querySelector<HTMLSelectElement>('#catalog-picker')!;
  const pressed = 'button[data-width][aria-pressed="true"]';

  const { picked, width } = import.meta.hot.data as { picked?: string; width?: string };
  if ([...picker.options].some((option) => option.value === picked)) {
    picker.value = picked!;
    pick(root, picker.value);
  }
  if (width) resize(root, width);

  import.meta.hot.accept();
  import.meta.hot.dispose((data) => {
    data.picked = picker.value;
    data.width = root.querySelector<HTMLElement>(pressed)?.dataset.width;
    injector.detach();
  });
}
