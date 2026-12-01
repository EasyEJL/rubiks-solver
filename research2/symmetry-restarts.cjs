'use strict';
const {internals:{CubieCube,SymMove}}=require('../vendor/min2phase.cjs');
const solver=require('../solver.cjs');
const db=require('../phase-database.cjs');
const {checkSolution,tokens}=require('../dev/bench.cjs');
const fs=require('node:fs');

function restart(facelets,incumbent,symmetry,preMoves,probes){
 const c=new CubieCube(),d=new CubieCube();
 c.fromFacelet(facelets);
 CubieCube.CornConjugate(c,symmetry,d);CubieCube.EdgeConjugate(c,symmetry,d);
 const session=solver.start(d.toFaceCube(),{maxPreMoves:preMoves});
 session.search.sol=Math.min(session.search.sol,incumbent.length);
 const next=solver.improve(session,probes,14,probes*22);
 if(next.length>=incumbent.length)return incumbent;
 return next.map(s=>tokens[SymMove[symmetry][tokens.indexOf(s)]]);
}
module.exports={restart};
if(require.main===module){
 const [seed,start,count,syms,premoves,probes,out]=process.argv.slice(2);
 solver.initialize(db.initialize(9));
 const rows=[];
 for(let i=+start;i<+start+(+count);i++){
  const c=JSON.parse(fs.readFileSync('.work/hour-baselines/'+seed+'/'+Math.floor(i/10)+'/result.json')).rows[i%10];
  let best=c.moves,ms=0;
  for(const sym of syms.split(',').map(Number)){
   const t=performance.now();
   best=restart(c.cube,best,sym,+premoves,+probes);
   ms+=performance.now()-t;
  }
  const verdict=checkSolution(c.cube,c.par,Buffer.from(best.join(' ')));
  if(!verdict.solved)throw Error('Invalid restart '+i);
  rows.push({i,before:c.moves.length,len:best.length,moves:best,ms:Math.round(ms),gain:1000*(verdict.points-c.points)});
  fs.writeFileSync(out,JSON.stringify(rows));
 }
 console.log({n:rows.length,gain:rows.reduce((s,r)=>s+r.gain,0)/rows.length,msPerCube:rows.reduce((s,r)=>s+r.ms,0)/rows.length});
}
