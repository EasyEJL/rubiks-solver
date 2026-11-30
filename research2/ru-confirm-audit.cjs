'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const {generateCube,checkSolution}=require('../dev/bench.cjs'),crypto=require('node:crypto');
const source='.work/hour-confirmation-optimal.jsonl';
const lines=fs.readFileSync(source,'utf8').trim().split(/\r?\n/).map(l=>JSON.parse(l));
const summary=lines.find(x=>x.type==='total');assert.equal(summary.cubes,120);assert.equal(summary.metric,'htm');
const byIndex=new Map(lines.filter(x=>x.type==='solved').map(x=>[x.index,x]));assert.equal(byIndex.size,120);
const rows=[];for(let i=0;i<120;i++){
 const a=byIndex.get(i),set=i/10|0,idx=i%10,c=generateCube('confirmation-hour-v2',set,idx);
 assert(a&&a.ok&&a.metric==='htm');
 const verdict=checkSolution(c.cube,c.par,Buffer.from(a.moves));assert(verdict.solved);assert.equal(verdict.length,a.length);
 rows.push({i,set,idx,par:c.par,htm:a.length,points:verdict.points,inputSha256:crypto.createHash('sha256').update(c.cube).digest('hex')});
}
const sets=Array.from({length:12},(_,s)=>Math.round(rows.slice(s*10,s*10+10).reduce((u,x)=>u+100*x.points,0)));
const mean=sets.reduce((a,b)=>a+b)/12,raw=rows.reduce((sum,r)=>sum+1000*r.points,0)/120;
const report={seed:'confirmation-hour-v2',solver:'egg-solver h6, HTM optimal search',metric:summary.metric,cubes:rows.length,meanScore:mean,rawMeanScore:raw,sets,rows};
fs.writeFileSync('.work/ru-confirmation-verified.json',JSON.stringify(report));
console.log('All 120 optimal witnesses passed independent sticker replay. Aggregate report saved.');
