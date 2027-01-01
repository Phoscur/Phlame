import { ActionTypes, type ID } from './Action';
import { type Command, CommandRefused } from './Command';
import type { Grade } from './Economy';
import type { Empire, EmpireJSON } from './Empire';
import type { LogEntryJSON } from './EmpireLog';
import type { PhelopmentIdentifier } from './Phelopment';
import type { PhlameJSON } from './Phlame';
import type { ResourceIdentifier, TimeUnit } from './resources';

/** an order of a player whose build is done at another time than before, or not at all */
export interface MovedOrder {
  id: string;
  /** the planet that ordered it */
  planet: ID;
  type: PhelopmentIdentifier;
  /** the level it leads to */
  level: number;
  /** when it was done before, and when it is now; undefined while it is not done */
  was?: TimeUnit;
  is?: TimeUnit;
  /** it still found no place in the queue */
  unplayed: boolean;
}

/**
 * Give the commands of a log again, each at its tick or as soon after it as the rules let it
 * (ADR 0036). A command that has to wait holds up those behind it on the same planet, or in the
 * queue of the research. An order that nothing there will ever pay for lets them pass until something
 * does, or it would block the queue. One that the rules refuse for good is left out.
 * @returns the commands that were not carried out
 */
export function replayPatiently<R extends ResourceIdentifier, P extends PhelopmentIdentifier>(
  empire: Empire<R, P>,
  log: readonly LogEntryJSON[],
  until: TimeUnit,
): LogEntryJSON[] {
  const unplayed: LogEntryJSON[] = [];
  let open = [...log].sort((a, b) => a.tick - b.tick || a.seq - b.seq);
  for (;;) {
    const now = empire.lastTick;
    const round = playDue(empire, open, now);
    open = round.open;
    unplayed.push(...round.refused);
    if (now >= until) return [...unplayed, ...open];
    const isHeldUp = open.some(({ tick }) => tick <= now);
    const nextGiven = Math.min(...open.map(({ tick }) => (tick > now ? tick : Infinity)));
    const nextEvent = isHeldUp ? Math.max(now + 1, nextChange(empire, open, now)) : Infinity;
    empire.update(Math.min(until, nextGiven, nextEvent));
  }
}

const orderOf = ({ payload }: LogEntryJSON) => String(payload['id']);

function playDue<R extends ResourceIdentifier, P extends PhelopmentIdentifier>(
  empire: Empire<R, P>,
  given: LogEntryJSON[],
  now: TimeUnit,
) {
  const refused: LogEntryJSON[] = [];
  const heldUp = new Set<ID>();
  let open = given;
  for (const entry of given) {
    if (entry.tick > now || !open.includes(entry)) continue;
    const planet = planetOf(empire, entry);
    const queue = isResearch(empire, entry) ? empire.id : planet;
    const cancelled = open.find((other) => isCancelling(entry, other));
    if (cancelled) {
      open = open.filter((other) => other !== entry && other !== cancelled);
      continue;
    }
    if (heldUp.has(queue)) continue;
    if (!empire.entities.some(({ id }) => id === planet)) {
      if (open.some((other) => isFounding(other, planet))) heldUp.add(queue);
      else {
        refused.push(entry);
        open = open.filter((other) => other !== entry);
      }
      continue;
    }
    if (isBeyondMeans(empire, planet, entry)) continue;
    try {
      const { type, payload } = entry;
      // the log does not say what the player had switched on, and it was let through once
      empire.command(planet, { type, payload, interrupts: true } as Command, now);
    } catch (e) {
      if (!(e instanceof CommandRefused)) throw e;
      if (e.passes) {
        heldUp.add(queue);
        continue;
      }
      refused.push(entry);
    }
    open = open.filter((other) => other !== entry);
  }
  return { open, refused };
}

/** whether the planet lacks something for an order that it does not make either */
function isBeyondMeans<R extends ResourceIdentifier, P extends PhelopmentIdentifier>(
  empire: Empire<R, P>,
  planet: ID,
  entry: LogEntryJSON,
): boolean {
  if (entry.type !== ActionTypes.UPDATE) return false;
  const payer = empire.entities.find(({ id }) => id === planet)!;
  const home = isResearch(empire, entry) ? empire.research : payer;
  const { phelopmentID, grade } = entry.payload as { phelopmentID: P; grade: Grade };
  const estimate = home?.estimate(phelopmentID, grade, payer);
  return !!estimate && payer.ticksUntilItCanPay(estimate.cost) === Infinity;
}

/** the planet a command was given on: a research names the empire as well (ADR 0025) */
export const planetOf = ({ id }: { id: ID }, { concerns }: LogEntryJSON): ID =>
  concerns.find((concerned) => concerned !== id) ?? id;

export const isResearch = <R extends ResourceIdentifier, P extends PhelopmentIdentifier>(
  empire: Empire<R, P>,
  { type, payload }: LogEntryJSON,
) =>
  type === ActionTypes.UPDATE &&
  empire.isTechnology(payload['phelopmentID'] as PhelopmentIdentifier);

const isCancelling = ({ type, payload }: LogEntryJSON, other: LogEntryJSON) =>
  type === ActionTypes.CANCEL && other.payload['id'] === payload['action'];

const isFounding = ({ type, payload }: LogEntryJSON, planet: ID) =>
  type === ActionTypes.COLONIZE && payload['id'] === planet;

/** when a command that waits may be let through at the earliest */
function nextChange<R extends ResourceIdentifier, P extends PhelopmentIdentifier>(
  empire: Empire<R, P>,
  open: LogEntryJSON[],
  now: TimeUnit,
): TimeUnit {
  const queues = empire.research ? [...empire.entities, empire.research] : empire.entities;
  const cost = empire.colonyCost;
  const founders = cost
    ? open
        .filter(({ type, tick }) => type === ActionTypes.COLONIZE && tick <= now)
        .flatMap((entry) => empire.entities.filter(({ id }) => id === planetOf(empire, entry)))
    : [];
  return Math.min(
    ...queues.map((queue) => queue.nextEvent),
    ...founders.map((planet) => now + planet.ticksUntilItCanPay(cost!)),
  );
}

type Snapshot<R extends ResourceIdentifier, P extends PhelopmentIdentifier> = EmpireJSON<R, P>;

const queuesOf = <R extends ResourceIdentifier, P extends PhelopmentIdentifier>({
  entities,
  research,
}: Snapshot<R, P>): PhlameJSON<R, P>[] => (research ? [...entities, research] : entities);

/**
 * How long the orders took together. One that is not done counts as if it took the time twice over, and
 * as more than all others together if it was done before: nothing is worth giving that up.
 */
export function timeTaken<R extends ResourceIdentifier, P extends PhelopmentIdentifier>(
  before: Snapshot<R, P>,
  empire: Snapshot<R, P>,
  until: TimeUnit,
): TimeUnit {
  const [was, is] = [doneIn(before), doneIn(empire)];
  const orders = before.log.filter(({ type }) => type === ActionTypes.UPDATE).map(orderOf);
  const undone = (id: string) => 2 * until * (was.has(id) ? orders.length : 1);
  return orders.reduce((sum, id) => sum + (is.get(id) ?? undone(id)), 0);
}

function doneIn<R extends ResourceIdentifier, P extends PhelopmentIdentifier>(
  empire: Snapshot<R, P>,
): Map<string, TimeUnit> {
  const done = queuesOf(empire)
    .flatMap(({ consequences }) => consequences)
    .filter(({ payload }) => payload['event'] === 'completed');
  return new Map(done.map(({ at, payload }) => [String(payload['action']), at]));
}

/**
 * What a player finds changed in what they ordered, in the order in which they ordered it. What they
 * cancelled is left out.
 */
export function movedOrders<R extends ResourceIdentifier, P extends PhelopmentIdentifier>(
  before: Snapshot<R, P>,
  after: Snapshot<R, P>,
  unplayed: readonly LogEntryJSON[],
): MovedOrder[] {
  const [was, is] = [doneIn(before), doneIn(after)];
  const cancelled = new Set(
    before.log
      .filter(({ type }) => type === ActionTypes.CANCEL)
      .map(({ payload }) => String(payload['action'])),
  );
  const left = new Set(unplayed.map(orderOf));
  const technologies = new Set(before.research?.phelopments.map(({ type }) => type));
  const levels = new Map<string, number>(
    queuesOf(before).flatMap(({ id, phelopments }) =>
      phelopments.map(({ type, level }) => [`${id} ${type}`, level] as const),
    ),
  );
  const orders = before.log
    .filter((entry) => entry.type === ActionTypes.UPDATE && !cancelled.has(orderOf(entry)))
    .map((entry) => {
      const type = entry.payload['phelopmentID'] as PhelopmentIdentifier;
      const planet = planetOf(before, entry);
      const key = `${technologies.has(type as P) ? before.id : planet} ${type}`;
      return { entry, type, planet, key, step: entry.payload['grade'] === 'down' ? -1 : 1 };
    });
  // the level of the snapshot is where the orders led that were done by then
  for (const { entry, key, step } of orders) {
    if (was.has(orderOf(entry))) levels.set(key, (levels.get(key) ?? step) - step);
  }
  return orders
    .map(({ entry, type, planet, key, step }): MovedOrder => {
      const id = orderOf(entry);
      const level = (levels.get(key) ?? 0) + step;
      levels.set(key, level);
      return { id, planet, type, level, was: was.get(id), is: is.get(id), unplayed: left.has(id) };
    })
    .filter((order) => order.was !== order.is || order.unplayed);
}
