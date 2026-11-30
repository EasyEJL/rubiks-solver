'use strict';
const {internals:{CubieCube,moveCube}}=require('../vendor/min2phase.cjs');
// Conjugating a corner state relabels and optionally reverses its twists.
// For a fixed corner permutation the remaining dependence is an element-wise
// addition in Z/3, so a small affine map replaces a raw 88,179,840-row table.
function build(t,deep=17){
  const ct=2187,cp=40320,syms=48,a=new CubieCube(),b=new CubieCube(),c=new CubieCube(),q=new CubieCube(),r=new CubieCube();
  function conj(x,g,out){
    CubieCube.CornConjugate(x,g%16,out);
    for(let i=0;i<(g/16|0);i++){CubieCube.CornMult(CubieCube.urf2,out,q);CubieCube.CornMult(q,CubieCube.urf1,out);}
    return out;
  }
  const map=new Uint16Array(syms*ct);
  for(let i=0;i<ct;i++){a.setTwst(i);for(let g=0;g<syms;g++)map[g*ct+i]=conj(a,g,b).getTwst();}
  const adds=new Uint16Array(81*81);
  for(let i=0;i<81;i++)for(let j=0;j<81;j++){
    let x=i,y=j,v=0;for(let z=1;z<81;z*=3){v+=((x%3+y%3)%3)*z;x=x/3|0;y=y/3|0;}adds[i*81+j]=v;
  }
  function add(x,y){return adds[(x/81|0)*81+(y/81|0)]*81+adds[x%81*81+y%81];}
  const cls=new Int16Array(cp).fill(-1),sym=new Uint8Array(cp),offset=new Uint16Array(cp),reps=[];
  a.setTwst(0);
  for(let i=0;i<cp;i++){
    if(cls[i]>=0)continue;
    a.setCPerm(i);const ci=reps.length;reps.push(i);
    for(let g=0;g<syms;g++){
      const j=conj(a,g,b).getCPerm();if(cls[j]>=0)continue;
      cls[j]=ci;
      c.setCPerm(j);c.setTwst(0);
      for(let gg=0;gg<syms;gg++)if(conj(c,gg,r).getCPerm()===i){sym[j]=gg;offset[j]=r.getTwst();break;}
    }
  }
  if(cls.some(v=>v<0))throw Error('unmapped corner');
  function proj(x){const p=x.getCPerm();return cls[p]*ct+add(offset[p],map[sym[p]*ct+x.getTwst()]);}
  const row=new Array(reps.length),maps=new Map(),ctm=t.twist.moves;
  for(let j=0;j<reps.length;j++){
    a.setTwst(0);a.setCPerm(reps[j]);row[j]=[];
    for(let m=0;m<18;m++){
      CubieCube.CornMult(a,moveCube[m],b);const np=b.getCPerm(),to=cls[np]*ct,s=sym[np]*ct,o=offset[np],u=(m*syms*ct+s+o);
      let f=maps.get(u);if(!f){f=new Uint16Array(ct);for(let i=0;i<ct;i++)f[i]=add(o,map[s+ctm[i*18+m]]);maps.set(u,f);}
      row[j].push({to,f});
    }
  }
  const n=ct*reps.length,hist=[];
  let before=new Float64Array(n),last=new Float64Array(n),next=new Float64Array(n);
  last[0]=1;
  for(let d=1;d<=deep;d++){
    const skip=d===1?0:2,back=d===2?18:d>2?15:0,rate=Math.log(18*15**(d-1)/(ct*cp)),h=new Int8Array(n);
    for(let j=0;j<row.length;j++){
      const base=j*ct;
      for(let i=0;i<ct;i++)next[base+i]=-skip*last[base+i]-back*before[base+i];
      for(const {to,f} of row[j])for(let i=0;i<ct;i++)next[base+i]+=last[to+f[i]];
      for(let i=0;i<ct;i++){
        const v=Math.max(0,next[base+i]);next[base+i]=v;h[base+i]=Math.max(-127,Math.min(127,Math.round((Math.log(Math.max(1e-40,v))-rate)*12)));
      }
    }
    hist[d]=h;
    [before,last,next]=[last,next,before];
  }
  return {rank:(cube,d)=>hist[d][proj(cube)]/12,rows:reps.length,lookups:maps.size,proj,hist};
}
module.exports={build};
