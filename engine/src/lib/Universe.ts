import type { ID } from './Action';
import { Economy } from './Economy';
import { Empire, type EmpireJSON, tickOf } from './Empire';
import type { GenesisJSON, SaveJSON, SaveSettingsJSON } from './EmpireLog';
import type { Phelopment, PhelopmentIdentifier } from './Phelopment';
import { canonicalJSON, phingerprint } from './Phingerprint';
import { Phlame } from './Phlame';
import type { Phormulae } from './Phormulae';
import type { ResourceIdentifier, Stock, TimeUnit } from './resources';

/** what every planet of a universe starts with */
export interface Newborn<
  ResourceType extends ResourceIdentifier,
  PhelopmentType extends PhelopmentIdentifier,
> {
  stock: Stock<ResourceType>;
  phelopments: Phelopment<ResourceType, PhelopmentType>[];
}

/** a snapshot beside the replay of its log; `ok` when both serialize to the same text */
export interface Proof<
  ResourceType extends ResourceIdentifier,
  PhelopmentType extends PhelopmentIdentifier,
> {
  ok: boolean;
  expected: string;
  actual: string;
  replayed: Empire<ResourceType, PhelopmentType>;
}

/**
 * Universe - the rules and the birth they start from, identified by the Phingerprint of both
 * (ADR 0011/0021).
 */
export class Universe<
  ResourceType extends ResourceIdentifier,
  PhelopmentType extends PhelopmentIdentifier,
> {
  readonly phingerprint: string;

  constructor(
    readonly phormulae: Phormulae,
    private readonly newborn: Newborn<ResourceType, PhelopmentType>,
  ) {
    const start = JSON.parse(JSON.stringify(newborn)) as unknown;
    this.phingerprint = phingerprint({ rules: phormulae.phingerprint, start });
  }

  owns({ universe }: { universe: string }): boolean {
    return universe === this.phingerprint;
  }

  genesis(empire: ID, planets: ID[], tick: TimeUnit = 0, seed = ''): GenesisJSON {
    return { universe: this.phingerprint, seed, empire, planets, tick };
  }

  planet(id: ID, tick?: TimeUnit): Phlame<ResourceType, PhelopmentType> {
    const { stock, phelopments } = this.newborn;
    // the economy is named like its planet, as in a planet revived from its JSON:
    // replay and snapshot are compared as text
    return new Phlame(id, new Economy(id, stock, phelopments, this.phormulae), [], tick);
  }

  /**
   * Deterministic birth (ADR 0012): the same genesis always derives the same empire
   * @throws when the genesis is from another universe
   */
  birth(genesis: GenesisJSON): Empire<ResourceType, PhelopmentType> {
    if (!this.owns(genesis)) {
      throw new Error(
        `Phingerprint mismatch: genesis is from universe ${genesis.universe}, ` +
          `current rules are ${this.phingerprint}`,
      );
    }
    return new Empire(
      genesis.empire,
      genesis.planets.map((id) => this.planet(id, genesis.tick)),
    );
  }

  save(
    genesis: GenesisJSON,
    settings: SaveSettingsJSON,
    empire: Empire<ResourceType, PhelopmentType>,
  ): SaveJSON<ResourceType, PhelopmentType> {
    return {
      version: 2,
      universe: this.phingerprint,
      genesis,
      settings,
      empire: empire.toJSON(),
    };
  }

  /**
   * Replay the log of a snapshot from genesis and compare the two (ADR 0012/0018)
   * @throws when the genesis is from another universe or the log cannot be played
   */
  prove(
    genesis: GenesisJSON,
    snapshot: Empire<ResourceType, PhelopmentType>,
  ): Proof<ResourceType, PhelopmentType> {
    const replayed = this.birth(genesis).applyLog(snapshot.log, snapshot.lastTick);
    const expected = JSON.stringify(snapshot);
    const actual = JSON.stringify(replayed);
    return { ok: actual === expected, expected, actual, replayed };
  }

  /**
   * The save as one of this universe (ADR 0023). One that is from here comes back untouched. One
   * from other rules moves in when its log, replayed here, leads to the snapshot it carries:
   * phelopments the snapshot does not name are new and come with the replay.
   * @returns undefined when the rules here lead elsewhere, or cannot play the log at all
   */
  adopt(
    save: SaveJSON<ResourceType, PhelopmentType>,
  ): SaveJSON<ResourceType, PhelopmentType> | undefined {
    if (this.owns(save) && this.owns(save.genesis)) return save;
    const genesis = { ...save.genesis, universe: this.phingerprint };
    const tick = tickOf(save.empire);
    if (!Number.isInteger(tick)) return undefined;
    try {
      const replayed = this.birth(genesis).applyLog(save.empire.log, tick);
      const outcome = asSeenIn(save.empire, JSON.parse(JSON.stringify(replayed)));
      if (canonicalJSON(outcome) !== canonicalJSON(save.empire)) return undefined;
      return this.save(genesis, save.settings, replayed);
    } catch {
      return undefined;
    }
  }
}

/** a replayed empire without the phelopments its snapshot does not name */
function asSeenIn<
  ResourceType extends ResourceIdentifier,
  PhelopmentType extends PhelopmentIdentifier,
>(
  snapshot: EmpireJSON<ResourceType, PhelopmentType>,
  replayed: EmpireJSON<ResourceType, PhelopmentType>,
): EmpireJSON<ResourceType, PhelopmentType> {
  const entities = replayed.entities.map((planet, i) => {
    const known = new Set(snapshot.entities[i].phelopments.map(({ type }) => type));
    return { ...planet, phelopments: planet.phelopments.filter(({ type }) => known.has(type)) };
  });
  return { ...replayed, entities };
}
