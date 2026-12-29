import { afterEach, describe, expect, it, vi } from 'vitest';
import { sandboxIsOffered } from './sandbox';

describe('the sandbox a deployment may offer', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it.each(['static', 'production', 'development'])('takes "on" and nothing else in %s', (mode) => {
    vi.stubEnv('MODE', mode);
    vi.stubEnv('VITE_SANDBOX', 'on');
    expect(sandboxIsOffered()).toBe(true);
    for (const value of [undefined, 'off', 'true', '1', '']) {
      vi.stubEnv('VITE_SANDBOX', value);
      expect(sandboxIsOffered(), `"${value}"`).toBe(false);
    }
  });

  it.each([
    ['on', 10_000],
    ['off', 500],
  ])('decides what the first planet starts with, and never a colony: %s', async (offer, metal) => {
    vi.stubEnv('VITE_SANDBOX', offer);
    const { universe } = await import('./engine/universe');
    const metalOf = (planet: ReturnType<typeof universe.planet>) =>
      planet.toJSON().stock.resources.find(({ type }) => type === 'metallic')?.amount;
    expect(metalOf(universe.planet('first'))).toBe(metal);
    expect(metalOf(universe.settlers!.found('colony', 0))).toBe(500);
  });
});
