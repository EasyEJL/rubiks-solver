'use strict';
const {internals:{CubieCube,moveCube}}=require('../vendor/min2phase.cjs');
const solve=require('../solver.cjs');
const {improve:exact}=require('../exact.cjs');
const names=Array.from({length:18},(_,m)=>'URFDLB'[m/3|0]+['','2',"'"][m%3]);
const inverse=m=>m+2-2*(m%3);
function loadNet(model,simd=true) {
  const geometry=require('./rotation-features.cjs'),rot=new Uint8Array(20);
  const arrays=model.layers.map(layer=>{
    const buf=field=>Buffer.from(layer[field],'base64');
    const s=buf('scale'),b=buf('bias'),q=buf('q'),w=new Float32Array(layer.rows*layer.cols);
    const bias=new Float32Array(layer.rows);
    for(let r=0;r<layer.rows;r++){
      bias[r]=b.readFloatLE(r*4);const scale=s.readFloatLE(r*4);
      for(let j=0;j<layer.cols;j++)w[j*layer.rows+r]=q.readInt8(r*layer.cols+j)*scale;
    }
    return {rows:layer.rows,cols:layer.cols,w,bias,out:new Float32Array(layer.rows)};
  });
  if(simd){
    const binary=Buffer.from(require('./policy-kernel.cjs'),'base64');
    const {memory,layer:run}=new WebAssembly.Instance(new WebAssembly.Module(binary)).exports;
    const words=new Float32Array(memory.buffer),index=new Uint32Array(memory.buffer,0,128);
    let cursor=128;
    function put(data){cursor=(cursor+3)&~3;const at=cursor;words.set(data,at);cursor+=data.length;return at*4;}
    for(const layer of arrays){
      layer.wp=put(layer.w);layer.bp=put(layer.bias);layer.op=put(layer.out);
    }
    const last=arrays[arrays.length-1],result=new Float32Array(memory.buffer,last.op,last.rows);
    return cube=>{
      for(let slot=0;slot<20;slot++){
        const corner=slot<8,a=corner?cube.ca[slot]:cube.ea[slot-8];
        const ix=(a&15)*(corner?3:2)+(a>>4);
        index[slot]=slot*24+ix;
        if(model.relative)rot[slot]=geometry.raw[slot][ix];
      }
      let n=20;
      if(model.relative)for(let j=0;j<geometry.pairs.length;j++){
        const pair=geometry.pairs[j];
        index[n++]=480+j*24+geometry.relative[rot[pair[0]]][rot[pair[1]]];
      }
      let prev=0;
      for(let i=0;i<arrays.length;i++) {
        const a=arrays[i];run(prev,a.wp,a.bp,a.op,i?a.cols:n,a.rows*4,i?0:1);prev=a.op;
      }
      return result;
    };
  }
  function addTo(cube) {
    let layer=arrays[0],v=layer.out;
    v.set(layer.bias);
    for(let slot=0;slot<20;slot++){
      const corner=slot<8, a=corner?cube.ca[slot]:cube.ea[slot-8];
      const idx=slot*24+(a&15)*(corner?3:2)+(a>>4),off=idx*layer.rows;
      if(model.relative)rot[slot]=geometry.raw[slot][idx%24];
      for(let r=0;r<layer.rows;r++)v[r]+=layer.w[off+r];
    }
    if(model.relative)for(let j=0;j<geometry.pairs.length;j++){
      const [a,b]=geometry.pairs[j];
      const off=(480+j*24+geometry.relative[rot[a]][rot[b]])*layer.rows;
      for(let r=0;r<layer.rows;r++)v[r]+=layer.w[off+r];
    }
    for(let i=1;i<arrays.length;i++){
      layer=arrays[i];const dest=layer.out;
      dest.set(layer.bias);
      for(let j=0;j<layer.cols;j++){
        const a=v[j];if(a<=0)continue;
        for(let r=0,off=j*layer.rows;r<layer.rows;r++)dest[r]+=a*layer.w[off+r];
      }
      v=dest;
    }
    return v;
  }
  return addTo;
}
function makeRefiner(model,table){
 const predict=loadNet(model);
 function subgroup(c){
   let h=0;const a=new CubieCube().init(c.ca,c.ea);
   for(let i=0;i<3;i++){h+=table.h(a.getTwst(),a.getFlip(),a.getSlice());a.URFConjugate();}
   return h;
 }
 function improve(facelets,prior,opt={}) {
  const original=new CubieCube();original.fromFacelet(facelets);
  let best=prior,refinements=0,nodes=0,evals=0;
  const depth=opt.depth??5,width=opt.width??32,probes=opt.probes??250,cap=opt.exact??3000;
  const candidates=opt.candidates??12,valu=opt.value??0.18,hfactor=opt.hfactor??0.22;
  for(let dir=0;dir<2 && best.length>14;dir++){
   const base=dir?new CubieCube().invFrom(original):original;
   let beam=[{cube:base,word:[],lp:0,rank:0}];
   for(let k=0;k<depth;k++) {
     const next=[];
     for(const item of beam) {
       const logits=predict(item.cube);++evals;
       let total=0,peak=-Infinity;
       for(let m=0;m<18;m++)peak=Math.max(peak,logits[m]);
       for(let m=0;m<18;m++)total+=Math.exp(logits[m]-peak);
       const z=peak+Math.log(total),prev=(item.word.length?item.word[k-1]/3|0:-1);
       for(let m=0;m<18;m++){
         const f=m/3|0;
         if(prev>=0 && (f===prev || (dir===0?f===prev+3:f===prev-3)))continue;
         const cube=new CubieCube();
         CubieCube.CornMult(item.cube,moveCube[m],cube);CubieCube.EdgeMult(item.cube,moveCube[m],cube);
         const lp=item.lp+logits[m]-z, h=hfactor?subgroup(cube):0;
         next.push({cube,word:[...item.word,m],lp,rank:lp-hfactor*h});
       }
     }
     next.sort((a,b)=>b.rank-a.rank);
     beam=next.slice(0,width);
     if(valu && k===depth-1){
       for(const item of beam){
         const p=predict(item.cube);++evals;
         let z=0,total=0,top=-Infinity;
         for(let j=18;j<36;j++)top=Math.max(top,p[j]);
         for(let j=18;j<36;j++){const w=Math.exp(p[j]-top);total+=(j-17)*w;z+=w;}
         item.rank-=valu*total/z;
       }
       beam.sort((a,b)=>b.rank-a.rank);
     }
   }
   for(const item of beam.slice(0,candidates)){
     const face=item.cube.toFaceCube();
     let answer=null;
     if(cap){
       const dummy=new Array(best.length-item.word.length);
       const r=exact(face,dummy,cap,{dual:false});
       nodes+=r.nodes;
       if(r.moves!==dummy)answer=r.moves;
     }
     if(probes && !answer){
       const s=solve.start(face,{maxPreMoves:4});
       s.search.sol=Math.min(s.search.sol,best.length-item.word.length+1);
       answer=solve.improve(s,probes,14-item.word.length,probes*25);
     }
     ++refinements;
     if(answer){
       const seq=item.word.concat(answer.map(s=>names.indexOf(s)));
       if(dir)seq.reverse();
       const result=seq.map(m=>names[dir?inverse(m):m]);
       if(result.length<best.length)best=result;
     }
   }
  }
  return {moves:best,refinements,nodes,evals};
 }
 return {improve};
}
module.exports={makeRefiner,loadNet};
if(require.main===module){
 const fs=require('node:fs'),db=require('../phase-database.cjs').initialize(9),bench=require('../dev/bench.cjs');solve.initialize(db);
 const [file,start,count,settings,out]=process.argv.slice(2);
 const opt=JSON.parse(settings),refiner=makeRefiner(JSON.parse(fs.readFileSync(file)),db),rows=[];
 for(let i=+start;i<+start+(+count);i++){
  const c=JSON.parse(fs.readFileSync('.work/hour-baselines/research-hour-v2/'+Math.floor(i/10)+'/result.json')).rows[i%10];
  const t=performance.now(),r=refiner.improve(c.cube,c.moves,opt);
  const verdict=bench.checkSolution(c.cube,c.par,Buffer.from(r.moves.join(' ')));
  if(!verdict.solved)throw Error('Invalid neural search');
  rows.push({i,before:c.length,len:r.moves.length,ms:Math.round(performance.now()-t),gain:(verdict.points-c.points)*1000,...r});
  fs.writeFileSync(out,JSON.stringify(rows));
 }
}
