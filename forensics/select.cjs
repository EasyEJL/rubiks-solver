'use strict';

// Run once on the completed development report before drawing the holdout seed.
const fs=require('node:fs'),assert=require('node:assert/strict'),{execFileSync}=require('node:child_process');
const dev=require('../benchmarks/forensic-development.json');
const sha=ref=>execFileSync('git',['rev-parse','--verify',ref+'^{commit}'],{encoding:'utf8'}).trim();
const names=['signed','prefix','joins','portfolio','lean'];
const candidates=names.map(name=>{
  const pack=sha(name==='signed'?'9cab790':'candidate/forensic-'+name);
  const source=name==='signed'?sha('78a8a05'):sha(pack+'^');
  const calibrated=dev.controlledCalibration.filter(r=>r.package===name);
  return {name,source,package:pack,developmentScore:dev.runs[name].meanScore,
    developmentOptimal:dev.runs[name].optimal,
    calibrated:calibrated.map(({set,status,times})=>({set,status,ms:times[0]}))};
});
const eligible=candidates.filter(c=>['joins','portfolio','lean'].includes(c.name)&&c.calibrated.length===3&&
  c.calibrated.every(r=>r.status==='scored'&&r.ms<=52000));
assert(eligible.length>0,'No qualifying primary under the declared headroom requirement');
eligible.sort((a,b)=>b.developmentScore-a.developmentScore||
  Math.max(...a.calibrated.map(r=>r.ms))-Math.max(...b.calibrated.map(r=>r.ms)));
const manifest={developmentSeed:dev.seed,primary:eligible[0].name,
  primaryRule:'Highest full development score among joins, portfolio and lean that scored every one of the three historically slowest signed draws within 52 seconds in the controlled calibration. Break a development-score tie by lower maximum calibration time.',
  design:'Twelve new paired draws, ten cubes each, two runs per frozen package. Two simultaneous one-CPU solvers at most. Run the offline reference outside the timing workload. The numerical study assigns zero to unranked draws. Competitor standings also consider pass status, snapshot size and submission ordering.',
  inclusion:'Signed control, low-cost prefix finisher, detour joins, additive portfolio, and the lean replacement portfolio. The development-only endpoint experiment delivered smaller gains; the standalone continuation shared search code and several gains with both portfolio variants.',
  candidates};
require('./freeze.cjs').validate(manifest);
fs.writeFileSync('benchmarks/forensic-freeze.json',JSON.stringify(manifest,null,2)+'\n',{flag:'wx'});
console.log('Nominated',manifest.primary);
