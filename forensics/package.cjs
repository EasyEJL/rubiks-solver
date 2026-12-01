'use strict';

// Preserve the exact build bytes on Windows, independent of Git's autocrlf setting.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const [name, sourceDir] = process.argv.slice(2);
if (!/^[a-z0-9-]+$/.test(name || '') || !sourceDir)
  throw Error('Expected a name and a clean source worktree');
const git = (args, input) =>
  execFileSync('git', args, { cwd: root, input, encoding: 'utf8' }).trim();
const source = git(['-C', path.resolve(sourceDir), 'rev-parse', 'HEAD']);
const parent = path.join(root, '.work', 'forensic', 'packages');
fs.mkdirSync(parent, { recursive: true });
const dest = fs.mkdtempSync(path.join(parent, name + '-'));
execFileSync(
  process.execPath,
  [
    path.resolve(sourceDir, 'dev/build-entry.cjs'),
    dest,
    path.join(root, '.work/format/node_modules/esbuild'),
  ],
  { cwd: root, stdio: 'inherit' },
);
function tree(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true }).map((e) => {
    const file = path.join(dir, e.name);
    if (e.isDirectory()) return '040000 tree ' + tree(file) + '\t' + e.name;
    if (!e.isFile()) throw Error('Unexpected object ' + file);
    return (
      '100644 blob ' +
      git(['hash-object', '-w', '--stdin'], fs.readFileSync(file)) +
      '\t' +
      e.name
    );
  });
  return git(['mktree'], entries.join('\n') + '\n');
}
const sha = git([
  'commit-tree',
  tree(dest),
  '-p',
  source,
  '-m',
  'Package forensic ' + name + ' candidate',
]);
git([
  'update-ref',
  'refs/heads/candidate/forensic-' + name,
  sha,
  '0'.repeat(40),
]);
console.log(JSON.stringify({ name, source, package: sha, dest }));
