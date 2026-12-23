import { afterEach, describe, expect, it } from 'vite-plus/test';
import { ModalElement } from './modal.element';

describe('app-modal opened before it is on the page', () => {
  customElements.define('app-modal', ModalElement);

  afterEach(() => document.body.replaceChildren());

  const backdropIsHidden = () =>
    document.querySelector('app-modal .backdrop')!.classList.contains('hidden');

  it('remembers open until it connects, then shows open', () => {
    const errors: string[] = [];
    const collect = (event: ErrorEvent) => {
      event.preventDefault();
      errors.push(event.message);
    };
    window.addEventListener('error', collect);
    const modal = document.createElement('app-modal');
    modal.setAttribute('open', '');
    document.body.append(modal);
    window.removeEventListener('error', collect);

    expect(errors).toEqual([]);
    expect(backdropIsHidden()).toBe(false);
  });

  it('shows open when the page markup already carries it', () => {
    document.body.innerHTML = '<app-modal open></app-modal>';
    expect(backdropIsHidden()).toBe(false);
  });

  it('stays closed without open', () => {
    document.body.innerHTML = '<app-modal></app-modal>';
    expect(backdropIsHidden()).toBe(true);
  });
});
