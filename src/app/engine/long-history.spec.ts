import { describe, expect, it } from 'vitest';
import {
  ActionTypes,
  Economy,
  Empire,
  Phlame,
  ResourceCollection,
  Stock,
  type LogEntryJSON,
} from '@phlame/engine';
import { defaultPhelopments, phormulae, type PhelopmentIdentifier } from './phelopments';
import {
  CrystallineResource,
  LiquidResource,
  MetallicResource,
  type ResourceIdentifier,
} from './resources';

function newborn() {
  const planet = new Phlame<ResourceIdentifier, PhelopmentIdentifier>(
    'planet',
    new Economy(
      'planet',
      new Stock<ResourceIdentifier>(
        ResourceCollection.fromArray([
          new MetallicResource(1e9),
          new CrystallineResource(1e9),
          new LiquidResource(1e9),
        ]),
      ),
      defaultPhelopments,
      phormulae,
    ),
  );
  return new Empire<ResourceIdentifier, PhelopmentIdentifier>('empire', [planet]);
}

function replayCountingIdReads(builds: number) {
  let reads = 0;
  const log: LogEntryJSON[] = Array.from({ length: builds }, (_, seq) => ({
    seq,
    tick: seq * 100,
    type: ActionTypes.UPDATE,
    concerns: ['planet'],
    payload: {
      get id() {
        reads += 1;
        return `build-${seq}`;
      },
      phelopmentID: 'mine-metallic',
      grade: seq % 2 ? 'down' : 'up',
    },
  }));
  const empire = newborn().applyLog(log, builds * 100);
  return { reads, empire };
}

describe('an empire with a long history', () => {
  it('replays twice as many builds with twice the work, not four times', () => {
    const { reads: some } = replayCountingIdReads(100);
    const { reads: twiceAsMany, empire } = replayCountingIdReads(200);

    expect(empire.echoes.filter(({ id }) => id.endsWith(':completed'))).toHaveLength(200);
    expect(twiceAsMany / some).toBeLessThan(2.1);
  });

  it('cannot be changed through the echoes it hands out', () => {
    const { empire } = replayCountingIdReads(2);
    const planet = empire.entity('planet');
    const before = JSON.stringify(planet);

    (planet.echoes as unknown[]).splice(0);
    planet.toJSON().consequences.splice(0);

    expect(JSON.stringify(planet)).toBe(before);
  });

  it('replays a thousand builds', () => {
    const { empire } = replayCountingIdReads(1000);

    expect(empire.echoes).toHaveLength(2000);
    expect(empire.entity('planet').upcoming).toHaveLength(0);
  });
});
