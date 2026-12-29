import { AppElement } from './app.element';
import { DebugCtx } from './debug.element';
import { GameContextElement } from './game.element';
import { EmpireElement, PhlameElement } from './engine/empire.element';
import {
  ClockElement,
  PercentElement,
  TickElement,
  TickLightElement,
  TickSliderElement,
  ZeitContextElement,
} from './tick';
import { PlanetElement } from './planet.element';
import { PlanetsElement } from './planets.element';
import { QueueElement } from './queue.element';
import { ResourcesElement } from './resources.element';
import { LanguageSelectDropdownElement } from './language.dropdown.element';
import { MenuElement } from './menu.element';
import { ModalElement } from './modal.element';
import { MigrationModalElement } from './migration.modal.element';
import { SessionElement } from './session.element';

export type ElementDefinition = readonly [tag: string, element: CustomElementConstructor];

export const elements: readonly ElementDefinition[] = [
  ['app-root', AppElement], // first: what is defined before it never sees the language it provides
  ['debug-ctx', DebugCtx],
  ['zeit-ctx', ZeitContextElement],
  ['game-ctx', GameContextElement],
  ['empire-ctx', EmpireElement],
  ['ph-ctx', PhlameElement],
  ['app-menu', MenuElement],
  ['app-i18n-select', LanguageSelectDropdownElement],
  ['app-session', SessionElement],
  ['app-clock', ClockElement],
  ['app-percent', PercentElement],
  ['app-modal', ModalElement],
  ['app-migration-modal', MigrationModalElement],
  ['ph-tick', TickElement],
  ['ph-tick-light', TickLightElement],
  ['ph-tick-slider', TickSliderElement],
  ['ph-planets', PlanetsElement],
  ['ph-planet', PlanetElement],
  ['ph-queue', QueueElement],
  ['ph-resources', ResourcesElement],
];

export function defineElements(
  definitions: readonly ElementDefinition[] = elements,
  registry: CustomElementRegistry = customElements,
) {
  for (const [tag, element] of definitions) {
    if (!registry.get(tag)) registry.define(tag, element);
  }
}
