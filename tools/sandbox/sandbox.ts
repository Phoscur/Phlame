import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Injector } from '@joist/di';
import {
  ActionTypes,
  type Action,
  type ActionType,
  type Estimate,
  type GenesisJSON,
  type Grade,
  type LogEntryJSON,
  type Proof,
  type SaveJSON,
  type TimeUnit,
} from '@phlame/engine';
// deliberately NOT the app barrel (it exports DOM custom elements) - config modules only
import { homeOf, researchOf } from '../../src/app/engine/next-level';
import type { PhelopmentIdentifier } from '../../src/app/engine/phelopments';
import type { ResourceIdentifier } from '../../src/app/engine/resources';
import { gameUniverse, sandboxUniverse } from '../../src/app/engine/universe';
import { actionID } from '../../src/app/engine/ids';
import { EngineFactory, type EmpireEntity, type PhlameEntity } from '../../src/app/engine/factory';

/** the sandbox's concrete v2 save: genesis + empire, replay-verifiable (ADR 0012/0018) */
export type SandboxSave = SaveJSON<ResourceIdentifier, PhelopmentIdentifier>;

export interface PhelopmentRow {
  type: PhelopmentIdentifier;
  level: number;
  speed: number;
  upgradeCost: string;
  upgradeTime: TimeUnit;
}

const SAVE_FOLDER = join('data', 'console');

/** a save of the game stays in its own universe, everything else plays in that of the sandbox */
const universeOf = (save: { universe: string }) =>
  gameUniverse.owns(save) ? gameUniverse : sandboxUniverse;

function queued(home: PhlameEntity, runs: string): string[] {
  const orders = home.upcoming.map((a) => {
    const { id, phelopmentID, grade } = a.consequence.payload;
    // consequence.at is the orderedAt tick; progress is an echo (ADR 0018)
    const start = home.startOf(String(id));
    const status = start === undefined ? 'waiting' : `${runs} since ${start}`;
    return `[${String(id)}] ${String(phelopmentID)} ${String(grade)} ordered@${a.consequence.at} (${status})`;
  });
  if (orders.length === 0) return [];
  return [`  queued (${orders.length}/${home.queueSlots}): ${orders.join(', ')}`];
}

/**
 * Sandbox - the MCP-agnostic core shared by the console REPL and the MCP server
 * (PLAN-MCP: "engine-ui reborn"). Deterministic: time only advances via advance()/
 * advanceTo(); a realtime driver (console --realtime) owns its own Zeitgeber.
 * Plays through the real M1 path: Empire.enqueue -> projection -> Phlame.update.
 */
export class Sandbox {
  private currentTick: TimeUnit;
  public empire: EmpireEntity;

  constructor(
    readonly name: string,
    readonly genesis: GenesisJSON,
    empire: EmpireEntity,
    tick: TimeUnit = 0,
  ) {
    this.empire = empire;
    this.currentTick = tick;
  }

  static create(name = 'Sandbox', planetID = `${name}-1`, tick: TimeUnit = 0): Sandbox {
    const genesis = sandboxUniverse.genesis(name, [planetID], tick);
    return new Sandbox(name, genesis, sandboxUniverse.birth(genesis), tick);
  }

  static fromJSON(stored: SandboxSave): Sandbox {
    const universe = universeOf(stored);
    const save = universe.adopt(stored);
    if (!save) {
      throw new Error(
        `Phingerprint mismatch: save is from universe ${stored.universe}, ` +
          `current rules are ${universe.phingerprint} and lead elsewhere (ADR 0023)`,
      );
    }
    const factory = new Injector().inject(EngineFactory);
    const empire = factory.createEmpire(save.empire);
    // name and tick are derived: the genesis names the empire, the snapshot carries its tick
    return new Sandbox(`${save.genesis.empire}`, save.genesis, empire, empire.lastTick);
  }

  get tick(): TimeUnit {
    return this.currentTick;
  }

  private get universe() {
    return universeOf(this.genesis);
  }

  get phingerprint(): string {
    return this.universe.phingerprint;
  }

  planet(id?: string): PhlameEntity {
    const planet = id
      ? this.empire.entities.find((e) => `${e.id}` === id)
      : this.empire.entities[0];
    if (!planet) {
      throw new Error(
        `Unknown planet: ${id} (have: ${this.empire.entities.map((e) => e.id).join(', ')})`,
      );
    }
    return planet;
  }

  /** Advance the empire by n ticks on the shared timeline */
  advance(ticks: TimeUnit): this {
    return this.advanceTo(this.currentTick + ticks);
  }

  advanceTo(tick: TimeUnit): this {
    if (tick <= this.currentTick) {
      return this; // time only moves forward
    }
    this.currentTick = tick;
    this.empire.update(tick);
    return this;
  }

  /**
   * The standing M0 invariant as a callable check (PLAN-MCP flagship):
   * derive a fresh empire from genesis, apply the command log, compare snapshots.
   */
  replayCheck(): Proof<ResourceIdentifier, PhelopmentIdentifier> {
    return this.universe.prove(this.genesis, this.empire);
  }

  /**
   * Queue an up-/downgrade action (Wartefunktion: costs are fetched once affordable,
   * the build starts then - Phlame.update corrects the estimate as time passes)
   */
  grade(
    type: string,
    direction: Grade,
    planetID?: string,
    atTick?: TimeUnit,
  ): { id: string; at: TimeUnit; duration: TimeUnit; wait: TimeUnit; cost: string } {
    const queueAt = atTick ?? this.currentTick;
    if (queueAt > this.currentTick) {
      throw new Error(
        `Cannot order at tick ${queueAt}: the session is at tick ${this.currentTick}`,
      );
    }
    const planet = this.planet(planetID);
    const { cost, duration, wait } = this.estimate(planet, type, direction);

    // display estimate only - actual start/completion are consequence echoes (ADR 0018)
    const at = queueAt + (wait === Infinity ? duration : wait + duration);
    // ids are generated here at the tool boundary - the engine stays pure (ADR 0009)
    const id = actionID();
    const payload = { id, phelopmentID: type, grade: direction };
    if (queueAt < this.empire.lastTick) {
      // sandbox god mode (ADR 0020): the engine refuses to backdate below the observed
      // frontier, the lab rebases instead - the command is slotted into the log at its
      // tick and the live state re-derived from genesis, so replay ≡ live still holds.
      // Retroactive costs may rewrite later echoes: that IS the experiment.
      this.rebase({
        seq: this.empire.seq,
        tick: queueAt,
        type: ActionTypes.UPDATE,
        concerns: [...new Set([homeOf(planet, type as PhelopmentIdentifier).id, planet.id])],
        payload,
      });
    } else {
      // commands enter through the empire's trusted log (ADR 0012)
      const command = { type: ActionTypes.UPDATE, payload, at: queueAt, interrupts: true } as const;
      this.empire.command(planet.id, command, queueAt);
    }

    return { id, at, duration, wait, cost: cost.prettyAmount };
  }

  /**
   * Slot a command into the past and re-derive the live state from genesis + log.
   * Sandbox-only (ADR 0020): production never rewrites observed time.
   */
  rebase(entry: LogEntryJSON): this {
    this.empire = this.empire.replayedWith(entry, this.universe.birth(this.genesis));
    return this;
  }

  /**
   * Cancel a waiting action by its id through the empire log, as the app does (ADR 0012);
   * false if nothing is queued under it
   * @throws when the build already started (refunds are M2)
   */
  cancel(actionId: string, planetID?: string): boolean {
    const planet = this.planet(planetID);
    const open = [...planet.upcoming, ...(researchOf(planet)?.upcoming ?? [])];
    if (!open.some((a) => a.consequence.payload['id'] === actionId)) {
      return false;
    }
    this.empire.cancel(actionId, planet, this.currentTick);
    return true;
  }

  list(planetID?: string): PhelopmentRow[] {
    const planet = this.planet(planetID);
    const all = [...planet.phelopments, ...(researchOf(planet)?.phelopments ?? [])];
    return all.map(({ type, level, speed }) => {
      const upgrade = homeOf(planet, type).estimate(type, 'up', planet);
      return {
        type,
        level,
        speed,
        upgradeCost: upgrade?.cost.prettyAmount ?? 'none, highest level',
        upgradeTime: upgrade?.duration ?? 0,
      };
    });
  }

  private estimate(
    planet: PhlameEntity,
    type: string,
    direction: Grade,
  ): Estimate<ResourceIdentifier> {
    const home = homeOf(planet, type as PhelopmentIdentifier);
    const estimate = home.estimate(type, direction, planet);
    if (!estimate && home.levelOf(type) !== undefined) {
      throw new Error(`${type} is at its highest level, ${planet.highestLevel(type)}`);
    }
    if (!estimate) {
      const have = planet.phelopments.map((p) => p.type).join(', ');
      throw new Error(`Unknown phelopment: ${type} (have: ${have})`);
    }
    if (home === planet) return estimate;
    const { startAt } = home.forecast(type, direction, planet)!;
    return { cost: estimate.cost, duration: estimate.duration, wait: startAt - planet.lastTick };
  }

  upcoming(planetID?: string): Action<ActionType>[] {
    const planet = this.planet(planetID);
    return [...planet.upcoming, ...(researchOf(planet)?.upcoming ?? [])];
  }

  /** Render the sandbox's state as plain text (console + MCP text content) */
  state(): string {
    const lines = [
      `Empire ${this.empire.id} @ tick ${this.currentTick} [universe ${this.phingerprint}]`,
    ];
    for (const planet of this.empire.entities) {
      const { id, stock, phelopments } = planet.toJSON();
      lines.push(``, `Planet ${id} (tick ${planet.lastTick})`);
      lines.push(`  stock: ${stock.resources.map((r) => `${r.amount} ${r.type}`).join(', ')}`);
      for (const row of planet.productionTable) {
        const [type, rate, amount] = row;
        const sign = rate > 0 ? '+' : '';
        lines.push(`  ${String(type).padEnd(12)} ${sign}${rate}/tick (${amount})`);
      }
      lines.push(
        `  phelopments: ${phelopments.map((p) => `${p.type} L${p.level}${p.speed < 100 ? ` @${p.speed}%` : ''}`).join(', ')}`,
      );
      lines.push(...queued(planet, 'building'));
    }
    const { research } = this.empire;
    if (research) {
      const levels = research.phelopments.map(({ type, level }) => `${type} L${level}`);
      lines.push(``, `Technologies: ${levels.join(', ')}`, ...queued(research, 'researching'));
    }
    return lines.join('\n');
  }

  toJSON(): SandboxSave {
    // the sandbox lab lives in the unobserved window (Sandbox.rebase) - timewarp on
    return this.universe.save(this.genesis, { timewarp: true }, this.empire);
  }

  async save(name = this.name): Promise<string> {
    await mkdir(SAVE_FOLDER, { recursive: true });
    const file = join(SAVE_FOLDER, `${sanitize(name)}.json`);
    await writeFile(file, JSON.stringify(this.toJSON(), null, 2));
    return file;
  }

  static async load(name: string): Promise<Sandbox> {
    const file = join(SAVE_FOLDER, `${sanitize(name)}.json`);
    const save = JSON.parse(await readFile(file, 'utf8')) as SandboxSave;
    return Sandbox.fromJSON(save);
  }
}

/** save names become file names - keep them boring (no traversal, see Data sid fix) */
function sanitize(name: string): string {
  const safe = name.replace(/[^a-zA-Z0-9_-]/g, '');
  if (!safe) {
    throw new Error(`Invalid save name: ${name}`);
  }
  return safe;
}
