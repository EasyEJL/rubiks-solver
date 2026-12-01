'use strict';
const {raw,relative}=require('./rotation-features.cjs');
const mat=relative.map((_,a)=>relative[relative[a][0]]);
const rotate=Array.from({length:24},()=>new Uint8Array(20));
for(let p=0;p<20;p++)for(let src=p<8?0:8;src<(p<8?8:20);src++)for(let o=0;o<(p<8?3:2);o++){
 const val=(p<8?src*3:(src-8)*2)+o;rotate[raw[p][val]][src]=p;
}
function ids(c,out=new Uint8Array(20)){
 for(let p=0;p<8;p++){const a=c.ca[p],id=a&7;out[id]=raw[p][id*3+(a>>4)];}
 for(let p=0;p<12;p++){const a=c.ea[p],id=a&15;out[8+id]=raw[p+8][id*2+(a>>4)];}
 return out;
}
function shapes(n=4){
 const seen=new Set(),list=[];
 function enumerate(s,from){
  if(s.length<n){for(let i=from;i<20;i++)enumerate(s.concat(i),i+1);return;}
  if(seen.has(s.join(',')))return;
  const orbit=[];
  for(let g=0;g<24;g++){const z=s.map(v=>rotate[g][v]),key=z.slice().sort((a,b)=>a-b).join(',');seen.add(key);if(!orbit.some(r=>r.key===key))orbit.push({z,key,g});}
  list.push({shape:s,orbit});
 }
 enumerate([],0);return list;
}
module.exports={ids,shapes,mat,rotate};
if(require.main===module){
 const {generateCube}=require('../dev/bench.cjs'),ball=require('./ru-adjacent.cjs'),phase=require('../vendor/min2phase.cjs');phase.initFull();
 const sets=shapes(4),n=3000,l=+process.argv[2]||7;
 const samples=Array.from({length:n},(_,i)=>ids(ball.cubeFor(generateCube('research-hour-v2',i/10|0,i%10).moves.slice(0,l))));
 const hit=(x,z)=>z.every(i=>x[z[0]]===x[i]);let covered=new Set();
 for(let j=0;j<8;j++){
  let winner,gain=-1,total;for(const s of sets){let c=0,t=0;for(let i=0;i<n;i++)if(s.orbit.some(o=>hit(samples[i],o.z))){t++;if(!covered.has(i))c++;}
   if(c>gain){gain=c;total=t;winner=s;}
  }for(let i=0;i<n;i++)if(winner.orbit.some(o=>hit(samples[i],o.z)))covered.add(i);
  console.log(winner.shape,'orbits',winner.orbit.length,'cover',total/n,'gain',gain/n,'total',covered.size/n);
 }
}
