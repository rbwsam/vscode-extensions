const vscode = require('vscode');
const { otherWorktrees } = require('./worktrees');

const units = [['year', 31536000], ['month', 2592000], ['week', 604800], ['day', 86400], ['hour', 3600], ['minute', 60]];

function fromNow(unixSeconds) {
  const delta = unixSeconds - Date.now() / 1000;
  const [unit, size] = units.find(([, s]) => Math.abs(delta) >= s) ?? ['second', 1];
  return new Intl.RelativeTimeFormat(vscode.env.language).format(Math.trunc(delta / size), unit);
}

const toItem = ({ path, branch, commit }) => ({
  label: branch ? `$(git-branch) ${branch}` : `$(git-commit) ${commit.short}`,
  description: fromNow(commit.time),
  detail: [commit.author, commit.short, commit.subject].join(' • '),
  path,
});

async function switchWorktree() {
  const folder = vscode.workspace.workspaceFolders?.[0];
  if (!folder) return vscode.window.showErrorMessage('Open a folder inside a git repository first.');

  const worktrees = await otherWorktrees(folder.uri.fsPath);
  if (!worktrees.length) return vscode.window.showInformationMessage('No other worktrees.');

  const pick = await vscode.window.showQuickPick(worktrees.map(toItem), { placeHolder: 'Switch to worktree' });
  if (pick) {
    await vscode.commands.executeCommand('vscode.openFolder', vscode.Uri.file(pick.path), {
      forceReuseWindow: true,
      noRecentEntry: true,
    });
  }
}

exports.activate = (context) =>
  context.subscriptions.push(vscode.commands.registerCommand('worktreeSwitch.switch', switchWorktree));
