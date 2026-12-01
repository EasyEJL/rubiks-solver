'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const {tokens}=require('../dev/bench.cjs'),{internals:{CubieCube}}=require('../vendor/min2phase.cjs');
const {init}=require('./prefix-trace.cjs'),{makeSearch}=require('./ranked-center.cjs');
const inv=m=>3*Math.floor(m/3)+2-m%3;
function prefixes(word,n,left){
 const out=new Set();
 function all(rest,path){
  if(path.length===n){out.add(path.join(','));return;}
  for(let i=0;i<rest.length;i++){
   const f=Math.floor(rest[i]/3),last=path.length?Math.floor(path.at(-1)/3):-1;
   if(f===last||last>=0&&(left?f===last+3:f===last-3))continue;
   if(rest.slice(0,i).some(m=>Math.abs(Math.floor(m/3)-f)!==3))continue;
   all(rest.slice(0,i).concat(rest.slice(i+1)),path.concat(rest[i]));
  }
 }
 all(word,[]);return out;
}
const [oracle,outfile,config]=process.argv.slice(2),rows=JSON.parse(fs.readFileSync(oracle));
const plans=(config?JSON.parse(config):[[0,3],[0,4],[1,3],[2,2],[0,5]]).map(([l,r])=>({l,r,take:8,nodes:10}));
const t=init(),engine=makeSearch(t,plans),out=[];
for(const p of plans){
 const list=[];
 for(const c of rows){
  const cube=new CubieCube();cube.fromFacelet(c.cube);
  const dirs=[];
  for(let side=0;side<2;side++){
   const found=[],valid=[];
   for(const w of c.words){
    let seq=w.map(v=>tokens.indexOf(v));if(side)seq=seq.reverse().map(inv);
    valid.push([prefixes(seq.slice().reverse(),p.l,true),prefixes(seq,p.r,false)]);
   }
   const scores=[],leftKeys=new Map(),rightKeys=new Map();
   engine.rank(cube,p,side,(li,ri,v,lw,rw)=>{
     if(!leftKeys.has(li))leftKeys.set(li,valid.map(([l])=>l.has(lw.join(','))));
     if(!rightKeys.has(ri))rightKeys.set(ri,valid.map(([,r])=>r.has(rw.join(','))));
     if(leftKeys.get(li).some((l,j)=>l&&rightKeys.get(ri)[j]))found.push({index:scores.length,value:v,left:lw,right:rw});
     scores.push(v);
   });
   for(const e of found){let rank=1;for(let j=0;j<scores.length;j++)if(scores[j]>e.value||scores[j]===e.value&&j<e.index)rank++;e.rank=rank;}
   assert.ok(found.length);dirs.push(found.sort((a,b)=>a.rank-b.rank));
  }
  list.push({index:c.index,dirs});
 }
 out.push({p,list});fs.writeFileSync(outfile,JSON.stringify(out,null,2)+'\n');
 console.log(p.l,p.r,list.map(x=>[x.index,x.dirs[0][0].rank,x.dirs[1][0].rank]));
}
