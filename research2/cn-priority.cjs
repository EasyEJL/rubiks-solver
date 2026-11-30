'use strict';
const {CubieCube,moveCube}=require('../vendor/min2phase.cjs').internals;
const {loadNet}=require('./neural-ends.cjs');
const inverse=m=>m+2-2*(m%3);
function multiply(a,m,b){CubieCube.CornMult(a,moveCube[m],b);CubieCube.EdgeMult(a,moveCube[m],b);return b;}

// Predict free-end words once in the physical frame and test them against all
// block orientations. The stage keeps the most likely prefixes at each length.
function create(config,table) {
 const model=config.model?require('../.work/'+config.model+'.json'):null;
 const predict=model?loadNet(model):null;
 const local=config.local?require('./policy-local.cjs').build(config.local):null;
 const width=config.width??800,ending=config.take??width,minimum=config.min??3;
 const scratch=new CubieCube(),axes=new CubieCube();
 function rank(c,d){
   let result=0;
   if(config.local)result+=local(c,17-d)*(config.lw??1);
   if(config.bw) {
     axes.init(c.ca,c.ea);
     for(let a=0;a<3;a++) {
       result-=config.bw*table.h(axes.getTwst(),axes.getFlip(),axes.getSlice());
       if(a!==2)axes.URFConjugate();
     }
   }
   return result;
 }
 return function words(base,reverse) {
  const result=[];
  let beam=[{cube:base,word:[],last:6,lp:0}];
  for(let d=1;d<=config.left;d++) {
   const next=[];
   for(const item of beam){
    let norm=0,logits;
    if(predict){logits=predict(item.cube);const hi=Math.max(...logits.subarray(0,18));let den=0;
      for(let m=0;m<18;m++)den+=Math.exp(logits[m]-hi);norm=hi+Math.log(den);}
    for(let m=0;m<18;m++) {
     const face=m/3|0,last=item.last;
     if(last!==6&&(face===last||face===(reverse?last+3:last-3)))continue;
     const lp=item.lp+(predict?logits[m]-norm:0);
     if(config.local||config.bw)multiply(item.cube,m,scratch);
     next.push({from:item,m,last:face,lp,score:lp+(config.local||config.bw?rank(scratch,d):0)});
    }
   }
   next.sort((a,b)=>b.score-a.score);
   next.length=Math.min(next.length,Math.max(d>=minimum?ending:0,width));
   if(d>=minimum)
     result.push(next.slice(0,ending).map(entry=>entry.from.word.concat(entry.m).reverse().map(inverse)));
   if(next.length>width)next.length=width;
   beam=next.map(e=>({cube:multiply(e.from.cube,e.m,new CubieCube()),word:e.from.word.concat(e.m),last:e.last,lp:e.lp}));
  }
  // Give every depth a turn before a frame's work allowance runs out.
  const ordered=[];
  for(let i=0;i<ending;i++) for(const batch of result)if(i<batch.length)ordered.push(batch[i]);
  return ordered;
 };
}
module.exports={create};
