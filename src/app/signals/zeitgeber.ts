import { Signal } from 'signal-polyfill';
import { effect } from './effect';

type TimeoutQueueFunction = (callback: () => void, ms: number) => number;

export class Zeit {
  readonly tick: number = 0;
  readonly timeMS: number = 0;
}

/**
 * The time-giver
 * takes care of time and tick cycles
 */
export class Zeitgeber implements Zeit {
  private zeitgeist: {
    tick: Signal.State<number>;
    timeMS: Signal.State<number>;
    iteration: Signal.State<number>;
    hold: Signal.State<number>;
  };
  private timeoutId?: number;

  /**
   * Trigger an effect on signal change
   */
  public effect = effect;
  /**
   * Derive a Computed time or tick change-aware Signal
   */
  public Computed = Signal.Computed;

  constructor(
    private currentTick = 0,
    public readonly msPerTick = 10000,
    public readonly msPerIteration = 334,
    public readonly timeSource = () => Date.now(),
    private currentTime = timeSource(),
    private setTimeout: TimeoutQueueFunction = window.setTimeout.bind(window),
    private clearTimeout: (tid: number) => void = window.clearTimeout.bind(window),
  ) {
    this.zeitgeist = {
      tick: new Signal.State(currentTick),
      timeMS: new Signal.State(currentTime),
      iteration: new Signal.State(currentTime),
      hold: new Signal.State(0),
    };
  }

  /**
   * Current Game Tick (Signal)
   */
  get tick(): number {
    return this.zeitgeist.tick.get();
  }

  /**
   * Current Game Time at Tick in milli-seconds (Signal)
   */
  get timeMS(): number {
    return this.zeitgeist.timeMS.get();
  }

  /**
   * Current Iteration Time (Signal)
   */
  get iteration(): number {
    return this.zeitgeist.iteration.get();
  }

  /**
   * Current Tick - on hold! (Signal)
   */
  get holdingTick(): number {
    return this.zeitgeist.hold.get();
  }

  /**
   * Current Game Time at Tick (bypassing Signals)
   */
  get now() {
    return this.currentTime;
  }

  /**
   * Game Time at next Tick (using timeMS Signal)
   */
  get next(): number {
    return this.timeMS + this.msPerTick;
  }

  /**
   * Percentage of time passed until next Tick (using iteration time Signal)
   */
  get passed(): number {
    return (this.iteration - this.currentTime) / this.msPerTick;
  }

  /**
   * What the clock says right now on the timeline whose tick 0 is the epoch,
   * whether the loop runs, holds or never started (bypassing Signals)
   */
  get sinceEpoch(): Zeit {
    const tick = this.ticksBetween(0, this.timeSource());
    return { tick, timeMS: tick * this.msPerTick };
  }

  private ticksBetween(from: number, to: number): number {
    return Math.floor((to - from) / this.msPerTick);
  }

  get running() {
    return !!this.timeoutId;
  }

  private timeloop() {
    const now = this.timeSource();
    this.zeitgeist.iteration.set(now);
    const ticks = this.ticksBetween(this.currentTime, now);
    this.currentTime += ticks * this.msPerTick;
    this.zeitgeist.timeMS.set(this.currentTime);
    this.currentTick += ticks;
    this.zeitgeist.tick.set(this.currentTick);

    this.timeoutId = this.setTimeout(() => this.timeloop(), this.msPerIteration);
  }

  start(time?: number, tick?: number) {
    this.stop();
    this.zeitgeist.hold.set(0);
    if (typeof time !== 'undefined') {
      this.currentTime = time;
      this.zeitgeist.iteration.set(time);
      this.zeitgeist.timeMS.set(time);
    }
    if (typeof tick !== 'undefined') {
      this.currentTick = tick;
      this.zeitgeist.tick.set(tick);
    }
    this.timeloop();
  }

  hold(tick: number) {
    this.stop();
    // don't override actual tick or time: this.currentTick = tick;
    this.zeitgeist.tick.set(tick);
    this.zeitgeist.hold.set(tick);
  }

  stop() {
    if (this.timeoutId) {
      this.clearTimeout(this.timeoutId);
      this.timeoutId = undefined;
    }
  }
}
