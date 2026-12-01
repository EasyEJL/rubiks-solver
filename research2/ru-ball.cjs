'use strict';
// Full solved ball, modulo all spatial symmetries. The bucket index is a
// hash only. Every returned word must replay the entire input cubie state.
const phase=require('../vendor/min2phase.cjs');
const {CubieCube,moveCube}=phase.internals;
const {cubeFor,multiply,decode,inverse}=require('./ru-adjacent.cjs');
const moves=Array.from({length:18},(_,i)=>i);
function symmetries(){
 const syms=[];
 for(let u=0;u<3;u++)for(let s=0;s<16;s++){
  const a=new CubieCube();
  function transform(c,b){
   for(let i=0;i<8;i++)a.ca[i]=c.ca[i];for(let i=0;i<12;i++)a.ea[i]=c.ea[i];
   for(let t=0;t<u;t++)a.URFConjugate();
   CubieCube.CornConjugate(a,s,b);CubieCube.EdgeConjugate(a,s,b);
   return b;
  }
  const q=new CubieCube(),img=moves.map(m=>{transform(moveCube[m],q);return moveCube.findIndex(x=>x.isEqual(q));});
  syms.push({transform,img});
 }
 for(const s of syms)s.inv=syms.findIndex(r=>s.img.every((v,m)=>r.img[v]===m));
 return syms;
}
function canonicalCorner(syms){
 const v=new CubieCube(),w=new CubieCube(),lists=Array.from({length:40320},()=>[]),classes=new Uint16Array(40320);
 let classN=0;
 for(let cp=0;cp<40320;cp++)if(!lists[cp].length){
  v.setCPerm(cp);
  for(const s of syms){
   s.transform(v,w);const ix=w.getCPerm();lists[ix].push(s.inv);classes[ix]=classN;
  }classN++;
 }
 const offsets=new Uint32Array(40321),symList=new Uint8Array(lists.reduce((n,l)=>n+l.length,0));
 for(let cp=0;cp<40320;cp++){offsets[cp+1]=offsets[cp]+lists[cp].length;symList.set(lists[cp],offsets[cp]);}
 const steps=new Uint16Array(40320*18);for(let cp=0;cp<40320;cp++){
  v.setCPerm(cp);for(let m=0;m<18;m++){CubieCube.CornMult(v,moveCube[m],w);steps[cp*18+m]=w.getCPerm();}
 }
 return {classes,offsets,symList,steps,classN};
}
function fingerprints(syms,canon){
 // Zobrist contributions include permutation and orientation of every edge,
 // plus every corner twist. The canonical permutation orbit is mixed in.
 const eco=new Uint32Array(48*12*32),cco=new Uint32Array(48*8*48);
 let rng=670139;function random(){rng=(rng^(rng<<13))>>>0;rng^=rng>>>17;rng^=rng<<5;return rng>>>0;}
 const ze=Array.from({length:12},()=>Uint32Array.from({length:32},random)),zc=Array.from({length:8},()=>Uint32Array.from({length:48},random));
 const q=new CubieCube(),r=new CubieCube();
 for(let k=0;k<syms.length;k++)for(const [dims,field] of [[8,'ca'],[12,'ea']]){
  const arr=q[field],t=syms[k],dest=new Uint8Array(dims),cn=dims===8,oriN=cn?3:2;
  for(let p=0;p<dims;p++){
   const poss=[];
   for(let n=1;n<=2;n++){
    const other=(p+n)%dims;arr[p]=other;arr[other]=p;t.transform(q,r);poss.push(r[field].map((v,i)=>(v&15)!==i?i:-1).filter(i=>i>=0));arr[p]=p;arr[other]=other;
   }
   dest[p]=poss[0].find(i=>poss[1].includes(i));
  }
  for(let p=0;p<dims;p++)for(let id=0;id<dims;id++)for(let ori=0;ori<oriN;ori++){
   arr[id]=p;arr[p]=id|(ori<<4);t.transform(q,r);
   const val=r[field][dest[p]];
   if((val&15)!==dest[id])throw Error('spatial identity transform');
   if(cn)cco[(k*8+p)*48+arr[p]]=zc[dest[p]][val];else eco[(k*12+p)*32+arr[p]]=ze[dest[p]][val];
   arr[id]=id;arr[p]=p;
  }
 }
 const {offsets,symList,classes}=canon;
 function key(q,cp){
  let best=0xffffffff;const ca=q.ca,ea=q.ea;
  for(let i=offsets[cp],end=offsets[cp+1];i<end;i++){
   const sym=symList[i],c=sym*384,e=sym*384;
   const h=(cco[c+ca[0]]^cco[c+48+ca[1]]^cco[c+96+ca[2]]^cco[c+144+ca[3]]^cco[c+192+ca[4]]^cco[c+240+ca[5]]^cco[c+288+ca[6]]^cco[c+336+ca[7]]^
    eco[e+ea[0]]^eco[e+32+ea[1]]^eco[e+64+ea[2]]^eco[e+96+ea[3]]^eco[e+128+ea[4]]^eco[e+160+ea[5]]^eco[e+192+ea[6]]^eco[e+224+ea[7]]^eco[e+256+ea[8]]^eco[e+288+ea[9]]^eco[e+320+ea[10]]^eco[e+352+ea[11]])>>>0;
   if(h<best)best=h;
  }
  return (best^Math.imul(classes[cp],0x9e3779b1))>>>0;
 }
 return key;
}
function language(syms){
 const groups=[],lookup=new Map();
 function ensure(stab,prev){
  const id=stab.join(',')+'/'+prev;if(lookup.has(id))return lookup.get(id);
  const n=groups.length;groups.push([]);lookup.set(id,n);
  for(let m=0;m<18;m++){
   const f=m/3|0;if(prev!==6&&(f===prev||f===prev-3)||stab.some(s=>syms[s].img[m]<m))continue;
   groups[n].push([m,ensure(stab.filter(s=>syms[s].img[m]===m),f)]);
  }
  return n;
 }
 ensure(syms.map((_,i)=>i),6);return groups;
}
function build(radius=7){
 phase.initFull();const syms=symmetries(),canon=canonicalCorner(syms),key=fingerprints(syms,canon),groups=language(syms);
 const counts=Array(radius+1).fill(0),bits=radius>=7?22:radius===6?19:radius===5?16:13,mask=(1<<bits)-1;
 const hash=new Uint32Array(mask+1),words=new Uint32Array(mask+1),stack=Array.from({length:radius+1},()=>new CubieCube());
 const bloom=radius===8?new Uint32Array(1<<23):null; const bmask=(1<<28)-1; function fbits(k){const j=Math.imul(k^(k>>>16),0x85ebca6b)>>>0;return j^(j>>>13);} function visit(depth,last,cp,code){
  const q=stack[depth],k=key(q,cp);let i=k&mask;
  if(bloom){const ia=k&bmask,ib=fbits(k)&bmask;bloom[ia>>>5]|=1<<(ia&31);bloom[ib>>>5]|=1<<(ib&31);} if(depth===8){counts[depth]++;return;} while(words[i])i=(i+1)&mask;
  words[i]=code;hash[i]=k;counts[depth]++;
  if(depth===radius)return;
  const r=stack[depth+1];
  for(const [m,g] of groups[last]){multiply(q,moveCube[m],r);visit(depth+1,g,canon.steps[18*cp+m],code*18+m);}
 }
 visit(0,0,0,1);
 function find7(q,cp,bound){
  const k=key(q,cp);let best=null;
  for(let i=k&mask;words[i];i=(i+1)&mask){
   if(hash[i]!==k)continue;
   const w=decode(words[i]);if(w.length>bound||(best&&w.length>=best.length))continue;
   for(const s of syms){
    const mapped=w.map(m=>s.img[m]);
    if(cubeFor(mapped).isEqual(q)){best=inverse(mapped);break;}
   }
  }
  return best;
 }
  const trial=new CubieCube();
 function maybe8(q,cp){const k=key(q,cp),ia=k&bmask,ib=fbits(k)&bmask;return (bloom[ia>>>5]&(1<<(ia&31)))&&(bloom[ib>>>5]&(1<<(ib&31)));}
 function find(q,cp=q.getCPerm(),bound=radius){
  if(bound<=7||!bloom)return find7(q,cp,bound);
  if(!maybe8(q,cp))return null;
  const direct=find7(q,cp,7);if(direct)return direct;
  for(let m=0;m<18;m++){
   multiply(q,moveCube[m],trial);const w=find7(trial,canon.steps[18*cp+m],7);
   if(w)return [m,...w];
  }return null;
 }
 return {counts,find,canon,hash,words,syms,key,radius,maybe8};
}
module.exports={build};

