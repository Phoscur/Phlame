import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { clamp, mix, smooth } from './noise';
import { blend, type Colour } from './worlds';

/** the first picture of the game: its sea of clouds lies below all planets */
const size = 1024;
const source = join(import.meta.dirname, '../../public/dall-e-planet.png');
let pixels: Buffer | undefined;
function read(): Buffer {
  const { stdout } = spawnSync(
    'ffmpeg',
    ['-v', 'error', '-i', source, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'],
    { maxBuffer: size * size * 4 },
  );
  if (stdout?.length !== size * size * 3) throw new Error(`ffmpeg could not read ${source}`);
  return stdout;
}

/** below this line nothing but clouds is left in it */
const firstRow = 0.752;

function sourceAt(u: number, v: number): Colour {
  const all = (pixels ??= read());
  const [x, y] = [clamp(u) * (size - 1.001), clamp(v) * (size - 1.001)];
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const at = (column: number, row: number, channel: number) =>
    (all[(row * size + column) * 3 + channel] / 255) ** 2.2;
  return [0, 1, 2].map((channel) =>
    mix(
      mix(at(i, j, channel), at(i + 1, j, channel), x - i),
      mix(at(i, j + 1, channel), at(i + 1, j + 1, channel), x - i),
      y - j,
    ),
  ) as Colour;
}

/** the bright air above the horizon, on the side of the sun most of all */
export const hazeOf = (air: Colour, x: number): Colour => {
  const bright = mix(0.08, 0.5, smooth(0.3, 2.9, x));
  return [air[0] * bright, air[1] * bright, air[2] * bright];
};

/** the sea of clouds in the light of the air; `below` is the distance from the horizon */
export function cloudsAt(x: number, below: number, air: Colour): Colour {
  const cloud = sourceAt(x / 3, firstRow + below * 0.62);
  const strongest = Math.max(...air);
  const tint = blend([1, 1, 1], [air[0] / strongest, air[1] / strongest, air[2] / strongest], 0.55);
  const side = mix(0.55, 1.7, smooth(0.2, 2.8, x));
  const lit = cloud.map((value, channel) => value * tint[channel] * side) as Colour;
  return blend(lit, hazeOf(air, x), Math.exp(-below / 0.045) * 0.9);
}
