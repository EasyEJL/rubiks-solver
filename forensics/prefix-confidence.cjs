'use strict';
const fs=require('node:fs'),path=require('node:path');
const {init}=require('./prefix-trace.cjs'),{makeSearch}=require('./ranked-center.cjs'),{internals:{CubieCube}}=require('../vendor/min2phase.cjs');
const [stageDir,outfile]=process.argv.slice(2),plan={l:0,r:3,take:128},engine=makeSearch(init(),[plan]),out=[];
for(let set=0;set<12;set++){
 const rows=JSON.parse(fs.readFileSync(path.join(stageDir,set+'.json')));
 for(const [i,r] of rows.entries()){
  if(r.moves.length<16)continue;const c=new CubieCube();c.fromFacelet(r.cube);
  const directions=[];
  for(let side=0;side<2;side++){
   let total=0,square=0,count=0,exp=0;
   const top=engine.rank(c,plan,side,(l,r,x)=>{total+=x;square+=x*x;count++;exp+=Math.exp(x/3);}).result;
   const mean=total/count,sd=Math.sqrt(square/count-mean*mean),best=top[0].value;
   directions.push({side,best,mean,sd,gap:best-top[1].value,gap8:best-top[7].value,gap48:best-top[47].value,
    norm:(best-mean)/sd, logP:best/3-Math.log(exp)});
  }
  out.push({index:10*set+i,set,length:r.moves.length,directions});
 }
 fs.writeFileSync(outfile,JSON.stringify(out)+'\n');
}
