'use strict';
const phase=require('../vendor/min2phase.cjs'),{CubieCube,moveCube}=phase.internals;
const {multiply,cubeFor,decode,inverse}=require('./ru-adjacent.cjs');
const names=[...'URFDLB'].flatMap(f=>[f,f+'2',f+"'"]);
const next=Array.from({length:7},(_,p)=>Array.from({length:18},(_,i)=>i).filter(m=>p===6||(m/3|0)!==p&&(m/3|0)!==p-3));
function finisher(table,ball){
 const {axisMove,h}=table,tm=table.twist.moves,fm=table.flip.moves,sm=table.slice.moves,cpMove=ball.canon.steps;
 const states=Array.from({length:15},()=>new CubieCube()),coords=Array.from({length:15},()=>new Uint16Array(9)),path=new Uint8Array(15);
 let nodes,checks,answer,cap,goal;
 function visit(depth,last,cp){
  const left=goal-depth,cur=states[depth];
  if(left<=ball.radius){
   checks++;const tail=ball.find(cur,cp,left);
   if(tail){answer=Array.from(path.subarray(0,depth)).concat(tail);return true;}
   return false;
  }
  if(nodes>=cap)return true;
  nodes++;const rem=left-1,c=coords[depth],child=coords[depth+1],out=states[depth+1];
  const mv=next[last];for(let i=0;i<mv.length;i++){
   const m=mv[i],m1=axisMove[18+m],m2=axisMove[36+m];
   const t0=tm[c[0]*18+m],f0=fm[c[1]*18+m],s0=sm[c[2]*18+m],h0=h(t0,f0,s0);
   if(h0>rem)continue;
   const t1=tm[c[3]*18+m1],f1=fm[c[4]*18+m1],s1=sm[c[5]*18+m1],h1=h(t1,f1,s1);
   if(h1>rem)continue;
   const t2=tm[c[6]*18+m2],f2=fm[c[7]*18+m2],s2=sm[c[8]*18+m2],h2=h(t2,f2,s2);
   if(h2>rem || (h0===rem && h1===rem && h2===rem))continue;
   child[0]=t0;child[1]=f0;child[2]=s0;child[3]=t1;child[4]=f1;child[5]=s1;child[6]=t2;child[7]=f2;child[8]=s2;
   multiply(cur,moveCube[m],out);path[depth]=m;
   if(visit(depth+1,m/3|0,cpMove[18*cp+m]))return true;
  }
  return false;
 }
 return function finish(c,limit,maxNodes=1000000){
  nodes=0;checks=0;cap=maxNodes;answer=null;goal=limit;
  const root=states[0].init(c.ca,c.ea),coords0=coords[0],a=new CubieCube().init(c.ca,c.ea);
  for(let ax=0;ax<3;ax++){
   const s=3*ax;coords0[s]=a.getTwst();coords0[s+1]=a.getFlip();coords0[s+2]=a.getSlice();
   if(h(coords0[s],coords0[s+1],coords0[s+2])>goal)return {answer:null,nodes,checks};
   if(ax<2)a.URFConjugate();
  }
  visit(0,6,root.getCPerm());return {answer,nodes,checks};
 };
}
function build(table,ball,options){
 const opt={width:2,short:64,take:40,budget:5000,filter:17,bw:1,lw:3,...options};
 const local=require('./policy-local.cjs').build(opt.shapes||'star,pair+'),{rank}=require('./policy-search.cjs').make(table,null,{pw:0,bw:opt.bw,lw:opt.lw,local});
 const finish=finisher(table,ball);
 function prefixes(c,w,lim){
  const out=[],ss=Array.from({length:w+1},()=>new CubieCube());ss[0].init(c.ca,c.ea);
  function gen(d,last,code){
   if(d===w){out.push({score:rank(ss[d],d),code});return;}
   for(const m of next[last]){multiply(ss[d],moveCube[m],ss[d+1]);gen(d+1,m/3|0,18*code+m);}
  }gen(0,6,1);out.sort((a,b)=>b.score-a.score);out.length=Math.min(lim,out.length);
  return out.map(o=>{const word=decode(o.code);return {word,t:cubeFor(word),f:multiply(c,cubeFor(word))};});
 }
 function search(face,inc){
  if(inc.length<=opt.filter)return {moves:inc,nodes:0,checks:0};
  let best=inc,nodes=0,checks=0;
  const c=new CubieCube();c.fromFacelet(face);const ci=new CubieCube().invFrom(c),lc=opt.lwth??opt.width,rw=opt.rwth??opt.width,depth=lc+rw;
  const lp=prefixes(ci,lc,opt.short),rp=prefixes(c,rw,opt.short),pairs=[],q=new CubieCube();
  for(const a of lp){a.x=new CubieCube().invFrom(a.f);for(const b of rp){
   multiply(a.x,b.t,q);pairs.push({a,b,score:rank(q,depth)});
  }}
  pairs.sort((a,b)=>b.score-a.score);
  for(const {a,b} of pairs.slice(0,opt.take)){
   multiply(a.x,b.t,q);const goal=Math.min(best.length-1-depth,opt.target??18);
   const out=finish(q,goal,opt.budget);nodes+=out.nodes;checks+=out.checks;
   if(!out.answer)continue;
   const word=[...b.word,...out.answer,...inverse(a.word)];
   if(!multiply(c,cubeFor(word)).isEqual(new CubieCube()))throw Error('bad ball repair');
   if(word.length<best.length)best=word.map(m=>names[m]);
   if(best.length<=opt.filter)break;
  }return {moves:best,nodes,checks};
 }return {finish,search};
}
module.exports={finisher,build};
