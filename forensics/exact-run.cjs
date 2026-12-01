'use strict';

// Development only. The exact reference's large precomputed table lives outside the entry.
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const [mode, threads = '2'] = process.argv.slice(2);
const all = ['controls', 'misses'].includes(mode);
if (!all && !['windows','endpoints','heldout'].includes(mode)) throw Error('Unknown exact-reference job');
if (!/^[1-8]$/.test(threads)) throw Error('Invalid thread count');
const root=path.resolve(__dirname,'..');
const scratch=path.join(root,'.work','forensic');
const oracle=path.join(root,'.work','egg-source');
const args=['run','--rm','--pull','never','--network','none','--read-only','--cpus',threads,
  '--mount','type=bind,source='+oracle+',target=/oracle,readonly',
  '--workdir','/oracle','-i','rust:slim','target/release/solve','--json','-t',threads,
  '--table','target/reference-h6'];
if(all)args.push('--all-optimal');
const result=spawnSync('docker',args,{cwd:root,input:fs.readFileSync(path.join(scratch,mode+'.txt')),
  windowsHide:true,maxBuffer:128<<20});
if(result.status!==0)throw Error(String(result.error||result.stderr));
const dest=path.join(scratch,mode+'.jsonl');
fs.writeFileSync(dest,result.stdout);console.log('Saved exact HTM reference in',dest);
