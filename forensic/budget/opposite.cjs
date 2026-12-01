'use strict';

const min2phase=require('../../vendor/min2phase.cjs');
const {CubieCube,moveCube}=min2phase.internals;
const {solves}=require('../../cube-replay.cjs');
const {prepare}=require('./phase-bank.cjs');

function pregroups(limit=4) {
 const groups=Array.from({length:limit+1},()=>[]),path=[];
 const identity=new CubieCube(),stack=Array.from({length:limit+1},()=>new CubieCube());
 stack[0]=identity;
 function enumerate(depth,last,opposite) {
  if(depth>=2&&opposite&&[1,2,4,5].includes(last)&&path[depth-1]%3!==1)
   groups[depth].push({word:path.slice(),cube:new CubieCube().init(stack[depth].ca,stack[depth].ea)});
  if(depth===limit)return;
  for(let m=0;m<18;m++){
   const f=m/3|0;if(f===last)continue;
   const opp=last<6&&last%3===f%3;
   if(opp){
    // If exactly one face is a half-turn, move it to the outside of the
    // commutative block. The inner quarter-turn then remains available for
    // min2phase's last-premove exchange. Equal powers use one face order.
    const prior=path[depth-1],a=prior%3===1,b=m%3===1;
    if((a===b && last>f)||(!a&&b))continue;
   }
   path.push(m);
   CubieCube.CornMult(moveCube[m],stack[depth],stack[depth+1]);
   CubieCube.EdgeMult(moveCube[m],stack[depth],stack[depth+1]);
   enumerate(depth+1,f,opposite||opp);
   path.pop();
  }
 }
 enumerate(0,6,false);return groups;
}

function build(t,opt={}) {
 const limit=opt.maxPre??4,groups=pregroups(limit);
 const bank=prepare(t,{...opt,length:opt.length??7,shorter:false});
 const interrupt=Symbol('commuting premove work budget');
 function refine(facelets,incumbent,options={}) {
  const cfg={...opt,...options};
  let best=incumbent;if(best.length<(cfg.filter??17))return {moves:best,nodes:0};
  const search=new min2phase.Search();search.cc.fromFacelet(facelets);search.initSearch();
  search.verbose=search.firstFilter=search.lastFilter=0;search.probe=0;
  search.probeMax=search.probeMin=Infinity;search.isRec=false;
  search.targetLength=cfg.stop?incumbent.length-1:(cfg.target??14);search.phase2Work=cfg.p2??100000;
  const quota=cfg.work??2400000;search.workLeft=quota;search.workLimitSignal=interrupt;
  const initialHits=bank.stats.tailHits,initialProbes=bank.stats.probes;
  const c=new CubieCube(),maxLength=cfg.maxLength??13,minLength=cfg.minLength??9;
  const views=Array.from({length:6},(_,v)=>{
   const cube=search.urfCubieCube[v];
   return groups.map((g,p)=>{if(p<(cfg.minPre??2))return [];return g.flatMap(record=>{
    CubieCube.CornMult(record.cube,cube,c);CubieCube.EdgeMult(record.cube,cube,c);
    const tw=c.getTwst(),fl=c.getFlip(),sl=c.getSlice(),h=t.h(tw,fl,sl);
    if(h+p>maxLength)return [];
    return [{word:record.word,h,cube:new CubieCube().init(c.ca,c.ea)}];
   });});
  });
  let lastDepth=0,roots=0;
  try {
   for(let length=minLength;length<=Math.min(maxLength,best.length-1);length++){
    lastDepth=length;
    for(let p=cfg.minPre??2;p<=limit;p++){
     if(cfg.deepestLong&&length===maxLength&&p<limit)continue;
     const depth=length-p;if(depth<7)continue;
     for(let v=0;v<6;v++){
      search.urfIdx=v;search.preMoveLen=p;search.depth1=depth;search.length1=length;
      search.allowShorter=p>0&&depth===7;
      for(const r of views[v][p]){
       if(r.h>depth)continue;
       roots++;
       for(let j=0;j<p;j++)search.preMoves[j]=r.word[j];
       search.sol=best.length;search.moveSol=null;search.valid1=0;
       bank.phase1FromCubie.call(search,r.cube,depth);
       if(search.moveSol){
        const moves=search.moveSol.trim().split(/\s+/);
        if(moves.length<best.length){if(!solves(search.urfCubieCube[0],moves))throw Error('Invalid commuting-premove solution');best=moves;}
        if(best.length<=search.targetLength)throw interrupt;
       }
      }
     }
    }
   }
  }catch(e){if(e!==interrupt)throw e;
   if(search.moveSol){const a=search.moveSol.trim().split(/\s+/);if(a.length<best.length&&solves(search.urfCubieCube[0],a))best=a;}
  }
  return {moves:best,nodes:quota-Math.max(0,search.workLeft),probes:bank.stats.probes-initialProbes,tailHits:bank.stats.tailHits-initialHits,roots,lastDepth,counts:groups.map(a=>a.length)};
 }
 return {refine};
}
module.exports={build,pregroups};
