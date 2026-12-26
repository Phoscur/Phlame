import {
  Economy,
  ResourceCollection,
  ResourceIdentifier,
  ResourceTable,
  Stock,
} from '@phlame/engine';
import { emptyStock, defaultPhelopments, phormulae } from './phelopments';
import { CrystallineResource, LiquidResource, MetallicResource } from './resources';

describe("Phelopment's Economy", () => {
  it('should be console printable', () => {
    const empty = new Economy('Empty', emptyStock, []);
    expect(empty.toString()).to.eql('Empty (Processing energy&resources: ) []');
    expect(empty.resources.productionTable).to.eql([]);
    expect(empty.resources.validFor).to.be.eql(Infinity);

    const factory = new Economy('Default', emptyStock, defaultPhelopments, phormulae);
    const table: ResourceTable<ResourceIdentifier> = [
      ['energy', 0, 20],
      ['metallic', 30, 0, Infinity, 0],
      ['crystalline', 20, 0, Infinity, 0],
      ['liquid', 0, 0, Infinity, 0],
    ];
    expect(factory.resources.productionTable).to.eql(table);
    expect(factory.toString()).to.eql(
      'Default (Processing energy&resources: ' +
        '0/20 energy, ' +
        '0metallic(0, Infinity): +30, ' +
        '0crystalline(0, Infinity): +20, ' +
        '0liquid(0, Infinity): 0' +
        ') [' +
        'Phelopment(mine-metallic, 1, 100%), ' +
        'Phelopment(mine-crystalline, 1, 100%), ' +
        'Phelopment(mine-liquid, 0, 100%), ' +
        'Phelopment(power-solar, 1, 100%), Phelopment(lab, 0, 100%), ' +
        'Phelopment(robotics, 0, 100%), Phelopment(nanites, 0, 100%)' +
        ']',
    );
    expect(factory.stock.toString()).to.eql(
      'Stock[0metallic(0, Infinity), 0crystalline(0, Infinity), 0liquid(0, Infinity)]',
    );
  });

  it('should have resources and phelopments', () => {
    const stock = new Stock(
      ResourceCollection.fromArray([
        // Note: need to have all potential resources here initially
        // or prosumption's endsIn is going to be zero.
        new MetallicResource(0),
        new CrystallineResource(0),
        new LiquidResource(30),
      ]),
    );
    const factory = new Economy('Factory', stock, defaultPhelopments, phormulae);
    const table: ResourceTable<ResourceIdentifier> = [
      ['energy', 0, 20],
      ['metallic', 30, 0, Infinity, 0],
      ['crystalline', 20, 0, Infinity, 0],
      ['liquid', 0, 30, Infinity, 0],
    ];
    expect(factory.resources.productionTable).to.eql(table);
    expect(factory.resources.validFor).to.be.eql(Infinity);
    // TODO! a factory with minimal default phelopments
    // TODO storage limits 22, 23, 24
    // TODO phelopments for build speed upgrades 14, 15
    // TODO phelopment space and expansion 33
    // TODO lab 31
    // TODO And/Or (Phelopment|Tech)Requirement
    // TODO hangar 21 able to produce other units like ships 202, 203 with cargo capacity
    // and misc
    // TODO tech lab requirement 113 <= 31L1
    // TODO tech for build requirements energy 12 <= 3L5, 113L3
    // TODO lab network for tech speed up and tech share (with outsourcing cost)?
  });

  it.todo('can upgrade phelopments, in time', () => {
    const factory = new Economy('Factory', emptyStock, defaultPhelopments, phormulae);
    // TODO check substracted resources
    // TODO check build time
    expect(factory.upgrade(factory.phelopments[0].type).toString()).to.eql(
      'Factory (Processing energy&resources: ' +
        '194/214 energy, 0/0 heat, ' +
        '3salties(0, Infinity): +20, ' +
        '15blubbs(0, Infinity): -33, ' +
        '3tumbles(0, Infinity): 0' +
        ') [' +
        'Phelopment(12, 2, 100%), ' +
        'Phelopment(3, 1, 100%), ' +
        'Phelopment(0, 1, 50%), ' +
        'Phelopment(2, 1, 100%)' +
        ']',
    );
    expect(factory.downgrade(factory.phelopments[0].type).toString()).to.eql(
      'Factory (Processing energy&resources: ' +
        '-20/0 energy, 0/0 heat, ' +
        'Degraded to 0%, ' +
        '3salties(0, Infinity): 0, ' +
        '15blubbs(0, Infinity): 0, ' +
        '3tumbles(0, Infinity): 0' +
        ') [' +
        'Phelopment(12, 0, 100%), ' +
        'Phelopment(3, 1, 100%), ' +
        'Phelopment(0, 1, 50%), ' +
        'Phelopment(2, 1, 100%)' +
        ']',
    );
  });
});
