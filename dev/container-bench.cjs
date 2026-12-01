'use strict';

// Local replay of the kit's program/v1 Docker driver and pinned node22 image.
// Only the frozen entry is visible at /bot. All verification runs outside it.
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {spawnSync} = require('node:child_process');
const {parseArgs} = require('node:util');
const assert = require('node:assert/strict');
const {generateSet,practiceSet,writeInput,readResults} = require('./bench.cjs');

const image = 'node@sha256:de170b39439eb0e5a3444ad7d60b015614a381e10fecae2e30ec9e735122f38d';
const digest = data => createHash('sha256').update(data).digest('hex');
const project = path.resolve(__dirname,'..');
const scratch = path.join(project,'.work');
const maxBytes = 1 << 20;

function run(bin,args,opts={}) {
  const r=spawnSync(bin,args,{cwd:project, windowsHide:true, maxBuffer:8<<20, ...opts});
  if (r.error || r.status !== 0) throw new Error(
    `${bin} ${args[0]} failed: ${r.error || r.status}\n${r.stderr?.toString() || ''}`);
  return r.stdout;
}

function freeze(dir,commit,source) {
  const files = [];
  let sourceName;
  if (source) {
    const root = fs.realpathSync(source);
    sourceName = root;
    function visit(rel) {
      for (const e of fs.readdirSync(path.join(root,rel),{withFileTypes:true})) {
        if (!rel && (e.name === '.git' || e.name === '.work')) continue;
        const name = rel ? rel + '/' + e.name : e.name;
        if (e.isDirectory()) visit(name);
        else if (e.isFile()) files.push({name, load:()=>fs.readFileSync(path.join(root,name))});
        else throw Error('Unsupported snapshot object ' + name);
      }
    }
    visit('');
  } else {
    sourceName = run('git',['rev-parse','--verify','--end-of-options',commit+'^{commit}']).toString().trim();
    const tree = run('git',['ls-tree','-r','-z',sourceName]).toString('utf8');
    for (const record of tree.split('\0').filter(Boolean)) {
      const tab=record.indexOf('\t'), name=record.slice(tab+1);
      const [mode,type,oid] = record.slice(0,tab).split(' ');
      if (type !== 'blob' || !['100644','100755'].includes(mode)) throw Error('Unsupported snapshot object ' + name);
      files.push({name,load:()=>run('git',['cat-file','blob',oid])});
    }
  }
  let bytes=0;
  const hash=createHash('sha256');
  for (const file of files.sort((a,b)=>Buffer.compare(Buffer.from(a.name),Buffer.from(b.name)))) {
    const data=file.load();
    bytes+=Buffer.byteLength(file.name)+data.length;
    if (bytes>maxBytes) throw Error('Snapshot larger than 1 MiB including paths');
    const dest=path.join(dir,file.name);
    fs.mkdirSync(path.dirname(dest),{recursive:true});
    fs.writeFileSync(dest,data,{mode:0o644});
    hash.update(JSON.stringify([file.name,digest(data)]));
  }
  assert.ok(fs.statSync(path.join(dir,'main.ts')).isFile());
  return {source:sourceName,sha256:hash.digest('hex'),files:files.length,bytes};
}

function mount(host,at,ro) {
  return ['-v',host+':'+at+':'+(ro?'ro':'rw')];
}

function sandbox(code,script,mounts) {
  const args=['create','--pull','never','--network','none','--cap-drop','ALL',
    '--security-opt','no-new-privileges','--read-only','--tmpfs','/tmp:rw,size=256m',
    '--user','65534:65534','--memory','512m','--memory-swap','512m','--cpus','1',
    '--pids-limit','64','--log-driver','none','-e','TZ=UTC','-e','PYTHONHASHSEED=0',
    '-e','LANG=C.UTF-8',...mount(code,'/bot',true)];
  if (script==='main.ts') args.push('-e','MAKEFUN_BOT_DIR=/bot');
  for (const [host,at,ro] of mounts) {
    args.push(...mount(host,at,ro),'-e','MAKEFUN_'+at.slice(1).toUpperCase()+'_DIR='+at);
  }
  args.push('--entrypoint','node',image,'/bot/'+script);
  const id=run('docker',args).toString().trim();
  try {
    // create is outside the limit. The watchdog starts before launch and thus
    // covers the whole process, including the first V8 startup instructions.
    run('docker',['start','--attach',id],{timeout:60000,killSignal:'SIGKILL'});
    const state=JSON.parse(run('docker',['inspect','--format','{{json .State}}',id]));
    const ms=Date.parse(state.FinishedAt)-Date.parse(state.StartedAt);
    if (state.ExitCode !== 0 || state.OOMKilled || ms>60000) {
      throw Error('Container failed: '+JSON.stringify(state));
    }
    return ms;
  } catch(error) {
    throw Error((script==='main.ts'?'solver':'scorer')+' sandbox failed: '+error.message);
  } finally { run('docker',['rm','--force',id]); }
}

function writable(dir) {
  fs.mkdirSync(dir,{recursive:true});
  fs.chmodSync(dir,0o777);
  return dir;
}

function reference(dir,cases) {
  writeInput(dir,cases);
  const instances=cases.map(({id,cube,par})=>({id,key:{L:par+2,par},
    files:[{name:'cube.txt',kind:'text',sha256:digest(cube+'\n')}]}));
  fs.writeFileSync(path.join(dir,'manifest.json'),JSON.stringify({format:'makefun/solver-home/manifest/v1',instances}));
  return dir;
}

function official(kit,output,ref,scores,result) {
  sandbox(path.join(kit,'program','scorer'),'score.ts',[[output,'/output',true],[ref,'/reference',true],[writable(scores),'/scores',false]]);
  const score=JSON.parse(fs.readFileSync(path.join(scores,'scores.json')));
  assert.equal(score.score,result.score);
  assert.equal(score.answered,result.rows.filter(r=>r.valid).length);
  for (const row of result.rows) assert.equal(score[row.id],Math.round(1000*row.points));
}

function main() {
  const {values:o}=parseArgs({ options:{
    candidate:{type:'string'},commit:{type:'string'},practice:{type:'boolean'},official:{type:'boolean'},
    seed:{type:'string',default:'tuning-v1'},start:{type:'string',default:'0'},sets:{type:'string',default:'1'},
    repeat:{type:'string',default:'2'},kit:{type:'string',default:path.join(scratch,'kit')},json:{type:'string'},
  }});
  if (o.candidate && o.commit) throw Error('Choose a frozen candidate directory or a Git commit');
  for (const k of ['start','sets','repeat']) {
    o[k]=Number(o[k]);assert.ok(Number.isSafeInteger(o[k]) && o[k]>=(k==='start'?0:1),k);
  }
  if (o.practice) assert.equal(o.sets,1);
  const kit=path.resolve(o.kit);
  fs.mkdirSync(scratch,{recursive:true});
  const dir=fs.mkdtempSync(path.join(scratch,'container-'));
  try {
    const bot=path.join(dir,'bot');
    const snapshot=freeze(bot,o.commit||'HEAD',o.candidate);
    const results=[];
    console.log('Snapshot',JSON.stringify(snapshot));
    for(let set=o.start;set<o.start+o.sets;set++) {
      const cases=o.practice?practiceSet(kit):generateSet(o.seed,set);
      const here=path.join(dir,String(set)), input=path.join(here,'input');
      writeInput(input,cases);
      let ref;
      if (o.official) ref=o.practice?path.join(kit,'practice','reference'):reference(path.join(here,'ref'),cases);
      let first;
      const times=[];
      for (let run=0;run<o.repeat;run++) {
        const output=writable(path.join(here,'output-'+run));
        times.push(sandbox(bot,'main.ts',[[input,'/input',true],[output,'/output',false]]));
        const result=readResults(output,cases);
        assert.ok(result.rows.every(r=>r.solved),'One or more solutions failed the sticker replay');
        if (o.official) official(kit,output,ref,path.join(here,'scores-'+run),result);
        if (first) assert.equal(result.digest,first.digest,'Outputs differ between executions');
        first??=result;
      }
      results.push({set,...first,times,deterministic:o.repeat>1?true:null});
      console.log(`set=${set} score=${first.score} ms=${times.join(',')} lengths=${first.rows.map(r=>r.length)} digest=${first.digest}`);
    }
    const rows=results.flatMap(r=>r.rows),times=results.flatMap(r=>r.times);
    const summary={seed:o.practice?'kit-practice':o.seed,start:o.start,sets:o.sets,instances:rows.length,
      solved:rows.filter(r=>r.solved).length,meanScore:Math.round(results.reduce((s,r)=>s+r.score,0)/results.length),
      meanMoves:rows.reduce((s,r)=>s+r.length,0)/rows.length,meanMs:Math.round(times.reduce((a,b)=>a+b,0)/times.length),
      maxMs:Math.max(...times),repeat:o.repeat,official:Boolean(o.official)};
    console.log(JSON.stringify(summary));
    if (o.json) fs.writeFileSync(o.json,JSON.stringify({image,snapshot,summary,results},null,2)+'\n');
  } finally { fs.rmSync(dir,{recursive:true,force:true}); }
}
if (require.main===module) main();
