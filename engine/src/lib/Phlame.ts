import type { ResourceCollection, ResourceIdentifier, StockJSON, TimeUnit } from './resources';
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
  /** what the player calls it; its id as long as it has no name (ADR 0033) */
  name: string;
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
  /** what keeps it from starting when its turn comes; undefined when nothing does */
  waitsFor?: Obstacle;
}

/** the stock is too small, or the laboratory changes its level (ADR 0028) */
export type Obstacle = 'stock' | 'interruption';

/**
 * Plays the queues of all up to a tick, from one event to the next; to Infinity, it plays as far as
 * the stocks lead. At a tick, what is done is done first, then each takes from the stocks in turn.
 */
function play<ResourceType extends ResourceIdentifier, UnitType extends PhelopmentIdentifier>(
  crew: readonly Phlame<ResourceType, UnitType>[],
  tick: TimeUnit,
) {
  for (;;) {
    const now = Math.min(...crew.map(({ lastTick }) => lastTick));
    if (now >= tick) return;
    const present = crew.filter(({ lastTick }) => lastTick === now);
    for (const member of present) member.workQueue();
    const events = crew.map((member) =>
      member.lastTick > now ? member.lastTick : member.nextEvent,
    );
    const next = Math.min(tick, ...events);
    if (next === Infinity) return;
    for (const member of present) member.passUntil(next);
  }
}

export class Phlame<
  ResourceType extends ResourceIdentifier,
  UnitType extends PhelopmentIdentifier,
> implements Entity {
  private readonly echoesById = new Map<string, ConsequenceJSON>();
  private open: Action<ActionType>[];
  /** what each order found in its way first */
  private readonly obstacles = new Map<string, Obstacle>();

  /**
   * All whose orders draw on the same stocks, in the order in which they take from them: time passes
   * for them together. Only itself until an empire with technologies takes it in.
   */
  crew: readonly Phlame<ResourceType, UnitType>[] = [this];
  /** the planets that go by the technologies which are researched here (ADR 0030) */
  private pupils: readonly Phlame<ResourceType, UnitType>[] = [];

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
   * When the open commands start and complete if nobody orders anything more. It plays copies of
   * the crew ahead the way update() will play it, so it knows what the others take from the stock.
   */
  get queue(): QueueEstimate[] {
    return this.foresee(this.open);
  }

  /**
   * When a command given now would start and complete, behind all that wait already.
   * Changes nothing and does not ask whether there is a free slot.
   * @param payer whose stock pays for it, its own when left out
   * @returns undefined when there is no such phelopment, or no level above
   */
  forecast(
    type: PhelopmentIdentifier,
    grade: Grade,
    payer: Entity = this,
  ): QueueEstimate | undefined {
    const action: Action<ActionType> = {
      type: ActionTypes.UPDATE,
      concerns: payer,
      consequence: {
        at: this.tick,
        type: ActionTypes.UPDATE,
        payload: { id: 'forecast', phelopmentID: type, grade },
      },
    };
    return this.foresee([...this.open, action]).find((e) => e.action === action);
  }

  private foresee(commands: Action<ActionType>[]): QueueEstimate[] {
    const copies = this.crew.map((member) =>
      member.rehearsal(member === this ? commands : member.open),
    );
    const copyOf = (member: Phlame<ResourceType, UnitType>) => copies[this.crew.indexOf(member)];
    copies.forEach((copy, i) => {
      copy.crew = copies;
      copy.pupils = this.crew[i].pupils.map(copyOf);
    });
    play(copies, Infinity);
    const copy = copyOf(this);
    return commands
      .filter((action) => copy.echoOf(actionID(action), 'completed')?.payload['event'] !== 'voided')
      .map((action) => ({
        action,
        startAt: copy.startOf(actionID(action)) ?? Infinity,
        completeAt: copy.echoOf(actionID(action), 'completed')?.at ?? Infinity,
        waitsFor: copy.obstacles.get(actionID(action)),
      }));
  }

  /** a copy that knows of its history only what still counts */
  protected rehearsal(commands: Action<ActionType>[]): Phlame<ResourceType, UnitType> {
    const started = commands.flatMap((action) => this.echoOf(actionID(action), 'started') ?? []);
    const interruptions = this.consequences.filter(
      (echo) => this.isInterruption(echo) && !started.includes(echo),
    );
    const known = [...interruptions, ...started];
    return new Phlame(this.id, this.economy, [...commands], this.tick, known);
  }

  private isInterruption({ payload }: ConsequenceJSON): boolean {
    return this.economy.interruptsResearch(payload['phelopmentID'] as PhelopmentIdentifier);
  }

  /**
   * Whether an order given here would interrupt a research that this planet pays for, or be a research
   * that the laboratory holds up: as long as an order for the one is open, the other gets in its way
   */
  wouldInterrupt(type: PhelopmentIdentifier): boolean {
    if (this.economy.interruptsResearch(type)) {
      return this.crew.some(
        (member) => member !== this && member.open.some((order) => member.payerOf(order) === this),
      );
    }
    const isResearch = this.levelOf(type) === undefined;
    return (
      isResearch && this.open.some((order) => this.economy.interruptsResearch(gradeOf(order).type))
    );
  }

  /** whether a research that this planet pays for stands still at present */
  get interruptsResearch(): boolean {
    const [head] = this.open;
    const started = head && this.echoOf(actionID(head), 'started');
    return !!started && this.isInterruption(started);
  }

  /** for how long a research that this planet pays for has stood still since then */
  interruptedSince(start: TimeUnit): TimeUnit {
    let ticks = 0;
    // none began before the start, because a research waits for those
    for (let i = this.consequences.length - 1; i >= 0; i--) {
      const echo = this.consequences[i];
      if (echo.at < start) break;
      if (echo.payload['event'] !== 'started' || !this.isInterruption(echo)) continue;
      ticks +=
        (this.echoOf(String(echo.payload['action']), 'completed')?.at ?? this.tick) - echo.at;
    }
    return ticks;
  }

  private restedSince(start: TimeUnit, command: Action<ActionType>): TimeUnit {
    const payer = this.payerOf(command);
    return payer === this ? 0 : payer.interruptedSince(start);
  }

  /** a research rests while the planet that pays for it interrupts it */
  private rests(command: Action<ActionType>): boolean {
    const payer = this.payerOf(command);
    return payer !== this && payer.interruptsResearch;
  }

  private obstacleOf(
    command: Action<ActionType>,
    cost: ResourceCollection<ResourceType>,
  ): Obstacle | undefined {
    if (this.rests(command)) return 'interruption';
    return this.payerOf(command).canPay(cost) ? undefined : 'stock';
  }

  /** the done part of a started order, from 0 to 1 */
  progressOf(actionId: string): number {
    const action = this.open.find((a) => actionID(a) === actionId);
    const start = this.startOf(actionId);
    const estimate = action && this.estimateOf(action);
    if (!estimate || start === undefined) return 0;
    const worked = this.tick - start - this.restedSince(start, action);
    return Math.min(1, worked / estimate.duration);
  }

  /** lets the planets go by what is known here, now and after every research */
  teach(pupils: readonly Phlame<ResourceType, UnitType>[]) {
    this.pupils = pupils;
    for (const pupil of pupils) pupil.economy = pupil.economy.knowing(this.phelopments);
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

  /**
   * What an upgrade ordered now would need first, once every open command is done
   * @param beside where the rest may stand; only what stands already counts there
   */
  unmet(
    type: PhelopmentIdentifier,
    beside?: Phlame<ResourceType, UnitType>,
  ): Dependency<PhelopmentIdentifier>[] {
    return this.economy.unmet(
      type,
      (needed) => this.orderedLevel(needed) ?? beside?.levelOf(needed) ?? 0,
    );
  }

  levelOf(type: PhelopmentIdentifier): number | undefined {
    return this.phelopments.find((phelopment) => phelopment.type === type)?.level;
  }

  /** in percent, undefined when there is no such phelopment */
  speedOf(type: PhelopmentIdentifier): number | undefined {
    return this.phelopments.find((phelopment) => phelopment.type === type)?.speed;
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

  get lastTick(): TimeUnit {
    return this.tick;
  }

  /** the rules it goes by */
  get phormulae() {
    return this.economy.phormulae;
  }

  get productionTable() {
    return this.economy.resources.productionTable;
  }

  get phelopments(): readonly Phelopment<ResourceType, UnitType>[] {
    return this.economy.phelopments;
  }

  /**
   * What a grade would take from here on; undefined when there is no such phelopment or level
   * @param payer the planet that would pay for it, itself when left out
   */
  estimate(
    type: PhelopmentIdentifier,
    grade: Grade,
    payer: Phlame<ResourceType, UnitType> = this,
  ): Estimate<ResourceType> | undefined {
    if (payer === this) return this.economy.estimate(type, grade);
    const others = this.crew.filter((member) => member !== payer && member !== this);
    return this.economy.estimate(
      type,
      grade,
      payer.phelopments,
      others.map(({ phelopments }) => phelopments),
    );
  }

  /** undefined until the player gives it one */
  get name(): string | undefined {
    return this.economy.name === this.id ? undefined : this.economy.name;
  }

  /** at once; without a letter it is nameless again */
  rename(name: string) {
    this.economy = this.economy.named(name || this.id);
    return this;
  }

  canPay(cost: ResourceCollection<ResourceType>): boolean {
    return this.economy.stock.isFetchable(cost);
  }

  /** how long its stock still grows until then, as things stand; Infinity when it never will */
  ticksUntilItCanPay(cost: ResourceCollection<ResourceType>): TimeUnit {
    return this.economy.ticksUntilAffordable(cost);
  }

  /** whether something stands here whose speed makes a difference */
  isRegulable(type: PhelopmentIdentifier): boolean {
    return (this.levelOf(type) ?? 0) > 0 && this.economy.isRegulable(type);
  }

  /** at once, and beside the queue (ADR 0029) */
  regulate(type: PhelopmentIdentifier, speed: number) {
    this.economy = this.economy.regulated(type, speed);
    return this;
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
   * Fast forward to the target tick, together with the crew, working the FIFO queue
   * (Wartefunktion): wait until affordable, fetch the cost, build, apply the grade.
   * State transitions are appended as consequence echoes - the commands themselves
   * are never touched (ADR 0018).
   * @param tick target game cycle to update to
   */
  update(tick: TimeUnit) {
    play(this.crew, tick);
    return this;
  }

  /** whose stock a command is paid from: a research names the planet that ordered it (ADR 0025) */
  private payerOf({ concerns }: Action<ActionType>): Phlame<ResourceType, UnitType> {
    return this.crew.find(({ id }) => id === concerns.id) ?? this;
  }

  private estimateOf(command: Action<ActionType>) {
    const { type, grade } = gradeOf(command);
    return this.estimate(type, grade, this.payerOf(command));
  }

  /** all that can happen in the queue before time passes on */
  workQueue() {
    for (let [head] = this.open; head; [head] = this.open) {
      if (this.startOf(actionID(head)) !== undefined) return;
      const estimate = this.estimateOf(head);
      if (!estimate) {
        // unknown target: void the command (echoed, so the queue moves on)
        this.echo(head, 'voided', this.tick);
        continue;
      }
      const obstacle = this.obstacleOf(head, estimate.cost);
      if (obstacle) {
        if (!this.obstacles.has(actionID(head))) this.obstacles.set(actionID(head), obstacle);
        return;
      }
      this.payerOf(head).pay(estimate.cost);
      this.echo(head, 'started', this.tick);
    }
  }

  /** at once; false when its stock is too small, which then stays as it is */
  pay(cost: ResourceCollection<ResourceType>): boolean {
    if (!this.canPay(cost)) return false;
    this.economy = this.economy.fetch(cost);
    return true;
  }

  /** the tick at which something can happen in the queue, once it has been worked; Infinity for never */
  get nextEvent(): TimeUnit {
    const [head] = this.open;
    const estimate = head && this.estimateOf(head);
    // what interrupts it ends with an event of its own
    if (!estimate || this.rests(head)) return Infinity;
    const start = this.startOf(actionID(head));
    if (start !== undefined) return start + estimate.duration + this.restedSince(start, head);
    const { economy } = this.payerOf(head);
    // once a resource runs out the rates are others, and with them the time to wait
    const sameRates = Math.max(1, economy.resources.validFor);
    return this.tick + Math.min(sameRates, economy.ticksUntilAffordable(estimate.cost));
  }

  /** time passes, and what is done by then is done */
  passUntil(tick: TimeUnit) {
    this.economy = this.economy.tick(tick - this.tick);
    this.tick = tick;
    const [head] = this.open;
    if (!head || this.startOf(actionID(head)) === undefined || this.nextEvent > tick) return;
    const { type, grade } = gradeOf(head);
    this.economy = this.economy.graded(type, grade);
    for (const pupil of this.pupils) pupil.economy = pupil.economy.knowing(this.phelopments);
    this.echo(head, 'completed', tick);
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
