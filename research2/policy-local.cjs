'use strict';
const {internals:{CubieCube,moveCube}}=require('../vendor/min2phase.cjs');
const {heat}=require('./policy-heat.cjs');
const corners=['URF','UFL','ULB','UBR','DFR','DLF','DBL','DRB'];
const edges=['UR','UF','UL','UB','DR','DF','DL','DB','FR','FL','BL','BR'];
const faces='URFDLB';
const vec=[[0,1,0],[1,0,0],[0,0,1],[0,-1,0],[-1,0,0],[0,0,-1]];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const rot=[];
for(let r=0;r<6;r++)for(let u=0;u<6;u++){
  if(r%3===u%3)continue;
  const f=vec.findIndex(v=>v.join()===cross(vec[r],vec[u]).join()),rr=[u,r,f,(u+3)%6,(r+3)%6,(f+3)%6];
  rot.push(rr);
}
function orientMaps(p,ids,n){
  const dst=ids.map(name=>ids.findIndex(other=>[...name].every(ch=>other.includes(faces[p[faces.indexOf(ch)]]))));
  return ids.map((target,canonical)=>{
    const src=dst.indexOf(canonical);
    const own=[...ids[src]].map(ch=>faces[p[faces.indexOf(ch)]]),first=own.indexOf(target[0]);
    const a=new Uint8Array(24);
    for(let pos=0;pos<ids.length;pos++){
      const to=dst[pos],slots=[...ids[pos]].map(ch=>faces[p[faces.indexOf(ch)]]);
      for(let o=0;o<n;o++) a[pos*n+o]=to*n+ids[to].indexOf(slots[(o+first)%n]);
    }
    return {src,m:a};
  });
}
const rotations=rot.map(p=>[orientMaps(p,corners,3),orientMaps(p,edges,2)]);
function step(){
  const changes=[new Uint8Array(24*18),new Uint8Array(24*18)];
  for(let m=0;m<18;m++)for(let t=0;t<2;t++){
    const n=t?2:3,arr=t?moveCube[m].ea:moveCube[m].ca;
    for(let j=0;j<arr.length;j++){
      const from=arr[j]&15,add=arr[j]>>4;
      for(let o=0;o<n;o++)changes[t][(from*n+o)*18+m]=j*n+(add+o)%n;
    }
  }
  return changes;
}
const types={
  star:[[0,0],[1,0],[1,1],[1,8]],
  pair:[[0,0],[0,1],[1,1],[1,8]],
  twins:[[0,0],[0,1],[1,0],[1,2]],
  facec:[[0,0],[0,1],[0,2],[0,3]],
  facee:[[1,0],[1,1],[1,2],[1,3]],
  cross:[[1,0],[1,5],[1,6],[1,8]],
  tetra:[[0,0],[0,2],[0,5],[0,7]],
  corner3:[[0,0],[0,1],[0,3],[0,4]],
  edgeslice:[[1,0],[1,2],[1,4],[1,6]],
  f2l:[[0,0],[0,1],[1,8],[1,9]],
};
function template(p,changes,fixedDepth=0){
  const population=p.reduce(([num,nc,ne],[t])=>[num*(t?(12-ne)*2:(8-nc)*3), nc+!t, ne+!!t],[1,0,0])[0];
  const n=24**4,move=new Int32Array(n*18),[ma,mb,mc,md]=p.map(([t])=>changes[t]);
  for(let a=0;a<24;a++)for(let b=0;b<24;b++)for(let c=0;c<24;c++)for(let d=0;d<24;d++)
    for(let m=0;m<18;m++)move[(((a*24+b)*24+c)*24+d)*18+m]=((ma[a*18+m]*24+mb[b*18+m])*24+mc[c*18+m])*24+md[d*18+m];
  const goal=p.reduce((r,[t,id])=>r*24+id*(t?2:3),0);
  const depths=Array.isArray(fixedDepth)?fixedDepth:fixedDepth?[fixedDepth]:null; const limit=depths?Math.max(...depths):17; const h=heat({move,population},limit,goal).hist; if(depths)for(let i=1;i<limit;i++)if(!depths.includes(i))h[i]=null;
  const layouts=[],seen=new Set();
  for(const rotation of rotations){
    const lookups=p.map(([t,id])=>{const {src,m}=rotation[t][id];return {src:src+(t?8:0),m};});
    const key=lookups.map(f=>f.src).sort((a,b)=>a-b).join();
    if(seen.has(key))continue;seen.add(key);layouts.push(lookups);
  }
  function rank(pos,d){
    const hist=h[d];let score=0;
    for(const [a,b,c,e]of layouts)score+=hist[((a.m[pos[a.src]]*24+b.m[pos[b.src]])*24+c.m[pos[c.src]])*24+e.m[pos[e.src]]];
    return score/(256*Math.sqrt(layouts.length));
  }
  return {rank,goal,h,layouts};
}
function build(shape='star',fixedDepth=0){
  const changes=step(),pos=new Uint8Array(20),back=new CubieCube(),twosided=shape.endsWith('+');
  const names=shape.replace(/\+$/,'').split(','),models=names.map(key=>template(types[key],changes,fixedDepth));
  function evalOne(c,d){
    for(let i=0;i<8;i++)pos[c.ca[i]&15]=i*3+(c.ca[i]>>4);
    for(let i=0;i<12;i++)pos[8+(c.ea[i]&15)]=i*2+(c.ea[i]>>4);
    let s=0;for(const model of models)s+=model.rank(pos,d);return s;
  }
  return (cube,d)=>evalOne(cube,d)+(twosided?evalOne(back.invFrom(cube),d):0);
}
module.exports={build,rotations,rot,step,types};



