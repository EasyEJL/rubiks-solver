'use strict';

const min2phase = require('../vendor/min2phase.cjs');
const {CubieCube, moveCube, SymMultInv} = min2phase.internals;
const twists = 2187, permutations = 40320, symmetries = 48;

// Korf's exact eight-corner HTM pattern, with cube symmetries used only to
// compress the runtime-generated database. Distance is invariant under them.
function build(tables) {
  if (!SymMultInv[0]) min2phase.initFull();
  const a = new CubieCube(), b = new CubieCube(), work = new CubieCube();
  function conjugate(cube, g, out) {
    CubieCube.CornConjugate(cube, g % 16, out);
    for (let n = g / 16 | 0; n--;) {
      CubieCube.CornMult(CubieCube.urf2, out, work);
      CubieCube.CornMult(work, CubieCube.urf1, out);
    }
    return out;
  }

  const twistMap = new Uint16Array(symmetries * twists);
  const twistMoves = tables?.twist?.moves ?? new Uint16Array(twists * 18);
  for (let t = 0; t < twists; t++) {
    a.setTwst(t);
    for (let g = 0; g < symmetries; g++)
      twistMap[g * twists + t] = conjugate(a, g, b).getTwst();
    if (!tables?.twist?.moves) for (let m = 0; m < 18; m++) {
      CubieCube.CornMult(a, moveCube[m], b);
      twistMoves[t * 18 + m] = b.getTwst();
    }
  }
  const addTrits = new Uint8Array(81 * 81);
  for (let i = 0; i < 81; i++) for (let j = 0; j < 81; j++) {
    let x = i, y = j, v = 0;
    for (let e = 1; e < 81; e *= 3) {
      v += ((x % 3 + y % 3) % 3) * e; x = x / 3 | 0; y = y / 3 | 0;
    }
    addTrits[i * 81 + j] = v;
  }
  function add(x, y) {
    return addTrits[(x / 81 | 0) * 81 + (y / 81 | 0)] * 81 + addTrits[x % 81 * 81 + y % 81];
  }

  const rowOf = new Int16Array(permutations).fill(-1), frame = new Uint8Array(permutations);
  const offset = new Uint16Array(permutations), representatives = [], weights = [];
  const c = new CubieCube(), r = new CubieCube();
  a.setTwst(0);
  for (let i = 0; i < permutations; i++) {
    if (rowOf[i] >= 0) continue;
    a.setCPerm(i);
    const row = representatives.length;
    representatives.push(i); weights.push(0);
    for (let g = 0; g < symmetries; g++) {
      const j = conjugate(a, g, b).getCPerm();
      if (rowOf[j] >= 0) continue;
      rowOf[j] = row; weights[row]++;
      c.setCPerm(j); c.setTwst(0);
      for (let h = 0; h < symmetries; h++) if (conjugate(c, h, r).getCPerm() === i) {
        frame[j] = h; offset[j] = r.getTwst(); break;
      }
    }
  }
  const mapStart = new Uint32Array(permutations), rowStart = new Uint32Array(permutations);
  const offsetBase = new Uint32Array(permutations), offsetIds = new Map();
  for (let p = 0; p < permutations; p++) {
    mapStart[p] = frame[p] * twists; rowStart[p] = rowOf[p] * twists;
    if (!offsetIds.has(offset[p])) offsetIds.set(offset[p], offsetIds.size);
    offsetBase[p] = offsetIds.get(offset[p]) * twists;
  }
  const shifted = new Uint16Array(offsetIds.size * twists);
  for (const [o, index] of offsetIds)
    for (let t = 0; t < twists; t++) shifted[index * twists + t] = add(o, t);
  const graph = [], maps = new Map();
  for (const representative of representatives) {
    a.setTwst(0); a.setCPerm(representative);
    const edges = [];
    for (let m = 0; m < 18; m++) {
      CubieCube.CornMult(a, moveCube[m], b);
      const p = b.getCPerm(), s = mapStart[p], o = offset[p];
      const key = (m * symmetries * twists) + s + o;
      let f = maps.get(key);
      if (!f) {
        f = new Uint16Array(twists);
        for (let t = 0; t < twists; t++) f[t] = add(o, twistMap[s + twistMoves[t * 18 + m]]);
        maps.set(key, f);
      }
      edges.push({to: rowStart[p], f});
    }
    graph.push(edges);
  }

  // Reverse the projected edges explicitly. Symmetric permutation rows have
  // stabilizers, so assuming the forward projected arcs are bidirectional can
  // miss some twist representatives.
  const dist = new Uint8Array(graph.length * twists).fill(255);
  dist[0] = 0;
  const histogram = [1];
  const incoming = graph.map(() => []), inverseMaps = new Map();
  for (let row = 0; row < graph.length; row++) for (const {to, f} of graph[row]) {
    let rev = inverseMaps.get(f);
    if (!rev) {
      rev = new Uint16Array(twists);
      for (let t = 0; t < twists; t++) rev[f[t]] = t;
      inverseMaps.set(f, rev);
    }
    incoming[to / twists].push({to: row * twists, f: rev, count: weights[row]});
  }
  const queue = new Uint32Array(dist.length);
  let assigned = 1;
  for (let read = 0; read < assigned && dist[queue[read]] < 7; read++) {
    const state = queue[read], row = state / twists | 0, t = state - row * twists;
    const d = dist[state] + 1;
    for (const edge of incoming[row]) {
      const dest = edge.to + edge.f[t];
      if (dist[dest] !== 255) continue;
      dist[dest] = d; queue[assigned++] = dest;
      histogram[d] = (histogram[d] || 0) + edge.count;
    }
  }
  // From layer eight on, asking the remaining states for one predecessor
  // avoids expanding millions of already-assigned nodes on the broad front.
  for (let d = 8; assigned < dist.length; d++) {
    let layer = 0, rawLayer = 0;
    for (let row = 0; row < graph.length; row++) {
      const base = row * twists, edges = graph[row];
      for (let t = 0; t < twists; t++) {
        if (dist[base+t] !== 255) continue;
        for (let m = 0; m < 18; m++) {
          const edge = edges[m];
          if (dist[edge.to + edge.f[t]] !== d-1) continue;
          dist[base+t] = d; layer++; rawLayer += weights[row]; break;
        }
      }
    }
    if (!layer) throw Error('Disconnected all-corner database');
    assigned += layer; histogram.push(rawLayer);
  }
  function coordinates(p, t) {
    const v = twistMap[mapStart[p] + t];
    return dist[rowStart[p] + shifted[offsetBase[p] + v]];
  }
  const storage = [dist, twistMap, mapStart, rowStart, offsetBase, shifted]
    .reduce((n, a) => n + a.byteLength, 0);
  return {distance: cube => coordinates(cube.getCPerm(), cube.getTwst()), coordinates, bound: coordinates,
    histogram, rows: graph.length, storage};
}
module.exports = {build};
