'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const bench=require('../dev/bench.cjs'),{build}=require('./ru-triple.cjs');
const [rad,mid,n,start,prefixCount]=process.argv.slice(2).map(Number);
const t=performance.now(),solver=build(rad||6,mid||8),init=performance.now()-t;
const seed='research-hour-v2',rows=[];
console.log('ready',Math.round(init),solver.book.an,solver.book.words.length,solver.dict.size,solver.views.length);
const extra=[[]];for(let m=0;m<(prefixCount||0);m++)extra.push([m]);
for(let k=start||0;k<(start||0)+(n||10);k++){
 const set=k/10|0,i=k%10,c=bench.generateCube(seed,set,i);
 const base=JSON.parse(fs.readFileSync('.work/hour-baselines/'+seed+'/'+set+'/result.json')).rows[i];assert.equal(base.cube,c.cube);
 const ts=performance.now(),r=solver.search(c.cube,base.moves,{views:prefixCount||8}),ms=performance.now()-ts;
 const v=bench.checkSolution(c.cube,c.par,Buffer.from(r.moves.join(' ')));assert(v.solved);
 rows.push({k,before:base.moves.length,after:r.moves.length,points:v.points,gain:(v.points-base.points)*1000,ms,pairs:r.pairs,hits:r.hits,checks:r.checks,moves:r.moves});
 console.log(k,base.moves.length,r.moves.length,Math.round(ms),r.pairs,r.filtered,r.checks,r.hits);
 fs.writeFileSync('.work/ru-triple-'+[rad,mid,n,start,prefixCount].join('-')+'.json',JSON.stringify({init,rows}));
}
const avg=f=>rows.reduce((s,x)=>s+x[f],0)/rows.length;console.log({gain:avg('gain'),ms:avg('ms'),init});

