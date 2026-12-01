'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const bench=require('../../dev/bench.cjs'),db=require('../../phase-database.cjs'),engine=require('./opposite.cjs');
const root=path.resolve(process.env.FORENSIC_OUT||'.work/forensic');
const report=require('../../benchmarks/20261130.json'),opt=JSON.parse(process.argv[2]),start=performance.now();
const t=db.initialize(9);require('../../research2/permutation-probes.cjs').install(2);
const finder=engine.build(t,opt),rows=[];console.log('init',performance.now()-start);
for(let set=0;set<12;set++){
 const states=JSON.parse(fs.readFileSync(path.join(root,'stages',set+'.json')));
 for(let i=0;i<10;i++){
  const k=set*10+i,r=report.sets[set].details[i],c=bench.generateCube('confirmation-hour-v2',set,i),s=states[i];
  if(opt.onlyMiss&&r.candidate===r.optimal)continue;
  assert.equal(c.cube,s.cube);
  const tick=performance.now(),result=finder.refine(c.cube,s.moves),ms=performance.now()-tick;
  const a=bench.checkSolution(c.cube,c.par,Buffer.from(result.moves.join(' '))),b=bench.checkSolution(c.cube,c.par,Buffer.from(s.moves.join(' ')));assert(a.solved&&b.solved);
  rows.push({k,before:r.candidate,after:result.moves.length,optimal:r.optimal,ms,gain:1000*(a.points-b.points),...result});
  if(opt.onlyMiss||k%10===9)console.log(k,r.candidate,result.moves.length,result.lastDepth,Math.round(ms),result.tailHits);
  fs.writeFileSync(path.join(root,'budget-opposite-'+opt.tag+'.json'),JSON.stringify({opt,rows}));
 }
}
