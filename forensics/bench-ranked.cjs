'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {init}=require('./prefix-trace.cjs'),{makeSearch,standard}=require('./ranked-center.cjs');
const {checkSolution}=require('../dev/bench.cjs');
const [stageDir,outfile,config,filter]=process.argv.slice(2),plans=config?JSON.parse(config):standard;
const signed=require('../benchmarks/20261130.json'),table=init(),begin=performance.now(),engine=makeSearch(table,plans),build=performance.now()-begin;
const results=[],clock=performance.now();
for(const s of signed.sets){
 const rows=JSON.parse(fs.readFileSync(path.join(stageDir,s.set+'.json'))),out=[];
 for(const [i,r] of rows.entries()){
  const detail=s.details[i],index=10*s.set+i;
  if(filter&&!filter.split(',').map(Number).includes(index))continue;
  assert.equal(detail.candidate,r.moves.length);
  const old=checkSolution(r.cube,detail.par,Buffer.from(r.moves.join(' ')));
  assert.ok(old.solved);
  const time=performance.now(),moves=engine.improve(r.cube,r.moves),ms=performance.now()-time;
  const v=checkSolution(r.cube,detail.par,Buffer.from(moves.join(' ')));
  assert.ok(v.solved&&v.length<=old.length);
  out.push({index,id:r.id,old:old.length,length:v.length,optimal:detail.optimal,gain:v.points-old.points,points:v.points,ms:Math.round(ms),moves});
 }
 results.push({set:s.set,rows:out});
 const r=results.flatMap(a=>a.rows),n=r.length;
 const summary={n,build:Math.round(build),score:Math.round(r.reduce((a,b)=>a+b.points,0)*1000/n),
   gain:Math.round(r.reduce((a,b)=>a+b.gain,0)*1000/n),ms:Math.round((performance.now()-clock)/n),
   maxSet:Math.max(...results.map(s=>s.rows.reduce((a,b)=>a+b.ms,0))),improvements:r.filter(x=>x.length<x.old).map(x=>[x.index,x.old,x.length])};
 fs.writeFileSync(outfile,JSON.stringify({plans,summary,results},null,2)+'\n');
 if(n)console.log(s.set,JSON.stringify(summary));
}
