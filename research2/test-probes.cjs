'use strict';
const solver=require('../solver.cjs'),db=require('../phase-database.cjs'),mini=require('../vendor/min2phase.cjs'),b=require('../dev/bench.cjs');
solver.initialize(db.initialize(9));
const sc=mini.Search.prototype,cc=mini.internals.CubieCube.prototype;
const original=[sc.initPhase2Pre,cc.getCPermSym,cc.getEPermSym];
require('./permutation-probes.cjs').install(Number(process.argv[2]||3));
const fast=[sc.initPhase2Pre,cc.getCPermSym,cc.getEPermSym],time=[0,0];let changed=0;
for(let i=0;i<Number(process.argv[3]||40);i++){
 const c=b.generateCube('timed-probes-hour',i/10|0,i%10),out=[];
 for(const j of (i%2?[1,0]:[0,1])){
  [sc.initPhase2Pre,cc.getCPermSym,cc.getEPermSym]=j?fast:original;
  const t=performance.now(),s=solver.start(c.cube,{maxPreMoves:4});
  solver.improve(s,140000,14,2900000);solver.improve(s,160000,14,2400000);
  time[j]+=performance.now()-t;
  if(!b.checkSolution(c.cube,c.par,Buffer.from(s.moves.join(' '))).solved)throw Error('Invalid probe');
  out[j]=s.moves.join(' ');
 }
 if(out[0]!==out[1])changed++;
 if(i%5===4)console.log(i+1,time.map(Math.round),changed);
}
