'use strict';
const {internals:{CubieCube,moveCube}}=require('../vendor/min2phase.cjs');
const solver=require('../solver.cjs'),exact=require('../exact.cjs');
const names=Array.from({length:18},(_,m)=>'URFDLB'[m/3|0]+['','2',"'"][m%3]);
const inv=m=>3*(m/3|0)+2-m%3;
function simplify(moves) {
  const stack=[];
  for (const m of moves) {
    let n=stack.length-1,face=m/3|0;
    if(n>=0&&(stack[n]/3|0)!==face&&(stack[n]/3|0)%3===face%3)n--;
    if(n<0||(stack[n]/3|0)!==face){stack.push(m);continue;}
    const power=(stack[n]%3+m%3+2)%4;
    if(power)stack[n]=3*face+power-1;else stack.splice(n,1);
  }
  return stack;
}
function make(t,p,opt={}) {
  const {width=3,take=12,probes=1400,nodes=0,beam=0,filter=14,depthBase=17,local=null,lw=1,pw=1,bw=1}=opt;
  const wc=new CubieCube(), wi=new CubieCube(), temps=Array.from({length:width+1},()=>new CubieCube());
  function rank(cube,depth) {
    const d=depthBase-depth;
    let heat=0,bound=0,ease=0;
    if(pw||bw||opt.ease){
      wc.init(cube.ca,cube.ea);wi.invFrom(cube);
      for(const c of [wc,wi]) for(let a=0;a<3;a++){
        const tw=c.getTwst(),f=c.getFlip(),s=c.getSlice();
        if(pw){const [a,b,e]=p.values(tw,f,s,d);heat+=a+b+e;}
        if(bw||opt.ease){const z=t.h(tw,f,s);bound+=z;ease+=2**(9-z); }
        if(a<2)c.URFConjugate();
      }
    }
    return heat/256*pw-bound*bw+(opt.ease||0)*Math.log1p(ease)+(local?local(cube,d)*lw:0);
  }
  function product(a,m,b){CubieCube.CornMult(a,moveCube[m],b);CubieCube.EdgeMult(a,moveCube[m],b);return b;}
  function decode(code,n=width){const path=new Array(n);for(let i=n-1;i>=0;i--){path[i]=code%18;code=Math.floor(code/18);}return path;}
  function ranked(cube,reverse,cal) {
    const start=reverse?new CubieCube().invFrom(cube):cube, ranked=[];
    temps[0].init(start.ca,start.ea);
    function enumerate(i,last,code){
      if(i===width){ranked.push({code,score:rank(temps[i],i)});return;}
      for(let m=0;m<18;m++){
        const f=m/3|0;if(f===last||f===last-3)continue;
        product(temps[i],m,temps[i+1]);enumerate(i+1,f,code*18+m);
      }
    }
    if(beam) {
      let frontier=[{code:0,score:0,cube:start,last:-1}];
      for(let depth=1;depth<=width;depth++){
        const next=[],b=temps[1];
        for(const e of frontier)for(let m=0;m<18;m++){const f=m/3|0;if(f===e.last||f===e.last-3)continue;
          product(e.cube,m,b);const code=e.code*18+m;
          next.push({score:rank(b,depth),code,last:f,from:e.cube,m});
        }
        next.sort((a,b)=>b.score-a.score);
        next.length=Math.min(next.length,depth===width?Math.max(take,cal?beam:0):beam);
        frontier=next.map(e=>({code:e.code,score:e.score,last:e.last,cube:product(e.from,e.m,new CubieCube())}));
      }
      ranked.push(...frontier);
    } else enumerate(0,-1,0);
    ranked.sort((a,b)=>b.score-a.score);
    return {start,ranked};
  }
  function refine(facelets,incumbent) {
    let best=incumbent;
    if(best.length<=(opt.gate??filter))return best;
    const cube=new CubieCube();cube.fromFacelet(facelets);
    for(let reverse=0;reverse<2;reverse++){
      const rs=ranked(cube,reverse);
      temps[0].init(rs.start.ca,rs.start.ea);
      for(const e of rs.ranked.slice(0,take)){
        const path=decode(e.code);
        path.forEach((m,i)=>product(temps[i],m,temps[i+1]));
        const center=temps[width].toFaceCube();
        function consider(answer){
          let a=simplify(path.concat(answer.map(m=>names.indexOf(m))));
          if(reverse)a=a.reverse().map(inv);
          if(a.length<best.length)best=a.map(m=>names[m]);
        }
        if(nodes){
          const cap={length:best.length-width};
          const r=exact.improve(center,cap,nodes,{dual:false});
          if(r.moves!==cap)consider(r.moves);
        }
        if(probes){
          const s=solver.start(center,{maxPreMoves:4});
          s.search.sol=Math.min(s.search.sol,best.length-width+1);
          solver.improve(s,probes,14-width,probes*22);consider(s.moves);
        }
        if(best.length<=(opt.target??opt.gate??filter))return best;
      }
    }
    return best;
  }
  return {refine,ranked,decode,rank};
}
module.exports={make,names,inv};




