import { requirements, type PhelopmentIdentifier } from './engine/phelopments';
import { drawEmblem, isDrawnTechnology } from './technology.drawings';

const chart =
  '<svg class="chart" viewBox="0 0 366 128" preserveAspectRatio="xMidYMid slice" fill="none" ' +
  'stroke="currentColor" aria-hidden="true">' +
  [66, 92, 122, 156, 194].map((r) => `<circle cx="143" cy="52" r="${r}"/>`).join('') +
  '<path d="M0 52H366M143 0V128" stroke-dasharray="2 5"/></svg>';

/** the same picture is the same object, so that a tick leaves it alone */
const drawn = new Map<string, { __html: string }>();

interface PictureProps {
  type: string;
  level: number;
  /** whether the notch of the next level is marked */
  researching: boolean;
}

/** says nothing that the text beside it does not */
export function TechnologyPicture({ type, level, researching }: PictureProps) {
  if (!isDrawnTechnology(type)) return null;
  const key = [type, level, researching].join('|');
  if (!drawn.has(key)) {
    const { highestLevel } = requirements[type as PhelopmentIdentifier]!;
    const emblem = drawEmblem({ type, level, highestLevel, researching });
    drawn.set(key, { __html: chart + emblem });
  }
  return <span class="technology-picture" dangerouslySetInnerHTML={drawn.get(key)}></span>;
}
