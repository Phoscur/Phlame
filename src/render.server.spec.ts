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

  it('sends the sandbox only where the deployment turns it on', () => {
    vi.stubEnv('VITE_SANDBOX', undefined);
    expect(page()).toMatch(/<ph-tick[ >]/);
    expect(page()).not.toContain('ph-tick-slider');
    expect(page()).not.toContain('sandbox-toggle');

    vi.stubEnv('VITE_SANDBOX', 'on');
    expect(page()).toContain('<ph-tick-slider');
  });
});
