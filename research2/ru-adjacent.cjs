'use strict';
const engine = require('../vendor/min2phase.cjs');
const {CubieCube,moveCube}=engine.internals;
const moves=Array.from({length:18},(_,k)=>k), tokens=[...'URFDLB'].flatMap(f=>[f,f+'2',f+"'"]);
const successors=Array.from({length:7},(_,prev)=>moves.filter(m=>prev===6||(m/3|0)!==prev&&(m/3|0)!==prev-3));
const invert=m=>m+2-2*(m%3);
function inverse(word){return word.slice().reverse().map(invert);}
function decode(code){let w=[];while(code>1){w.push(code%18);code=code/18|0;}return w.reverse();}
function wordLength(code){return code<2?0:code<324?1:code<5832?2:code<104976?3:code<1889568?4:code<34012224?5:6;}
function multiply(a,b,out=new CubieCube()){CubieCube.CornMult(a,b,out);CubieCube.EdgeMult(a,b,out);return out;}
function cubeFor(w){let a=new CubieCube(),b=new CubieCube();for(const m of w){multiply(a,moveCube[m],b);[a,b]=[b,a];}return a;}
const encode=c=>String.fromCharCode(...c.ca,...c.ea);
function action(q){
 const c=new Uint8Array(24),e=new Uint8Array(24);
 for(let j=0;j<8;j++)for(let o=0;o<3;o++)c[(q.ca[j]&7)*3+o]=j*3+((o+(q.ca[j]>>4))%3);
 for(let j=0;j<12;j++)for(let o=0;o<2;o++)e[(q.ea[j]&15)*2+o]=j*2+(o^(q.ea[j]>>4));
 const ce=new Uint16Array(576),ee=new Uint16Array(576);
 for(let a=0;a<24;a++)for(let b=0;b<24;b++){ce[24*a+b]=24*c[a]+e[b];ee[24*a+b]=24*e[a]+e[b];}
 return {c,e,ce,ee};
}
function bank(rad){
 const steps=[new Uint16Array(576*18),new Uint16Array(576*18),new Uint8Array(24*18)];
 for(const m of moves){const t=action(moveCube[m]);for(const [k,tab] of [t.ce,t.ee,t.e].entries())for(let j=0;j<tab.length;j++)steps[k][j*18+m]=tab[j];}
 const [ce,ee,e]=steps, root=[6*3*24+6*2,7*2*24+10*2,2*3*24+2*2,3*2];
 const count1=new Uint32Array(576*576+1),count2=new Uint32Array(576*24+1);
 function visit(fn){
  function go(a,b,c,d,code,depth,last){
   fn(a,b,c,d,code,depth);if(depth===rad)return;
   for(const m of successors[last])go(ce[a*18+m],ee[b*18+m],ce[c*18+m],e[d*18+m],18*code+m,depth+1,m/3|0);
  }
  go(...root,1,0,6);
 }
 visit((a,b,c,d)=>{count1[a*576+b+1]++;count2[c*24+d+1]++;});
 function cumul(arr){for(let n=1;n<arr.length;n++)arr[n]+=arr[n-1];return arr;}
 cumul(count1);cumul(count2);const n=count1[count1.length-1];
 const first=new Uint32Array(n),tmpWord=new Uint32Array(n),ctr2=count2.slice(),ctr1=count1.slice();
 const na=630000; // upper bound on the canonical five-ply ball
 const acode=new Uint32Array(na),a1=new Uint16Array(na),a2=new Uint16Array(na),a3=new Uint16Array(na),a4=new Uint8Array(na);let an=0;
 visit((a,b,c,d,code,depth)=>{
  const ix=ctr2[c*24+d]++;first[ix]=a*576+b;tmpWord[ix]=code;
  if(depth<=5){a1[an]=a;a2[an]=b;a3[an]=c;a4[an]=d;acode[an++]=code;}
 });
 if(an>na)throw Error('outer shell overflow '+an);
 const second=new Uint16Array(n),words=new Uint32Array(n);
 for(let sk=0;sk<count2.length-1;sk++)for(let i=count2[sk];i<count2[sk+1];i++){
  const pos=ctr1[first[i]]++;second[pos]=sk;words[pos]=tmpWord[i];
 }
 return {count1,second,words,acode,a1,a2,a3,a4,an,rad};
}
function orientations(triple=false){
 const list=[],seen=new Set(),allowed=triple?[0,1,2]:[1,2];
 for(let u=0;u<3;u++)for(let s=0;s<16;s++){
  function transform(c){const a=new CubieCube().init(c.ca,c.ea),b=new CubieCube();for(let t=0;t<u;t++)a.URFConjugate();CubieCube.CornConjugate(a,s,b);CubieCube.EdgeConjugate(a,s,b);return b;}
  const back=new Uint8Array(18);for(const m of moves){const j=moveCube.findIndex(y=>y.isEqual(transform(moveCube[m])));if(j<0)throw Error('sym');back[j]=m;}
  const id=allowed.map(f=>back[3*f]/3|0).sort().join(',');
  if(!seen.has(id)){seen.add(id);list.push({transform,back,id});}
 }return list;
}
function middle(radius,faces=[1,2]){
 const dict=new Map();const next=Array.from({length:7},(_,prev)=>successors[prev].filter(m=>faces.includes(m/3|0)));
 const stack=Array.from({length:radius+1},()=>new CubieCube());
 function go(depth,last,code){
  const q=stack[depth],key=encode(q);if(!dict.has(key)||dict.get(key).length>depth)dict.set(key,{code,length:depth});
  if(depth===radius)return;
  for(const m of next[last]){multiply(q,moveCube[m],stack[depth+1]);go(depth+1,m/3|0,code*18+m);}
 }
 go(0,6,1);return dict;
}
function build(radius=6,mid=8){
 engine.initFull();const book=bank(radius),dict=middle(mid),views=orientations();
 function search(facelets,inc,options={}){
  const {count1,second,words,acode,a1,a2,a3,a4,an}=book;
  const orig=new CubieCube();orig.fromFacelet(facelets);let best=inc,pairs=0,hits=0,checks=0;
  const origIdentity=new CubieCube();
  for(const {transform,back} of views.slice(0,options.views??12)){
   const base=transform(orig),extras=options.extra??[[]];
   for(const pre of extras){
    const g=multiply(base,cubeFor(pre)),act=action(g),{ce,ee,e}=act;
    for(let k=0;k<an;k++){
     const primary=ce[a1[k]]*576+ee[a2[k]],secondary=ce[a3[k]]*24+e[a4[k]];
     let lo=count1[primary],end=count1[primary+1],hi=end;
     while(lo<hi){const m=(lo+hi)>>>1;if(second[m]<secondary)lo=m+1;else hi=m;}
     if(lo===end||second[lo]!==secondary)continue;
     const left=decode(acode[k]),x=multiply(cubeFor(left),g);
     for(;lo<end&&second[lo]===secondary;lo++){
      pairs++;const right=decode(words[lo]),remaining=best.length-1-(left.length+pre.length+right.length);
      if(remaining<0)continue;
      checks++;const y=multiply(x,cubeFor(inverse(right))),match=dict.get(encode(y));
      if(!match||match.length>remaining)continue;
      hits++;const full=[...pre,...inverse(right),...inverse(decode(match.code)),...left].map(m=>back[m]);
      if(!multiply(orig,cubeFor(full)).isEqual(origIdentity))throw Error('join state orientation mismatch');
      best=full.map(m=>tokens[m]);if(best.length<=14)return {moves:best,pairs,hits,checks};
     }
    }
   }
  }
  return {moves:best,pairs,hits,checks};
 }
 return {search,book,views,dict};
}
module.exports={build,bank,action,decode,wordLength,orientations,cubeFor,multiply,middle,encode,inverse};

