'use strict';
const fs=require('fs'),t=require('../phase-database.cjs').initialize(9),b=require('../coset-bank.cjs').makeSymmetricBank(t,7),r=require('../extend-coset.cjs').extendCoset(t,b,8,6);
const a=require('../coset-join.cjs').makeJoin(t,5,9,r),z=require('./scan-quick.cjs').makeJoin(t,5,9,r),times=[[],[]];
for(let i=0;i<20;i++){
 const c=JSON.parse(fs.readFileSync('.work/hour-baselines/research-hour-v2/'+(i/10|0)+'/result.json')).rows[i%10],op={rightDepth:i%2?8:7,maxHits:350000},res=[];
 for(const j of i%2?[1,0]:[0,1]){
  const tic=performance.now();res[j]=(j?z:a).improve(c.cube,c.moves,op);times[j].push(performance.now()-tic);
 }
 if(JSON.stringify(res[0])!==JSON.stringify(res[1]))throw Error('Different result '+i);
}
console.log(JSON.stringify({times:times.map(a=>a.map(Math.round)),totals:times.map(a=>Math.round(a.reduce((p,q)=>p+q)))}));
