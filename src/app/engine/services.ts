import { inject, injectable, StaticToken } from '@joist/di';
import { Zeitgeber } from '../signals/zeitgeber';
import { Signal } from 'signal-polyfill';
import {
  Economy,
  type EmpireJSON,
  Entity,
  Phlame,
  type ID,
  ResourceTable,
  Empire,
} from '@phlame/engine';
import type { GenesisJSON, LogEntryJSON } from '@phlame/engine';
import { type PhelopmentIdentifier, defaultPhelopments, phormulae } from './phelopments';
import {
  type ResourceIdentifier,
  MetallicResource,
  CrystallineResource,
  LiquidResource,
} from './resources';
import { type EmpireEntity, EngineFactory } from './factory';
import { actionID } from './ids';
import { Stock, ResourceCollection } from '@phlame/engine';

export function emptyEconomy(name: string) {
  const startStock = new Stock<ResourceIdentifier>(
    ResourceCollection.fromArray([
      new MetallicResource(10000),
      new CrystallineResource(10000),
      new LiquidResource(10000),
    ]),
  );
  return new Economy<ResourceIdentifier, PhelopmentIdentifier>(
    name,
    startStock,
    defaultPhelopments,
    phormulae,
  );
}
export function emptyPlanet(id: ID, tick?: number) {
  // economy name === planet id, so genesis-derived and snapshot-rehydrated empires
  // serialize identically (the replay invariant compares full JSON)
  return new Phlame<ResourceIdentifier, PhelopmentIdentifier>(id, emptyEconomy(`${id}`), [], tick);
}

export function emptyEmpire(id: ID, planetID: ID, tick?: number) {
  return new Empire<ResourceIdentifier, PhelopmentIdentifier>(id, [emptyPlanet(planetID, tick)]);
}

/**
 * The genesis of a new empire under the current rules (M0 schema, ADR 0012)
 */
export function genesisFor(empire: ID, planets: ID[], tick = 0, seed = ''): GenesisJSON {
  return { universe: phormulae.phingerprint, seed, empire, planets, tick };
}

/**
 * Deterministic birth: the same genesis always derives the same starting empire -
 * a save can be just genesis + action log (ADR 0012/0018)
 * @throws on a Phingerprint mismatch (different rules = different universe, ADR 0011)
 */
export function fromGenesis(genesis: GenesisJSON): EmpireEntity {
  if (genesis.universe !== phormulae.phingerprint) {
    throw new Error(
      `Phingerprint mismatch: genesis is from universe ${genesis.universe}, ` +
        `current rules are ${phormulae.phingerprint}`,
    );
  }
  return new Empire<ResourceIdentifier, PhelopmentIdentifier>(
    genesis.empire,
    genesis.planets.map((planetID) => emptyPlanet(planetID, genesis.tick)),
  );
}

export class Repository<T extends Entity> {
  #entities: T[] = [];

  add(entities: T[]) {
    this.#entities.push(...entities);
  }

  clear() {
    this.#entities = [];
  }

  find(id: ID): T {
    for (const e of this.#entities) {
      if (e.id === id) {
        return e;
      }
    }
    throw new Error(`Entity [${id}] not found!`);
  }
}

/** what a player can order: the body of `POST /empires/:eid/entities/:id/actions` */
export type OrderCommand = { /** the tick to order at (ADR 0020) */ at: number } & (
  | {
      type: 'update';
      payload: { id: string; phelopmentID: PhelopmentIdentifier; grade: 'up' | 'down' };
    }
  | { type: 'cancel'; payload: { action: string } }
);

/**
 * Where commands go: whoever keeps the trusted log appends the command and answers the
 * entry. The served game posts to the server; the static build orders on the save in this
 * browser (`BrowserSession` in session.ts).
 */
export interface OrderPort {
  /** @throws when the command is refused; nothing is logged then */
  order(empireId: ID, planetId: ID, command: OrderCommand): Promise<LogEntryJSON>;
}

export const serverOrders: OrderPort = {
  async order(empireId, planetId, command) {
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

export const ORDER_PORT = new StaticToken<OrderPort>('OrderPort', () => serverOrders);

@injectable()
export class EmpireService {
  #engine = inject(EngineFactory);
  #zeit = inject(Zeitgeber);
  #orders = inject(ORDER_PORT);

  #empires = new Repository<Empire<ResourceIdentifier, PhelopmentIdentifier>>();
  #entities = new Repository<Phlame<ResourceIdentifier, PhelopmentIdentifier>>();
  #jsonBackup?: EmpireJSON<ResourceIdentifier, PhelopmentIdentifier>;
  /** the empire's tick when its snapshot was loaded - the floor of the frontier */
  #loadedTick = 0;

  #current = emptyEmpire('Preset', 'defaultPhlame');
  get current() {
    return this.#current;
  }

  #revision = new Signal.State(0);
  /** changes with every order that reached the empire, wherever it was given (Signal) */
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
    return this.#current.log.reduce((max, e) => Math.max(max, e.tick), this.#loadedTick);
  }

  getEntity(id: ID): Phlame<ResourceIdentifier, PhelopmentIdentifier> {
    return this.#entities.find(id);
  }

  setupFromJSON(json: EmpireJSON<ResourceIdentifier, PhelopmentIdentifier>) {
    if (this.#jsonBackup?.id !== json.id) {
      // the first snapshot of an empire is the server's: the backup a rebuild restores
      // from, its tick the floor of the frontier. Client re-renders re-hydrate the same
      // empire from its fast-forwarded state (empire-ctx reconnects) and move neither.
      this.#jsonBackup = json;
      this.#loadedTick = json.entities.reduce((max, e) => Math.max(max, e.tick), 0);
    }
    const factory = this.#engine();
    const empire = factory.createEmpire(json);
    return this.setup(empire);
  }

  restoreFromBackup() {
    if (!this.#jsonBackup) throw new Error('Missing JSON Empire Backup');
    return this.setupFromJSON(this.#jsonBackup);
  }

  setup(empire: EmpireEntity) {
    this.#empires.clear();
    this.#entities.clear();
    this.#current = empire;
    this.#empires.add([this.#current]);
    this.#entities.add(empire.entities);
    return this;
  }

  async queueGrade(planetId: ID, type: PhelopmentIdentifier, direction: 'up' | 'down') {
    const planet = this.getEntity(planetId);
    const { stock, phelopments } = planet.toJSON();
    const economy = this.#engine().createEconomy({ name: `${planet.id}`, stock, phelopments });

    const phelopment = economy.phelopments.find((p) => p.type === type);
    if (!phelopment) {
      throw new Error(`Unknown phelopment: ${type}`);
    }
    const duration =
      direction === 'up' ? economy.upgradeTime(phelopment) : economy.downgradeTime(phelopment);
    // display estimate only - actual start/completion are consequence echoes (ADR 0018)
    const at =
      planet.lastTick +
      economy.ticksUntilAffordable(
        direction === 'up' ? economy.upgradeCost(phelopment) : economy.downgradeCost(phelopment),
      ) +
      duration;

    const actionId = actionID();
    await this.#order(planetId, {
      at: this.#zeit().tick,
      type: 'update',
      payload: {
        id: actionId,
        phelopmentID: type,
        grade: direction,
      },
    });

    return { at, duration, actionId };
  }

  /**
   * Cancel a waiting build through the empire log, like any other command (ADR 0012):
   * the order port appends the entry, the client projects what came back
   * @throws when the port refuses (started or unknown action)
   */
  async cancelGrade(planetId: ID, actionId: string) {
    await this.#order(planetId, {
      at: this.#zeit().tick,
      type: 'cancel',
      payload: { action: actionId },
    });
  }

  async #order(planetId: ID, command: OrderCommand) {
    this.follow([await this.#orders().order(this.#current.id, planetId, command)]);
  }

  /** take in what the trusted log holds beyond this empire's, in its order */
  follow(entries: LogEntryJSON[]) {
    for (const entry of entries) this.#project(entry);
    this.#revision.set(Signal.subtle.untrack(() => this.#revision.get()) + 1);
  }

  /**
   * Project a log entry the order port appended into the client empire. Entities here are
   * fast-forwarded to the present every tick, so a backdated command cannot land in
   * place: the empire is rebuilt from the loaded snapshot plus everything ordered
   * since - the snapshot is only a cache of the log (ADR 0002/0012).
   */
  #project(entry: LogEntryJSON) {
    const present = this.#current.lastTick;
    if (entry.tick >= present || !this.#jsonBackup) {
      this.#current.applyLog([entry], entry.tick);
      return;
    }
    const since = this.#current.log.slice(this.#jsonBackup.log.length);
    this.restoreFromBackup();
    this.#current.applyLog([...since, entry], present);
  }
}

export type ProductionTable = ResourceTable<ResourceIdentifier>;
@injectable()
export class EconomyService {
  #empire = inject(EmpireService);

  #phlame = emptyPlanet('presetPhlame');
  #setup = false;

  get current() {
    return this.#phlame;
  }

  get production(): ProductionTable {
    return this.current.productionTable;
  }

  setup(id: ID) {
    if (this.#setup) {
      throw new Error(`EconomyService can only be setup once, ${id} needs a new one`);
      // use e.g. @injectable({ providers: [[EconomyService, { use: EconomyService }]] })
    }
    const service = this.#empire();
    this.#phlame = service.getEntity(id);
    this.#setup = true;
  }
}
