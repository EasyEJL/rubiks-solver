'use strict';

// Finite random-walk heat on component quotients of Kociemba's first-phase
// coordinate. The unrestricted no-same-face walk is cube-symmetric, so we
// compute a value per orbit, not per raw pair. Values are path counts for a
// particular target, never inflated by its orbit size.
const {internals:{CubieCube}}=require('../vendor/min2phase.cjs');
function flipSyms(tables) {
  const a=new CubieCube(),b=new CubieCube(),out=[];
  for(let g=0;g<16;g++) {
    let valid=true;
    for(let s=0;s<495 && valid;s++){
      a.setSlice(s);CubieCube.EdgeConjugate(a,g,b);valid=b.getFlip()===0;
    }
    if(valid)out.push(g);
  }
  return out;
}
function pairs(a,na,b,nb,syms) {
  const coord=new Int32Array(na*nb).fill(-1),representatives=[];
  for(let raw=0;raw<coord.length;raw++){
    if(coord[raw]>=0)continue;
    const row=representatives.length,ac=raw/nb|0,bc=raw%nb;
    representatives.push(raw);
    for(const g of syms)coord[a.symmetries[ac*16+g]*nb+b.symmetries[bc*16+g]]=row;
  }
  const move=new Int32Array(representatives.length*18);
  for(let row=0;row<representatives.length;row++){
    const raw=representatives[row],ac=raw/nb|0,bc=raw%nb;
    for(let m=0;m<18;m++)move[row*18+m]=coord[a.moves[ac*18+m]*nb+b.moves[bc*18+m]];
  }
  return {coord,move,nb,population:coord.length};
}
function flipSlice(t) {
  const n=64430,coord=new Int32Array(t.classOf.length),rep=new Int32Array(n);
  for(let raw=0;raw<coord.length;raw++){coord[raw]=t.classOf[raw]>>>4;rep[coord[raw]]=raw;}
  const move=new Int32Array(n*18);
  for(let i=0;i<n;i++){
    const raw=rep[i],f=raw&2047,s=raw>>>11;
    for(let m=0;m<18;m++)move[i*18+m]=coord[(t.slice.moves[s*18+m]<<11)+t.flip.moves[f*18+m]];
  }
  return {coord,move,nb:2048,population:coord.length};
}
function heat(graph, maxDepth=17,goal=graph.coord[0]) {
  const {move,coord,population}=graph,n=move.length/18, hist=[];
  let prior=new Float64Array(n),prev=new Float64Array(n),next=new Float64Array(n);
  prev[goal]=1;
  for(let depth=1;depth<=maxDepth;depth++){
    // A face's three nonidentity turns form one clique. Extending a reduced
    // walk on the same face either cancels its last turn or folds onto one of
    // two other powers. Subtract exactly those extensions.
    const skip=depth===1?0:2,back=depth===2?18:depth>2?15:0;
    const logRate=Math.log(18*15**(depth-1)/population),h=new Int16Array(n);
    for(let i=0;i<n;i++){
      let v=0,off=i*18;
      for(let m=0;m<18;m++)v+=prev[move[off+m]];
      v-=skip*prev[i]+back*prior[i];
      next[i]=Math.max(0,v);
      h[i]=Math.round(256*Math.max(-28,Math.log(Math.max(1e-40,v))-logRate));
    }
    hist[depth]=h;
    [prior,prev,next]=[prev,next,prior];
  }
  return {hist,coord,rows:n};
}

function build(t,twistFlip=true,maxDepth=17){
  const syms=Array.from({length:16},(_,i)=>i),hfs=heat(flipSlice(t),maxDepth),
   hts=heat(pairs(t.twist,2187,t.slice,495,syms),maxDepth),
   htf=twistFlip?heat(pairs(t.twist,2187,t.flip,2048,flipSyms(t)),maxDepth):null;
  function values(tw,fl,sl,d) {
    return [hfs.hist[d][hfs.coord[(sl<<11)+fl]],hts.hist[d][hts.coord[tw*495+sl]],
      htf?htf.hist[d][htf.coord[(tw<<11)+fl]]:0];
  }
  return {hfs,hts,htf,values};
}
module.exports={build,heat};
