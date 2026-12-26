import { type TimeUnit, type ResourceIdentifier, type StockJSON } from './resources';
import type { Phelopment, PhelopmentIdentifier, PhelopmentJSON } from './Phelopment';
import { Action, ActionType, ActionTypes, Entity, EventTypes, ID } from './Action';
import type { ConsequenceJSON } from './EmpireLog';
import type { Economy, Estimate, Grade } from './Economy';
import { NotCancellable, QueueFull } from './Command';
import type { Dependency } from './PhelopmentRequirement';

export interface PhlameJSON<
  ResourceType extends ResourceIdentifier,
  UnitType extends PhelopmentIdentifier,
> {
  id: ID;
  tick: TimeUnit;
  stock: StockJSON<ResourceType>;
  phelopments: PhelopmentJSON<UnitType>[];
  actions: (Omit<Action<ActionType>, 'concerns'> & { concerns: ID })[];
  consequences: ConsequenceJSON[];
}

const STEP: Record<Grade, number> = { up: 1, down: -1 };

/** the command id every queue action carries in its payload (generated at the app boundary) */
function actionID(action: Action<ActionType>): string {
  return String(action.consequence.payload['id']);
}

function gradeOf(action: Action<ActionType>) {
  const { phelopmentID, grade } = action.consequence.payload;
  return { type: phelopmentID as PhelopmentIdentifier, grade: grade as Grade };
}

/** FIFO queue estimate for one open command (display only - real transitions are echoes, ADR 0018) */
export interface QueueEstimate {
  action: Action<ActionType>;
  /** tick the costs are (expected to be) fetched; Infinity when never affordable */
  startAt: TimeUnit;
  /** tick the grade (is expected to) apply; Infinity when never affordable */
  completeAt: TimeUnit;
}

export class Phlame<
  ResourceType extends ResourceIdentifier,
  UnitType extends PhelopmentIdentifier,
> implements Entity {
  private readonly echoesById = new Map<string, ConsequenceJSON>();
  private open: Action<ActionType>[];

  constructor(
    public readonly id: ID,
    private economy: Economy<ResourceType, UnitType>,
    private actions: Action<ActionType>[] = [],
    private tick: TimeUnit = 0,
    private consequences: ConsequenceJSON[] = [],
  ) {
    for (const echo of consequences) {
      if (!this.echoesById.has(echo.id)) this.echoesById.set(echo.id, echo);
    }
    this.open = actions.filter((action) => !this.echoOf(actionID(action), 'completed'));
  }

  /**
   * The open build queue: commands without a terminal consequence echo (ADR 0018).
   * Actions are stored chronologically (append), so this IS the FIFO queue.
   */
  get upcoming(): Action<ActionType>[] {
    // TODO drop actions (keep full count on the entity, then - after persistence - paginate long history?)
    return [...this.open];
  }

  /** the consequence echo log - derived facts, never edits of the commands (ADR 0018) */
  get echoes(): readonly ConsequenceJSON[] {
    return [...this.consequences];
  }

  /** the tick a build started at, its costs fetched; undefined while it waits */
  startOf(actionId: string): TimeUnit | undefined {
    return this.echoOf(actionId, 'started')?.at;
  }

  protected echoOf(actionId: string, event: 'started' | 'completed'): ConsequenceJSON | undefined {
    return this.echoesById.get(`${actionId}:${event}`);
  }

  /**
   * Append a consequence echo - deterministic derived id, idempotent (replay-safe)
   */
  protected echo(
    action: Action<ActionType>,
    event: 'started' | 'completed' | 'voided' | 'cancelled',
    at: TimeUnit,
  ) {
    const actionId = actionID(action);
    const closing = event !== 'started';
    const id = `${actionId}:${closing ? 'completed' : event}`;
    if (this.echoesById.has(id)) {
      return;
    }
    const { phelopmentID, grade } = action.consequence.payload;
    const echo: ConsequenceJSON = {
      id,
      at,
      type: EventTypes.CONSEQUENCE,
      concerns: [this.id],
      payload: { action: actionId, event, phelopmentID, grade },
    };
    this.consequences.push(echo);
    this.echoesById.set(id, echo);
    if (closing) this.open = this.open.filter((a) => actionID(a) !== actionId);
  }

  /**
   * Estimate start/completion ticks for the open queue by simulating the
   * Wartefunktion ahead (pure - economy ops return new instances, nothing mutates).
   * Estimates self-correct as ticks pass, exactly like update() will play them.
   */
  get queue(): QueueEstimate[] {
    return this.simulate(this.upcoming);
  }

  /**
   * When a command given now would start and complete, behind all that wait already.
   * Changes nothing and does not ask whether there is a free slot.
   * @returns undefined when there is no such phelopment, or no level above
   */
  forecast(type: PhelopmentIdentifier, grade: Grade): QueueEstimate | undefined {
    const action: Action<ActionType> = {
      type: ActionTypes.UPDATE,
      concerns: this,
      consequence: {
        at: this.tick,
        type: ActionTypes.UPDATE,
        payload: { id: undefined, phelopmentID: type, grade },
      },
    };
    return this.simulate([...this.upcoming, action]).find((e) => e.action === action);
  }

  /** the level of a phelopment once every open command is done; undefined when there is none */
  orderedLevel(type: PhelopmentIdentifier): number | undefined {
    const phelopment = this.phelopments.find((p) => p.type === type);
    if (!phelopment) return undefined;
    return this.upcoming
      .map(gradeOf)
      .filter((command) => command.type === type)
      .reduce((level, { grade }) => level + STEP[grade], phelopment.level);
  }

  /** what an upgrade ordered now would need first, once every open command is done */
  unmet(type: PhelopmentIdentifier): Dependency<PhelopmentIdentifier>[] {
    return this.economy.unmet(type, (needed) => this.orderedLevel(needed) ?? 0);
  }

  /** the level no upgrade leads beyond, Infinity where the rules know none */
  highestLevel(type: PhelopmentIdentifier): number {
    return this.economy.highestLevel(type);
  }

  /**
   * Whether the commands behind an open one count on it: without it, one of them would lead below
   * level 0 or beyond the highest level, or lack what it depends on
   */
  isNeeded(actionId: string): boolean {
    const others = this.upcoming.filter((action) => actionID(action) !== actionId);
    return !this.isPossible(others) && this.isPossible(this.upcoming);
  }

  /** whether each command leads to a level that the rules allow, played in this order */
  private isPossible(commands: Action<ActionType>[]): boolean {
    const levels = new Map<PhelopmentIdentifier, number>(
      this.phelopments.map(({ type, level }) => [type, level]),
    );
    return commands.map(gradeOf).every(({ type, grade }) => {
      const present = levels.get(type);
      if (present === undefined) return true;
      const level = present + STEP[grade];
      levels.set(type, level);
      if (grade === 'down') return level >= 0;
      // what stands elsewhere is not up to these commands
      const missing = this.economy.unmet(type, (needed) => levels.get(needed) ?? Infinity);
      return level <= this.highestLevel(type) && missing.length === 0;
    });
  }

  private simulate(commands: Action<ActionType>[]): QueueEstimate[] {
    const estimates: QueueEstimate[] = [];
    let eco = this.economy;
    let tick = this.tick;
    let blocked = false;
    for (const action of commands) {
      if (blocked) {
        // FIFO: nothing behind an unaffordable command can start
        estimates.push({ action, startAt: Infinity, completeAt: Infinity });
        continue;
      }
      const { type, grade } = gradeOf(action);
      const estimate = eco.estimate(type, grade);
      if (!estimate) {
        // unknown target: update() will void it, the queue moves past it
        continue;
      }

      const started = this.echoOf(actionID(action), 'started');
      let startAt: TimeUnit;
      if (started) {
        startAt = started.at; // costs are already fetched in the live economy
      } else {
        const { wait } = estimate;
        if (wait === Infinity) {
          estimates.push({ action, startAt: Infinity, completeAt: Infinity });
          blocked = true;
          continue;
        }
        startAt = tick + wait;
        if (wait > 0) {
          eco = eco.tick(wait);
          tick = startAt;
        }
        eco = eco.fetch(estimate.cost);
      }
      const completeAt = startAt + estimate.duration;
      estimates.push({ action, startAt, completeAt });
      if (completeAt > tick) {
        eco = eco.tick(completeAt - tick);
        tick = completeAt;
      }
      eco = eco.graded(type, grade);
    }
    return estimates;
  }

  get lastTick(): TimeUnit {
    return this.tick;
  }

  get productionTable() {
    return this.economy.resources.productionTable;
  }

  get phelopments(): readonly Phelopment<ResourceType, UnitType>[] {
    return this.economy.phelopments;
  }

  /** what a grade would take from here on; undefined when there is no such phelopment or level */
  estimate(type: PhelopmentIdentifier, grade: Grade): Estimate<ResourceType> | undefined {
    return this.economy.estimate(type, grade);
  }

  /** build queue capacity, ruled by the Phormulae (interpreted by the economy) */
  get queueSlots(): number {
    return this.economy.queueSlots;
  }

  /**
   * @throws when the build queue is full - the queue capacity is a rule (Phormulae)
   */
  add(action: Action<ActionType>) {
    const slots = this.queueSlots;
    if (this.upcoming.length >= slots) {
      throw new QueueFull(this.upcoming.length, slots);
    }
    this.actions.push(action);
    if (!this.echoOf(actionID(action), 'completed')) this.open.push(action);
    return this;
  }

  /**
   * Close a queued command that has not started building yet with a terminal
   * `cancelled` echo - the command itself stays (ADR 0018)
   * @throws when nothing waits under the id, or once the build started - costs are
   * fetched, cancelling needs a refund (M2)
   */
  cancel(actionId: string) {
    const action = this.upcoming.find((a) => actionID(a) === actionId);
    if (!action) {
      throw new NotCancellable(actionId, 'not queued');
    }
    if (this.echoOf(actionId, 'started')) {
      throw new NotCancellable(actionId, 'already building (refunds are M2 work)');
    }
    this.echo(action, 'cancelled', this.tick);
    return this;
  }

  /**
   * Fast forward the economy to the target tick, working the FIFO build queue
   * (Wartefunktion): wait until affordable, fetch the cost, build, apply the grade.
   * State transitions are appended as consequence echoes - the commands themselves
   * are never touched (ADR 0018).
   * @param tick target game cycle to update to
   */
  update(tick: TimeUnit) {
    while (this.tick < tick) {
      const [active] = this.upcoming;
      if (!active) {
        break;
      }
      const { type, grade } = gradeOf(active);
      const estimate = this.economy.estimate(type, grade);
      if (!estimate) {
        // unknown target: void the command (echoed, so the queue moves on)
        this.echo(active, 'voided', this.tick);
        continue;
      }

      const started = this.echoOf(actionID(active), 'started');
      if (started) {
        const completionTick = started.at + estimate.duration;
        if (completionTick > tick) {
          break; // still building past the target
        }
        const cycles = completionTick - this.tick;
        if (cycles > 0) {
          this.economy = this.economy.tick(cycles);
          this.tick = completionTick;
        }
        this.economy = this.economy.graded(type, grade);
        this.echo(active, 'completed', completionTick);
        continue;
      }

      if (this.economy.resources.stock.isFetchable(estimate.cost)) {
        this.economy = this.economy.fetch(estimate.cost);
        this.echo(active, 'started', this.tick);
        continue;
      }

      // Wartefunktion: wait for production to afford the cost
      const waitTicks = estimate.wait;
      const startTick = this.tick + waitTicks;
      if (waitTicks === Infinity || startTick > tick) {
        break; // keeps waiting (upcoming is echo-based, the command cannot expire)
      }
      this.economy = this.economy.tick(waitTicks);
      this.tick = startTick;
      // affordability is re-checked next iteration (production may be throttled)
    }

    if (tick > this.tick) {
      this.economy = this.economy.tick(tick - this.tick);
      this.tick = tick;
    }
    return this;
  }

  toString(): string {
    return `${this.id} (${this.economy.resources.toString()}) ${this.economy.phelopments.join(', ')}`;
  }

  toJSON(): PhlameJSON<ResourceType, UnitType> {
    const { id, economy, tick, actions, consequences } = this;
    return {
      id,
      tick,
      ...economy.toJSON(),
      actions: actions.map((a) => ({ ...a, concerns: a.concerns.id })),
      // open consequences are state while saves are snapshot-based (ADR 0018)
      consequences: [...consequences],
    };
  }
}
