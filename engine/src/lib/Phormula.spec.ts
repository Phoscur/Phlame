import { Phormula } from './Phormula';

describe('Phormula', () => {
  it('compounds like the original: with the level, and by a share of each level before', () => {
    const mine = Phormula.compound(30, 1.1);
    expect([0, 1, 2, 10].map((level) => Math.round(mine.at(level)))).toEqual([0, 33, 73, 778]);
    expect(Phormula.fromJSON(mine.toJSON())).toEqual(mine);
    expect(mine.toJSON()).toEqual({ kind: 'compound', coefficient: 30, base: 1.1 });
    expect(`${mine}`).toBe('Phormula[30*lvl*1.1^lvl]');
  });

  it('should evaluate polynomial growth like the old closures', () => {
    const production = Phormula.polynomial(30);
    const consumption = Phormula.polynomial(-10);
    // reference: (lvl) => 30 * lvl * lvl ** 1.1
    expect(production.at(1)).to.eql(30);
    expect(production.at(2)).to.eql(30 * 2 * 2 ** 1.1);
    expect(consumption.at(2)).to.eql(-10 * 2 * 2 ** 1.1);
    expect(Phormula.zero().at(42)).to.eql(0);
  });

  it('should be console printable', () => {
    expect(Phormula.polynomial(30).toString()).to.eql('Phormula[30*lvl^(1+1.1)]');
    expect(Phormula.zero().toString()).to.eql('Phormula[0]');
  });

  it('should hold level-independent rule values as constants', () => {
    const slots = Phormula.constant(5);
    expect(slots.at(0)).to.eql(5);
    expect(slots.at(42)).to.eql(5);
    expect(slots.toString()).to.eql('Phormula[5]');
  });

  it('grows by the same amount, or by the same factor, with each level', () => {
    const robots = Phormula.linear(1, 1);
    const nanites = Phormula.power(2);
    expect([0, 1, 9].map((level) => robots.at(level))).to.eql([1, 2, 10]);
    expect([0, 1, 9].map((level) => nanites.at(level))).to.eql([1, 2, 512]);
    expect(`${robots} ${nanites}`).to.eql('Phormula[1+1*lvl] Phormula[2^lvl]');
    for (const phormula of [robots, Phormula.linear(3, 2), nanites])
      expect(Phormula.fromJSON(phormula.toJSON())).to.eql(phormula);
  });

  it('should serialize canonically and round-trip', () => {
    const polynomial = Phormula.polynomial(20, 1.2);
    expect(polynomial.toJSON()).to.eql({ kind: 'polynomial', coefficient: 20, exponent: 1.2 });
    expect(Phormula.zero().toJSON()).to.eql({ kind: 'zero' });
    expect(Phormula.constant(5).toJSON()).to.eql({ kind: 'constant', value: 5 });

    const revived = Phormula.fromJSON(polynomial.toJSON());
    expect(revived.at(3)).to.eql(polynomial.at(3));
    expect(Phormula.fromJSON({ kind: 'zero' }).at(3)).to.eql(0);
    expect(Phormula.fromJSON({ kind: 'constant', value: 7 }).at(3)).to.eql(7);
  });

  it('should compound with each level, on a base that a helper raises', () => {
    const alone = Phormula.compound(10, 1.1);
    expect(alone.at(3)).toBeCloseTo(10 * 3 * 1.1 ** 3);
    expect(alone.toJSON()).toEqual({ kind: 'compound', coefficient: 10, base: 1.1 });
    expect(`${alone}`).toBe('Phormula[10*lvl*1.1^lvl]');

    const helped = Phormula.compound(30, 1.05, { type: 113, step: 0.01 });
    expect(helped.at(4)).toBeCloseTo(30 * 4 * 1.05 ** 4);
    expect(helped.at(4, (type) => (type === 113 ? 5 : 0))).toBeCloseTo(30 * 4 * 1.1 ** 4);
    expect(`${helped}`).toBe('Phormula[30*lvl*(1.05+0.01*113)^lvl]');
    expect(Phormula.fromJSON(helped.toJSON())).toEqual(helped);
  });
});
