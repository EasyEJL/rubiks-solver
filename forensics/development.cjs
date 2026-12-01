'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const base=require('../benchmarks/20261130.json');
const {generateSet,checkSolution}=require('../dev/bench.cjs');
const read=p=>JSON.parse(fs.readFileSync(p)),scratch='.work/forensic',mean=xs=>xs.reduce((x,y)=>x+y,0)/xs.length;
const signed=base.sets.map(s=>s.details.map(r=>r.candidate));
const opt=base.sets.map(s=>s.details.map(r=>r.optimal));
const experiments={signed};
function words(files){
  return files.map((s,k)=>s.rows.map((r,i)=>{
    const c=generateSet(base.seed,k)[i],v=checkSolution(c.cube,c.par,Buffer.from(r.moves.join(' ')));
    assert(v.solved);return v.length;
  }));
}
experiments.prefix=words(read('.work/forensic-prefix/forensics/results/ranked-exact-120.json').results);
experiments.joins=words(read('.work/forensic-joins/.work/frozen.json').sets);
experiments.budget=read('.work/forensic-budget/forensic/budget/development.json').sets.map(s=>{
  const l=signed[s.set].slice();for(const c of s.changed)l[c.index%10]=c.length;return l;
});
function container(dir,name,set) {
  const file=path.join(scratch,dir,name+'-'+set+'.json');
  return fs.existsSync(file)?read(file).results[0]:null;
}
for(const [name,dir] of [['anchors','dev'],['lean','lean-dev'],['portfolio','dev']]){
  experiments[name]=Array.from({length:12},(_,set)=>{
    const calibrated=container('calibrated',name,set),first=container(dir,name,set);
    const good=[calibrated,first,container('native',name,set)].find(r=>r?.rows.length===10&&r.rows.every(x=>x.solved));
    assert(good?.rows.length===10&&good.rows.every(r=>r.solved),'Incomplete '+name+' '+set);
    if(first?.rows.length&&calibrated?.rows.length)assert.equal(first.digest,calibrated.digest);
    return good.rows.map(r=>r.length);
  });
}
const runs=Object.fromEntries(Object.entries(experiments).map(([name,sets])=>{
  const times=[],results=sets.map((lengths,set)=>{
    const cases=generateSet(base.seed,set);
    const points=lengths.map((l,i)=>200+800*Math.min(1,cases[i].par/l)**2);
    const score=Math.round(1000*points.reduce((a,b)=>a+b)/10);
    lengths.forEach((l,i)=>assert(l>=opt[set][i]));
    const calibrated=container('calibrated',name,set);
    if(calibrated){if(calibrated.rows.length)assert.equal(score,calibrated.score);times.push(...calibrated.times);}
    return {set,score,lengths};
  });
  const flat=sets.flat();return [name,{meanScore:Math.round(mean(results.map(r=>r.score))),optimal:flat.filter((l,i)=>l===opt.flat()[i]).length,
    meanMoves:mean(flat),cubeWTL:[-1,0,1].map(k=>flat.filter((l,i)=>Math.sign(l-signed.flat()[i])===k).length),
    calibrationMs:times,results}];
}));
function reported(dir) {
  const root=path.join(scratch,dir);
  return fs.readdirSync(root).filter(x=>x.endsWith('.json')).map(p=>{
    const r=read(path.join(root,p)).results[0];return {package:p.split('-')[0],set:r.set,status:r.status??(r.failure?'timeout':'scored'),
      score:r.officialScore===null||r.failure?null:r.score,times:r.times};
  });
}
const stress=reported('dev');
// The historical worker rejected a timeout before writing JSON for several jobs.
for(const p of fs.readdirSync(path.join(scratch,'dev')).filter(x=>x.endsWith('.log'))){
  const stem=p.slice(0,-4),[name,set]=stem.split('-');if(stress.some(s=>s.package===name&&s.set===+set))continue;
  const log=fs.readFileSync(path.join(scratch,'dev',p),'utf8');
  if(/"status":"timeout"|ETIMEDOUT/.test(log))stress.push({package:name,set:+set,status:'timeout',score:null,times:[60000]});
}
const out={seed:base.seed,ceiling:base.ceiling,provenDistances:opt,runs,developmentRunsUnderVaryingLoad:stress,
  leanDevelopment:reported('lean-dev'),controlledCalibration:reported('calibrated')};
fs.writeFileSync('benchmarks/forensic-development.json',JSON.stringify(out,null,2)+'\n');
for(const [name,r] of Object.entries(runs))console.log(name,r.meanScore,r.optimal,r.cubeWTL,r.calibrationMs);
