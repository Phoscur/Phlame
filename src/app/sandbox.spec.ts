import { afterEach, describe, expect, it, vi } from 'vitest';
import { sandboxIsOffered } from './sandbox';

describe('the sandbox a deployment may offer', () => {
  afterEach(() => vi.unstubAllEnvs());

  it.each(['static', 'production', 'development'])('takes "on" and nothing else in %s', (mode) => {
    vi.stubEnv('MODE', mode);
    vi.stubEnv('VITE_SANDBOX', 'on');
    expect(sandboxIsOffered()).toBe(true);
    for (const value of [undefined, 'off', 'true', '1', '']) {
      vi.stubEnv('VITE_SANDBOX', value);
      expect(sandboxIsOffered(), `"${value}"`).toBe(false);
    }
  });
});
