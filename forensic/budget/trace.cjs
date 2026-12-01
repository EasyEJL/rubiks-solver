'use strict';
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const bench = require('../../dev/bench.cjs'), solver = require('../../solver.cjs');
const db = require('../../phase-database.cjs'), fast = require('../../research2/ru-fast-one.cjs');
const phase = require('../../vendor/min2phase.cjs'), probes = require('../../research2/permutation-probes.cjs');
const report = require('../../benchmarks/20261130.json');
const output = path.resolve(process.env.FORENSIC_OUT || '.work/forensic');
fs.mkdirSync(output,{recursive:true});
const opt = JSON.parse(process.argv[2] || '{}');
const seed = 'confirmation-hour-v2';
const cases = [];
for (let k=0;k<120;k++){
 const row=report.sets[k/10|0].details[k%10];
 if(opt.all||row.candidate>row.optimal)cases.push({k,row,c:bench.generateCube(seed,k/10|0,k%10)});
}
solver.initialize();
const orig=phase.Search.prototype.phase2;
let current=null;
phase.Search.prototype.phase2=function(...args){
 if(current&&this.phase2Work===0&&!current.nodeCut)current.nodeCut={p:this.probe,workLeft:this.workLeft,depth:this.length1,pre:this.preMoveLen,view:this.urfIdx};
 return orig.apply(this,args);
};
const items=cases.map(o=>({...o,s:solver.start(o.c.cube,{maxPreMoves:opt.premoves??4})}));
const tables=db.initialize(9);solver.initialize(tables,fast.prepare);probes.install(2);
function run(s,n,w,target,p2){
 const oldNext=s.search.next;
 s.search.next=function(...args){this.phase2Work=p2;return oldNext.apply(this,args);};
 const before=s.workUsed,start=performance.now(),beforeLen=s.moves.length,preFinished=s.finished;
 current={};const m=solver.improve(s,n,target,w);
 const d={ms:performance.now()-start,before:beforeLen,after:m.length,preFinished,work:s.workUsed-before,finished:s.finished,p:s.search.probe,p2Left:s.search.phase2Work,p2Dead:Math.max(0,-s.search.phase2Work),nodeCut:current.nodeCut||null,view:s.search.urfIdx,l1:s.search.length1,d1:s.search.depth1,pre:s.search.preMoveLen,word:m.join(' ')};current=null;delete s.search.next;return d;
}
const res=[];
for(const {k,row,c,s} of items){
 const passes=[],unitP=opt.probes??140000,unitW=opt.work??2900000,p2=opt.p2??100000;
 for(let j=0;j<(opt.repeat||1);j++){
  if(j>0&&opt.finalBound)s.search.sol=Math.min(s.search.sol,row.candidate);
  passes.push(run(s,unitP,unitW,14,p2));
 }
 assert(bench.checkSolution(c.cube,c.par,Buffer.from(s.moves.join(' '))).solved);
 res.push({k,submitted:row.candidate,opt:row.optimal,passes});
 const p=passes.at(-1);console.log(k,'final',row.candidate,row.optimal,'2p',p.after,p.p,p.work,p.p2Left,p.finished);
 fs.writeFileSync(path.join(output,'budget-'+(opt.tag||'trace')+'.json'),JSON.stringify(res));
}
