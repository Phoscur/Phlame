import { inject, injectable } from '@joist/di';
import { Zeitgeber } from '../signals/zeitgeber';

const steady = 'linear';
const oncePerSecond = (ms: number) => `steps(${Math.max(1, Math.round(ms / 1000))}, end)`;
const wantsLessMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** fills from left to right during a tick, and is full when the stock changes */
@injectable()
export class TickLightElement extends HTMLElement {
  #zeit = inject(Zeitgeber);
  #cleanup = () => {};

  connectedCallback() {
    const zeit = this.#zeit();
    const filling = this.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], {
      duration: zeit.msPerTick,
      easing: wantsLessMotion() ? oncePerSecond(zeit.msPerTick) : steady,
      fill: 'both',
      pseudoElement: '::after',
    });
    const stopFollowing = zeit.effect(() => {
      const held = zeit.holdingTick > 0;
      const begun = zeit.timeMS;
      filling.play();
      if (held) filling.pause();
      filling.currentTime = held ? 0 : (zeit.timeSource() - begun) % zeit.msPerTick;
    });
    this.#cleanup = () => {
      stopFollowing();
      filling.cancel();
    };
  }

  disconnectedCallback() {
    this.#cleanup();
  }
}
