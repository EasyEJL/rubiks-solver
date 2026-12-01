'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {tokens,apply,solved,checkSolution}=require('../dev/bench.cjs');
const trace=require('../benchmarks/forensic-trace.json');
const dir=path.resolve('.work/forensic'),jobs=[];
for(const cube of trace.rows) {
  const moves=cube.submittedMoves.split(' ').map(m=>tokens.indexOf(m));
  for(const right of [false,true]) {
    const order=right?moves.slice().reverse():moves.slice(),seen=new Set();
    for(let i=0;i<order.length;i++){
      const m=order[i],axis=Math.floor(m/3)%3;
      if(!order.slice(0,i).every(k=>Math.floor(k/3)%3===axis))break;
      if(seen.has(m))continue;seen.add(m);
      const residual=order.slice(0,i).concat(order.slice(i+1));if(right)residual.reverse();
      jobs.push({index:cube.index,side:right?'last':'first',turn:tokens[m],incumbent:moves.length,
        facelets:apply(solved,residual)});
    }
  }
}
if(process.argv[2]==='inputs'){
  fs.writeFileSync(path.join(dir,'endpoints.txt'),jobs.map(x=>x.facelets).join('\n')+'\n');
}else{
  const rows=fs.readFileSync(path.join(dir,'endpoints.jsonl'),'utf8').trim().split(/\r?\n/)
    .map(JSON.parse).filter(x=>x.type==='solved').sort((a,b)=>a.index-b.index);
  assert.equal(rows.length,jobs.length);
  const output=jobs.map(({facelets,...j},i)=>{
    const r=rows[i];assert(r.ok && r.metric==='htm');assert.equal(r.index,i);
    const v=checkSolution(facelets,0,Buffer.from(r.moves));assert(v.solved);assert.equal(v.length,r.length);
    return {...j,shortestWithEnd:1+r.length};
  });
  fs.writeFileSync('benchmarks/forensic-endpoints.json',JSON.stringify(output,null,2)+'\n');
  console.log(output.filter(r=>r.shortestWithEnd<r.incumbent));
}
