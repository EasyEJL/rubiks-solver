'use strict';
const {internals:{CubieCube,moveCube}}=require('../vendor/min2phase.cjs');
const {loadNet}=require('./neural-ends.cjs');
const {solves}=require('../cube-replay.cjs');
const {improve:exact}=require('../exact.cjs'),solver=require('../solver.cjs');
const names=Array.from({length:18},(_,m)=>'URFDLB'[m/3|0]+['','2',"'"][m%3]);
const inv=m=>m+2-2*(m%3);
function mult(a,b){const c=new CubieCube();CubieCube.CornMult(a,b,c);CubieCube.EdgeMult(a,b,c);return c;}
function simplify(word){
  const out=[];
  for(const m of word){
    let i=out.length-1;
    const f=m/3|0;
    if(i>=0 && (out[i]/3|0)!==f && (out[i]/3|0)%3===f%3)--i;
    if(i<0 || (out[i]/3|0)!==f){out.push(m);continue;}
    const power=(out[i]%3+m%3+2)%4;
    if(power)out[i]=3*f+power-1;else out.splice(i,1);
  }
  return out;
}
function makeBilateral(model,db){
 const predict=loadNet(model);
 const axes=new CubieCube();
 function bounds(c){
  axes.init(c.ca,c.ea);
  let sum=0,max=0;
  for(let i=0;i<3;i++){
   const h=db.h(axes.getTwst(),axes.getFlip(),axes.getSlice());sum+=h;max=Math.max(h,max);
   axes.URFConjugate();
  }
  return sum*32+max;
 }
 function policy(c,last,r,remaining){
  const v=predict(c),p=new Float32Array(18);let mx=-Infinity,tot=0;
  for(let m=0;m<18;m++){mx=Math.max(mx,v[m]);p[m]=v[m];}
  for(let m=0;m<18;m++)tot+=Math.exp(p[m]-mx);
  const z=mx+Math.log(tot);
  let conf=-Infinity,entropy=0;
  for(let m=0;m<18;m++){
   const face=m/3|0;
   if(last>=0&&(face===last || (r?face===last-3:face===last+3))){p[m]=-Infinity;continue;}
   p[m]-=z;conf=Math.max(conf,p[m]);entropy-=Math.exp(p[m])*p[m];
  }
  let top=-Infinity,mass=0,moment=0;
  for(let i=18;i<36;i++)top=Math.max(top,v[i]);
  for(let i=18;i<36;i++){const w=Math.exp(v[i]-top);mass+=w;moment+=(i-17)*w;}
  const d=Math.max(1,Math.min(18,remaining));
  return {p,conf,entropy,value:moment/mass,lengthLike:v[17+d]-top-Math.log(mass)};
 }
 function improve(facelets,incumbent,opt={}){
  const parent=new CubieCube();parent.fromFacelet(facelets);
  const rootInverse=new CubieCube().invFrom(parent);
  let best=incumbent, nodes=0, evals=0;
  const width=opt.width??48,depth=opt.depth??5,lastK=opt.candidates??20;
  const heuristic=opt.h??0.18,values=opt.values??0.2,gamma=opt.gamma??1;
  let beam=[{a:parent,b:rootInverse,l:[],r:[],left:1,right:1,ls:-1,rs:-1,lp:0}];
  for(let k=0;k<depth && beam.length;k++){
    let batch=[];
    const seen=new Set();
    for(const item of beam){
      const f=policy(item.a,item.rs,0,17-k);
      const g=policy(item.b,item.ls,1,17-k);
      evals+=2;
      let sides;
      switch(opt.direction){
        case 'fixed':sides=[k%2];break;
        case 'one':sides=[0];break;
        case 'switch':sides=[k*2>=depth?1:0];break;
        case 'both':sides=[0,1];break;
        default:sides=k===0?[0,1]:[g.conf>f.conf?1:0];
      }
      for(const side of sides){
       const p=side?g:f,normality=(f.lengthLike+g.lengthLike)*values;
       for(let m=0;m<18;m++){
        if(!Number.isFinite(p.p[m]))continue;
        const left=side?item.left*19+m+1:item.left,right=side?item.right:item.right*19+m+1;
        if(sides.length>1){const key=left+','+right;if(seen.has(key))continue;seen.add(key);}
        const a=side?mult(moveCube[inv(m)],item.a):mult(item.a,moveCube[m]);
        const b=side?mult(item.b,moveCube[m]):mult(moveCube[inv(m)],item.b);
        const ha=bounds(a),hb=opt.fastH?ha:bounds(b),bound=Math.max(ha&31,hb&31);
        if(bound>best.length-2-k)continue;
        const lp=item.lp*gamma+p.p[m];
        const rank=lp-heuristic*((ha>>5)+(hb>>5))+normality;
        batch.push({a,b,l:side?[...item.l,m]:item.l,r:side?item.r:[...item.r,m],
                    ls:side?m/3|0:item.ls,rs:side?item.rs:m/3|0,lp,rank,left,right});
       }
      }
    }
    batch.sort((a,b)=>b.rank-a.rank);beam=batch.slice(0,width);
  }
  for(const item of beam.slice(0,lastK)){
    const face=item.a.toFaceCube(),dummy=new Array(Math.max(0,best.length-depth));
    let answer=null;
    if(opt.exact!==0 && dummy.length){
      const r=exact(face,dummy,opt.exact??2000,{dual:false});
      nodes+=r.nodes;if(r.moves!==dummy)answer=r.moves;
    }
    if(!answer && opt.probes>0){
      const s=solver.start(face,{maxPreMoves:4});
      s.search.sol=Math.min(s.search.sol,best.length-depth+2);
      answer=solver.improve(s,opt.probes,14-depth,opt.probes*22);
    }
    if(answer){
      const seq=simplify([...item.r,...answer.map(m=>names.indexOf(m)),...item.l.toReversed().map(inv)]);
      const cand=seq.map(m=>names[m]);
      if(cand.length<best.length && solves(parent,cand))best=cand;
    }
  }
  return {moves:best,nodes,evals};
 }
 return {improve};
}
module.exports={makeBilateral};
if(require.main===module){
 const fs=require('node:fs'),db=require('../phase-database.cjs').initialize(9),bench=require('../dev/bench.cjs');solver.initialize(db);
 const [file,start,count,settings,out]=process.argv.slice(2),opt=JSON.parse(settings);
 const refiner=makeBilateral(JSON.parse(fs.readFileSync(file)),db),rows=[];
 for(let i=+start;i<+start+(+count);i++){
  const c=JSON.parse(fs.readFileSync('.work/hour-baselines/research-hour-v2/'+Math.floor(i/10)+'/result.json')).rows[i%10];
  const t=performance.now(),r=refiner.improve(c.cube,c.moves,opt);
  const verdict=bench.checkSolution(c.cube,c.par,Buffer.from(r.moves.join(' ')));
  if(!verdict.solved)throw Error('Invalid bilateral solution');
  rows.push({i,before:c.length,len:r.moves.length,ms:Math.round(performance.now()-t),gain:(verdict.points-c.points)*1000,...r});
  fs.writeFileSync(out,JSON.stringify(rows));
 }
}
