import { inject, injectable, StaticToken } from '@joist/di';
import type { ID, LogEntryJSON, Command } from '@phlame/engine';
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
import type { PendingMigration, Migration } from '../migration.modal.element';
import { BrowserSaveStore } from '../save-store.browser';
import { type Zeit, Zeitgeber } from '../signals/zeitgeber';
import { type EmpireEntity, EngineFactory } from './factory';
import { empireID, generateID, phlameID } from './ids';
import { EmpireService, type CommandPort } from './services';
import { emptyEmpire, universe } from './universe';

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
  /** the rules have changed and led to another empire: the old save stays until the player agrees */
  pendingMigration?: PendingMigration;
}

interface LoadedSave {
  save: PhlameSave;
  empire: EmpireEntity;
  /** how the save came here from other rules; it is not stored under the present ones yet */
  move?: Migration;
}

/**
 * The static build's counterpart of `EngineService` and the actions route (ADR 0010).
 * The stored empire stays as lazy as the server's: it only advances when a command is
 * ordered, so the observed frontier (ADR 0020) means the same in both.
 * Other tabs play the same save: whatever reads and then writes it does so under the store's
 * lock. Their commands reach this page's empire the way its own do; only another game than the
 * one it shows makes the page start anew.
 * Not part of the engine barrel: it brings zod, which the served client does without.
 */
@injectable()
export class BrowserSession implements CommandPort, SaveFiles {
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
        const { empire, move } = stored ? await this.#load() : await this.#birth(time.tick);
        if (move?.isAnother) {
          return {
            ...time,
            empire,
            sessionLost: false,
            pendingMigration: await this.#askToMigrate(move),
          };
        }
        if (move) await this.#keepMoved(move.save);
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
   * A command moves the stored empire to its own tick and no further. A snapshot that commands alone
   * do not lead to was put there by an import, even if it is the same empire.
   */
  #isReached(stored: EmpireSave, seen: EmpireSave, commands: LogEntryJSON[]): boolean {
    try {
      const reached = this.#engine()
        .createEmpire(seen)
        .applyLog(commands, commands.at(-1)?.tick ?? 0);
      return JSON.stringify(reached) === JSON.stringify(stored);
    } catch {
      return false;
    }
  }

  get #changedElsewhere(): boolean {
    return this.#saves().textOf(BROWSER_SID) !== this.#seen;
  }

  /** the same rules as `POST /empires/:eid/entities/:id/actions`, see src/actions.ts */
  command(empireId: ID, planetId: ID, command: Command): Promise<LogEntryJSON> {
    return this.#saves().exclusively(BROWSER_SID, async () => {
      if (!this.#playAlong()) {
        this.#showAnew()();
        throw new Error('Empire mismatch: the page does not show the stored game');
      }
      return this.#command(empireId, planetId, command);
    });
  }

  async #command(empireId: ID, planetId: ID, command: Command): Promise<LogEntryJSON> {
    const { save, empire } = await this.#load();
    if (empire.id !== empireId) {
      throw new Error(`Empire mismatch: ${empire.id} is stored, not ${empireId}`);
    }
    const entry = empire.command(planetId, command, this.time.tick);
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

  /**
   * Stored at once, so that all tabs compare the same text. Without room for it the game goes on:
   * the old save stays, and moves again with the next command.
   */
  async #keepMoved(save: PhlameSave) {
    try {
      await this.#saves().save(BROWSER_SID, save);
    } catch (e) {
      this.#logger().log('[ERROR] Failed to store the save under the present rules', e);
    }
  }

  async #askToMigrate(move: Migration): Promise<PendingMigration> {
    const from = await this.#saves().load(BROWSER_SID);
    return {
      from: from.empire,
      move,
      inBetterOrder: () => universe.moveInBetterOrder(from) ?? move,
      accept: ({ save }) =>
        this.#saves().exclusively(BROWSER_SID, async () => {
          if (!this.#changedElsewhere) await this.#saves().save(BROWSER_SID, save);
          this.#showAnew()();
        }),
    };
  }

  async #birth(tick: number): Promise<LoadedSave> {
    const stem = generateID();
    const genesis = universe.genesis(empireID(stem), [phlameID(stem)], tick);
    const empire = universe.birth(genesis);
    const save = universe.save(genesis, { timewarp: false }, empire);
    await this.#saves().save(BROWSER_SID, save);
    return { save, empire };
  }

  /** @throws NotFoundError | SessionCorruptError | SaveSchemaError, see save-store.ts */
  async #load(): Promise<LoadedSave> {
    const stored = await this.#saves().load(BROWSER_SID);
    const move = universe.move(stored);
    if (!move) {
      throw new SessionCorruptError(`The stored save is from another universe: ${stored.universe}`);
    }
    const { save } = move;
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
    return {
      save,
      empire: this.#engine().createEmpire(save.empire),
      move: save === stored ? undefined : move,
    };
  }
}
