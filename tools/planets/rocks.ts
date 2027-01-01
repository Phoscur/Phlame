import { clamp, hash, mix, noise, smooth, type Vector } from './noise';
import { blend, colour, type Colour } from './worlds';

const eye = 2.1;
const highest = 1.45;
/** the sun stands low behind the rocks, on the right */
const sun: Vector = [0.72, 0.4, 0.57];
const lit = colour('#d9d8d4');
const dark = colour('#10161b');

/** a field of round heads that melt into each other, 1 on the middle of a head and 0 between them */
function heads(x: number, z: number, seed: number) {
  const [i, k] = [Math.floor(x), Math.floor(z)];
  let sum = 0;
  for (let a = i - 1; a <= i + 1; a++)
    for (let c = k - 1; c <= k + 1; c++) {
      const dx = a + hash(a, 0, c, seed) - x;
      const dz = c + hash(a, 1, c, seed) - z;
      const size = 0.55 + 0.45 * hash(a, 2, c, seed);
      const head = Math.max(0, 1 - (dx * dx + dz * dz) / (size * size));
      sum += Math.exp(head * 7) - 1;
    }
  return Math.min(1, Math.log(1 + sum) / 7);
}

/** large rocks that carry smaller ones; fewer sizes where they are far away */
function heightAt(x: number, z: number, seed: number, sizes: number) {
  const u = x * 0.6 + noise(x * 1.1, 1, z * 1.1, seed + 3) * 0.13;
  const v = z * 0.6 + noise(x * 1.1, 5, z * 1.1, seed + 4) * 0.13;
  let height = heads(u, v, seed) * 0.62;
  if (sizes > 1) height += heads(u * 2.3 + 4, v * 2.3, seed + 11) * 0.34 * (0.35 + height);
  if (sizes > 2) height += heads(u * 5.1, v * 5.1 + 7, seed + 12) * 0.17 * (0.3 + height);
  if (sizes > 3) height += heads(u * 11 + 2, v * 11, seed + 13) * 0.085 * (0.3 + height);
  const broad = noise(x * 0.24, 3, z * 0.24, seed + 9) * 0.5 + 0.5;
  return height * mix(0.45, 1, broad) * 1.35;
}

/** a belt of asteroids, seen from just above it; `below` is the horizon's distance */
export function rocksAt(x: number, below: number, seed: number): Colour {
  const down = Math.max(0.002, below * 1.35);
  const aside = (x - 1.5) * 1.35;
  const [from, to] = [(eye - highest) / down, eye / down];
  const isUnder = (t: number) => heightAt(aside * t, t, seed, t > 12 ? 2 : 3) >= eye - down * t;
  const steps = 44;
  let depth = to;
  for (let step = 0; step <= steps; step++) {
    if (!isUnder(mix(from, to, step / steps))) continue;
    let [near, far] = [mix(from, to, Math.max(0, step - 1) / steps), mix(from, to, step / steps)];
    for (let half = 0; half < 5; half++) {
      const middle = (near + far) / 2;
      if (isUnder(middle)) far = middle;
      else near = middle;
    }
    depth = far;
    break;
  }
  const [px, pz] = [aside * depth, depth];
  const sizes = depth > 26 ? 1 : depth > 14 ? 2 : depth > 7 ? 3 : 4;
  const here = heightAt(px, pz, seed, sizes);
  const step = 0.04 + depth * 0.005;
  const slopeX = (heightAt(px + step, pz, seed, sizes) - here) / step;
  const slopeZ = (heightAt(px, pz + step, seed, sizes) - here) / step;
  const facing = (-slopeX * sun[0] + sun[1] - slopeZ * sun[2]) / Math.hypot(slopeX, 1, slopeZ);
  let shade = 1;
  for (const reach of [0.25, 0.6, 1.1]) {
    const rock = heightAt(px + sun[0] * reach, pz + sun[2] * reach, seed, 2);
    shade *= 1 - 0.5 * smooth(-0.05, 0.4, rock - here - sun[1] * reach * 0.5);
  }
  const light = (clamp(facing * 0.85 + 0.3) ** 1.2 * shade + 0.05) * smooth(-0.1, 0.95, here);
  const side = mix(0.3, 1, smooth(0.2, 2.6, x));
  return blend(blend(dark, lit, clamp(light * side)), dark, 1 - Math.exp(-depth / 45));
}
