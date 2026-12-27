import { raw } from 'hono/html';
import { inject, injectable } from '@joist/di';
import { Zeitgeber } from '../signals/zeitgeber';
import { Debug } from '../debug.element';
import { EmpireService } from '../engine';

export const Slider = () => (
  <>
    <div class="grid pb-2">
      <input
        id="tick-range"
        type="range"
        value="100"
        class="tickRange w-full h-2 mt-2 bg-edge rounded-lg appearance-none cursor-pointer"
      />
      <div class="block text-center mt-2 text-sm font-medium">
        <span class="tick p-2 tabular-nums" style="transition: --tick 1s">
          [-1]
        </span>
        <button
          class="playPause w-30 hover:bg-hover focus:ring-4 focus:outline-none focus:ring-focus font-medium rounded-lg text-sm px-5 py-2.5 text-center inline-flex items-center"
          type="button"
        >
          PlayPause
        </button>
      </div>
    </div>
  </>
);

@injectable()
export class TickSliderElement extends HTMLElement {
  static observedAttributes = [];
  #logger = inject(Debug);
  #zeit = inject(Zeitgeber);
  #empire = inject(EmpireService);
  #cleanup = () => {};
  onHold = false;

  connectedCallback() {
    const zeit = this.#zeit();
    const logger = this.#logger();
    const empire = this.#empire();

    const html = Slider();
    this.innerHTML = raw(html);

    const content = this.getElementsByClassName('tick')[0] as HTMLElement;
    content.style.setProperty('transition', `--tick ${zeit.msPerIteration}ms`);
    const setTick = (tick: number) => {
      content.style.setProperty('--tick', `${tick}`);
      content.innerHTML = `[${tick}]`;
    };

    const range = this.getElementsByClassName('tickRange')[0] as HTMLInputElement;

    const frontierOfAllCommands = () => (empire.revision, empire.frontier);
    const updateLimits = () => {
      // timewarping backwards stops at the observed frontier (ADR 0020) - the server
      // refuses anything earlier, so the slider does not offer it
      const frontier = frontierOfAllCommands();
      range.min = `${frontier}`;
      if (this.onHold && zeit.tick < frontier) zeit.hold(frontier);
      const present = this.onHold ? Number(range.max) : zeit.tick;
      range.max = `${Math.max(present, frontier)}`;
    };

    updateLimits();

    range.oninput = (event: Event) => {
      updateLimits();
      const target = event.target as HTMLInputElement;
      zeit.hold(Number(target.value));
      this.onHold = true;
      //setTick(Number(target.value));
    };

    const playPause = this.getElementsByClassName('playPause')[0] as HTMLButtonElement;
    playPause.onclick = () => {
      if (zeit.running) {
        zeit.stop();
        this.onHold = true;
      } else {
        this.returnToThePresent();
      }
    };

    const destroyTick = zeit.effect(() => {
      updateLimits();
      setTick(zeit.tick);
      range.value = `${zeit.tick}`;
      logger.trace('TICKer', zeit.tick);
    });
    this.#cleanup = () => {
      destroyTick();
    };
  }

  returnToThePresent() {
    const zeit = this.#zeit();
    if (!zeit.running) zeit.start();
    this.onHold = false;
  }

  disconnectedCallback() {
    this.#cleanup();
    this.#logger().log('TickSliderElement disconnected!');
  }
}
