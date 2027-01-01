import type { Grade } from './Economy';
import type { PhelopmentIdentifier } from './Phelopment';
import type { Dependency } from './PhelopmentRequirement';
import type { TimeUnit } from './resources';

/** what a player can command on one of their planets */
export type Command = {
  /** the tick to order at (ADR 0020); now when left out */
  at?: TimeUnit;
} & (
  | {
      type: 'update';
      payload: { id: string; phelopmentID: PhelopmentIdentifier; grade: Grade };
      /**
       * the player lets a laboratory and a research get in each other's way (ADR 0028). It is no part
       * of the log: what is logged was let through
       */
      interrupts?: boolean;
    }
  | { type: 'cancel'; payload: { action: string } }
  | { type: 'regulate'; payload: { phelopmentID: PhelopmentIdentifier; speed: number } }
  | { type: 'rename'; payload: { name: string } }
  /** the id is that of the new planet */
  | { type: 'colonize'; payload: { id: string } }
);

/** the rules say no to a command that is well-formed; nothing is logged then */
export class CommandRefused extends Error {
  /** whether the same command may be let through later, when other things are done */
  readonly passes: boolean = false;
}

export class QueueFull extends CommandRefused {
  override readonly passes = true;

  constructor(waiting: number, slots: number) {
    super(`Queue is full (${waiting}/${slots})`);
  }
}

export class NothingToDowngrade extends CommandRefused {
  constructor(type: PhelopmentIdentifier) {
    super(`Cannot downgrade [${type}]: its ordered level is 0`);
  }
}

export class KnowledgeStays extends CommandRefused {
  constructor(type: PhelopmentIdentifier) {
    super(`Cannot downgrade [${type}]: what is researched stays`);
  }
}

export class HighestLevelReached extends CommandRefused {
  constructor(type: PhelopmentIdentifier, level: number) {
    super(`Cannot upgrade [${type}]: its ordered level is the highest, ${level}`);
  }
}

export class DependenciesUnmet extends CommandRefused {
  override readonly passes = true;

  constructor(
    type: PhelopmentIdentifier,
    readonly unmet: Dependency<PhelopmentIdentifier>[],
  ) {
    const needed = unmet.map((needs) => `[${needs.type}] at level ${needs.level}`).join(', ');
    super(`Cannot upgrade [${type}]: it needs ${needed}`);
  }
}

/** the original refuses it, and so do we until the player asks for it (ADR 0028) */
export class ResearchInterrupted extends CommandRefused {
  override readonly passes = true;

  constructor(type: PhelopmentIdentifier, planet: string) {
    super(
      `Cannot order [${type}]: planet [${planet}] cannot research while its laboratory changes`,
    );
  }
}

/** the speeds a player can set, in percent (ADR 0029) */
export const SPEEDS: readonly number[] = [100, 90, 80, 70, 60, 50, 40, 30, 20, 10, 0];

export class NoSuchSpeed extends CommandRefused {
  constructor(speed: number) {
    super(`Cannot regulate to ${speed} %: a speed goes from 0 to 100 in steps of 10`);
  }
}

export class NothingToRegulate extends CommandRefused {
  override readonly passes = true;

  constructor(type: PhelopmentIdentifier) {
    super(`Cannot regulate [${type}]: nothing stands there that produces or consumes`);
  }
}

/** as many letters as a name may have */
export const LONGEST_NAME = 20;

/** a name as it is kept: on one line, without space around it */
export const nameFrom = (typed: string) => typed.replace(/\s+/g, ' ').trim();

export class NameTooLong extends CommandRefused {
  constructor(name: string) {
    super(`Cannot rename: [${name}] has more than ${LONGEST_NAME} letters`);
  }
}

export class NoRoomForColony extends CommandRefused {
  override readonly passes = true;

  constructor(planets: number) {
    super(`Cannot colonize: the empire knows how to hold ${planets} planets and no more`);
  }
}

export class IdTaken extends CommandRefused {
  constructor(id: string) {
    super(`Cannot colonize: there is a [${id}] already`);
  }
}

export class StockTooSmall extends CommandRefused {
  override readonly passes = true;

  constructor(planet: string, cost: string) {
    super(`Planet [${planet}] cannot pay ${cost}`);
  }
}

/** ADR 0020: what an empire has observed is immutable */
export class TickObserved extends CommandRefused {
  constructor(tick: TimeUnit, frontier: TimeUnit) {
    super(`Cannot backdate to tick ${tick}: tick ${frontier} is observed`);
  }
}

export class NotCancellable extends CommandRefused {
  constructor(actionId: string, reason: string) {
    super(`Cannot cancel [${actionId}]: ${reason}`);
  }
}
