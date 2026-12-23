import { inject, injectable } from '@joist/di';
import { ActionTypes, type ID, type LogEntryJSON } from '@phlame/engine';
import { SessionCorruptError, type PhlameSave } from '../../save-store';
import { Debug } from '../debug.element';
import { BrowserSaveStore } from '../save-store.browser';
import { type Zeit, Zeitgeber } from '../signals/zeitgeber';
import { type EmpireEntity, EngineFactory } from './factory';
import { empireID, generateID, phlameID } from './ids';
import { phormulae } from './phelopments';
import {
  emptyEmpire,
  fromGenesis,
  genesisFor,
  type OrderCommand,
  type OrderPort,
} from './services';

/** a browser holds one save per game; the id is the store's key, not a secret */
export const BROWSER_SID = 'current';

export interface StartedSession extends Zeit {
  empire: EmpireEntity;
  /** the stored save could not be loaded: it stays where it is until the player logs out */
  sessionLost: boolean;
}

/**
 * The static build's counterpart of `EngineService` and the actions route (ADR 0010).
 * The stored empire stays as lazy as the server's: it only advances when a command is
 * ordered, so the observed frontier (ADR 0020) means the same in both.
 * Not part of the engine barrel: it brings zod, which the served client does without.
 */
@injectable()
export class BrowserSession implements OrderPort {
  #logger = inject(Debug);
  #saves = inject(BrowserSaveStore);
  #engine = inject(EngineFactory);
  #zeit = inject(Zeitgeber);

  /** the browser's clock on the timeline a server without a zeit.json starts at: tick 0 at the epoch */
  get time(): Zeit {
    const { timeSource, msPerTick } = this.#zeit();
    const tick = Math.floor(timeSource() / msPerTick);
    return { tick, timeMS: tick * msPerTick };
  }

  /** Load the stored empire, or birth one if nothing is stored */
  async start(): Promise<StartedSession> {
    const time = this.time;
    try {
      const stored = await this.#saves().exists(BROWSER_SID);
      const { empire } = stored ? await this.#load() : await this.#birth(time.tick);
      return { ...time, empire, sessionLost: false };
    } catch (e) {
      this.#logger().log('[ERROR] Failed to load the stored save', e);
      const empire = emptyEmpire('Preset', 'defaultPhlame', time.tick);
      return { ...time, empire, sessionLost: true };
    }
  }

  /** the same rules as `POST /empires/:eid/entities/:id/actions`, see src/actions.ts */
  async order(empireId: ID, planetId: ID, command: OrderCommand): Promise<LogEntryJSON> {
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
    return entry;
  }

  /** Drop the stored save for good */
  async logout() {
    await this.#saves().remove(BROWSER_SID);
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
