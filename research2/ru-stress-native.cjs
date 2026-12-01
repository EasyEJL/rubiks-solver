'use strict';
const path=require('node:path'),fs=require('node:fs'),cp=require('node:child_process'),assert=require('node:assert/strict'),bench=require('../dev/bench.cjs');
const sha=cp.execFileSync('git',['rev-parse',process.argv[2]],{encoding:'utf8'}).trim(),root=fs.mkdtempSync(path.resolve('.work/ru-native-stress-')),src=path.join(root,'src'),output=path.join(root,'out'),input=path.join(root,'input');
const files=cp.execFileSync('git',['ls-tree','-r','--name-only',sha],{encoding:'utf8'}).trim().split('\n');
for(const f of files.filter(f=>f.endsWith('.cjs')||f==='main.ts')){const dest=path.join(src,f);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,cp.execFileSync('git',['show',sha+':'+f]));}
const pkg=path.join(root,'bundle.cjs');require('../.work/format/node_modules/esbuild').buildSync({entryPoints:[path.join(src,'main.ts')],outfile:pkg,bundle:true,minify:true,platform:'node',format:'cjs',target:'node22'});
const refs=Array.from({length:90},(_,k)=>{const s=k/10|0,i=k%10,c=bench.generateCube('research-hour-v2',s,i),r=JSON.parse(fs.readFileSync('.work/hour-baselines/research-hour-v2/'+s+'/result.json')).rows[i];assert.equal(r.cube,c.cube);return {k,c,l:r.length};}).filter(x=>x.l>=19);
const drawn=Array.from({length:10},(_,i)=>({...refs[i%refs.length].c,id:'i'+String(i+1).padStart(3,'0')}));
bench.writeInput(input,drawn);fs.mkdirSync(output,{recursive:true});const t=performance.now();
const res=cp.spawnSync(process.execPath,[pkg],{env:{...process.env,MAKEFUN_INPUT_DIR:input,MAKEFUN_OUTPUT_DIR:output},encoding:'utf8',timeout:150000});
if(res.status!==0)throw Error(res.error?.message||res.stderr);
const wall=performance.now()-t,r=bench.readResults(output,drawn);assert(r.rows.every(x=>x.solved));const report={sha,root,platform:process.platform,version:process.version,hard:refs.map(x=>x.k),wall,score:r.score,digest:r.digest,moves:r.rows.map(x=>x.length)};
fs.writeFileSync(path.join(root,'report.json'),JSON.stringify(report));console.log(report);
