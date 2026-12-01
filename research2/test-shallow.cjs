'use strict';
const bench=require('../dev/bench.cjs');
const table=require('../phase-database.cjs').initialize(9);
const original=require('../solver.cjs');
original.initialize(table);
const phase=require('../phase-one.cjs'), started=performance.now();
require('./permutation-probes.cjs').install(2);
phase.phaseOne=t=>require('./shallow-phase.cjs').compactPhase(t,Number(process.argv[2]||5));
delete require.cache[require.resolve('../solver.cjs')];
const fast=require('../solver.cjs');
fast.initialize(table);
console.log('Compact phase-one init ms',Math.round(performance.now()-started));
const sums=[0,0];
for(let i=0;i<Number(process.argv[3]||40);++i){
  const c=bench.generateCube('compact-phase-bench-v1',i/10|0,i%10), outputs=[];
  for(const j of (i%2?[1,0]:[0,1])){
    const solver=j?fast:original,t=performance.now(),s=solver.start(c.cube,{maxPreMoves:4});
    solver.improve(s,140000,14,2900000);
    solver.improve(s,160000,14,2400000);
    sums[j]+=performance.now()-t;
    outputs[j]=[s.moves.join(' '),s.workUsed,s.search.probe,s.search.sol].join('/');
    if(!bench.checkSolution(c.cube,c.par,Buffer.from(s.moves.join(' '))).solved)throw Error('Bad solution '+i);
  }
  if(outputs[0]!==outputs[1])throw Error('Different traversal '+i+' '+outputs.join(' vs '));
  if(i%5===4)console.log(i+1,sums.map(Math.round),Math.round(1000*(1-sums[1]/sums[0]))/10+'%');
}
