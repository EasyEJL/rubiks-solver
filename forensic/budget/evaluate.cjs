'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const bench=require('../../dev/bench.cjs'),solver=require('../../solver.cjs'),database=require('../../phase-database.cjs'),canonical=require('../../research2/ru-fast-one.cjs'),{install}=require('../../research2/permutation-probes.cjs');
const root=path.resolve(process.env.FORENSIC_OUT||'.work/forensic');
const {sets}=require('../../benchmarks/20261130.json');
const opt=JSON.parse(process.argv[2]||'{}'),rows=[];
solver.initialize();
const jobs=[];
for(let set=0;set<12;set++){
 const data=JSON.parse(fs.readFileSync(path.join(root,'stages',set+'.json')));
 for(let i=0;i<10;i++){
  const row=sets[set].details[i],c=bench.generateCube('confirmation-hour-v2',set,i),g=data[i],k=10*set+i;
  assert.equal(c.cube,g.cube);
  if(opt.onlyMiss&&row.optimal===row.candidate)continue;
  jobs.push({set,i,k,row,g,c,session:solver.start(c.cube,{maxPreMoves:4})});
 }
}
const t=database.initialize(9),old=canonical.prepare(t);install(2);
const now=performance.now(),alt=opt.bank?require('./phase-bank.cjs').prepare(t,opt):opt.tail?require('./phase-tail.cjs').prepare(t,opt):old;
console.log('Init additional search ms',Math.round(performance.now()-now),alt.corners?.sizes);
const sum=f=>rows.reduce((s,r)=>s+r[f],0);
for(const {set,i,k,row,g,c,session:s} of jobs){
 solver.initialize(t,()=>old);
 const first=g.stages.find(x=>x.stage==='initial'),second=g.stages.find(x=>x.stage==='continuation');
 assert.deepEqual(s.moves,g.stages[0].after);
 assert.deepEqual(solver.improve(s,first.probes,first.target,first.work),first.after);
 assert.equal(s.search.probe,first.actualProbes);
 if(second){
  s.search.sol=Math.min(s.search.sol,second.before.length);
  const z=solver.improve(s,second.probes,second.target,second.work);
  const w=z.length<second.before.length?z:second.before;
  assert.deepEqual(w,second.after);
  assert.equal(s.search.probe,second.actualProbes);
 }
 const prior=g.moves;assert.equal(prior.length,row.candidate);
 let best=prior,ms=0,counters={};
 if(prior.length>=(opt.filter??17)){
  solver.initialize(t,()=>alt);
  const stamp=performance.now(),baseWork=s.workUsed,baseCut=alt.stats?.cut||0,baseChecked=alt.stats?.checked||0;
  const repeats=opt.repeats||1,checkpoints=[];
  for(let j=0;j<repeats;j++){
   s.search.sol=Math.min(s.search.sol,best.length);
   const answer=solver.improve(s,opt.probes??100000000,opt.stop?best.length-1:(opt.target??14),opt.work??1500000);
   if(answer.length<best.length)best=answer;
   checkpoints.push({probes:s.search.probe,nodes:s.workUsed-baseWork,len:best.length,depth:s.search.length1,view:s.search.urfIdx,pre:s.search.preMoveLen});
   if(s.finished)break;
  }
  ms=performance.now()-stamp;counters={nodes:s.workUsed-baseWork,probes:s.search.probe,p2Left:s.search.phase2Work,finished:s.finished,cut:(alt.stats?.cut||0)-baseCut,checked:(alt.stats?.checked||0)-baseChecked,checkpoints};
 }
 const v=bench.checkSolution(c.cube,c.par,Buffer.from(best.join(' '))),v0=bench.checkSolution(c.cube,c.par,Buffer.from(prior.join(' ')));assert(v.solved&&v0.solved);
 rows.push({k,opt:row.optimal,before:prior.length,after:best.length,moves:best,gain:1000*(v.points-v0.points),ms,...counters});
 if(opt.onlyMiss||k%10===9)console.log(k,prior.length,best.length,Math.round(ms),counters.nodes,counters.probes);
 fs.writeFileSync(path.join(root,'budget-eval-'+opt.tag+'.json'),JSON.stringify({opt,rows}));
}
console.log({gains:rows.filter(x=>x.gain>0).map(x=>x.k),meanGain:sum('gain')/rows.length,ms:sum('ms')/rows.length});
