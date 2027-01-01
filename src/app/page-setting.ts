import { Signal } from 'signal-polyfill';

/**
 * A yes or no this browser keeps, not the save. The page's head says it before the first paint
 * (index.html), styles.css reads it.
 */
function pageSetting(name: string) {
  const attribute = `data-${name}`;
  const toggled = new Signal.State(0);
  return {
    /** an effect that asks runs again once it changes; a server knows no browser, so it is off there */
    isOn() {
      toggled.get();
      return globalThis.document?.documentElement.getAttribute(attribute) === 'on';
    },
    toggle() {
      const value = this.isOn() ? 'off' : 'on';
      document.documentElement.setAttribute(attribute, value);
      try {
        localStorage.setItem(name, value);
      } catch {
        // a browser that stores nothing keeps the choice until the page is left
      }
      toggled.set(toggled.get() + 1);
    },
  };
}

/** whether the page also shows the buildings that are far off yet */
export const farBuildings = pageSetting('far-buildings');

/** whether the player has the sandbox open, where the deployment offers one (sandbox.ts) */
export const sandbox = pageSetting('sandbox');

/** whether the player may extend a laboratory during a research, which the original refuses (ADR 0028) */
export const interruptions = pageSetting('interruptions');
