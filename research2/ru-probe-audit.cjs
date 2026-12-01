'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),phase=require('../vendor/min2phase.cjs'),bench=require('../dev/bench.cjs'),solver=require('../solver.cjs');
solver.initialize();const {CubieCube,moveCube}=phase.internals,originalC=CubieCube.prototype.getCPermSym,originalE=CubieCube.prototype.getEPermSym;
const snapshots=Array.from({length:40320},(_,k)=>{const q=new CubieCube();q.setCPerm(k);q.setEPerm(k);return [originalC.call(q),originalE.call(q)];});
const table=require('../phase-database.cjs').initialize(9);solver.initialize(table);require('./permutation-probes.cjs').install(2);
const q=new CubieCube();for(let k=0;k<40320;k++){q.setCPerm(k);q.setEPerm(k);assert.equal(q.getCPermSym(),snapshots[k][0]);assert.equal(q.getEPermSym(),snapshots[k][1]);}
const baseline=new Set(),refined=new Set();for(let k=0;k<240;k++){
 const c=bench.generateCube('research-hour-v2',k/10|0,k%10),s=solver.start(c.cube,{maxPreMoves:4});
 assert(bench.checkSolution(c.cube,c.par,Buffer.from(s.moves.join(' '))).solved);
 const moves=solver.improve(s,400,14,9000);
 assert(bench.checkSolution(c.cube,c.par,Buffer.from(moves.join(' '))).solved);
 baseline.add(s.moves.length);refined.add(moves.length);
}
console.log('All 40,320 corner and edge subgroup ranks agree with upstream and 480 baseline/refined output replays pass.');
