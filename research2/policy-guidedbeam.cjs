'use strict';
const min=require('../vendor/min2phase.cjs'),{CubieCube,moveCube}=min.internals;
const {make}=require('./policy-search.cjs');
function build(t,p,opt){
 const {rank}=make(t,p,opt),{width=6,beam=160,take=120,nodes=1000,splits=[11,12,13],primary=0,filter=17}=opt;
 const fm=t.flip.moves,tm=t.twist.moves,sm=t.slice.moves;
 const moves=Array.from({length:7},(_,last)=>Array.from({length:18},(_,m)=>m).filter(m=>(m/3|0)!==last&&(last===6||(m/3|0)!==last-3)));
 function mult(a,m,b){CubieCube.CornMult(a,moveCube[m],b);CubieCube.EdgeMult(a,moveCube[m],b);return b;}
 function refine(facelets,inc){
  if(inc.length<=filter)return inc;
  const search=new min.Search();search.cc.fromFacelet(facelets);search.initSearch();
  search.firstFilter=search.lastFilter=search.verbose=0;search.preMoveLen=0;search.probeMax=Infinity;search.probeMin=0;
  let best=inc;const scratch=new CubieCube();
  for(let view=0;view<6;view++){
   const root=search.urfCubieCube[view];search.urfIdx=view;
   for(const k of splits){
    if(k>=best.length)continue;
    search.depth1=search.length1=k;search.sol=best.length;search.probe=0;search.moveSol=null;
    let layer=[{c:root,code:0,tw:root.getTwst(),fl:root.getFlip(),sl:root.getSlice(),last:6}];
    for(let d=1;d<=width;d++){
     const temp=[],rem=k-d;
     for(const e of layer)for(const m of moves[e.last]){
      const tw=tm[e.tw*18+m],fl=fm[e.fl*18+m],sl=sm[e.sl*18+m],h=t.h(tw,fl,sl);
      if(h>rem||h===0&&rem>0&&rem<5)continue;
      mult(e.c,m,scratch);
      temp.push({p:e.c,m,code:e.code*18+m,last:m/3|0,tw,fl,sl,s:rank(scratch,d)-primary*h});
     }
     temp.sort((a,b)=>b.s-a.s);
     if(temp.length>(d===width?take:beam))temp.length=d===width?take:beam;
     layer=temp.map(e=>({c:mult(e.p,e.m,new CubieCube()),code:e.code,last:e.last,tw:e.tw,fl:e.fl,sl:e.sl}));
    }
    for(const e of layer){
     let code=e.code;for(let j=width-1;j>=0;j--){search.move[j]=code%18;code=Math.floor(code/18);}
     search.valid1=width;search.phase1Cubie[width].init(e.c.ca,e.c.ea);
     let budget=nodes;
     function visit(a,b,c,depth,last){
      if(--budget<0)return true;
      if((a|b|c)===0&&depth<5){if(depth===0)search.initPhase2Pre();return search.moveSol!==null;}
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
