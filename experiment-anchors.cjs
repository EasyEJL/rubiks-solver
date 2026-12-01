'use strict';
const fs=require('node:fs'),path=require('node:path'),{performance}=require('node:perf_hooks');
const b=require('./dev/bench.cjs'),table=require('./phase-database.cjs').initialize(9);
const {CubieCube}=require('./vendor/min2phase.cjs').internals;
require('./solver.cjs').initialize(table,require('./research2/ru-fast-one.cjs').prepare);
require('./research2/permutation-probes.cjs').install(2);
const {create,names}=require('./forensic-anchors.cjs'),method=create(table);
const [root,mode='oracle',take='32',probes='7000',gate='18',perSet='10',start='0',sets='12']=process.argv.slice(2);
const dir=path.join(root,'.work','forensic'),oracle=JSON.parse(fs.readFileSync(path.join(dir,'all-optimal.json')));
const rows=[];
for(let set=+start;set<+start+(+sets);set++){
  const data=JSON.parse(fs.readFileSync(path.join(dir,'stages',set+'.json')));
  const ranked=data.map((r,i)=>({r,i})).filter(({r})=>r.moves.length>=+gate).sort((a,b)=>b.r.moves.length-a.r.moves.length);
  for(const {r,i} of ranked.slice(0,+perSet)){
    const o=oracle.find(x=>x.set===set&&x.i===i);
    if(mode==='oracle'&&!o)continue;
    const tic=performance.now();let test,correct=[];
    if(mode==='oracle'){
      const pairs=new Set(),c=new CubieCube();c.fromFacelet(r.cube);
      for(const word of o.words){
        const m=word.map(v=>names.indexOf(v)),n=m.length;
        const first=[m[0]],last=[m[n-1]];
        if(Math.abs((m[0]/3|0)-(m[1]/3|0))===3)first.push(m[1]);
        if(Math.abs((m[n-1]/3|0)-(m[n-2]/3|0))===3)last.push(m[n-2]);
        for(const f of first)for(const l of last)pairs.add(f*18+l);
      }
      const ranked=method.rank(c,r.moves);
      correct=ranked.flatMap((x,j)=>pairs.has(x.first*18+x.last)?[{...x,rank:j+1}]:[]);
      test=method.improve(r.cube,r.moves,{take:+take,probes:+probes,only:correct});
    }else test=method.improve(r.cube,r.moves,{take:+take,probes:+probes});
    const check=b.checkSolution(r.cube,r.par,Buffer.from(test.moves.join(' ')));
    if(!check.solved)throw Error('Invalid answer');
    rows.push({index:set*10+i,old:r.moves.length,opt:o?.optimal,len:check.length,correct:correct.map(x=>x.rank),
      trace:test.trace,ms:Math.round(performance.now()-tic),gain:check.points-b.checkSolution(r.cube,r.par,Buffer.from(r.moves.join(' '))).points});
  }
  fs.writeFileSync(path.join(dir,[mode,take,probes,gate,perSet,start].join('-')+'.json'),JSON.stringify(rows));
  console.log('set',set,rows.filter(x=>x.len<x.old).map(x=>[x.index,x.len]));
}
