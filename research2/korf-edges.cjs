'use strict';
const {internals:{moveCube,CubieCube}}=require('../vendor/min2phase.cjs');
const population=42577920, placements=population/64;
const pop=new Uint8Array(4096),select=new Uint8Array(4096*12);
for(let mask=1;mask<4096;++mask){
  pop[mask]=1+pop[mask&(mask-1)];
  let n=0;
  for(let i=0;i<12;++i)if(mask&(1<<i))select[mask*12+n++]=i;
}
function rank(a){
  let avail=4095,r=0;
  for(let j=0;j<6;j++){
    const bit=1<<a[j];r=r*(12-j)+pop[avail&(bit-1)];avail^=bit;
  }
  return r;
}
function create() {
  const transition=new Uint32Array(placements*18),src=new Uint8Array(6),target=new Uint8Array(6);
  const moves=moveCube.map(c=>{
    const step=new Uint8Array(12);
    for(let j=0;j<12;j++)step[c.ea[j]&15]=j|((c.ea[j]>>4)<<4);
    return step;
  });
  for(let p=0;p<placements;++p){
    let k=p,avail=4095;
    for(let j=5;j>=0;j--){src[j]=k%(12-j);k=(k/(12-j))|0;}
    for(let j=0;j<6;j++){src[j]=select[avail*12+src[j]];avail^=1<<src[j];}
    for(let m=0;m<18;++m){
      let flip=0;
      for(let j=0;j<6;++j){const v=moves[m][src[j]];target[j]=v&15;flip|=(v>>4)<<j;}
      transition[p*18+m]=(rank(target)<<6)|flip;
    }
  }
  function step(index,m){return transition[(index>>>6)*18+m]^(index&63);}
  const groups=[[0,1,2,3,8,9],[4,5,6,7,10,11]];
  function coordinate(cube,g){
    let f=0;
    for(let i=0;i<12;i++){
      const v=cube.ea[i],j=groups[g].indexOf(v&15);
      if(j!==-1){src[j]=i;f|=(v>>4)<<j;}
    }
    return (rank(src)<<6)|f;
  }
  function breadthFirst(goal){
    const dist=new Uint8Array(population).fill(255),layers=[1];dist[goal]=0;
    let seen=1;
    for(let d=0;seen<population;++d){
      let count=0;
      if(seen<population/6){
        for(let i=0;i<population;i++){
          if(dist[i]!==d)continue;
          const row=(i>>>6)*18, f=i&63;
          for(let m=0;m<18;++m){
            const v=transition[row+m]^f;
            if(dist[v]===255){dist[v]=d+1;count++;}
          }
        }
      }else{
        for(let i=0;i<population;i++){
          if(dist[i]!==255)continue;
          const row=(i>>>6)*18,f=i&63;
          for(let m=0;m<18;++m)if(dist[transition[row+m]^f]===d){dist[i]=d+1;count++;break;}
        }
      }
      if(!count)throw Error('Incomplete six-edge BFS');
      layers.push(count);seen+=count;
    }
    const packed=new Uint8Array(population/2);
    for(let i=0;i<packed.length;i++)packed[i]=dist[2*i]|(dist[2*i+1]<<4);
    return {packed,layers,mean:layers.reduce((s,n,d)=>s+n*d,0)/population};
  }
  const solved=new CubieCube();
  const db=groups.map((_,g)=>breadthFirst(coordinate(solved,g)));
  const distance=(g,i)=>(db[g].packed[i>>>1]>>((i&1)*4))&15;
  return {step,coordinate,distance,db,transition};
}
module.exports={create};
if(require.main===module){
  const t=performance.now(),r=create(),ms=Math.round(performance.now()-t);
  const bench=require('../dev/bench.cjs'),assert=require('node:assert/strict');
  let comparisons=0;
  for(let i=0;i<500;i++){
    const cube=new CubieCube(),next=new CubieCube();
    cube.fromFacelet(bench.generateCube('korf-edge-check',i/10|0,i%10).cube);
    for(let g=0;g<2;g++){
      const state=r.coordinate(cube,g),d=r.distance(g,state);
      let closer=d===0;
      for(let m=0;m<18;m++){
        CubieCube.EdgeMult(cube,moveCube[m],next);
        const child=r.step(state,m),dist=r.distance(g,child);
        assert.equal(child,r.coordinate(next,g));assert(Math.abs(d-dist)<=1);
        if(dist<d)closer=true;
        comparisons++;
      }
      assert(closer);
    }
  }
  console.log(JSON.stringify({ms,comparisons,groups:r.db.map(x=>({layers:x.layers,mean:x.mean}))}));
}
