'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {init}=require('./prefix-trace.cjs'),{makeCandidateRefiner}=require('../research2/policy-final.cjs');
const rankedExact=require('./ranked-exact.cjs'),{checkSolution}=require('../dev/bench.cjs');
const signed=require('../benchmarks/20261130.json'),[dir,outfile]=process.argv.slice(2);
const t=init(),refine=makeCandidateRefiner(t,{observer:{select:()=>[]}}),results=[];
for(const s of signed.sets){
 const checkpoints=JSON.parse(fs.readFileSync(path.join(dir,s.set+'.json')));
 const cubes=checkpoints.map((row,i)=>{
  assert.equal(row.moves.length,s.details[i].candidate);
  const c={id:row.id,facelets:row.cube,moves:row.moves,old:row.moves,par:s.details[i].par,optimal:s.details[i].optimal};
  if(c.moves.length>=18){
   const stage=row.stages.find(x=>x.stage==='likelihood');
   // A signed survivor of length >=18 cannot have hit the 17-move early exit:
   // its two full rankings were both visited, and its final state is verified.
   assert.ok(stage && stage.after.length>=18 && stage.before.length>=18);
   refine(c.facelets,stage.before,{...stage.limits,joint:false,recordPrefixes:(side,ranking)=>rankedExact.record(c,side,ranking)});
   assert.equal(c.exactPrefixes.length,2);
  }
  return c;
 });
 const start=performance.now();rankedExact.improveSet(cubes);
 const ms=performance.now()-start;
 const rows=cubes.map((c,i)=>{
  const old=checkSolution(c.facelets,c.par,Buffer.from(c.old.join(' '))),v=checkSolution(c.facelets,c.par,Buffer.from(c.moves.join(' ')));
  assert.ok(old.solved&&v.solved);
  return {index:10*s.set+i,id:c.id,old:old.length,len:v.length,optimal:c.optimal,gain:v.points-old.points,points:v.points,moves:c.moves};
 });
 results.push({set:s.set,ms:Math.round(ms),rows});
 const r=results.flatMap(a=>a.rows),n=r.length;
 const summary={n,score:Math.round(r.reduce((a,b)=>a+b.points,0)*1000/n),gain:Math.round(r.reduce((a,b)=>a+b.gain,0)*1000/n),
  optimal:r.filter(c=>c.len===c.optimal).length,meanSetMs:Math.round(results.reduce((a,b)=>a+b.ms,0)/results.length),
  maxSetMs:Math.max(...results.map(s=>s.ms)),improved:r.filter(x=>x.len<x.old).map(x=>[x.index,x.old,x.len])};
 fs.writeFileSync(outfile,JSON.stringify({summary,results},null,2)+'\n');console.log(s.set,JSON.stringify(summary));
}
