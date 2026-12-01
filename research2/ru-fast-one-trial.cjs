'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),bench=require('../dev/bench.cjs'),phase=require('../vendor/min2phase.cjs');
const db=require('../phase-database.cjs'),t=db.initialize(9),mod=require('../phase-one.cjs'),orig=mod.phaseOne(t);
const start=performance.now(),fast=require('./ru-fast-one.cjs').prepare(t),init=performance.now()-start;
let current=orig;mod.phaseOne=()=>current;
const solver=require('../solver.cjs');require('./permutation-probes.cjs').install(2);
function run(c,fn,probes,maxwork){
 current=fn;solver.initialize(t);const now=performance.now(),s=solver.start(c.cube,{maxPreMoves:4}),a=solver.improve(s,probes,14,maxwork),ms=performance.now()-now;
 assert(bench.checkSolution(c.cube,c.par,Buffer.from(a.join(' '))).solved);
 return {a,ms,w:s.workUsed,p:s.search.probe,finished:s.finished};
}
const n=+process.argv[2]||40,probes=+process.argv[3]||40000,work=+process.argv[4]||1500000,rows=[];
for(let k=-2;k<n;k++){
 const i=Math.max(0,k),c=bench.generateCube('research-hour-v2',i/10|0,i%10),order=i%2?[fast,orig]:[orig,fast];
 const a=run(c,order[0],probes,work),b=run(c,order[1],probes,work);
 assert.deepEqual(a.a,b.a);assert.equal(a.w,b.w);assert.equal(a.p,b.p);assert.equal(a.finished,b.finished);
 if(k<0)continue;rows.push({k,old:i%2?b.ms:a.ms,new:i%2?a.ms:b.ms});
 if(k%10===9)console.log(k+1,rows.reduce((s,v)=>s+v.new,0)/rows.reduce((s,v)=>s+v.old,0));
 fs.writeFileSync('.work/ru-fast-one-'+[n,probes,work].join('-')+'.json',JSON.stringify({init,rows}));
}
const f=k=>rows.reduce((s,r)=>s+r[k],0)/rows.length;console.log({n,init,new:f('new'),old:f('old'),rat:f('new')/f('old')});
