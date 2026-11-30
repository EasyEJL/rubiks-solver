'use strict';

const min2phase = require('./vendor/min2phase.cjs');
const { CubieCube, moveCube } = min2phase.internals;
const original = min2phase.Search.prototype.phase1PreMoves;
const maximum = 5;
const places = [1 << 20, 1 << 15, 1 << 10, 1 << 5, 1];
let catalog;

function words() {
  if (catalog) return catalog;
  const codes = [], twists = [], flips = [], slices = [], order = Array.from({length: maximum + 1}, () => []);
  const stack = Array.from({length: maximum + 1}, () => new CubieCube());
  function enumerate(depth, last, word) {
    const cube = stack[depth];
    if (depth === 0 || !(0x36fb7 & (1 << last))) {
      const id = codes.length;
      codes.push(word);
      twists.push(cube.getTwst()); flips.push(cube.getFlip()); slices.push(cube.getSlice());
      for (let i = depth; i <= maximum; ++i) order[i].push(id);
    }
    if (depth === maximum) return;
    for (let m = 0; m < 18; ++m) {
      if (last >= 0 && ((m / 3) | 0) % 3 === ((last / 3) | 0) % 3) continue;
      if (depth + 1 === maximum && (0x36fb7 & (1 << m))) continue;
      CubieCube.CornMult(moveCube[m], cube, stack[depth + 1]);
      CubieCube.EdgeMult(moveCube[m], cube, stack[depth + 1]);
      enumerate(depth + 1, m, word + (m + 1) * places[depth]);
    }
  }
  enumerate(0, -1, 0);
  return catalog = {codes: Uint32Array.from(codes), twists: Uint16Array.from(twists),
    flips: Uint16Array.from(flips), slices: Uint16Array.from(slices),
    order: order.map(ids => Uint32Array.from(ids))};
}

// Prepending W to C costs three table reads: H(W*C) depends only on the coset
// H*W and C. Build C's right action separately on the three raw coordinates.
function rightAction(cube) {
  const left = new CubieCube(), result = new CubieCube();
  function map(count, set, get, multiply) {
    const table = new Uint16Array(count);
    for (let i = 0; i < count; ++i) {
      left[set](i);
      multiply(left, cube, result);
      table[i] = result[get]();
    }
    return table;
  }
  return {twists: map(2187, 'setTwst', 'getTwst', CubieCube.CornMult),
    flips: map(2048, 'setFlip', 'getFlip', CubieCube.EdgeMult),
    slices: map(495, 'setSlice', 'getSlice', CubieCube.EdgeMult)};
}

function flatPreMoves(maxl, last, initial) {
  const limit = Math.max(0, Math.min(this.maxPreMoves, this.length1 - 7));
  if (limit > maximum || this.firstFilter || this.lastFilter || last !== -30) {
    return original.call(this, maxl, last, initial);
  }
  const bank = words();
  const byFrame = this.preMoveActions ??= [];
  const action = byFrame[this.urfIdx] ??= rightAction(initial);
  const ordered = bank.order[limit];
  let start = 0;
  if (this.isRec) {
    let resume = 0;
    const count = this.length1 - this.depth1;
    for (let i = 0; i < count; ++i) resume += (this.preMoves[i] + 1) * places[i];
    let hi = ordered.length;
    while (start < hi) {
      const mid = (start + hi) >>> 1;
      if (bank.codes[ordered[mid]] < resume) start = mid + 1;
      else hi = mid;
    }
  }
  for (let i = start; i < ordered.length; ++i) {
    if (--this.workLeft < 0) throw this.workLimitSignal;
    const id = ordered[i];
    const tw = action.twists[bank.twists[id]], fl = action.flips[bank.flips[id]], sl = action.slices[bank.slices[id]];
    const code = bank.codes[id];
    const length = code === 0 ? 0 : maximum - (((31 - Math.clz32(code & -code)) / 5) | 0);
    const depth = this.length1 - length;
    if (this.phase1Bound(tw, fl, sl) > depth) continue;
    this.preMoveLen = length;
    this.depth1 = depth;
    this.allowShorter = depth === 7 && length !== 0;
    let cc = initial;
    for (let j = 0; j < length; ++j) {
      const m = ((code / places[j]) & 31) - 1;
      this.preMoves[j] = m;
      const next = this.preMoveCubes[j + 1];
      CubieCube.CornMult(moveCube[m], cc, next);
      CubieCube.EdgeMult(moveCube[m], cc, next);
      cc = next;
    }
    this.phase1Cubie[0].init(cc.ca, cc.ea);
    if (this.visitPhase1(this, tw, fl, sl, depth, -1) === 0) return 0;
  }
  return 1;
}

module.exports = {flatPreMoves, rightAction};
