import {
  NotFoundError,
  parseSave,
  SessionCorruptError,
  type PhlameSave,
  type SaveStore,
} from '../save-store';

/**
 * The browser backend of `SaveStore`: one `SaveJSON` per session id in localStorage.
 * All pages of an owner share one origin on static hosting, so the key carries the base
 * path the game is served under - a fork next door keeps its own saves.
 */
export class BrowserSaveStore implements SaveStore {
  constructor(private readonly basePath: string = import.meta.env.BASE_URL) {}

  keyOf(sid: string) {
    return `phlame:${this.basePath}:${sid}`;
  }

  async load(sid: string): Promise<PhlameSave> {
    const key = this.keyOf(sid);
    const text = localStorage.getItem(key);
    if (text === null) {
      throw new NotFoundError(`Not found: ${key}`);
    }
    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch (e) {
      throw new SessionCorruptError(`Session corrupt: ${key} - ${e}`);
    }
    return parseSave(json, key);
  }

  async save(sid: string, save: PhlameSave) {
    localStorage.setItem(this.keyOf(sid), JSON.stringify(save));
  }

  async exists(sid: string) {
    return localStorage.getItem(this.keyOf(sid)) !== null;
  }

  async remove(sid: string) {
    localStorage.removeItem(this.keyOf(sid));
  }
}
