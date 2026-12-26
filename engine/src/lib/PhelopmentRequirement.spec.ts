import examples from './resources/examples';
import { PhelopmentRequirement } from './PhelopmentRequirement';
import { ResourceCollection } from './resources/ResourceCollection';

describe('PhelopmentRequirement', () => {
  it('should be console printable', () => {
    const { t3, s3 } = examples;
    const ress = ResourceCollection.fromArray([t3, s3]);
    // const stock = new Stock<Types>(ResourceCollection.fromArray([t3, s3]));
    // const factory = new Factory("Fact1", stock);
    const b = new PhelopmentRequirement('B', ress, 1.5, []);
    expect(b.toString()).to.eql('PhelopmentRequirement(B)');
  });

  it('should have resources and phelopments', () => {
    const { t3, s3 } = examples;
    const ress = ResourceCollection.fromArray([t3, s3]);
    const type = 'B';
    const level = 1;
    const b = new PhelopmentRequirement(type, ress, 1, []);

    expect(b.toString()).to.eql('PhelopmentRequirement(B)');
    expect(b.matches(type)).to.eql(true);
    expect(b.getUpgradeCost(level).toString()).to.eql('ResourceCollection[3tumbles, 3salties]');
    expect(b.getDowngradeCost(level).toString()).to.eql('ResourceCollection[1tumbles, 1salties]');
  });

  it('names the dependencies that the levels do not reach', () => {
    const costs = ResourceCollection.fromArray([examples.t3]);
    const [mine, lab] = [
      { type: 'mine', level: 5 },
      { type: 'lab', level: 1 },
    ];
    const b = new PhelopmentRequirement('B', costs, 2, [mine, lab]);
    const unmetAt = (levels: Record<string, number>) => b.unmet((type) => levels[type] ?? 0);

    expect(unmetAt({})).to.eql([mine, lab]);
    expect(unmetAt({ mine: 5 })).to.eql([lab]);
    expect(unmetAt({ mine: 4, lab: 2 })).to.eql([mine]);
    expect(unmetAt({ mine: 5, lab: 1 })).to.eql([]);
  });

  it('writes down its highest level only when it has one', () => {
    const costs = ResourceCollection.fromArray([examples.t3]);
    expect(new PhelopmentRequirement('B', costs, 2, []).highestLevel).to.eql(Infinity);
    expect(new PhelopmentRequirement('B', costs, 2, []).toJSON()).not.to.have.property(
      'highestLevel',
    );
    expect(new PhelopmentRequirement('B', costs, 2, [], 7).toJSON().highestLevel).to.eql(7);
  });
});
