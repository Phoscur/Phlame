const CENTRE = 48;

const point = (radius: number, degrees: number) => {
  const angle = ((degrees - 90) * Math.PI) / 180;
  const at = (offset: number) => Math.round((CENTRE + radius * offset) * 10) / 10;
  return `${at(Math.cos(angle))} ${at(Math.sin(angle))}`;
};

const disc = (kind: string, x: number, y: number, r: number) =>
  `<circle class="${kind}" cx="${x}" cy="${y}" r="${r}"/>`;

/** one notch of the ring for each level, lit as far as it is researched */
function levelRing(level: number, highestLevel: number, researching: boolean) {
  const share = 360 / highestLevel;
  const gap = Math.min(6, share * 0.3);
  return Array.from({ length: highestLevel }, (_, i) => {
    const isNext = researching && i === level;
    const kind = i < level ? 'lit' : isNext ? 'next' : 'unlit';
    const from = point(41, i * share + gap / 2);
    const to = point(41, (i + 1) * share - gap / 2);
    return `<path class="notch ${kind}" d="M${from}A41 41 0 0 1 ${to}"/>`;
  }).join('');
}

const orbit = (degrees: number) =>
  `<g transform="rotate(${degrees} ${CENTRE} ${CENTRE})">` +
  `<ellipse class="orbit" cx="${CENTRE}" cy="${CENTRE}" rx="28" ry="10.5"/>` +
  `${disc('bead', CENTRE + 28, CENTRE, 2.8)}</g>`;

const turned = (degrees: number, part: string) =>
  `<g transform="rotate(${degrees} ${CENTRE} ${CENTRE})">${part}</g>`;

const around = (count: number, part: string) =>
  Array.from({ length: count }, (_, i) => turned((i * 360) / count, part)).join('');

const motifs = {
  'tech-energy':
    orbit(-28) +
    orbit(28) +
    '<path class="shape" d="M52.5 22L32 52H44.5L41 75L64 43H51.5z"/>' +
    '<path class="edge" d="M52.5 22L32 52H44.5"/>',
  'tech-computer':
    '<path class="orbit" d="M41 35V25M48 35V22M55 35V25M41 61V71M48 61V74M55 61V71' +
    'M35 41H25M35 48H22M35 55H25M61 41H71M61 48H74M61 55H71"/>' +
    disc('bead', 48, 22, 2.4) +
    disc('bead', 74, 48, 2.4) +
    disc('bead', 48, 74, 2.4) +
    disc('bead', 22, 48, 2.4) +
    '<path class="shape" d="M35 38a3 3 0 0 1 3-3H58a3 3 0 0 1 3 3V58a3 3 0 0 1-3 3H38a3 3 0 0 1-3-3z"/>' +
    '<path class="edge" d="M42 42H54V54H42zM42 48H48V54"/>',
  'tech-laser': turned(
    -32,
    '<path class="orbit" d="M66 41V37M66 55V59M71 44L74 41M71 52L74 55M54 39V57"/>' +
      '<path class="shape" d="M20 41H42V44H48V52H42V55H20z"/>' +
      '<path class="edge" d="M48 48H70M27 41V55M34 41V55"/>' +
      disc('bead', 70, 48, 3),
  ),
  'tech-ion':
    '<path class="orbit" d="M66.5 34A23 23 0 1 0 66.5 62"/>' +
    disc('bead', 29.5, 34.3, 2.8) +
    disc('bead', 41, 69.9, 2.8) +
    '<path class="orbit" d="M61 48H70"/>' +
    disc('bead', 74, 48, 3.2) +
    disc('shape', 48, 48, 11) +
    '<path class="edge" d="M48 42.5V53.5M42.5 48H53.5"/>',
  'tech-shielding':
    '<path class="orbit" d="M23 33A29 29 0 0 0 23 63M73 33A29 29 0 0 1 73 63"/>' +
    '<path class="shape" d="M48 22L66 29V47C66 59 58 68 48 74C38 68 30 59 30 47V29z"/>' +
    '<path class="edge" d="M48 30L59 34.5V47C59 55 54.5 61 48 65.5"/>' +
    disc('bead', 19.5, 48, 2.6) +
    disc('bead', 76.5, 48, 2.6),
  'tech-plasma':
    around(6, '<path class="orbit" d="M48 34C43 30 54 27 48 21"/>') +
    '<ellipse class="orbit" cx="48" cy="48" rx="21" ry="21" stroke-dasharray="9 13"/>' +
    disc('shape', 48, 48, 12) +
    '<path class="edge" d="M41 49C44 42 48 54 55 47"/>' +
    around(3, disc('bead', 48, 73, 2.2)),
  'tech-hyperspace':
    [28, 20, 13]
      .map(
        (r, i) => `<ellipse class="orbit" cx="${48 - i * 4}" cy="48" rx="${r * 0.55}" ry="${r}"/>`,
      )
      .join('') +
    '<path class="orbit" d="M22 34H30M19 48H27M22 62H30"/>' +
    '<path class="shape" d="M76 48L50 38L55 48L50 58z"/>' +
    '<path class="edge" d="M55 48H68"/>' +
    disc('bead', 36, 48, 2.6),
  'tech-astrophysics':
    disc('shape', 48, 48, 14) +
    '<ellipse class="orbit" cx="48" cy="48" rx="28" ry="8" transform="rotate(-24 48 48)"/>' +
    '<path class="edge" d="M35.2 53.7A14 14 0 0 1 60.8 42.3"/>' +
    disc('bead', 28, 27, 2.4) +
    disc('bead', 70, 66, 2.8) +
    disc('bead', 62, 23, 1.8) +
    disc('bead', 32, 71, 1.8),
  'tech-network':
    '<path class="orbit" d="M48 48L28 34M48 48L69 32M48 48L66 66M48 48L31 67M28 34Q48 16 69 32M31 67Q48 80 66 66"/>' +
    disc('shape', 28, 34, 5.5) +
    disc('shape', 69, 32, 4.5) +
    disc('shape', 66, 66, 6) +
    disc('shape', 31, 67, 4.5) +
    disc('bead', 38, 41, 2.2) +
    disc('bead', 57, 57, 2.2) +
    disc('shape', 48, 48, 8.5) +
    '<path class="edge" d="M45.5 43.5V47L43 52H53L50.5 47V43.5"/>',
};

export type DrawnTechnology = keyof typeof motifs;

interface Emblem {
  type: DrawnTechnology;
  level: number;
  highestLevel: number;
  researching?: boolean;
}

/** a technology is a round emblem, where a building is a place */
export const drawEmblem = ({ type, level, highestLevel, researching = false }: Emblem) =>
  `<svg class="emblem" data-type="${type}" viewBox="0 0 96 96" aria-hidden="true">` +
  disc('plate', CENTRE, CENTRE, 46) +
  levelRing(level, highestLevel, researching) +
  disc('well', CENTRE, CENTRE, 35) +
  motifs[type] +
  '</svg>';

export const isDrawnTechnology = (type: string): type is DrawnTechnology => type in motifs;
