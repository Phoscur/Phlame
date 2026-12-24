import { Injector } from '@joist/di';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { emptyEmpire } from './app/engine';
import { GameRenderer } from './render.server';

describe('GameRenderer', () => {
  afterEach(() => vi.unstubAllEnvs());

  const page = () =>
    new GameRenderer('test').render(
      new Injector(),
      GameRenderer.APP_ROOT_PLACEHOLDER,
      'Phlame',
      'en',
      false,
      emptyEmpire('E-render', 'P-render', 7),
    );

  it('sends the time slider only where the deployment turns it on', () => {
    vi.stubEnv('VITE_TIME_SLIDER', undefined);
    expect(page()).toMatch(/<ph-tick[ >]/);
    expect(page()).not.toContain('ph-tick-slider');

    vi.stubEnv('VITE_TIME_SLIDER', 'on');
    expect(page()).toContain('<ph-tick-slider');
  });
});
