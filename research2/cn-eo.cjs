'use strict';

// Normal/inverse EO first: find A,B with A*C*B edge-oriented. Then search
// within the 14 orientation-preserving moves for the domino subgroup.
const mp = require('../vendor/min2phase.cjs');
const {CubieCube,moveCube} = mp.internals;
const {rightAction} = require('../right-action.cjs');
const eos = Array.from({length:18},(_,m)=>m).filter(m => m%3===1 || (m/3|0)!==2 && (m/3|0)!==5);
const all = Array.from({length:18},(_,m)=>m);
const inverse = m => 3*(m/3|0)+2-m%3;
const mul = (a,b,out) => {CubieCube.CornMult(a,b,out);CubieCube.EdgeMult(a,b,out);};
const eoAllowed = Array.from({length:7},(_,p)=>eos.filter(m=>p===6 || ((m/3|0)!==p && (m/3|0)!==p-3)));

function distanceToDomino(tables) {
  const size=2187*495,dist=new Uint8Array(size).fill(255),queue=new Uint32Array(size);
  const tm=tables.twist.moves,sm=tables.slice.moves;
  let head=0,end=1;dist[0]=0;
  while(head<end) {
    const code=queue[head++],next=dist[code]+1,tw=(code/495|0)*18,sl=code%495*18;
    for(const m of eos) {
      const target=tm[tw+m]*495+sm[sl+m];
      if(dist[target]===255){dist[target]=next;queue[end++]=target;}
    }
  }
  if(end!==size)throw Error('EO to DR table incomplete: '+end);
  return dist;
}

function endWords(depth) {
  const rows=[], flips=Array.from({length:2048},()=>[]);
  const trace=[];
  function add(c,prev) {
    const count=trace.length;
    const word={moves:trace.slice(), cube:c, inv:new CubieCube().invFrom(c),len:count,flip:c.getFlip()};
    rows.push(word);flips[word.flip].push(word);
    if(count===depth)return;
    for(const m of all) {
      const face=m/3|0;
      if(count===0 && eos.includes(m) || face===prev || face===prev-3)continue;
      const n=new CubieCube();mul(c,moveCube[m],n);
      trace.push(m);add(n,face);trace.pop();
    }
  }
  add(new CubieCube(),-6);
  return {rows,flips};
}

function createEO(tables,config={}) {
  const depth=config.depth??3, limit=config.work??300000, sideDepth=config.sideDepth??depth;
  const db=distanceToDomino(tables),bank=endWords(depth),tm=tables.twist.moves,sm=tables.slice.moves;
  const maxExtra=config.extra??2;
  const central=config.center?require('./cn-central.cjs').createCentral(config.radius??6):null;
  return function refine(facelets,initial) {
    const search=new mp.Search();if(search.verify(facelets))throw Error('bad cube');search.initSearch();
    search.verbose=0;search.probe=0;search.probeMin=0;search.targetLength=14;
    const signal=Symbol('phase2-limit');search.workLimitSignal=signal;search.phase2Work=100000;
    const x=new CubieCube(),ac=new CubieCube(),tmp=new CubieCube(),tmp2=new CubieCube();
    let best=initial,nodes=0,checks=0,hit=0,pairCount=0,qual=0;
    const tasks=[],path=new Uint8Array(16),stack=Array.from({length:20},()=>new CubieCube());
    const nframes=central&&depth===sideDepth?3:6;
    const pTemp=[],ff=[];
    for(let frame=0;frame<nframes;frame++) {
      const c=search.urfCubieCube[frame],action=rightAction(c);
      for(const a of bank.rows) {
        const partners=bank.flips[action.flips[a.flip]];
        if(!partners.length)continue;
        mul(a.cube,c,ac);
        for(const b of partners) {
          if(b.len>sideDepth)continue;
          const arms=a.len+b.len;
          if(arms>(config.maxArms??2*depth))continue;
          pairCount++;
          mul(ac,b.inv,x);
          if(x.getFlip()!==0)throw Error('EO join failed');
          const tw=x.getTwst(),sl=x.getSlice(),h=db[tw*495+sl];
          const left=Math.min(best.length-1-arms,central?config.center:30);
          if(h>left)continue;
          let sumFeatures=0;
          if(central) {
            central.project(x,pTemp);central.features(...pTemp,ff);
            if(Math.max(...ff)>left)continue;
            sumFeatures=ff[0]+ff[1]+ff[2]+ff[3];
          }
          tmp.init(x.ca,x.ea);tmp.URFConjugate();
          const h1=tables.h(tmp.getTwst(),tmp.getFlip(),tmp.getSlice());if(h1>left)continue;
          tmp.URFConjugate();
          const h2=tables.h(tmp.getTwst(),tmp.getFlip(),tmp.getSlice());if(h2>left)continue;
          tmp2.invFrom(x);tmp2.URFConjugate();
          const i1=tables.h(tmp2.getTwst(),tmp2.getFlip(),tmp2.getSlice());if(i1>left)continue;
          tmp2.URFConjugate();const i2=tables.h(tmp2.getTwst(),tmp2.getFlip(),tmp2.getSlice());if(i2>left)continue;
          qual++;
          const strength=h1+h2+i1+i2;
          tasks.push({a,b,tw,sl,h,frame,strength,arms,proj:central?pTemp.slice():null,
            priority:strength+sumFeatures*1.5+h - arms*(config.armBias??0)});
        }
      }
    }
    // Prefer sparse near-goal subproblems, while searching the shortest
    // edge-orientation joins first where several residuals are equivalent.
    if(central) {
      tasks.sort((a,b)=>a.priority-b.priority);
      for(const job of tasks) {
        if(nodes>=limit||best.length<=14)break;
        const room=Math.min(config.center,best.length-1-job.arms);
        if(room<0)continue;
        const answer=central.attempt(job,Math.min(limit-nodes,config.perJob??2500),room,word=>{
          let cc=stack[0];mul(job.a.cube,search.urfCubieCube[job.frame],ac);mul(ac,job.b.inv,cc);
          for(let j=0;j<word.length;j++){mul(cc,moveCube[word[j]],stack[j+1]);cc=stack[j+1];}
          if(!cc.ca.every((p,i)=>p===i)||!cc.ea.every((p,i)=>p===i))return false;
          search.urfIdx=job.frame;
          search.moveSol=job.b.moves.slice().reverse().map(inverse).concat(word,job.a.moves);
          const moves=search.solutionToString().trim().split(/\s+/);
          if(moves.length>=best.length)return false;best=moves;return true;
        });
        checks+=answer.tried;nodes+=answer.used;hit+=answer.found;
      }
      return {moves:best,nodes,checks,hit,pairCount,qual};
    }
    tasks.sort((a,b)=>(a.arms*3+a.strength+a.h*1.5)-(b.arms*3+b.strength+b.h*1.5));
    function dfs(job,t,f,left,previous,goal,k) {
      if(++nodes>limit)return true;
      if(left===0) {
        if(t||f)return false;
        checks++;
        let cc=stack[0];
        for(let i=0;i<goal;i++){mul(cc,moveCube[path[i]],stack[i+1]);cc=stack[i+1];}
        search.depth1=job.b.len+goal;search.preMoveLen=job.a.len;search.length1=job.arms+goal;
        for(let i=0;i<job.b.len;i++)search.move[i]=inverse(job.b.moves[job.b.len-1-i]);
        for(let i=0;i<goal;i++)search.move[job.b.len+i]=path[i];
        for(let i=0;i<job.a.len;i++)search.preMoves[i]=job.a.moves[job.a.len-1-i];
        search.sol=best.length;search.moveSol=null;search.urfIdx=job.frame;
        search.initPhase2(cc);
        if(search.moveSol!==null) {
          const answer=search.moveSol.trim().split(/\s+/);
          if(answer.length<best.length){best=answer;hit++;}
        }
        return best.length<=14;
      }
      if(t===0&&f===0 && left<5)return false;
      const at=t*18,as=f*18;
      for(const m of eoAllowed[previous]) {
        const nt=tm[at+m],ns=sm[as+m];
        if(db[nt*495+ns]>=left)continue;
        path[k]=m;
        if(dfs(job,nt,ns,left-1,m/3|0,goal,k+1))return true;
      }
      return false;
    }
    try {
      outer:for(let extra=0;extra<=maxExtra;extra++)for(const job of tasks) {
        const d=job.h+extra;
        if(d+job.arms>=best.length)continue;
        mul(job.a.cube,search.urfCubieCube[job.frame],ac);
        mul(ac,job.b.inv,stack[0]);
        if(dfs(job,job.tw,job.sl,d,6,d,0))break outer;
      }
    }catch(e){if(e!==signal)throw e;}
    return {moves:best,nodes,checks,hit,pairCount,qual};
  };
}
module.exports={createEO};
