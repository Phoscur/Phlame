import { ActionTypes } from './Action';
import type { LogEntryJSON } from './EmpireLog';

/** what one more try costs is a replay of the whole log */
const TRIES = 100;

const isOrder = ({ type }: LogEntryJSON) => type === ActionTypes.UPDATE;
const typeOf = ({ payload }: LogEntryJSON) => payload['phelopmentID'];

/** two neighbours in one queue, by their places in the log; neither was cancelled */
function neighbours(
  log: readonly LogEntryJSON[],
  queueOf: (entry: LogEntryJSON) => string,
): [number, number][] {
  const cancelled = new Set(
    log.filter(({ type }) => type === ActionTypes.CANCEL).map(({ payload }) => payload['action']),
  );
  const pairs: [number, number][] = [];
  const last = new Map<string, number>();
  for (const [place, entry] of log.entries()) {
    if (!isOrder(entry) || cancelled.has(entry.payload['id'])) continue;
    const before = last.get(queueOf(entry));
    if (before !== undefined) pairs.push([before, place]);
    last.set(queueOf(entry), place);
  }
  return pairs;
}

function swapped(log: readonly LogEntryJSON[], a: number, b: number): LogEntryJSON[] {
  const orders = [...log];
  orders[a] = { ...log[a], payload: log[b].payload };
  orders[b] = { ...log[b], payload: log[a].payload };
  return orders;
}

/**
 * The same orders, given at the same times, in an order that takes less time: neighbours change places
 * as long as that helps (ADR 0036). It finds a better order, not always the best.
 * @param queueOf two orders change places only within one queue
 * @param rate plays a log and tells how long its orders took; less is better
 */
export function betterOrder(
  log: readonly LogEntryJSON[],
  queueOf: (entry: LogEntryJSON) => string,
  rate: (log: readonly LogEntryJSON[]) => number,
): readonly LogEntryJSON[] {
  let best = log;
  let shortest = rate(log);
  let tries = TRIES;
  for (let hasImproved = true; hasImproved;) {
    hasImproved = false;
    for (const [a, b] of neighbours(best, queueOf)) {
      if (typeOf(best[a]) === typeOf(best[b])) continue;
      if (tries-- <= 0) return best;
      const other = swapped(best, a, b);
      const took = rate(other);
      if (took >= shortest) continue;
      [best, shortest, hasImproved] = [other, took, true];
    }
  }
  return best;
}
