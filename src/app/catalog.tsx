import { DOMInjector } from '@joist/di';
import { render } from 'hono/jsx/dom';
import {
  catalog,
  facelessElements,
  openedOnceConnected,
  type CatalogEntry,
} from './catalog.registry';
import { defineElements, elements } from './elements';

export const previewWidths = [390, 1280, 2560] as const;

const boundToTheRunningGame: ReadonlySet<string> = new Set([...facelessElements, 'ph-resources']);

const slugOf = (title: string) => title.toLowerCase().replaceAll(' ', '-');

const pickerButton =
  'rounded-lg px-4 py-2 text-sm font-medium ring-1 ring-inset ring-gray-500 hover:bg-slate-800 ' +
  'aria-pressed:bg-slate-800 aria-pressed:ring-gray-300';

const Entry = ({ entry }: { entry: CatalogEntry }) => (
  <section class="catalog-entry mb-10" data-entry={slugOf(entry.title)}>
    <h2 class="text-xl font-bold text-gray-300">{entry.title}</h2>
    {entry.tag && <code class="text-sm text-gray-500">{`<${entry.tag}>`}</code>}
    <div class="mt-4 flex flex-wrap gap-6">
      {entry.states.map((state) => (
        <figure class="max-w-full grow rounded-lg bg-slate-900 p-4 ring-1 ring-gray-700">
          <figcaption class="mb-3 text-sm text-gray-400">{state.name}</figcaption>
          {state.draw()}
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

function main() {
  new DOMInjector().attach(document.body);
  defineElements(elements.filter(([tag]) => !boundToTheRunningGame.has(tag)));

  const root = document.getElementById('catalog')!;
  render(<Catalog />, root);
  for (const element of root.querySelectorAll(`[${openedOnceConnected}]`)) {
    element.setAttribute('open', '');
  }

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

main();
