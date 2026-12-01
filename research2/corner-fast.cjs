'use strict';

const {internals: {CubieCube, moveCube}} = require('../vendor/min2phase.cjs');

// Conjugating the seven transpositions (0,i) identifies how a symmetry
// renames the eight corners, including the mirror symmetries.
function symmetryRenaming(g) {
  const a = new CubieCube(), b = new CubieCube(), changed = [];
  let common = 255;
  for (let i = 1; i < 8; i++) {
    a.ca[0] = i; a.ca[i] = 0;
    CubieCube.CornConjugate(a, g, b);
    let mask = 0;
    for (let j = 0; j < 8; j++) if ((b.ca[j] & 7) !== j) mask |= 1 << j;
    changed.push(mask); common &= mask;
    a.ca[0] = 0; a.ca[i] = i;
  }
  return [31 - Math.clz32(common), ...changed.map(m => 31 - Math.clz32(m ^ common))];
}

// A permutation maps the eight input slots to eight output slots. Store
// their contributions for each possible packed four-slot input half.
function makeCornerGate() {
  const n = 40320, move = new Uint16Array(n * 18), conjugate = new Uint16Array(n * 16);
  const invert = new Uint16Array(n), encoded = new Uint32Array(n), pairs = new Uint8Array(n * 64);
  const base = new Uint16Array(4096), tail = new Uint8Array(4096), cube = new CubieCube();
  const reverse = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    cube.setCPerm(i);
    let word = 0, inv = 0;
    for (let j = 0; j < 8; j++) {
      const piece = cube.ca[j] & 7;
      word |= piece << (j * 3); inv |= j << (piece * 3);
    }
    encoded[i] = word; reverse[i] = inv;
    base[word & 4095] = i - i % 24; tail[word >>> 12] = i % 24;
    for (let k = 0; k < 8; k++) {
      const high = (cube.ca[k] & 7) << 3, off = i * 64 + k * 8;
      for (let j = 0; j < 8; j++) pairs[off+j] = high | (cube.ca[j] & 7);
    }
  }
  const identity = Array.from({length: 8}, (_, i) => i);
  const lower = new Uint32Array(4096), upper = new Uint32Array(4096);
  function mapAll(sourceAtSlot, rename, result, stride, offset) {
    const shift = new Uint8Array(8);
    for (let j = 0; j < 8; j++) shift[sourceAtSlot[j] & 7] = j * 3;
    for (let k = 0; k < 4096; k++) {
      const a = rename[k & 7], b = rename[(k >>> 3) & 7];
      const c = rename[(k >>> 6) & 7], d = rename[k >>> 9];
      lower[k] = (a << shift[0]) | (b << shift[1]) | (c << shift[2]) | (d << shift[3]);
      upper[k] = (a << shift[4]) | (b << shift[5]) | (c << shift[6]) | (d << shift[7]);
    }
    for (let i = 0, dest = offset; i < n; i++, dest += stride) {
      const src = encoded[i], word = lower[src & 4095] | upper[src >>> 12];
      result[dest] = base[word & 4095] + tail[word >>> 12];
    }
    return result;
  }
  for (let i = 0; i < n; i++) invert[i] = base[reverse[i] & 4095] + tail[reverse[i] >>> 12];
  for (let m = 0; m < 18; m++) mapAll(moveCube[m].ca, identity, move, 18, m);
  for (let g = 0; g < 16; g++) {
    const renaming = symmetryRenaming(g);
    mapAll(identity.map(i => renaming.indexOf(i)), renaming, conjugate, 16, g);
  }
  const distance = new Uint8Array(n).fill(255), queue = new Uint16Array(n);
  const allowed = [0, 1, 2, 4, 7, 9, 10, 11, 13, 16];
  distance[0] = 0;
  for (let read = 0, write = 1; read < write; read++) {
    const i = queue[read], d = distance[i] + 1;
    for (const m of allowed) {
      const dest = move[i * 18 + m];
      if (distance[dest] === 255) { distance[dest] = d; queue[write++] = dest; }
    }
  }
  const firstBound = new Uint8Array(4096).fill(255);
  for (let i = 0; i < n; i++) {
    const k = encoded[i] & 4095;
    if (firstBound[k] > distance[i]) firstBound[k] = distance[i];
  }
  function rightAction(c) { return mapAll(c.ca, identity, new Uint16Array(n), 1, 0); }
  function within(left, word, max) {
    const lo = pairs[left + (word & 63)] | (pairs[left + ((word >>> 6) & 63)] << 6);
    if (firstBound[lo] > max) return false;
    const hi = pairs[left + ((word >>> 12) & 63)] | (pairs[left + (word >>> 18)] << 6);
    return distance[base[lo] + tail[hi]] <= max;
  }
  return {move, conjugate, invert, encoded, rightAction, within};
}
module.exports = {makeCornerGate};
