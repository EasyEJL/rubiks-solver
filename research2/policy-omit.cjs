'use strict';
const {rotations,rot,step,types}=require('./policy-local.cjs');
const {internals:{CubieCube}}=require('../vendor/min2phase.cjs');
function model(pattern,changes){
 const n=24**4,[a,b,c,d]=pattern.map(([k])=>changes[k]),goal=pattern.reduce((v,[t,i])=>v*24+i*(t?2:3),0);
 const trans=new Int32Array(n*18);
 for(let j=0;j<n;j++){const x=j/13824|0,y=j/576%24|0,z=j/24%24|0,w=j%24;
  for(let m=0;m<18;m++)trans[j*18+m]=((a[x*18+m]*24+b[y*18+m])*24+c[z*18+m])*24+d[w*18+m];
 }
 function walks(omit){
  let prior=new Float64Array(n),last=new Float64Array(n),next=new Float64Array(n),hist=[];
  last[goal]=1;const count=omit?15:18,moves=Array.from({length:18},(_,m)=>m).filter(m=>!omit||(m/3|0)!==3);
  for(let k=1;k<=17;k++){
   const log=Math.log(count*(count-3)**(k-1)),result=new Int16Array(n),back=k===1?0:k===2?count:count-3;
   for(let i=0;i<n;i++){
    let v=0;for(const m of moves)v+=last[trans[i*18+m]];
    v-=(k===1?0:2)*last[i]+back*prior[i];next[i]=Math.max(0,v);
    result[i]=Math.round(128*Math.max(-40,Math.log(Math.max(v,1e-40))-log));
   }
   hist[k]=result;[prior,last,next]=[last,next,prior];
  }
  return hist;
 }
 const no=walks(true),yes=walks(false);
 for(let k=1;k<=17;k++)for(let i=0;i<n;i++)no[k][i]-=yes[k][i];
 const layouts=rotations.map((r,i)=>({omit:rot[i].indexOf(3),lookup:pattern.map(([type,id])=>{const {src,m}=r[type][id];return {src:src+(type?8:0),m};})}));
 function evalOne(pos,k,out){
  for(const {omit,lookup:[a,b,c,d]}of layouts)out[omit]+=no[k][((a.m[pos[a.src]]*24+b.m[pos[b.src]])*24+c.m[pos[c.src]])*24+d.m[pos[d.src]]];
 }
 return evalOne;
}
function build(shape='star,pair,opstar,oppair'){
 const cs=step(),pat={...types,opstar:[[0,4],[1,4],[1,5],[1,8]],oppair:[[0,4],[0,5],[1,5],[1,8]],opfacee:[[1,4],[1,5],[1,6],[1,7]],opfacec:[[0,4],[0,5],[0,6],[0,7]]};
 const models=shape.split(',').map(x=>model(pat[x],cs)),pos=new Uint8Array(20),out=new Int32Array(6),ci=new CubieCube();
 function fill(c){for(let i=0;i<8;i++)pos[c.ca[i]&15]=i*3+(c.ca[i]>>4);for(let i=0;i<12;i++)pos[8+(c.ea[i]&15)]=i*2+(c.ea[i]>>4);}
 return (c,d=17)=>{out.fill(0);fill(c);for(const m of models)m(pos,d,out);fill(ci.invFrom(c));for(const m of models)m(pos,d,out);return Array.from(out);}
}
module.exports={build};
if(require.main===module){
 const {generateCube}=require('../dev/bench.cjs'),t=require('../exact.cjs').initialize(9);const n=+process.argv[2]||2000,model=build(process.argv[3]);
 let omitted=0,top=0,two=0,three=0,duplicates=0;const c=new CubieCube();
 for(let i=0;i<n;i++){
  const r=generateCube('policy2-absence-calibration',i/10|0,i%10);c.fromFacelet(r.cube);
  const absent=Array.from({length:6},(_,f)=>f).filter(f=>r.moves.every(m=>(m/3|0)!==f));
  if(!absent.length)continue;
  const scores=model(c,17),order=[0,1,2,3,4,5].sort((a,b)=>scores[b]-scores[a]);
  omitted++;duplicates+=absent.length>1;top+=absent.includes(order[0]);two+=order.slice(0,2).some(f=>absent.includes(f));three+=order.slice(0,3).some(f=>absent.includes(f));
 }
 console.log({n,omitted,duplicates,top,two,three});
}
