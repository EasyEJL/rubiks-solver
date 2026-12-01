'use strict';
// Save real incumbent moves as well as scores for paired, offline refinements.
const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const {generateSet,writeInput,readResults} = require('../dev/bench.cjs');
const [seed,start,count,entry='.work/release/main.ts',label='hour-baselines'] = process.argv.slice(2);
for (let set=Number(start);set<Number(start)+Number(count);++set) {
  const dir=path.resolve('.work',label,seed,String(set)), input=path.join(dir,'input'),output=path.join(dir,'output');
  const cases=generateSet(seed,set);
  writeInput(input,cases);
  fs.mkdirSync(output,{recursive:true});
  const before=performance.now();
  const child=spawnSync(process.execPath,[path.resolve(entry)],{env:{...process.env,MAKEFUN_INPUT_DIR:input,MAKEFUN_OUTPUT_DIR:output},stdio:'inherit'});
  if (child.status!==0) throw Error('Entry failed: '+child.status);
  const result=readResults(output,cases);
  if (!result.rows.every(r=>r.solved)) throw Error('Invalid solution');
  const rows=cases.map((c,i)=>({...c,...result.rows[i],moves:fs.readFileSync(path.join(output,c.id,'solution.txt'),'utf8').trim().split(/\s+/).filter(Boolean)}));
  const report={seed,set,score:result.score,digest:result.digest,ms:Math.round(performance.now()-before),rows};
  fs.writeFileSync(path.join(dir,'result.json'),JSON.stringify(report));
  console.log(seed,set,result.score,report.ms);
}
