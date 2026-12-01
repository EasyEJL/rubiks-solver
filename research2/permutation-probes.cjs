'use strict';
const min2phase=require('../vendor/min2phase.cjs');
const {CubieCube,moveCube}=min2phase.internals;

// Phase one already established all orientations. Only the permutation of
// each block of moves is needed to initialize a subgroup search.
function install(chunk=3) {
 const edgeSym=new Uint16Array(40320),cornerSym=new Uint16Array(40320);
 const upper=new Uint16Array(4096),lower=new Uint8Array(4096);
 const cube=new CubieCube();
 function packed(v,i){return (v[i]&7)|((v[i+1]&7)<<3)|((v[i+2]&7)<<6)|((v[i+3]&7)<<9);}
 for(let k=0;k<40320;k++){
  cube.setCPerm(k);cube.setEPerm(k);
  upper[packed(cube.ca,0)]=k-k%24;lower[packed(cube.ca,4)]=k%24;
  cornerSym[k]=cube.getCPermSym();edgeSym[k]=cube.getEPermSym();
 }
 const rank=v=>upper[packed(v,0)]+lower[packed(v,4)];
 CubieCube.prototype.getCPermSym=function(){return cornerSym[rank(this.ca)];};
 CubieCube.prototype.getEPermSym=function(){return edgeSym[rank(this.ea)];};
 const single=moveCube.map(c=>Uint8Array.from([...c.ca.map(x=>x&7),...c.ea.map(x=>(x&15)+8)]));
 const perms=[[],single];
 for(let n=2;n<=chunk;n++){
  const next=[];for(const a of perms[n-1])for(const b of single)next.push(Uint8Array.from(b,i=>a[i]));perms.push(next);
 }
 function apply(a,p,b){
  const ca=a.ca,ea=a.ea,c=b.ca,e=b.ea;
  for(let i=0;i<8;i++)c[i]=ca[p[i]];
  for(let i=0;i<12;i++)e[i]=ea[p[8+i]-8];
 }
 const search=min2phase.Search.prototype;
 search.initPhase2Pre=function(){
  this.isRec=false;
  if(this.probe>=(this.moveSol==null?this.probeMax:this.probeMin))return 0;
  ++this.probe;
  const depth=this.depth1, states=this.phase1Cubie, moves=this.move;
  let i=this.valid1-(this.valid1%chunk);
  for(;i+chunk<=depth;i+=chunk){
   let key=moves[i];for(let j=1;j<chunk;j++)key=key*18+moves[i+j];
   apply(states[i],perms[chunk][key],states[i+chunk]);
  }
  this.valid1=i;
  if(i<depth){
   let key=moves[i];for(let j=i+1;j<depth;j++)key=key*18+moves[j];
   apply(states[i],perms[depth-i][key],states[depth]);
  }
  let ret=this.initPhase2(states[depth]);
  if(ret===0 || this.preMoveLen===0 || ret===2)return ret;
  const idx=this.preMoveLen-1, m=3*(this.preMoves[idx]/3|0)+1;
  CubieCube.CornMult(moveCube[m],states[depth],states[depth+1]);
  CubieCube.EdgeMult(moveCube[m],states[depth],states[depth+1]);
  this.preMoves[idx]+=2-2*(this.preMoves[idx]%3);
  ret=this.initPhase2(states[depth+1]);
  this.preMoves[idx]+=2-2*(this.preMoves[idx]%3);
  return ret;
 };
}
module.exports={install};
