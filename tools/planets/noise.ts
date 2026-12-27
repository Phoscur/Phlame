export type Vector = [number, number, number];

/** a random number from 0 to 1 that belongs to a point of the grid */
export function hash(x: number, y: number, z: number, seed: number) {
  let h = Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1) ^ Math.imul(z, 0x9e3779b1) ^ seed;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 0xffffffff;
}

const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value));
export const smooth = (from: number, to: number, value: number) => {
  const t = clamp((value - from) / (to - from));
  return t * t * (3 - 2 * t);
};

/** smooth noise in space, from -1 to 1 */
export function noise(x: number, y: number, z: number, seed: number) {
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const [u, v, w] = [fade(x - i), fade(y - j), fade(z - k)];
  const layer = (l: number) =>
    mix(
      mix(hash(i, j, l, seed), hash(i + 1, j, l, seed), u),
      mix(hash(i, j + 1, l, seed), hash(i + 1, j + 1, l, seed), u),
      v,
    );
  return mix(layer(k), layer(k + 1), w) * 2 - 1;
}

/** several sizes of noise on top of each other, from about -1 to 1 */
export function clouds([x, y, z]: Vector, seed: number, octaves = 6) {
  let [sum, height, scale, all] = [0, 1, 1, 0];
  for (let octave = 0; octave < octaves; octave++) {
    sum += noise(x * scale, y * scale, z * scale, seed + octave * 101) * height;
    all += height;
    height *= 0.52;
    scale *= 2.07;
  }
  return (sum / all) * 1.6;
}

/** sharp lines where the noise changes its sign, 1 on a line and 0 far from it */
export function ridges([x, y, z]: Vector, seed: number, octaves = 5) {
  let [sum, height, scale, all] = [0, 1, 1, 0];
  for (let octave = 0; octave < octaves; octave++) {
    const ridge = 1 - Math.abs(noise(x * scale, y * scale, z * scale, seed + octave * 57));
    sum += ridge * ridge * ridge * height;
    all += height;
    height *= 0.5;
    scale *= 2.1;
  }
  return sum / all;
}

export const scaled = ([x, y, z]: Vector, by: number): Vector => [x * by, y * by, z * by];

/** the point moved by noise, which bends whatever is drawn at it */
export function warped(p: Vector, by: number, seed: number, scale = 1): Vector {
  const q = scaled(p, scale);
  return [
    p[0] + clouds(q, seed + 11, 4) * by,
    p[1] + clouds(q, seed + 23, 4) * by,
    p[2] + clouds(q, seed + 37, 4) * by,
  ];
}

/** round pits with a raised rim, at one size */
export function craters([x, y, z]: Vector, seed: number, amount: number) {
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  let height = 0;
  for (let a = i - 1; a <= i + 1; a++)
    for (let b = j - 1; b <= j + 1; b++)
      for (let c = k - 1; c <= k + 1; c++) {
        if (hash(a, b, c, seed) > amount) continue;
        const dx = a + hash(a, b, c, seed + 1) - x;
        const dy = b + hash(a, b, c, seed + 2) - y;
        const dz = c + hash(a, b, c, seed + 3) - z;
        const radius = 0.25 + 0.45 * hash(a, b, c, seed + 4);
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz) / radius;
        if (d < 1.4)
          height += (d < 1 ? (d * d - 1) * 0.8 : 0) + Math.exp(-((d - 1) ** 2) * 40) * 0.45;
      }
  return height;
}

/** space broken into pieces: a number for the piece a point is in, and how far it is from the edge */
export function pieces([x, y, z]: Vector, seed: number) {
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  let [nearest, second, piece] = [Infinity, Infinity, 0];
  let away: Vector = [0, 0, 0];
  for (let a = i - 1; a <= i + 1; a++)
    for (let b = j - 1; b <= j + 1; b++)
      for (let c = k - 1; c <= k + 1; c++) {
        const dx = x - a - hash(a, b, c, seed + 1);
        const dy = y - b - hash(a, b, c, seed + 2);
        const dz = z - c - hash(a, b, c, seed + 3);
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (d < nearest) {
          second = nearest;
          nearest = d;
          piece = hash(a, b, c, seed + 4);
          away = [dx, dy, dz];
        } else if (d < second) second = d;
      }
  return { piece, away, edge: second - nearest };
}
