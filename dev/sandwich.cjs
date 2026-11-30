'use strict';

// For a fixed first-phase length, the primary axis must reach G1 by that
// length. Both other axes must still be able to reach solved by the total
// limit. Try the same split on three cube rotations and both directions.
const min2phase = require('../vendor/min2phase.cjs');
const {CubieCube} = min2phase.internals;
const {makeTails} = require('../phase-tails.cjs');

function makeSandwich(tables, tailLength = 0) {
  const {h,axisMove} = tables;
  const tm=tables.twist.moves, fm=tables.flip.moves, sm=tables.slice.moves;
  const visitTails = tailLength ? makeTails(tables,tailLength) : null;
  const movesByLast = Array.from({length:7}, (_,last) =>
    Array.from({length:18},(_,m)=>17-m).filter(m=>(m/3|0)!==last && (last===6 || (m/3|0)+3!==last)));
  return function improve(facelets, incumbent, options={}) {
    const targets=options.splits || [12,13];
    const sliceBudget=options.nodes || 50000;
    const search=new min2phase.Search();
    if(search.cc.fromFacelet(facelets)===-1) throw Error('Invalid cube');
    search.initSearch();
    search.firstFilter=search.lastFilter=search.verbose=0;
    search.probeMax=Infinity;search.probeMin=0;search.preMoveLen=0;
    let best=incumbent, totalNodes=0, probes=0, hits=0, leaves=0;
    for (const split of targets) {
      for (let view=0;view<6;view++) {
        if(best.length<=14) return {moves:best,nodes:totalNodes,probes,hits,leaves};
        const goal=best.length-1, suffix=goal-split;
        if(suffix<0 || suffix>12) continue;
        const base=search.urfCubieCube[view];
        const cube=new CubieCube().init(base.ca,base.ea);
        const coords=[];
        for(let axis=0;axis<3;axis++) {
          coords.push(cube.getTwst(),cube.getFlip(),cube.getSlice());
          cube.URFConjugate();
        }
        if(h(coords[0],coords[1],coords[2])>split) continue;
        search.urfIdx=view;
        search.phase1Cubie[0].init(base.ca,base.ea);
        search.valid1=0;search.length1=search.depth1=split;search.moveSol=null;
        search.sol=best.length;search.probe=0;
        let nodes=0;
        function visit(left,last,a,b,c,d,e,f,g,i,j) {
          if(++nodes>sliceBudget) return true;
          if(left===0) {
            leaves++;
            search.initPhase2Pre();
            return search.moveSol!==null;
          }
          if((a|b|c)===0 && left<5) return false;
          const at=split-left;
          if(visitTails && left===tailLength) {
            visitTails(search,a,b,c,at,last===6?-1:last);
            return search.moveSol!==null;
          }
          const primaryLeft=left-1, totalLeft=primaryLeft+suffix;
          for(const m of movesByLast[last]) {
            const nt=tm[a*18+m],nf=fm[b*18+m],ns=sm[c*18+m];
            if(h(nt,nf,ns)>primaryLeft) continue;
            const m1=axisMove[18+m],m2=axisMove[36+m];
            const td=tm[d*18+m1],te=fm[e*18+m1],tf=sm[f*18+m1];
            if(totalLeft<=tables.depth && h(td,te,tf)>totalLeft) continue;
            const tg=tm[g*18+m2],ti=fm[i*18+m2],tj=sm[j*18+m2];
            if(totalLeft<=tables.depth && h(tg,ti,tj)>totalLeft) continue;
            search.move[at]=m;search.valid1=Math.min(search.valid1,at);
            if(visit(primaryLeft,m/3|0,nt,nf,ns,td,te,tf,tg,ti,tj)) return true;
          }
          return false;
        }
        visit(split,6,...coords);
        totalNodes+=nodes;probes+=search.probe;
        if(search.moveSol!==null) {
          const word=search.moveSol.trim();
          best=word?word.split(/\s+/):[]; hits++;
        }
      }
    }
    return {moves:best,nodes:totalNodes,probes,hits,leaves};
  };
}
module.exports = {makeSandwich};
