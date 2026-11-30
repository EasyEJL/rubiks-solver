'use strict';
// Counts reduced face-turn walks in the quotient consisting of all eight
// oriented corners. Sixteen axis-preserving symmetries identify equal rows.
const fs=require('node:fs');
const mini=require('../vendor/min2phase.cjs');
const {CubieCube,SymMultInv,moveCube}=mini.internals;
function layout(table){
 const cpMap=new Uint32Array(40320),reps=[],a=new CubieCube(),b=new CubieCube();
 for(let k=0;k<40320;k++){
  if(k && cpMap[k])continue;
  const row=reps.length;reps.push(k);a.setCPerm(k);
  for(let g=0;g<16;g++){
   CubieCube.CornConjugate(a,g,b);cpMap[b.getCPerm()]=row*16+SymMultInv[0][g];
  }
 }
 const widths=2187,turn=table.twist.moves,sym=table.twist.symmetries;
 const ts=new Uint16Array(18*16*widths);
 for(let m=0;m<18;m++)for(let g=0;g<16;g++)for(let t=0;t<widths;t++)ts[(m*16+g)*widths+t]=sym[turn[t*18+m]*16+g];
 const target=new Uint32Array(reps.length*18),maps=new Uint32Array(reps.length*18);
 for(let r=0;r<reps.length;r++){
  a.setCPerm(reps[r]);for(let m=0;m<18;m++){
   CubieCube.CornMult(a,moveCube[m],b);
   const q=cpMap[b.getCPerm()];target[r*18+m]=(q>>>4)*widths;maps[r*18+m]=(m*16+(q&15))*widths;
  }
 }
 function key(c){const p=cpMap[c.getCPerm()];return (p>>>4)*widths+sym[c.getTwst()*16+(p&15)];}
 return {reps,cpMap,target,maps,ts,key};
}
function build(t,prefix){
 const l=layout(t),n=l.reps.length*2187,w=2187;
 const {target,maps,ts}=l;
 let prior=new Float64Array(n),prev=new Float64Array(n),next=new Float64Array(n);
 prev[l.key(new CubieCube())]=1;
 const init=performance.now();
 for(let d=1;d<=16;d++){
  next.fill(0);
  for(let r=0;r<l.reps.length;r++){
   const base=r*w;
   for(let m=0;m<18;m++){
    const dst=target[r*18+m],k=maps[r*18+m];
    for(let j=0;j<w;j++)next[base+j]+=prev[dst+ts[k+j]];
   }
  }
  const logAvg=Math.log(18*15**(d-1)/(40320*2187)),raw=new Int8Array(n);
  for(let j=0;j<n;j++){
   next[j]=Math.max(0,next[j]-(d>1?2*prev[j]:0)-(d===2?18:d>2?15:0)*prior[j]);
   if(d>=10)raw[j]=Math.max(-127,Math.min(127,Math.round((Math.log(next[j]||1e-20)-logAvg)*20)));
  }
  if(d>=10)fs.writeFileSync(prefix+d+'.bin',raw);
  [prior,prev,next]=[prev,next,prior];
  console.log(d,n,Math.round(performance.now()-init));
 }
}
module.exports={layout,build};
if(require.main===module)build(require('../phase-database.cjs').initialize(9),'.work/corner-heat-');
