import { DOMInjector, injectable } from '@joist/di';
import { render } from 'hono/jsx/dom';
import { TranslationProvider } from './app.element';
import { catalog, facelessElements, type CatalogEntry } from './catalog.registry';
import { defineElements, elements } from './elements';

export const previewWidths = [390, 1280, 2560] as const;

const boundToTheRunningGame: ReadonlySet<string> = new Set([...facelessElements, 'ph-resources']);

const slugOf = (title: string) => title.toLowerCase().replaceAll(' ', '-');

const pickerButton =
  'rounded-lg px-4 py-2 text-sm font-medium ring-1 ring-inset ring-gray-500 hover:bg-slate-800 ' +
  'aria-pressed:bg-slate-800 aria-pressed:ring-gray-300';

@injectable({ providers: [[TranslationProvider, { use: TranslationProvider }]] })
class SpecimenElement extends HTMLElement {}

const Entry = ({ entry }: { entry: CatalogEntry }) => (
  <section class="catalog-entry mb-10" data-entry={slugOf(entry.title)}>
    <h2 class="text-xl font-bold text-gray-300">{entry.title}</h2>
    {entry.tag && <code class="text-sm text-gray-500">{`<${entry.tag}>`}</code>}
    <div class="mt-4 flex flex-wrap gap-6">
      {entry.states.map((state) => (
        <figure class="max-w-full grow rounded-lg bg-slate-900 p-4 ring-1 ring-gray-700">
          <figcaption class="mb-3 text-sm text-gray-400">{state.name}</figcaption>
          <catalog-specimen class="contents">{state.draw()}</catalog-specimen>
        </figure>
      ))}
    </div>
  </section>
);

const Catalog = () => (
  <div class="p-6">
    <header class="mb-8 flex flex-wrap items-center gap-4">
      <h1 class="text-2xl font-bold">Phlame catalog</h1>
      <select
        id="catalog-picker"
        aria-label="Component"
        class="rounded-lg bg-gray-700 px-3 py-2 text-sm"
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

const injector = new DOMInjector();

function main() {
  injector.attach(document.body);
  defineElements([['catalog-specimen', SpecimenElement]]);
  defineElements(elements.filter(([tag]) => !boundToTheRunningGame.has(tag)));

  const root = document.getElementById('catalog')!;
  render(<Catalog />, root);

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

main();

if (import.meta.hot) {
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
