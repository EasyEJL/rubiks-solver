'use strict';

// Predict which short prefix could reverse part of a 16–18-turn random walk.
// Each projection follows the actual canonical-face transition probabilities.
const { internals: { CubieCube, moveCube } } = require('../vendor/min2phase.cjs');
const solver = require('../solver.cjs');
const faceNames = 'URFDLB';
const moveNames = Array.from({length: 18}, (_, m) => faceNames[m / 3 | 0] + ['', '2', "'"][m % 3]);
const corners = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
const edges = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];
const pairs = [];
for (let corner = 0; corner < 8; ++corner) {
  for (let edge = 0; edge < 12; ++edge) {
    if ([...edges[edge]].every(f => corners[corner].includes(f))) pairs.push([corner, edge]);
  }
}

function projectedMoves() {
  const moves = new Uint16Array(576 * 18);
  for (let m = 0; m < 18; ++m) {
    for (let ci = 0; ci < 8; ++ci) for (let ei = 0; ei < 12; ++ei) {
      const c = moveCube[m].ca[ci], e = moveCube[m].ea[ei];
      for (let co = 0; co < 3; ++co) for (let eo = 0; eo < 2; ++eo) {
        const from = ((c & 15) * 3 + co) * 24 + (e & 15) * 2 + eo;
        const to = (ci * 3 + (co + (c >> 4)) % 3) * 24 + ei * 2 + (eo ^ (e >> 4));
        moves[from * 18 + m] = to;
      }
    }
  }
  return moves;
}

function logProbabilities(moves, corner, edge, length) {
  const solved = corner * 72 + edge * 2;
  let prev = new Float64Array(576 * 6), next = new Float64Array(prev.length);
  for (let m = 0; m < 18; ++m) prev[moves[solved * 18 + m] * 6 + (m / 3 | 0)] += 1 / 18;
  for (let step = 1; step < length; ++step) {
    next.fill(0);
    for (let pos = 0; pos < 576; ++pos) for (let face = 0; face < 6; ++face) {
      let mass = 0;
      for (let last = 0; last < 6; ++last) {
        if (face !== last && face !== last - 3) mass += prev[pos * 6 + last] / (last < 3 ? 15 : 12);
      }
      for (let p = 0; p < 3; ++p) next[moves[pos * 18 + face * 3 + p] * 6 + face] += mass;
    }
    [prev, next] = [next, prev];
  }
  const result = new Float32Array(576);
  for (let pos = 0; pos < 576; ++pos) {
    let mass = 0;
    for (let last = 0; last < 6; ++last) mass += prev[pos * 6 + last];
    result[pos] = Math.log(1e-10 + 576 * mass);
  }
  return result;
}

function simplify(moves) {
  const out = moves.slice();
  for (let i = 1; i < out.length; ++i) {
    const face = out[i] / 3 | 0;
    let j = i - 1;
    if ((out[j] / 3 | 0) !== face && (out[j] / 3 | 0) % 3 === face % 3) --j;
    if (j < 0 || (out[j] / 3 | 0) !== face) continue;
    const power = (out[j] % 3 + out[i] % 3 + 2) % 4;
    out.splice(i, 1);
    if (power) out[j] = 3 * face + power - 1;
    else out.splice(j, 1);
    i = Math.max(0, j - 1);
  }
  return out;
}

function makeRefiner(table, {width = 3, candidates = 12, probes = 2200, maxWork = probes * 22, screen = 0} = {}) {
  if (!Number.isInteger(width) || width < 1 || width > 4) throw new RangeError('prefix width must be 1 through 4');
  const length = 17 - width;
  const moves = projectedMoves();
  const prior = pairs.map(([c,e]) => logProbabilities(moves, c, e, length));
  const cp = new Uint8Array(8), ep = new Uint8Array(12);
  const normal = new CubieCube(), inverse = new CubieCube();
  const bound = c => table.h(c.getTwst(), c.getFlip(), c.getSlice());
  function rank(cube) {
    for (let i = 0; i < 8; ++i) cp[cube.ca[i] & 15] = i * 3 + (cube.ca[i] >> 4);
    for (let i = 0; i < 12; ++i) ep[cube.ea[i] & 15] = i * 2 + (cube.ea[i] >> 4);
    let score = 0;
    for (let i = 0; i < pairs.length; ++i) score += prior[i][cp[pairs[i][0]] * 24 + ep[pairs[i][1]]];
    normal.init(cube.ca, cube.ea);
    inverse.invFrom(cube);
    let sum = 0;
    for (let axis = 0; axis < 3; ++axis) {
      sum += bound(normal) + bound(inverse);
      normal.URFConjugate();
      inverse.URFConjugate();
    }
    return score - sum * (length <= 13 ? 2 : length <= 15 ? 0.8 : 0.35);
  }
  return function refine(facelets, incumbent) {
    let best = incumbent;
    if (best.length <= 14) return best;
    const cube = new CubieCube();
    if (cube.fromFacelet(facelets) === -1) throw new Error('invalid cube');
    for (let reverse = 0; reverse < 2; ++reverse) {
      const stack = Array.from({length: width + 1}, () => new CubieCube());
      stack[0] = reverse ? new CubieCube().invFrom(cube) : cube;
      const ranked = [], path = new Uint8Array(width);
      function moveAt(depth, m) {
        CubieCube.CornMult(stack[depth], moveCube[m], stack[depth + 1]);
        CubieCube.EdgeMult(stack[depth], moveCube[m], stack[depth + 1]);
      }
      function generate(depth, last) {
        if (depth === width) {
          ranked.push({path: Array.from(path), score: rank(stack[depth])});
          return;
        }
        for (let m = 0; m < 18; ++m) {
          const face = m / 3 | 0;
          if (face === last || face === last - 3) continue;
          path[depth] = m;
          moveAt(depth, m);
          generate(depth + 1, face);
        }
      }
      generate(0, -1);
      ranked.sort((a,b) => b.score - a.score);
      function begin(entry) {
        entry.path.forEach((m, depth) => moveAt(depth, m));
        return solver.start(stack[width].toFaceCube(), {maxPreMoves: 4});
      }
      function consider(entry, session) {
        const suffix = session.moves.map(token => moveNames.indexOf(token));
        let candidate = simplify(entry.path.concat(suffix));
        if (reverse) candidate = candidate.reverse().map(m => 3 * (m / 3 | 0) + 2 - m % 3);
        if (candidate.length < best.length) best = candidate.map(m => moveNames[m]);
        return candidate.length;
      }
      if (screen) {
        ranked.length = Math.min(ranked.length, screen);
        for (const entry of ranked) {
          entry.session = begin(entry);
          solver.improve(entry.session, 60, 14 - width, 2000);
          const length = consider(entry, entry.session);
          entry.score -= 2 * (length - best.length);
          if (best.length <= 14) return best;
        }
        ranked.sort((a,b) => b.score - a.score);
      }
      for (const entry of ranked.slice(0, candidates)) {
        const session = entry.session || begin(entry);
        session.search.sol = Math.min(session.search.sol, best.length - width + 1);
        solver.improve(session, probes, 14 - width, maxWork);
        consider(entry, session);
        if (best.length <= 14) return best;
      }
    }
    return best;
  };
}

module.exports = { makeRefiner };

if (require.main === module) {
  const { generateCube, checkSolution } = require('./bench.cjs');
  const [seed = 'tiered-equal-v3', count = '80'] = process.argv.slice(2);
  const tables = require('../exact.cjs').initialize(9);
  solver.initialize(tables);
  const refine = makeRefiner(tables, {width: 3, candidates: 8, probes: 1500, screen: 40});
  const points = [0,0,0], milliseconds = [0,0], improved = [0,0];
  for (let i = 0; i < Number(count); ++i) {
    const {cube,par} = generateCube(seed, Math.floor(i / 10), i % 10);
    const session = solver.start(cube, {maxPreMoves: 4});
    const base = solver.improve(session, 150000, 14, 2700000);
    const t0 = performance.now(), prior = refine(cube, base), t1 = performance.now();
    const continued = solver.improve(session, 50000, 14, 900000);
    milliseconds[0] += t1 - t0;
    milliseconds[1] += performance.now() - t1;
    improved[0] += prior.length < base.length;
    improved[1] += continued.length < base.length;
    for (const [j, answer] of [base, prior, continued].entries()) {
      const result = checkSolution(cube, par, Buffer.from(answer.join(' ')));
      if (!result.solved) throw new Error('Invalid trial result: ' + i);
      points[j] += result.points;
    }
  }
  console.log(JSON.stringify({seed, count: Number(count), score: points.map(p => Math.round(p * 1000 / count)),
    millisecondsPerTen: milliseconds.map(ms => Math.round(ms * 10 / count)), improved}));
}
