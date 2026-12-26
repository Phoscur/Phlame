import type { ResourceIdentifier, TimeUnit } from './resources';
import type { PhelopmentIdentifier } from './Phelopment';
import { Phlame, PhlameJSON } from './Phlame';
import { Action, ActionType, ActionTypes, Entity, ID } from './Action';
import type { ConsequenceJSON, LogEntryJSON } from './EmpireLog';
import {
  type Command,
  DependenciesUnmet,
  HighestLevelReached,
  NotCancellable,
  NothingToDowngrade,
  TickObserved,
} from './Command';

export interface EmpireJSON<
  ResourceType extends ResourceIdentifier,
  PhelopmentType extends PhelopmentIdentifier,
> {
  id: ID;
  entities: PhlameJSON<ResourceType, PhelopmentType>[];
  log: LogEntryJSON[];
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
  ) {}

  toString(): string {
    return `${this.id} [${this.entities.join(', ')}]`;
  }

  toJSON(): EmpireJSON<ResourceType, PhelopmentType> {
    return {
      id: this.id,
      entities: this.entities.map((e) => e.toJSON()),
      log: this.log,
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
    this.refuseImpossible(planet, command);
    return command.type === 'cancel'
      ? this.cancel(command.payload.action, planet, at)
      : this.enqueue(ActionTypes.UPDATE, command.payload, [planet], at);
  }

  /** only for new commands: a log that holds such a command already replays as it was played */
  private refuseImpossible(planet: Phlame<ResourceType, PhelopmentType>, command: Command) {
    if (command.type === 'cancel') {
      const { action } = command.payload;
      if (planet.isNeeded(action)) {
        throw new NotCancellable(action, 'a later order counts on it');
      }
      return;
    }
    const { phelopmentID, grade } = command.payload;
    if (grade === 'down' && (planet.orderedLevel(phelopmentID) ?? 1) < 1) {
      throw new NothingToDowngrade(phelopmentID);
    }
    const highest = planet.highestLevel(phelopmentID);
    if (grade === 'up' && (planet.orderedLevel(phelopmentID) ?? 0) >= highest) {
      throw new HighestLevelReached(phelopmentID, highest);
    }
    const unmet = grade === 'up' ? planet.unmet(phelopmentID) : [];
    if (unmet.length > 0) throw new DependenciesUnmet(phelopmentID, unmet);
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
    if (!Number.isInteger(at)) {
      throw new Error(`Cannot enqueue at tick ${at}: not an integer`);
    }
    if (at < this.lastTick) {
      throw new TickObserved(at, this.lastTick);
    }
    this.update(at);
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

  /**
   * Cancel a waiting command: a command of its own in the log, naming the action it
   * cancels - no log row is ever removed (ADR 0012)
   * @throws when the action is not queued or already building (refunds are M2)
   */
  cancel(
    actionId: string,
    concerns: Phlame<ResourceType, PhelopmentType>,
    at: TimeUnit = this.lastTick,
  ): LogEntryJSON {
    return this.enqueue(ActionTypes.CANCEL, { action: actionId }, [concerns], at);
  }

  /** rebuild the Action projection of a log entry into the concerned entities */
  protected project(entry: LogEntryJSON) {
    for (const id of entry.concerns) {
      const entity = this.entity(id);
      if (entry.type === ActionTypes.CANCEL) {
        entity.cancel(String(entry.payload['action']));
        continue;
      }
      const action: Action<ActionType> = {
        type: entry.type,
        concerns: entity,
        consequence: {
          at: entry.tick, // orderedAt
          type: entry.type,
          payload: entry.payload,
        },
      };
      entity.add(action);
    }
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
    return this.entities.flatMap((e) => e.echoes);
  }
}
