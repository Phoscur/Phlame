import { inject, injectable } from '@joist/di';
import type { FC } from 'hono/jsx';
import { I18n } from './i18n';
import { TranslationProvider } from './app.element';
import { Debug } from './debug.element';
import { BubblesIcon, CrystallineIcon, EnergyIcon, MetallicIcon } from './icons.svg';
import { EconomyService, ProductionTable, ResourceIdentifier } from './engine';
import { Zeitgeber } from './signals/zeitgeber';

/**
 * Meaningfully shorten the display of big resource amounts
 * thank you Gemini
 */
function abbreviateAmount(t: I18n, amount: number, rate: number): string {
  const floor = (num: number, digits = 0) => {
    const factor = Math.pow(10, digits);
    return Math.floor(num * factor) / factor;
  };

  const written = (num: number, digits = 0) =>
    num.toLocaleString(t('number.locale'), {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    });

  if (amount < 1000000) {
    return written(floor(amount));
  }

  const absAmount = Math.abs(amount);
  const absRate = Math.abs(rate);

  let decimals = 1;
  if (absRate > 0) {
    // Calculate how many decimal places are needed to see the rate change
    const divisor = absAmount >= 1e9 ? 1e9 : 1e6;
    const scaledRate = absRate / divisor;
    if (scaledRate > 0) {
      // Add 1 to the result of log10 to ensure visibility of the change
      decimals = Math.max(decimals, Math.ceil(-Math.log10(scaledRate)) + 1);
    }
  }
  // Cap decimals to a reasonable number
  decimals = Math.min(decimals, 5);

  if (amount < 1000000000) {
    const value = floor(amount / 1000000, decimals);
    return written(value, decimals) + 'M';
  }

  const value = floor(amount / 1000000000, decimals);
  return written(value, decimals) + 'G';
}

interface ResourceProps {
  t: I18n;
  amount: number;
  rate: number;
}

export const resourceMetallicToJSX: FC<ResourceProps> = ({ t, amount, rate }) => (
  <>
    <span
      class="min-w-16 bg-metallic-dark text-metallic inline-flex items-center rounded-md px-3 py-2 text-sm font-semibold
              shadow-sm ring-1 ring-inset ring-metallic tracking-tight"
    >
      <MetallicIcon className="-ml-0.5 mr-1.5 h-5 w-5" />
      <span class="resource-amount font-mono">{abbreviateAmount(t, amount, rate)}</span>
      <span class="resource-rate hidden">{rate}</span>
    </span>
  </>
);
export const resourceCrystallineToJSX: FC<ResourceProps> = ({ t, amount, rate }) => (
  <>
    <span
      class="min-w-16 bg-crystalline-dark text-crystalline-light inline-flex items-center rounded-md px-3 py-2 text-sm font-semibold
              shadow-sm ring-1 ring-inset ring-crystalline tracking-wide"
    >
      <CrystallineIcon className="-ml-0.5 mr-1.5 h-5 w-5 text-crystalline-dark" />
      <span class="resource-amount font-mono">{abbreviateAmount(t, amount, rate)}</span>
      <span class="resource-rate hidden">{rate}</span>
    </span>
  </>
);
export const resourceBubblesToJSX: FC<ResourceProps> = ({ t, amount, rate }) => (
  <>
    <span
      class="min-w-16 bg-liquid-dark text-liquid inline-flex items-center rounded-md px-3 py-2 text-sm font-semibold
      shadow-sm ring-1 ring-inset ring-liquid"
    >
      <BubblesIcon className="-ml-0.5 mr-1.5 h-5 w-5" />
      <span class="resource-amount font-mono">{abbreviateAmount(t, amount, rate)}</span>
      <span class="resource-rate hidden">{rate}</span>
    </span>
  </>
);

export const resourceEnergyToJSX: FC<ResourceProps> = ({ amount, rate }) => {
  const limit = amount;
  return (
    <>
      <span
        class="bg-energy-dark text-energy-secondary inline-flex items-center rounded-md px-3 py-2 text-sm font-semibold
              shadow-sm ring-1 ring-inset ring-energy"
      >
        <EnergyIcon className="-ml-0.5 mr-1.5 h-5 w-5 text-energy-dark" />
        <span class="energy-rate">{rate}</span>/<span class="energy-limit">{limit}</span>
      </span>
    </>
  );
};

export const resourceRenderMap: Record<ResourceIdentifier, FC<ResourceProps>> = {
  metallic: resourceMetallicToJSX,
  crystalline: resourceCrystallineToJSX,
  liquid: resourceBubblesToJSX,
  energy: resourceEnergyToJSX,
  null: () => <>Null</>,
} as const;

export const resourcesToJSX: FC<{ t: I18n; productionTable: ProductionTable }> = (
  { t, productionTable }, // TODO! more or less width per screensize? w-*
) => (
  <>
    <div class="w-64 flex flex-wrap justify-end">
      {productionTable.map(([type, rate, amount, max, min]) => (
        <>
          <span class="ml-2 mb-2">
            <ph-resource
              type={type}
              amount={amount}
              rate={rate}
              max={max}
              min={min}
              class="min-w-32"
            >
              {resourceRenderMap[type]({ t, amount, rate })}
            </ph-resource>
          </span>
        </>
      ))}
    </div>
  </>
);

@injectable()
export class ResourceElement extends HTMLElement {
  public static observedAttributes = ['type', 'amount', 'rate', 'min', 'max'];
  #i18n = inject(TranslationProvider);
  #connected = false;

  connectedCallback() {
    this.#connected = true;
  }

  get amountElement(): Element | null {
    return (
      this.getElementsByClassName('resource-amount').item(0) ??
      this.getElementsByClassName('energy-limit').item(0)
    );
  }

  get rateElement(): Element | null {
    return (
      this.getElementsByClassName('resource-rate').item(0) ??
      this.getElementsByClassName('energy-rate').item(0)
    );
  }

  attributeChangedCallback(name: string, _oldValue: string, newValue: string) {
    // asked before it is connected, the injector hands out a translator of its own, in English
    if (!this.#connected) return;
    if ('amount' === name && this.amountElement) {
      const rate = Number(this.getAttribute('rate') ?? '0');
      this.amountElement.innerHTML = abbreviateAmount(
        this.#i18n().translate,
        Number(newValue),
        rate,
      );
    }
    if ('rate' === name && this.rateElement) {
      this.rateElement.innerHTML = Number(newValue).toLocaleString();
    }
  }
}

@injectable()
export class ResourcesElement extends HTMLElement {
  public static observedAttributes = [];
  #logger = inject(Debug);
  //#i18n = inject(TranslationProvider);
  #zeit = inject(Zeitgeber);
  #economy = inject(EconomyService);
  #cleanup = () => {};

  get resourcesElements(): HTMLCollection {
    return this.getElementsByTagName('ph-resource');
  }

  connectedCallback() {
    const zeit = this.#zeit();
    const eco = this.#economy();

    const c = new zeit.Computed(() => {
      //if (zeit.holdingTick) return eco.production;
      const _tick = zeit.tick;
      return eco.current.productionTable;
    });

    this.#cleanup = zeit.effect(() => {
      //if (zeit.holdingTick) return;
      const production = c.get();
      this.#logger().trace('Resources update:', production);
      this.update(production);
    });
  }

  disconnectedCallback() {
    this.#cleanup();
    this.#logger().log('ResourcesElement disconnected!');
  }

  update(table: ProductionTable) {
    for (let i = 0; i < table.length; i++) {
      const [_t, _rate, amount, _max, _min] = table[i];
      this.setResourceAmount(i, amount);
    }
    // TODO (re-)render the other attributes or everything:
    // this.innerHTML = raw(resourcesToJSX(this.#i18n().translate, table));
  }

  setResourceAmount(index: number, amount: number) {
    const el = this.resourcesElements[index];
    const attr = el.attributes.getNamedItem('amount');
    if (!attr) return;
    attr.value = `${amount}`;
    el.attributes.setNamedItem(attr);
  }
}
