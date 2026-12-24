import { beforeEach, describe, expect, it } from 'vite-plus/test';
import { Injector } from '@joist/di';
import type { LogEntryJSON } from '@phlame/engine';
import type { EmpireEntity } from './factory';
import { EmpireService } from './services';
import { universe } from './universe';

const BIRTH = 100;
const LOADED = 110;
const NOW = 150;
const genesis = universe.genesis('E', ['P'], BIRTH);
const build = (id: string, at: number) =>
  ({ type: 'update', payload: { id, phelopmentID: 'mine-metallic', grade: 'up' }, at }) as const;

/** the trusted empire: it only moves when something is ordered (ADR 0020) */
let trusted: EmpireEntity;
/** the empire on the page: loaded from the trusted one, then moved along with the clock */
let shown: EmpireService;

const command = (id: string, at: number): LogEntryJSON => trusted.command('P', build(id, at), NOW);
const present = () => JSON.stringify(universe.birth(genesis).applyLog(trusted.log, NOW));

beforeEach(() => {
  trusted = universe.birth(genesis);
  command('before', LOADED);
  shown = new Injector().inject(EmpireService);
  shown.setupFromJSON(JSON.parse(JSON.stringify(trusted)));
  shown.current.update(NOW);
});

describe('a command given into the unobserved window', () => {
  it('shows on the page as if it had been there all along', () => {
    shown.follow([command('late', LOADED + 5)]);

    expect(JSON.stringify(shown.current)).toBe(present());
    expect(shown.getEntity('P').upcoming).toHaveLength(0);
    expect(shown.getEntity('P')).toBe(shown.current.entities[0]);
  });

  it('keeps the commands given since the page was loaded', () => {
    shown.follow([command('first', LOADED + 5)]);
    shown.follow([command('second', LOADED + 5), command('third', LOADED + 20)]);
    shown.follow([command('now', NOW)]);

    expect(shown.current.log).toEqual(trusted.log);
    expect(JSON.stringify(shown.current)).toBe(present());
  });

  it('survives a page that revives the empire from its present state', () => {
    shown.follow([command('first', LOADED + 5)]);
    shown.setupFromJSON(JSON.parse(JSON.stringify(shown.current)));
    shown.follow([command('second', LOADED + 7)]);

    expect(JSON.stringify(shown.current)).toBe(present());
  });

  it('moves the frontier from the loaded snapshot to the last command', () => {
    expect(shown.frontier).toBe(LOADED);
    shown.follow([command('late', LOADED + 5)]);
    expect(shown.frontier).toBe(LOADED + 5);
    shown.setupFromJSON(JSON.parse(JSON.stringify(shown.current)));
    expect(shown.frontier).toBe(LOADED + 5);
  });
});
