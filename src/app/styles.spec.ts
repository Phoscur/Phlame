// @vitest-environment node
import { readdir, readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { compile } from 'tailwindcss';
import { describe, expect, it } from 'vitest';

const app = path.resolve('src/app');
const typeUtility =
  /(?<![\w@-])(?:@?[a-z\d/]+:)*(?:text|font|leading|tracking|max-w)-[a-z\d]+(?![\w-])/g;

async function markup() {
  const files = await readdir(app, { recursive: true });
  const sources = files.filter((file) => file.endsWith('.tsx') && !file.includes('.spec.'));
  return Promise.all(sources.map((file) => readFile(path.join(app, file), 'utf8')));
}

const classesIn = (source: string) =>
  [...source.matchAll(/class(?:Name)?=(?:"([^"]*)"|\{`([^`]*)`\})/g)]
    .map(([, quoted, template]) => quoted ?? template)
    .join(' ');

async function compiledStyles() {
  const require = createRequire(import.meta.url);
  return compile(await readFile(path.join(app, 'styles.css'), 'utf8'), {
    base: app,
    loadStylesheet: async (id, base) => {
      const file = require.resolve(`${id}.css`);
      return { path: file, base, content: await readFile(file, 'utf8') };
    },
  });
}

const selectorOf = (utility: string) => `.${utility.replaceAll(/[:@/]/g, '\\$&')}`;

describe('styles.css', () => {
  it('gives every size, weight and font class in the markup an effect', async () => {
    const used = new Set(
      (await markup()).flatMap((source) => classesIn(source).match(typeUtility) ?? []),
    );
    expect(used).toContain('text-sm');
    expect(used).toContain('font-mono');

    const css = (await compiledStyles()).build([...used]);
    const idle = [...used].filter((utility) => !css.includes(`${selectorOf(utility)} `));
    expect(idle).toEqual([]);
  });

  it('defines every theme variable that another one reads', async () => {
    const css = await readFile(path.join(app, 'styles.css'), 'utf8');
    const read = new Set([...css.matchAll(/var\((--[\w-]+)\)/g)].map(([, name]) => name));
    const missing = [...read].filter((name) => !css.includes(`  ${name}:`));
    expect(missing).toEqual([]);
  });

  it('moves the scenes only by what the compositor does alone', async () => {
    const css = await readFile(path.join(app, 'styles.css'), 'utf8');
    const movements = [...css.matchAll(/@keyframes (phb-\w+) \{(.*?)\n\}/gs)];
    expect(movements.length).toBeGreaterThan(3);
    const costly = movements.flatMap(([, name, frames]) =>
      [...frames.matchAll(/^\s+([\w-]+):/gm)]
        .map(([, property]) => `${name}: ${property}`)
        .filter((use) => !/: (transform|opacity)$/.test(use)),
    );
    expect(costly).toEqual([]);
  });

  it('keeps the text readable whatever colour scheme the system prefers', async () => {
    const sources = await markup();
    expect(sources.flatMap((source) => classesIn(source).match(/dark:\S+/g) ?? [])).toEqual([]);
  });
});
