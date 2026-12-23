import type { ID } from './Action';
import { Economy } from './Economy';
import { Empire } from './Empire';
import type { GenesisJSON, SaveJSON, SaveSettingsJSON } from './EmpireLog';
import type { Phelopment, PhelopmentIdentifier } from './Phelopment';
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
 * Universe - the rules and the birth they start from (ADR 0021), identified by the
 * Phingerprint of the rules (ADR 0011).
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
    this.phingerprint = phormulae.phingerprint;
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
}
