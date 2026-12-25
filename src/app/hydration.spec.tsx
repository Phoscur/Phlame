import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { DOMInjector } from '@joist/di';
import { App } from './app.element';
import { defineElements } from './elements';
import { EmpireService } from './engine/services';
import { universe } from './engine/universe';
import { useTranslations } from './i18n';

const BIRTH = 1000;
const MS_PER_TICK = 10_000;

class NothingToObserve {
  observe() {}
  unobserve() {}
  disconnect() {}
}

describe('a page that takes the empire over from its markup', () => {
  let page: DOMInjector;
  let service: EmpireService;
  let markup: string;
  let root: HTMLElement;
  const empire = universe.birth(universe.genesis('E-one', ['P-one'], BIRTH));
  const context = () => document.querySelector('empire-ctx')!;
  const carriesSave = () => context().hasAttribute('entities') || context().hasAttribute('log');

  beforeEach(() => {
    vi.stubGlobal('IntersectionObserver', NothingToObserve);
    vi.stubGlobal('ResizeObserver', NothingToObserve);
    Element.prototype.animate ??= () => ({ play() {}, pause() {}, cancel() {} }) as Animation;
    page = new DOMInjector();
    page.attach(document.body);
    service = page.inject(EmpireService);
    markup = String(
      App({
        t: useTranslations('en'),
        title: 'Phlame',
        empire,
        tick: BIRTH,
        timeMS: BIRTH * MS_PER_TICK,
        language: 'en',
        environment: 'test',
      }),
    );
    defineElements();
    root = document.createElement('app-root');
    root.setAttribute('lang', 'en');
    root.innerHTML = markup;
    document.body.append(root);
  });

  afterEach(() => {
    document.body.replaceChildren();
    page.detach();
    vi.unstubAllGlobals();
  });

  it('starts from the save the markup carries', () => {
    expect(markup).toContain('entities="');
    expect(service.current.toJSON().id).toBe('E-one');
    expect(service.current.entities.map(({ id }) => id)).toEqual(['P-one']);
  });

  it('draws anew without writing the save into the page or loading it again', async () => {
    const taken = service.current;
    root.dispatchEvent(
      new CustomEvent('phlame:details', {
        detail: { planetId: 'P-one', type: 'mine-metallic' },
      }),
    );
    await vi.waitFor(() =>
      expect(document.getElementById('fold-P-one-mine-metallic')).not.toBeNull(),
    );
    expect(context().id).toBe('E-one');
    expect(carriesSave()).toBe(false);
    expect(service.current).toBe(taken);
  });

  it('keeps its empire when the language changes', async () => {
    const taken = service.current;
    root.setAttribute('lang', 'de');
    await vi.waitFor(() => expect(document.querySelector('h1')!.textContent).toBe('Übersicht'));
    expect(carriesSave()).toBe(false);
    expect(service.current).toBe(taken);
  });
});
