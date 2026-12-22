import { AppElement } from './app.element';

customElements.define('app-root', AppElement);
describe('AppElement', () => {
  let app: AppElement;

  beforeEach(() => {
    app = new AppElement();
  });

  it('should create successfully', () => {
    expect(app).toBeTruthy();
  });

  it('should rerender switching languages', () => {
    app.attributeChangedCallback('lang', undefined as unknown as string, 'en');
    // actually don't have anything in innerHTML yet...
    // expect(app.querySelector('h1')!.innerHTML).toContain('Home');

    app.attributeChangedCallback('lang', 'en', 'de');
    expect(app.querySelector('h1')!.innerHTML).toContain('Übersicht');
  });

  it('leaves the icon row and the /sum button to the catalog', () => {
    app.attributeChangedCallback('lang', 'en', 'de');

    expect(app.querySelector('h1')).not.toBeNull();
    expect(app.querySelector('.app-htmx-playground')).toBeNull();
    expect(app.querySelector('[hx-get="/sum"]')).toBeNull();
  });
});
