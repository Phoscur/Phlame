// @vitest-environment node
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { type Commit, commitsBetween, complaint, isSignedByAuthor } from './sign-off';

const commit = (signers: string[], author: Partial<Commit> = {}): Commit => ({
  hash: 'abc1234',
  title: 'Add a mine',
  name: 'Ada',
  email: 'ada@example.org',
  signers,
  ...author,
});

describe('a sign-off', () => {
  it('counts when it names the author', () => {
    expect(isSignedByAuthor(commit(['Ada <ada@example.org>']))).toBe(true);
    expect(isSignedByAuthor(commit(['Bob <bob@example.org>', 'Ada <Ada@Example.org>']))).toBe(true);
  });

  it.each([
    ['there is none', []],
    ['somebody else signed', ['Bob <bob@example.org>']],
    ['the address is another', ['Ada <ada@elsewhere.org>']],
    ['the name is another', ['Bob <ada@example.org>']],
    ['it holds no address', ['Ada']],
  ])('does not count when %s', (_, signers) => {
    expect(isSignedByAuthor(commit(signers))).toBe(false);
  });

  it('of a GitHub bot may carry another address, but has to be there', () => {
    const bot = {
      name: 'dependabot[bot]',
      email: '49699333+dependabot[bot]@users.noreply.github.com',
    };
    expect(isSignedByAuthor(commit(['dependabot[bot] <support@github.com>'], bot))).toBe(true);
    expect(isSignedByAuthor(commit([], bot))).toBe(false);
  });
});

describe('the commits of a pull request', () => {
  let repo: string;
  const git = (...args: string[]) =>
    execFileSync('git', ['-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...args], {
      cwd: repo,
      encoding: 'utf8',
      stdio: 'pipe',
      env: {
        ...process.env,
        GIT_AUTHOR_NAME: 'Ada',
        GIT_AUTHOR_EMAIL: 'ada@example.org',
        GIT_COMMITTER_NAME: 'Ada',
        GIT_COMMITTER_EMAIL: 'ada@example.org',
      },
    }).trim();
  const add = (title: string, ...more: string[]) =>
    git('commit', '--allow-empty', '-m', title, ...more);

  beforeAll(() => {
    repo = mkdtempSync(join(tmpdir(), 'phlame-sign-off-'));
    git('init', '-q', '-b', 'main');
    add('Unsigned, but already on main');
    git('checkout', '-q', '-b', 'feature');
    add('Signed', '-s');
    add(
      'Signed above a co-author',
      '-m',
      'Signed-off-by: Ada <ada@example.org>\nCo-Authored-By: Bob <bob@example.org>',
    );
  });
  afterAll(() => rmSync(repo, { recursive: true, force: true }));

  it('pass when each is signed, whatever main holds', () => {
    const commits = commitsBetween('main', 'feature', repo);
    expect(commits.map(({ title }) => title)).toEqual(['Signed above a co-author', 'Signed']);
    expect(complaint(commits, 'main')).toBe('');
  });

  it('are named one by one when a signature is missing, with the way to repair it', () => {
    git('checkout', '-q', '-b', 'unsigned', 'feature');
    add('Forgotten');
    add(
      'Only talks about it',
      '-m',
      'Signed-off-by: Ada <ada@example.org> is what it needs.\n\nLater.',
    );
    const text = complaint(commitsBetween('main', 'unsigned', repo), 'main');
    expect(text).toContain('Forgotten');
    expect(text).toContain('Only talks about it');
    expect(text).toContain('needs: Signed-off-by: Ada <ada@example.org>');
    expect(text).toContain('git rebase --signoff main');
    expect(text).not.toContain('Signed above a co-author');
  });

  it('do not include the merge commit that joins two branches', () => {
    git('checkout', '-q', '-b', 'joined', 'feature');
    git('checkout', '-q', '-b', 'other', 'main');
    add('Signed elsewhere', '-s');
    git('checkout', '-q', 'joined');
    git('merge', '-q', '--no-ff', '-m', 'Merge other', 'other');
    const commits = commitsBetween('main', 'joined', repo);
    expect(commits.map(({ title }) => title)).not.toContain('Merge other');
    expect(complaint(commits, 'main')).toBe('');
  });
});
