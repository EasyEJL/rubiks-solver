'use strict';
// A cubie's location and twist determine one of the 24 rigid cube rotations.
// Two cubies carried by the same face turn retain their relative rotation.
const dirs=['URF','UFL','ULB','UBR','DFR','DLF','DBL','DRB','UR','UF','UL','UB','DR','DF','DL','DB','FR','FL','BL','BR'].map(s=>[...s].map(c=>'URFDLB'.indexOf(c)));
const rotations=[[0,1,2,3,4,5]],index=new Map([['0,1,2,3,4,5',0]]);
const compose=(a,b)=>b.map(i=>a[i]);
for(let i=0;i<rotations.length;i++){
 for(const g of [[5,1,0,2,4,3],[0,5,1,3,2,4]]){
  const p=compose(g,rotations[i]);
  if(!index.has(p.join(','))){index.set(p.join(','),rotations.length);rotations.push(p);}
 }
}
if(rotations.length!==24)throw Error('Invalid rotation group');
const raw=dirs.map((slot,i)=>Array.from({length:24},(_,value)=>{
 const n=slot.length,home=dirs[(i<8?0:8)+Math.floor(value/n)],ori=value%n;
 const g=rotations.findIndex(r=>home.every((face,j)=>r[face]===slot[(j+ori)%n]));
 if(g<0)throw Error('Invalid position');
 return g;
}));
const inverse=rotations.map(r=>rotations.find(q=>index.get(compose(q,r).join(','))===0));
const relative=inverse.map(a=>rotations.map(b=>index.get(compose(a,b).join(','))));
const pairs=[];
for(let a=0;a<20;a++)for(let b=a+1;b<20;b++){
 const common=dirs[a].filter(t=>dirs[b].includes(t)).length;
 if(common>=(a<8?2:1))pairs.push([a,b]);
}
module.exports={raw,relative,pairs};
