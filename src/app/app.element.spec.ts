import { DOMInjector } from '@joist/di';
import { AppElement, TranslationProvider } from './app.element';
import { Debug } from './debug.element';

customElements.define('app-root', AppElement);

class PageDebug extends Debug {
  lines: string[] = [];
  log(...values: unknown[]) {
    this.lines.push(values.join(' '));
  }
}

describe('AppElement', () => {
  let page: DOMInjector;
  let app: AppElement;

  const languageLog = () =>
    (page.inject(Debug) as PageDebug).lines.filter((line) => line.startsWith('App I18n:'));
  const home = () => page.inject(TranslationProvider).translate('nav.home');

  beforeEach(() => {
    page = new DOMInjector({ providers: [[Debug, { use: PageDebug }]] });
    page.attach(document.body);
    app = new AppElement();
  });

  afterEach(() => {
    app.remove();
    page.detach();
  });

  it('should create successfully', () => {
    expect(app).toBeTruthy();
  });

  it('should rerender switching languages', () => {
    document.body.append(app);
    app.setAttribute('lang', 'en');
    app.setAttribute('lang', 'de');
    expect(app.querySelector('h1')!.innerHTML).toContain('Übersicht');
  });

  it('keeps the time slider, or its absence, when the language changes', () => {
    document.body.append(app);
    app.setAttribute('lang', 'en');
    app.setAttribute('lang', 'de');
    expect(app.querySelector('ph-tick')).not.toBeNull();
    expect(app.querySelector('ph-tick-slider')).toBeNull();

    app.append(document.createElement('ph-tick-slider'));
    app.setAttribute('lang', 'en');
    expect(app.querySelector('zeit-ctx ph-tick-slider')).not.toBeNull();
  });

  it('leaves the icon row and the /sum button to the catalog', () => {
    document.body.append(app);
    app.setAttribute('lang', 'en');
    app.setAttribute('lang', 'de');

    expect(app.querySelector('h1')).not.toBeNull();
    expect(app.querySelector('.app-htmx-playground')).toBeNull();
    expect(app.querySelector('[hx-get="/sum"]')).toBeNull();
  });

  it('gives an early language to the page once, and later ones as they come', () => {
    app.setAttribute('lang', 'de');
    document.body.append(app);
    expect(languageLog()).toEqual(['App I18n: de [no update]']);
    expect(home()).toBe('Übersicht');

    app.setAttribute('lang', 'en');
    expect(languageLog().slice(1)).toEqual(['App I18n: en [updated], previously de']);
    expect(home()).toBe('Home');
  });

  it('renders a language that changed twice before it was connected', () => {
    app.setAttribute('lang', 'de');
    app.setAttribute('lang', 'en');
    document.body.append(app);

    expect(app.querySelector('h1')!.innerHTML).toContain('Home');
    expect(languageLog()).toHaveLength(2);
  });

  it('keeps a language that changed while it was out of the page', () => {
    app.setAttribute('lang', 'en');
    document.body.append(app);
    app.remove();
    app.setAttribute('lang', 'de');
    expect(home()).toBe('Home');

    document.body.append(app);
    expect(home()).toBe('Übersicht');
    expect(app.querySelector('h1')!.innerHTML).toContain('Übersicht');
    expect(languageLog()).toHaveLength(2);
  });
});
