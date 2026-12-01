'use strict';

const fs=require('node:fs'),assert=require('node:assert/strict');
const {tokens,checkSolution}=require('../dev/bench.cjs');
const {internals:{CubieCube, moveCube}}=require('../vendor/min2phase.cjs');
const {init}=require('./prefix-trace.cjs');
const exact=require('../exact.cjs'),solver=require('../solver.cjs');
const {simplify}=require('../research2/policy-final.cjs');
const inv=m=>3*Math.floor(m/3)+2-m%3;
function center(cube, side, prefix) {
  let a=new CubieCube(),b=new CubieCube();assert.notEqual(a.fromFacelet(cube),-1);
  if(side){b.invFrom(a);[a,b]=[b,a];}
  for(const m of prefix){CubieCube.CornMult(a,moveCube[m],b);CubieCube.EdgeMult(a,moveCube[m],b);[a,b]=[b,a];}
  return a.toFaceCube();
}
function joined(prefix,suffix,side){
  let seq=simplify(prefix.concat(suffix.map(t=>tokens.indexOf(t))));
  if(side)seq=seq.reverse().map(inv);
  return seq.map(m=>tokens[m]);
}
function curves(oracle,trace,out){
 const rows=JSON.parse(fs.readFileSync(trace)),data=JSON.parse(fs.readFileSync(oracle)),extra=[];
 init();
 for(const row of rows){
  const c=data.find(x=>x.index===row.index),details=[];
  for(const [side,arr] of [row.forward,row.inverse].entries())for(const p of arr){
   const prefix=p.prefix.split(' ').map(t=>tokens.indexOf(t)),mid=center(c.cube,side,prefix);
   const probeLengths=[];
   for(const n of [0,4,16,64,256,900,2800,10000]){
    const s=solver.start(mid,{maxPreMoves:4});s.search.sol=Math.min(s.search.sol,row.before-2);
    solver.improve(s,n,11,n*22);const seq=joined(prefix,s.moves,side);
    assert.ok(checkSolution(c.cube,c.par,Buffer.from(seq.join(' '))).solved);probeLengths.push(seq.length);
   }
   const allowed=p.allowedProbes,allowIndex=[0,4,16,64,256,900,2800,10000].indexOf(allowed);
   assert.equal(probeLengths[allowIndex],p.length,'raw forced-length disagreement; apply signed simplification before interpreting this curve');
   const stop={length:c.optimal-prefix.length+1},start=performance.now(),r=exact.improve(mid,stop,1000000,{dual:false,lowerBound:c.optimal-prefix.length});
   let len=null;if(r.moves!==stop){const seq=joined(prefix,r.moves,side);assert.ok(checkSolution(c.cube,c.par,Buffer.from(seq.join(' '))).solved);len=seq.length;}
   details.push({side,prefix:p.prefix,rank:p.rank,probeLengths,exactLength:len,nodes:r.nodes,ms:Math.round(performance.now()-start)});
  }
  extra.push({index:c.index,details});fs.writeFileSync(out,JSON.stringify(extra,null,2)+'\n');
  console.log(c.index,details.map(d=>[d.side,d.rank,d.probeLengths,d.nodes,d.exactLength]));
 }
}
if(require.main===module)curves(...process.argv.slice(2));
module.exports={center,joined};
