'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const bench = require('../../dev/bench.cjs');
const signed = require('../../benchmarks/20261130.json');

const base = process.argv[2] || '.work/forensic-final/confirmation-hour-v2';
const report = { seed: signed.seed, parent: signed.candidateCommit, sets: [], optimal: 0, length: 0 };
for (const reference of signed.sets) {
  const dir = path.join(base, String(reference.set));
  const original = bench.generateSet(signed.seed, reference.set);
  const checked = bench.readResults(path.join(dir, 'output'), original);
  const saved = JSON.parse(fs.readFileSync(path.join(dir, 'result.json')));
  assert.equal(checked.digest, saved.digest);
  assert.equal(checked.score, saved.score);
  const changed = [];
  for (let i = 0; i < checked.rows.length; i++) {
    const row = checked.rows[i], old = reference.details[i];
    assert.equal(row.id, old.id);
    assert.equal(row.par, old.par);
    assert(row.solved && row.length >= old.optimal && row.length <= old.candidate);
    if (row.length === old.optimal) report.optimal++;
    report.length += row.length;
    if (row.length < old.candidate) {
      changed.push({ index: 10 * reference.set + i, old: old.candidate, length: row.length, optimal: old.optimal });
    }
  }
  report.sets.push({ set: reference.set, old: reference.candidate, score: checked.score,
    gain: checked.score - reference.candidate, ms: saved.ms, digest: checked.digest, changed });
}
report.score = Math.round(report.sets.reduce((s, r) => s + r.score, 0) / report.sets.length);
report.gain = report.score - signed.score;
report.elapsedMs = report.sets.map(r => r.ms);
process.stdout.write(JSON.stringify(report, null, 2) + '\n');
