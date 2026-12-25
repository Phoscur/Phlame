import { execFileSync } from 'node:child_process';

export interface Commit {
  hash: string;
  title: string;
  name: string;
  email: string;
  /** the values of its Signed-off-by trailers */
  signers: string[];
}

const FIELD = '\x1f';
const RECORD = '\x1e';
const FORMAT =
  ['%h', '%s', '%an', '%ae', '%(trailers:key=Signed-off-by,valueonly,unfold)'].join('%x1f') +
  '%x1e';

/** GitHub's own bots sign with their name and another address than they author with */
const isBot = ({ email }: Commit) => email.endsWith('[bot]@users.noreply.github.com');

/** whether the author certified the DCO: the signature of somebody else is not theirs */
export function isSignedByAuthor(commit: Commit): boolean {
  return commit.signers.some((signer) => {
    const [, name, email] = /^(.*?)\s*<([^<>]+)>$/.exec(signer) ?? [];
    if (name !== commit.name) return false;
    return isBot(commit) || email.toLowerCase() === commit.email.toLowerCase();
  });
}

/** the commits a pull request adds; a merge commit only joins what was signed elsewhere */
export function commitsBetween(base: string, head: string, cwd?: string): Commit[] {
  const log = execFileSync(
    'git',
    ['log', '--no-merges', `--format=${FORMAT}`, '--end-of-options', `${base}..${head}`],
    { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
  );
  return log
    .split(RECORD)
    .map((record) => record.trimStart())
    .filter(Boolean)
    .map((record) => {
      const [hash, title, name, email, signers] = record.split(FIELD);
      return { hash, title, name, email, signers: signers.split('\n').filter(Boolean) };
    });
}

/** what to tell whoever opened the pull request; empty when every commit is signed */
export function complaint(commits: Commit[], base: string): string {
  const unsigned = commits.filter((commit) => !isSignedByAuthor(commit));
  if (unsigned.length === 0) return '';
  return [
    'These commits lack the sign-off of their author (CONTRIBUTING.md, "Commits & sign-off"):',
    ...unsigned.map(({ hash, title, name, email, signers }) =>
      [
        `  ${hash} ${title}`,
        `    needs: Signed-off-by: ${name} <${email}>`,
        `    has:   ${signers.join(', ') || 'none'}`,
      ].join('\n'),
    ),
    'If you may certify the DCO for them, sign and push again:',
    '  the last commit:  git commit --amend -s --no-edit',
    `  all of them:      git rebase --signoff ${base}`,
  ].join('\n');
}

if (import.meta.main) {
  const [base, head] = process.argv.slice(2);
  if (!base || !head) throw new Error('Usage: node tools/sign-off/sign-off.ts <base> <head>');
  const commits = commitsBetween(base, head);
  if (commits.length === 0) throw new Error(`No commits between ${base} and ${head}`);
  const unsigned = complaint(commits, base);
  console.log(unsigned || `All ${commits.length} commits are signed off by their authors.`);
  process.exitCode = unsigned ? 1 : 0;
}
