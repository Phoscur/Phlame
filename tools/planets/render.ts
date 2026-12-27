import { spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { clamp, clouds, hash, mix, noise, smooth, type Vector } from './noise';
import { behind, floorOf, floors, type FloorName } from './floors';
import { blend, worlds, type Colour, type Ground, type World } from './worlds';

/**
 * Draws the pictures of the planets: npm run planets -- [name...]
 * --draft draws them small and rough, in seconds, into screenshots/planets
 * --floor=belt, --floor=clouds or --floor=none lays another floor below them, as a draft
 * --seed=<number> draws other stars and rocks
 * The name of a planet stands on the left, so the sun shines from the right and leaves it dark there.
 */
const words = process.argv.slice(2);
const option = (name: string) =>
  words.find((word) => word.startsWith(`--${name}=`))?.slice(name.length + 3);
const otherFloor = option('floor');
if (otherFloor && otherFloor !== 'none' && !(otherFloor in floors))
  throw new Error(
    `No such floor: ${otherFloor}. There are none, ${Object.keys(floors).join(', ')}`,
  );
const draft = words.includes('--draft') || otherFloor !== undefined;
const [width, height] = draft ? [720, 240] : [1440, 480];
const across = width / height;
const sun = unit([0.74, 0.36, 0.57]);

function unit([x, y, z]: Vector): Vector {
  const length = Math.hypot(x, y, z);
  return [x / length, y / length, z / length];
}
const dot = (a: Vector, b: Vector) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const plus = (a: Colour, b: Colour, by = 1): Colour => [
  a[0] + b[0] * by,
  a[1] + b[1] * by,
  a[2] + b[2] * by,
];
const times = (a: Colour, by: number): Colour => [a[0] * by, a[1] * by, a[2] * by];

function skyAt(x: number, y: number, world: World, seed: number): Colour {
  const haze = clamp(clouds([x * 1.1, y * 1.6, seed], seed, 6) * 0.5 + 0.42);
  let light = times(world.sky, 0.25 + haze * haze * 1.5);
  for (const [grid, share] of [
    [46, 0.05],
    [100, 0.035],
  ]) {
    const [i, j] = [Math.floor(x * grid), Math.floor(y * grid)];
    if (hash(i, j, 3, seed) > share) continue;
    const dx = x * grid - i - 0.2 - 0.6 * hash(i, j, 5, seed);
    const dy = y * grid - j - 0.2 - 0.6 * hash(i, j, 7, seed);
    const bright = hash(i, j, 9, seed) ** 3;
    const star = Math.exp(-(dx * dx + dy * dy) * (grid === 46 ? 220 : 90)) * (0.15 + bright * 1.4);
    light = plus(light, blend([1, 0.82, 0.65], [0.7, 0.85, 1], hash(i, j, 11, seed)), star);
  }
  return light;
}

function leaned([x, y, z]: Vector, tilt: number): Vector {
  const [cos, sin] = [Math.cos(tilt), Math.sin(tilt)];
  return [x * cos - y * sin, x * sin + y * cos, z];
}

/** light on a point of the ground; what is behind the rim of the day is black */
function litGround(normal: Vector, world: World): Colour {
  const tilt = world.tilt ?? 0;
  const at = (p: Vector) => world.ground(leaned(p, tilt));
  const here: Ground = at(normal);
  let slope = normal;
  if (world.relief > 0) {
    const step = 0.004;
    const side = unit([normal[2], 0, -normal[0]]);
    const up: Vector = [
      normal[1] * side[2] - normal[2] * side[1],
      normal[2] * side[0] - normal[0] * side[2],
      normal[0] * side[1] - normal[1] * side[0],
    ];
    const rise = (along: Vector) =>
      ((at(unit(plus(normal, along, step))).height ?? 0) - (here.height ?? 0)) / step;
    slope = unit(
      plus(plus(normal, side, -rise(side) * world.relief), up, -rise(up) * world.relief),
    );
  }
  const day = smooth(-0.06, 0.3, dot(normal, sun));
  const light = Math.max(0, dot(slope, sun)) * day * 1.55 + 0.012;
  let seen = times(here.colour, light);
  if (here.shine) {
    const middle = unit([sun[0], sun[1], sun[2] + 1]);
    seen = plus(
      seen,
      [1, 0.95, 0.85],
      Math.max(0, dot(slope, middle)) ** 60 * here.shine * 0.5 * day,
    );
  }
  if (here.cloud) {
    const white = times([0.92, 0.95, 1], Math.max(0, dot(normal, sun)) * day * 1.5 + 0.01);
    seen = blend(seen, white, here.cloud);
  }
  if (here.glow) seen = plus(seen, here.glow, 1 - day * 0.45);
  const rim = (1 - normal[2]) ** 3;
  return plus(seen, world.air, rim * day * Math.min(1, world.airDepth * 18));
}

/** the ring where the line of sight meets it: how dense it is, how bright, and how far in front */
function ringAt(x: number, y: number, { rings, tilt = 0 }: World) {
  if (!rings) return undefined;
  const [u, v] = leaned([x, y, 0], tilt);
  const depth = v / rings.lean;
  const distance = Math.hypot(u, depth);
  if (distance < rings.inner || distance > rings.outer) return undefined;
  const place = (distance - rings.inner) / (rings.outer - rings.inner);
  const lanes =
    noise(distance * 24, 0, 0, rings.seed) * 0.5 + noise(distance * 70, 9, 0, rings.seed) * 0.3;
  const gap = smooth(0.02, 0.05, Math.abs(place - 0.62));
  const edge = smooth(0, 0.06, place) * smooth(1, 0.92, place);
  const inFront = -depth;
  const towards = dot([x, y, inFront], sun);
  const past = Math.sqrt(Math.max(0, x * x + y * y + inFront * inFront - towards * towards));
  const lit = towards < 0 ? smooth(0.92, 1.04, past) : 1;
  return { density: clamp(0.62 + lanes) * gap * edge * 0.92, light: 0.1 + lit * 0.95, inFront };
}

function pointAt(x: number, y: number, world: World, seed: number): Colour {
  const floor = world.floor && floorOf(world.floor);
  if (floor && y > floor.horizon) return floor.at(x, y - floor.horizon, world, seed);
  let seen = skyAt(x, y, world, seed);
  const { moon, rings } = world;
  if (moon) {
    const [mx, my] = [(x - moon.at[0]) / moon.radius, (moon.at[1] - y) / moon.radius];
    const d = mx * mx + my * my;
    if (d < 1) {
      const normal: Vector = [mx, my, Math.sqrt(1 - d)];
      const spots = clouds([mx * 2, my * 2, normal[2] * 2], seed + 77, 5) * 0.25;
      seen = times(moon.colour, Math.max(0, dot(normal, sun)) * (0.9 + spots) + 0.01);
    }
  }
  const [px, py] = [(x - world.at[0]) / world.radius, (world.at[1] - y) / world.radius];
  const distance = Math.hypot(px, py);
  const ring = ringAt(px, py, world);
  const withRing = (behind: Colour) =>
    ring ? blend(behind, times(rings!.colour, ring.light), ring.density) : behind;
  if (ring && ring.inFront <= 0) seen = withRing(seen);
  if (distance < 1) {
    seen = litGround([px, py, Math.sqrt(1 - distance * distance)], world);
  } else {
    const towards = clamp((px * sun[0] + py * sun[1]) / distance + 0.35, 0, 1.2);
    const air = Math.exp(-(distance - 1) / world.airDepth) * towards * 0.85;
    seen = plus(seen, world.air, air);
  }
  if (ring && ring.inFront > 0) seen = withRing(seen);
  const calm = times(seen, mix(0.55, 1, smooth(0, across * 0.5, x)));
  return floor?.sky?.(calm, x, floor.horizon - y, world) ?? calm;
}

/** calms the colours to those of the building pictures, and lets the dark lean to their blue */
function graded(light: Colour): Colour {
  const grey = light[0] * 0.25 + light[1] * 0.6 + light[2] * 0.15;
  const dark: Colour = [0.0032, 0.006, 0.0085];
  return plus(times(blend(light, [grey, grey, grey], 0.32), 0.8), dark);
}

/** bright light loses its colour slowly instead of being cut off */
const exposed = (value: number) =>
  Math.round(
    255 *
      clamp((value * (2.51 * value + 0.03)) / (value * (2.43 * value + 0.59) + 0.14)) ** (1 / 2.2),
  );

function draw(world: World, seed: number, samples: number): Buffer {
  const pixels = Buffer.alloc(width * height * 3);
  for (let row = 0; row < height; row++)
    for (let column = 0; column < width; column++) {
      let sum: Colour = [0, 0, 0];
      for (let part = 0; part < samples * samples; part++) {
        const dx = ((part % samples) + 0.5) / samples;
        const dy = (Math.floor(part / samples) + 0.5) / samples;
        sum = plus(sum, pointAt((column + dx) / height, (row + dy) / height, world, seed));
      }
      const light = graded(times(sum, 1 / (samples * samples)));
      const grain = hash(column, row, 1, seed) * 0.004;
      light.forEach((value, channel) => {
        pixels[(row * width + column) * 3 + channel] = exposed(value * 0.85 + grain);
      });
    }
  return pixels;
}

const target = join(import.meta.dirname, '../..', draft ? 'screenshots' : 'public', 'planets');
mkdirSync(target, { recursive: true });
const asked = words.filter((word) => !word.startsWith('--'));
const unknown = asked.filter((name) => !(name in worlds));
if (unknown.length > 0) throw new Error(`No such planet: ${unknown.join(', ')}`);

function composed(world: World): World {
  const floor = otherFloor === 'none' ? undefined : ((otherFloor as FloorName) ?? world.floor);
  return floor ? { ...behind(world, floorOf(floor)), floor } : { ...world, floor };
}

for (const [index, [name, world]] of Object.entries<World>(worlds).entries()) {
  if (asked.length > 0 && !asked.includes(name)) continue;
  const size = `${width}x${height}`;
  const { status, stderr } = spawnSync(
    'ffmpeg',
    ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', size, '-i', '-'].concat([
      '-c:v',
      'libwebp',
      '-quality',
      '82',
      '-compression_level',
      '6',
      join(target, `${otherFloor ? `${name}-${otherFloor}` : name}.webp`),
    ]),
    { input: draw(composed(world), Number(option('seed') ?? 1000 + index * 17), draft ? 1 : 2) },
  );
  if (status !== 0) throw new Error(`ffmpeg could not write ${name}: ${stderr}`);
  console.log(name);
}
