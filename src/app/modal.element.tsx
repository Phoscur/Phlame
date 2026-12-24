import { inject, injectable } from '@joist/di';
import { TranslationProvider } from './app.element';

@injectable()
export class ModalElement extends HTMLElement {
  public static observedAttributes = ['open'];
  #i18n = inject(TranslationProvider);
  #opener: Element | null = null;

  get modal(): HTMLElement {
    return this.querySelector('.modal')!;
  }
  get backdrop(): HTMLElement {
    return this.querySelector('.backdrop')!;
  }

  connectedCallback() {
    this.render();

    this.querySelector('.open-modal')!.addEventListener('click', () => this.open());

    this.backdrop.addEventListener('click', (e) => {
      if (e.target === e.currentTarget) this._fire('cancel', { reason: 'backdrop' });
    });

    this.querySelector('.submit')!.addEventListener('click', () => {
      this._fire('submit', { confirmed: true });
    });

    this.querySelector('.cancel')!.addEventListener('click', () => {
      this._fire('cancel', { reason: 'button' });
    });

    this.modal.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      // the menu around it stays open
      e.preventDefault();
      this._fire('cancel', { reason: 'escape' });
    });

    this.updateVisibility();
  }
  attributeChangedCallback() {
    this.updateVisibility();
  }

  render() {
    const t = this.#i18n().translate;

    const text = this.getAttribute('text');
    const description = this.getAttribute('description');

    this.innerHTML = `
      <button type="button" class="open-modal min-h-11 w-full rounded px-3 text-left hover:bg-hover">${text}</button>
      <div class="backdrop hidden fixed top-0 left-0 w-full h-full bg-veil justify-center items-center">
        <div class="modal bg-panel text-ink p-5 rounded shadow-md w-auto max-w-sm">
          <h3 class="font-display">${text}</h3>
          <p>${description}</p>
          <div class="actions flex justify-end gap-2 mt-5">
            <button type="button" class="submit min-h-11 rounded px-4 text-action ring-1 ring-inset ring-edge hover:bg-hover">${t('app.confirm')}</button>
            <button type="button" class="cancel min-h-11 rounded px-4 text-action ring-1 ring-inset ring-edge hover:bg-hover">${t('app.cancel')}</button>
          </div>
        </div>
      </div>
    `;
  }

  _fire(type: 'submit' | 'cancel', detail: unknown) {
    this.dispatchEvent(new CustomEvent(type, { bubbles: true, composed: true, detail }));
    this.close();
  }

  updateVisibility() {
    const renderedBackdrop = this.querySelector('.backdrop');
    renderedBackdrop?.classList.toggle('hidden', !this.hasAttribute('open'));
  }

  open() {
    this.#opener = document.activeElement;
    this.setAttribute('open', '');
    this.querySelector<HTMLElement>('.cancel')!.focus();
  }

  close() {
    this.removeAttribute('open');
    if (this.#opener instanceof HTMLElement) this.#opener.focus();
    this.#opener = null;
  }
}
