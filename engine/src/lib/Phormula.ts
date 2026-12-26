export type PhormulaJSON =
  | { kind: 'zero' }
  | { kind: 'constant'; value: number }
  | { kind: 'polynomial'; coefficient: number; exponent: number }
  | { kind: 'linear'; start: number; step: number }
  | { kind: 'power'; base: number }
  | { kind: 'compound'; coefficient: number; base: number; helper?: Helper };

/** a phelopment that adds `step` to the base with each of its levels */
export interface Helper {
  type: string | number;
  step: number;
}

const helpless = () => 0;

export type PhormulaKind = PhormulaJSON['kind'];

/**
 * Phormula - a single game formula as data (ADR 0015)
 * Kind-discriminated so it stays canonically serializable (functions don't hash);
 * new kinds extend the union (e.g. an environment-aware one for temperature factors).
 * Deliberately import-free: Phormulae and its Phormula are the hashable rule document,
 * the Economy layer interprets them (ADR 0011/0014).
 */
export class Phormula {
  protected constructor(
    readonly kind: PhormulaKind,
    readonly coefficient = 0,
    readonly exponent = 1.1,
    readonly helper?: Helper,
  ) {}

  static zero(): Phormula {
    return new Phormula('zero');
  }

  /**
   * A level-independent rule value (e.g. base queue slots) - stored in the
   * coefficient field, serialized as `value`
   */
  static constant(value: number): Phormula {
    return new Phormula('constant', value);
  }

  /**
   * The shape of (so far) every growth formula: `coefficient * level * level ** exponent`
   * A negative coefficient models consumption.
   */
  static polynomial(coefficient: number, exponent = 1.1): Phormula {
    return new Phormula('polynomial', coefficient, exponent);
  }

  /** `start` at level 0 and `step` more with each level, kept as exponent and coefficient */
  static linear(start: number, step: number): Phormula {
    return new Phormula('linear', step, start);
  }

  /** 1 at level 0 and `base` times as much with each level, kept as coefficient */
  static power(base: number): Phormula {
    return new Phormula('power', base);
  }

  /**
   * `coefficient * level * base ** level`, the base kept as exponent. A helper, such as a technology
   * of the empire, raises the base.
   */
  static compound(coefficient: number, base: number, helper?: Helper): Phormula {
    return new Phormula('compound', coefficient, base, helper);
  }

  static fromJSON(json: PhormulaJSON): Phormula {
    switch (json.kind) {
      case 'zero':
        return Phormula.zero();
      case 'constant':
        return Phormula.constant(json.value);
      case 'polynomial':
        return Phormula.polynomial(json.coefficient, json.exponent);
      case 'linear':
        return Phormula.linear(json.start, json.step);
      case 'power':
        return Phormula.power(json.base);
      case 'compound':
        return Phormula.compound(json.coefficient, json.base, json.helper);
    }
  }

  /**
   * Evaluate the formula at a phelopment level (rate per tick, not yet rounded -
   * ResourceProcess owns the integer cast, ADR 0003)
   * @param levelOf the level of a helper; without it none helps
   */
  at(level: number, levelOf: (type: Helper['type']) => number = helpless): number {
    switch (this.kind) {
      case 'zero':
        return 0;
      case 'constant':
        return this.coefficient;
      case 'polynomial':
        return this.coefficient * level * level ** this.exponent;
      case 'linear':
        return this.exponent + this.coefficient * level;
      case 'power':
        return this.coefficient ** level;
      case 'compound': {
        const help = this.helper ? this.helper.step * levelOf(this.helper.type) : 0;
        return this.coefficient * level * (this.exponent + help) ** level;
      }
    }
  }

  toString(): string {
    switch (this.kind) {
      case 'zero':
        return 'Phormula[0]';
      case 'constant':
        return `Phormula[${this.coefficient}]`;
      case 'polynomial':
        return `Phormula[${this.coefficient}*lvl^(1+${this.exponent})]`;
      case 'linear':
        return `Phormula[${this.exponent}+${this.coefficient}*lvl]`;
      case 'power':
        return `Phormula[${this.coefficient}^lvl]`;
      case 'compound': {
        const { exponent: base, helper } = this;
        const raised = helper ? `(${base}+${helper.step}*${helper.type})` : base;
        return `Phormula[${this.coefficient}*lvl*${raised}^lvl]`;
      }
    }
  }

  toJSON(): PhormulaJSON {
    switch (this.kind) {
      case 'zero':
        return { kind: this.kind };
      case 'constant':
        return { kind: this.kind, value: this.coefficient };
      case 'polynomial': {
        const { kind, coefficient, exponent } = this;
        return { kind, coefficient, exponent };
      }
      case 'linear':
        return { kind: this.kind, start: this.exponent, step: this.coefficient };
      case 'power':
        return { kind: this.kind, base: this.coefficient };
      case 'compound': {
        const { kind, coefficient, exponent: base, helper } = this;
        return { kind, coefficient, base, ...(helper ? { helper } : {}) };
      }
    }
  }
}
