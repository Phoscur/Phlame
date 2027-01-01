import type { ResourceCollection, ResourceIdentifier, TimeUnit } from './resources';
import type { PhelopmentIdentifier } from './Phelopment';
import type { Dependency } from './PhelopmentRequirement';
import { Phlame, PhlameJSON } from './Phlame';
import { Action, ActionType, ActionTypes, Entity, ID } from './Action';
import type { ConsequenceJSON, LogEntryJSON } from './EmpireLog';
import {
  type Command,
  DependenciesUnmet,
  HighestLevelReached,
  IdTaken,
  KnowledgeStays,
  LONGEST_NAME,
  nameFrom,
  NameTooLong,
  NoRoomForColony,
  NoSuchSpeed,
  NotCancellable,
  NothingToDowngrade,
  NothingToRegulate,
  ResearchInterrupted,
  SPEEDS,
  StockTooSmall,
  TickObserved,
} from './Command';

export interface EmpireJSON<
  ResourceType extends ResourceIdentifier,
  PhelopmentType extends PhelopmentIdentifier,
> {
  id: ID;
  entities: PhlameJSON<ResourceType, PhelopmentType>[];
  log: LogEntryJSON[];
  /** the technologies and their queue; left out in a universe without any */
  research?: PhlameJSON<ResourceType, PhelopmentType>;
}

/** the rules an empire founds planets by (ADR 0034); a universe hands them out */
export interface Settlers<
  ResourceType extends ResourceIdentifier,
  PhelopmentType extends PhelopmentIdentifier,
> {
  technology: PhelopmentIdentifier;
  cost: ResourceCollection<ResourceType>;
  planetsAt(level: number): number;
  found(id: ID, tick: TimeUnit): Phlame<ResourceType, PhelopmentType>;
}

/** the tick a snapshot was taken at */
export function tickOf({ entities }: { entities: { tick: TimeUnit }[] }): TimeUnit {
  return entities.reduce((latest, { tick }) => Math.max(latest, tick), 0);
}

/**
 * Empire - the aggregate root owning the command log (ADR 0012/0018):
 * commands enter through enqueue() which appends the trusted log entry and projects
 * an Action into each concerned entity's queue. Total order = (tick, seq).
 */
export class Empire<
  ResourceType extends ResourceIdentifier,
  PhelopmentType extends PhelopmentIdentifier,
> implements Entity {
  constructor(
    public id: ID,
    public entities: Phlame<ResourceType, PhelopmentType>[],
    public readonly log: LogEntryJSON[] = [],
    /**
     * The empire as a Phlame of its own (ADR 0012/0026): its phelopments are the technologies, and
     * what they cost is taken from the planet that orders them
     */
    public readonly research?: Phlame<ResourceType, PhelopmentType>,
    private readonly settlers?: Settlers<ResourceType, PhelopmentType>,
  ) {
    this.gather();
  }

  private gather() {
    if (!this.research) return;
    const crew = [...this.entities, this.research];
    for (const member of crew) member.crew = crew;
    this.research.teach(this.entities);
  }

  /** as many planets as the empire may have; the ones it has where no rule lets it grow */
  get planetLimit(): number {
    if (!this.settlers) return this.entities.length;
    return this.settlers.planetsAt(this.research?.levelOf(this.settlers.technology) ?? 0);
  }

  /** what one more planet costs; undefined while there is no room for it */
  get colonyCost(): ResourceCollection<ResourceType> | undefined {
    return this.entities.length < this.planetLimit ? this.settlers?.cost : undefined;
  }

  toString(): string {
    return `${this.id} [${this.entities.join(', ')}]`;
  }

  toJSON(): EmpireJSON<ResourceType, PhelopmentType> {
    return {
      id: this.id,
      entities: this.entities.map((e) => e.toJSON()),
      log: this.log,
      ...(this.research ? { research: this.research.toJSON() } : {}),
    };
  }

  get lastTick() {
    return this.entities.reduce((maxTick, p) => {
      return p.lastTick > maxTick ? p.lastTick : maxTick;
    }, 0);
  }

  /** next command number - strictly monotonic even after a rebase reordered the rows (ADR 0020) */
  get seq(): number {
    return this.log.reduce((next, entry) => (entry.seq >= next ? entry.seq + 1 : next), 0);
  }

  entity(id: ID): Phlame<ResourceType, PhelopmentType> {
    const found = this.entities.find((e) => e.id === id);
    if (!found) {
      throw new Error(`Unknown entity: ${id} (have: ${this.entities.map((e) => e.id).join(', ')})`);
    }
    return found;
  }

  /**
   * Take a player's command for one of the planets. Nothing is ordered ahead of `now`: whoever
   * asks may run on a clock of their own (ADR 0012).
   * @throws CommandRefused when the rules say no
   */
  command(planetId: ID, command: Command, now: TimeUnit): LogEntryJSON {
    const planet = this.entity(planetId);
    const at = Math.min(command.at ?? now, now);
    // what is done by then counts, however long nobody has looked
    this.moveTo(at);
    this.refuseImpossible(planet, command);
    switch (command.type) {
      case 'cancel':
        return this.cancel(command.payload.action, planet, at);
      case 'regulate':
        return this.enqueue(ActionTypes.REGULATE, command.payload, [planet], at);
      case 'rename': {
        const name = nameFrom(command.payload.name);
        return this.enqueue(ActionTypes.RENAME, { name }, [planet], at);
      }
      case 'colonize':
        return this.enqueue(ActionTypes.COLONIZE, command.payload, [planet], at);
      case 'update': {
        const { payload } = command;
        const concerns = this.concernedBy(planet, this.isTechnology(payload.phelopmentID));
        return this.enqueue(ActionTypes.UPDATE, payload, concerns, at);
      }
    }
  }

  isTechnology(type: PhelopmentIdentifier): boolean {
    return this.research?.levelOf(type) !== undefined;
  }

  /** a research concerns the empire, whose queue it joins, and the planet that pays (ADR 0025) */
  private concernedBy(planet: Phlame<ResourceType, PhelopmentType>, isResearch: boolean) {
    return isResearch ? [this.research!, planet] : [planet];
  }

  private isResearched(actionId: string): boolean {
    return !!this.research?.upcoming.some((a) => a.consequence.payload['id'] === actionId);
  }

  /** what the rules ask before a planet may order an upgrade */
  unmet(planetId: ID, type: PhelopmentIdentifier): Dependency<PhelopmentIdentifier>[] {
    const planet = this.entity(planetId);
    return this.isTechnology(type)
      ? this.research!.unmet(type, planet)
      : planet.unmet(type, this.research);
  }

  /** only for new commands: a log that holds such a command already replays as it was played */
  private refuseImpossible(planet: Phlame<ResourceType, PhelopmentType>, command: Command) {
    if (command.type === 'cancel') {
      const { action } = command.payload;
      if (planet.isNeeded(action) || this.research?.isNeeded(action)) {
        throw new NotCancellable(action, 'a later order counts on it');
      }
      return;
    }
    if (command.type === 'colonize') {
      const { id } = command.payload;
      const cost = this.colonyCost;
      if (!cost) throw new NoRoomForColony(this.entities.length);
      if ([this, this.research, ...this.entities].some((taken) => taken?.id === id)) {
        throw new IdTaken(id);
      }
      if (!planet.canPay(cost)) throw new StockTooSmall(planet.id, `${cost}`);
      return;
    }
    if (command.type === 'rename') {
      const name = nameFrom(command.payload.name);
      if ([...name].length > LONGEST_NAME) throw new NameTooLong(name);
      return;
    }
    if (command.type === 'regulate') {
      const { phelopmentID, speed } = command.payload;
      if (!SPEEDS.includes(speed)) throw new NoSuchSpeed(speed);
      if (!planet.isRegulable(phelopmentID)) throw new NothingToRegulate(phelopmentID);
      return;
    }
    const { phelopmentID, grade } = command.payload;
    const isTechnology = this.isTechnology(phelopmentID);
    const ordered = (isTechnology ? this.research! : planet).orderedLevel(phelopmentID);
    if (grade === 'down' && isTechnology) throw new KnowledgeStays(phelopmentID);
    if (grade === 'down' && (ordered ?? 1) < 1) {
      throw new NothingToDowngrade(phelopmentID);
    }
    const highest = planet.highestLevel(phelopmentID);
    if (grade === 'up' && (ordered ?? 0) >= highest) {
      throw new HighestLevelReached(phelopmentID, highest);
    }
    const unmet = grade === 'up' ? this.unmet(planet.id, phelopmentID) : [];
    if (unmet.length > 0) throw new DependenciesUnmet(phelopmentID, unmet);
    if (!command.interrupts && planet.wouldInterrupt(phelopmentID)) {
      throw new ResearchInterrupted(phelopmentID, planet.id);
    }
  }

  /**
   * Append a command to the trusted log and project it into the concerned entities'
   * queues (Phlame.actions is the projection, ADR 0012). The action's consequence.at
   * is the orderedAt tick - one meaning, deterministically replayable.
   * Backdating is allowed into the unobserved window only (ADR 0020): `at` may not lie
   * below the observed frontier (lastTick), so ticks in the log never decrease.
   * @throws when a concerned queue is full (Phormulae rule) or `at` is observed already
   */
  enqueue(
    type: ActionType,
    payload: Record<string, unknown>,
    concerns: Phlame<ResourceType, PhelopmentType>[],
    at: TimeUnit = this.lastTick,
  ): LogEntryJSON {
    this.moveTo(at);
    const entry: LogEntryJSON = {
      seq: this.seq,
      tick: at,
      type,
      concerns: concerns.map((c) => c.id),
      payload,
    };
    this.project(entry);
    this.log.push(entry);
    return entry;
  }

  /** @throws TickObserved when that lies in the past */
  private moveTo(at: TimeUnit) {
    if (!Number.isInteger(at)) {
      throw new Error(`Cannot enqueue at tick ${at}: not an integer`);
    }
    if (at < this.lastTick) {
      throw new TickObserved(at, this.lastTick);
    }
    this.update(at);
  }

  /**
   * Cancel a waiting command: a command of its own in the log, naming the action it
   * cancels - no log row is ever removed (ADR 0012). A planet may cancel a research as well.
   * @throws when the action is not queued or already building (refunds are M2)
   */
  cancel(
    actionId: string,
    planet: Phlame<ResourceType, PhelopmentType>,
    at: TimeUnit = this.lastTick,
  ): LogEntryJSON {
    const concerns = this.concernedBy(planet, this.isResearched(actionId));
    return this.enqueue(ActionTypes.CANCEL, { action: actionId }, concerns, at);
  }

  /** rebuild the Action projection of a log entry into the concerned entities */
  protected project(entry: LogEntryJSON) {
    const isResearch = this.research !== undefined && entry.concerns.includes(this.research.id);
    const planets = entry.concerns
      .filter((id) => !isResearch || id !== this.research!.id)
      .map((id) => this.entity(id));
    for (const planet of planets) {
      const entity = isResearch ? this.research! : planet;
      if (entry.type === ActionTypes.CANCEL) {
        entity.cancel(String(entry.payload['action']));
        continue;
      }
      if (entry.type === ActionTypes.COLONIZE) {
        this.colonize(planet, String(entry.payload['id']), entry.tick);
        continue;
      }
      if (entry.type === ActionTypes.RENAME) {
        entity.rename(String(entry.payload['name']));
        continue;
      }
      if (entry.type === ActionTypes.REGULATE) {
        const { phelopmentID, speed } = entry.payload;
        entity.regulate(phelopmentID as PhelopmentIdentifier, Number(speed));
        continue;
      }
      const action: Action<ActionType> = {
        type: entry.type,
        concerns: planet,
        consequence: {
          at: entry.tick, // orderedAt
          type: entry.type,
          payload: entry.payload,
        },
      };
      entity.add(action);
    }
  }

  /** the new planet stands at once (ADR 0034) */
  private colonize(payer: Phlame<ResourceType, PhelopmentType>, id: ID, tick: TimeUnit) {
    if (!this.settlers) throw new Error(`No rule founds the planet ${id}`);
    const { cost } = this.settlers;
    if (!payer.pay(cost)) throw new StockTooSmall(payer.id, `${cost}`);
    this.entities = [...this.entities, this.settlers.found(id, tick)];
    this.gather();
  }

  /**
   * Fast forward the whole empire on the shared timeline (ADR 0002/0012) -
   * every entity works its own queue on the way
   */
  update(tick: TimeUnit) {
    for (const entity of this.entities) {
      entity.update(tick);
    }
    return this;
  }

  /**
   * Replay the command log (ADR 0012): advance the empire to each entry's tick in
   * (tick, seq) order, re-project the command, then fast-forward to the target.
   * Deriving from genesis + applying the log MUST equal incremental play (M0 invariant).
   */
  applyLog(entries: LogEntryJSON[], tick: TimeUnit) {
    const ordered = [...entries].sort((a, b) => a.tick - b.tick || a.seq - b.seq);
    for (const entry of ordered) {
      this.update(entry.tick);
      this.project(entry);
      this.log.push(entry);
    }
    return this.update(tick);
  }

  /**
   * The present empire if `entry` had been ordered back at its tick. An empire cannot go back, so
   * `earlier`, a state of this one from before that tick, plays everything again and is the result.
   * Not a way to command: `enqueue` refuses the past. It shows what a trusted log already holds
   * (the client) or tries a different past (the sandbox), see ADR 0020.
   * @throws TickObserved when the entry lies before the earlier state itself
   */
  replayedWith(
    entry: LogEntryJSON,
    earlier: Empire<ResourceType, PhelopmentType>,
  ): Empire<ResourceType, PhelopmentType> {
    if (entry.tick < earlier.lastTick) {
      throw new TickObserved(entry.tick, earlier.lastTick);
    }
    const since = this.log.slice(earlier.log.length);
    return earlier.applyLog([...since, entry], this.lastTick);
  }

  /** all consequence echoes of the empire's entities (the verifiable echo, ADR 0018) */
  get echoes(): ConsequenceJSON[] {
    const all = this.research ? [...this.entities, this.research] : this.entities;
    return all.flatMap((e) => e.echoes);
  }
}
