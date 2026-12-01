'use strict';
const {internals:{CubieCube,moveCube}}=require('../vendor/min2phase.cjs');
const solver=require('../solver.cjs'),exact=require('../exact.cjs');
const {names,make}=require('./policy-search.cjs');
function build(t,p,opt){
  const {width=6,beam=200,take=100,nodes=6000,probes=0,filter=14,mode='alternate',axis='',shortlist=32,once=false,dedup=0}=opt;
  const {rank}=make(t,p,opt);
  function mult(a,b,out){CubieCube.CornMult(a,b,out);CubieCube.EdgeMult(a,b,out);return out;}
  function dec(v,n){const a=new Array(n);for(let j=n-1;j>=0;j--){a[j]=v%18;v=Math.floor(v/18);}return a;}
  function beamFrom(start,schedule,retain){
    let frontier=[{b:0,a:0,rf:-1,lf:-1,cube:start}]; const scratch=new CubieCube();
    for(let d=0;d<schedule.length;d++){
      const left=schedule[d]==='L',candidates=[];
      for(const f of frontier)for(let m=0;m<18;m++){
        const face=m/3|0,last=left?f.lf:f.rf;
        if(face===last||last>=0&&(left?face===last+3:face===last-3))continue;
        if(left)mult(moveCube[m],f.cube,scratch);else mult(f.cube,moveCube[m],scratch);
        candidates.push({b:left?f.b:f.b*18+m,a:left?f.a*18+m:f.a,rf:left?f.rf:face,lf:left?face:f.lf,s:rank(scratch,d+1),from:f.cube,m});
      }
      candidates.sort((a,b)=>b.s-a.s);
      const seg=d+1===schedule.length?retain:beam;
      frontier=[];
      const seen=new Set();
      for(const e of candidates){
        if(dedup && d>1){
          // Exact identity in corners+edges. The string is used only for the top layer.
          if(left)mult(moveCube[e.m],e.from,scratch);else mult(e.from,moveCube[e.m],scratch);
          const key=scratch.ca.join(',')+'/'+scratch.ea.join(',');
          if(seen.has(key))continue;seen.add(key);
        }
        const cube=new CubieCube();
        if(left)mult(moveCube[e.m],e.from,cube);else mult(e.from,moveCube[e.m],cube);
        frontier.push({b:e.b,a:e.a,rf:e.rf,lf:e.lf,cube,s:e.s});
        if(frontier.length===seg)break;
      }
    }
    return frontier;
  }
  function joint(start,nl,nr) {
    const left=beamFrom(start,'L'.repeat(nl),shortlist),right=beamFrom(new CubieCube(),'R'.repeat(0),1);
    // Rank right prefixes against the input cube. Reconstruct the endpoint
    // transforms against the identity so they can be applied to every left state.
    const rr=beamFrom(start,'R'.repeat(nr),shortlist);
    for(const r of rr){
      const word=dec(r.b,nr);
      let x=new CubieCube(),y=new CubieCube();for(const m of word){mult(x,moveCube[m],y);[x,y]=[y,x];}
      r.word=x;
    }
    const all=[],x=new CubieCube();
    for(const l of left)for(const r of rr){mult(l.cube,r.word,x);all.push({a:l.a,b:r.b,s:rank(x,nl+nr),l:l.cube,r:r.word});}
    all.sort((a,b)=>b.s-a.s);all.length=Math.min(all.length,take);
    return all.map(e=>({a:e.a,b:e.b,s:e.s,cube:mult(e.l,e.r,new CubieCube())}));
  }
  function refine(facelets,inc){
    let best=inc; if(best.length<=(opt.gate??filter))return best;
    const cc=new CubieCube();cc.fromFacelet(facelets);
    for(let rev=0;rev<(once?1:2);rev++){
      const start=rev?new CubieCube().invFrom(cc):cc;
      const schedule=axis||Array.from({length:width},(_,j)=>j%2===0?'R':'L').join('');
      const nl=[...schedule].filter(c=>c==='L').length,nr=width-nl;
      const front=mode==='joint'?joint(start,nl,nr):beamFrom(start,schedule,take);
      for(const f of front){
        const center=f.cube.toFaceCube(), pre=dec(f.b,nr), post=dec(f.a,nl).reverse();
        function accept(answer){
          let word=pre.concat(answer.map(m=>names.indexOf(m)),post);
          const reduced=[];for(const m of word){
            const face=m/3|0;let j=reduced.length-1;
            if(j>=0&&(reduced[j]/3|0)!==face&&(reduced[j]/3|0)%3===face%3)j--;
            if(j<0||(reduced[j]/3|0)!==face){reduced.push(m);continue;}
            const pow=(reduced[j]%3+m%3+2)%4;if(pow)reduced[j]=face*3+pow-1;else reduced.splice(j,1);
          }
          word=rev?reduced.reverse().map(m=>3*(m/3|0)+2-m%3):reduced;
          if(word.length<best.length)best=word.map(m=>names[m]);
        }
        if(nodes){
          const cap={length:best.length-width};
          const r=exact.improve(center,cap,nodes,{dual:false});
          if(r.moves!==cap)accept(r.moves);
        }
        if(probes){
          const s=solver.start(center,{maxPreMoves:4});s.search.sol=Math.min(s.search.sol,best.length-width+1);
          solver.improve(s,probes,14-width,probes*22);accept(s.moves);
        }
        if(best.length<=filter)break;
      }
    }
    return best;
  }
  return {refine};
}
module.exports={build};

