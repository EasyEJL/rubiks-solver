'use strict';
const {rotate,ids}=require('./ru-rigid.cjs'),{cubeFor}=require('./ru-adjacent.cjs'),{generateCube}=require('../dev/bench.cjs');
require('../vendor/min2phase.cjs').initFull();
const n=+process.argv[2]||6,l=+process.argv[3]||7,total=+process.argv[4]||1500;
const keys=new Int32Array(1<<20).fill(-1),shapes=[],hits=[];
function comb(items,k,fn,mask=0,pos=0){
 if(k===0){fn(mask);return;}
 for(let i=pos;i<=items.length-k;i++)comb(items,k-1,fn,mask|(1<<items[i]),i+1);
}
function pieces(m){const out=[];for(let i=0;i<20;i++)if((m>>>i)&1)out.push(i);return out;}
comb(Array.from({length:20},(_,i)=>i),n,m=>{
 if(keys[m]>=0)return;
 const a=pieces(m),i=shapes.length;shapes.push(a);hits.push([]);
 for(const map of rotate){let z=0;for(const x of a)z|=1<<map[x];keys[z]=i;}
});
let seen=new Uint32Array(shapes.length),sample=[];
for(let t=0;t<total;t++){
 const a=ids(cubeFor(generateCube('research-hour-v2',t/10|0,t%10).moves.slice(0,l))),groups=Array.from({length:24},()=>[]);
 for(let i=0;i<20;i++)groups[a[i]].push(i);
 for(const g of groups)if(g.length>=n)comb(g,n,m=>{const i=keys[m];if(seen[i]!==t+1){hits[i].push(t);seen[i]=t+1;}});
}
const covered=new Uint8Array(total);
for(let j=0;j<12;j++){
 let best=-1,gain=-1;for(let i=0;i<hits.length;i++){let newb=0;for(const k of hits[i])newb+=1-covered[k];if(newb>gain){best=i;gain=newb;}}
 for(const k of hits[best])covered[k]=1;
 console.log(shapes[best].join(','),'individual',hits[best].length/total,'additional',gain/total,'total',covered.reduce((s,v)=>s+v,0)/total);
}
