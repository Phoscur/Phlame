import { inject, injectable } from '@joist/di';
import {
  ComparableResource,
  Economy,
  EconomyJSON,
  Empire,
  Phlame,
  ResourceCollection,
  Stock,
  type StockJSON,
  type PhelopmentJSON,
  type ID,
  type ResourceJSON,
  type PhlameJSON,
  EmpireJSON,
} from '@phlame/engine';
import { ResourceFactory, type ResourceIdentifier } from './resources';
import { universe } from './universe';
import { PhelopmentFactory, phormulae, type PhelopmentIdentifier } from './phelopments';

export type EmpireEntity = Empire<ResourceIdentifier, PhelopmentIdentifier>;
export type PhlameEntity = Phlame<ResourceIdentifier, PhelopmentIdentifier>;
type PlanetJSON = PhlameJSON<ResourceIdentifier, PhelopmentIdentifier>;

@injectable()
export class EngineFactory {
  #resource = inject(ResourceFactory);
  #phelopment = inject(PhelopmentFactory);

  createEmpire(
    json: EmpireJSON<ResourceIdentifier, PhelopmentIdentifier>,
  ): Empire<ResourceIdentifier, PhelopmentIdentifier> {
    // the log is data only here - its projections are already inside entities[].actions;
    // copied, so a loaded snapshot stays a pristine backup while the empire's log grows
    const entities = this.createEntities(json.entities);
    const research = json.research && this.createResearch(json.research, entities);
    return new Empire(json.id, entities, [...(json.log ?? [])], research, universe.settlers);
  }

  /** its orders name the planet that pays, so the planets come first */
  createResearch(
    { id, tick, stock, phelopments, actions, consequences }: PlanetJSON,
    planets: PhlameEntity[],
  ): PhlameEntity {
    const economy = this.createEconomy({ name: id, stock, phelopments }, phormulae.forResearch);
    const research = new Phlame(id, economy, [], tick, [...consequences]);
    for (const action of actions) {
      const payer = planets.find((planet) => planet.id === action.concerns);
      if (!payer) throw new Error(`Unknown planet pays for a research: ${action.concerns}`);
      research.add({ ...action, concerns: payer });
    }
    return research;
  }

  createEntities(
    es: PhlameJSON<ResourceIdentifier, PhelopmentIdentifier>[],
  ): Phlame<ResourceIdentifier, PhelopmentIdentifier>[] {
    return es.map((p) =>
      this.createPhlame(p.id, p.tick, p.stock, p.phelopments, p.actions, p.consequences, p.name),
    );
  }

  createPhlame(
    id: ID,
    tick: number,
    stock: StockJSON<ResourceIdentifier>,
    phelopments: PhelopmentJSON<PhelopmentIdentifier>[] = [],
    actions: PhlameJSON<ResourceIdentifier, PhelopmentIdentifier>['actions'] = [],
    // open consequences are state while saves are snapshot-based (ADR 0018)
    consequences: PhlameJSON<ResourceIdentifier, PhelopmentIdentifier>['consequences'] = [],
    name = id,
  ): Phlame<ResourceIdentifier, PhelopmentIdentifier> {
    const phlame = new Phlame(
      id,
      this.createEconomy({
        name,
        stock,
        phelopments,
      }),
      [],
      tick,
      [...consequences], // the entity appends its echoes, a loaded snapshot stays pristine
    );
    // rehydrate the circular concerns reference (actions are stored chronologically)
    for (const action of actions) {
      phlame.add({ ...action, concerns: phlame });
    }
    return phlame;
  }

  createEconomy(
    { name, stock, phelopments }: EconomyJSON<ResourceIdentifier, PhelopmentIdentifier>,
    rules = phormulae,
  ): Economy<ResourceIdentifier, PhelopmentIdentifier> {
    return new Economy(
      name,
      this.createStock(stock),
      phelopments.map((b) => this.createPhelopment(b)),
      rules,
    );
  }

  createPhelopment(json: PhelopmentJSON<PhelopmentIdentifier>) {
    const factory = this.#phelopment();
    return factory.fromJSON(json);
  }

  createStock(json: StockJSON<ResourceIdentifier>): Stock<ResourceIdentifier> {
    return new Stock(
      this.createResources(json.resources),
      json.max && this.createResources(json.max),
      json.min && this.createResources(json.min),
    );
  }

  createResources(
    json: ResourceJSON<ResourceIdentifier>[],
  ): ResourceCollection<ResourceIdentifier> {
    return ResourceCollection.fromArray(json.map((j) => this.createResource(j)));
  }

  createResource(json: ResourceJSON<ResourceIdentifier>): ComparableResource<ResourceIdentifier> {
    const factory = this.#resource();
    return factory.fromJSON(json);
  }
}
