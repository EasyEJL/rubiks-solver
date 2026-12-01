'use strict';
const fs=require('fs'),{CubieCube}=require('../vendor/min2phase.cjs').internals,t=require('../phase-database.cjs').initialize(9);
const a=require('../coset-scan.cjs').makeScanner(t,7),z=require('./scan-inner.cjs').makeScanner(t,7,null,a.bank),times=[[],[]];
for(let i=0;i<18;i++){
 const r=JSON.parse(fs.readFileSync('.work/hour-baselines/research-hour-v2/'+(i/10|0)+'/result.json')).rows[i%10],cc=new CubieCube();cc.fromFacelet(r.cube);
 const hashes=[];for(const j of i%2?[1,0]:[0,1]){
  let check=0,visited=0;const tic=performance.now();
  const n=(j?z:a).intersect(cc,(t,f,s,u,g,l,da,db)=>{check=(Math.imul(check,17)+t+f+s+u+g+l+da*18+db)|0;return ++visited>=80000;});
  times[j].push(performance.now()-tic);hashes[j]=[check,n];
 }
 if(JSON.stringify(hashes[0])!==JSON.stringify(hashes[1]))throw Error('Scan difference '+i);
}
console.log(JSON.stringify({times:times.map(a=>a.map(Math.round)),totals:times.map(a=>Math.round(a.reduce((p,q)=>p+q))),members:a.symmetricMembers,rows:a.rows}));
