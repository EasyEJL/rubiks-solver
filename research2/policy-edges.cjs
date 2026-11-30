'use strict';
const {internals:{CubieCube,moveCube}}=require('../vendor/min2phase.cjs');
// Follow all twelve edge flips together with the locations and labels of
// four designated slice edges. Only the 16 symmetries that preserve their
// axis are used. The conjugation's affine flip offset depends on the slice.
function build(t,deep=17) {
  const ct=2048,cp=11880,syms=16,a=new CubieCube(),b=new CubieCube(),c=new CubieCube(),r=new CubieCube(),e0=new CubieCube(),e1=new CubieCube();
  const perms=[];
  function gen(prefix){if(prefix.length===4){perms.push(prefix);return;}for(let i=0;i<4;i++)if(!prefix.includes(i))gen(prefix.concat(i));}
  gen([]);
  const order=new Uint8Array(256);
  perms.forEach((p,i)=>order[p.reduce((r,v)=>4*r+v,0)]=i);
  function sc(x){
    let bits=0;for(let i=0;i<12;i++){const id=x.ea[i]&15;if(id>=8)bits=bits*4+id-8;}
    return x.getSlice()*24+order[bits];
  }
  function set(x,v){
    x.setSlice(v/24|0);const p=perms[v%24];let z=0;
    for(let i=0;i<12;i++)if((x.ea[i]&15)>=8)x.ea[i]=(x.ea[i]&0xf0)|8|p[z++];
  }
  function conj(x,g,y){CubieCube.EdgeConjugate(x,g,y);return y;}
  const map=t.flip.symmetries,cls=new Int16Array(cp).fill(-1),sym=new Uint8Array(cp),offset=new Uint16Array(cp),reps=[];
  a.setFlip(0);
  for(let i=0;i<cp;i++){
    if(cls[i]>=0)continue;
    set(a,i);const ci=reps.length;reps.push(i);
    for(let g=0;g<syms;g++){
      const j=sc(conj(a,g,b));if(cls[j]>=0)continue;
      cls[j]=ci;
      set(c,j);c.setFlip(0);
      for(let gg=0;gg<syms;gg++)if(sc(conj(c,gg,r))===i){sym[j]=gg;offset[j]=r.getFlip();break;}
    }
  }
  if(cls.some(v=>v<0))throw Error('unmapped edges');
  function proj(x){const p=sc(x);return cls[p]*ct+(map[x.getFlip()*16+sym[p]]^offset[p]);}
  const row=new Array(reps.length),maps=new Map(),fm=t.flip.moves;
  for(let j=0;j<reps.length;j++){
    a.setFlip(0);set(a,reps[j]);row[j]=[];
    for(let m=0;m<18;m++){
      CubieCube.EdgeMult(a,moveCube[m],b);const np=sc(b),to=cls[np]*ct,s=sym[np],o=offset[np],u=(m*syms+s)*ct+o;
      let f=maps.get(u);if(!f){f=new Uint16Array(ct);for(let i=0;i<ct;i++)f[i]=map[fm[i*18+m]*16+s]^o;maps.set(u,f);}
      row[j].push({to,f});
    }
  }
  const n=ct*reps.length,hist=[];
  let before=new Float64Array(n),last=new Float64Array(n),next=new Float64Array(n);
  last[proj(new CubieCube())]=1;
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
  function rank(c,d){
    e0.init(c.ca,c.ea);e1.invFrom(c);let s=0;
    for(const x of [e0,e1]){
      for(let axis=0;axis<3;axis++){s+=hist[d][proj(x)];if(axis<2)x.URFConjugate();}
    }
    return s/12;
  }
  return {rank,rows:reps.length,lookups:maps.size,proj,hist};
}
module.exports={build};
