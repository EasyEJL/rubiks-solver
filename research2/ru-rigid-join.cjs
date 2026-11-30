'use strict';
const phase=require('../vendor/min2phase.cjs'),{CubieCube,moveCube}=phase.internals;
const {multiply,cubeFor,decode,inverse}=require('./ru-adjacent.cjs');
const {ids,mat,rotate}=require('./ru-rigid.cjs');
const geometry=require('./rotation-features.cjs'),invrot=geometry.relative.map(r=>r[0]);
const names=[...'URFDLB'].flatMap(f=>[f,f+'2',f+"'"]);
const inv=m=>m+2-2*(m%3);
const next=Array.from({length:7},(_,p)=>Array.from({length:18},(_,i)=>i).filter(m=>p===6||(m/3|0)!==p&&(m/3|0)!==p-3));
const patterns=[[0,1,8,10],[0,8,9,13],[0,2,9,18],[0,1,9,10],[0,8,9,14],[0,1,8,9],[0,8,9,12],[0,2,8,18]];
function shapeOf(pattern){
 const order=[],diff=new Uint8Array(24*24);
 for(let a=0;a<24;a++)for(let b=0;b<24;b++)diff[a*24+b]=mat[b][invrot[a]];
 const reference=new Uint8Array(24*24);
 for(let g=0;g<24;g++){
  order.push(pattern.map(k=>rotate[g][k]));
  for(let a=0;a<24;a++)reference[g*24+a]=mat[a][g];
 }
 return function signatures(raw,out){
  for(let g=0;g<24;g++){
   const p=order[g],anchor=raw[p[0]],a=anchor*24;
   const four=((reference[24*g+anchor]*24+diff[a+raw[p[1]]])*24+diff[a+raw[p[2]]])*24+diff[a+raw[p[3]]];out[g]=p.length===4?four:four*24+diff[a+raw[p[4]]];
  }
 };
}
function wordBank(radius=5){
 const counts=[1,19,262,3502,46756,624124],n=counts[radius],raw=new Uint8Array(n*20),bc=new Uint8Array(n*8),be=new Uint8Array(n*12),code=new Uint32Array(n),length=new Uint8Array(n);
 const rstack=Array.from({length:radius+1},()=>new CubieCube()),bstack=Array.from({length:radius+1},()=>new CubieCube()),tmp=new Uint8Array(20);
 let idx=0;
 function visit(d,last,w){
  const ix=idx++;raw.set(ids(bstack[d],tmp),20*ix);bc.set(rstack[d].ca,8*ix);be.set(rstack[d].ea,12*ix);code[ix]=w;length[ix]=d;
  if(d===radius)return;for(const m of next[last]){
   multiply(moveCube[inv(m)],bstack[d],bstack[d+1]);multiply(rstack[d],moveCube[m],rstack[d+1]);visit(d+1,m/3|0,18*w+m);
  }
 }visit(0,6,1);if(idx!==n)throw Error('word bank size '+idx);
 return {n,raw,bc,be,code,length};
}
function indexFor(bank,id){
 const pattern=Array.isArray(id)?id:patterns[id],fn=shapeOf(pattern),off=new Uint32Array(24**pattern.length+1),keys=new Uint32Array(bank.n*24),sig=new Uint32Array(24),tmp=new Uint8Array(20);
 for(let i=0;i<bank.n;i++){
  for(let j=0;j<20;j++)tmp[j]=bank.raw[i*20+j];
  fn(tmp,sig);for(let g=0;g<24;g++){const k=sig[g];off[k+1]++;keys[24*i+g]=k;}
 }
 for(let k=1;k<off.length;k++)off[k]+=off[k-1];
 const offsets=off.slice(),list=new Uint32Array(keys.length);
 for(let i=0;i<bank.n;i++)for(let g=0;g<24;g++)list[offsets[keys[i*24+g]]++]=i;
 return {fn,off,list};
}
function build(table,ball,opts){
 const opt={shapes:[0],filter:17,stop:14,width:5,beam:550,roots:800,bucket:6000,quota:2000000,reverse:false,...opts};
 const bank=wordBank(),indexes=(opt.pattern?[opt.pattern]:opt.shapes).map(i=>indexFor(bank,i));
 const heat=opt.flat?null:require('./policy-local.cjs').build(opt.local||'star,pair+');
 function prefixes(c){
  let layer=[{word:1,full:c,last:6}];const q=new CubieCube();
  for(let d=1;d<=opt.width;d++){
   const a=[];for(const p of layer)for(const m of next[p.last]){multiply(p.full,moveCube[m],q);a.push({parent:p,m,score:heat(q,17-d)});}
   a.sort((x,y)=>y.score-x.score);a.length=Math.min(a.length,d===opt.width?opt.roots:opt.beam);
   layer=a.map(({parent,m})=>({word:18*parent.word+m,last:m/3|0,full:multiply(parent.full,moveCube[m])}));
  }return layer;
 }
 const scores=new Uint32Array(24),angles=new Uint8Array(20),q=new CubieCube(),x=new CubieCube(),seen=new Uint32Array(bank.n);
 let serial=0;
 function search(face,inc){
  let best=inc,checks=0,pairs=0,eligible=0;
  if(inc.length<=opt.filter)return {moves:inc,nodes:0,checks,pairs,eligible};
  const orig=new CubieCube();orig.fromFacelet(face);
  for(let d=0;d<(opt.reverse?2:1);d++){
   const base=d?new CubieCube().invFrom(orig):orig;
   const bcand=new CubieCube(),invLeft=new CubieCube();
   function* allRoots(){
    let ix=0;const stride=239621;
    for(let j=0;j<Math.min(opt.roots,bank.n);j++){
     ix+=stride;if(ix>=bank.n)ix-=bank.n;if(bank.length[ix]!==opt.width)continue;
     for(let p=0;p<8;p++)bcand.ca[p]=bank.bc[ix*8+p];for(let p=0;p<12;p++)bcand.ea[p]=bank.be[ix*12+p];
     invLeft.invFrom(bcand);yield {word:bank.code[ix],x:multiply(invLeft,base,x)};
    }
   }
   const roots=opt.flat?allRoots():prefixes(new CubieCube().invFrom(base));
   let sideChecks=0;for(const root of roots){
    if(!opt.flat)x.invFrom(root.full);ids(x,angles);serial++;
    for(const {fn,off,list} of indexes){
     fn(angles,scores);
     for(let i=0;i<24;i++){
      const k=scores[i],begin=off[k],end=off[k+1],count=end-begin;pairs+=count;
      if(opt.maxBucket&&count>opt.maxBucket)continue;const stride=Math.max(1,Math.ceil(count/opt.bucket));
      for(let j=begin+(root.word%stride);j<end;j+=stride){
       const b=list[j];if(seen[b]===serial)continue;seen[b]=serial;
       const remaining=Math.min(7,best.length-1-bank.length[b]-opt.width);if(remaining<0)continue;
       const cb=b*8,eb=b*12,xc=x.ca,xe=x.ea;
       for(let p=0;p<8;p++){const v=bank.bc[cb+p],a=xc[v&7];q.ca[p]=(a&7)|((((a>>4)+(v>>4))%3)<<4);}
       for(let p=0;p<12;p++){const v=bank.be[eb+p];q.ea[p]=xe[v&15]^(v&16);}
       checks++;sideChecks++;const sol=ball.find(q,q.getCPerm(),remaining);
       if(sol){
        let w=decode(bank.code[b]).concat(sol,inverse(decode(root.word)));if(d)w=inverse(w);
        if(!multiply(orig,cubeFor(w)).isEqual(new CubieCube()))throw Error('invalid rigid join');
        if(w.length<best.length)best=w.map(m=>names[m]);
        if(best.length<=opt.stop)return {moves:best,nodes:checks,checks,pairs,eligible};
       }
       if(sideChecks>=opt.quota)break;
      }
      if(sideChecks>=opt.quota)break;
     }
     if(sideChecks>=opt.quota)break;
    }
    if(sideChecks>=opt.quota)break;eligible++;
   }
  }return {moves:best,nodes:checks,checks,pairs,eligible};
 }
 return {search,bank,indexes};
}
module.exports={build,wordBank,indexFor,shapeOf};

