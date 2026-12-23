import { raw } from 'hono/html';
import { appearances, connectAppearanceButtons } from './appearance';
import { Language, languages, useTranslations } from './i18n';

export function LanguageSelect({ currentLanguage }: { currentLanguage: Language }) {
  const t = useTranslations(currentLanguage);
  return (
    <>
      <button
        id="languageSelect"
        data-dropdown-toggle="dropdown"
        class="w-30 hover:bg-hover focus:ring-4 focus:outline-none focus:ring-focus font-medium rounded-lg text-sm px-5 py-2.5 text-center inline-flex items-center"
        type="button"
      >
        {languages[currentLanguage]}{' '}
        <svg
          class="w-2.5 h-2.5 ms-3"
          aria-hidden="true"
          xmlns="http://www.w3.org/2000/svg"
          fill="none"
          viewBox="0 0 10 6"
        >
          <path
            stroke="currentColor"
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="2"
            d="m1 1 4 4 4-4"
          />
        </svg>
      </button>

      <div id="dropdown" class="hidden z-10 rounded-lg bg-panel ring-1 ring-edge">
        <ul class="py-2 text-sm" aria-labelledby="languageSelect">
          {Object.keys(languages)
            .filter((l) => l !== currentLanguage)
            .map((l) => (
              <>
                <li class="flex">
                  <button class="w-full py-2 hover:bg-hover" data-value={l}>
                    {languages[l as Language]}
                  </button>
                </li>
              </>
            ))}
        </ul>
        <div class="py-2 text-sm" role="group" aria-label={t('app.appearance')}>
          {appearances.map((appearance) => (
            <button
              type="button"
              class="w-full py-2 hover:bg-hover aria-pressed:bg-hover aria-pressed:underline"
              data-appearance-choice={appearance}
            >
              {t(`app.appearance.${appearance}`)}
            </button>
          ))}
        </div>
      </div>
    </>
  );
}
// dropdown code derived from https://flowbite.com/docs/components/dropdowns/

export class LanguageSelectDropdownElement extends HTMLElement {
  connectedCallback() {
    const currentLanguage = this.getAttribute('language') as Language;
    this.innerHTML = raw(LanguageSelect({ currentLanguage }));
    const button = this.firstElementChild as HTMLButtonElement;
    const dropdown = this.lastElementChild as HTMLDivElement;
    button.onclick = () =>
      dropdown.classList.contains('hidden')
        ? dropdown.classList.remove('hidden')
        : dropdown.classList.add('hidden');
    connectAppearanceButtons(this);
    const selects = dropdown.querySelectorAll<HTMLElement>('button[data-value]');
    for (const select of selects) {
      select.onclick = () => {
        const parent = this.appRootParent;
        const attr = parent.attributes.getNamedItem('lang');
        const val = select.attributes.getNamedItem('data-value')?.value;
        if (!attr || !val) return;
        attr.value = val;
        // save to cookie
        document.cookie = 'lang=' + attr.value;
        // save to app-root triggering a rerender
        parent.attributes.setNamedItem(attr);
      };
    }
    // console.log('LanguageSelect connected!', this, parent);
  }

  get appRootParent(): HTMLElement {
    let parent = this.parentNode?.parentElement;
    while ((parent = parent?.parentElement)) {
      if ('APP-ROOT' === parent.tagName) {
        return parent;
      }
    }
    // return this.parentNode?.parentElement?.parentElement?.parentElement!;
    throw new Error('APP-ROOT not found!');
  }
}
