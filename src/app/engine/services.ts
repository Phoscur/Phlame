import { inject, injectable, StaticToken } from '@joist/di';
import { Zeitgeber } from '../signals/zeitgeber';
import { Signal } from 'signal-polyfill';
import { type EmpireJSON, type ID, type ResourceTable, tickOf } from '@phlame/engine';
import type { Grade, LogEntryJSON, Command } from '@phlame/engine';
import type { PhelopmentIdentifier } from './phelopments';
import type { ResourceIdentifier } from './resources';
import { type EmpireEntity, EngineFactory, type PhlameEntity } from './factory';
import { actionID, phlameID } from './ids';
import { emptyEmpire, universe } from './universe';

/**
 * Where commands go: whoever keeps the trusted log appends the command and answers the
 * entry. The served game posts to the server; the static build orders on the save in this
 * browser (`BrowserSession` in session.ts).
 */
export interface CommandPort {
  /** @throws when the command is refused; nothing is logged then */
  command(empireId: ID, planetId: ID, command: Command): Promise<LogEntryJSON>;
}

export const serverCommands: CommandPort = {
  async command(empireId, planetId, command) {
    const response = await fetch(`/empires/${empireId}/entities/${planetId}/actions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(command),
    });

    if (response.status !== 201) {
      const errText = await response.text();
      throw new Error(errText);
    }

    return (await response.json()) as LogEntryJSON;
  },
};

export const COMMAND_PORT = new StaticToken<CommandPort>('CommandPort', () => serverCommands);

@injectable()
export class EmpireService {
  #engine = inject(EngineFactory);
  #zeit = inject(Zeitgeber);
  #commands = inject(COMMAND_PORT);

  /** the first snapshot of the current empire, as lazy as the trusted one it came from */
  #loaded?: EmpireJSON<ResourceIdentifier, PhelopmentIdentifier>;

  #current = emptyEmpire('Preset', 'defaultPhlame');
  get current() {
    return this.#current;
  }

  #revision = new Signal.State(0);
  /** changes with every command that reached the empire, wherever it was given (Signal) */
  get revision(): number {
    return this.#revision.get();
  }

  /**
   * The observed frontier (ADR 0020): commands may be backdated down to this tick and
   * no further. Tracked apart from lastTick because client entities fast-forward every
   * tick, while the server's lazy empire only ever reached the loaded snapshot's tick
   * or the last ordered one - that is what the server enforces.
   */
  get frontier(): number {
    const loadedAt = this.#loaded ? tickOf(this.#loaded) : 0;
    return this.#current.log.reduce((max, e) => Math.max(max, e.tick), loadedAt);
  }

  getEntity(id: ID): PhlameEntity {
    return this.#current.entity(id);
  }

  setupFromJSON(json: EmpireJSON<ResourceIdentifier, PhelopmentIdentifier>) {
    // the same empire handed over again, fast-forwarded, is no new snapshot: it must not move
    // the frontier
    if (this.#loaded?.id !== json.id) this.#loaded = json;
    return this.setup(this.#engine().createEmpire(json));
  }

  setup(empire: EmpireEntity) {
    this.#current = empire;
    return this;
  }

  /** @param interrupts whether a laboratory and a research may get in each other's way (ADR 0028) */
  async queueGrade(
    planetId: ID,
    type: PhelopmentIdentifier,
    grade: Grade,
    { interrupts = false } = {},
  ) {
    const isBuilding = this.getEntity(planetId).levelOf(type) !== undefined;
    if (!isBuilding && !this.#current.isTechnology(type)) {
      throw new Error(`Unknown phelopment: ${type}`);
    }
    const actionId = actionID();
    await this.#command(planetId, {
      at: this.#zeit().tick,
      type: 'update',
      payload: {
        id: actionId,
        phelopmentID: type,
        grade,
      },
      ...(interrupts && { interrupts }),
    });

    return { actionId };
  }

  /**
   * Cancel a waiting build through the empire log, like any other command (ADR 0012):
   * the command port appends the entry, the client projects what came back
   * @throws when the port refuses (started or unknown action)
   */
  async cancelGrade(planetId: ID, actionId: string) {
    await this.#command(planetId, {
      at: this.#zeit().tick,
      type: 'cancel',
      payload: { action: actionId },
    });
  }

  /** @throws when the port refuses, for a speed or a building that cannot be set */
  async regulate(planetId: ID, type: PhelopmentIdentifier, speed: number) {
    await this.#command(planetId, {
      at: this.#zeit().tick,
      type: 'regulate',
      payload: { phelopmentID: type, speed },
    });
  }

  /** @throws when the port refuses, for a name that is too long */
  async rename(planetId: ID, name: string) {
    await this.#command(planetId, { at: this.#zeit().tick, type: 'rename', payload: { name } });
  }

  /**
   * @param planetId that pays
   * @throws when the port refuses, without room or stock
   */
  async colonize(planetId: ID) {
    const payload = { id: phlameID() };
    await this.#command(planetId, { at: this.#zeit().tick, type: 'colonize', payload });
  }

  async #command(planetId: ID, command: Command) {
    this.follow([await this.#commands().command(this.#current.id, planetId, command)]);
  }

  /** take in what the trusted log holds beyond this empire's, in its order */
  follow(entries: LogEntryJSON[]) {
    for (const entry of entries) this.#project(entry);
    this.#revision.set(Signal.subtle.untrack(() => this.#revision.get()) + 1);
  }

  /**
   * Project a log entry the command port appended into the client empire. Entities here are
   * fast-forwarded to the present every tick, so a backdated command cannot land in
   * place: the empire is rebuilt from the loaded snapshot plus everything ordered
   * since - the snapshot is only a cache of the log (ADR 0002/0012).
   */
  #project(entry: LogEntryJSON) {
    if (entry.tick >= this.#current.lastTick || !this.#loaded) {
      this.#current.applyLog([entry], entry.tick);
      return;
    }
    const loaded = this.#engine().createEmpire(this.#loaded);
    this.setup(this.#current.replayedWith(entry, loaded));
  }
}

export type ProductionTable = ResourceTable<ResourceIdentifier>;
@injectable()
export class EconomyService {
  #empire = inject(EmpireService);

  #preset = universe.planet('presetPhlame');
  #id?: ID;

  /** a backdated order rebuilds the empire, so the planet is looked up each time */
  get current() {
    return this.#id === undefined ? this.#preset : this.#empire().getEntity(this.#id);
  }

  get production(): ProductionTable {
    return this.current.productionTable;
  }

  setup(id: ID) {
    if (this.#id !== undefined) {
      throw new Error(`EconomyService can only be setup once, ${id} needs a new one`);
      // use e.g. @injectable({ providers: [[EconomyService, { use: EconomyService }]] })
    }
    this.#empire().getEntity(id);
    this.#id = id;
  }
}
