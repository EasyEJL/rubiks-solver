'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const bench=require('../dev/bench.cjs'),exact=require('../exact.cjs'),{createEngine}=require('./ru-dual.cjs');
const args=process.argv.slice(2), radius=Number(args[0]||9),quota=Number(args[1]||1000000),n=Number(args[2]||30),kind=args[3]||'switched',start=Number(args[4]||0),target=Number(args[5]||16);
const t0=performance.now(),table=exact.initialize(radius),engine=createEngine(table),init=performance.now()-t0,rows=[];
const seed='research-hour-v2', reports=new Map();
for(let k=start;k<start+n;k++) {
 const set=(k/10)|0,id=k%10;
 if(!reports.has(set))reports.set(set,JSON.parse(fs.readFileSync('.work/hour-baselines/'+seed+'/'+set+'/result.json')));
 const data=reports.get(set).rows[id],c=bench.generateCube(seed,set,id);
 assert.equal(data.cube,c.cube);
 const depth=Math.min(target,data.moves.length-1);
 const t=performance.now();let result={moves:data.moves,nodes:0};
 if(data.moves.length>14){
    if(kind==='original') {
       const r=exact.improve(c.cube,Array(depth+1),quota,{lowerBound:depth});
       result={...r,moves:r.moves.length===depth?r.moves:data.moves};
    }else result=engine.target(c.cube,data.moves,depth,quota,{switch:kind!=='unswitched',reverse:kind==='reversed'});
 }
 const ms=performance.now()-t,verdict=bench.checkSolution(c.cube,c.par,Buffer.from(result.moves.join(' ')));
 assert(verdict.solved);
 rows.push({i:k,par:c.par,before:data.moves.length,after:result.moves.length,base:data.points,points:verdict.points,ms,nodes:result.nodes,switches:result.switches||0,answer:result.moves});
 console.log(k, data.moves.length,result.moves.length,Math.round(ms),result.nodes);
}
const avg=f=>rows.reduce((a,v)=>a+v[f],0)/rows.length;
const summary={kind,radius,quota,n,start,target,initMs:init,perCubeMs:avg('ms'),tenCubeMs:10*avg('ms'),meanScore:Math.round(1000*avg('points')),baseScore:Math.round(1000*avg('base')),meanDeltaHTM:avg('before')-avg('after'),meanNodes:avg('nodes'),meanSwitches:avg('switches')};
console.log(summary);fs.writeFileSync('.work/ru-'+[kind,radius,quota,n,start,target].join('-')+'.json',JSON.stringify({summary,rows}));
