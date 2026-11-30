'use strict';

// Development-time bundling for the competition's size tie-break.
const fs = require('node:fs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const root = path.resolve(__dirname, '..');
const dest = path.resolve(process.argv[2] || '.work/release');
const esbuild = require(process.argv[3] ? path.resolve(process.argv[3]) : 'esbuild');
if (esbuild.version !== '0.25.10') throw Error('Use esbuild 0.25.10 for the release build');
if (dest === root) throw Error('Choose a separate release directory');
if (fs.existsSync(dest) && fs.readdirSync(dest).length) throw Error('Choose an empty release directory');
if (execFileSync('git',['status','--porcelain'],{cwd:root,encoding:'utf8'}).trim()) {
  throw Error('Commit the complete source before building a release');
}
const sha = execFileSync('git', ['rev-parse','HEAD'], {cwd:root, encoding:'utf8'}).trim();
fs.mkdirSync(path.join(dest,'.makefun'), {recursive:true});
esbuild.buildSync({
  absWorkingDir: root, entryPoints:['main.ts'], outfile:path.join(dest,'main.ts'),
  bundle:true, minify:true, platform:'node', target:'node22', format:'cjs', legalComments:'inline',
  banner:{js:'// SPDX-License-Identifier: GPL-3.0-only. See NOTICE, LICENSE, and README.md.'}
});
for (const name of ['LICENSE','NOTICE','.makefun/owner.json']) {
  fs.writeFileSync(path.join(dest,name),execFileSync('git',['show',sha+':'+name],{cwd:root}));
}
const source = 'https://github.com/EasyEJL/rubiks-solver/tree/' + sha;
fs.writeFileSync(path.join(dest,'README.md'),
  '# Rubik\'s Cube solver\n\nThis is the standalone Node 22 competition build. ' +
  'The complete corresponding source, independent verifier and release build command ' +
  'are available at the [source revision](' + source + ').\n');
