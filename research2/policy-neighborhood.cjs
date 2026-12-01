'use strict';
const {internals:{CubieCube,moveCube}}=require('../vendor/min2phase.cjs');
// Empirical density ratios for the distance of a phase-one coset and its
// 18 neighbors. This explicitly measures the generator-conditioned frequency
// of local geodesic multiplicity, including the censored outer radius.
function create(t){
  const bins=11*19*19;
  let cache=new Map();
  function local(tw,f,s){
    const key=(s*2048+f)*2187+tw;
    let v=cache.get(key);if(v!==undefined)return v;
    const h=t.h(tw,f,s);let down=0,same=0;
    for(let m=0;m<18;m++){
      const d=t.h(t.twist.moves[tw*18+m],t.flip.moves[f*18+m],t.slice.moves[s*18+m]);
      down+=Number(d<h);same+=Number(d===h);
    }
    v=(h*19+down)*19+same;
    if(cache.size>=250000)cache.clear();
    cache.set(key,v);return v;
  }
  const ax=Array.from({length:3},()=>({ca:new Uint32Array(8*64),ef:new Uint32Array(12*32),ei:new Uint32Array(12*32)}));
  const masks=new Uint16Array(4096),a=new CubieCube();
  for(let s=0;s<495;s++){a.setSlice(s);let k=0;for(let i=0;i<12;i++)if((a.ea[i]&12)===8)k+=1<<i;masks[k]=s;}
  for(let ct=0;ct<2;ct++){
    const size=ct?12:8,mod=ct?2:3,field=ct?'ea':'ca',rotation=CubieCube.urf1[field].map(v=>v&15);
    for(let pos=0;pos<size;pos++)for(let piece=0;piece<size;piece++)for(let ori=0;ori<mod;ori++){
      const value=piece|(ori<<4);a[field][pos]=value;let slot=pos;
      for(const table of ax){
        const p=a[field][slot]&15,o=a[field][slot]>>4;
        if(ct){table.ef[pos*32+value]=(slot===11?0:o<<(10-slot))|(p>=8?1<<(11+slot):0);table.ei[pos*32+value]=(p===11?0:o<<(10-p))|(slot>=8?1<<(11+p):0);}
        else{table.ca[pos*64+value]=(slot===7?0:o*3**(6-slot))|((p===7?0:(3-o)%3*3**(6-p))<<12);}
        a.URFConjugate();slot=rotation.indexOf(slot);
      }
    }
  }
  const features=new Uint16Array(6);
  function get(c){
    for(let j=0;j<3;j++){
      const {ca,ef,ei}=ax[j];let co=0,fo=0,io=0;
      for(let i=0;i<8;i++)co+=ca[i*64+c.ca[i]];
      for(let i=0;i<12;i++){const k=i*32+c.ea[i];fo|=ef[k];io|=ei[k];}
      features[j]=local(co&4095,fo&2047,masks[fo>>>11]);features[j+3]=local(co>>>12,io&2047,masks[io>>>11]);
    }
    return features;
  }
  return {bins,get};
}
function train(t,n=180000){
  const model=create(t),z=new CubieCube(),x=new CubieCube(),y=new CubieCube();
  const hist=Array.from({length:19},()=>new Int32Array(model.bins)),totals=new Uint32Array(19);
  let seed=0x71a93daf;
  function random(n){seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)%n;}
  for(let i=0;i<n;i++){
    const target=i%5===0?0:3+random(16),length=target||42;
    let from=x.init(z.ca,z.ea),to=y,last=-1;
    for(let k=0;k<length;k++){
      let m,face;do{m=random(18);face=m/3|0;}while(face===last||face===last-3);
      CubieCube.CornMult(from,moveCube[m],to);CubieCube.EdgeMult(from,moveCube[m],to);
      [from,to]=[to,from];last=face;
    }
    for(const k of model.get(from)){hist[target][k]++;totals[target]++;}
  }
  return hist.map((counts,d)=>{
    if(!d||!totals[d])return null;
    const ref=hist[0],base=totals[0]/totals[d],hcounts=new Int32Array(11),href=new Int32Array(11);
    for(let k=0;k<counts.length;k++){hcounts[k/361|0]+=counts[k];href[k/361|0]+=ref[k];}
    const out=new Float32Array(counts.length);
    for(let k=0;k<counts.length;k++){
      const h=k/361|0,prior=base*(hcounts[h]+1)/(href[h]+1);
      const v=(counts[k]*base+prior*8)/(ref[k]+8);
      out[k]=Math.max(-8,Math.min(14,Math.log(v)));
    }
    return Buffer.from(out.buffer).toString('base64');
  });
}
function use(t,weights){
 const {get}=create(t),rows=weights.map(x=>x?new Float32Array(Uint8Array.from(Buffer.from(x,'base64')).buffer):null);
 return (c,d)=>{const r=rows[Math.max(3,Math.min(18,d))],f=get(c);return r[f[0]]+r[f[1]]+r[f[2]]+r[f[3]]+r[f[4]]+r[f[5]];};
}
module.exports={train,use};
if(require.main===module){
 const fs=require('fs'),t=require('../exact.cjs').initialize(9),s=performance.now();const w=train(t,Number(process.argv[2]||180000));
 fs.writeFileSync('.work/policy2-neighborhood-model.json',JSON.stringify(w));console.log('calibration ms',performance.now()-s);
}
