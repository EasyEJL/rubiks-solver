'use strict';

const { internals: { SymMultInv } } = require('../../vendor/min2phase.cjs');
const { makeCornerGate } = require('../../research2/corner-fast.cjs');

const twists = 2187;
const halfTurnMoves = [0,1,2,4,7,9,10,11,13,16];

// For p arbitrary phase-one moves left, bound the number of subsequent subgroup
// moves by relaxing to corners. The initial layer is the exact subgroup corner
// permutation distance with every corner oriented. Each layer allows one more
// arbitrary move. Symmetry conjugation preserves the set of subgroup moves.
function build(tables, radius = 4, tailLimit = 7) {
  const {move: cornerMove, conjugate} = makeCornerGate();
  const rawClass = new Int32Array(40320).fill(-1), representatives=[], stabilizers=[];
  for (let i=0;i<40320;i++) {
    if (rawClass[i]>=0) continue;
    const row=representatives.length;
    representatives.push(i);
    let mask=0;
    for (let sym=0;sym<16;sym++) {
      const c=conjugate[i*16+sym];
      if(c===i)mask|=1<<sym;
      rawClass[c]=row*16+SymMultInv[0][sym];
    }
    stabilizers.push(mask&~1);
  }
  const classMove = new Uint32Array(representatives.length*18), ts=tables.twist.symmetries, tm=tables.twist.moves;
  for(let row=0;row<representatives.length;row++)for(let m=0;m<18;m++)classMove[row*18+m]=rawClass[cornerMove[representatives[row]*18+m]];
  const twistMove=new Uint16Array(twists*18*16);
  for(let tw=0;tw<twists;tw++)for(let m=0;m<18;m++)for(let s=0;s<16;s++)twistMove[(18*tw+m)*16+s]=ts[16*tm[18*tw+m]+s];
  const count=representatives.length*twists;
  const layers=[new Uint8Array(count).fill(255)],sizes=[];
  const queue=new Uint16Array(40320),sub=new Uint8Array(40320).fill(255);
  let last=1;sub[0]=0;
  for(let pos=0;pos<last;pos++){
    const c=queue[pos],d=sub[c];
    if(d===tailLimit)continue;
    for(const m of halfTurnMoves){const k=cornerMove[c*18+m];if(sub[k]===255){queue[last++]=k;sub[k]=d+1;}}
  }
  let ids=new Uint32Array(count), nextIds=new Uint32Array(count),used=0;
  for(let i=0;i<last;i++){
    const c=queue[i],id=(rawClass[c]>>>4)*twists;
    if(layers[0][id]===255)ids[used++]=id;
    layers[0][id]=sub[c];
  }
  sizes.push(used);
  for(let p=1;p<=radius;p++){
    const prev=layers[p-1], dst=prev.slice();
    nextIds.set(ids.subarray(0,used));let end=used;
    for(let i=0;i<used;i++){
      const id=ids[i],tw=id%twists,cl=id/twists|0,d=prev[id],tx=tw*288;
      for(let m=0;m<18;m++){
        const code=classMove[cl*18+m],row=code>>>4,ct=twistMove[tx+m*16+(code&15)],base=row*twists,k=base+ct;
        if(dst[k]<=d)continue;
        if(dst[k]===255)nextIds[end++]=k;dst[k]=d;
        let mask=stabilizers[row];
        while(mask){
          const sym=31-Math.clz32(mask&-mask);mask&=mask-1;
          const j=base+ts[ct*16+sym];if(dst[j]<=d)continue;
          if(dst[j]===255)nextIds[end++]=j;dst[j]=d;
        }
      }
    }
    layers.push(dst);[ids,nextIds]=[nextIds,ids];used=end;sizes.push(used);
  }
  function bound(cp,tw,p){
    const pack=rawClass[cp];return layers[p][(pack>>>4)*twists+ts[tw*16+(pack&15)]];
  }
  return {bound,cornerMove,radius,tailLimit,sizes,classes:representatives.length};
}

module.exports={build};
