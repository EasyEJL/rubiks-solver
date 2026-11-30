'use strict';
// A solved-ball join inside the edge-oriented subgroup. Retain six corners
// and six edges in two keys, then verify any completed word on the full cube.
const {internals:{CubieCube,moveCube}}=require('../vendor/min2phase.cjs');
const all=Array.from({length:18},(_,i)=>i),eo=all.filter(m=>m%3===1||![2,5].includes(m/3|0));
const reduced=Array.from({length:7},(_,p)=>eo.filter(m=>p===6||(m/3|0)!==p&&(m/3|0)!==p-3));
const inverse=m=>3*(m/3|0)+2-m%3;
function pieces() {
  const cm=new Uint8Array(24*18),em=new Uint8Array(12*18);
  for(const m of eo) {
    const mc=moveCube[m];
    for(let i=0;i<8;i++)for(let o=0;o<3;o++)
      cm[((mc.ca[i]&7)*3+o)*18+m]=i*3+(o+(mc.ca[i]>>4))%3;
    for(let i=0;i<12;i++)em[(mc.ea[i]&15)*18+m]=i;
  }
  function tuple(single,radix,n) {
    const count=radix**n,trans=new Uint16Array(count*18);
    for(let i=0;i<count;i++)for(const m of eo) {
      let x=i,y=0,w=1;
      for(let j=0;j<n;j++){y+=w*single[(x%radix)*18+m];x=x/radix|0;w*=radix;}
      trans[i*18+m]=y;
    }
    return trans;
  }
  const c3=tuple(cm,24,3),c2=tuple(cm,24,2),e3=tuple(em,12,3),e2=tuple(em,12,2);
  const co=new Uint8Array(8),ed=new Uint8Array(12);
  function project(cc,out) {
    for(let i=0;i<8;i++)co[cc.ca[i]&7]=i*3+(cc.ca[i]>>4);
    for(let i=0;i<12;i++)ed[cc.ea[i]&15]=i;
    out[0]=(co[0]*24+co[2])*24+co[5];out[1]=(co[7]*24+co[1])*24+co[6];
    out[2]=(ed[0]*12+ed[5])*12+ed[9];out[3]=(ed[3]*12+ed[6])*12+ed[11];
    return out;
  }
  return {c3,c2,e3,e2,root:project(new CubieCube(),[]),project};
}
function joint(m1,m2,rootA,rootB,maxCount) {
  const n=m2.length/18,dist=new Uint8Array(m1.length/18*n).fill(255),q=new Uint32Array(maxCount);
  let h=0,e=1;dist[q[0]=rootA*n+rootB]=0;
  while(h<e) {
    const ix=q[h++],d=dist[ix]+1,a=(ix/n|0)*18,b=ix%n*18;
    for(const m of eo) {
      const dest=m1[a+m]*n+m2[b+m];if(dist[dest]!==255)continue;
      dist[dest]=d;q[e++]=dest;
    }
  }
  if(e!==maxCount)throw Error('joint-coordinate count '+e+' versus '+maxCount);
  return dist;
}
function createCentral(radius=6) {
  const {c3,c2,e3,e2,project,root}=pieces(),[rc,rd,re,rf]=root;
  const cdb=joint(c3,c2,rc,rd/24|0,1632960);
  const edb=joint(e3,e3,re,rf,665280);
  const mdb=joint(c3,e2,rc,re/12|0,1197504),ndb=joint(c3,e2,rd,rf/12|0,1197504);
  function features(c,d,e,f,out) {
    out[0]=cdb[c*576+(d/24|0)];out[1]=edb[e*1728+f];
    out[2]=mdb[c*144+(e/12|0)];out[3]=ndb[d*144+(f/12|0)];
    return out;
  }
  const bits=radius===6?21:18,mask=(1<<bits)-1;
  const keysC=new Uint32Array(mask+1),keysE=new Uint32Array(mask+1),words=new Uint32Array(mask+1);
  const limit=Array.from({length:radius+2},(_,n)=>2*18**n);
  function index(a,b) {
    let i=(Math.imul(a^(b>>>7),0x85ebca6b)^Math.imul(b^(a>>>13),0xc2b2ae35))>>>(32-bits);
    while(words[i]&&(keysC[i]!==a||keysE[i]!==b))i=(i+1)&mask;
    return i;
  }
  function grow(c,d,e,f,left,previous,code) {
    if(!left){
      const a=(c<<14)|d,b=(e<<11)|f,i=index(a,b);
      if(!words[i]){keysC[i]=a;keysE[i]=b;words[i]=code;}
      return;
    }
    for(const m of reduced[previous])grow(c3[c*18+m],c3[d*18+m],e3[e*18+m],e3[f*18+m],left-1,m/3|0,18*code+m);
  }
  for(let n=0;n<=radius;n++)grow(...root,n,6,1);
  const path=new Uint8Array(20);
  function attempt(job,budget,goal,check) {
    let used=0,tried=0,found=false;
    function dfs(c,d,e,f,room,idx,last) {
      if(++used>budget)return true;
      if(room<=radius){
        const code=words[index((c<<14)|d,(e<<11)|f)];
        if(!code || code>=limit[room])return false;
        tried++;
        const answer=Array.from(path.subarray(0,idx));
        for(let n=code;n>1;n=n/18|0)answer.push(inverse(n%18));
        if(check(answer)){found=true;return true;}
        return false;
      }
      if(cdb[c*576+(d/24|0)]>room||edb[e*1728+f]>room||
        mdb[c*144+(e/12|0)]>room||ndb[d*144+(f/12|0)]>room)return false;
      const ci=c*18,di=d*18,ei=e*18,fi=f*18;
      for(const m of reduced[last]) {
        path[idx]=m;if(dfs(c3[ci+m],c3[di+m],e3[ei+m],e3[fi+m],room-1,idx+1,m/3|0))return true;
      }
      return false;
    }
    // A shorter-than-goal solution can reach the solved ball before the
    // frontier. Try those shorter forward depths as well.
    for(let length=Math.min(goal,radius);length<=goal;length++)
      if(dfs(...job.proj,length,0,6))break;
    return {used,tried,found};
  }
  return {project,features,attempt};
}
module.exports={createCentral};
