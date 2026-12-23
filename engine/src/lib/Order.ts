import type { Grade } from './Economy';
import type { PhelopmentIdentifier } from './Phelopment';
import type { TimeUnit } from './resources';

/** what a player can order on one of their planets */
export type OrderCommand = {
  /** the tick to order at (ADR 0020); now when left out */
  at?: TimeUnit;
} & (
  | {
      type: 'update';
      payload: { id: string; phelopmentID: PhelopmentIdentifier; grade: Grade };
    }
  | { type: 'cancel'; payload: { action: string } }
);

/** the rules say no to an order that is well-formed; nothing is logged then */
export class OrderRefused extends Error {}

export class QueueFull extends OrderRefused {
  constructor(waiting: number, slots: number) {
    super(`Queue is full (${waiting}/${slots})`);
  }
}

/** ADR 0020: what an empire has observed is immutable */
export class TickObserved extends OrderRefused {
  constructor(tick: TimeUnit, frontier: TimeUnit) {
    super(`Cannot backdate to tick ${tick}: tick ${frontier} is observed`);
  }
}

export class NotCancellable extends OrderRefused {
  constructor(actionId: string, reason: string) {
    super(`Cannot cancel [${actionId}]: ${reason}`);
  }
}
