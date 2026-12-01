'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const vfile=require.resolve('../vendor/min2phase.cjs'),tmp=path.resolve('.work/ru-fast-vendor.cjs');
const src=fs.readFileSync(vfile,'utf8').replace('internals: { CubieCube,','phase2Tables:()=>({ MPermMove,MPermConj,CPermMove,EPermMove,SymMoveUD,SymMult,SymMultInv,Perm2CombP,CCombPConj,ud2std,ckmv2bit,MCPermPrunMax,MCPermPrun,EPermCCombPPrunMax,EPermCCombPPrun,getPruningMax,getPermSymInv }), internals: { CubieCube,');
fs.writeFileSync(tmp,src);const phase=require(tmp);require.cache[vfile]=require.cache[tmp];
const bench=require('../dev/bench.cjs'),solver=require('../solver.cjs'),table=require('../phase-database.cjs').initialize(9);solver.initialize(table);
require('./permutation-probes.cjs').install(2);
const t=performance.now(),original=phase.Search.prototype.phase2,fast=require('./ru-fast-phase.cjs').prepare(phase),init=performance.now()-t;
const n=+process.argv[2]||30,probes=+process.argv[3]||90000,maxwork=+process.argv[4]||2900000,rows=[];
function run(c,fn){
 phase.Search.prototype.phase2=fn;const time=performance.now(),s=solver.start(c.cube,{maxPreMoves:4});
 const w=solver.improve(s,probes,14,maxwork),ms=performance.now()-time;
 assert(bench.checkSolution(c.cube,c.par,Buffer.from(w.join(' '))).solved);
 return {moves:w,ms,work:s.workUsed,p:s.search.probe,finished:s.finished};
}
for(let k=-2;k<n;k++){
 const i=Math.max(0,k),c=bench.generateCube('research-hour-v2',i/10|0,i%10);
 const order=i%2?[fast,original]:[original,fast],a=run(c,order[0]),b=run(c,order[1]);
 assert.deepEqual(a.moves,b.moves);assert.equal(a.work,b.work);assert.equal(a.p,b.p);assert.equal(a.finished,b.finished);
 if(k<0)continue;
 rows.push({k,old:i%2?b.ms:a.ms,new:i%2?a.ms:b.ms,length:a.moves.length,work:a.work,p:a.p});
 if(k%10===9)console.log(k+1,rows.reduce((s,v)=>s+v.new,0)/rows.reduce((s,v)=>s+v.old,0));
 fs.writeFileSync('.work/ru-fast-phase-'+[n,probes,maxwork].join('-')+'.json',JSON.stringify({init,rows}));
}
const sum=f=>rows.reduce((s,r)=>s+r[f],0);console.log({init,n,old:sum('old')/n,new:sum('new')/n,ratio:sum('new')/sum('old')});
