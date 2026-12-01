'use strict';

// In the last few phase-one plies, the same small set of quotient states is
// visited from many different prefixes. Give those states dense IDs so each
// recursive step reads a single adjacency row and a precomputed move mask.
function compactPhase(tables, radius = 5) {
  const {twist, flip, slice, h} = tables;
  const tm = twist.moves, fm = flip.moves, sm = slice.moves;
  const encode = (t, f, s) => ((s << 11) + f) * 2187 + t;
  const keys = [0], depths = [0], ids = new Map([[0, 0]]);
  for (let i = 0; i < keys.length && depths[i] < radius; ++i) {
    const n = keys[i], t = n % 2187, q = Math.floor(n / 2187), f = q & 2047, s = q >>> 11;
    for (let m = 0; m < 18; ++m) {
      const x = encode(tm[t*18+m], fm[f*18+m], sm[s*18+m]);
      if (ids.has(x)) continue;
      ids.set(x, keys.length); keys.push(x); depths.push(depths[i]+1);
    }
  }
  const edges = new Uint32Array(keys.length * 18);
  const masks = new Uint32Array(keys.length * (radius+1));
  for (let i = 0; i < keys.length; ++i) {
    const n = keys[i], t = n % 2187, q = Math.floor(n / 2187), f = q & 2047, s = q >>> 11;
    const row = i * (radius+1);
    for (let m = 0; m < 18; ++m) {
      const id = ids.get(encode(tm[t*18+m], fm[f*18+m], sm[s*18+m]));
      if (id === undefined) continue;
      edges[i*18+m] = id;
      for (let left = depths[id]+1; left <= radius; ++left) masks[row+left] |= 1 << m;
    }
  }
  const faceMask = Array.from({length:7}, (_, j) => {
    const face = j - 1;
    return 0x3ffff & ~(face < 0 ? 0 : 7 << (face*3)) & ~(face < 3 ? 0 : 7 << ((face-3)*3));
  });
  function tail(search, id, left, previous) {
    if (--search.workLeft < 0) throw search.workLimitSignal;
    if (id === 0 && left < 5) {
      if (!search.allowShorter && left !== 0) return 1;
      search.depth1 -= left;
      const result = search.initPhase2Pre();
      search.depth1 += left;
      return result;
    }
    const offset = search.depth1-left;
    let mask = masks[id*(radius+1)+left] & faceMask[previous+1];
    while (mask) {
      const m = 31 - Math.clz32(mask & -mask);
      mask &= mask-1;
      if (search.isRec && m !== search.move[offset]) continue;
      search.move[offset] = m;
      search.valid1 = Math.min(search.valid1, offset);
      const face = (m/3)|0, result = tail(search, edges[id*18+m], left-1, face);
      if (result === 0) return 0;
      if (result === 2) mask &= ~(7 << (face*3));
    }
    return 1;
  }
  function visit(search, tw, fl, sl, left, previous) {
    if (left <= radius) {
      const id = ids.get(encode(tw,fl,sl));
      if (id === undefined) throw Error('Phase-one distance mismatch');
      return tail(search,id,left,previous);
    }
    if (--search.workLeft < 0) throw search.workLimitSignal;
    const offset = search.depth1-left;
    for (let face=0;face<6;face++) {
      if (face===previous || face===previous-3) continue;
      for (let m=3*face;m<3*face+3;++m) {
        if(search.isRec && m!==search.move[offset]) continue;
        const t=tm[tw*18+m], f=fm[fl*18+m], s=sm[sl*18+m], d=h(t,f,s);
        if(d>left) break;
        if(d===left) continue;
        search.move[offset]=m; search.valid1=Math.min(search.valid1,offset);
        const result=visit(search,t,f,s,left-1,face);
        if(result===0)return 0;
        if(result===2)break;
      }
    }
    return 1;
  }
  function phase1FromCubie(cube,depth) {
    const t=cube.getTwst(), f=cube.getFlip(), s=cube.getSlice();
    if(h(t,f,s)>depth)return 1;
    this.phase1Cubie[0].init(cube.ca,cube.ea);
    return visit(this,t,f,s,depth,-1);
  }
  return {phase1FromCubie,visitPhase1:visit,phase1Bound:h};
}
module.exports = {compactPhase};
