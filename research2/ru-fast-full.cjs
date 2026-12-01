'use strict';
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),assert=require('node:assert/strict'),bench=require('../dev/bench.cjs');
const sha='37b330e28af2ee133b8ed8511c8dfa75cadcde86',bundle='09b3bbfff45991cb0a491f4645733dceed2b699f',root=path.resolve('.work/ru-frozen-one'),src=path.join(root,'src');
fs.mkdirSync(src,{recursive:true});
const files=cp.execFileSync('git',['ls-tree','-r','--name-only',sha],{encoding:'utf8'}).trim().split('\n');
for(const f of files.filter(f=>f.endsWith('.cjs')||f==='main.ts')){
 const dest=path.join(src,f);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,cp.execFileSync('git',['show',sha+':'+f]));
}
fs.copyFileSync('research2/ru-fast-one.cjs',path.join(src,'research2/ru-fast-one.cjs'));
const file=path.join(src,'solver.cjs');let contents=fs.readFileSync(file,'utf8');
assert(contents.includes("const { phaseOne } = require('./phase-one.cjs');"));
fs.writeFileSync(file,contents.replace("const { phaseOne } = require('./phase-one.cjs');","const { prepare: phaseOne } = require('./research2/ru-fast-one.cjs');"));
const esbuild=require('../.work/format/node_modules/esbuild');
const variant=path.join(root,'fast.cjs'),base=path.join(root,'base.cjs');
esbuild.buildSync({entryPoints:[path.join(src,'main.ts')],outfile:variant,bundle:true,minify:true,platform:'node',format:'cjs',target:'node22',legalComments:'inline'});
fs.writeFileSync(base,cp.execFileSync('git',['show',bundle+':main.ts']));
const rows=[];
for(let set=0;set<+(process.argv[2]||2);set++){
 const cases=bench.generateSet('research-hour-v2',set),input=path.join(root,'input'+set);bench.writeInput(input,cases);
 let ref;for(const [label,file] of (set%2?[['fast',variant],['base',base]]:[['base',base],['fast',variant]])){
  const output=path.join(root,'output'+set+label);fs.mkdirSync(output,{recursive:true});
  const now=performance.now();
  const result=cp.spawnSync(process.execPath,[file],{env:{...process.env,MAKEFUN_INPUT_DIR:input,MAKEFUN_OUTPUT_DIR:output},encoding:'utf8'});
  if(result.status!==0)throw Error(result.stderr);
  const ms=performance.now()-now,r=bench.readResults(output,cases);assert(r.rows.every(x=>x.solved));
  if(ref)assert.equal(ref,r.digest);ref=r.digest;rows.push({set,label,ms,digest:r.digest,score:r.score});console.log(set,label,Math.round(ms),r.score);
  fs.writeFileSync(path.join(root,'report.json'),JSON.stringify(rows));
 }
}

