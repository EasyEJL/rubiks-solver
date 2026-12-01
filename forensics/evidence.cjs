'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  apply,
  solved,
  tokens,
  generateSet,
  checkSolution,
  readResults,
} = require('../dev/bench.cjs');
const baseline = require('../benchmarks/20261130.json');
const dir = path.resolve('.work/forensic');
const json = (name) => JSON.parse(fs.readFileSync(path.join(dir, name)));
const lines = (name) =>
  fs
    .readFileSync(path.join(dir, name), 'utf8')
    .trim()
    .split(/\r?\n/)
    .map(JSON.parse);
const verify = (cube, par, moves, n) => {
  const checked = checkSolution(cube, par, Buffer.from(moves));
  assert(checked.solved);
  assert.equal(checked.length, n);
};
const dev = baseline.sets.flatMap((s) => generateSet(baseline.seed, s.set));
const stages = baseline.sets.flatMap((s) => {
  const file = json('stages/' + s.set + '.json');
  const result = readResults(
    path.join(dir, 'run', String(s.set), 'output'),
    generateSet(baseline.seed, s.set),
  );
  assert.equal(result.digest, s.digest);
  return file;
});
const detail = baseline.sets.flatMap((s) => s.details);
const misses = detail.flatMap((r, index) =>
  r.candidate > r.optimal ? [index] : [],
);
function windows() {
  const entries = [];
  for (const index of misses) {
    const word = stages[index].moves;
    for (let n = 11; n < word.length; n++)
      for (let start = 0; start + n <= word.length; start++) {
        const portion = word.slice(start, start + n);
        const cube = apply(
          solved,
          portion.map((m) => tokens.indexOf(m)),
        );
        entries.push({ index, start, n, word: portion, cube });
      }
  }
  return entries;
}
if (process.argv[2] === 'inputs') {
  for (const [name, row] of [
    ['controls', dev],
    ['misses', misses.map((i) => dev[i])],
    ['windows', windows()],
  ]) {
    fs.writeFileSync(
      path.join(dir, name + '.txt'),
      row.map((x) => x.cube).join('\n') + '\n',
    );
  }
  return;
}
const counts = lines('controls.jsonl')
  .filter((x) => x.type === 'solutions')
  .sort((a, b) => a.index - b.index);
assert.equal(counts.length, 120);
for (const [i, c] of counts.entries()) {
  assert.equal(c.index, i);
  assert(c.ok && !c.truncated && c.stopped === null && c.metric === 'htm');
  assert.equal(c.complete_length, c.optimal);
  assert.equal(c.count, c.solutions.length);
  assert.equal(c.optimal, detail[i].optimal);
  c.solutions.forEach((s) =>
    verify(dev[i].cube, dev[i].par, s.moves, c.optimal),
  );
}
if(process.argv[2]==='witnesses') {
  const data=misses.map(index=>({index,set:Math.floor(index/10),i:index%10,id:dev[index].id,
    cube:dev[index].cube,par:dev[index].par,old:detail[index].candidate,optimal:counts[index].optimal,
    words:counts[index].solutions.map(s=>s.moves.split(' '))}));
  fs.writeFileSync(path.join(dir,'all-optimal.json'),JSON.stringify(data)+'\n');
  return;
}
const subset = windows(),
  raw = lines('windows.jsonl')
    .filter((x) => x.type === 'solved')
    .sort((a, b) => a.index - b.index);
assert.equal(subset.length, raw.length);
const repairs = [];
for (const [i, row] of raw.entries()) {
  const w = subset[i];
  assert.equal(row.index, i);
  assert(row.ok && row.metric === 'htm');
  verify(w.cube, 0, row.moves, row.length);
  if (row.length < w.n)
    repairs.push({
      cube: w.index,
      start: w.start,
      length: w.n,
      shortest: row.length,
    });
}
const anchors = json('oracle-32-7000-17-10-0.json'),
  deep = json('oracle-32-90000-17-10-0.json');
function multiplicity(which) {
  const values = counts
    .filter((x, i) => misses.includes(i) === which)
    .map((x) => x.count)
    .sort((a, b) => a - b);
  const n = values.length;
  return {
    n,
    one: values.filter((x) => x === 1).length,
    min: values[0],
    median: (values[(n - 1) >> 1] + values[n >> 1]) / 2,
    max: values.at(-1),
  };
}
const rows = misses.map((index) => {
  const c = dev[index],
    r = stages[index],
    h = counts[index];
  const one = anchors.find((x) => x.index === index),
    two = deep.find((x) => x.index === index);
  return {
    index,
    draw: Math.floor(index / 10),
    id: c.id,
    signed: detail[index].candidate,
    optimal: h.optimal,
    submittedMoves: r.moves.join(' '),
    optimalWitnesses: h.solutions.map((s) => s.moves),
    stages: r.stages.map(({ before, after, ...stage }) => ({
      ...stage,
      before: before?.length ?? null,
      after: after.length,
    })),
    endpointCounterfactual: {
      ranks: two.correct,
      at7000: one.len,
      at90000: two.len,
    },
    shorterWindows: repairs.filter((w) => w.cube === index),
  };
});
const report = {
  seed: baseline.seed,
  matchedSignedOutputDigests: baseline.sets.map((x) => x.digest),
  misses: multiplicity(true),
  alreadyOptimal: multiplicity(false),
  properWindowsChecked: raw.length,
  repairableWindows: repairs,
  rows,
};
fs.writeFileSync(
  path.resolve('benchmarks/forensic-trace.json'),
  JSON.stringify(report, null, 2) + '\n',
);
console.log(report.misses, report.alreadyOptimal, repairs);
