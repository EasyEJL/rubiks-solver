'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const bench=require('../dev/bench.cjs');
const root=path.resolve(__dirname,'..'),scratch=path.join(root,'.work','forensic');
const archived=require('../benchmarks/20261130.json');
const [arg]=process.argv.slice(2);
fs.mkdirSync(path.join(scratch,'stages'),{recursive:true});
if(arg==='build'){
  const esbuild=require(path.join(root,'.work','format','node_modules','esbuild'));
  const source=fs.readFileSync(path.join(root,'main.ts'),'utf8');
  esbuild.buildSync({stdin:{contents:"require('./forensics/instrument.cjs').install();\n"+source,resolveDir:root,loader:'ts'},
    bundle:true,minify:true,platform:'node',target:'node22',format:'cjs',outfile:path.join(scratch,'trace.cjs')});
}else{
  for(const set of arg.split(',').map(Number)){
    const cases=bench.generateSet(archived.seed,set),dir=path.join(scratch,'run',String(set));
    const input=path.join(dir,'input'),output=path.join(dir,'output');
    const file=path.join(scratch,'stages',set+'.json');
    bench.writeInput(input,cases);fs.mkdirSync(output,{recursive:true});
    const run=spawnSync(process.execPath,[path.join(scratch,'trace.cjs')],{stdio:'inherit',env:{
      ...process.env,MAKEFUN_INPUT_DIR:input,MAKEFUN_OUTPUT_DIR:output,FORENSIC_TRACE_FILE:file}});
    assert.equal(run.status,0);
    const checked=bench.readResults(output,cases);
    assert(checked.rows.every(x=>x.solved));
    assert.equal(checked.digest,archived.sets[set].digest);
    const rows=JSON.parse(fs.readFileSync(file));
    rows.forEach((r,i)=>{r.par=cases[i].par;r.moves=fs.readFileSync(path.join(output,r.id,'solution.txt'),'utf8').trim().split(/\s+/);});
    fs.writeFileSync(file,JSON.stringify(rows));
    console.log(set,'matched signed entry',checked.score);
  }
}
