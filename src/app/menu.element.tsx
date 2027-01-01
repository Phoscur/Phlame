import { pace } from './engine/phelopments';
import type { I18n, Language } from './i18n';
import { EyeIcon, SwitchIcon } from './icons.svg';
import { LanguageSelect } from './language.dropdown.element';
import { menuFillsTheScreen, menuIsOpen, setMenu, watchMenu } from './menu';
import { farBuildings, interruptions, sandbox } from './page-setting';
import type { TickSliderElement } from './tick/slider.element';

interface MenuProps {
  t: I18n;
  language: Language;
  /** whether this deployment offers the sandbox (sandbox.ts) */
  offersSandbox?: boolean;
}

const link = 'flex min-h-11 items-center rounded px-3 hover:bg-hover';

/** how fast this universe goes, beside the original */
const Pace = ({ t }: { t: I18n }) => (
  <dl class="menu-pace tabular-nums">
    {(['building', 'research'] as const).map((of) => (
      <div class="flex justify-between">
        <dt>{t(`pace.${of}`)}</dt>
        <dd class="font-mono text-ink">×{pace[of]}</dd>
      </div>
    ))}
  </dl>
);

export const Menu = ({ t, language, offersSandbox }: MenuProps) => (
  <>
    <button
      type="button"
      class="menu-toggle fixed left-1 top-1.5 z-50 grid size-11 place-items-center rounded hover:bg-hover"
      aria-label={t('app.menu')}
      aria-controls="menu"
    >
      <svg
        class="size-6"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        aria-hidden="true"
      >
        <path class="menu-open:hidden" d="M4 6h16M4 12h16M4 18h16" />
        <path class="hidden menu-open:block" d="M6 6l12 12M18 6L6 18" />
      </svg>
    </button>
    <nav
      id="menu"
      aria-label={t('app.menu')}
      class="fixed inset-y-0 left-0 z-40 hidden w-full flex-col gap-4 overflow-y-auto border-rule bg-panel px-4 pb-4 has-[app-modal[open]]:z-60 menu-open:flex lg:w-60 lg:border-r"
    >
      <p class="flex h-14 shrink-0 items-center pl-10 font-display text-xl" aria-hidden="true">
        Phlame
      </p>
      <ul>
        <li>
          <a href="#planet" class={link}>
            {t('nav.planet')}
          </a>
        </li>
        <li class="flex">
          <a href="#buildings" class={`${link} grow`}>
            {t('nav.buildings')}
          </a>
          <button
            type="button"
            aria-pressed="false"
            aria-label={t('nav.buildings.far')}
            title={t('nav.buildings.far')}
            class="far-buildings-toggle group grid size-11 shrink-0 place-items-center rounded text-muted hover:bg-hover aria-pressed:text-action"
          >
            <EyeIcon className="size-6" />
          </button>
        </li>
        <li>
          <a href="#technologies" class={link}>
            {t('nav.technologies')}
          </a>
        </li>
      </ul>
      <app-i18n-select language={language} class="block border-t border-rule pt-4">
        <LanguageSelect currentLanguage={language} />
      </app-i18n-select>
      <app-session class="block border-t border-rule pt-4" />
      <div class="mt-auto space-y-1 border-t border-rule pt-3 text-sm text-muted">
        {offersSandbox && (
          <>
            <button
              type="button"
              aria-pressed="false"
              class="sandbox-toggle group -mx-3 flex min-h-11 w-[calc(100%+1.5rem)] items-center justify-between rounded px-3 text-base text-ink hover:bg-hover"
            >
              {t('nav.sandbox')}
              <SwitchIcon className="size-7 text-muted group-aria-pressed:text-action" />
            </button>
            <ph-tick-slider class="menu-sandbox block" />
          </>
        )}
        <button
          type="button"
          aria-pressed="false"
          class="interruptions-toggle group -mx-3 flex min-h-11 w-[calc(100%+1.5rem)] items-center justify-between gap-2 rounded px-3 text-left text-ink hover:bg-hover"
        >
          {t('nav.interruptions')}
          <SwitchIcon className="size-7 shrink-0 text-muted group-aria-pressed:text-action" />
        </button>
        <Pace t={t} />
        <app-clock class="block" />
        <ph-tick class="block" />
      </div>
    </nav>
  </>
);

export class MenuElement extends HTMLElement {
  #stopWatching = () => {};

  get #toggle() {
    return this.querySelector<HTMLElement>('.menu-toggle')!;
  }

  get #page() {
    return this.parentElement?.querySelector<HTMLElement>('main');
  }

  connectedCallback() {
    this.addEventListener('click', this.#clicked);
    document.addEventListener('keydown', this.#keyPressed);
    this.#stopWatching = watchMenu(this.#show);
    this.#show();
  }

  disconnectedCallback() {
    this.removeEventListener('click', this.#clicked);
    document.removeEventListener('keydown', this.#keyPressed);
    this.#stopWatching();
  }

  #show = () => {
    for (const [toggle, setting] of [
      ['.far-buildings-toggle', farBuildings],
      ['.sandbox-toggle', sandbox],
      ['.interruptions-toggle', interruptions],
    ] as const)
      this.querySelector(toggle)?.setAttribute('aria-pressed', `${setting.isOn()}`);
    this.#toggle.setAttribute('aria-expanded', `${menuIsOpen()}`);
    this.#page?.toggleAttribute('inert', menuIsOpen() && menuFillsTheScreen());
  };

  #clicked = (event: Event) => {
    const target = event.target as HTMLElement;
    if (target.closest('.menu-toggle')) {
      setMenu(!menuIsOpen());
      // not every browser focuses a button that is clicked
      this.#toggle.focus();
    } else if (target.closest('.far-buildings-toggle')) {
      farBuildings.toggle();
      this.#show();
    } else if (target.closest('.sandbox-toggle')) {
      sandbox.toggle();
      if (!sandbox.isOn())
        this.querySelector<TickSliderElement>('ph-tick-slider')!.returnToThePresent();
      this.#show();
    } else if (target.closest('.interruptions-toggle')) {
      interruptions.toggle();
      this.#show();
    } else if (target.closest('a') && menuFillsTheScreen()) {
      setMenu(false);
      this.#show();
    }
  };

  #keyPressed = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || event.defaultPrevented || !menuIsOpen()) return;
    if (!menuFillsTheScreen() && !this.contains(document.activeElement)) return;
    setMenu(false);
    this.#toggle.focus();
  };
}
