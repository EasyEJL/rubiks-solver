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

function freeze(dir,commit,source,starter) {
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
  let bytes=0,starterCredit=0;
  const hash=createHash('sha256');
  for (const file of files.sort((a,b)=>Buffer.compare(Buffer.from(a.name),Buffer.from(b.name)))) {
    const data=file.load();
    bytes+=Buffer.byteLength(file.name)+data.length;
    const original=path.join(starter,file.name);
    if (fs.existsSync(original) && fs.statSync(original).isFile() && data.equals(fs.readFileSync(original)))
      starterCredit+=Buffer.byteLength(file.name)+data.length;
    if (bytes>maxBytes) throw Error('Snapshot larger than 1 MiB including paths');
    const dest=path.join(dir,file.name);
    fs.mkdirSync(path.dirname(dest),{recursive:true});
    fs.writeFileSync(dest,data,{mode:0o644});
    hash.update(JSON.stringify([file.name,digest(data)]));
  }
  assert.ok(fs.statSync(path.join(dir,'main.ts')).isFile());
  return {source:sourceName,sha256:hash.digest('hex'),files:files.length,bytes,sizeBytes:bytes-starterCredit};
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
    // Start detached. The daemon timestamps the actual container execution.
    // The host watchdog starts after launch acknowledgement, so startup IPC
    // cannot turn a sub-minute completed job into an apparent timeout.
    run('docker',['start',id]);
    const waited=spawnSync('docker',['wait',id],{cwd:project,windowsHide:true,timeout:60000,killSignal:'SIGKILL'});
    const watchdog=waited.error?.code==='ETIMEDOUT';
    if (!watchdog && (waited.error || waited.status!==0))
      throw Error('Docker wait failed: '+(waited.error || waited.stderr?.toString()));
    const state=JSON.parse(run('docker',['inspect','--format','{{json .State}}',id]));
    if (state.Running && watchdog) return {status:'timeout',ms:60000,timeCensored:true};
    if (state.Status!=='exited' || state.Error) throw Error('Unexpected Docker state: '+JSON.stringify(state));
    // Docker timestamps have nanosecond precision; avoid Date.parse truncating
    // a genuine overrun just below one millisecond.
    const nanos=(stamp)=>{
      const match=/^(.*?)(?:\.(\d+))?Z$/.exec(stamp);
      assert(match,'Unexpected Docker timestamp '+stamp);
      return BigInt(Date.parse(match[1]+'Z'))*1000000n+BigInt((match[2]||'').padEnd(9,'0'));
    };
    const elapsed=nanos(state.FinishedAt)-nanos(state.StartedAt);
    assert(elapsed>=0n);
    const ms=Number((elapsed+999999n)/1000000n);
    if (elapsed>60000000000n) return {status:'timeout',ms};
    if (state.OOMKilled) return {status:'oom',ms,exitCode:state.ExitCode};
    if (state.ExitCode!==0) return {status:'exit',ms,exitCode:state.ExitCode};
    return {status:'ok',ms};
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
  const execution=sandbox(path.join(kit,'program','scorer'),'score.ts',[[output,'/output',true],[ref,'/reference',true],[writable(scores),'/scores',false]]);
  assert.equal(execution.status,'ok','Official scorer infrastructure failed: '+JSON.stringify(execution));
  const score=JSON.parse(fs.readFileSync(path.join(scores,'scores.json')));
  assert.equal(score.score,result.score);
  assert.equal(score.answered,result.rows.filter(r=>r.valid).length);
  assert.equal(score.passed,Number(result.rows.every(r=>r.valid)));
  for (const row of result.rows) assert.equal(score[row.id],Math.round(1000*row.points));
}

// The official grader's walkOutputs counts directory entries for resource
// limits but returns only regular files in the manifest compared across runs.
function outputManifest(root) {
  const files=[];
  let count=0,bytes=0,allocated=0;
  function visit(rel,depth) {
    for(const e of fs.readdirSync(path.join(root,rel),{withFileTypes:true})) {
      const name=rel?rel+'/'+e.name:e.name;
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]*$/.test(e.name) || depth>32 || Buffer.byteLength(name)>1024)
        return 'Unsupported output path '+name;
      if (++count>1000) return 'More than 1000 output entries';
      if(e.isDirectory()) {
        const failure=visit(name,depth+1);
        if(failure) return failure;
      } else {
        if (!e.isFile()) return 'Special output '+name;
        const absolute=path.join(root,name),stat=fs.lstatSync(absolute);
        bytes+=stat.size;allocated+=(stat.blocks||0)*512;
        if(bytes>64*1024*1024 || allocated>64*1024*1024) return 'Output exceeds 64 MiB';
        files.push([name,digest(fs.readFileSync(absolute))]);
      }
    }
  }
  const violation=visit('',1);
  if(violation) return {violation};
  files.sort((a,b)=>Buffer.compare(Buffer.from(a[0]),Buffer.from(b[0])));
  return {outputDigest:digest(JSON.stringify(files))};
}

function combineAttempts(set,attempts) {
  const times=attempts.map(a=>a.ms);
  const completed=attempts.filter(a=>a.status==='ok');
  const different=new Set(completed.map(a=>a.outputDigest??a.digest)).size>1;
  const deterministic=different?false:completed.length===attempts.length && attempts.length>1?true:null;
  const failures=attempts.filter(a=>a.status!=='ok').map(a=>a.status);
  if (different || failures.length) {
    const status=different?'nondeterministic':failures.every(x=>x===failures[0])?failures[0]:'failed';
    return {set,status,officialScore:null,score:0,passed:null,answered:null,rows:[],times,
      deterministic,attempts};
  }
  const {rows,score,digest}=completed[0];
  const answered=rows.filter(r=>r.valid).length,passed=answered===rows.length;
  return {set,status:passed?'scored':'partial',officialScore:score,score,passed,answered,rows,
    digest,times,deterministic,attempts};
}

function main() {
  const {values:o}=parseArgs({ options:{
    candidate:{type:'string'},commit:{type:'string'},practice:{type:'boolean'},official:{type:'boolean'},
    'record-outcomes':{type:'boolean'},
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
    const snapshot=freeze(bot,o.commit||'HEAD',o.candidate,path.join(kit,'starter'));
    const results=[];
    console.log('Snapshot',JSON.stringify(snapshot));
    for(let set=o.start;set<o.start+o.sets;set++) {
      const cases=o.practice?practiceSet(kit):generateSet(o.seed,set);
      const here=path.join(dir,String(set)), input=path.join(here,'input');
      writeInput(input,cases);
      let ref;
      if (o.official) ref=o.practice?path.join(kit,'practice','reference'):reference(path.join(here,'ref'),cases);
      const attempts=[];
      for (let run=0;run<o.repeat;run++) {
        const output=writable(path.join(here,'output-'+run));
        const execution=sandbox(bot,'main.ts',[[input,'/input',true],[output,'/output',false]]);
        let result;
        if (execution.status==='ok') {
          const manifest=outputManifest(output);
          if (manifest.violation) {
            execution.status='output-violation';execution.detail=manifest.violation;
          } else {
            result=readResults(output,cases);
            if (o['record-outcomes']) {
              for (const row of result.rows) if (row.valid) {
                row.word=fs.readFileSync(path.join(output,row.id,'solution.txt'),'utf8').trim();
              }
            }
            execution.outputDigest=manifest.outputDigest;
          }
        }
        if (result && o.official) official(kit,output,ref,path.join(here,'scores-'+run),result);
        attempts.push({...execution,...result});
        if (!o['record-outcomes']) {
          assert.equal(execution.status,'ok','Solver failed: '+JSON.stringify(execution));
          assert.ok(result.rows.every(r=>r.solved),'One or more solutions failed the sticker replay');
          assert.equal(result.digest,attempts[0].digest,'Outputs differ between executions');
        }
      }
      const result=combineAttempts(set,attempts);
      results.push(result);
      console.log(`set=${set} status=${result.status} score=${result.score} ms=${result.times.join(',')} lengths=${result.rows.map(r=>r.length)} digest=${result.digest||'-'}`);
    }
    const rows=results.flatMap(r=>r.rows),times=results.flatMap(r=>r.times);
    const solved=rows.filter(r=>r.solved);
    const summary={seed:o.practice?'kit-practice':o.seed,start:o.start,sets:o.sets,instances:o.sets*10,
      solved:solved.length,valid:rows.filter(r=>r.valid).length,meanScore:Math.round(results.reduce((s,r)=>s+r.score,0)/results.length),
      meanMoves:solved.length?solved.reduce((s,r)=>s+r.length,0)/solved.length:null,meanMs:Math.round(times.reduce((a,b)=>a+b,0)/times.length),
      maxMs:Math.max(...times),repeat:o.repeat,official:Boolean(o.official),recordOutcomes:Boolean(o['record-outcomes'])};
    console.log(JSON.stringify(summary));
    if (o.json) fs.writeFileSync(o.json,JSON.stringify({image,snapshot,summary,results},null,2)+'\n');
  } finally { fs.rmSync(dir,{recursive:true,force:true}); }
}
if (require.main===module) main();
module.exports={combineAttempts,image};
