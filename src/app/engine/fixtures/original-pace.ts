import { pace, phormulae } from '../phelopments';

/** the rules of the game at the pace of the original, slow enough to see a cheap order at work */
export const atOriginalPace = phormulae.with({
  buildTimeDivisor: phormulae.buildTimeDivisor / pace.building,
  minBuildTime: 2,
  researchTime: {
    ...phormulae.researchTime,
    divisor: phormulae.researchTime.divisor / pace.research,
  },
});
