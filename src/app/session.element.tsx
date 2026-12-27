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

interface SessionMenuProps {
  t: I18n;
  logout: () => void;
  /** the entries for export and import; without it they are not shown */
  saves?: { exportSave: () => void; chooseFile: () => void; importFile: () => void };
}

const menuItem = 'min-h-11 w-full rounded px-3 text-left hover:bg-hover';

export function SessionMenu({ t, logout, saves }: SessionMenuProps) {
  return (
    <>
      <h2 class="text-sm text-muted">{t('app.session')}</h2>
      <ul aria-label={t('app.session')}>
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
              <p role="alert" class="save-refusal hidden px-3 py-2 text-sm text-accent"></p>
              <div class="save-question"></div>
            </li>
          </>
        )}
        <li>
          <app-modal
            text={t('app.logout')}
            description={t(saves ? 'save.logout.description' : 'app.logout.description')}
            name="logout"
            onSubmit={logout}
            class="block"
          />
        </li>
      </ul>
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

export function download({ name, text }: SaveFile) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  link.download = name;
  link.click();
  // a browser may read the address only after the click
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

@injectable()
export class SessionElement extends HTMLElement {
  #i18n = inject(TranslationProvider);
  logger = inject(Debug);
  #endSession = inject(LOGOUT);
  #saveFiles = inject(SAVE_FILES);

  connectedCallback() {
    const files = this.#saveFiles();
    render(
      SessionMenu({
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
    this.logger().log('Session connected!');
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
    modal.open();
  }

  async logout() {
    this.logger().log('Session logging out');
    await this.#endSession()();
  }
}
