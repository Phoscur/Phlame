import { describe, expect, expectTypeOf, it } from 'vite-plus/test';
import type { z } from 'zod';
import { fromGenesis, genesisFor, phormulae } from './app/engine';
import { parseSave, saveSchema, SaveSchemaError, type PhlameSave } from './save-store';

function aSave(): PhlameSave {
  const genesis = genesisFor('EAAAAAAAA', ['PAAAAAAAA'], 7);
  return {
    version: 2,
    universe: phormulae.phingerprint,
    genesis,
    settings: { timewarp: false },
    empire: fromGenesis(genesis).toJSON(),
  };
}

describe('parseSave', () => {
  it('passes a valid v2 save through unchanged', () => {
    const save = aSave();
    expect(parseSave(JSON.parse(JSON.stringify(save)), 'spec')).toEqual(save);
  });

  it('refuses a save without genesis, naming the field', () => {
    const { genesis: _genesis, ...withoutGenesis } = aSave();
    expect(() => parseSave(withoutGenesis, 'spec')).toThrow(SaveSchemaError);
    expect(() => parseSave(withoutGenesis, 'spec')).toThrow(/genesis/);
  });

  it('refuses a save of another version with code 401', () => {
    const save = { ...aSave(), version: 1 };
    expect(() => parseSave(save, 'spec')).toThrow(expect.objectContaining({ code: 401 }));
  });

  it('names the nested field of a malformed log entry', () => {
    const save = aSave();
    const broken = {
      ...save,
      empire: { ...save.empire, log: [{ seq: 'first', tick: 0, type: 'x', concerns: [] }] },
    };
    expect(() => parseSave(broken, 'spec')).toThrow(/empire\.log\[0\]\.seq/);
  });

  it('refuses a log entry whose type is no action type', () => {
    const save = aSave();
    const broken = {
      ...save,
      empire: {
        ...save.empire,
        log: [{ seq: 0, tick: 0, type: 'teleport', concerns: [], payload: {} }],
      },
    };
    expect(() => parseSave(broken, 'spec')).toThrow(/empire\.log\[0\]\.type/);
  });

  it('describes exactly the engine save type, so neither side drifts alone', () => {
    expectTypeOf<z.infer<typeof saveSchema>>().toEqualTypeOf<PhlameSave>();
  });
});
