import { type Handed, IndexedDBHandover, type SaveHandover } from './save-handover';
import {
  NotFoundError,
  parseSave,
  SessionCorruptError,
  type PhlameSave,
  type SaveStore,
} from '../save-store';

/** where Web Locks are missing: the last change of each save, for the next one to wait for */
const lastChange = new Map<string, Promise<unknown>>();

function revisionIn(stored: unknown): number {
  const revision = Number(stored);
  return Number.isSafeInteger(revision) && revision > 0 ? revision : 0;
}

/**
 * The browser backend of `SaveStore`: one `SaveJSON` per session id in localStorage.
 * All pages of an owner share one origin on static hosting, so the key carries the base
 * path the game is served under - a fork next door keeps its own saves.
 * Chromium shows a localStorage write to other tabs only some time later, even after they got the
 * lock. So every write is handed over as well, and whichever of the two copies has the higher
 * revision is the save (ADR 0022).
 */
export class BrowserSaveStore implements SaveStore {
  /** what the handover held when this page last had the lock, or gave to it since */
  #handed = new Map<string, Handed>();

  constructor(
    private readonly basePath: string = import.meta.env.BASE_URL,
    private readonly handover: SaveHandover = new IndexedDBHandover(basePath),
  ) {}

  keyOf(sid: string) {
    return `phlame:${this.basePath}:${sid}`;
  }

  #revisionKeyOf(sid: string) {
    return `phlame-revision:${this.basePath}:${sid}`;
  }

  /**
   * Run a read-change-write of one save while no other tab does (Web Locks).
   * A page without them, which is any insecure origin but localhost, only waits for itself:
   * two tabs can still order in the same moment there, and the later write wins.
   */
  exclusively<T>(sid: string, change: () => Promise<T>): Promise<T> {
    const key = this.keyOf(sid);
    const upToDate = async () => {
      await this.#lookUp(sid);
      return change();
    };
    const locks = navigator.locks as LockManager | undefined;
    if (locks) return locks.request(key, upToDate) as Promise<T>;
    const turn = (lastChange.get(key) ?? Promise.resolve()).then(upToDate);
    lastChange.set(
      key,
      turn.catch(() => {}),
    );
    return turn;
  }

  /** the stored text itself, to tell whether it is still the same save */
  textOf(sid: string): string | null {
    const handed = this.#handed.get(sid);
    if (handed && revisionIn(handed.revision) > this.#revisionOf(sid)) return handed.text;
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
    await this.#write(sid, JSON.stringify(save));
  }

  async exists(sid: string) {
    return this.textOf(sid) !== null;
  }

  async remove(sid: string) {
    await this.#write(sid, null);
  }

  /**
   * Handed over, the write counts: localStorage may lag behind or be full.
   * @throws when neither takes it; the old save stays then
   */
  async #write(sid: string, text: string | null) {
    const newest = Math.max(this.#revisionOf(sid), revisionIn(this.#handed.get(sid)?.revision));
    const handed = { revision: newest + 1, text };
    const isGiven = await this.handover.give(this.keyOf(sid), handed).then(
      () => true,
      () => false,
    );
    if (isGiven) this.#handed.set(sid, handed);
    try {
      if (text === null) localStorage.removeItem(this.keyOf(sid));
      else localStorage.setItem(this.keyOf(sid), text);
    } catch (e) {
      if (isGiven) return;
      throw e;
    }
    if (!isGiven) this.#handed.delete(sid);
    try {
      // last: whoever sees the revision sees the text it belongs to
      localStorage.setItem(this.#revisionKeyOf(sid), `${handed.revision}`);
    } catch {
      // no room for it: the save counts all the same
    }
  }

  #revisionOf(sid: string): number {
    return revisionIn(localStorage.getItem(this.#revisionKeyOf(sid)));
  }

  async #lookUp(sid: string) {
    const handed = await this.handover.latest(this.keyOf(sid)).catch(() => undefined);
    if (handed) this.#handed.set(sid, handed);
    else this.#handed.delete(sid);
  }
}
