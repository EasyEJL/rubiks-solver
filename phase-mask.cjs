'use strict';

// Cache moves that lower the phase-one distance. A tight prefix can visit
// only those children. A direct-mapped collision simply replaces an entry.
function phaseMask(tables) {
  const {twist,flip,slice,h} = tables;
  const tm=twist.moves, fm=flip.moves, sm=slice.moves;
  const keys = new Uint32Array(1<<19);
  const down = new Uint32Array(keys.length);
  const all = (1<<18)-1;
  const valid = Array.from({length:7}, (_,i) => {
    const face=i-1;
    return all & ~(face<0 ? 0 : (7 << (face*3)) | (face>=3 ? 7 << ((face-3)*3) : 0));
  });
  function lowering(t,f,s,bound) {
    const key=(s*2048+f)*2187+t+1;
    const slot=Math.imul(key^(key>>>16),0x9e3779b1) >>> 13;
    if(keys[slot]===key) return down[slot];
    let mask=0;
    for(let m=0;m<18;++m) {
      const d=h(tm[t*18+m],fm[f*18+m],sm[s*18+m]);
      if(d<bound) mask |= 1<<m;
      if(d>bound) m+=2-m%3;
    }
    down[slot]=mask;keys[slot]=key;
    return mask;
  }
  function visit(search,t,f,s,left,last,bound) {
    if(--search.workLeft<0)throw search.workLimitSignal;
    if(bound===0 && left<5){
      if(!search.allowShorter && left!==0)return 1;
      search.depth1-=left;
      const result=search.initPhase2Pre();
      search.depth1+=left;
      return result;
    }
    const offset=search.depth1-left;
    const tight=bound===left && left<=7;
    let mask=valid[last+1];
    if(tight)mask &= lowering(t,f,s,bound);
    while(mask){
      const bit=mask & -mask, m=31-Math.clz32(bit);
      mask^=bit;
      if(search.isRec && search.move[offset]!==m)continue;
      const nt=tm[t*18+m], nf=fm[f*18+m], ns=sm[s*18+m];
      const nb=tight ? left-1 : h(nt,nf,ns);
      const face=(m/3)|0;
      if(nb>left) { mask &= ~(7<<(3*face));continue; }
      if(nb===left)continue;
      search.move[offset]=m;
      search.valid1=Math.min(search.valid1, offset);
      const result=visit(search,nt,nf,ns,left-1,face,nb);
      if(result===0)return 0;
      if(result===2)mask &= ~(7<<(3*face));
    }
    return 1;
  }
  function phase1FromCubie(cube,depth) {
    const t=cube.getTwst(),f=cube.getFlip(),s=cube.getSlice(), d=h(t,f,s);
    if(d>depth)return 1;
    this.phase1Cubie[0].init(cube.ca,cube.ea);
    return visit(this,t,f,s,depth,-1,d);
  }
  return {phase1FromCubie,phase1Bound:h,
    visitPhase1(search,t,f,s,left,last){return visit(search,t,f,s,left,last,h(t,f,s));}};
}
module.exports={phaseMask};
