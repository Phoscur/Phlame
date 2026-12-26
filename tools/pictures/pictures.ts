import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';

/** holds only pictures and shares no history with the code, so nobody fetches them with it */
export const BRANCH = 'pictures';

const slugOf = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

const titleOf = (file: string) => basename(file, '.png');

export function repositoryOf(remote: string): string {
  const [, repository] = /github\.com[:/](.+?)(?:\.git)?\/?$/.exec(remote) ?? [];
  if (!repository) throw new Error(`Not a repository on GitHub: ${remote}`);
  return repository;
}

/**
 * Puts pictures on their branch at the remote, beside the ones that are there, and touches neither
 * the working tree nor its index.
 * @returns the paths of the pictures at the commit that holds them
 */
export function publish(topic: string, files: string[], cwd = process.cwd()) {
  const strangers = files.filter((file) => !file.endsWith('.png'));
  if (strangers.length > 0) throw new Error(`Not a PNG: ${strangers.join(', ')}`);
  const workspace = mkdtempSync(join(tmpdir(), 'phlame-pictures-'));
  const git = (...args: string[]) =>
    execFileSync('git', args, {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, GIT_INDEX_FILE: join(workspace, 'index') },
    }).trim();
  try {
    const [parent] = git('ls-remote', 'origin', `refs/heads/${BRANCH}`).split(/\s/);
    if (parent) {
      git('fetch', '--quiet', '--no-tags', 'origin', parent);
      git('read-tree', parent);
    }
    const paths = files.map((file) => `${slugOf(topic)}/${slugOf(titleOf(file))}.png`);
    files.forEach((file, i) => {
      const blob = git('hash-object', '-w', '--no-filters', resolve(cwd, file));
      git('update-index', '--add', '--cacheinfo', `100644,${blob},${paths[i]}`);
    });
    const message = `Add the pictures of ${topic}`;
    const commit = git(
      'commit-tree',
      git('write-tree'),
      ...(parent ? ['-p', parent] : []),
      '-m',
      message,
    );
    git('push', '--quiet', 'origin', `${commit}:refs/heads/${BRANCH}`);
    return { commit, paths };
  } finally {
    rmSync(workspace, { recursive: true, force: true });
  }
}

/** what goes into the body of a pull request; the commit keeps a later picture from replacing it */
export const markdown = (
  repository: string,
  { commit, paths }: ReturnType<typeof publish>,
  files: string[],
) =>
  paths
    .map((path, i) => {
      const address = `https://raw.githubusercontent.com/${repository}/${commit}/${path}`;
      return `![${titleOf(files[i])}](${address})`;
    })
    .join('\n');

if (import.meta.main) {
  const [topic, ...files] = process.argv.slice(2);
  if (!topic || files.length === 0) {
    throw new Error('Usage: npm run pictures -- <topic> <picture.png>...');
  }
  const remote = execFileSync('git', ['remote', 'get-url', 'origin'], { encoding: 'utf8' }).trim();
  console.log(markdown(repositoryOf(remote), publish(topic, files), files));
}
