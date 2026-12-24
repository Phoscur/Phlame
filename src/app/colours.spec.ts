// @vitest-environment node
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { colourTokens, contrast } from './colours';

const app = path.resolve('src/app');

/** This list may only shrink. Write it as `file: class`. */
const stillRaw: string[] = [];

const palettes =
  'black|white|slate|gray|grey|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|' +
  'teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose';
const rawClass = new RegExp(
  `(?<![\\w-])[a-z][a-z-]*-(?:(?:${palettes})(?:-\\d{2,3})?|\\[(?:#|rgb|hsl|oklch)[^\\]]*\\])(?:/\\d+)?(?![\\w-])`,
  'g',
);
const rawColour = /#(?:[\da-f]{8}|[\da-f]{6}|[\da-f]{3,4})\b|\b(?:rgb|hsl|oklch)a?\(/gi;

const rawColoursIn = (source: string) => [
  ...(source.match(rawClass) ?? []),
  ...(source.match(rawColour) ?? []),
];

async function markup() {
  const files = await readdir(app, { recursive: true });
  const sources = files.filter((file) => /\.(tsx|html)$/.test(file) && !file.includes('.spec.'));
  return Promise.all(
    sources.map(async (file) => ({
      file: file.replaceAll('\\', '/'),
      source: await readFile(path.join(app, file), 'utf8'),
    })),
  );
}

const styles = () => readFile(path.join(app, 'styles.css'), 'utf8');

/** The rows of the guide's tables, cut into cells; a token stands in backticks. */
async function guideRows() {
  const guide = await readFile(path.resolve('docs/design-guide.md'), 'utf8');
  return guide
    .split('\n')
    .filter((line) => line.startsWith('|'))
    .map((line) => line.split('|').slice(1, -1));
}
const named = (cell: string) => [...cell.matchAll(/`([\w-]+)`/g)].map(([, name]) => name);

async function allowedPairs() {
  const rows = (await guideRows()).filter((cells) => /^\s*\d(\.\d)?:1\s*$/.test(cells[2] ?? ''));
  return rows.flatMap(([fronts, grounds, ratio]) =>
    named(fronts).flatMap((front) =>
      named(grounds).map((ground) => ({ front, ground, least: parseFloat(ratio) })),
    ),
  );
}

describe('the colours', () => {
  it('computes the contrast as WCAG defines it', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21);
    expect(contrast('#767676', '#ffffff')).toBeCloseTo(4.54, 2);
  });

  it('keeps every pair the guide allows readable by night and by day', async () => {
    const tokens = new Map(colourTokens(await styles()).map((token) => [token.name, token]));
    const pairs = await allowedPairs();
    expect(pairs.length).toBeGreaterThan(20);

    const weak = pairs.flatMap(({ front, ground, least }) =>
      (['night', 'day'] as const).flatMap((mode) => {
        const [above, below] = [tokens.get(front), tokens.get(ground)];
        if (!above || !below) return [`${front} on ${ground}: no such token`];
        const ratio = contrast(above[mode], below[mode]);
        return ratio < least ? [`${front} on ${ground}, ${mode}: ${ratio.toFixed(2)}`] : [];
      }),
    );
    expect(weak).toEqual([]);
  });

  it('keeps the text of a card and of a slot in the queue readable over the brightest picture', async () => {
    const css = await styles();
    const calm = Number(/--calm: (\d+)%/.exec(css)![1]) / 100;
    const night = new Map(colourTokens(css).map(({ name, night }) => [name, night]));
    const overWhite = [1, 3, 5].map((start) => {
      const channel = parseInt(night.get('panel')!.slice(start, start + 2), 16);
      return Math.ceil(channel * calm + 255 * (1 - calm));
    });
    const ground = `#${overWhite.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`;
    for (const front of ['ink', 'muted', 'action', 'short', 'metallic', 'crystalline', 'liquid'])
      expect(contrast(night.get(front)!, ground), front).toBeGreaterThanOrEqual(4.5);
    expect(contrast(night.get('edge')!, ground), 'edge').toBeGreaterThanOrEqual(3);
  });

  it('gives every token a role in the guide, and every role a token', async () => {
    const roles = (await guideRows())
      .filter((cells) => cells.length === 2 && cells[0].trim().startsWith('`'))
      .flatMap(([token]) => named(token));
    const tokens = colourTokens(await styles()).map(({ name }) => name);
    expect(roles.sort()).toEqual(tokens.sort());
  });

  it('gives every colour a night and a day value', async () => {
    const declared = [...(await styles()).matchAll(/--color-([\w-]+):/g)].map(([, name]) => name);
    expect(declared).toEqual(colourTokens(await styles()).map(({ name }) => name));
  });
});

describe('the markup', () => {
  it('finds a raw palette class and a raw colour, and leaves a token alone', () => {
    const planted =
      'class="hover:bg-blue-800/90 text-gray-300 bg-black/50 text-ink" fill="#450a0a"';
    expect(rawColoursIn(planted)).toEqual([
      'bg-blue-800/90',
      'text-gray-300',
      'bg-black/50',
      '#450a0a',
    ]);
    expect(rawColoursIn('ring-[#fff] text-white')).toEqual(['ring-[#fff]', 'text-white', '#fff']);
  });

  it('takes its colours from the tokens, except for what is still on the list', async () => {
    const found = (await markup()).flatMap(({ file, source }) =>
      rawColoursIn(source).map((raw) => `${file}: ${raw}`),
    );
    expect([...new Set(found)].sort()).toEqual([...stillRaw].sort());
  });

  it('asks only for colours that exist', async () => {
    const tokens = new Set(colourTokens(await styles()).map(({ name }) => name));
    const coloured = /(?<![\w-])(?:bg|fill|ring|border)-([a-z][a-z-]*)(?:\/\d+)?(?![\w-])/g;
    const notAColour = [
      't',
      'r',
      'b',
      'l',
      'x',
      'y',
      'inset',
      'cover',
      'center',
      'dashed',
      'collapse',
      'none',
      'current',
    ];
    const asked = (await markup()).flatMap(({ file, source }) =>
      [...source.matchAll(/class(?:Name)?=(?:"([^"]*)"|\{`([^`]*)`\})/g)]
        .flatMap(([, quoted, template]) => [...(quoted ?? template).matchAll(coloured)])
        .map(([, name]) => ({ file, name })),
    );
    expect(asked.length).toBeGreaterThan(20);
    const unknown = asked.filter(({ name }) => !tokens.has(name) && !notAColour.includes(name));
    expect(unknown).toEqual([]);
  });
});
