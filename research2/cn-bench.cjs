'use strict';
const fs=require('node:fs');
const bench=require('../dev/bench.cjs'),table=require('../phase-database.cjs').initialize(9);
const config=JSON.parse(process.argv[2]||'{}'),sets=(process.argv[3]||'0,1,2').split(',').map(Number);
const started=performance.now(),method=config.block?require('./cn-block.cjs').createBlock(table,config):require('./cn-eo.cjs').createEO(table,config);
const init=performance.now()-started,records=[];
for(const set of sets){
  const old=JSON.parse(fs.readFileSync('.work/hour-baselines/research-hour-v2/'+set+'/result.json'));
  const result={set,rows:[],start:old.score,score:0,ms:0};let n=0;
  const eligible=new Set(old.rows.filter(r=>r.length>=(config.threshold??15)).sort((a,b)=>b.length-a.length).slice(0,config.top??10).map(r=>r.id));
  for(const row of old.rows) {
    const begin=performance.now();
    const r=eligible.has(row.id)?method(row.cube,row.moves):{moves:row.moves};
    const elapsed=performance.now()-begin;
    const verdict=bench.checkSolution(row.cube,row.par,Buffer.from(r.moves.join(' ')));
    if(!verdict.solved)throw Error('invalid '+set+'/'+row.id+': '+r.moves.join(' '));
    result.rows.push({id:row.id,from:row.length,to:r.moves.length,ms:elapsed,nodes:r.nodes,checks:r.checks,quals:r.qual,pairs:r.pairCount,discoveries:r.discoveries});
    result.score+=verdict.points*100;result.ms+=elapsed;n+=r.moves.length<row.length;
  }
  result.score=Math.round(result.score);records.push(result);
  console.log(set,old.score,result.score,Math.round(result.ms),n,JSON.stringify(result.rows.map(r=>[r.from,r.to])));
}
const mean=k=>records.reduce((n,r)=>n+r[k],0)/records.length;
console.log('mean',mean('start'),mean('score'),mean('ms'),'max',Math.max(...records.map(r=>r.ms)),'init',init);
fs.writeFileSync('.work/cn-eo-'+Object.values(config).join('-')+'-'+sets.join('_')+'.json',JSON.stringify({config,init,records}));
