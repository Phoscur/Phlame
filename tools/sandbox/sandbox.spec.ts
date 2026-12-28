import { describe, expect, it } from 'vite-plus/test';
import { Sandbox } from './sandbox';
import { gameUniverse, sandboxUniverse } from '../../src/app/engine/universe';

describe('Sandbox (console/MCP)', () => {
  it('creates a fresh empire and advances deterministically', () => {
    const sandbox = Sandbox.create('Test');
    expect(sandbox.tick).toBe(0);
    expect(sandbox.state()).toContain('Empire Test @ tick 0');

    sandbox.advance(100);
    expect(sandbox.tick).toBe(100);
    expect(sandbox.planet().lastTick).toBe(100);
    // time only moves forward
    sandbox.advanceTo(50);
    expect(sandbox.tick).toBe(100);
  });

  it('lists phelopments with costs and build times from the Phormulae', () => {
    const sandbox = Sandbox.create('Costs');
    const rows = sandbox.list();
    const mine = rows.find((r) => r.type === 'mine-metallic');
    expect(mine).toBeDefined();
    expect(mine?.level).toBe(1);
    expect(mine?.upgradeCost).toContain('metallic');
    expect(mine?.upgradeTime).toBeGreaterThan(0);
  });

  it('queues an upgrade action whose consequence applies after the build duration', () => {
    const sandbox = Sandbox.create('Builder');
    const before = sandbox.list().find((r) => r.type === 'mine-metallic')?.level;
    const { at, duration } = sandbox.grade('mine-metallic', 'up');
    expect(duration).toBeGreaterThan(0);
    expect(at).toBe(duration); // queued at tick 0
    expect(sandbox.upcoming()).toHaveLength(1);

    sandbox.advance(duration - 1);
    expect(sandbox.list().find((r) => r.type === 'mine-metallic')?.level).toBe(before);
    sandbox.advance(1);
    expect(sandbox.list().find((r) => r.type === 'mine-metallic')?.level).toBe((before ?? 0) + 1);
    expect(sandbox.upcoming()).toHaveLength(0);
  });

  it('shows which build runs since when, and which one waits', () => {
    const sandbox = Sandbox.create('Running');
    sandbox.grade('mine-metallic', 'up');
    sandbox.grade('power-solar', 'up');
    sandbox.advance(1);
    expect(sandbox.state()).toContain('mine-metallic up ordered@0 (building since 0)');
    expect(sandbox.state()).toContain('power-solar up ordered@0 (waiting)');
  });

  it('cancels a queued action by id, but not twice', () => {
    const sandbox = Sandbox.create('Canceller');
    const { id } = sandbox.grade('mine-metallic', 'up');
    expect(sandbox.upcoming()).toHaveLength(1);
    expect(sandbox.state()).toContain(`[${id}] mine-metallic up`);

    expect(sandbox.cancel(id)).toBe(true);
    expect(sandbox.upcoming()).toHaveLength(0);
    expect(sandbox.cancel(id)).toBe(false);

    // the cancelled build never happens
    sandbox.advance(50);
    expect(sandbox.list().find((r) => r.type === 'mine-metallic')?.level).toBe(1);
  });

  it('cancels through the empire log, so a reload keeps it cancelled', () => {
    const sandbox = Sandbox.create('LogCanceller');
    sandbox.grade('mine-metallic', 'up');
    const { id } = sandbox.grade('mine-crystalline', 'up');
    sandbox.advance(1);
    expect(sandbox.cancel(id)).toBe(true);
    expect(sandbox.empire.log.map((e) => e.type)).toEqual(['update', 'update', 'cancel']);
    expect(sandbox.empire.log[2].payload).toEqual({ action: id });
    expect(sandbox.replayCheck().ok).toBe(true);

    const restored = Sandbox.fromJSON(JSON.parse(JSON.stringify(sandbox.toJSON())));
    expect(restored.upcoming().map((a) => a.consequence.payload.id)).not.toContain(id);
    expect(restored.replayCheck().ok).toBe(true);
  });

  it('rejects unknown phelopments and planets with helpful errors', () => {
    const sandbox = Sandbox.create('Errors');
    expect(() => sandbox.grade('warp-gate', 'up')).toThrow('Unknown phelopment: warp-gate');
    expect(() => sandbox.planet('Nirvana')).toThrow('Unknown planet: Nirvana');
  });

  it('names the highest level instead of a price once a building has reached it', () => {
    const sandbox = Sandbox.create('Complete');
    const planet = sandbox.planet();
    vi.spyOn(planet, 'estimate').mockReturnValue(undefined);
    expect(sandbox.list()[0]).toMatchObject({ upgradeCost: 'none, highest level', upgradeTime: 0 });
    expect(() => sandbox.grade('mine-metallic', 'up')).toThrow(
      'mine-metallic is at its highest level, 40',
    );
  });

  it('round-trips through JSON and guards the universe Phingerprint (ADR 0011)', () => {
    const sandbox = Sandbox.create('Saver');
    sandbox.grade('mine-crystalline', 'up');
    sandbox.advance(10);

    const save = sandbox.toJSON();
    expect(save.version).toBe(2);
    expect(save.universe).toBe(sandboxUniverse.phingerprint);
    expect(save.settings.timewarp).toBe(true);

    const restored = Sandbox.fromJSON(save);
    // name and tick are derived on load: the genesis names the empire, the snapshot its tick
    expect(restored.tick).toBe(10);
    expect(restored.state()).toContain('Saver');
    // the save is genesis + command log with the snapshot as cache (ADR 0012/0018) -
    // a restored sandbox still verifies against its own replay
    expect(save.genesis.universe).toBe(sandboxUniverse.phingerprint);
    expect(restored.replayCheck().ok).toBe(true);

    const elsewhere = structuredClone(save);
    elsewhere.universe = 'deadbeef';
    expect(Sandbox.fromJSON(elsewhere).toJSON()).toEqual(restored.toJSON());
    elsewhere.empire.entities[0].tick += 0.5;
    expect(() => Sandbox.fromJSON(elsewhere)).toThrow('Phingerprint mismatch');
  });

  it('starts rich, and plays a save of the game where it is from', () => {
    const metalOf = (sandbox: Sandbox) =>
      sandbox
        .planet()
        .toJSON()
        .stock.resources.find(({ type }) => type === 'metallic')?.amount;
    expect(metalOf(Sandbox.create('Rich'))).toBe(10_000);

    const genesis = gameUniverse.genesis('Player', ['Player-1']);
    const save = gameUniverse.save(genesis, { timewarp: false }, gameUniverse.birth(genesis));
    const sandbox = Sandbox.fromJSON(JSON.parse(JSON.stringify(save)) as typeof save);
    expect(metalOf(sandbox)).toBe(500);
    sandbox.grade('mine-metallic', 'up');
    sandbox.advance(50);
    expect(sandbox.replayCheck().ok).toBe(true);
    expect(sandbox.toJSON().universe).toBe(gameUniverse.phingerprint);
  });

  it('verifies itself: replay(genesis, log) matches the live state (flagship check)', () => {
    const sandbox = Sandbox.create('Verified');
    sandbox.grade('mine-metallic', 'up');
    sandbox.advance(3);
    sandbox.grade('power-solar', 'up');
    sandbox.advance(47);
    expect(sandbox.replayCheck().ok).toBe(true);
  });

  it('refuses a command from the future before it touches the empire', () => {
    const sandbox = Sandbox.create('Future', undefined, 1000);
    const slots = sandbox.planet().queueSlots;
    for (let i = 0; i < slots; i++) sandbox.grade('mine-metallic', 'up');
    const before = JSON.stringify(sandbox);

    expect(() => sandbox.grade('mine-metallic', 'up', undefined, 1001)).toThrow(
      'Cannot order at tick 1001: the session is at tick 1000',
    );
    expect(sandbox.empire.lastTick).toBe(1000);
    expect(JSON.stringify(sandbox)).toBe(before);
    expect(sandbox.replayCheck().ok).toBe(true);
  });

  it('timewarps a queue action into the past and maintains M0 invariant', () => {
    const sandbox = Sandbox.create('Timewarp');
    sandbox.advance(10); // current tick is 10

    // queue an action at tick 0 (timewarp)
    sandbox.grade('mine-metallic', 'up', undefined, 0);

    // It should have rebuilt the empire to retroactively process the costs
    const { ok } = sandbox.replayCheck();
    expect(ok).toBe(true);

    // The action queued at 0 takes 4 ticks, so at tick 10 it should already be finished (level 2)
    const level = sandbox.list().find((r) => r.type === 'mine-metallic')?.level;
    expect(level).toBe(2);

    // the rebase reordered the rows by tick - command numbering stays strictly
    // monotonic regardless (ADR 0012), so a rebased log is still a total order
    sandbox.grade('power-solar', 'up');
    const seqs = sandbox.empire.log.map((e) => e.seq);
    expect(new Set(seqs).size).toBe(seqs.length);
    expect(sandbox.replayCheck().ok).toBe(true);
  });
  it('rebases no further back than the birth of the empire', () => {
    const sandbox = Sandbox.create('Newborn', undefined, 5);
    sandbox.advance(10);
    expect(() => sandbox.grade('mine-metallic', 'up', undefined, 4)).toThrow('Cannot backdate');
    expect(sandbox.empire.log).toEqual([]);
    sandbox.grade('mine-metallic', 'up', undefined, 5);
    expect(sandbox.replayCheck().ok).toBe(true);
  });

  it('researches once the laboratory stands, and replays it', () => {
    const sandbox = Sandbox.create('research');
    expect(() => sandbox.grade('tech-energy', 'up')).toThrow('lab');

    sandbox.grade('lab', 'up');
    sandbox.advance(100);
    const { duration } = sandbox.grade('tech-energy', 'up');
    expect(sandbox.upcoming()).toHaveLength(1);
    sandbox.advance(duration);

    expect(sandbox.state()).toContain('Technologies: tech-energy L1');
    expect(sandbox.replayCheck().ok).toBe(true);
  });
});
