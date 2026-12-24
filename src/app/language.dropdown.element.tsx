import { raw } from 'hono/html';
import { appearances, connectAppearanceSelect } from './appearance';
import { Language, languages, useTranslations } from './i18n';

const label = 'block text-sm text-muted';
const select =
  'mt-1 block min-h-11 w-full rounded border border-edge bg-panel px-2 text-base text-ink hover:bg-hover';

export function LanguageSelect({ currentLanguage }: { currentLanguage: Language }) {
  const t = useTranslations(currentLanguage);
  return (
    <div class="grid grid-cols-2 gap-3 lg:grid-cols-1">
      <label class={label}>
        {t('app.language')}
        <select name="language" class={select}>
          {Object.entries(languages).map(([language, name]) => (
            <option value={language} selected={language === currentLanguage}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <label class={label}>
        {t('app.appearance')}
        <select name="appearance" class={select}>
          {appearances.map((appearance) => (
            <option value={appearance}>{t(`app.appearance.${appearance}`)}</option>
          ))}
        </select>
      </label>
    </div>
  );
}

const languageChoiceIn = (root: ParentNode) =>
  root.querySelector<HTMLSelectElement>('select[name=language]')!;

export class LanguageSelectDropdownElement extends HTMLElement {
  connectedCallback() {
    const currentLanguage = this.getAttribute('language') as Language;
    if (!this.firstElementChild) this.innerHTML = raw(LanguageSelect({ currentLanguage }));
    connectAppearanceSelect(this.querySelector('select[name=appearance]')!);
    const choice = languageChoiceIn(this);
    choice.value = currentLanguage;
    choice.onchange = () => this.#speak(choice.value);
  }

  #speak(language: string) {
    const root = this.closest('app-root');
    if (!root) throw new Error('APP-ROOT not found!');
    document.cookie = 'lang=' + language;
    // this renders the page anew, and with it another one of these
    root.setAttribute('lang', language);
    languageChoiceIn(root).focus();
  }
}
