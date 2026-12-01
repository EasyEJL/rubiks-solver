'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { randomBytes, createHash } = require('node:crypto');
const { generateSet } = require('../dev/bench.cjs');
const root = path.resolve(__dirname, '..');
const sha = (x) => createHash('sha256').update(x).digest('hex');
const freeze = 'benchmarks/forensic-freeze.json';
const committed = execFileSync('git', ['show', 'HEAD:' + freeze], {
  cwd: root,
});
assert.deepEqual(fs.readFileSync(path.join(root, freeze)), committed);
require('./freeze.cjs').validate(JSON.parse(committed));
const file = path.join(root, 'benchmarks', 'forensic-draw.json');
if (fs.existsSync(file)) throw Error('A held-out draw already exists');
const seed = randomBytes(32).toString('hex');
const draws = Array.from({ length: 12 }, (_, set) =>
  generateSet(seed, set).map((c) => c.cube),
);
const development = new Set(Array.from({length:12},(_,set)=>
  generateSet('confirmation-hour-v2',set).map(c=>c.cube)).flat());
const record = {
  seed,
  distinctCubes:new Set(draws.flat()).size,
  positionsRepeatedFromDevelopment:draws.flat().filter(c=>development.has(c)).length,
  freezeCommit: execFileSync('git', ['rev-parse', 'HEAD'], {
    cwd: root,
    encoding: 'utf8',
  }).trim(),
  freezeSha256: sha(committed),
  inputHashes: draws.map((cubes) => sha(cubes.join('\n') + '\n')),
};
fs.writeFileSync(file, JSON.stringify(record, null, 2) + '\n', { flag: 'wx' });
fs.writeFileSync(
  path.join(root, '.work', 'forensic', 'heldout.txt'),
  draws.flat().join('\n') + '\n',
);
console.log(JSON.stringify(record));
