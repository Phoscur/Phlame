// @vitest-environment node
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { BRANCH, markdown, publish, repositoryOf } from './pictures';

describe('the pictures of a pull request', () => {
  let root: string;
  let checkout: string;
  let origin: string;
  const git = (cwd: string, ...args: string[]) =>
    execFileSync('git', args, { cwd, encoding: 'utf8', stdio: 'pipe' }).trim();
  const held = () =>
    git(origin, 'ls-tree', '-r', '--name-only', BRANCH).split('\n').filter(Boolean);

  beforeAll(() => {
    root = mkdtempSync(join(tmpdir(), 'phlame-pictures-spec-'));
    [origin, checkout] = [join(root, 'origin.git'), join(root, 'checkout')];
    git(root, 'init', '-q', '--bare', origin);
    git(root, 'init', '-q', '-b', 'main', checkout);
    git(checkout, 'config', 'user.name', 'Ada');
    git(checkout, 'config', 'user.email', 'ada@example.org');
    git(checkout, 'remote', 'add', 'origin', origin);
    writeFileSync(join(checkout, 'Fusion Plant-390.png'), 'first');
    writeFileSync(join(checkout, 'home.png'), 'second');
    writeFileSync(join(checkout, 'staged.txt'), 'not mine');
    git(checkout, 'add', 'staged.txt');
  });
  afterAll(() => rmSync(root, { recursive: true, force: true }));

  it('gather on their branch, each at the commit that brought it', () => {
    const before = git(checkout, 'status', '--porcelain');
    const first = publish('Fusion plant', ['Fusion Plant-390.png'], checkout);
    expect(first.paths).toEqual(['fusion-plant/fusion-plant-390.png']);

    writeFileSync(join(checkout, 'Fusion Plant-390.png'), 'changed');
    const second = publish('Fusion plant', ['Fusion Plant-390.png', 'home.png'], checkout);
    expect(held()).toEqual(['fusion-plant/fusion-plant-390.png', 'fusion-plant/home.png']);
    expect(git(origin, 'show', `${first.commit}:${first.paths[0]}`)).toBe('first');
    expect(git(origin, 'show', `${second.commit}:${first.paths[0]}`)).toBe('changed');
    expect(git(checkout, 'status', '--porcelain')).toBe(before);
  });

  it('are PNG files, or nothing is published', () => {
    expect(() => publish('Notes', ['home.png', 'staged.txt'], checkout)).toThrow('staged.txt');
    expect(held().join()).not.toContain('notes');
  });

  it('come back as Markdown', () => {
    expect(
      markdown('Ada/game', { commit: 'abc', paths: ['a/fusion-plant.png'] }, [
        'shots/Fusion Plant.png',
      ]),
    ).toBe('![Fusion Plant](https://raw.githubusercontent.com/Ada/game/abc/a/fusion-plant.png)');
  });

  it.each([
    'git@github.com:Ada/game.git',
    'https://github.com/Ada/game',
    'https://github.com/Ada/game.git',
  ])('belong to the repository at %s', (remote) => expect(repositoryOf(remote)).toBe('Ada/game'));
});
