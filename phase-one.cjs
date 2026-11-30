'use strict';

// Use the same subgroup distances for min2phase's prefix enumeration and
// for the three-axis optimal search. The callback runs with a Search receiver.
function phaseOne(tables, tailLength = 0) {
  const { h, twist, flip, slice } = tables;
  const tm = twist.moves, fm = flip.moves, sm = slice.moves;
  const visitTails = tailLength ? require('./phase-tails.cjs').makeTails(tables, tailLength) : null;

  function visit(search, tw, fl, sl, left, previousFace) {
    if (--search.workLeft < 0) throw search.workLimitSignal;
    if ((tw | fl | sl) === 0 && left < 5) {
      if (!search.allowShorter && left !== 0) return 1;
      search.depth1 -= left;
      const result = search.initPhase2Pre();
      search.depth1 += left;
      return result;
    }
    const offset = search.depth1 - left;
    if (left === tailLength && visitTails && !search.allowShorter) {
      return visitTails(search, tw, fl, sl, offset, previousFace);
    }
    for (let face = 0; face < 6; ++face) {
      if (face === previousFace || face === previousFace - 3) continue;
      for (let power = 0; power < 3; ++power) {
        const move = 3 * face + power;
        if (search.isRec && move !== search.move[offset]) continue;
        const nt = tm[tw * 18 + move];
        const nf = fm[fl * 18 + move];
        const ns = sm[sl * 18 + move];
        const bound = h(nt, nf, ns);
        // Distances of siblings on the same face differ by at most one.
        if (bound > left) break;
        if (bound === left) continue;
        search.move[offset] = move;
        search.valid1 = Math.min(search.valid1, offset);
        const result = visit(search, nt, nf, ns, left - 1, face);
        if (result === 0) return 0;
        if (result === 2) break;
      }
    }
    return 1;
  }

  function phase1FromCubie(cube, depth) {
    const tw = cube.getTwst(), fl = cube.getFlip(), sl = cube.getSlice();
    if (h(tw, fl, sl) > depth) return 1;
    this.phase1Cubie[0].init(cube.ca, cube.ea);
    return visit(this, tw, fl, sl, depth, -1);
  }
  return { phase1FromCubie, visitPhase1: visit, phase1Bound: h };
}

module.exports = { phaseOne };
