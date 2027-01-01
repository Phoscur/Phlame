import {
  clamp,
  clouds,
  craters,
  mix,
  pieces,
  ridges,
  scaled,
  smooth,
  warped,
  type Vector,
} from './noise';

export type Colour = Vector;

/** what a point of the ground looks like */
export interface Ground {
  colour: Colour;
  /** raises the ground, so that light falls on its slopes */
  height?: number;
  /** what shines by itself, by night too */
  glow?: Colour;
  /** 1 mirrors the sun, as water does */
  shine?: number;
  /** a layer of white over it */
  cloud?: number;
}

export interface World {
  ground: (p: Vector) => Ground;
  /** the light of its air at the rim */
  air: Colour;
  airDepth: number;
  /** what lies in front of it in the game; the tool can draw it with any (floors.ts) */
  floor?: 'belt' | 'clouds';
  relief: number;
  sky: Colour;
  /** the middle and the radius of the planet, in heights of the picture */
  at: [number, number];
  radius: number;
  /** how far the axis leans to the side */
  tilt?: number;
  rings?: { inner: number; outer: number; colour: Colour; lean: number; seed: number };
  moon?: { at: [number, number]; radius: number; colour: Colour };
}

const linear = (value: number) => (value / 255) ** 2.2;
export const colour = (hex: string): Colour => [
  linear(parseInt(hex.slice(1, 3), 16)),
  linear(parseInt(hex.slice(3, 5), 16)),
  linear(parseInt(hex.slice(5, 7), 16)),
];

export const blend = (a: Colour, b: Colour, t: number): Colour => [
  mix(a[0], b[0], t),
  mix(a[1], b[1], t),
  mix(a[2], b[2], t),
];

/** the colours in equal steps from 0 to 1 */
function ramp(...hexes: string[]) {
  const colours = hexes.map(colour);
  return (t: number) => {
    const place = clamp(t, 0, 0.9999) * (colours.length - 1);
    const step = Math.floor(place);
    return blend(colours[step], colours[step + 1], place - step);
  };
}

const half = (value: number) => value * 0.5 + 0.5;
const white = colour('#f4f7f8');

/** land and sea, with ice at the poles and weather over them */
function living(
  seed: number,
  land: (t: number) => Colour,
  sea: (t: number) => Colour,
  level: number,
) {
  return (p: Vector): Ground => {
    const height = clouds(warped(scaled(p, 1.7), 0.35, seed), seed, 8);
    const weather = clouds(warped(scaled(p, 2.4), 0.9, seed + 5), seed + 5, 7);
    const cloud = smooth(0.12, 0.62, weather) * 0.9;
    const pole = smooth(0.8, 0.93, Math.abs(p[1]) + clouds(scaled(p, 6), seed + 9, 3) * 0.08);
    const above = height - level;
    if (above < 0)
      return { colour: blend(sea(1 + above * 1.6), white, pole * 0.9), shine: 1 - pole, cloud };
    const ground = land(clamp(above * 1.7 + clouds(scaled(p, 14), seed + 3, 3) * 0.08));
    return { colour: blend(ground, white, pole), height: above, cloud };
  };
}

/** bands of gas that bend and mix at their edges, with one great storm */
function gas(
  seed: number,
  bands: (t: number) => Colour,
  {
    stripes = 5,
    storm,
  }: { stripes?: number; storm?: { at: Vector; size: number; colour: Colour } },
) {
  return (p: Vector): Ground => {
    let q = p;
    let eye = 0;
    if (storm) {
      const [dx, dy, dz] = [p[0] - storm.at[0], (p[1] - storm.at[1]) * 1.9, p[2] - storm.at[2]];
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz) / storm.size;
      const turn = Math.exp(-d * d * 1.3) * 3.2;
      const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
      q = [storm.at[0] + dx * cos - dy * sin, storm.at[1] + (dx * sin + dy * cos) / 1.9, p[2]];
      eye = smooth(1.05, 0.5, d);
    }
    const flow: Vector = [q[0] * 1.3, q[1] * 5, q[2] * 1.3];
    const bend = clouds(warped(flow, 0.7, seed), seed, 6);
    const lane = q[1] * stripes + bend * 0.42;
    const fine = clouds([q[0] * 2.5, q[1] * 26 + bend * 2, q[2] * 2.5], seed + 4, 5);
    const t = half(Math.sin(lane * 2.1) * 0.55 + Math.sin(lane * 5.3 + 1) * 0.3 + fine * 0.3);
    const gasColour = bands(t);
    return {
      colour: storm ? blend(gasColour, storm.colour, eye * (0.55 + 0.35 * half(fine))) : gasColour,
    };
  };
}

const pitted = (p: Vector, seed: number) =>
  craters(scaled(p, 2.3), seed, 0.35) +
  craters(scaled(p, 5.1), seed + 20, 0.4) * 0.5 +
  craters(scaled(p, 11), seed + 40, 0.45) * 0.25;

export const worlds = {
  ocean: {
    ground: living(
      7,
      ramp('#3f6b3a', '#6d8a4a', '#a39a63', '#8a7258', '#e9e6df'),
      ramp('#04142e', '#0a2f5a', '#125a83', '#2f93a3'),
      0.12,
    ),
    air: colour('#7fc4ff'),
    airDepth: 0.06,
    relief: 0.05,
    sky: colour('#0d2740'),
    at: [1.95, 0.62],
    radius: 0.6,
    tilt: 0.35,
  },
  jungle: {
    ground: living(
      31,
      ramp('#123d2c', '#1f6240', '#4d8a45', '#8ba65a', '#5d5238'),
      ramp('#03201f', '#06413f', '#0d6b62', '#3aa893'),
      -0.12,
    ),
    air: colour('#8ff0c4'),
    airDepth: 0.07,
    relief: 0.06,
    sky: colour('#0b2f2a'),
    at: [2.05, 0.95],
    radius: 0.86,
    tilt: -0.3,
    moon: { at: [1.28, 0.36], radius: 0.05, colour: colour('#cfd6c8') },
  },
  lava: {
    ground: (p) => {
      const crust = warped(scaled(p, 2.1), 0.3, 53);
      const crack = ridges(crust, 53, 5);
      const heat = smooth(0.55, 0.86, crack) * smooth(-0.35, 0.35, clouds(scaled(p, 1.6), 59, 4));
      const rock = ramp('#120d0f', '#2a1d1c', '#4a3029')(half(clouds(scaled(p, 5), 61, 6)));
      const fire = ramp('#5a0800', '#c22a04', '#ff7a18', '#ffd27a')(heat);
      return {
        colour: rock,
        height: clouds(scaled(p, 4), 67, 6) * 0.5 - heat * 0.5,
        glow: [fire[0] * heat * 2.2, fire[1] * heat * 2.2, fire[2] * heat * 2.2],
      };
    },
    air: colour('#ff6a2a'),
    airDepth: 0.045,
    relief: 0.09,
    sky: colour('#33100c'),
    at: [2.0, 0.55],
    radius: 0.66,
  },
  ice: {
    ground: (p) => {
      const cracks = smooth(0.7, 0.93, ridges(warped(scaled(p, 1.8), 0.25, 71), 71, 5));
      const snow = half(clouds(warped(scaled(p, 2.2), 0.5, 73), 73, 7));
      return {
        colour: blend(ramp('#6fa3c7', '#b7d6e6', '#f2f8fb')(snow), colour('#2f6d9c'), cracks * 0.8),
        height: snow * 0.5 - cracks * 0.35,
        shine: 0.35,
      };
    },
    air: colour('#bfe6ff'),
    airDepth: 0.045,
    relief: 0.06,
    sky: colour('#142a44'),
    at: [2.1, 0.8],
    radius: 0.74,
    moon: { at: [1.2, 0.62], radius: 0.035, colour: colour('#aab8c4') },
  },
  desert: {
    ground: (p) => {
      const dunes = clouds([p[0] * 3, p[1] * 11, p[2] * 3], 83, 6);
      const plains = clouds(warped(scaled(p, 1.6), 0.6, 87), 87, 7);
      const rock = smooth(0.2, 0.5, plains);
      return {
        colour: blend(
          ramp('#a8662f', '#d79a52', '#edc587')(half(dunes * 0.8 + plains * 0.4)),
          ramp('#6d3a22', '#92552f')(half(dunes)),
          rock * 0.8,
        ),
        height: dunes * 0.25 + rock * 0.5 + pitted(p, 89) * 0.12,
      };
    },
    air: colour('#ffd59a'),
    airDepth: 0.05,
    relief: 0.07,
    sky: colour('#33241a'),
    at: [1.9, 0.45],
    radius: 0.62,
    tilt: 0.2,
  },
  rust: {
    ground: (p) => {
      const height = clouds(warped(scaled(p, 1.9), 0.4, 97), 97, 8);
      const canyon = smooth(0.78, 0.95, ridges(warped(scaled(p, 1.3), 0.3, 101), 101, 4));
      const pole = smooth(0.84, 0.9, p[1] + clouds(scaled(p, 5), 103, 4) * 0.07);
      const ground = ramp('#4a1f18', '#8a3b24', '#b9593a', '#d98d63')(half(height));
      return {
        colour: blend(blend(ground, colour('#30120f'), canyon * 0.7), white, pole),
        height: height * 0.5 - canyon * 0.5 + pitted(p, 107) * 0.3,
      };
    },
    air: colour('#ffb08a'),
    airDepth: 0.035,
    relief: 0.09,
    sky: colour('#2b1720'),
    at: [2.05, 0.72],
    radius: 0.58,
    tilt: 0.4,
    moon: { at: [2.72, 0.42], radius: 0.055, colour: colour('#8d7468') },
  },
  moon: {
    ground: (p) => {
      const seas = smooth(0.05, 0.35, clouds(warped(scaled(p, 1.4), 0.3, 113), 113, 5));
      const dust = half(clouds(scaled(p, 7), 117, 5));
      return {
        colour: blend(ramp('#8b8f94', '#c9ccce')(dust), colour('#4d535b'), seas * 0.75),
        height: pitted(p, 119) + clouds(scaled(p, 9), 121, 4) * 0.12,
      };
    },
    air: colour('#c5d2df'),
    airDepth: 0.008,
    floor: 'belt',
    relief: 0.11,
    sky: colour('#121a26'),
    at: [2.0, 0.62],
    radius: 0.64,
  },
  sulphur: {
    ground: (p) => {
      const flats = clouds(warped(scaled(p, 2), 0.7, 127), 127, 7);
      const vents = clamp(-craters(scaled(p, 2.6), 131, 0.3) * 1.5);
      const ground = ramp('#8a4a14', '#c99a2a', '#ecd766', '#f3efb0')(half(flats));
      return {
        colour: blend(ground, colour('#4a2417'), vents * 0.85),
        height: flats * 0.3 - vents * 0.5,
      };
    },
    air: colour('#f0e07a'),
    airDepth: 0.03,
    relief: 0.07,
    sky: colour('#2a2716'),
    at: [2.15, 0.35],
    radius: 0.55,
    moon: { at: [1.35, 0.6], radius: 0.028, colour: colour('#d8d2a8') },
  },
  crystal: {
    ground: (p) => {
      const q = warped(scaled(p, 3.1), 0.12, 137);
      const large = pieces(q, 137);
      const small = pieces(scaled(q, 2.7), 141);
      const seam = smooth(0.07, 0, large.edge) * smooth(-0.3, 0.4, clouds(scaled(p, 1.7), 143, 4));
      const lean = (large.piece - 0.5) * 2;
      return {
        colour: ramp(
          '#1d1650',
          '#43329a',
          '#7c5fd0',
          '#b9a2f0',
        )(large.piece * 0.55 + small.piece * 0.3 + half(clouds(scaled(p, 1.5), 145, 4)) * 0.15),
        // each piece is a flat face that leans its own way
        height:
          large.away[0] * lean + large.away[1] * (0.6 - Math.abs(lean)) + small.away[0] * 0.15,
        glow: [seam * 0.5, seam * 0.28, seam * 1.1],
        shine: 0.6,
      };
    },
    air: colour('#b39bff'),
    airDepth: 0.055,
    relief: 0.1,
    sky: colour('#1d1838'),
    at: [1.95, 0.85],
    radius: 0.72,
  },
  amber: {
    ground: gas(151, ramp('#5a2f1a', '#a8683a', '#dcb27a', '#f3e2c0', '#c98a55'), {
      stripes: 5.5,
      storm: { at: [0.28, -0.12, 0.95], size: 0.24, colour: colour('#b5482a') },
    }),
    air: colour('#ffd9a8'),
    airDepth: 0.03,
    relief: 0,
    sky: colour('#2b1f1b'),
    at: [2.0, 0.55],
    radius: 0.8,
    tilt: 0.12,
    moon: { at: [1.12, 0.42], radius: 0.032, colour: colour('#c9b39a') },
  },
  ringed: {
    ground: gas(163, ramp('#8c7650', '#c2a873', '#e8d6a5', '#f5ecd0', '#b89a68'), { stripes: 4 }),
    air: colour('#ffeec2'),
    airDepth: 0.03,
    relief: 0,
    sky: colour('#1a1f2e'),
    at: [2.0, 0.5],
    radius: 0.36,
    tilt: 0.3,
    rings: { inner: 1.25, outer: 2.25, colour: colour('#e3cfa4'), lean: 0.3, seed: 167 },
  },
  azure: {
    ground: gas(173, ramp('#0c2a6b', '#1f55b5', '#3f8fe0', '#9fd4f5', '#1a3f94'), {
      stripes: 3,
      storm: { at: [-0.12, 0.14, 0.98], size: 0.2, colour: colour('#0a1f55') },
    }),
    air: colour('#8fc8ff'),
    airDepth: 0.05,
    relief: 0,
    sky: colour('#0d1c3f'),
    at: [2.05, 0.66],
    radius: 0.6,
    tilt: -0.45,
    rings: { inner: 1.55, outer: 1.75, colour: colour('#8fb4dc'), lean: 0.16, seed: 179 },
  },
} satisfies Record<string, World>;
