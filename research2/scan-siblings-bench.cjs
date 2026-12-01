'use strict';
const fs=require('fs'),db=require('../phase-database.cjs'),{makeCornerGate}=require('../corner-gate.cjs'),{makeSymmetricBank}=require('../coset-bank.cjs');
const t=db.initialize(9),c=makeCornerGate(),b=makeSymmetricBank(t,7,c);
const old=require('./perimeter-join.cjs').makePerimeter,fast=require('./scan-siblings.cjs').makePerimeter;
const now=performance.now(),a=old(t,b,c),half=performance.now(),z=fast(t,b,c),end=performance.now();
const rs=Array.from({length:6},(_,j)=>JSON.parse(fs.readFileSync('.work/hour-baselines/research-hour-v2/'+j+'/result.json')).rows).flat().filter(r=>r.length>=18);
const opt={radius:8,maxPairs:900000,maxTails:8},times=[[],[]];let mismatch=0;
const n=Number(process.argv[2]||8);
for(let i=0;i<n;i++){
 const r=rs[i%rs.length],out=[];
 for(const j of i%2?[1,0]:[0,1]){const tic=performance.now(),v=(j?z:a).improve(r.cube,r.moves,opt);times[j].push(performance.now()-tic);out[j]=v;}
 if(JSON.stringify(out[0])!==JSON.stringify(out[1])){console.log('mismatch',i,out);mismatch++;}
 console.log(i,...times.map(x=>Math.round(x.at(-1))));
}
console.log(JSON.stringify({init:[half-now,end-half],mismatch,total:times.map(x=>Math.round(x.reduce((s,n)=>s+n,0))),times}));
