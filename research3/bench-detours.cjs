'use strict';

const fs = require('node:fs'), path = require('node:path');
const {checkSolution} = require('../dev/bench.cjs');
const reports = require('../benchmarks/20261130.json');
const {makeDetourBank} = require('./phase-detours.cjs');
const {makeJoin} = require('../coset-join.cjs');
const {makeCornerGate} = require('../research2/corner-fast.cjs');
const {makeSymmetricBank} = require('../coset-bank.cjs');
const opt = process.argv[2] === 'release' ? {release:true} : JSON.parse(process.argv[2] ?? '{}');
const stages = process.argv[3], output = process.argv[4];
const setNumbers = process.argv[5] ? process.argv[5].split(',').map(Number) : reports.sets.map(s=>s.set);
const tables = require('../phase-database.cjs').initialize(9);
const start = performance.now(), corners=makeCornerGate(), bank = makeSymmetricBank(tables, 7, corners);
const refinements = (opt.passes ?? [opt]).map(pass => ({
  pass, bank: makeDetourBank(tables, bank, pass)
}));
const left = opt.left ?? 5, join = makeJoin(tables, Math.max(5,left), 10, refinements[0].bank);
if(opt.fast){
  const direct=require('./detour-join.cjs').makeDetourJoin(tables,join.raw,bank,corners);
  for(const e of refinements)e.improve=direct.prepare({...e.pass,left:e.pass.left??left});
}
const init = performance.now()-start, result={opts:opt, init, sets:[]};
for (const set of setNumbers) {
  const input = JSON.parse(fs.readFileSync(path.join(stages,set+'.json')));
  const selected = input.map((row,i)=>({i,moves:row.moves})).filter(r=>r.moves.length>=(opt.threshold??17))
    .sort((a,b)=>b.moves.length-a.moves.length).slice(0,opt.top??10).map(r=>r.i);
  const rows=[], before=performance.now(),cpu=process.cpuUsage();
  const run=opt.release?input.map(row=>({facelets:row.cube,moves:row.moves})):null;
  if(run)require('./detour-join.cjs').refineSet(run,tables,join,{scanner:{bank},corners});
  for (const [i,row] of input.entries()) {
    let moves = run?run[i].moves:row.moves, checks=0,elapsed=0;
    if(!run&&selected.includes(i))for(const {pass,bank,improve} of refinements) {
      const tic=performance.now();
      const answer=improve?improve(row.cube,moves):join.improve(row.cube,moves,{leftDepth:pass.left??left,rightDepth:pass.radius??8,bank,maxRows:pass.rows,maxHits:pass.hits??300000,views:pass.views??6});
      elapsed+=performance.now()-tic; checks+=answer.joins; moves=answer.moves;
      if(moves.length<=(opt.stop??0))break;
    }
    const verdict=checkSolution(row.cube,row.par,Buffer.from(moves.join(' ')));
    if(!verdict.solved||moves.length<reports.sets[set].details[i].optimal)throw Error('Invalid answer');
    rows.push({id:row.id,old:row.moves.length,length:moves.length,moves,checks,elapsed,points:verdict.points});
  }
  const score=Math.round(rows.reduce((v,r)=>v+r.points*100,0)), ms=performance.now()-before;
  const usage=process.cpuUsage(cpu);
  result.sets.push({set,old:reports.sets[set].candidate,score,ms,cpuMs:(usage.user+usage.system)/1000,rows});
  console.log(set,reports.sets[set].candidate,score,Math.round(ms),rows.flatMap((r,i)=>r.length<r.old?[i+1+':'+r.old+'>'+r.length]:[]).join(' '));
  if(output)fs.writeFileSync(output,JSON.stringify(result));
}
