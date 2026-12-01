'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),bench=require('../dev/bench.cjs');
const sha=process.argv[2];assert(/^[0-9a-f]{40}$/.test(sha));
const root=fs.mkdtempSync(path.resolve('.work/ru-stress-')),bot=path.join(root,'bot'),input=path.join(root,'input'),output=path.join(root,'output');
fs.mkdirSync(bot);fs.mkdirSync(output);fs.chmodSync(output,0o777);
fs.writeFileSync(path.join(bot,'main.ts'),cp.execFileSync('git',['show',sha+':main.ts']));
const refs=Array.from({length:90},(_,k)=>{
 const set=k/10|0,i=k%10,c=bench.generateCube('research-hour-v2',set,i);
 const r=JSON.parse(fs.readFileSync('.work/hour-baselines/research-hour-v2/'+set+'/result.json')).rows[i];assert.equal(c.cube,r.cube);return {k,length:r.length,c};
}).filter(a=>a.length>=19);
assert(refs.length>=2);const drawn=Array.from({length:10},(_,j)=>({...refs[j%refs.length].c,id:'i'+String(j+1).padStart(3,'0')}));
bench.writeInput(input,drawn);
const docker=(args,opt={})=>cp.execFileSync('docker',args,{windowsHide:true,encoding:'utf8',...opt}).trim();
const mount=(d,p,ro)=>['-v',d+':'+p+':'+(ro?'ro':'rw')];
const image='node@sha256:de170b39439eb0e5a3444ad7d60b015614a381e10fecae2e30ec9e735122f38d';
const id=docker(['create','--pull','never','--network','none','--cap-drop','ALL','--security-opt','no-new-privileges','--read-only','--tmpfs','/tmp:rw,size=256m','--user','65534:65534','--memory','512m','--memory-swap','512m','--cpus','1','--pids-limit','64','--log-driver','none',...mount(bot,'/bot',true),...mount(input,'/input',true),...mount(output,'/output',false),'--entrypoint','node',image,'/bot/main.ts']);
let report;try{
 const r=cp.spawnSync('docker',['start','--attach',id],{windowsHide:true,timeout:60000,killSignal:'SIGKILL',encoding:'utf8'});
 const state=JSON.parse(docker(['inspect','--format','{{json .State}}',id]));
 if(r.status!==0||r.error||state.OOMKilled||state.ExitCode!==0||state.Running){
  report={sha,status:'failed',error:r.error?.message||r.stderr,state,hardCases:refs.map(a=>a.k)};
 } else{
  const res=bench.readResults(output,drawn);assert(res.rows.every(x=>x.solved));
  report={sha,status:'passed',wallMs:Date.parse(state.FinishedAt)-Date.parse(state.StartedAt),hardCases:refs.map(a=>a.k),solved:res.rows.length,digest:res.digest};
 }
}finally{docker(['rm','--force',id]);}
fs.writeFileSync(path.join(root,'report.json'),JSON.stringify(report));console.log(JSON.stringify(report));
if(report.status!=='passed')process.exitCode=1;
