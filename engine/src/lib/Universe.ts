import type { ID } from './Action';
import { betterOrder } from './BetterOrder';
import { Economy } from './Economy';
import { Empire, type EmpireJSON, type Settlers, tickOf } from './Empire';
import type { GenesisJSON, LogEntryJSON, SaveJSON, SaveSettingsJSON } from './EmpireLog';
import type { Phelopment, PhelopmentIdentifier } from './Phelopment';
import { canonicalJSON, phingerprint } from './Phingerprint';
import {
  isResearch,
  type MovedOrder,
  movedOrders,
  planetOf,
  replayPatiently,
  timeTaken,
} from './PatientReplay';
import { Phlame, type PhlameJSON } from './Phlame';
import type { Phormulae } from './Phormulae';
import { ResourceCollection, type ResourceIdentifier, Stock, type TimeUnit } from './resources';

/** what every planet of a universe starts with */
export interface Newborn<
  ResourceType extends ResourceIdentifier,
  PhelopmentType extends PhelopmentIdentifier,
> {
  stock: Stock<ResourceType>;
  phelopments: Phelopment<ResourceType, PhelopmentType>[];
  /** what a planet starts with that was founded later, where that differs (ADR 0034) */
  colony?: Stock<ResourceType>;
  /** what an empire starts to know, and all it can research */
  technologies?: Phelopment<ResourceType, PhelopmentType>[];
}

/** a snapshot beside the replay of its log; `ok` when both serialize to the same text */
export interface Proof<
  ResourceType extends ResourceIdentifier,
  PhelopmentType extends PhelopmentIdentifier,
> {
  ok: boolean;
  expected: string;
  actual: string;
  replayed: Empire<ResourceType, PhelopmentType>;
}

/** a save as one of another universe, and what that changed (ADR 0036) */
export interface Move<
  ResourceType extends ResourceIdentifier,
  PhelopmentType extends PhelopmentIdentifier,
> {
  save: SaveJSON<ResourceType, PhelopmentType>;
  /** whether the empire is another than in the save it came from, but for what is new */
  isAnother: boolean;
  orders: MovedOrder[];
}

/**
 * Universe - the rules and the birth they start from, identified by the Phingerprint of both
 * (ADR 0011/0021).
 */
export class Universe<
  ResourceType extends ResourceIdentifier,
  PhelopmentType extends PhelopmentIdentifier,
> {
  readonly phingerprint: string;

  constructor(
    readonly phormulae: Phormulae,
    private readonly newborn: Newborn<ResourceType, PhelopmentType>,
  ) {
    const start = JSON.parse(JSON.stringify(newborn)) as unknown;
    this.phingerprint = phingerprint({ rules: phormulae.phingerprint, start });
  }

  owns({ universe }: { universe: string }): boolean {
    return universe === this.phingerprint;
  }

  genesis(empire: ID, planets: ID[], tick: TimeUnit = 0, seed = ''): GenesisJSON {
    return { universe: this.phingerprint, seed, empire, planets, tick };
  }

  planet(
    id: ID,
    tick?: TimeUnit,
    stock = this.newborn.stock,
  ): Phlame<ResourceType, PhelopmentType> {
    const { phelopments } = this.newborn;
    // the economy is named like its planet, as in a planet revived from its JSON:
    // replay and snapshot are compared as text
    return new Phlame(id, new Economy(id, stock, phelopments, this.phormulae), [], tick);
  }

  /** what an empire of this universe founds planets with; undefined where the rules know no colonies */
  get settlers(): Settlers<ResourceType, PhelopmentType> | undefined {
    const { colonies } = this.phormulae;
    if (!colonies) return undefined;
    return {
      technology: colonies.technology,
      cost: colonies.cost as ResourceCollection<ResourceType>,
      planetsAt: (level) => Math.floor(colonies.planets.at(level)),
      found: (id, tick) => this.planet(id, tick, this.newborn.colony),
    };
  }

  /**
   * Deterministic birth (ADR 0012): the same genesis always derives the same empire
   * @throws when the genesis is from another universe
   */
  birth(genesis: GenesisJSON): Empire<ResourceType, PhelopmentType> {
    if (!this.owns(genesis)) {
      throw new Error(
        `Phingerprint mismatch: genesis is from universe ${genesis.universe}, ` +
          `current rules are ${this.phingerprint}`,
      );
    }
    return new Empire(
      genesis.empire,
      genesis.planets.map((id) => this.planet(id, genesis.tick)),
      [],
      this.research(genesis),
      this.settlers,
    );
  }

  private research({ empire, tick }: GenesisJSON) {
    const { technologies } = this.newborn;
    if (!technologies) return undefined;
    const nothing = new Stock<ResourceType>(ResourceCollection.fromArray<ResourceType>([]));
    const economy = new Economy(empire, nothing, technologies, this.phormulae.forResearch);
    return new Phlame(empire, economy, [], tick);
  }

  save(
    genesis: GenesisJSON,
    settings: SaveSettingsJSON,
    empire: Empire<ResourceType, PhelopmentType>,
  ): SaveJSON<ResourceType, PhelopmentType> {
    return {
      version: 2,
      universe: this.phingerprint,
      genesis,
      settings,
      empire: empire.toJSON(),
    };
  }

  /**
   * Replay the log of a snapshot from genesis and compare the two (ADR 0012/0018)
   * @throws when the genesis is from another universe or the log cannot be played
   */
  prove(
    genesis: GenesisJSON,
    snapshot: Empire<ResourceType, PhelopmentType>,
  ): Proof<ResourceType, PhelopmentType> {
    const replayed = this.birth(genesis).applyLog(snapshot.log, snapshot.lastTick);
    const expected = JSON.stringify(snapshot);
    const actual = JSON.stringify(replayed);
    return { ok: actual === expected, expected, actual, replayed };
  }

  /**
   * The save as one of this universe, see `move`
   * @returns undefined when it cannot be read as a game
   */
  adopt(
    save: SaveJSON<ResourceType, PhelopmentType>,
  ): SaveJSON<ResourceType, PhelopmentType> | undefined {
    return this.move(save)?.save;
  }

  /**
   * A save that is from here comes back untouched. One from other rules moves in: with its log as it
   * is when that leads to the same here (ADR 0023), else with every command as soon as the rules here
   * let it (ADR 0036).
   * @returns undefined when it cannot be read as a game
   */
  move(
    save: SaveJSON<ResourceType, PhelopmentType>,
  ): Move<ResourceType, PhelopmentType> | undefined {
    if (this.owns(save) && this.owns(save.genesis)) return { save, isAnother: false, orders: [] };
    const same = this.moveUnchanged(save);
    return same ? { save: same, isAnother: false, orders: [] } : this.movePatiently(save);
  }

  /**
   * Like `move`, with the orders of the player in a better order, for one whose log leads elsewhere here
   * @returns undefined when it cannot be read as a game
   */
  moveInBetterOrder(
    save: SaveJSON<ResourceType, PhelopmentType>,
  ): Move<ResourceType, PhelopmentType> | undefined {
    const usual = this.move(save);
    if (!usual?.isAnother) return usual;
    const { genesis } = usual.save;
    const until = tickOf(save.empire);
    const born = this.birth(genesis);
    const queueOf = (entry: LogEntryJSON) =>
      isResearch(born, entry) ? born.id : planetOf(born, entry);
    const log = betterOrder(save.empire.log, queueOf, (tried) => {
      const empire = this.birth(genesis);
      replayPatiently(empire, tried, until);
      return timeTaken(save.empire, empire.toJSON(), until);
    });
    return this.movePatiently(save, log);
  }

  private movePatiently(
    { genesis, settings, empire: before }: SaveJSON<ResourceType, PhelopmentType>,
    log: readonly LogEntryJSON[] = before.log,
  ): Move<ResourceType, PhelopmentType> | undefined {
    const born = { ...genesis, universe: this.phingerprint };
    try {
      const tick = tickOf(before);
      if (!Number.isInteger(tick) || before.entities.length === 0) return undefined;
      const empire = this.birth(born);
      const unplayed = replayPatiently(empire, log, tick);
      const save = this.save(born, settings, empire);
      return { save, isAnother: true, orders: movedOrders(before, save.empire, unplayed) };
    } catch {
      return undefined;
    }
  }

  /**
   * Phelopments the snapshot does not name are new and come with the replay, and so are
   * technologies.
   * @returns undefined when the rules here lead elsewhere, or cannot play the log at all
   */
  private moveUnchanged(
    save: SaveJSON<ResourceType, PhelopmentType>,
  ): SaveJSON<ResourceType, PhelopmentType> | undefined {
    const genesis = { ...save.genesis, universe: this.phingerprint };
    const tick = tickOf(save.empire);
    if (!Number.isInteger(tick)) return undefined;
    try {
      const replayed = this.birth(genesis).applyLog(save.empire.log, tick);
      const outcome = asSeenIn(save.empire, JSON.parse(JSON.stringify(replayed)));
      if (canonicalJSON(outcome) !== canonicalJSON(save.empire)) return undefined;
      return this.save(genesis, save.settings, replayed);
    } catch {
      return undefined;
    }
  }
}

/** a replayed empire without the phelopments and technologies its snapshot does not name */
function asSeenIn<
  ResourceType extends ResourceIdentifier,
  PhelopmentType extends PhelopmentIdentifier,
>(
  snapshot: EmpireJSON<ResourceType, PhelopmentType>,
  replayed: EmpireJSON<ResourceType, PhelopmentType>,
): EmpireJSON<ResourceType, PhelopmentType> {
  type Snapshot = PhlameJSON<ResourceType, PhelopmentType>;
  const knownTo = ({ phelopments }: Snapshot, present: Snapshot): Snapshot => {
    const known = new Set(phelopments.map(({ type }) => type));
    return { ...present, phelopments: present.phelopments.filter(({ type }) => known.has(type)) };
  };
  const { research, ...rest } = replayed;
  const entities = replayed.entities.map((planet, i) => knownTo(snapshot.entities[i], planet));
  if (!research || !snapshot.research) return { ...rest, entities };
  return { ...rest, entities, research: knownTo(snapshot.research, research) };
}
