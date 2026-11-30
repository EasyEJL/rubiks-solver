'use strict';

// A lower bound from oriented corner tetrads and the three four-edge slices.
// Both partitions are invariant under all 48 spatial symmetries (up to label
// permutation). Only one row per corner orbit needs an edge-distance table.
const min2phase = require('./vendor/min2phase.cjs');
const { CubieCube, moveCube } = min2phase.internals;
const TWISTS = 2187, EDGES = 34650;
const tetrads = [[0, 2, 5, 7], [1, 3, 4, 6]];
const slices = [[0, 2, 4, 6], [1, 3, 5, 7], [8, 9, 10, 11]];
const edgeLabel = new Uint8Array(12);
for (let g = 0; g < slices.length; ++g) for (const p of slices[g]) edgeLabel[p] = g;

function initialize(radius = 8) {
  min2phase.initFull();
  const cube = new CubieCube(), result = new CubieCube();
  const cornerMasks = [], cornerRank = new Uint8Array(256);
  const four = m => { let c = 0; while (m) { m &= m - 1; ++c; } return c === 4; };
  for (let mask = 0; mask < 256; ++mask) if (four(mask)) {
    cornerRank[mask] = cornerMasks.length;
    cornerMasks.push(mask);
  }
  function cornerCoord(c) {
    let mask = 0;
    for (let i = 0; i < 8; ++i) mask |= ((165 >> (c.ca[i] & 7)) & 1) << i;
    return cornerRank[mask] * TWISTS + c.getTwst();
  }
  function setCorner(index) {
    const mask = cornerMasks[Math.floor(index / TWISTS)];
    let a = 0, b = 0;
    for (let i = 0; i < 8; ++i) cube.ca[i] = mask & (1 << i) ? tetrads[0][a++] : tetrads[1][b++];
    cube.setTwst(index % TWISTS);
  }
  const edgeKeys = [], edgeRank = new Map();
  for (let a = 0; a < 4096; ++a) if (four(a)) {
    const avail = 4095 ^ a;
    for (let b = avail; b; b = (b - 1) & avail) if (four(b)) {
      const key = a | (b << 12);
      edgeRank.set(key, edgeKeys.length);
      edgeKeys.push(key);
    }
  }
  function edgeCoord(c) {
    let a = 0, b = 0;
    for (let i = 0; i < 12; ++i) {
      const label = edgeLabel[c.ea[i] & 15];
      if (label === 0) a |= 1 << i;
      if (label === 1) b |= 1 << i;
    }
    return edgeRank.get(a | (b << 12));
  }
  function setEdge(index) {
    const key = edgeKeys[index];
    let a = 0, b = 0, c = 0;
    for (let i = 0; i < 12; ++i) {
      cube.ea[i] = key & (1 << i) ? slices[0][a++] : key & (1 << (i+12)) ? slices[1][b++] : slices[2][c++];
    }
  }
  function orbit(fn) {
    for (let axis = 0; axis < 3; ++axis) {
      for (let s = 0; s < 16; ++s) fn(16 * axis + s, s);
      cube.URFConjugate();
    }
  }
  const moveImage = Array.from({length:48}, () => []);
  for (let m = 0; m < 18; ++m) {
    cube.init(moveCube[m].ca, moveCube[m].ea);
    orbit((sym,s) => {
      CubieCube.CornConjugate(cube,s,result);
      CubieCube.EdgeConjugate(cube,s,result);
      moveImage[sym].push(moveCube.findIndex(v => v.isEqual(result)));
    });
  }
  const inverseSym = moveImage.map(images => moveImage.findIndex(other => images.every((v,i) => other[v] === i)));
  const classes = new Int32Array(70 * TWISTS).fill(-1);
  const reps = [], stabilizers = [];
  for (let i = 0; i < classes.length; ++i) {
    if (classes[i] >= 0) continue;
    const cl = reps.length;
    reps.push(i);
    const stab = [];
    setCorner(i);
    orbit((sym,s) => {
      CubieCube.CornConjugate(cube,s,result);
      const image = cornerCoord(result);
      classes[image] = cl * 64 + inverseSym[sym];
      if (image === i && sym !== 0) stab.push(sym);
    });
    stabilizers.push(stab);
  }
  const edgeMove = new Uint16Array(EDGES * 18), edgeSym = new Uint16Array(EDGES * 48);
  for (let i = 0; i < EDGES; ++i) {
    setEdge(i);
    for (let m = 0; m < 18; ++m) {
      CubieCube.EdgeMult(cube, moveCube[m], result);
      edgeMove[i*18+m] = edgeCoord(result);
    }
    orbit((sym,s) => {
      CubieCube.EdgeConjugate(cube,s,result);
      edgeSym[i*48+sym] = edgeCoord(result);
    });
  }
  const cornerMove = new Uint32Array(classes.length*18);
  // Tetrad permutation and twists move independently.
  for (let i = 0; i < 70; ++i) for (let t = 0; t < TWISTS; ++t) {
    const index = i*TWISTS+t;
    if (i && t) {
      for (let m = 0; m < 18; ++m) {
        const base = cornerMove[i*TWISTS*18+m], orient = cornerMove[t*18+m] % TWISTS;
        cornerMove[index*18+m] = base - base%TWISTS + orient;
      }
    } else {
      setCorner(index);
      for (let m = 0; m < 18; ++m) {
        CubieCube.CornMult(cube,moveCube[m],result);
        cornerMove[index*18+m] = cornerCoord(result);
      }
    }
  }
  const rowMove = new Int32Array(reps.length*18);
  for (let i = 0; i < reps.length; ++i) for (let m = 0; m < 18; ++m) {
    rowMove[i*18+m] = classes[cornerMove[reps[i]*18+m]];
  }
  function tableIndex(c,e) {
    const packed = classes[c];
    return (packed >> 6) * EDGES + edgeSym[e * 48 + (packed & 63)];
  }
  const pdb = new Uint8Array(reps.length * EDGES);
  const solved = new CubieCube();
  const goal = tableIndex(cornerCoord(solved), edgeCoord(solved));
  pdb[goal] = 1;
  let frontier = Uint32Array.of(goal);
  const sizes = [1];
  for (let depth = 1; depth <= radius; ++depth) {
    if (depth >= 10) {
      // At high density, each unknown cell only needs one neighbour in the
      // preceding layer. Reading a few contiguous edge rows fits the cache.
      let added = 0;
      for (let row = 0; row < reps.length; ++row) {
        const base = row*EDGES;
        for (let e = 0; e < EDGES; ++e) {
          if (pdb[base+e]) continue;
          for (let m = 0; m < 18; ++m) {
            const code = rowMove[row*18+m];
            const dst = (code >> 6)*EDGES + edgeSym[edgeMove[e*18+m]*48+(code&63)];
            if (pdb[dst] !== depth) continue;
            pdb[base+e] = depth+1;
            ++added;
            break;
          }
        }
      }
      sizes.push(added);
      continue;
    }
    const keep = depth < Math.min(radius,9);
    const next = keep ? new Uint32Array(Math.max(32,frontier.length*18)) : null;
    let n = 0;
    for (const key of frontier) {
      const e = key % EDGES, row = Math.floor(key / EDGES);
      for (let m = 0; m < 18; ++m) {
        const code = rowMove[row*18+m], dest = code >> 6;
        const e1 = edgeSym[edgeMove[e*18+m]*48+(code & 63)];
        const base = dest*EDGES;
        if (pdb[base+e1]) continue;
        pdb[base+e1] = depth+1;
        if (keep) next[n] = base+e1;
        ++n;
        const stab = stabilizers[dest];
        for (let k = 0; k < stab.length; ++k) pdb[base+edgeSym[e1*48+stab[k]]] = depth+1;
      }
    }
    sizes.push(n);
    if (keep) {
      const active = next.subarray(0,n);
      if (n > 10000) active.sort();
      frontier = active;
    }
  }
  function distance(c,e) { return (pdb[tableIndex(c,e)] || radius+2)-1; }
  return { cornerCoord, edgeCoord, cornerMove, edgeMove, distance, sizes, rows:reps.length };
}
module.exports = {initialize};
