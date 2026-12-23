/** what was written last: the save's text, or null once it was removed */
export interface Handed {
  revision: number;
  text: string | null;
}

/** Tells the next tab that gets the lock what the one before it wrote */
export interface SaveHandover {
  give(key: string, handed: Handed): Promise<void>;
  latest(key: string): Promise<Handed | undefined>;
}

const HANDOVER = 'handover';

/** IndexedDB orders its transactions across tabs, which localStorage does not */
export class IndexedDBHandover implements SaveHandover {
  constructor(private readonly basePath: string) {}

  async give(key: string, handed: Handed): Promise<void> {
    await this.#transact('readwrite', (store) => store.put(handed, key));
  }

  latest(key: string): Promise<Handed | undefined> {
    return this.#transact('readonly', (store) => store.get(key));
  }

  async #transact<T>(
    mode: IDBTransactionMode,
    ask: (store: IDBObjectStore) => IDBRequest<T>,
  ): Promise<T> {
    const db = await this.#open();
    try {
      return await new Promise<T>((resolve, reject) => {
        const transaction = db.transaction(HANDOVER, mode);
        const request = ask(transaction.objectStore(HANDOVER));
        transaction.oncomplete = () => resolve(request.result);
        transaction.onabort = () => reject(transaction.error);
      });
    } finally {
      db.close();
    }
  }

  #open(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      const opening = indexedDB.open(`phlame:${this.basePath}`, 1);
      opening.onupgradeneeded = () => opening.result.createObjectStore(HANDOVER);
      opening.onsuccess = () => resolve(opening.result);
      opening.onerror = () => reject(opening.error);
      opening.onblocked = () => {
        opening.onsuccess = () => opening.result.close();
        reject(new Error('The handover is blocked'));
      };
    });
  }
}
