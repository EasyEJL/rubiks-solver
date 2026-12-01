'use strict';
const phase=require('../vendor/min2phase.cjs'),{CubieCube,moveCube}=phase.internals;
const {multiply,cubeFor,decode,inverse}=require('./ru-adjacent.cjs');
const {finisher}=require('./ru-endpoints.cjs');
const names=[...'URFDLB'].flatMap(f=>[f,f+'2',f+"'"]);
const next=Array.from({length:7},(_,p)=>Array.from({length:18},(_,i)=>i).filter(m=>p===6||(m/3|0)!==p&&(m/3|0)!==p-3));
function projections(t){
 const arr=Array.from({length:6},()=>({cl:new Uint16Array(512),el:new Uint32Array(384),cp:new Uint16Array(4*4096),ep:new Uint32Array(6*1024)}));
 const cc=new CubieCube(),rank=new Uint16Array(4096);
 for(let sl=0;sl<495;sl++){cc.setSlice(sl);let mask=0;for(let k=0;k<12;k++)if((cc.ea[k]&12)===8)mask|=1<<k;rank[mask]=sl;}
 for(const c of [true,false]){
  const n=c?8:12,mod=c?3:2,field=c?'ca':'ea',to=CubieCube.urf1[field].map(x=>x&15);
  for(let p=0;p<n;p++)for(let id=0;id<n;id++)for(let o=0;o<mod;o++){
   const x=id|(o<<4);cc[field][p]=x;let pos=p;
   for(let ax=0;ax<3;ax++){
    const val=cc[field][pos],src=val&15,ori=val>>4,s=arr[ax],b=arr[ax+3];
    if(c){s.cl[p*64+x]=pos===7?0:ori*3**(6-pos);b.cl[p*64+x]=src===7?0:((3-ori)%3)*3**(6-src);}
    else{s.el[p*32+x]=(pos===11?0:ori<<(10-pos))|(src>=8?1<<(11+pos):0);b.el[p*32+x]=(src===11?0:ori<<(10-src))|(pos>=8?1<<(11+src):0);}
    cc.URFConjugate();pos=to.indexOf(pos);
   }
  }
 }
 for(const s of arr){
  for(let i=0;i<4;i++)for(let x=0;x<4096;x++)s.cp[i*4096+x]=s.cl[i*128+(x&63)]+s.cl[i*128+64+(x>>6)];
  for(let i=0;i<6;i++)for(let x=0;x<1024;x++)s.ep[i*1024+x]=s.el[i*64+(x&31)]|s.el[i*64+32+(x>>5)];
 }
 const {h}=t;
 function scan(q,limit,output){
  const c=q.ca,e=q.ea,c0=c[0]+(c[1]<<6),c1=4096+c[2]+(c[3]<<6),c2=8192+c[4]+(c[5]<<6),c3=12288+c[6]+(c[7]<<6);
  const e0=e[0]+(e[1]<<5),e1=1024+e[2]+(e[3]<<5),e2=2048+e[4]+(e[5]<<5),e3=3072+e[6]+(e[7]<<5),e4=4096+e[8]+(e[9]<<5),e5=5120+e[10]+(e[11]<<5);
  let flags=0;
  for(let i=0;i<6;i++){
   const cp=arr[i].cp,ep=arr[i].ep,tw=cp[c0]+cp[c1]+cp[c2]+cp[c3],ex=ep[e0]|ep[e1]|ep[e2]|ep[e3]|ep[e4]|ep[e5],sl=rank[ex>>>11],fl=ex&2047;
   const dist=h(tw,fl,sl);if(dist>limit)return false;
   if(dist===limit)flags|=1<<(i%3);
   if(output){output[i*3]=tw;output[3*i+1]=fl;output[3*i+2]=sl;}
   if(i%3===2){if(flags===7)return false;flags=0;}
  }
  return true;
 }
 return scan;
}
function build(table,ball,opts){
 const opt={width:4,left:4,right:4,short:450,beam:1000,filter:17,bw:0,lw:3,budget:2000,...opts};
 const local=require('./policy-local.cjs').build(opt.shapes||'star,pair+');
 const cr=opt.corners?require('./policy-corners.cjs').build(table):null;
 const scorer=(c,d)=>local(c,d)+(cr?opt.corners*cr.rank(c,d):0);
 const {rank}=require('./policy-search.cjs').make(table,null,{pw:0,bw:opt.bw,lw:opt.lw,local:scorer});
 const finish=finisher(table,ball),scan=projections(table);
 function prefixes(c,w,lim){
  let layer=[{word:1,full:c,last:6}];const q=new CubieCube();
  for(let d=1;d<=w;d++){
   const opts=[];for(const a of layer)for(const m of next[a.last]){
    multiply(a.full,moveCube[m],q);opts.push({parent:a,m,score:rank(q,d)});
   }
   opts.sort((a,b)=>b.score-a.score);opts.length=Math.min(opts.length,d===w?lim:opt.beam);
   layer=opts.map(({parent,m})=>({word:18*parent.word+m,last:m/3|0,full:multiply(parent.full,moveCube[m])}));
  }
  return layer.map(r=>{const word=decode(r.word);return {word,t:cubeFor(word),f:r.full};});
 }
 function search(face,inc){
  if(inc.length<=opt.filter)return {moves:inc,nodes:0,checks:0,pairs:0,eligible:0};
  let best=inc,nodes=0,checks=0,pairs=0,eligible=0;const moves=opt.left+opt.right;
  const c=new CubieCube();c.fromFacelet(face);const ci=new CubieCube().invFrom(c),q=new CubieCube();
  const l=prefixes(ci,opt.left,opt.shortL||opt.short),r=prefixes(c,opt.right,opt.shortR||opt.short);
  function tryPair(a,b){
   pairs++;multiply(a.x,b.t,q);const goal=Math.min(opt.target||19,best.length-1)-moves;
   if(!scan(q,goal))return;
   eligible++;const z=finish(q,goal,opt.budget);nodes+=z.nodes;checks+=z.checks;
   if(!z.answer)return;
   const word=b.word.concat(z.answer,inverse(a.word));
   if(!multiply(c,cubeFor(word)).isEqual(new CubieCube()))throw Error('invalid bulk candidate');
   if(word.length<best.length)best=word.map(m=>names[m]);
  }
  for(const a of l){a.x=new CubieCube().invFrom(a.f);for(const b of r){tryPair(a,b);if(best.length<=opt.filter)return {moves:best,nodes,checks,pairs,eligible};}}
  return {moves:best,nodes,checks,pairs,eligible};
 }
 return {search,scan,finish};
}
module.exports={build,projections};
