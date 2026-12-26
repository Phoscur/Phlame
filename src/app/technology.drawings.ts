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

const motifs = {
  'tech-energy':
    orbit(-28) +
    orbit(28) +
    '<path class="shape" d="M52.5 22L32 52H44.5L41 75L64 43H51.5z"/>' +
    '<path class="edge" d="M52.5 22L32 52H44.5"/>',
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
