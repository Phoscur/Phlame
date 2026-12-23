import {
  NotFoundError,
  parseSave,
  SessionCorruptError,
  type PhlameSave,
  type SaveStore,
} from '../save-store';

/** where Web Locks are missing: the last change of each save, for the next one to wait for */
const lastChange = new Map<string, Promise<unknown>>();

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

  /**
   * Run a read-change-write of one save while no other tab does (Web Locks).
   * A page without them, which is any insecure origin but localhost, only waits for itself:
   * two tabs can still order in the same moment there, and the later write wins.
   */
  exclusively<T>(sid: string, change: () => Promise<T>): Promise<T> {
    const key = this.keyOf(sid);
    const locks = navigator.locks as LockManager | undefined;
    if (locks) return locks.request(key, change) as Promise<T>;
    const turn = (lastChange.get(key) ?? Promise.resolve()).then(change);
    lastChange.set(
      key,
      turn.catch(() => {}),
    );
    return turn;
  }

  /** the stored text itself, to tell whether it is still the same save */
  textOf(sid: string): string | null {
    return localStorage.getItem(this.keyOf(sid));
  }

  async load(sid: string): Promise<PhlameSave> {
    const key = this.keyOf(sid);
    const text = this.textOf(sid);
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
    return this.textOf(sid) !== null;
  }

  async remove(sid: string) {
    localStorage.removeItem(this.keyOf(sid));
  }
}
