import { render } from 'hono/jsx/dom';
import { injectable, inject, StaticToken } from '@joist/di';
import { I18n } from './i18n';
import { TranslationProvider } from './app.element';
import { Debug } from './debug.element';
import type { ModalElement } from './modal.element';
import type { ImportReady, ImportRefused, SaveFile, SaveFiles, SaveSummary } from './save-file';

/**
 * Remove cookies, disconnecting the session
 */
function logout(reload = false) {
  ['sid', 'empire'].forEach((name) => {
    document.cookie = name + '=;expires=Thu, 01 Jan 1970 00:00:00 GMT';
    if (reload) window.location.reload();
  });
}

/** how a confirmed logout ends the session: cookies here, the stored save in the static build */
export const LOGOUT = new StaticToken<() => void | Promise<void>>('Logout', () => () => logout());

/** null in the served game: its save is on the server, which has no route to hand it out */
export const SAVE_FILES = new StaticToken<SaveFiles | null>('SaveFiles', () => null);

interface SessionDropdownProps {
  t: I18n;
  logout: () => void;
  /** the entries for export and import; without it they are not shown */
  saves?: { exportSave: () => void; chooseFile: () => void; importFile: () => void };
}

const menuItem = 'w-full px-4 py-2 hover:bg-gray-600';

export function SessionDropdown({ t, logout, saves }: SessionDropdownProps) {
  return (
    <>
      <button
        id="sessionDropdown"
        data-dropdown-toggle="dropdown"
        class="w-30 hover:bg-blue-800 focus:ring-4 focus:outline-none focus:ring-blue-600 font-medium rounded-lg text-sm px-5 py-2.5 text-center inline-flex items-center"
        type="button"
      >
        {t('app.session')}{' '}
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

      <div id="dropdown" class="hidden z-10 rounded-lg shadow-gray-100 bg-gray-700">
        <ul class="py-2 text-sm" aria-labelledby="sessionDropdown">
          {saves && (
            <>
              <li>
                <button type="button" class={menuItem} onClick={saves.exportSave}>
                  {t('save.export')}
                </button>
              </li>
              <li>
                <button type="button" class={menuItem} onClick={saves.chooseFile}>
                  {t('save.import')}
                </button>
                <input
                  type="file"
                  accept=".json,application/json"
                  class="hidden"
                  onChange={saves.importFile}
                />
                <p role="alert" class="save-refusal hidden max-w-48 px-4 py-2 text-energy"></p>
                <div class="save-question"></div>
              </li>
            </>
          )}
          <li class="flex">
            <app-modal
              text={t('app.logout')}
              description={t(saves ? 'save.logout.description' : 'app.logout.description')}
              name="logout"
              onSubmit={logout}
              class="w-full hover:bg-gray-600"
            />
          </li>
        </ul>
      </div>
    </>
  );
}

function refusalText(t: I18n, refusal: ImportRefused): string {
  return refusal.refused === 'ahead'
    ? t('save.import.refused.ahead', refusal.ticks)
    : t(`save.import.refused.${refusal.refused}`);
}

function questionText(t: I18n, { stored, imported }: ImportReady): string {
  const summary = ({ empire, commands, tick }: SaveSummary) =>
    t('save.summary', empire, commands, tick);
  return t(
    'save.import.description',
    stored ? summary(stored) : t('save.unreadable'),
    summary(imported),
  );
}

/** app-modal writes its description into the page as markup, and a foreign save names its empire */
function escapeMarkup(text: string): string {
  const element = document.createElement('div');
  element.textContent = text;
  return element.innerHTML;
}

function download({ name, text }: SaveFile) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  link.download = name;
  link.click();
  // a browser may read the address only after the click
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

@injectable()
export class SessionDropdownElement extends HTMLElement {
  #i18n = inject(TranslationProvider);
  logger = inject(Debug);
  #endSession = inject(LOGOUT);
  #saveFiles = inject(SAVE_FILES);

  connectedCallback() {
    const files = this.#saveFiles();
    render(
      SessionDropdown({
        t: this.#i18n().translate,
        logout: this.logout.bind(this),
        saves: files
          ? {
              exportSave: () => void this.#export(files),
              chooseFile: () => this.#fileInput.click(),
              importFile: () => void this.#import(files),
            }
          : undefined,
      }),
      this,
    );
    const button = this.firstElementChild as HTMLButtonElement;
    const dropdown = this.lastElementChild as HTMLDivElement;
    button.onclick = () =>
      dropdown.classList.contains('hidden')
        ? dropdown.classList.remove('hidden')
        : dropdown.classList.add('hidden');
    const selects = dropdown.getElementsByTagName('button');
    this.logger().log('SessionDropdown connected!', this, selects);
  }

  get #fileInput() {
    return this.querySelector<HTMLInputElement>('input[type=file]')!;
  }

  async #export(files: SaveFiles) {
    const file = await files.exportSave();
    if (file) download(file);
  }

  async #import(files: SaveFiles) {
    const [file] = this.#fileInput.files ?? [];
    if (!file) return;
    this.#showRefusal('');
    const t = this.#i18n().translate;
    const proof = await files.proveImport(file);
    // so that choosing the same file again is a change again
    this.#fileInput.value = '';
    if ('refused' in proof) {
      this.#showRefusal(refusalText(t, proof));
      return;
    }
    this.#ask(proof, questionText(t, proof));
  }

  async #replace(asked: ImportReady) {
    const t = this.#i18n().translate;
    try {
      const again = await asked.accept();
      if (again) this.#ask(again, `${t('save.import.changed')} ${questionText(t, again)}`);
      else window.location.reload();
    } catch (e) {
      this.logger().log('[ERROR] Failed to store the imported save', e);
      this.#showRefusal(t('save.import.failed'));
    }
  }

  #showRefusal(message: string) {
    const line = this.querySelector('.save-refusal')!;
    line.textContent = message;
    line.classList.toggle('hidden', !message);
  }

  /** what to ask is known once the file is: the modal is made then, and its own button hidden */
  #ask(ready: ImportReady, question: string) {
    const modal = document.createElement('app-modal') as ModalElement;
    modal.className = 'block [&>.open-modal]:hidden';
    modal.setAttribute('text', this.#i18n().translate('save.import'));
    modal.setAttribute('description', escapeMarkup(question));
    modal.addEventListener('submit', () => void this.#replace(ready));
    this.querySelector('.save-question')!.replaceChildren(modal);
    // a click is what places the modal below its entry, as for logout
    modal.open(new MouseEvent('click'));
  }

  async logout() {
    this.logger().log('Session logging out');
    await this.#endSession()();
  }
}
