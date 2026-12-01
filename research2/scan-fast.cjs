'use strict';
const min2phase = require('../vendor/min2phase.cjs');
const {CubieCube,moveCube,SymMultInv}=min2phase.internals;
const {rightAction}=require('../right-action.cjs');
const {solves}=require('../cube-replay.cjs');
const invert=m=>m+2-2*(m%3);

// Enumerate a thin shell of phase-one cosets. The small side is stored as
// sparse lists of corner twists partitioned by the flip/slice symmetry class.
// A fixed scramble maps one raw flip/slice row and all its twists at once.
function makeShell(tables, radius) {
  const {distance,classOf,depth}=tables, rows=64430, width=2187;
  const offsets=new Uint32Array(rows+1);
  const code=depth+1-radius;
  let list=new Uint16Array(tables.layerSizes[radius]);
  let write=0;
  for(let row=0;row<rows;row++){
    offsets[row]=write;
    for(let t=0,k=row*width;t<width;t++,k++)
      if(((distance[k>>>1]>>>((k&1)*4))&15)===code) {
        if(write===list.length) {
          const larger=new Uint16Array(write*2);larger.set(list);list=larger;
        }
        list[write++]=t;
      }
  }
  offsets[rows]=write;
  const active=new Uint32Array(classOf.length);
  let n=0;
  // A coprime stride visits all rows, including unrelated faces, on a cutoff.
  let raw=0;
  for(let i=0;i<classOf.length;i++) {
    const row=classOf[raw]>>>4;
    if(offsets[row]!==offsets[row+1]) active[n++]=raw;
    raw+=7919;
    if(raw>=classOf.length) raw-=classOf.length;
  }
  return {offsets,list,active:active.subarray(0,n)};
}

function makePerimeter(tables,bank,corners,leftRadius=6) {
  const {classOf,twist,flip,slice,distance,depth}=tables;
  const shell=makeShell(tables,leftRadius),sym=twist.symmetries,inv=SymMultInv[0],width=2187;
  // The perimeter of radius eight occupies about five percent of the full
  // quotient space. Its membership bit fits four times as densely as the PDB.
  const lowerThreshold = tables.depth + 1 - 7;
  const pairLow = Uint8Array.from({length: 256}, (_, n) =>
    Number((n & 15) >= lowerThreshold) | (Number((n >>> 4) >= lowerThreshold) << 1));
  const lower = new Uint8Array(Math.ceil(distance.length/4));
  const threshold = tables.depth + 1 - 8;
  const nibblePair = Uint8Array.from({length: 256}, (_, n) =>
    Number((n & 15) === threshold) | (Number((n >>> 4) === threshold) << 1));
  const shellEight = new Uint8Array(Math.ceil(distance.length / 4));
  for (let i = 0; i < shellEight.length; i++) {
    const k = 4 * i;
    lower[i] = pairLow[distance[k]] | pairLow[distance[k + 1]] << 2 |
      pairLow[distance[k + 2]] << 4 | pairLow[distance[k + 3]] << 6;
    shellEight[i] = nibblePair[distance[k]] | nibblePair[distance[k + 1]] << 2 |
      nibblePair[distance[k + 2]] << 4 | nibblePair[distance[k + 3]] << 6;
  }
  const canonicalRemap = new Uint16Array(16 * 16 * width);
  const leftWord=[],rightWord=[],leftIds=[],leftFrames=[],leftCps=[];
  const x=new CubieCube(),y=new CubieCube();
  function mult(a,b,out) {CubieCube.CornMult(a,b,out);CubieCube.EdgeMult(a,b,out);}
  function improve(facelets,incumbent,opt={}) {
    const search=new min2phase.Search();
    if(search.cc.fromFacelet(facelets)===-1) throw Error('Invalid cube');
    search.initSearch();
    search.verbose=search.firstFilter=search.lastFilter=0;
    search.probe=1; search.probeMin=0; search.targetLength=14;
    let best=incumbent,pairs=0,matches=0,probes=0,tests=0;
    const rightRadius=opt.radius??8, maxPairs=opt.maxPairs??500000, maxTails=opt.maxTails??4;
    const maxRows=opt.maxRows??shell.active.length, views=opt.views??6;
    const maxRight=opt.hi??rightRadius, minRight=opt.lo??rightRadius;
    const tmove=twist.moves, fmove=flip.moves, smove=slice.moves;
    for(let v=0;v<views && best.length>14;v++) {
      search.urfIdx=v;search.phase2Work=1000000;
      const cube=search.urfCubieCube[v],action=rightAction(cube),cpAction=corners.rightAction(cube);
      const remap=new Uint16Array(width*16);
      for(let g=0;g<16;g++) for(let t=0;t<width;t++)
        remap[g*width+t]=action.twists[sym[t*16+inv[g]]];
      for (let g = 0; g < 16; g++) {
        const src = g * width;
        for (let og = 0; og < 16; og++) {
          const dst = (g * 16 + og) * width;
          for (let t = 0; t < width; t++) canonicalRemap[dst+t] = sym[remap[src+t] * 16 + og];
        }
      }
      const useEight = minRight === 8 && maxRight === 8;
      let leftCount=0,viewPairs=0,tails=0,steps=0,first=-1,second=-1,rightLength=0;
      function left(id,g,cp,len) {
        if(len!==leftRadius) return false;
        leftIds[leftCount]=id; leftFrames[leftCount]=g; leftCps[leftCount++]=cpAction[cp]*64;
        return false;
      }
      function right(id,g,cp,len) {
        if(len+steps!==rightLength) return false;
        let corner=cp;
        if(second!==-1) corner=corners.move[corner*18+invert(second)];
        if(first!==-1) corner=corners.move[corner*18+invert(first)];
        const bits=corners.encoded[corners.invert[corner]];
        let decoded=false;
        for(let i=0;i<leftCount && viewPairs<maxPairs;i++) {
          ++viewPairs;
          if(!corners.within(leftCps[i],bits,best.length-1-leftRadius-rightLength))continue;
          if(!decoded) {
            bank.decode(id,g,rightWord);
            if(second!==-1) rightWord.unshift(second);
            if(first!==-1) rightWord.unshift(first);
            decoded=true;
          }
          bank.decode(leftIds[i],leftFrames[i],leftWord);
          let a=x,b=y;
          a.init(cube.ca,cube.ea);
          for(let k=0;k<rightWord.length;k++){
            const m=rightWord[k];search.move[k]=m;mult(a,moveCube[m],b);[a,b]=[b,a];
          }
          for(let k=0;k<leftWord.length;k++){
            const m=invert(leftWord[k]);search.preMoves[k]=m;mult(moveCube[m],a,b);[a,b]=[b,a];
          }
          ++probes;search.depth1=rightWord.length;search.preMoveLen=leftWord.length;
          search.length1=rightWord.length+leftWord.length;search.moveSol=null;search.sol=best.length;
          search.initPhase2(a);
          if(search.moveSol!==null){
            const moves=search.moveSol.trim().split(/\s+/);
            if(moves.length<best.length && solves(search.urfCubieCube[0],moves))best=moves;
          }
        }
        return ++tails>=maxTails || viewPairs>=maxPairs || best.length<=14;
      }
      function visitRight(t,f,s,d,previous) {
        if(d<=7) return bank.visit(t,f,s,d,right);
        for(let m=0;m<18;m++){
          const face=Math.floor(m/3);
          if(face===previous || face===previous-3)continue;
          const a=tmove[t*18+m],b=fmove[f*18+m],c=smove[s*18+m];
          const raw = classOf[(c << 11) + b];
          const key = (raw >>> 4) * width + sym[a * 16 + (raw & 15)];
          const mask = d === 8 ? lower : shellEight;
          if (!(mask[key >>> 3] & (1 << (key & 7)))) continue;
          if(d===rightLength)first=m;else second=m;
          if(visitRight(a,b,c,d-1,face))return true;
        }
        return false;
      }
      for(let j=0;j<Math.min(maxRows,shell.active.length)&&viewPairs<maxPairs && best.length>14;j++) {
        const raw=shell.active[j],tclass=classOf[raw],row=tclass>>>4,g=tclass&15;
        const s=raw>>>11,f=raw&2047,ns=action.slices[s],nf=action.flips[f];
        const other=classOf[(ns<<11)+nf],base=(other>>>4)*width,og=other&15, map=(g*16+og)*width;
        for(let i=shell.offsets[row];i<shell.offsets[row+1]&&viewPairs<maxPairs;i++){
          const t=shell.list[i],k=base+canonicalRemap[map+t];
          const d = useEight ? ((shellEight[k >>> 3] & (1 << (k & 7))) ? 8 : -1)
            : depth+1-((distance[k>>>1]>>>((k&1)*4))&15);
          ++tests;
          if(d<minRight || d>maxRight || d+leftRadius>=best.length)continue;
          leftCount=0;
          bank.visit(sym[t*16+inv[g]],f,s,leftRadius,left);
          if(!leftCount)continue;
          ++matches;rightLength=d;steps=Math.max(0,d-7);tails=0;first=second=-1;
          visitRight(remap[g*width+t],nf,ns,d,-1);
        }
      }
      pairs+=viewPairs;
    }
    return {moves:best,pairs,matches,probes,tests};
  }
  return {improve};
}
module.exports={makePerimeter};
