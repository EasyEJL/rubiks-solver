'use strict';
const engine=require('../vendor/min2phase.cjs');
const {CubieCube,moveCube}=engine.internals;
const {orientations,action,cubeFor,multiply,decode,inverse}=require('./ru-adjacent.cjs');
const moves=Array.from({length:18},(_,k)=>k),tokens=[...'URFDLB'].flatMap(f=>[f,f+'2',f+"'"]);
const next=Array.from({length:7},(_,p)=>moves.filter(m=>p===6||(m/3|0)!==p&&(m/3|0)!==p-3));
const shape=13824;
function singles(q){
 const c=new Uint8Array(24),e=new Uint8Array(24);
 for(let j=0;j<8;j++)for(let o=0;o<3;o++)c[(q.ca[j]&7)*3+o]=j*3+((o+(q.ca[j]>>4))%3);
 for(let j=0;j<12;j++)for(let o=0;o<2;o++)e[(q.ea[j]&15)*2+o]=j*2+(o^(q.ea[j]>>4));
 return {c,e};
}
function mapShape(x,y,z){
 const t=new Uint16Array(shape);
 for(let a=0;a<24;a++)for(let b=0;b<24;b++)for(let c=0;c<24;c++)t[(24*a+b)*24+c]=(24*x[a]+y[b])*24+z[c];
 return t;
}
function outerBank(radius=6){
 const t1=new Uint16Array(576*18),t2=new Uint16Array(576*18),p1=new Uint16Array(shape*18),p2=new Uint16Array(shape*18);
 for(const m of moves){const s=action(moveCube[m]),a=mapShape(s.c,s.e,s.e),b=mapShape(s.c,s.c,s.c);
  for(let j=0;j<576;j++){t1[18*j+m]=s.ce[j];t2[18*j+m]=s.ee[j];}
  for(let j=0;j<shape;j++){p1[18*j+m]=a[j];p2[18*j+m]=b[j];}
 }
 const base=[6*3*24+6*2,7*2*24+10*2,(2*3*24+2*2)*24+3*2,(0*3*24+4*3)*24+1*3];
 const offsets=new Uint32Array(576*576+1),stack=Array.from({length:7},()=>new CubieCube()),qi=new CubieCube();
 const first=next[6].filter(m=>m>=9);
 function walk(visit,fullA){
  function go(a,b,c,d,word,depth,last){
   visit(a,b,c,d,word,depth);
   if(depth===radius)return;
   for(const m of (depth?next[last]:first)){
    if(fullA&&depth<5)multiply(stack[depth],moveCube[m],stack[depth+1]);
    go(t1[18*a+m],t2[18*b+m],p1[18*c+m],p2[18*d+m],word*18+m,depth+1,m/3|0);
   }
  }go(...base,1,0,6);
 }
 let nA=0;walk((a,b,c,d,word,l)=>{offsets[a*576+b+1]++;if(l<=5)nA++;},false);
 for(let j=1;j<offsets.length;j++)offsets[j]+=offsets[j-1];
 const nB=offsets[offsets.length-1],bS1=new Uint16Array(nB),bS2=new Uint16Array(nB),bword=new Uint32Array(nB),write=offsets.slice();
 const acode=new Uint32Array(nA),a1=new Uint16Array(nA),a2=new Uint16Array(nA),alen=new Uint8Array(nA),ca=new Uint8Array(nA*24),ea=new Uint8Array(nA*24);
 let aN=0;walk((a,b,c,d,word,depth)=>{
  const pos=write[a*576+b]++;bS1[pos]=c;bS2[pos]=d;bword[pos]=(depth<<27)|word;
  if(depth>5)return;
  acode[aN]=word;a1[aN]=a;a2[aN]=b;alen[aN]=depth;
  qi.invFrom(stack[depth]);const ac=singles(qi);
  ca.set(ac.c,24*aN);ea.set(ac.e,24*aN);aN++;
 },true);
 return {nA,nB,offsets,bS1,bS2,bword,acode,a1,a2,alen,ca,ea};
}
function midBank(radius=8){
 const n=1+9*(6**radius-1)/5;
 const bits=Math.ceil(Math.log2(n*1.5)),mask=2**bits-1,keys=new Uint32Array(mask+1),heads=new Uint32Array(mask+1),words=new Uint32Array(n+1),links=new Uint32Array(n+1),lens=new Uint8Array(n+1);
 const m1=new Uint8Array(shape).fill(255),m2=new Uint8Array(shape).fill(255);
 const p1=new Uint16Array(shape*9),p2=new Uint16Array(shape*9);
 for(let m=0;m<9;m++){
  const s=action(moveCube[m]),t=mapShape(s.c,s.e,s.e),u=mapShape(s.c,s.c,s.c);
  for(let j=0;j<shape;j++){p1[9*j+m]=t[j];p2[9*j+m]=u[j];}
 }
 function index(key){
  let i=Math.imul((key^(key>>>13)),0x9e3779b1)>>>32-bits;
  while(heads[i]&&keys[i]!==key)i=(i+1)&mask;
  return i;
 }
 let count=0;
 function visit(a,b,depth,last,code){
  const key=a*shape+b,i=index(key);keys[i]=key;
  const id=++count;links[id]=heads[i];heads[i]=id;words[id]=code;lens[id]=depth;
  if(m1[a]>depth)m1[a]=depth;if(m2[b]>depth)m2[b]=depth;
  if(depth===radius)return;
  for(let m=0;m<9;m++)if((m/3|0)!==last)visit(p1[a*9+m],p2[b*9+m],depth+1,m/3|0,9*code+m);
 }
 visit((2*3*24+2*2)*24+3*2,(0*3*24+4*3)*24+1*3,0,6,1);
 if(count!==n)throw Error('mid capacity '+count+' versus '+n);
 return {heads,keys,words,links,lens,m1,m2,index,radius};
}
function decode9(code){const w=[];while(code>1){w.push(code%9);code=code/9|0;}return w.reverse();}
function build(radius=6,mid=7){
 engine.initFull();
 const outer=outerBank(radius),center=midBank(mid),views=orientations(true);
 const idCube=new CubieCube(),gInv=new CubieCube();
 const {offsets,bS1,bS2,bword,acode,alen,a1,a2,ca,ea,nA}=outer;
 const {m1,m2,index,heads,words,lens,links}=center;
 function search(facelets,inc,options={}){
  const orig=new CubieCube();orig.fromFacelet(facelets);
  let pairs=0,checks=0,hits=0,filtered=0,best=inc;
  for(const {transform,back} of views.slice(0,options.views??8)){
   const g=transform(orig),act=action(g);gInv.invFrom(g);
   const s=singles(gInv),gs1=mapShape(s.c,s.e,s.e),gs2=mapShape(s.c,s.c,s.c);
   for(let k=0;k<nA;k++){
    const start=24*k,remaining=best.length-1-alen[k],primary=act.ce[a1[k]]*576+act.ee[a2[k]];
    const low=offsets[primary],end=offsets[primary+1];pairs+=end-low;
    let left=null,x=null;
    for(let pos=low;pos<end;pos++){
     const r=Math.min(mid,remaining-(bword[pos]>>>27)),s1=gs1[bS1[pos]];
     const v1=(24*ca[start+((s1/576)|0)]+ea[start+((s1/24)|0)%24])*24+ea[start+s1%24];
     if(m1[v1]>r)continue;
     const s2=gs2[bS2[pos]],v2=(24*ca[start+(s2/576|0)]+ca[start+(s2/24|0)%24])*24+ca[start+s2%24];
     if(m2[v2]>r)continue;
     filtered++;
     const key=v1*shape+v2,i=index(key);
     for(let h=heads[i];h;h=links[h]){
      if(lens[h]>r)continue;
      checks++;
      if(!left){left=decode(acode[k]);x=multiply(cubeFor(left),g);}
      const right=decode(bword[pos]&0x7ffffff),central=decode9(words[h]);
      // central stores B * inverse(A*g), which is inverse(Y).
      const tail=[...inverse(right),...central];
      if(!multiply(x,cubeFor(tail)).isEqual(idCube))continue;
      const solution=[...tail,...left].map(m=>back[m]);
      if(!multiply(orig,cubeFor(solution)).isEqual(idCube))throw Error('wrong triple-face orientation');
      hits++;best=solution.map(m=>tokens[m]);if(best.length<=14)return {moves:best,hits,checks,pairs,filtered};
     }
    }
   }
  }
  return {moves:best,hits,checks,pairs,filtered};
 }
 return {book:{an:outer.nA,words:outer.bword},dict:{size:center.words.length-1},views,search,outer,center};
}
module.exports={build,outerBank,midBank,decode9};
