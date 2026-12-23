import { parseSave, type PhlameSave } from '../save-store';
import type { EngineFactory } from './engine/factory';
import { phormulae } from './engine/phelopments';
import { fromGenesis } from './engine/services';

/** a save as it leaves the browser */
export interface SaveFile {
  name: string;
  text: string;
}

/** what a player needs to tell two saves apart */
export interface SaveSummary {
  empire: string;
  orders: number;
  /** the tick of the snapshot, not of the clock */
  tick: number;
}

export type ImportRefused =
  | { refused: 'shape' | 'universe' | 'replay' }
  /** the save is this many ticks ahead of the clock here */
  | { refused: 'ahead'; ticks: number };

export interface ImportReady {
  imported: SaveSummary;
  /** the save that would be replaced; null when it cannot be loaded */
  stored: SaveSummary | null;
  /** replaces the stored save; nothing is stored before */
  accept(): Promise<void>;
}

/** saves that leave this browser and come back; only the static build keeps its save here */
export interface SaveFiles {
  /** the stored save as it is, a broken one included; null when there is none */
  exportSave(): Promise<SaveFile | null>;
  proveImport(text: string): Promise<ImportReady | ImportRefused>;
}

export class SaveFileError extends Error {
  constructor(
    public readonly refusal: ImportRefused,
    message: string,
  ) {
    super(message);
  }
}

export function summaryOf({ empire }: PhlameSave): SaveSummary {
  return {
    empire: `${empire.id}`,
    orders: empire.log.length,
    tick: empire.entities.reduce((max, e) => Math.max(max, e.tick), 0),
  };
}

function refusedAs<T>(refused: 'shape' | 'replay', run: () => T): T {
  try {
    return run();
  } catch (e) {
    throw new SaveFileError({ refused }, `${e}`);
  }
}

/**
 * Prove a foreign save before it is trusted: schema, then Phingerprint (ADR 0011), then the
 * replay of its log from genesis against its snapshot (ADR 0012/0018).
 * The empire answered is the replay's: nothing the file claims beyond its log gets through.
 * @throws SaveFileError naming the step that failed
 */
export function proveSave(text: string, engine: EngineFactory, now: number): PhlameSave {
  const save = refusedAs('shape', () => parseSave(JSON.parse(text), 'file'));
  for (const universe of [save.universe, save.genesis.universe]) {
    if (universe !== phormulae.phingerprint) {
      throw new SaveFileError({ refused: 'universe' }, `The save is from universe ${universe}`);
    }
  }

  // the schema leaves entities to the engine
  const snapshot = refusedAs('shape', () => engine.createEmpire(save.empire));
  const tick = snapshot.lastTick;
  if (!snapshot.entities.length || !Number.isInteger(tick)) {
    throw new SaveFileError({ refused: 'shape' }, `No planet, or no whole tick: ${tick}`);
  }

  const replayed = refusedAs('replay', () =>
    fromGenesis(save.genesis).applyLog(save.empire.log, tick),
  );
  const proven = JSON.stringify(replayed);
  if (proven !== JSON.stringify(snapshot)) {
    throw new SaveFileError({ refused: 'replay' }, 'The replay does not match the snapshot');
  }

  // an empire ahead of the clock would refuse every order as backdated (ADR 0020)
  if (tick > now) {
    throw new SaveFileError(
      { refused: 'ahead', ticks: tick - now },
      `Tick ${tick} is after ${now}`,
    );
  }
  refusedAs('replay', () => replayed.update(now));
  return { ...save, empire: JSON.parse(proven) as PhlameSave['empire'] };
}
