'use strict';
const {
  internals: { CubieCube, moveCube }
} = require('./vendor/min2phase.cjs');

// A product of two 8-corner permutations can be ranked using four small
// ordered pairs. The first four images determine a block of 24 permutations.
// Within that block the last four images determine the offset.
function makeCornerGate() {
  const n = 40320,
    move = new Uint16Array(n * 18),
    conjugate = new Uint16Array(n * 16),
    invert = new Uint16Array(n);
  const pairs = new Uint8Array(n * 64),
    encoded = new Uint32Array(n);
  const firstBase = new Uint16Array(4096),
    lastRank = new Uint8Array(4096);
  const distance = new Uint8Array(n),
    firstBound = new Uint8Array(4096).fill(255);
  const halfTurnSubgroupMoves = [0, 1, 2, 4, 7, 9, 10, 11, 13, 16];
  const a = new CubieCube(),
    b = new CubieCube(),
    z = new CubieCube();
  const r4 = (p, q, r, s) =>
    (Number(p > q) + Number(p > r) + Number(p > s)) * 6 +
    (Number(q > r) + Number(q > s)) * 2 +
    Number(r > s);
  let blocks = 0;
  const assigned = new Uint8Array(4096);
  const projected = new Uint16Array(n);
  for (let i = 0; i < n; i++) {
    a.setCPerm(i);
    const v = a.ca;
    let word = 0;
    for (let j = 0; j < 8; j++) word |= (v[j] & 7) << (3 * j);
    encoded[i] = word;
    const lo = word & 4095,
      hi = word >>> 12;
    if (!assigned[lo]) {
      assigned[lo] = 1;
      firstBase[lo] = 24 * blocks++;
    }
    lastRank[hi] = r4(v[4], v[5], v[6], v[7]);
    projected[i] = firstBase[lo] + lastRank[hi];
    for (let j = 0; j < 8; j++)
      for (let k = 0; k < 8; k++) pairs[i * 64 + j + (k << 3)] = (v[j] & 7) | ((v[k] & 7) << 3);
    for (let m = 0; m < 18; m++) {
      CubieCube.CornMult(a, moveCube[m], b);
      move[i * 18 + m] = b.getCPerm();
    }
    for (let g = 0; g < 16; g++) {
      CubieCube.CornConjugate(a, g, b);
      conjugate[i * 16 + g] = b.getCPerm();
    }
    invert[i] = z.invFrom(a).getCPerm();
  }
  const queue = new Uint16Array(n),
    d = new Uint8Array(n).fill(255);
  let write = 1;
  d[0] = 0;
  for (let read = 0; read < write; read++) {
    const i = queue[read];
    for (const m of halfTurnSubgroupMoves) {
      const j = move[i * 18 + m];
      if (d[j] === 255) {
        d[j] = d[i] + 1;
        queue[write++] = j;
      }
    }
  }
  for (let i = 0; i < n; i++) {
    const w = encoded[i],
      lo = w & 4095,
      hi = w >>> 12;
    distance[projected[i]] = d[i];
    firstBound[lo] = Math.min(firstBound[lo], d[i]);
  }
  function rightAction(cube) {
    const map = new Uint16Array(n);
    for (let i = 0; i < n; i++) {
      a.setCPerm(i);
      CubieCube.CornMult(a, cube, b);
      map[i] = b.getCPerm();
    }
    return map;
  }
  function within(leftPairBase, rightWord, max) {
    const lo =
      pairs[leftPairBase + (rightWord & 63)] |
      (pairs[leftPairBase + ((rightWord >>> 6) & 63)] << 6);
    if (firstBound[lo] > max) return false;
    const hi =
      pairs[leftPairBase + ((rightWord >>> 12) & 63)] |
      (pairs[leftPairBase + (rightWord >>> 18)] << 6);
    return distance[firstBase[lo] + lastRank[hi]] <= max;
  }
  return { move, conjugate, invert, encoded, rightAction, within };
}
module.exports = { makeCornerGate };
