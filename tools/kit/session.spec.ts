import { describe, expect, it } from 'vite-plus/test';
import { GameSession } from './session';
import { phormulae } from '../../src/app/engine/phelopments';

describe('GameSession (console/MCP kit)', () => {
  it('creates a fresh empire and advances deterministically', () => {
    const session = GameSession.create('Test');
    expect(session.tick).toBe(0);
    expect(session.state()).toContain('Empire Test @ tick 0');

    session.advance(100);
    expect(session.tick).toBe(100);
    expect(session.planet().lastTick).toBe(100);
    // time only moves forward
    session.advanceTo(50);
    expect(session.tick).toBe(100);
  });

  it('lists phelopments with costs and build times from the Phormulae', () => {
    const session = GameSession.create('Costs');
    const rows = session.list();
    const mine = rows.find((r) => r.type === 'mine-metallic');
    expect(mine).toBeDefined();
    expect(mine?.level).toBe(1);
    expect(mine?.upgradeCost).toContain('metallic');
    expect(mine?.upgradeTime).toBeGreaterThan(0);
  });

  it('queues an upgrade action whose consequence applies after the build duration', () => {
    const session = GameSession.create('Builder');
    const before = session.list().find((r) => r.type === 'mine-metallic')?.level;
    const { at, duration } = session.grade('mine-metallic', 'up');
    expect(duration).toBeGreaterThan(0);
    expect(at).toBe(duration); // queued at tick 0
    expect(session.upcoming()).toHaveLength(1);

    session.advance(duration - 1);
    expect(session.list().find((r) => r.type === 'mine-metallic')?.level).toBe(before);
    session.advance(1);
    expect(session.list().find((r) => r.type === 'mine-metallic')?.level).toBe((before ?? 0) + 1);
    expect(session.upcoming()).toHaveLength(0);
  });

  it('shows which build runs since when, and which one waits', () => {
    const session = GameSession.create('Running');
    session.grade('mine-metallic', 'up');
    session.grade('power-solar', 'up');
    session.advance(1);
    expect(session.state()).toContain('mine-metallic up ordered@0 (building since 0)');
    expect(session.state()).toContain('power-solar up ordered@0 (waiting)');
  });

  it('cancels a queued action by id, but not twice', () => {
    const session = GameSession.create('Canceller');
    const { id } = session.grade('mine-metallic', 'up');
    expect(session.upcoming()).toHaveLength(1);
    expect(session.state()).toContain(`[${id}] mine-metallic up`);

    expect(session.cancel(id)).toBe(true);
    expect(session.upcoming()).toHaveLength(0);
    expect(session.cancel(id)).toBe(false);

    // the cancelled build never happens
    session.advance(50);
    expect(session.list().find((r) => r.type === 'mine-metallic')?.level).toBe(1);
  });

  it('cancels through the empire log, so a reload keeps it cancelled', () => {
    const session = GameSession.create('LogCanceller');
    session.grade('mine-metallic', 'up');
    const { id } = session.grade('mine-crystalline', 'up');
    session.advance(1);
    expect(session.cancel(id)).toBe(true);
    expect(session.empire.log.map((e) => e.type)).toEqual(['update', 'update', 'cancel']);
    expect(session.empire.log[2].payload).toEqual({ action: id });
    expect(session.replayCheck().ok).toBe(true);

    const restored = GameSession.fromJSON(JSON.parse(JSON.stringify(session.toJSON())));
    expect(restored.upcoming().map((a) => a.consequence.payload.id)).not.toContain(id);
    expect(restored.replayCheck().ok).toBe(true);
  });

  it('rejects unknown phelopments and planets with helpful errors', () => {
    const session = GameSession.create('Errors');
    expect(() => session.grade('warp-gate', 'up')).toThrow('Unknown phelopment: warp-gate');
    expect(() => session.planet('Nirvana')).toThrow('Unknown planet: Nirvana');
  });

  it('round-trips through JSON and guards the universe Phingerprint (ADR 0011)', () => {
    const session = GameSession.create('Saver');
    session.grade('mine-crystalline', 'up');
    session.advance(10);

    const save = session.toJSON();
    expect(save.version).toBe(2);
    expect(save.universe).toBe(phormulae.phingerprint);
    expect(save.settings.timewarp).toBe(true);

    const restored = GameSession.fromJSON(save);
    // name and tick are derived on load: the genesis names the empire, the snapshot its tick
    expect(restored.tick).toBe(10);
    expect(restored.state()).toContain('Saver');
    // the save is genesis + command log with the snapshot as cache (ADR 0012/0018) -
    // a restored session still verifies against its own replay
    expect(save.genesis.universe).toBe(phormulae.phingerprint);
    expect(restored.replayCheck().ok).toBe(true);

    expect(() => GameSession.fromJSON({ ...save, universe: 'deadbeef' })).toThrow(
      'Phingerprint mismatch',
    );
  });

  it('verifies itself: replay(genesis, log) matches the live state (flagship check)', () => {
    const session = GameSession.create('Verified');
    session.grade('mine-metallic', 'up');
    session.advance(3);
    session.grade('power-solar', 'up');
    session.advance(47);
    expect(session.replayCheck().ok).toBe(true);
  });

  it('refuses a command from the future before it touches the empire', () => {
    const session = GameSession.create('Future', undefined, 1000);
    const slots = session.planet().queueSlots;
    for (let i = 0; i < slots; i++) session.grade('mine-metallic', 'up');
    const before = JSON.stringify(session);

    expect(() => session.grade('mine-metallic', 'up', undefined, 1001)).toThrow(
      'Cannot order at tick 1001: the session is at tick 1000',
    );
    expect(session.empire.lastTick).toBe(1000);
    expect(JSON.stringify(session)).toBe(before);
    expect(session.replayCheck().ok).toBe(true);
  });

  it('timewarps a queue action into the past and maintains M0 invariant', () => {
    const session = GameSession.create('Timewarp');
    session.advance(10); // current tick is 10

    // queue an action at tick 0 (timewarp)
    session.grade('mine-metallic', 'up', undefined, 0);

    // It should have rebuilt the empire to retroactively process the costs
    const { ok } = session.replayCheck();
    expect(ok).toBe(true);

    // The action queued at 0 takes 4 ticks, so at tick 10 it should already be finished (level 2)
    const level = session.list().find((r) => r.type === 'mine-metallic')?.level;
    expect(level).toBe(2);

    // the rebase reordered the rows by tick - command numbering stays strictly
    // monotonic regardless (ADR 0012), so a rebased log is still a total order
    session.grade('power-solar', 'up');
    const seqs = session.empire.log.map((e) => e.seq);
    expect(new Set(seqs).size).toBe(seqs.length);
    expect(session.replayCheck().ok).toBe(true);
  });
  it('rebases no further back than the birth of the empire', () => {
    const session = GameSession.create('Newborn', undefined, 5);
    session.advance(10);
    expect(() => session.grade('mine-metallic', 'up', undefined, 4)).toThrow('Cannot backdate');
    expect(session.empire.log).toEqual([]);
    session.grade('mine-metallic', 'up', undefined, 5);
    expect(session.replayCheck().ok).toBe(true);
  });
});
