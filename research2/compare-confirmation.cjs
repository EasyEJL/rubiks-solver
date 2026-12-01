'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const b=require('../dev/bench.cjs'),seed='confirmation-hour-v2';
const [prefix='hour-fast',dest='.work/hour-comparison.json']=process.argv.slice(2);
const load=name=>JSON.parse(fs.readFileSync(name));
const programs=['hour-old',prefix].map(p=>(fs.existsSync('.work/'+p+'-4.json')?[0,4,8]:[0,6])
  .map(i=>load('.work/'+p+'-'+i+'.json')));
const ceiling=load('.work/ru-confirmation-verified.json');
const sets=[],mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
let baseLength=0,newLength=0,shorter=0,same=0,baseOptimal=0,newOptimal=0;
for(let set=0;set<12;++set){
  const [old,candidate]=programs.map(reports=>reports.flatMap(r=>r.results).find(x=>x.set===set));
  assert(candidate.deterministic);assert.equal(candidate.times.length,2);
  const cubes=b.generateSet(seed,set);
  const details=old.rows.map((r,i)=>{
    const n=candidate.rows[i],oracle=ceiling.rows[set*10+i];
    assert(r.solved && n.solved && r.valid && n.valid);
    assert.equal(r.id,n.id);assert.equal(oracle.par,cubes[i].par);
    assert(n.length<=r.length && n.length>=oracle.htm);
    baseLength+=r.length;newLength+=n.length;
    if(n.length<r.length)shorter++;else same++;
    if(r.length===oracle.htm)baseOptimal++;
    if(n.length===oracle.htm)newOptimal++;
    return {id:r.id,par:oracle.par,old:r.length,candidate:n.length,optimal:oracle.htm};
  });
  const house=load('.work/hour-house.json').results[set].score;
  sets.push({set,old:old.score,candidate:candidate.score,house,optimal:ceiling.sets[set],gain:candidate.score-old.score,
    oldMs:old.times,candidateMs:candidate.times,digest:candidate.digest,details});
}
const delta=mean(sets.map(s=>s.gain)),gap=mean(sets.map(s=>s.optimal-s.old));
// Paired bootstrap at the ten-cube draw level; preserves shared budgets.
let state=271337529;
const resamples=[];
for(let r=0;r<50000;r++){
  let sum=0;
  for(let j=0;j<sets.length;j++){state=(Math.imul(state,1664525)+1013904223)>>>0;sum+=sets[Math.floor(state/4294967296*12)].gain;}
  resamples.push(sum/12);
}
resamples.sort((a,b)=>a-b);
const times=sets.flatMap(s=>s.candidateMs);
const report={seed,oldCommit:programs[0][0].snapshot.source,candidateCommit:programs[1][0].snapshot.source,
  bytes:programs[1][0].snapshot.bytes,draws:12,cubes:120,
  oldScore:Math.round(mean(sets.map(s=>s.old))),score:Math.round(mean(sets.map(s=>s.candidate))),
  ceiling:Math.round(mean(sets.map(s=>s.optimal))),houseScore:Math.round(mean(sets.map(s=>s.house))),
  winsAgainstHouse:sets.filter(s=>s.candidate>s.house).length,meanGain:Math.round(delta),
  gainInterval95:[Math.round(resamples[1250]),Math.round(resamples[48749])],
  improvedDraws:sets.filter(s=>s.gain>0).length,gapRecovered:delta/gap,shorter,same,baseOptimal,newOptimal,
  oldMoves:baseLength/120,meanMoves:newLength/120,optimalMoves:mean(ceiling.rows.map(r=>r.htm)),
  meanMs:Math.round(mean(times)),maxMs:Math.max(...times),sets};
fs.writeFileSync(dest,JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({...report,sets:undefined}));
