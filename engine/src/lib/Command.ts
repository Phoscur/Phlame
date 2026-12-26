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
    }
  | { type: 'cancel'; payload: { action: string } }
);

/** the rules say no to a command that is well-formed; nothing is logged then */
export class CommandRefused extends Error {}

export class QueueFull extends CommandRefused {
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
  constructor(
    type: PhelopmentIdentifier,
    readonly unmet: Dependency<PhelopmentIdentifier>[],
  ) {
    const needed = unmet.map((needs) => `[${needs.type}] at level ${needs.level}`).join(', ');
    super(`Cannot upgrade [${type}]: it needs ${needed}`);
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
