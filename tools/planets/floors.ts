import { cloudsAt, hazeOf } from './clouds';
import { clamp } from './noise';
import { rocksAt } from './rocks';
import { blend, type Colour, type World } from './worlds';

interface Floor {
  /** where it ends, in heights of the picture */
  horizon: number;
  at: (x: number, below: number, world: World, seed: number) => Colour;
  /** what its air does to the sky above it */
  sky?: (seen: Colour, x: number, above: number, world: World) => Colour;
}

/** what a picture can stand on; every world goes with every floor, and with none */
export const floors = {
  belt: {
    horizon: 0.58,
    at: (x, below, _world, seed) => rocksAt(x, below, seed),
  },
  clouds: {
    horizon: 0.66,
    at: (x, below, { air }) => cloudsAt(x, below, air),
    sky: (seen, x, above, { air }) => blend(seen, hazeOf(air, x), Math.exp(-above / 0.075) * 0.85),
  },
} satisfies Record<string, Floor>;

export type FloorName = keyof typeof floors;
export const floorOf = (name: FloorName): Floor => floors[name];

/** a world that rises behind the horizon is smaller, and stands where most of it is seen */
export const behind = (world: World, { horizon }: Floor): World => ({
  ...world,
  at: [world.at[0], horizon - 0.14 + (world.at[1] - 0.62) * 0.25],
  radius: clamp(world.radius * 0.7, 0.3, 0.56),
});
