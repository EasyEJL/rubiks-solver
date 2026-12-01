'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { checkSolution, generateSet, stream } = require('../dev/bench.cjs');
const { combineAttempts, image } = require('../dev/container-bench.cjs');
const [freezeFile, drawFile, rawDir, oracleFile, out] = process.argv.slice(2);
const json = (file) => JSON.parse(fs.readFileSync(file));
const draw = json(drawFile),
  freeze = require('./freeze.cjs').verify(freezeFile,draw),
  n = 12;
const inputs = Array.from({ length: n }, (_, s) => generateSet(draw.seed, s));
const lines = fs
  .readFileSync(oracleFile, 'utf8')
  .trim()
  .split(/\r?\n/)
  .map(JSON.parse);
assert(
  lines.some(
    (l) => l.type === 'total' && l.cubes === 120 && l.metric === 'htm',
  ),
);
const exact = lines
  .filter((l) => l.type === 'solved')
  .sort((a, b) => a.index - b.index);
assert.equal(exact.length, 120);
const optimal = inputs.map((cases, set) => {
  const data = cases.map((c) => c.cube).join('\n') + '\n';
  assert.equal(
    createHash('sha256').update(data).digest('hex'),
    draw.inputHashes[set],
  );
  const rows = cases.map((c, i) => {
    const s = exact[set * 10 + i];
    assert.equal(s.index, set * 10 + i);
    assert(s.ok && s.metric === 'htm');
    const v = checkSolution(c.cube, c.par, Buffer.from(s.moves));
    assert(v.solved);
    assert.equal(v.length, s.length);
    return { optimal: s.length, par: c.par, moves: s.moves, points: v.points };
  });
  return {
    score: drawScore(rows),
    rows,
  };
});
function drawScore(rows) {
  return Math.round(rows.reduce((sum, row) => sum + row.points, 0) * 1000 / rows.length);
}
const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
function bootstrap(values) {
  const rnd = stream('forensic-paired-bootstrap-v1', 0, 0),
    runs = [];
  for (let i = 0; i < 25000; i++) {
    let sum = 0;
    for (let k = 0; k < values.length; k++)
      sum += values[rnd.int(0, values.length - 1)];
    runs.push(sum / values.length);
  }
  runs.sort((a, b) => a - b);
  return [Math.round(runs[625]), Math.round(runs[24374])];
}
const runs = Object.fromEntries(
  freeze.candidates.map((c) => [
    c.name,
    Array.from({ length: n }, (_, i) => {
      const r = json(path.join(rawDir, c.name + '-' + i + '.json'));
      assert.equal(r.snapshot.source, c.package);
      assert(Number.isSafeInteger(r.snapshot.sizeBytes) && r.snapshot.sizeBytes>=0 && r.snapshot.sizeBytes<=r.snapshot.bytes);
      assert.equal(r.summary.seed, draw.seed);
      assert.equal(r.image,image);
      assert(r.summary.official && r.summary.recordOutcomes);
      assert.equal(r.summary.repeat,2);
      assert.equal(r.results.length,1);
      const s = r.results[0];
      assert.equal(s.set, i);
      assert.equal(s.attempts.length,2);
      for (const a of s.attempts) {
        assert(Number.isSafeInteger(a.ms) && a.ms>=0);
        if(a.status!=='ok') {
          assert(['timeout','oom','exit','output-violation'].includes(a.status));
          if(a.status==='timeout') assert(a.ms>=60000);
          continue;
        }
        assert(a.ms<=60000 && /^[a-f0-9]{64}$/.test(a.digest));
        assert(/^[a-f0-9]{64}$/.test(a.outputDigest));
        assert.equal(a.rows.length,10);
        for (const [j,row] of a.rows.entries()) {
          assert.equal(row.id,inputs[i][j].id);
          assert.equal(row.par,inputs[i][j].par);
          assert.equal(typeof row.solved,'boolean');
          assert.equal(typeof row.valid,'boolean');
          if(row.valid) {
            assert(Number.isSafeInteger(row.length) && row.length>=0);
            const {word,id,par,...verdict}=row;
            assert.deepEqual(checkSolution(inputs[i][j].cube,par,Buffer.from(word)),verdict);
          } else assert.equal(row.length,null);
          if(row.solved) {
            assert(row.valid && row.length>=optimal[i].rows[j].optimal);
            const share=row.length===0?1:Math.min(1,row.par/row.length);
            assert.equal(row.points,200+800*share*share);
          } else assert.equal(row.points,0);
        }
        assert.equal(a.score,drawScore(a.rows));
      }
      assert.deepEqual(s,combineAttempts(i,s.attempts));
      if(s.deterministic) assert.deepEqual(s.attempts[0].rows,s.attempts[1].rows);
      return {
        set: i, status:s.status, officialScore:s.officialScore, score:s.score,
        passed:s.passed,answered:s.answered,deterministic:s.deterministic,
        times: s.times,
        lengths: s.rows.map((x) => x.solved ? x.length : null),
        words: s.rows.map(x=>x.word??null),
        digest: s.digest,
        bytes: r.snapshot.bytes, sizeBytes:r.snapshot.sizeBytes,
        attempts:s.attempts.map(({rows,...a})=>({...a,
          ...(rows?{answered:rows.filter(x=>x.valid).length,solved:rows.filter(x=>x.solved).length}:{})})),
      };
    }),
  ]),
);
const base = runs.signed;
const stats = Object.fromEntries(
  Object.entries(runs).map(([name, row]) => {
    const paired = row.map((v, i) => v.score - base[i].score);
    const times = row.flatMap((r) => r.times),
      lengths = row.flatMap((r) => r.lengths).filter(l=>l!==null);
    const scored=row.filter(r=>r.officialScore!==null);
    const answered=scored.reduce((n,r)=>n+r.answered,0);
    // Ranking first distinguishes passed, partially answered and unranked draws.
    // Numeric score comparisons separately assign zero to unranked draws.
    function rankCompare(a,b) {
      const tier=x=>x.officialScore===null?0:x.passed?2:1;
      return tier(a)-tier(b) || (a.officialScore??0)-(b.officialScore??0)
        || (a.officialScore===null?0:b.sizeBytes-a.sizeBytes);
    }
    const ranked=row.map((r,i)=>rankCompare(r,base[i]));
    let shorter = 0,
      same = 0,
      longer = 0,
      optimalCount = 0;
    row.forEach((r, i) =>
      r.lengths?.forEach((l, j) => {
        if(l===null) return;
        optimalCount += +(l === optimal[i].rows[j].optimal);
        if (base[i].lengths[j]==null) return;
        const d = l - base[i].lengths[j];
        if (d < 0) shorter++;
        else if (d > 0) longer++;
        else same++;
      }),
    );
    return [
      name,
      {
        meanScore: Math.round(mean(row.map((r) => r.score))),
        delta: Math.round(mean(paired)),
        pairedDrawBootstrap95: bootstrap(paired),
        drawWTL: [
          paired.filter((x) => x > 0).length,
          paired.filter((x) => !x).length,
          paired.filter((x) => x < 0).length,
        ],
        conditionalCubeWTL: [shorter, same, longer],
        rankTierScoreSizeWTL:[ranked.filter(x=>x>0).length,ranked.filter(x=>x===0).length,ranked.filter(x=>x<0).length],
        passedDraws:scored.filter(r=>r.passed).length,
        partialDraws:scored.filter(r=>!r.passed).map(r=>r.set),
        validCubes:answered,solvedCubes:lengths.length,
        conditionalAnsweredRate:scored.length?answered/(scored.length*10):null,
        conditionalSolvedRate:scored.length?lengths.length/(scored.length*10):null,
        optimalCount,
        meanMoves: lengths.length ? mean(lengths) : null,
        meanMs: times.length ? Math.round(mean(times)) : null,
        maxMs: times.length ? Math.max(...times) : null,
        failedDraws: row.flatMap((r) => (r.officialScore===null ? [r.set] : [])),
      },
    ];
  }),
);
fs.writeFileSync(
  out,
  JSON.stringify(
    {
      seed: draw.seed,
      primary: freeze.primary,
      studyScoring:'Unranked executions have no official score and receive zero for the numerical paired study. Partial draws retain their official score. Conditional rates use the cubes in scored draws. Ranking W/T/L also considers passed status and snapshot size; equal size and score ties do not model receipt time.',
      meanCeiling: Math.round(mean(optimal.map((r) => r.score))),
      stats,
      runs,
      optimal,
    },
    null,
    2,
  ) + '\n',
);
console.table(stats);
