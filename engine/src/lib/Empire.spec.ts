import { ResourceCollection } from './resources/ResourceCollection';
import { Stock } from './resources/Stock';
import { Economy } from './Economy';
import { Phlame } from './Phlame';
import { Empire, tickOf } from './Empire';
import examples, { Types } from './resources/examples';
import { defaultPhelopments, phelopments, phormulae, stock, type Resources } from './examples';
import { Universe } from './Universe';
import type { PhelopmentIdentifier } from './Phelopment';
import { ActionTypes } from './Action';

describe('Empire Entity', () => {
  it('should be console printable', () => {
    const empire = new Empire('Empire', []);
    expect(empire.toString()).to.eql('Empire []');
  });

  it('should have resources and phelopments and be serializable', () => {
    const { t3, s3 } = examples;
    const stock = new Stock<Types>(ResourceCollection.fromArray([t3, s3]));

    const eco = new Economy('Eco', stock, phelopments, phormulae);
    const phlame = new Phlame<Types, PhelopmentIdentifier>('Phlame', eco);
    const empire = new Empire('Empirial', [phlame]);
    expect(empire.toString()).to.eql(
      'Empirial [Phlame (Processing energy&resources: 30/50 energy, 0/0 heat, 3salties(0, Infinity): +20, 0blubbs(0, Infinity): 0, 3tumbles(0, Infinity): 0) Phelopment(12, 1, 100%), Phelopment(3, 1, 100%), Phelopment(0, 1, 50%), Phelopment(2, 1, 100%)]',
    );
    expect(empire.toJSON()).to.eql({
      id: 'Empirial',
      entities: [phlame.toJSON()],
      log: [],
    });
  });

  it('should track lastTick across entities', () => {
    const { t3, s3 } = examples;
    const stock = new Stock<Types>(ResourceCollection.fromArray([t3, s3]));
    const eco = new Economy('Eco', stock, phelopments, phormulae);
    const p1 = new Phlame<Types, PhelopmentIdentifier>('Phlame1', eco, [], 10);
    const p2 = new Phlame<Types, PhelopmentIdentifier>('Phlame2', eco, [], 20);
    const empire = new Empire('LastPhlameAhead', [p1, p2]);
    expect(empire.lastTick).to.eql(20);
    expect(tickOf(empire.toJSON())).to.eql(20);
    expect(tickOf({ entities: [] })).to.eql(0);
    // thanks copilot
  });

  it('owns the trusted command log and projects into entities (ADR 0012)', () => {
    const { t3, s3 } = examples;
    const stock = new Stock<Types>(ResourceCollection.fromArray([t3, s3]));
    const eco = new Economy('Eco', stock, phelopments, phormulae);
    const phlame = new Phlame<Types, PhelopmentIdentifier>('P1', eco);
    const empire = new Empire('Empire', [phlame]);

    const entry = empire.enqueue(ActionTypes.UPDATE, { id: 'a1', phelopmentID: 2, grade: 'up' }, [
      phlame,
    ]);
    expect(entry.seq).to.eql(0);
    expect(entry.concerns).to.eql(['P1']);
    expect(empire.log).to.have.lengthOf(1);
    // the projection landed in the concerned entity's queue
    expect(phlame.upcoming).to.have.lengthOf(1);
    expect(phlame.upcoming[0].consequence.payload['id']).to.eql('a1');
    // seq grows strictly monotonic
    const second = empire.enqueue(ActionTypes.UPDATE, { id: 'a2', phelopmentID: 2, grade: 'up' }, [
      phlame,
    ]);
    expect(second.seq).to.eql(1);
    // commands for unknown entities are refused
    const stranger = new Phlame<Types, PhelopmentIdentifier>('Ghost', eco);
    expect(() =>
      empire.enqueue(ActionTypes.UPDATE, { id: 'a3', phelopmentID: 2, grade: 'up' }, [stranger]),
    ).to.throw('Unknown entity: Ghost');
  });

  it('refuses to backdate a command below the observed frontier (ADR 0020)', () => {
    const { t3, s3 } = examples;
    const stock = new Stock<Types>(ResourceCollection.fromArray([t3, s3]));
    const eco = new Economy('Eco', stock, phelopments, phormulae);
    const phlame = new Phlame<Types, PhelopmentIdentifier>('P1', eco);
    const empire = new Empire('Empire', [phlame]);
    const grade = (id: string, at?: number) =>
      empire.enqueue(ActionTypes.UPDATE, { id, phelopmentID: 2, grade: 'up' }, [phlame], at);

    empire.update(100);
    // ordering at the frontier is fine, and so is anything the empire has not seen yet
    expect(() => grade('a1', 100)).not.to.throw();
    expect(() => grade('a2', 99)).to.throw('Cannot backdate to tick 99: tick 100 is observed');
    // the frontier moves with the timeline - ticks in the log never decrease
    empire.update(120);
    expect(() => grade('a3', 110)).to.throw('Cannot backdate to tick 110: tick 120 is observed');
    expect(() => grade('a4', 120.5)).to.throw('Cannot enqueue at tick 120.5: not an integer');
    expect(empire.log.map((e) => e.tick)).to.eql([100]);
  });

  it('numbers commands from the highest seq, whatever order the log rows are in', () => {
    const { t3, s3 } = examples;
    const stock = new Stock<Types>(ResourceCollection.fromArray([t3, s3]));
    const eco = new Economy('Eco', stock, phelopments, phormulae);
    const phlame = new Phlame<Types, PhelopmentIdentifier>('P1', eco);
    const empire = new Empire('Empire', [phlame]);
    const command = (id: string, seq: number, tick: number) => ({
      seq,
      tick,
      type: ActionTypes.UPDATE,
      concerns: ['P1'],
      payload: { id, phelopmentID: 2, grade: 'up' },
    });
    // a replay sorts by (tick, seq) - a sandbox rebase (ADR 0020) may hand in rows
    // whose seq order disagrees with their tick order
    empire.applyLog([command('b1', 1, 0), command('b0', 0, 100)], 100);
    expect(empire.log.map((e) => e.seq)).to.eql([1, 0]);
    const next = empire.enqueue(ActionTypes.UPDATE, { id: 'b2', phelopmentID: 2, grade: 'up' }, [
      phlame,
    ]);
    expect(next.seq).to.eql(2);
  });

  it('logs a cancel as a command naming the action it cancels (ADR 0012)', () => {
    const { t3, s3 } = examples;
    const stock = new Stock<Types>(ResourceCollection.fromArray([t3, s3]));
    const eco = new Economy('Eco', stock, phelopments, phormulae);
    const phlame = new Phlame<Types, PhelopmentIdentifier>('P1', eco);
    const empire = new Empire('Empire', [phlame]);
    const grade = (id: string) =>
      empire.enqueue(ActionTypes.UPDATE, { id, phelopmentID: 2, grade: 'up' }, [phlame]);
    grade('c1');
    grade('c2');

    const entry = empire.cancel('c2', phlame);
    expect(entry).to.eql({
      seq: 2,
      tick: 0,
      type: ActionTypes.CANCEL,
      concerns: ['P1'],
      payload: { action: 'c2' },
    });
    expect(empire.log).to.have.lengthOf(3);
    expect(phlame.upcoming.map((a) => a.consequence.payload['id'])).to.eql(['c1']);
    expect(phlame.echoes.map((c) => c.payload['event'])).to.contain('cancelled');

    expect(() => empire.cancel('c2', phlame)).to.throw('Cannot cancel [c2]: not queued');
    expect(() => empire.cancel('nope', phlame)).to.throw('Cannot cancel [nope]: not queued');
    expect(empire.log).to.have.lengthOf(3);
  });

  it('refuses to cancel a started build and leaves the log as it was', () => {
    const { t3, s3 } = examples;
    const stock = new Stock<Types>(ResourceCollection.fromArray([t3, s3]));
    const eco = new Economy('Eco', stock, phelopments, phormulae);
    const phlame = new Phlame<Types, PhelopmentIdentifier>('P1', eco, [], 0, [
      {
        id: 'running:started',
        at: 0,
        type: 'consequence',
        concerns: ['P1'],
        payload: { action: 'running', event: 'started', phelopmentID: 2, grade: 'up' },
      },
    ]);
    const empire = new Empire('Empire', [phlame]);
    empire.enqueue(ActionTypes.UPDATE, { id: 'running', phelopmentID: 2, grade: 'up' }, [phlame]);

    expect(() => empire.cancel('running', phlame)).to.throw(
      'Cannot cancel [running]: already building',
    );
    expect(empire.log).to.have.lengthOf(1);
    expect(phlame.upcoming).to.have.lengthOf(1);
  });

  it('replays a cancel from the log the way it was played', () => {
    const { t3, s3 } = examples;
    const fresh = () =>
      new Empire('Empire', [
        new Phlame<Types, PhelopmentIdentifier>(
          'P1',
          new Economy(
            'Eco',
            new Stock<Types>(ResourceCollection.fromArray([t3, s3])),
            phelopments,
            phormulae,
          ),
        ),
      ]);
    const live = fresh();
    const [planet] = live.entities;
    live.enqueue(ActionTypes.UPDATE, { id: 'r1', phelopmentID: 2, grade: 'up' }, [planet]);
    live.enqueue(ActionTypes.UPDATE, { id: 'r2', phelopmentID: 2, grade: 'up' }, [planet]);
    live.update(3);
    live.cancel('r2', planet);
    live.update(40);

    const replayed = fresh().applyLog(live.log, 40);
    expect(JSON.stringify(replayed.toJSON())).to.eql(JSON.stringify(live.toJSON()));
    expect(replayed.log).to.eql(live.log);
  });

  describe('replayed with a command from before its present', () => {
    const command = (empire: Empire<Resources, PhelopmentIdentifier>, id: string, at: number) =>
      empire.enqueue(ActionTypes.UPDATE, { id, phelopmentID: 2, grade: 'up' }, empire.entities, at);
    const universe = new Universe<Resources, PhelopmentIdentifier>(phormulae, {
      stock,
      phelopments: defaultPhelopments,
    });
    const birth = () => universe.birth(universe.genesis('E', ['P1'], 10));

    function played() {
      const empire = birth();
      command(empire, 'a', 12);
      command(empire, 'b', 40);
      return empire.update(60);
    }
    const late = { ...command(birth(), 'late', 20), seq: 2 };

    it('is the empire that had known the command all along', () => {
      const present = played();
      const before = JSON.stringify(present);
      const known = birth();
      command(known, 'a', 12);
      command(known, 'late', 20);
      command(known, 'b', 40);
      known.update(60);

      const replayed = present.replayedWith(late, birth());

      expect(replayed.lastTick).toBe(60);
      expect(replayed.log.map(({ payload }) => payload['id'])).toEqual(['a', 'late', 'b']);
      expect(replayed.echoes).toEqual(known.echoes);
      expect(replayed.toJSON().entities).toEqual(known.toJSON().entities);
      expect(JSON.stringify(present)).toBe(before);
    });

    it('is the same from any earlier state', () => {
      const later = birth();
      command(later, 'a', 12);
      later.update(18);
      expect(JSON.stringify(played().replayedWith(late, later))).toBe(
        JSON.stringify(played().replayedWith(late, birth())),
      );
    });

    it('is refused when the earlier state has observed the tick itself', () => {
      expect(() => played().replayedWith({ ...late, tick: 9 }, birth())).toThrow(
        'Cannot backdate to tick 9: tick 10 is observed',
      );
    });

    it('leaves ordering into the observed past refused', () => {
      const empire = played().replayedWith(late, birth());
      expect(() => command(empire, 'again', 59)).toThrow('Cannot backdate');
    });
  });
});
