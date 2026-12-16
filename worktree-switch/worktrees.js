const execFile = require('node:util').promisify(require('node:child_process').execFile);

const git = async (cwd, ...args) => (await execFile('git', args, { cwd })).stdout;

const records = (out, separator) => out.split(separator).filter(Boolean);

const parseWorktrees = (porcelain) =>
  records(porcelain, '\0\0')
    .map((record) =>
      Object.fromEntries(
        record.split('\0').map((line) => {
          const [key, ...rest] = line.split(' ');
          return [key, rest.length ? rest.join(' ') : true];
        }),
      ),
    )
    // An orphan worktree's all-zero HEAD would make git log fail for every worktree.
    .filter((w) => !w.bare && !w.prunable && !/^0+$/.test(w.HEAD));

async function commitsByHash(cwd, hashes) {
  const log = await git(cwd, 'log', '--no-walk', '-z', '--format=%H%x1f%an%x1f%h%x1f%s%x1f%ct', ...hashes);
  return new Map(
    records(log, '\0').map((record) => {
      const [hash, author, short, subject, time] = record.split('\x1f');
      return [hash, { author, short, subject, time: Number(time) }];
    }),
  );
}

async function otherWorktrees(cwd) {
  const [list, top] = await Promise.all([
    git(cwd, 'worktree', 'list', '--porcelain', '-z'),
    // A bare repo has no work tree, so this fails there while worktree list succeeds.
    git(cwd, 'rev-parse', '--show-toplevel').catch(() => ''),
  ]);
  const worktrees = parseWorktrees(list).filter((w) => w.worktree !== top.trim());
  if (!worktrees.length) return [];
  const commits = await commitsByHash(cwd, worktrees.map((w) => w.HEAD));
  return worktrees.map((w) => ({
    path: w.worktree,
    branch: w.branch?.replace('refs/heads/', ''),
    commit: commits.get(w.HEAD),
  }));
}

module.exports = { otherWorktrees };
