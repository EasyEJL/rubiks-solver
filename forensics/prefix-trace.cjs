'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {tokens, checkSolution} = require('../dev/bench.cjs');
const {makeCandidateRefiner} = require('../research2/policy-final.cjs');
const solver = require('../solver.cjs');
const names = tokens;
const inv = m => 3 * Math.floor(m / 3) + 2 - m % 3;
const reverse = word => word.slice().reverse().map(inv);
const codeOf = word => word.reduce((n,m) => 18 * n + m, 0);
const fromCode = n => [Math.floor(n / 324), Math.floor(n / 18) % 18, n % 18];

// A legal next letter can pass earlier unconsumed letters precisely when each
// is on the opposite face. This includes a swap across the prefix boundary.
function commutedPrefixes(word, depth = 3) {
  const result = new Map();
  function visit(rest, prefix) {
    if (prefix.length === depth) {
      result.set(codeOf(prefix), prefix);
      return;
    }
    for (let j = 0; j < rest.length; j++) {
      const face = Math.floor(rest[j] / 3);
      const last = prefix.length ? Math.floor(prefix.at(-1) / 3) : -1;
      if (face === last || face + 3 === last) continue;
      if (rest.slice(0,j).some(m => Math.abs(Math.floor(m / 3) - face) !== 3)) continue;
      visit(rest.slice(0,j).concat(rest.slice(j + 1)), prefix.concat(rest[j]));
    }
  }
  visit(word, []);
  return result;
}
function checkWord(cube, par, moves) {
  const check = checkSolution(cube, par, Buffer.from(moves.join(' ')));
  assert.ok(check.valid && check.solved);
}
function init() {
  const table = require('../phase-database.cjs').initialize(9);
  solver.initialize(table, require('../research2/ru-fast-one.cjs').prepare);
  require('../research2/permutation-probes.cjs').install(2);
  return table;
}
function trace(oracleFile, stageDir, output, priorWitnessFile) {
  const prior = new Map();
  if (priorWitnessFile) for (const line of fs.readFileSync(priorWitnessFile,'utf8').trim().split(/\r?\n/)) {
    const row=JSON.parse(line);
    if(row.type==='solved') prior.set(row.index,row.moves.split(/\s+/));
  }
  const data = JSON.parse(fs.readFileSync(oracleFile));
  const table = init();
  let control;
  const observer = {
    select: (...args) => control.select(...args),
    probe: (...args) => control.probe(...args)
  };
  const refine = makeCandidateRefiner(table, {observer});
  const results = [];
  for (const c of data) {
    const checkpoint = path.join(stageDir, c.set + '.json');
    if (!fs.existsSync(checkpoint)) continue;
    const row = JSON.parse(fs.readFileSync(checkpoint)).find(x => x.id === c.id);
    if (!row.moves) continue;
    const stage = row.stages.find(x => x.stage === 'likelihood');
    assert.equal(row.cube, c.cube);
    assert.equal(row.moves.length, c.old);
    assert.ok(stage, 'missing likelihood stage on a published miss');
    checkWord(c.cube, c.par, stage.before);
    const valid = [new Set(), new Set()], origins = [new Map(), new Map()];
    const priorPrefixes = [new Set(),new Set()];
    if (prior.has(c.index)) {
      const witness = prior.get(c.index);checkWord(c.cube,c.par,witness);
      const numeric = witness.map(t=>names.indexOf(t));
      for (const [side,seq] of [numeric,reverse(numeric)].entries())
        for (const k of commutedPrefixes(seq).keys()) priorPrefixes[side].add(k);
    }
    for (const [wordIndex,word] of c.words.entries()) {
      checkWord(c.cube, c.par, word);
      const numeric = word.map(m => names.indexOf(m));
      assert.equal(numeric.length,c.optimal);
      for (const [side, seq] of [numeric, reverse(numeric)].entries())
        for (const code of commutedPrefixes(seq).keys()) {
          valid[side].add(code);
          if (!origins[side].has(code)) origins[side].set(code,[]);
          origins[side].get(code).push(wordIndex);
        }
    }
    const ranking = [[],[]], signed = [[],[]], signedTargetRanks = [[],[]];
    const budgets = stage.limits;
    const incumbent = stage.before;
    control = {
      select(side, ranked, take, probes) {
        ranking[side] = ranked.map(r => r.code);
        return ranked.slice(0,take);
      },
      probe(side, code, word, s, bound, probes) {
        checkWord(c.cube,c.par,word.map(m=>names[m]));
        signed[side].push({code,len:word.length,probes:s.search.probe,work:s.workUsed});
      }
    };
    const reproduced = refine(c.cube, incumbent, budgets);
    assert.deepEqual(reproduced,stage.after,'signed source failed to replay '+c.index);
    // A normal early exit can leave the inverse ranking unvisited. Observe
    // both full rankings separately, without attempts or the mixed-end pass.
    if (ranking.some(r=>r.length===0)) {
      control={select(side,ranked){ranking[side]=ranked.map(x=>x.code);return [];},probe(){assert.fail();}};
      refine(c.cube,incumbent,{...budgets,joint:false});
    }
    const all = [[],[]];
    for (let side=0;side<2;side++) {
      for (const code of valid[side]) {
        const rank = ranking[side].indexOf(code) + 1;
        assert.ok(rank>0);
        if(signed[side].some(x=>x.code===code)) signedTargetRanks[side].push(rank);
        let forced;
        control={
          select(s,ranked){return s===side?[ranked[rank-1]]:[];},
          probe(s,k,word,session,incLen,probes){
            assert.equal(s,side);assert.equal(k,code);
            checkWord(c.cube,c.par,word.map(m=>names[m]));
            forced={length:word.length,allowedProbes:probes,usedProbes:session.search.probe,
              usedWork:session.workUsed};
          }
        };
        refine(c.cube,incumbent,{...budgets,joint:false});
        assert.ok(forced);
        all[side].push({prefix:fromCode(code).map(m=>names[m]).join(' '),rank,canonicalWordIndices:origins[side].get(code),priorWitness:prior.has(c.index)?priorPrefixes[side].has(code):null,...forced});
      }
      all[side].sort((a,b)=>a.rank-b.rank);
    }
    const info = {index:c.index, set:c.set, id:c.id, signed:c.old, optimum:c.optimal,
      canonicalOptimalWords:c.words.length, witnesses:c.words, before:incumbent.length,
      after:reproduced.length, budgets, actualTried:signed.map(x=>x.length),
      triedOptimalPrefixRanks:signedTargetRanks, forward:all[0], inverse:all[1]};
    results.push(info);
    console.log(c.index,all.map(a=>a[0].rank),signed.map(x=>x.length),
      all.map(a=>Math.min(...a.map(e=>e.length))));
  }
  fs.writeFileSync(output,JSON.stringify(results,null,2)+'\n');
  return results;
}
if(require.main===module){
  const [oracleFile,stageDir,output,priorWitnessFile]=process.argv.slice(2);
  if(!output)throw Error('Usage: node forensics/prefix-trace.cjs all-optimal.json stage-directory output.json');
  trace(oracleFile,stageDir,output,priorWitnessFile);
}
module.exports={commutedPrefixes,init};
