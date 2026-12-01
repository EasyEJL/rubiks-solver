'use strict';

const {internals:{CubieCube,moveCube}}=require('../vendor/min2phase.cjs');
const exact=require('../exact.cjs');
const patterns=require('../research2/policy-local.cjs');
const {solves}=require('../cube-replay.cjs');
const names=Array.from({length:18},(_,m)=>'URFDLB'[Math.floor(m/3)]+['','2',"'"][m%3]);
const inv=m=>3*Math.floor(m/3)+2-m%3;

function multiply(a,b,out){CubieCube.CornMult(a,b,out);CubieCube.EdgeMult(a,b,out);return out;}
function words(length,left){
  const out=[],stack=Array.from({length:length+1},()=>new CubieCube()),path=new Uint8Array(length);
  function dfs(d,last){
    if(d===length){out.push({word:Array.from(path),cube:new CubieCube().init(stack[d].ca,stack[d].ea)});return;}
    for(let m=0;m<18;m++){
      const face=Math.floor(m/3);
      if(face===last||last!==-1&&(left?face===last+3:face===last-3))continue;
      path[d]=m;
      if(left)multiply(moveCube[m],stack[d],stack[d+1]);else multiply(stack[d],moveCube[m],stack[d+1]);
      dfs(d+1,face);
    }
  }
  dfs(0,-1);return out;
}
function sixBounds(table){
  const ax=Array.from({length:3},()=>({corner:new Uint32Array(512),normal:new Uint32Array(384),inverse:new Uint32Array(384)}));
  const masks=new Uint16Array(4096),c=new CubieCube();
  for(let s=0;s<495;s++){c.setSlice(s);let bits=0;for(let i=0;i<12;i++)if((c.ea[i]&12)===8)bits|=1<<i;masks[bits]=s;}
  for(const edge of [false,true]){
    const n=edge?12:8,mod=edge?2:3,field=edge?'ea':'ca',slots=CubieCube.urf1[field].map(i=>i&15);
    for(let pos=0;pos<n;pos++)for(let id=0;id<n;id++)for(let ori=0;ori<mod;ori++){
      const key=id|(ori<<4);c[field][pos]=key;let at=pos;
      for(const a of ax){
        const piece=c[field][at]&15,o=c[field][at]>>4;
        if(edge){
          a.normal[pos*32+key]=(at===11?0:o<<(10-at))|(piece>=8?1<<(11+at):0);
          a.inverse[pos*32+key]=(piece===11?0:o<<(10-piece))|(at>=8?1<<(11+piece):0);
        }else{
          a.corner[pos*64+key]=(at===7?0:o*3**(6-at))|((piece===7?0:(3-o)%3*3**(6-piece))<<12);
        }
        c.URFConjugate();at=slots.indexOf(at);
      }
    }
  }
  return cube=>{
    let z=0;
    for(const a of ax){
      let co=0,eo=0,ei=0;
      for(let i=0;i<8;i++)co+=a.corner[64*i+cube.ca[i]];
      for(let i=0;i<12;i++){const k=32*i+cube.ea[i];eo|=a.normal[k];ei|=a.inverse[k];}
      z+=table.h(co&4095,eo&2047,masks[eo>>>11])+table.h(co>>>12,ei&2047,masks[ei>>>11]);
    }
    return z;
  };
}
function makeSearch(table, plans, likelihood=patterns.build('star,pair+',[11,12,13,14,15,16])){
  const bounds=sixBounds(table),bank=new Map();
  for(const p of plans)for(const [n,left] of [[p.l,true],[p.r,false]]){
    const key=2*n+Number(left);if(!bank.has(key))bank.set(key,words(n,left));
  }
  const x=new CubieCube(),y=new CubieCube(),identity=new CubieCube();
  function rank(input,p,side,observer){
    const ll=bank.get(2*p.l+1),rr=bank.get(2*p.r),result=[];
    const base=side?new CubieCube().invFrom(input):input,d=p.heatDepth||17-p.l-p.r;
    const limit=p.take,thresholdBlock=Math.max(256,limit*8);
    let cut=-Infinity;
    for(let li=0;li<ll.length;li++){
      const from=p.l?multiply(ll[li].cube,base,x):base;
      for(let ri=0;ri<rr.length;ri++){
        const core=p.r?multiply(from,rr[ri].cube,y):from;
        const value=3*likelihood(core,d)-bounds(core);
        if(observer)observer(li,ri,value,ll[li].word,rr[ri].word);
        if(value<=cut)continue;
        result.push({li,ri,value});
        if(result.length===thresholdBlock){
          result.sort((a,b)=>b.value-a.value||a.li-b.li||a.ri-b.ri);result.length=limit;
          cut=result.at(-1).value;
        }
      }
    }
    result.sort((a,b)=>b.value-a.value||a.li-b.li||a.ri-b.ri);result.length=Math.min(limit,result.length);
    return {result,base,ll,rr};
  }
  function improve(facelets,incumbent){
    if(incumbent.length<16)return incumbent;
    const input=new CubieCube();if(input.fromFacelet(facelets)===-1)throw Error('Invalid cube');
    let best=incumbent;
    for(const p of plans){
      if(best.length<(p.min??17)||best.length>(p.max??25))continue;
      const max=p.stop??14;
      for(let side=0;side<(p.both===false?1:2);side++){
        const {result,base,ll,rr}=rank(input,p,side);
        for(const e of result){
          const l=ll[e.li],r=rr[e.ri];
          multiply(l.cube,base,x);multiply(x,r.cube,y);
          const ceiling=Math.min(best.length-1,p.maxGoal??18)-p.l-p.r;
          const missing={length:ceiling+1};
          const goal=exact.improve(y.toFaceCube(),missing,p.nodes,{dual:false,lowerBound:Math.max(0,ceiling-(p.slack??1))});
          if(goal.moves===missing)continue;
          let word=r.word.concat(goal.moves.map(s=>names.indexOf(s)),l.word.slice().reverse());
          if(side)word=word.reverse().map(inv);
          const candidate=word.map(m=>names[m]);
          if(candidate.length<best.length&&solves(input,candidate))best=candidate;
          if(best.length<=max)return best;
        }
      }
    }
    return best;
  }
  return {improve,rank};
}
const standard=[
 {l:0,r:3,take:3,nodes:185000,min:18,maxGoal:17},
 {l:0,r:3,take:12,nodes:9000,min:17,max:17,maxGoal:16}
];
module.exports={makeSearch,sixBounds,standard};
