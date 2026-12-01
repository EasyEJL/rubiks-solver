'use strict';
const exact=require('../exact.cjs'),solver=require('../solver.cjs'),{internals:{CubieCube,moveCube}}=require('../vendor/min2phase.cjs');
const {names,make,inv}=require('./policy-search.cjs');
function build(t,p,opt){
  const {rank}=make(t,p,opt);
  const {left=1,right=1,slots=240,scouts=70,take=25,probes=1000,lim=14,directed=0,evalWeight=1,orderWeight=1,minH=0}=opt;
  function mul(a,b,z){CubieCube.CornMult(a,b,z);CubieCube.EdgeMult(a,b,z);return z;}
  function words(d,leftEnd){
    const out=[],stack=Array.from({length:d+1},()=>new CubieCube()),path=new Uint8Array(d);
    function gen(i,lf){
      if(i===d){out.push({cube:new CubieCube().init(stack[i].ca,stack[i].ea),path:leftEnd?Array.from(path).reverse():Array.from(path)});return;}
      for(let m=0;m<18;m++){
        const f=m/3|0;if(f===lf||lf>=0&&(leftEnd?f===lf+3:f===lf-3))continue;
        if(leftEnd)mul(moveCube[m],stack[i],stack[i+1]);else mul(stack[i],moveCube[m],stack[i+1]);
        path[i]=m;gen(i+1,f);
      }
    }
    gen(0,-1);return out;
  }
  const ll=words(left,true),rr=words(right,false),x=new CubieCube(),y=new CubieCube();
  function compact(a){
    const out=[];for(const m of a){
      const face=m/3|0;let j=out.length-1;if(j>=0&&(out[j]/3|0)!==face&&(out[j]/3|0)%3===face%3)--j;
      if(j<0||(out[j]/3|0)!==face){out.push(m);continue;}
      let pow=(out[j]%3+m%3+2)%4;if(pow)out[j]=face*3+pow-1;else out.splice(j,1);
    }
    return out;
  }
  function refine(facelets,inc){
    let best=inc;if(best.length<=lim)return best;
    const initial=new CubieCube();initial.fromFacelet(facelets);
    for(let rev=0;rev<(directed?1:2);rev++){
      const start=rev?new CubieCube().invFrom(initial):initial,all=[];
      for(let ai=0;ai<ll.length;ai++){
        const a=ll[ai];mul(a.cube,start,x);
        for(let bi=0;bi<rr.length;bi++){
          const b=rr[bi];mul(x,b.cube,y);
          all.push({ai,bi,score:orderWeight?rank(y,left+right):0});
        }
      }
      all.sort((a,b)=>b.score-a.score);
      all.length=Math.min(all.length,slots);
      function consume(e,ss){
        let candidate=compact(rr[e.bi].path.concat(ss.moves.map(m=>names.indexOf(m)),ll[e.ai].path));
        if(rev)candidate=candidate.reverse().map(inv);
        if(candidate.length<best.length)best=candidate.map(m=>names[m]);return candidate.length;
      }
      let order=0;for(const e of all){
        const {ai,bi}=e;mul(ll[ai].cube,start,x);mul(x,rr[bi].cube,y);
        const session=solver.start(y.toFaceCube(),{maxPreMoves:4});
        if(scouts){
          session.search.sol=Math.min(session.search.sol,best.length-left-right+3);
          solver.improve(session,scouts,lim-left-right,scouts*35);
        }
        const n=consume(e,session);
        // The measured solution length predicts local search yield. A rank
        // fraction prevents its arbitrary log-likelihood scale dominating it.
        e.sort=n*evalWeight+orderWeight*order++/slots; e.session=session;
        if(best.length<=lim)return best;
      }
      all.sort((a,b)=>a.sort-b.sort);
      for(const e of all.slice(0,take)){
        const s=e.session;s.search.sol=Math.min(s.search.sol,best.length-left-right+2);
        solver.improve(s,probes,lim-left-right,probes*22);consume(e,s);
        if(best.length<=lim)break;
      }
    }
    return best;
  }
  return {refine};
}
module.exports={build};
