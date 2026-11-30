'use strict';
const min=require('../vendor/min2phase.cjs'),{CubieCube,moveCube}=min.internals;
const {make}=require('./policy-search.cjs');
function build(t,p,opt){
 const {rank}=make(t,p,opt),{width=3,take=50,nodes=2500,splits=[11,12,13],primary=0,filter=17}=opt;
 const fm=t.flip.moves,tm=t.twist.moves,sm=t.slice.moves;
 const moves=Array.from({length:7},(_,last)=>Array.from({length:18},(_,m)=>m).filter(m=>(m/3|0)!==last&&(last===6||(m/3|0)!==last-3)));
 function refine(facelets,inc){
  if(inc.length<=filter)return inc;
  const search=new min.Search();search.cc.fromFacelet(facelets);search.initSearch();
  search.firstFilter=search.lastFilter=search.verbose=0;search.preMoveLen=0;search.probeMax=Infinity;search.probeMin=0;
  let best=inc;
  const stack=Array.from({length:width+1},()=>new CubieCube());
  const path=new Uint8Array(width);
  for(let view=0;view<6;view++){
   const root=search.urfCubieCube[view],top=[];
   stack[0].init(root.ca,root.ea);
   function gen(i,last,code){
    const c=stack[i];
    if(i===width){
     const tw=c.getTwst(),fl=c.getFlip(),sl=c.getSlice(),h=t.h(tw,fl,sl);
     top.push({code,s:rank(c,width)-h*primary,tw,fl,sl,h,last});return;
    }
    for(const m of moves[last]){CubieCube.CornMult(c,moveCube[m],stack[i+1]);CubieCube.EdgeMult(c,moveCube[m],stack[i+1]);gen(i+1,m/3|0,code*18+m);}
   }
   gen(0,6,0);top.sort((a,b)=>b.s-a.s);
   search.urfIdx=view;
   for(const k of splits){
    if(k>=best.length)continue;
    search.depth1=search.length1=k;search.sol=best.length;search.probe=0;search.moveSol=null;
    let prefixCount=0;
    for(const e of top){
     if(e.h>k-width)continue;
     if(++prefixCount>take)break;
     let code=e.code;for(let j=width-1;j>=0;j--){search.move[j]=code%18;code=code/18|0;}
     search.phase1Cubie[0].init(root.ca,root.ea);search.valid1=0;
     let budget=nodes;
     function visit(a,b,c,depth,last){
      if(--budget<0)return true;
      if((a|b|c)===0&&depth<5){
       if(depth===0)search.initPhase2Pre();
       return search.moveSol!==null;
      }
      const at=k-depth,rem=depth-1;
      for(const m of moves[last]){
       const x=tm[a*18+m],y=fm[b*18+m],z=sm[c*18+m];if(t.h(x,y,z)>rem)continue;
       search.move[at]=m;search.valid1=Math.min(search.valid1,at);
       if(visit(x,y,z,rem,m/3|0))return true;
      }
      return false;
     }
     visit(e.tw,e.fl,e.sl,k-width,e.last);
     if(search.moveSol!==null){
      const word=search.moveSol.trim().split(/\s+/);if(word.length<best.length)best=word;
      if(best.length<=filter)return best;
      search.moveSol=null;search.sol=best.length;
     }
    }
   }
  }
  return best;
 }
 return {refine};
}
module.exports={build};
