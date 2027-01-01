import { afterEach, describe, expect, it } from 'vitest';
import { createActionsRoute } from '../actions';
import type { EngineService } from '../engine.server';
import type { EmpireEnv } from '../empire.middleware';
import { Hono } from 'hono';
import { empireWith } from './engine/fixtures/rich-empire';
import type { PhelopmentIdentifier } from './engine/phelopments';
import { useTranslations } from './i18n';
import { interruptions } from './page-setting';
import { planetToJSX } from './planet.element';

const switchedTo = (on: boolean) => {
  if (interruptions.isOn() !== on) interruptions.toggle();
};
afterEach(() => switchedTo(false));

const during = (type: PhelopmentIdentifier) => {
  const played = empireWith({ 'mine-metallic': 1, lab: 3, 'tech-energy': 1 });
  played.order(type);
  played.empire.update(played.empire.lastTick + 1);
  return played;
};
type Planet = ReturnType<typeof during>['planet'];
const gradesOf = (planet: Planet, type: PhelopmentIdentifier, lang: 'en' | 'de' = 'en') => {
  const page = document.createElement('div');
  page.innerHTML = String(planetToJSX(useTranslations(lang), planet, { opened: type }));
  const [up, down] = ['up', 'down'].map((direction) =>
    page.querySelector(`.phlame-grade-btn[data-type=${type}][data-direction=${direction}]`),
  );
  return { up: up!, down, why: page.querySelector('.building-refused')?.textContent };
};
const isRefused = (button: Element | null) => button!.getAttribute('aria-disabled') === 'true';

describe('a laboratory and a research that would get in each other’s way', () => {
  it('are refused on the cards at first, either way round, and the fold says why', () => {
    const { planet } = during('tech-energy');
    const lab = gradesOf(planet, 'lab');
    expect([isRefused(lab.up), isRefused(lab.down)]).toEqual([true, true]);
    expect(lab.up.textContent).toContain('In research');
    expect(lab.why).toContain('A switch in the menu');
    expect(gradesOf(planet, 'lab', 'de').up.textContent).toContain('Forscht');
    expect(isRefused(gradesOf(planet, 'mine-metallic').up)).toBe(false);

    const research = gradesOf(during('lab').planet, 'tech-energy');
    expect(isRefused(research.up)).toBe(true);
    expect(research.up.textContent).toContain('Lab first');
    expect(research.why).toContain('A switch in the menu');
  });

  it('are offered once the player switches it on', () => {
    switchedTo(true);
    const lab = gradesOf(during('tech-energy').planet, 'lab');
    expect([isRefused(lab.up), isRefused(lab.down)]).toEqual([false, false]);
    expect(lab.why).toBeUndefined();
    expect(isRefused(gradesOf(during('lab').planet, 'tech-energy').up)).toBe(false);
  });

  it('are refused by the server too, unless the order says that they may', async () => {
    const { empire, planet } = during('tech-energy');
    const engine = { time: { tick: empire.lastTick }, saveSession: async () => {} };
    const app = new Hono<EmpireEnv>()
      .use(async (c, next) => {
        c.set('empire', empire);
        await next();
      })
      .route('/', createActionsRoute(engine as unknown as EngineService));
    const order = (more = {}) =>
      app.request(`/entities/${planet.id}/actions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'update',
          payload: { id: 'A-lab', phelopmentID: 'lab', grade: 'up' },
          ...more,
        }),
      });
    expect((await order()).status).toBe(409);
    expect((await order({ interrupts: true })).status).toBe(201);
    expect(empire.log.at(-1)!.payload).toEqual({ id: 'A-lab', phelopmentID: 'lab', grade: 'up' });
  });
});
