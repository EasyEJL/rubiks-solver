'use strict';

// A shortest full-cube solution can have an eight-turn flank even when its
// phase-one coset is only seven moves from H. Look up the seven-turn suffix
// after one or more free moves, including moves that preserve distance.
function makeDetourBank(tables, bank, options = {}) {
  const {twist: {moves: twist}, flip: {moves: flip}, slice: {moves: slice}} = tables;
  const radius = options.radius ?? 8, tailLimit = options.tailLimit ?? 24;
  const min = options.min ?? radius - 1, max = options.max ?? min;
  const prefix = [], answer = [], tailWord=[];
  function forEachEndpoint(t, f, s, budget, callback) {
    const d = tables.h(t, f, s);
    if (d < min || d > max || budget < radius) return false;
    let accepted = 0, stop = false;
    function visit(t, f, s, left, previous, branchLimit) {
      if (left === 7) {
        let local=0;
        bank.visit(t, f, s, 7, (id, g, cp, length) => {
          if (length !== 7) return false;
          const first = bank.firstMove(id, g) / 3 | 0;
          if (first === previous || first === previous - 3) return false;
          stop = callback(id, g, cp, prefix);
          ++accepted; ++local;
          return stop || accepted >= branchLimit || local >= (options.localLimit ?? Infinity);
        });
        return;
      }
      for (let face = 0; face < 6; face++) {
        if (face === previous || face === previous - 3) continue;
        for (let m = 3*face; m < 3*face+3; m++) {
          const x = twist[t*18+m], y = flip[f*18+m], z = slice[s*18+m];
          const h = tables.h(x,y,z);
          if (h > left) break;
          if (h === left) continue;
          prefix.push(m);
          const limit = left === radius ? Math.min(branchLimit, accepted + (options.firstLimit ?? Infinity)) : branchLimit;
          visit(x, y, z, left-1, face, limit);
          prefix.pop();
          if (stop || accepted >= branchLimit) return;
        }
      }
    }
    visit(t, f, s, radius, -1, tailLimit);
    return stop;
  }
  function decode(id, g, prefix, out=answer) {
    const w = bank.decode(id, g, tailWord);
    for(let i=0;i<prefix.length;i++)out[i]=prefix[i];
    for(let i=0;i<w.length;i++)out[prefix.length+i]=w[i];
    out.length=radius;
    return out;
  }
  function lookup(t,f,s,budget,callback) {
    return forEachEndpoint(t,f,s,budget,(id,g,cp,prefix)=>callback(decode(id,g,prefix)));
  }
  return {lookup, forEachEndpoint, decode};
}
module.exports = {makeDetourBank};
