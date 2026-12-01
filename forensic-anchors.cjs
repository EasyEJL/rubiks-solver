'use strict';
const {CubieCube,moveCube}=require('./vendor/min2phase.cjs').internals;
const solver=require('./solver.cjs');
const {solves}=require('./cube-replay.cjs');
const {build}=require('./research2/policy-local.cjs');
const {simplify}=require('./research2/policy-final.cjs');
const names=Array.from({length:18},(_,m)=>'URFDLB'[m/3|0]+['','2',"'"][m%3]);
function multiply(a,b,out){
  CubieCube.CornMult(a,b,out);CubieCube.EdgeMult(a,b,out);
}
function create(table,count=build('star,pair+',[13,14,15,16])){
  const a=new CubieCube(),center=new CubieCube(),axis=new CubieCube(),back=new CubieCube();
  function score(c,depth){
    axis.init(c.ca,c.ea);back.invFrom(c);let penalty=0;
    for(const v of [axis,back])for(let i=0;i<3;++i){
      penalty+=table.h(v.getTwst(),v.getFlip(),v.getSlice());if(i!==2)v.URFConjugate();
    }
    return 3*count(c,depth)-penalty;
  }
  // The residual after fixing the first and last turns is last * cube * first.
  function rank(c,incumbent){
    const depth=Math.max(13,Math.min(16,incumbent.length-3)),results=[];
    for(let first=0;first<18;first++){
      multiply(c,moveCube[first],a);
      for(let last=0;last<18;last++){
        multiply(moveCube[last],a,center);
        results.push({first,last,value:score(center,depth)});
      }
    }
    results.sort((x,y)=>y.value-x.value||x.first-y.first||x.last-y.last);
    return results;
  }
  function improve(facelets,incumbent,{take=32,probes=7000,only=null,stop=15}={}){
    const c=new CubieCube();c.fromFacelet(facelets);
    const ranked=only||rank(c,incumbent),trace=[];
    let best=incumbent;
    for(let i=0;i<Math.min(take,ranked.length);i++){
      const {first,last}=ranked[i];
      multiply(c,moveCube[first],a);multiply(moveCube[last],a,center);
      const s=solver.start(center.toFaceCube(),{maxPreMoves:4});
      s.search.sol=Math.min(s.search.sol,best.length-1);
      const allocation=probes<0?Math.max(900,Math.floor(-probes/(i+2))):probes;
      solver.improve(s,allocation,11,allocation*20);
      const word=simplify([first,...s.moves.map(m=>names.indexOf(m)),last]).map(m=>names[m]);
      if(word.length<best.length && solves(c,word)){
        best=word;trace.push({rank:i+1,length:word.length,first,last});
      }
      if(best.length<=stop)break;
    }
    return {moves:best,trace};
  }
  return {rank,improve};
}
module.exports={create,names};
