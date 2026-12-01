'use strict';
const fs=require('fs'),{checkSolution}=require('../dev/bench.cjs'),{makeCandidateRefiner}=require('./policy-final.cjs');
const [seed='research-hour-v2',sets='9',tag='final',options='{}']=process.argv.slice(2),t=require('../exact.cjs').initialize(9);require('../solver.cjs').initialize(t);
const now=performance.now(),refine=makeCandidateRefiner(t,JSON.parse(options)),init=performance.now()-now,out=[];let base=0,points=0,ms=0;
for(let set=0;set<Number(sets);set++){
 const rows=JSON.parse(fs.readFileSync('.work/hour-baselines/'+seed+'/'+set+'/result.json')).rows;
 for(const [idx,r] of rows.entries()){
  const tic=performance.now(),answer=refine(r.cube,r.moves),dur=performance.now()-tic,res=checkSolution(r.cube,r.par,Buffer.from(answer.join(' ')));
  if(!res.solved)throw Error('Failed independent cube replay');
  out.push({i:10*set+idx,base:r.moves.length,len:answer.length,gain:res.points-r.points,ms:Math.round(dur),answer});
  ms+=dur;base+=r.points;points+=res.points;
 }
 const st=Array.from({length:set+1},(_,i)=>out.slice(i*10,i*10+10).reduce((s,r)=>s+r.ms,0)),n=out.length;
 const info={seed,n,init:Math.round(init),mean:Math.round(ms/n),maxSet:Math.max(...st),sets:st,base:Math.round(base*1000/n),score:Math.round(points*1000/n),gain:Math.round((points-base)*1000/n),improved:out.filter(r=>r.gain).map(({i,base,len})=>[i,base,len])};
 fs.writeFileSync('.work/policy2-'+tag+'.json',JSON.stringify({...info,out}));
 console.log(JSON.stringify(info));
}
