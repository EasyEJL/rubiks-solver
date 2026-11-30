'use strict';
const fs=require('node:fs'),{checkSolution,generateCube}=require('../dev/bench.cjs');
const {make,names,inv}=require('./policy-search.cjs'),{internals:{CubieCube}}=require('../vendor/min2phase.cjs');
const [tag='initial',num='50',opts='{}']=process.argv.slice(2),opt=JSON.parse(opts);
const t=require('../exact.cjs').initialize(9);require('../solver.cjs').initialize(t);
const a=performance.now(),p=opt.pw===0?null:require('./policy-heat.cjs').build(t);
const pieces=opt.local?require('./policy-local.cjs').build(opt.local):null; const cr=opt.corners?require('./policy-corners.cjs').build(t):null; const er=opt.edges?require('./policy-edges.cjs').build(t):null; const nbr=opt.neigh?require('./policy-neighborhood.cjs').use(t,JSON.parse(fs.readFileSync('.work/policy2-neighborhood-model.json'))):null; const omit=opt.marg?require('./policy-omit.cjs').build(opt.shapes||'star,pair,opstar,oppair'):null; const local=pieces||cr||er||nbr||omit?(c,d)=>(omit?Math.max(...omit(c,d))*opt.marg/(128*8):0)+(nbr?opt.neigh*nbr(c,d):0)+(pieces?pieces(c,d):0)+(cr?opt.corners*cr.rank(c,d):0)+(er?opt.edges*er.rank(c,d):0):null;
const engine=opt.mjoin?require('./policy-missing-join.cjs').build(t,p,opt):opt.missing?require('./policy-missing-search.cjs').build(t,p,{...opt,local}):opt.gbeam?require('./policy-guidedbeam.cjs').build(t,p,{...opt,local}):opt.guided?require('./policy-guided.cjs').build(t,p,{...opt,local}):opt.window?require('./policy-window.cjs').build(t,p,opt):opt.scouting?require('./policy-scout.cjs').build(t,p,{...opt,local}):opt.mixed?require('./policy-mixed.cjs').build(t,p,{...opt,local}):opt.old?{refine:require('../dev/generator-prior.cjs').makeRefiner(t,{width:3,candidates:8,probes:1500,screen:40})}:make(t,p,{...opt,local}),init=performance.now()-a,out=[];
const check=(r,ms)=>{const c=checkSolution(r.cube,r.par,Buffer.from(ms.join(' ')));if(!c.solved)throw Error('bad solution');return c.points;};
let points=0,base=0,gains=0,millis=0,counts=[0,0,0,0],sumRanks=0;
function normalize(path){let p=path.slice();for(let j=1;j<p.length;j++)if((p[j-1]/3|0)===(p[j]/3|0)+3)[p[j-1],p[j]]=[p[j],p[j-1]];return p;}
for(let i=0;i<+num;i++){
  if(opt.cal){
    const r=generateCube('policy2-calibration',i/10|0,i%10),cc=new CubieCube();cc.fromFacelet(r.cube);
    for(let rev=0;rev<2;rev++){
      const result=engine.ranked(cc,rev,true),word=normalize(rev?r.moves:r.moves.slice().reverse().map(inv));
      const code=word.slice(0,opt.width||3).reduce((s,m)=>18*s+m,0);
      const index=result.ranked.findIndex(e=>e.code===code);
      const rank=index<0?result.ranked.length+1:index+1;sumRanks+=rank;
      [1,8,32,128].forEach((n,j)=>counts[j]+=Number(index>=0&&rank<=n));
    }
    continue;
  }
  const folder='.work/hour-baselines/research-hour-v2/'+(i/10|0),r=JSON.parse(fs.readFileSync(folder+'/result.json')).rows[i%10];
  const begin=performance.now(),answer=engine.refine(r.cube,r.moves),ms=performance.now()-begin;
  const b=check(r,r.moves),v=check(r,answer);points+=v;base+=b;millis+=ms;gains+=Number(v>b);
  out.push({i,id:r.id,base:r.moves.length,len:answer.length,answer,ms:Math.round(ms),gain:v-b});
  if(i%10===9)console.log(i+1,Math.round((points-base)*1000/(i+1)),gains,Math.round(millis/(i+1)));
}
const info={tag,opt,n:+num,init:Math.round(init),base:Math.round(base*1000/num),score:Math.round(points*1000/num),gain:Math.round((points-base)*1000/num),gains,ms:Math.round(millis/num),counts,avgRank:sumRanks/(2*num),rss:Math.round(process.memoryUsage().rss/1048576),out};
fs.writeFileSync('.work/policy2-'+tag+'.json',JSON.stringify(info));console.log(JSON.stringify({...info,out:undefined}));












