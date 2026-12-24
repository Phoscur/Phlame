import { afterEach, describe, expect, it, vi } from 'vitest';
import { timeSliderIsOn } from './time-slider';

describe('the switch for the time slider', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('is off where the deployment sets nothing, and on for the dev server', () => {
    vi.stubEnv('VITE_TIME_SLIDER', undefined);
    for (const mode of ['static', 'production']) {
      vi.stubEnv('MODE', mode);
      expect(timeSliderIsOn(), mode).toBe(false);
    }
    vi.stubEnv('MODE', 'development');
    expect(timeSliderIsOn()).toBe(true);
  });

  it('is on for "on" and off for any other value, whatever the mode', () => {
    vi.stubEnv('MODE', 'static');
    vi.stubEnv('VITE_TIME_SLIDER', 'on');
    expect(timeSliderIsOn()).toBe(true);
    vi.stubEnv('MODE', 'development');
    for (const value of ['off', 'false', '0', '']) {
      vi.stubEnv('VITE_TIME_SLIDER', value);
      expect(timeSliderIsOn(), `"${value}"`).toBe(false);
    }
  });
});
