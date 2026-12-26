import { StaticToken } from '@joist/di';
import { z } from 'zod';
import { ActionTypes, type PhlameJSON, type SaveJSON } from '@phlame/engine';
import type { PhelopmentIdentifier, ResourceIdentifier } from './app/engine';

export type PhlameSave = SaveJSON<ResourceIdentifier, PhelopmentIdentifier>;

/**
 * Where saves live, keyed by session id. The server keeps them in files
 * (`FileSaveStore` in data.server.ts), the static build in localStorage
 * (`BrowserSaveStore` in app/save-store.browser.ts). Every backend hands `load` results through
 * `parseSave`, so a malformed save is refused here and never reaches the engine.
 */
export interface SaveStore {
  /** @throws NotFoundError (404) | SessionCorruptError (401) | SaveSchemaError (401) */
  load(sid: string): Promise<PhlameSave>;
  save(sid: string, save: PhlameSave): Promise<void>;
  exists(sid: string): Promise<boolean>;
}

export const SAVE_STORE = new StaticToken<SaveStore>('SaveStore');

export class NotFoundError extends Error {
  public readonly code = 404;
}
/** a save that cannot be read or replayed: the client sees the same 401 logout hint */
export class SessionCorruptError extends Error {
  public readonly code = 401;
}
/** a save that does not match the v2 schema; the message carries the zod issues */
export class SaveSchemaError extends SessionCorruptError {
  constructor(
    origin: string,
    public readonly issues: z.core.$ZodIssue[],
    pretty: string,
  ) {
    super(`Save ${origin} does not parse:\n${pretty}`);
  }
}

const genesisSchema = z.object({
  universe: z.string(),
  seed: z.string(),
  empire: z.string(),
  planets: z.array(z.string()),
  tick: z.number(),
});

const logEntrySchema = z.object({
  seq: z.number(),
  tick: z.number(),
  type: z.enum(ActionTypes),
  concerns: z.array(z.string()),
  payload: z.record(z.string(), z.unknown()),
});

/** entities are rebuilt by the engine and verified by replay; the schema only checks their slot */
const entitySchema = z.custom<PhlameJSON<ResourceIdentifier, PhelopmentIdentifier>>(
  (v) => typeof v === 'object' && v !== null && !Array.isArray(v),
);

export const saveSchema = z.object({
  version: z.literal(2),
  universe: z.string(),
  genesis: genesisSchema,
  settings: z.object({ timewarp: z.boolean() }),
  empire: z.object({
    id: z.string(),
    entities: z.array(entitySchema),
    log: z.array(logEntrySchema),
    research: entitySchema.optional(),
  }),
}) satisfies z.ZodType<PhlameSave>;

/** @throws SaveSchemaError naming every field that does not parse */
export function parseSave(json: unknown, origin: string): PhlameSave {
  const parsed = saveSchema.safeParse(json);
  if (!parsed.success) {
    throw new SaveSchemaError(origin, parsed.error.issues, z.prettifyError(parsed.error));
  }
  return parsed.data;
}
