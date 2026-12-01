'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const {CubieCube}=require('../vendor/min2phase.cjs').internals;
const b=require('../dev/bench.cjs'),table=require('../phase-database.cjs').initialize(9);
const begin=performance.now();
const edges=require('./korf-edges.cjs').create();
const cornerAPI=require('./korf-corners.cjs');
const corners=cornerAPI.build(table);
const cornerMoves=require('./corner-fast.cjs').makeCornerGate().move;
const init=performance.now()-begin;
const tm=table.twist.moves,fm=table.flip.moves,sm=table.slice.moves,am=table.axisMove,h=table.h;
const [depthArg='13',countArg='20',out='.work/korf-trial.json',startArg='0',capArg='0']=process.argv.slice(2);
const depth=+depthArg,rows=[];
function trial(cube,mode,target=depth){
  const start=new CubieCube();start.fromFacelet(cube);
  const axes=[],axis=new CubieCube().init(start.ca,start.ea);
  for(let i=0;i<3;i++){axes.push(axis.getTwst(),axis.getFlip(),axis.getSlice());axis.URFConjugate();}
  const root=[start.getCPerm(),edges.coordinate(start,0),edges.coordinate(start,1),...axes];
  const classic=mode!=='subgroup',subgroup=mode!=='korf',word=[],solutions=[];
  let expanded=0,generated=0;
  function visit(left,last,cp,e0,e1,t0,f0,s0,t1,f1,s1,t2,f2,s2){
    if(+capArg && expanded>=+capArg)return true;
    if(!left){
      const moves=word.map(m=>'URFDLB'[m/3|0]+['','2',"'"][m%3]).join(' ');
      if(b.checkSolution(cube,16,Buffer.from(moves)).solved){solutions.push(moves);return true;}
      return false;
    }
    ++expanded;
    for(let face=0;face<6;face++){
      if(face===last||face===last-3)continue;
      for(let m=face*3;m<face*3+3;++m){
        ++generated;
        const a=tm[t0*18+m];
        let p=classic && mode!=='late'?cornerMoves[cp*18+m]:0;
        if(classic && mode!=='late' && corners.bound(p,a)>=left)continue;
        let x=classic && mode!=='late'?edges.step(e0,m):0;
        if(classic && mode!=='late' && edges.distance(0,x)>=left)continue;
        let y=classic && mode!=='late'?edges.step(e1,m):0;
        if(classic && mode!=='late' && edges.distance(1,y)>=left)continue;
        let f=0,s=0,tb=0,fb=0,sb=0,tc=0,fc=0,sc=0;
        if(subgroup){
          f=fm[f0*18+m];s=sm[s0*18+m];if(h(a,f,s)>=left)continue;
          const m1=am[18+m],m2=am[36+m];
          tb=tm[t1*18+m1];fb=fm[f1*18+m1];sb=sm[s1*18+m1];if(h(tb,fb,sb)>=left)continue;
          tc=tm[t2*18+m2];fc=fm[f2*18+m2];sc=sm[s2*18+m2];if(h(tc,fc,sc)>=left)continue;
        }
        if(mode==='late'){
          p=cornerMoves[cp*18+m];if(corners.bound(p,a)>=left)continue;
          x=edges.step(e0,m);if(edges.distance(0,x)>=left)continue;
          y=edges.step(e1,m);if(edges.distance(1,y)>=left)continue;
        }
        word.push(m);
        if(visit(left-1,face,p,x,y,a,f,s,tb,fb,sb,tc,fc,sc))return true;
        word.pop();
      }
    }
    return false;
  }
  const tic=performance.now();visit(target,-1,...root);
  return {mode,expanded,generated,ms:Math.round(performance.now()-tic),solutions};
}
for(let i=+startArg;i<+startArg+(+countArg);i++){
  const c=b.generateCube('research-hour-v2',i/10|0,i%10);
  let target=depth;
  if(+capArg){
    const incumbents=JSON.parse(fs.readFileSync('.work/hour-baselines/research-hour-v2/'+(i/10|0)+'/result.json'));
    const previous=incumbents.rows[i%10].length;
    if(previous<18)continue;
    target=previous-1;
  }
  const modes=['subgroup','korf','combined','late'],r={i};
  r.target=target;
  for(let j=0;j<modes.length;j++){const m=modes[(j+i)%modes.length];r[m]=trial(c.cube,m,target);}
  if(!+capArg){
    assert.equal(r.korf.solutions.length,r.combined.solutions.length);
    assert.equal(r.korf.solutions.length,r.subgroup.solutions.length);
  }
  assert.equal(r.combined.expanded,r.late.expanded);
  rows.push(r);
  fs.writeFileSync(out,JSON.stringify({initMs:Math.round(init),depth,rows}));
  console.log(i,...modes.map(m=>r[m].expanded+'/'+r[m].ms));
}
