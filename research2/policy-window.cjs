'use strict';
const exact=require('../exact.cjs'),solver=require('../solver.cjs'),{internals:{CubieCube,moveCube}}=require('../vendor/min2phase.cjs');
const {names,inv}=require('./policy-search.cjs');
function build(t,p,opt){
 const {nodes=6000,probes=200,low=7,high=15,extra=1,rot=0}=opt;
 function product(a,m,b){CubieCube.CornMult(a,moveCube[m],b);CubieCube.EdgeMult(a,moveCube[m],b);return b;}
 function compact(a){const out=[];for(const m of a){
   const face=m/3|0;let j=out.length-1;if(j>=0&&(out[j]/3|0)!==face&&(out[j]/3|0)%3===face%3)--j;
   if(j<0||(out[j]/3|0)!==face){out.push(m);continue;}
   const pow=(out[j]%3+m%3+2)%4;if(pow)out[j]=face*3+pow-1;else out.splice(j,1);
 }return out;}
 function refine(facelets,inc){
   if(inc.length<=14)return inc;
   let best=inc,word=inc.map(m=>names.indexOf(m));
   const x=new CubieCube(),y=new CubieCube(),z=new CubieCube();
   for(let end=1;end<=word.length;end++){
     let a=x.init(z.ca,z.ea),b=y;
     for(let j=end-1;j>=0;j--){
       product(a,inv(word[j]),b);[a,b]=[b,a];
       const k=end-j;if(k<low||k>high||k===word.length)continue;
       const center=a.toFaceCube();
       function consider(moves){
         const out=compact(word.slice(0,j).concat(moves.map(m=>names.indexOf(m)),word.slice(end)));
         if(out.length<best.length)best=out.map(m=>names[m]);
       }
       if(nodes){const placeholder={length:k+extra};const r=exact.improve(center,placeholder,nodes,{dual:false});if(r.moves!==placeholder)consider(r.moves);}
       if(probes){const s=solver.start(center,{maxPreMoves:4});s.search.sol=Math.min(s.search.sol,k+extra);solver.improve(s,probes,k-1,probes*22);consider(s.moves);}
     }
   }
   return best;
 }
 return {refine};
}
module.exports={build};
