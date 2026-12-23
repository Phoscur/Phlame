import { inject, injectable, StaticToken } from '@joist/di';
import { ActionTypes, type ID, type LogEntryJSON } from '@phlame/engine';
import { parseSave, SessionCorruptError, type PhlameSave } from '../../save-store';
import { Debug } from '../debug.element';
import {
  type ImportReady,
  type ImportRefused,
  proveSave,
  readSaveFile,
  type SaveFile,
  SaveFileError,
  type SaveFiles,
  type SaveSummary,
  summaryOf,
} from '../save-file';
import { BrowserSaveStore } from '../save-store.browser';
import { type Zeit, Zeitgeber } from '../signals/zeitgeber';
import { type EmpireEntity, EngineFactory } from './factory';
import { empireID, generateID, phlameID } from './ids';
import { phormulae } from './phelopments';
import {
  EmpireService,
  emptyEmpire,
  fromGenesis,
  genesisFor,
  type OrderCommand,
  type OrderPort,
} from './services';

/** a browser holds one save per game; the id is the store's key, not a secret */
export const BROWSER_SID = 'current';

/** shows what is stored now, after another tab began or imported another game */
export const SHOW_ANEW = new StaticToken<() => void>(
  'ShowAnew',
  () => () => window.location.reload(),
);

type EmpireSave = PhlameSave['empire'];

function empireIn(text: string | null): EmpireSave | null {
  try {
    return parseSave(JSON.parse(text ?? ''), BROWSER_SID).empire;
  } catch {
    return null;
  }
}

export interface StartedSession extends Zeit {
  empire: EmpireEntity;
  /** the stored save could not be loaded: it stays where it is until the player logs out */
  sessionLost: boolean;
}

/**
 * The static build's counterpart of `EngineService` and the actions route (ADR 0010).
 * The stored empire stays as lazy as the server's: it only advances when a command is
 * ordered, so the observed frontier (ADR 0020) means the same in both.
 * Other tabs play the same save: whatever reads and then writes it does so under the store's
 * lock. Their orders reach this page's empire the way its own do; only another game than the
 * one it shows makes the page start anew.
 * Not part of the engine barrel: it brings zod, which the served client does without.
 */
@injectable()
export class BrowserSession implements OrderPort, SaveFiles {
  #logger = inject(Debug);
  #saves = inject(BrowserSaveStore);
  #engine = inject(EngineFactory);
  #zeit = inject(Zeitgeber);
  #showAnew = inject(SHOW_ANEW);
  #shown = inject(EmpireService);
  /** the stored text this page shows, null after it dropped the save */
  #seen: string | null = null;

  /** the timeline a server without a zeit.json starts at */
  get time(): Zeit {
    return this.#zeit().sinceEpoch;
  }

  /** Load the stored empire, or birth one if nothing is stored */
  start(): Promise<StartedSession> {
    return this.#saves().exclusively(BROWSER_SID, async () => {
      const time = this.time;
      try {
        const stored = await this.#saves().exists(BROWSER_SID);
        const { empire } = stored ? await this.#load() : await this.#birth(time.tick);
        return { ...time, empire, sessionLost: false };
      } catch (e) {
        this.#logger().log('[ERROR] Failed to load the stored save', e);
        const empire = emptyEmpire('Preset', 'defaultPhlame', time.tick);
        return { ...time, empire, sessionLost: true };
      } finally {
        this.#seen = this.#saves().textOf(BROWSER_SID);
      }
    });
  }

  /** Play along with the other tabs: `storage` fires in all but the one that wrote */
  watch() {
    const catchUp = () =>
      void this.#saves().exclusively(BROWSER_SID, async () => {
        if (!this.#playAlong()) this.#showAnew()();
      });
    const key = this.#saves().keyOf(BROWSER_SID);
    window.addEventListener('storage', (event) => {
      if (event.key === key || event.key === null) catchUp();
    });
    // a page the browser kept for the back button heard nothing meanwhile
    window.addEventListener('pageshow', (event) => {
      if (event.persisted) catchUp();
    });
    catchUp(); // the time since start()
  }

  /**
   * Take in what other tabs have ordered since this page last looked. Runs under the lock.
   * @returns whether the page shows the stored game now
   */
  #playAlong(): boolean {
    if (!this.#changedElsewhere) return true;
    const text = this.#saves().textOf(BROWSER_SID);
    const [seen, stored] = [empireIn(this.#seen), empireIn(text)];
    if (!seen || !stored || stored.id !== this.#shown().current.id) return false;
    const news = stored.log.slice(seen.log.length);
    if (!this.#isReached(stored, seen, news)) return false;
    this.#shown().follow(news);
    this.#seen = text;
    return true;
  }

  /**
   * An order moves the stored empire to its own tick and no further. A snapshot that orders alone
   * do not lead to was put there by an import, even if it is the same empire.
   */
  #isReached(stored: EmpireSave, seen: EmpireSave, orders: LogEntryJSON[]): boolean {
    try {
      const reached = this.#engine()
        .createEmpire(seen)
        .applyLog(orders, orders.at(-1)?.tick ?? 0);
      return JSON.stringify(reached) === JSON.stringify(stored);
    } catch {
      return false;
    }
  }

  get #changedElsewhere(): boolean {
    return this.#saves().textOf(BROWSER_SID) !== this.#seen;
  }

  /** the same rules as `POST /empires/:eid/entities/:id/actions`, see src/actions.ts */
  order(empireId: ID, planetId: ID, command: OrderCommand): Promise<LogEntryJSON> {
    return this.#saves().exclusively(BROWSER_SID, async () => {
      if (!this.#playAlong()) {
        this.#showAnew()();
        throw new Error('Empire mismatch: the page does not show the stored game');
      }
      return this.#order(empireId, planetId, command);
    });
  }

  async #order(empireId: ID, planetId: ID, command: OrderCommand): Promise<LogEntryJSON> {
    const { save, empire } = await this.#load();
    if (empire.id !== empireId) {
      throw new Error(`Empire mismatch: ${empire.id} is stored, not ${empireId}`);
    }
    const planet = empire.entity(planetId);
    const at = Math.min(command.at, this.time.tick);
    const entry =
      command.type === 'cancel'
        ? empire.cancel(command.payload.action, planet, at)
        : empire.enqueue(ActionTypes.UPDATE, command.payload, [planet], at);
    await this.#saves().save(BROWSER_SID, { ...save, empire: empire.toJSON() });
    this.#seen = this.#saves().textOf(BROWSER_SID);
    return entry;
  }

  /**
   * Drop the save this page shows for good. One that another tab changed or began stays: the
   * player confirmed without having seen it. Either way the page has to be shown anew.
   */
  logout(): Promise<void> {
    return this.#saves().exclusively(BROWSER_SID, async () => {
      if (this.#changedElsewhere) return;
      await this.#saves().remove(BROWSER_SID);
      this.#seen = null;
    });
  }

  /** the stored text itself: a save that cannot be loaded may still be repaired by hand */
  exportSave(): Promise<SaveFile | null> {
    return this.#saves().exclusively(BROWSER_SID, async () => {
      const text = this.#saves().textOf(BROWSER_SID);
      if (text === null) return null;
      const summary = await this.#storedSummary();
      const name = summary ? `${summary.empire}-${summary.tick}` : 'broken-save';
      return { name: `phlame-${name}.json`, text };
    });
  }

  async proveImport(file: Pick<Blob, 'size' | 'text'>): Promise<ImportReady | ImportRefused> {
    try {
      const save = proveSave(await readSaveFile(file), this.#engine(), this.time.tick);
      return await this.#saves().exclusively(BROWSER_SID, () => this.#askToReplace(save));
    } catch (e) {
      if (!(e instanceof SaveFileError)) throw e;
      this.#logger().log('[ERROR] Refused to import a save', e);
      return e.refusal;
    }
  }

  /** the question about what is stored now; its answer only holds for that. Runs under the lock */
  async #askToReplace(save: PhlameSave): Promise<ImportReady> {
    const asked = this.#saves().textOf(BROWSER_SID);
    return {
      imported: summaryOf(save),
      stored: await this.#storedSummary(),
      accept: () =>
        this.#saves().exclusively(BROWSER_SID, async () => {
          if (this.#saves().textOf(BROWSER_SID) !== asked) return this.#askToReplace(save);
          await this.#saves().save(BROWSER_SID, save);
          return null;
        }),
    };
  }

  async #storedSummary(): Promise<SaveSummary | null> {
    return this.#load().then(
      ({ save }) => summaryOf(save),
      () => null,
    );
  }

  async #birth(tick: number): Promise<{ save: PhlameSave; empire: EmpireEntity }> {
    const stem = generateID();
    const genesis = genesisFor(empireID(stem), [phlameID(stem)], tick);
    const empire = fromGenesis(genesis);
    const save: PhlameSave = {
      version: 2,
      universe: phormulae.phingerprint,
      genesis,
      settings: { timewarp: false },
      empire: empire.toJSON(),
    };
    await this.#saves().save(BROWSER_SID, save);
    return { save, empire };
  }

  /** @throws NotFoundError | SessionCorruptError | SaveSchemaError, see save-store.ts */
  async #load(): Promise<{ save: PhlameSave; empire: EmpireEntity }> {
    const save = await this.#saves().load(BROWSER_SID);
    if (save.universe !== phormulae.phingerprint) {
      throw new SessionCorruptError(`The stored save is from another universe: ${save.universe}`);
    }
    if (!save.empire.entities.length) {
      throw new SessionCorruptError('The stored save holds no planet');
    }
    try {
      // the schema leaves entities to the engine: catch a throwaway copy up to now, so that
      // a save it cannot play is refused here and not by the first tick on the page
      this.#engine().createEmpire(save.empire).update(this.time.tick);
    } catch (e) {
      throw new SessionCorruptError(`The stored save cannot be played: ${e}`);
    }
    return { save, empire: this.#engine().createEmpire(save.empire) };
  }
}
