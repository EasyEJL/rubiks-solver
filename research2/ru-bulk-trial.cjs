'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const bench=require('../dev/bench.cjs'),db=require('../phase-database.cjs'),b=require('./ru-ball.cjs'),finder=require('./ru-bulk.cjs');
const [tag,n,start,option]=process.argv.slice(2),opts=JSON.parse(option||'{}');
const t=performance.now(),table=db.initialize(opts.pdb||9),ball=b.build(7),engine=finder.build(table,ball,opts),init=performance.now()-t;
const rows=[];
for(let k=+start;k<+start + +n;k++){
 const set=k/10|0,i=k%10,c=bench.generateCube('research-hour-v2',set,i);
 const base=JSON.parse(fs.readFileSync('.work/hour-baselines/research-hour-v2/'+set+'/result.json')).rows[i];assert.equal(c.cube,base.cube);
 const time=performance.now(),r=engine.search(c.cube,base.moves),ms=performance.now()-time;
 const verdict=bench.checkSolution(c.cube,c.par,Buffer.from(r.moves.join(' ')));assert(verdict.solved);
 rows.push({k,before:base.length,after:r.moves.length,ms,gain:(verdict.points-base.points)*1000,...r});
 if(r.nodes)console.log(k,base.length,r.moves.length,Math.round(ms),r.nodes,r.checks,r.pairs,r.eligible);
 fs.writeFileSync('.work/ru-bulk-'+tag+'.json',JSON.stringify({init,opts,rows}));
}
const mean=f=>rows.reduce((sum,v)=>sum+v[f],0)/rows.length;
console.log({init,meanMs:mean('ms'),gain:mean('gain'),nodes:mean('nodes')});

